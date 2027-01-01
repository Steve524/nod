import { blood } from './blood.ts';
import type { BotMention } from './contracts.ts';

function mentionOffsets(units: Uint16Array, spans: Uint8Array) {
  const bytes = blood.bytes('provider_mentions', units, spans);
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function resolveMentions(
  text: string,
  bots: { id: string; name: string }[],
  selected: BotMention[] = [],
) {
  const names = [...bots].sort((a, b) => b.name.length - a.name.length);
  const pinned = new Map(selected.map((item) => [item.offset, item]));
  const result: BotMention[] = [];
  if (!names.length || !text.includes('@')) return result;
  const units = new Uint16Array(text.length);
  for (let i = 0; i < text.length; i++) units[i] = text.charCodeAt(i);
  const spans = new Uint8Array(100 * 8);
  const view = new DataView(spans.buffer);
  let used = 0;
  let offsets = mentionOffsets(units, spans.subarray(0, used));
  let next = 0;
  let consumed = 0;
  while (next < offsets.byteLength && result.length < 100) {
    const offset = offsets.getUint32(next, true);
    next += 4;
    if (offset < consumed) continue;
    const pin = pinned.get(offset);
    if (!pin && offset > 0 && /[\p{L}\p{N}_@/]$/u.test(text.slice(Math.max(0, offset - 2), offset)))
      continue;
    const match = pin
      ? names.find((b) => b.id === pin.botId)
      : names.find((b) => {
          const end = offset + 1 + b.name.length;
          return (
            text.slice(offset + 1, end).toLowerCase() === b.name.toLowerCase() &&
            !/^[\p{L}\p{N}_]/u.test(text.slice(end, end + 2))
          );
        });
    if (!match) continue;
    const name = pin?.name ?? text.slice(offset + 1, offset + 1 + match.name.length);
    if (!text.startsWith(name, offset + 1)) continue;
    result.push(pin ?? { botId: match.id, name, offset });
    consumed = offset + 1 + name.length;
    if (/[\n`\\\[]/.test(name)) {
      view.setUint32(used, offset, true);
      view.setUint32(used + 4, consumed, true);
      used += 8;
      offsets = mentionOffsets(units, spans.subarray(0, used));
      next = 0;
    }
  }
  return result;
}
