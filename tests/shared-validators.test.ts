import assert from 'node:assert/strict';
import test from 'node:test';
import { attachmentKind } from '../src/shared/attachment-kind.ts';
import { isPublicIpv4Address } from '../src/shared/public-address.ts';
import { securityCodeIn } from '../src/shared/verification-code.ts';
import {
  bloodAttachmentKind,
  bloodIsPublicIpv4Address,
  bloodSecurityCodeIn,
} from '../src/shared/validator-blood.ts';

test('Blood validator adapters match the TypeScript validators on synthetic cases', () => {
  const attachments = [
    ['image/jpeg', 'photo.JPG'],
    ['audio/mpeg', 'clip.mp4'],
    ['application/json', 'flow.n8n.json'],
    [' text/plain; charset=utf-8 ', 'README.TXT'],
  ] as const;
  for (const [mimeType, name] of attachments) {
    assert.equal(
      attachmentKind(mimeType, name),
      bloodAttachmentKind(mimeType.split(';', 1)[0].trim().toLowerCase(), name) || null,
    );
  }
  for (const address of ['8.8.8.8', '10.0.0.1', '192.168.1.1', '1.2.3.256']) {
    assert.equal(isPublicIpv4Address(address), bloodIsPublicIpv4Address(address));
  }
  for (const text of [' 1234! ', 'CVV: 987', 'cvv 123 and cvc 456']) {
    assert.equal(securityCodeIn(text), bloodSecurityCodeIn(text) || undefined);
  }
});
