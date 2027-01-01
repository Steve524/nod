import assert from 'node:assert/strict';
import test from 'node:test';
import { attachmentKind } from '../src/shared/attachment-kind.ts';
import { isPublicIpv4Address } from '../src/shared/public-address.ts';

test('attachment previews use complete MIME types and case-insensitive file extensions', () => {
  for (const [mime, name, expected] of [
    ['image/jpeg', 'photo.JPG', 'image'],
    ['audio/mpeg', 'clip.mp4', 'audio'],
    ['application/json', 'flow.n8n.json', 'n8n-workflow'],
    ['application/octet-stream', 'README.TXT', 'text'],
    ['application/octet-stream', 'note.JSON', 'text'],
    ['application/octet-stream', 'script.Py', 'text'],
    ['application/octet-stream', 'xpdf', null],
    ['application/yml', '', 'text'],
    ['application/ yaml', '', null],
    ['image/x-png', '', null],
    ['image/pjpeg', '', null],
    ['audio/x-aac', '', null],
    ['audio/vnd.wav', '', null],
    ['video/notmp4', '', null],
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheetx', '', null],
  ] as const)
    assert.equal(attachmentKind(mime, name), expected, name || mime);
});

test('public IPv4 filtering excludes reserved ranges and invalid octets', () => {
  assert.equal(isPublicIpv4Address('8.8.8.8'), true);
  for (const address of ['10.0.0.1', '192.168.1.1', '1.2.3.256', '100.64.0.1', '169.254.169.254'])
    assert.equal(isPublicIpv4Address(address), false);
});
