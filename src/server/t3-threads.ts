import { z } from 'zod';
import type { ConnectedMcpServer } from '../ports/agent.ts';

const threadRead = z.object({
  thread: z.object({
    status: z.enum([
      'idle',
      'preparing',
      'queued',
      'starting',
      'running',
      'waiting',
      'completed',
      'interrupted',
      'failed',
      'cancelled',
      'rolled_back',
    ]),
    pendingRequestCount: z.number().int().min(0),
  }),
});
const working = new Set(['preparing', 'queued', 'starting', 'running', 'waiting']);

function t3ThreadTarget(target: string) {
  const hosted = /^https:\/\/[^/\s]+\/threads\/([\w%.-]+)\/([\w%.-]+)$/.exec(target);
  if (hosted)
    try {
      return {
        environmentId: decodeURIComponent(hosted[1]),
        threadId: decodeURIComponent(hosted[2]),
      };
    } catch {}
  const link = /^t3-thread:\/\/v2\/([^/\s]+)\/([^\s<>()]+)$/.exec(target);
  if (link) return { environmentId: link[1], threadId: link[2] };
  if (/[\s/]/.test(target)) throw new Error('Use the thread ID or link that T3 Code returned.');
  return { threadId: target };
}

function readThread(result: unknown) {
  const content = (result as { content?: unknown } | null)?.content;
  for (const block of Array.isArray(content) ? content : []) {
    try {
      const parsed = threadRead.safeParse(JSON.parse(String(block?.text)));
      if (parsed.success) return parsed.data.thread;
    } catch {}
  }
  throw new Error('T3 Code returned no readable thread status.');
}

function threadCall(
  check: { target: string; connectionId?: string },
  servers: ConnectedMcpServer[],
) {
  const accounts = servers.filter((server) => server.service === 't3code');
  const account = check.connectionId
    ? accounts.find((server) => server.connectionId === check.connectionId)
    : accounts.length === 1
      ? accounts[0]
      : undefined;
  if (!account)
    throw new Error(
      accounts.length
        ? `Pass the connectionId of the T3 Code account that has this thread: ${accounts.map((server) => `${server.accountName} (${server.connectionId})`).join(', ')}.`
        : 'Connect T3 Code in Apps to follow its threads.',
    );
  return {
    connectionId: account.connectionId,
    pathId: account.pathId,
    tool: 't3_thread_read',
    input: { ...t3ThreadTarget(check.target), limit: 1, maxCharsPerItem: 1 },
  };
}

export async function watchT3Thread<Check extends Parameters<typeof threadCall>[0]>(
  check: Check,
  servers: ConnectedMcpServer[],
  mayRead: (args: ReturnType<typeof threadCall>) => Promise<boolean>,
) {
  const args = threadCall(check, servers);
  if (!(await mayRead(args)))
    throw new Error('The owner’s rules do not let Nod follow this thread on its own.');
  return { ...check, connectionId: args.connectionId };
}

export async function checkT3Thread(
  check: Parameters<typeof threadCall>[0],
  servers: ConnectedMcpServer[],
  call: (args: ReturnType<typeof threadCall>) => Promise<unknown>,
) {
  const args = threadCall(check, servers);
  const thread = await call(args)
    .then(readThread)
    .catch((cause: unknown) => {
      throw new Error('T3 Code did not return the thread’s status', { cause });
    });
  if (thread.pendingRequestCount)
    return { changed: true, summary: 'The T3 Code thread needs an answer.' };
  if (working.has(thread.status)) return { changed: false };
  return { changed: true, summary: `The T3 Code thread is ${thread.status}.` };
}
