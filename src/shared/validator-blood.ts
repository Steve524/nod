import { blood } from './blood.ts';

export function bloodIsPublicIpv4Address(address: string): boolean {
  return blood.number('validator_public_ipv4', address) === 1;
}

export function bloodAttachmentKind(mimeType: string, name = ''): string | null {
  const value = blood.text(
    'validator_attachment_kind',
    mimeType.split(';', 1)[0].trim().toLowerCase(),
    name,
  );
  return value || null;
}

export function bloodSecurityCodeIn(text: string): string | undefined {
  const value = blood.text('validator_security_code', text);
  return value || undefined;
}
