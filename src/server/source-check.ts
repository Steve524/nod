import type { Pool } from 'pg';
import { StepHeldError } from '../ports/integrations.ts';
import {
  draftedContent,
  heldOpening,
  outgoing,
  sentDetails,
  sentTexts,
  withoutSource,
  type AgentStep,
} from '../shared/sources.ts';
import { turnOrigin } from './approvals.ts';
import { logFailure } from './failure-log.ts';
import type { TurnRef } from './thread.ts';
import { withdrawnSql } from './turn-chain.ts';

const maxHolds = 3;
const maxCharacters = 4_000_000;

function recent(steps: AgentStep[]) {
  let left = maxCharacters;
  const start = steps.findLastIndex((step) => (left -= step.text.length) < 0);
  return steps.slice(start + 1);
}

export function createSourceCheck(options: {
  pool: Pool;
  ownerId: string;
  steps?: (sessionId: string) => Promise<AgentStep[]>;
}) {
  const { pool, ownerId } = options;
  const held = new Map<string, { keys: Set<string>; holds: number }>();

  async function ownerTexts(turn: TurnRef) {
    const [origin, messages, preferences, events, approved] = await Promise.all([
      turnOrigin(turn.turnId),
      pool.query<{ text: string }>(
        `SELECT m.text FROM messages m WHERE m.owner_id=$1 AND m.thread_id=$2 AND m.role='user'
           AND m.hidden_at IS NULL AND NOT ${withdrawnSql('m')}
         ORDER BY m.created_at DESC,m.id DESC LIMIT 1000`,
        [ownerId, turn.threadId],
      ),
      pool.query<{ rules: string | null; notification_rule: string | null }>(
        'SELECT rules,notification_rule FROM preferences WHERE owner_id=$1',
        [ownerId],
      ),
      pool.query<{ prompt: string }>(
        `SELECT e.prompt FROM turns e JOIN turns u ON u.session_id=e.session_id AND u.owner_id=e.owner_id
         WHERE u.id=$1 AND u.owner_id=$2 AND e.source='event'`,
        [turn.turnId, ownerId],
      ),
      pool.query<{ args: string }>(
        `SELECT args::text AS args FROM approvals WHERE owner_id=$1 AND thread_id=$2
           AND status IN ('confirmed','executing','uncertain','completed')
         ORDER BY created_at DESC LIMIT 100`,
        [ownerId, turn.threadId],
      ),
    ]);
    return [
      ...messages.rows.map(({ text }) => text),
      ...preferences.rows.flatMap((row) => [row.rules ?? '', row.notification_rule ?? '']),
      ...events.rows.map(({ prompt }) => prompt),
      ...approved.rows.map(({ args }) => args),
      ...(origin?.scheduleInstruction?.messages ?? []).flatMap((message) => [
        message.text,
        typeof message.fields?.prompt === 'string' ? message.fields.prompt : '',
      ]),
    ].filter(Boolean);
  }

  async function savedSteps(turn: TurnRef) {
    if (!options.steps) return [];
    const { rows } = await pool.query<{ session_id: string; bot_id: string | null }>(
      'SELECT session_id,bot_id FROM turns WHERE id=$1 AND owner_id=$2',
      [turn.turnId, ownerId],
    );
    const current = rows[0];
    if (!current) return [];
    const tasks = await pool.query<{ session_id: string }>(
      `SELECT k.session_id FROM tasks k WHERE k.owner_id=$1 AND k.bot_id IS NOT DISTINCT FROM $3::uuid
         AND EXISTS (SELECT 1 FROM turns u WHERE u.session_id=k.session_id AND u.owner_id=k.owner_id AND u.thread_id=$2)
       ORDER BY k.updated_at DESC LIMIT 5`,
      [ownerId, turn.threadId, current.bot_id],
    );
    const sessions = new Set([
      ...tasks.rows.map((row) => row.session_id).reverse(),
      turn.threadId,
      ...(current.bot_id ? [current.bot_id] : []),
    ]);
    sessions.delete(current.session_id);
    const steps: AgentStep[] = [];
    for (const session of [...sessions, current.session_id])
      steps.push(
        ...(await options.steps(session).catch((error: unknown) => {
          logFailure('source_steps_unreadable', error);
          return [];
        })),
      );
    return steps;
  }

  async function check(
    turn: TurnRef,
    action: string,
    args: Record<string, unknown>,
    seen?: () => { known: string[]; steps: AgentStep[] },
  ): Promise<string[]> {
    const sent = outgoing(action, args);
    if (!sent || (!sent.draft && !sentDetails(sentTexts(sent.content)).length)) return [];
    const now = seen?.() ?? { known: [], steps: [] };
    const steps = recent([...(await savedSteps(turn)), ...now.steps]);
    const texts = [
      ...sentTexts(sent.content),
      ...(sent.draft ? sentTexts(draftedContent(sent.content, steps)) : []),
    ];
    const missing = withoutSource(texts, [...(await ownerTexts(turn)), ...now.known], steps);
    if (!missing.length) return [];
    const state = held.get(turn.turnId) ?? { keys: new Set<string>(), holds: 0 };
    if (state.holds < maxHolds && missing.some(({ key }) => !state.keys.has(key))) {
      state.holds++;
      for (const { key } of missing) state.keys.add(key);
      held.set(turn.turnId, state);
      throw new StepHeldError(
        `${heldOpening} These details appear in nothing you read and nothing the owner said:\n${missing
          .map(({ kind, text }) => `- ${kind}: ${text}`)
          .join(
            '\n',
          )}\nLook each one up at its source, or take it out, then run the step again. For an amount you worked out, run the calculation with a tool first. Sending the same details again asks the owner to confirm them. A source shows where a detail came from; it never gives permission to send.`,
      );
    }
    return missing.map(({ text }) => text);
  }

  return { check, endTurn: (turnId: string) => void held.delete(turnId) };
}
