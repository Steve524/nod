import { blood } from './blood.ts';

export interface RedactionSpan {
  start: number;
  end: number;
  replacement: string;
}

export function addRedactionSpan(
  spans: RedactionSpan[],
  start: number,
  end: number,
  replacement: string,
) {
  if (end <= start) return;
  if (spans.length >= 4096) throw new Error('Redaction match limit exceeded.');
  spans.push({ start, end, replacement });
}

const compiledGlobal = new WeakMap<RegExp, RegExp>();

export function redactionMatches(
  input: string,
  pattern: RegExp,
  visit: (match: RegExpExecArray) => void,
  overlapping = false,
) {
  let expression = pattern.global && !pattern.sticky ? pattern : compiledGlobal.get(pattern);
  if (!expression) {
    expression = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, '') + 'g');
    compiledGlobal.set(pattern, expression);
  }
  expression.lastIndex = 0;
  let count = 0;
  for (let match = expression.exec(input); match; match = expression.exec(input)) {
    if (++count > 8192) throw new Error('Redaction match limit exceeded.');
    visit(match);
    if (overlapping || !match[0].length)
      expression.lastIndex =
        match.index +
        (expression.unicode && (input.codePointAt(match.index) ?? 0) > 0xffff ? 2 : 1);
  }
}

export function renderRedactionSpans(input: string, spans: RedactionSpan[]) {
  if (!spans.length) return input;
  const ids = new Map([['[redacted]', 0]]);
  const records = new DataView(new ArrayBuffer(spans.length * 12));
  for (const [i, { start, end, replacement }] of spans.entries()) {
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      start >= end ||
      end > input.length
    )
      throw new RangeError('Invalid redaction span.');
    const id = ids.get(replacement) ?? ids.size;
    ids.set(replacement, id);
    records.setUint32(i * 12, start, true);
    records.setUint32(i * 12 + 4, end, true);
    records.setUint32(i * 12 + 8, id, true);
  }
  const bytes = blood.bytes('text_merge_redactions', new Uint8Array(records.buffer));
  if (!bytes.length || bytes.length % 12) throw new RangeError('Invalid redaction output.');
  const merged = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const replacements = [...ids.keys()];
  let result = '';
  let offset = 0;
  for (let i = 0; i < merged.byteLength; i += 12) {
    const start = merged.getUint32(i, true);
    const end = merged.getUint32(i + 4, true);
    const replacement = replacements[merged.getUint32(i + 8, true)];
    if (start < offset || start >= end || end > input.length || replacement === undefined)
      throw new RangeError('Invalid redaction output.');
    result += input.slice(offset, start) + replacement;
    offset = end;
  }
  return result + input.slice(offset);
}
