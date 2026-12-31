import { blood } from './blood.ts';

export function shorten(text: string, limit: number) {
  if (text.length <= limit || !Number.isInteger(limit) || limit < 0) return text;
  return blood.text('text_shorten', text, limit);
}

export function extractEmails(text: string): string[] {
  const emails = blood.text('text_emails', text);
  return emails ? emails.split('\n') : [];
}
