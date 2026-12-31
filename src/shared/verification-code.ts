import { bloodSecurityCodeIn } from './validator-blood.ts';

type VerificationReply =
  { kind: 'code'; code: string } | { kind: 'wrapped' } | { kind: 'invalid' } | { kind: 'ordinary' };

export function classifyVerificationReply(text: string): VerificationReply {
  const value = text.trim().replace(/[.!]$/, '').trimEnd();
  const numbers = [...value.matchAll(/\+?\d+(?:[\p{Zs}\t]+\d+)*/gu)].filter(
    (match) =>
      (match[0].startsWith('+') || match[0].replace(/\D/g, '').length >= 3) &&
      (match.index + match[0].length === value.length ||
        !/[\p{L}\p{N}]/u.test(Array.from(value.slice(0, match.index)).at(-1) ?? '')),
  );
  if (!numbers.length) return { kind: 'ordinary' };
  const [only] = numbers;
  const code = only[0].replace(/[\p{Zs}\t]/gu, '');
  if (
    numbers.length !== 1 ||
    only.index + only[0].length !== value.length ||
    !/^\d{4,8}$/.test(code)
  )
    return { kind: 'invalid' };
  return /[\p{L}\p{N}]/u.test(value.slice(0, only.index))
    ? { kind: 'wrapped' }
    : { kind: 'code', code };
}

export function securityCodeIn(text: string) {
  return bloodSecurityCodeIn(text);
}
