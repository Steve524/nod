import { blood } from '../../shared/blood.ts';
import { decodeLocalAudio } from '../local-speech/audio.ts';

if (!process.send || !process.connected) process.exit(1);
process.once('disconnect', () => process.exit(0));
process.once('message', async (raw: unknown) => {
  try {
    if (!raw || typeof raw !== 'object') throw new Error('format');
    const request = raw as { bytes?: unknown; mimeType?: unknown };
    if (
      !(request.bytes instanceof Uint8Array) ||
      !request.bytes.byteLength ||
      request.bytes.byteLength > 25 * 1024 * 1024 ||
      typeof request.mimeType !== 'string'
    )
      throw new Error('format');
    const samples = await decodeLocalAudio(request.bytes, request.mimeType);
    const bytes = blood.bytes(
      'provider_pcm_wav',
      new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength),
    );
    if (!bytes.length) throw new Error('format');
    if (process.connected) process.send!({ bytes }, () => process.exit(0));
  } catch (error) {
    const reason =
      error instanceof Error && ['format', 'length', 'silence'].includes(error.message)
        ? error.message
        : 'format';
    if (process.connected) process.send!({ reason }, () => process.exit(1));
  }
});
