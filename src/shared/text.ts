import { blood } from './blood.ts';

export function shorten(text: string, limit: number) {
  if (text.length <= limit || !Number.isInteger(limit) || limit < 0) return text;
  if (import.meta.env?.SSR !== false) return blood.text('text_shorten', text, limit);
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let count = 0;
  let cut = 0;
  for (const { index } of graphemes.segment(text)) {
    if (count === limit - 1) cut = index;
    if (count === limit) return `${text.slice(0, cut).trimEnd()}…`;
    count++;
  }
  return text;
}

export function extractEmails(text: string): string[] {
  const emails = blood.text('text_emails', text);
  return emails ? emails.split('\n') : [];
}
