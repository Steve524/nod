import { blood } from './blood.ts';

export function isPlainParagraph(text: string) {
  const result = blood.number('text_paragraph', text);
  return result === 2 ? /^\p{L}[\p{L}\p{M}\p{N} ,.!?;:'"’“”()…—-]*$/u.test(text) : result === 1;
}
