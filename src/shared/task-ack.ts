import { blood } from './blood.ts';

function words(value: string) {
  return (value.match(/[\p{L}\p{N}]{3,}/gu) ?? []).join(' ');
}

function clauses(value: string) {
  return value
    .split(/[.!?\n]+/u)
    .filter((clause) => clause.trim())
    .map((clause) => [
      words(clause),
      (clause.replace(/[’']/gu, '').match(/[\p{L}]+/gu) ?? []).join(' '),
    ]);
}

function pairs(value: string) {
  const text = value.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return Uint16Array.from({ length: text.length }, (_, i) => text.charCodeAt(i));
}

export function resemblesTaskAcknowledgement(text: string, start: string, handoff = false) {
  const trimmed = text.trim();
  const status =
    /^(?:(?:sure|ok(?:ay)?|got it|alright|right)[,.!\s]+)?(?:on it\b|i(?:['’]ll| will)\b|i(?:['’]m| am)\s+(?:going|working|starting|looking|checking|on|pulling|gathering|digging|searching|drafting|setting)\b|i(?:['’]ve| have)\s+started\b|let me\s+(?!know\b|hear\b)|looking\b|checking\b|starting\b|working\b|pulling\b|gathering\b|searching\b)/iu.test(
      trimmed,
    );
  const shortLine = trimmed.length <= 160 && !/[?\n]|https?:\/\//iu.test(trimmed);
  const hasMoney = /[€$£]/u.test(trimmed);
  const asks =
    /\b(?:let me know|tell me|send me|share|please|could you|can you|need (?:you|your))\b/iu.test(
      trimmed,
    );
  if (!trimmed || hasMoney || asks || /\n|https?:\/\//iu.test(trimmed) || (!status && !handoff))
    return false;
  const answer = trimmed.toLocaleLowerCase();
  const original = start.toLocaleLowerCase();
  const normalize = (value: string) => value.replace(/\s+/gu, ' ').trim();
  const mode = status ? (shortLine ? 1 : 2) : shortLine ? 3 : 4;
  return (
    blood.number(
      'text_acknowledgement',
      mode,
      Number(normalize(answer) === normalize(original)),
      words(answer),
      words(original),
      (answer.match(/\p{N}+/gu) ?? []).join(' '),
      (original.match(/\p{N}+/gu) ?? []).join(' '),
      JSON.stringify(clauses(answer)),
      JSON.stringify(clauses(original)),
      status ? new Uint16Array() : pairs(answer),
      status ? new Uint16Array() : pairs(original),
    ) === 1
  );
}
