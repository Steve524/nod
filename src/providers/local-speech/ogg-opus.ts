import { createRequire } from 'node:module';
import { blood } from '../../shared/blood.ts';

const require = createRequire(import.meta.url);
const OpusScript = require('opusscript') as {
  new (
    sampleRate: number,
    channels: number,
    application?: number,
  ): {
    encode(buffer: Buffer, frameSize: number): Buffer;
    delete(): void;
  };
  Application: { VOIP: number; AUDIO: number; RESTRICTED_LOWDELAY: number };
};

export function encodeOggOpus(samples: Float32Array, sampleRate: number) {
  if (![8000, 12000, 16000, 24000, 48000].includes(sampleRate))
    throw new Error(`Unsupported Opus sample rate: ${sampleRate}`);
  if (!samples.length) throw new RangeError('Cannot encode empty audio.');
  const frameSize = (sampleRate * 20) / 1000;
  const lookahead = Math.ceil((312 * sampleRate) / 48000);
  const frames = Math.ceil((samples.length + lookahead) / frameSize);
  const pcm = Buffer.alloc(frames * frameSize * 2);
  pcm.set(
    blood.bytes(
      'provider_pcm',
      new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength),
    ),
  );
  const lengths = new Uint8Array(frames * 2);
  const view = new DataView(lengths.buffer);
  const packets: Buffer[] = [];
  const encoder = new OpusScript(sampleRate, 1, OpusScript.Application.VOIP);
  try {
    for (let frame = 0; frame < frames; frame++) {
      const start = frame * frameSize * 2;
      const packet = encoder.encode(pcm.subarray(start, start + frameSize * 2), frameSize);
      view.setUint16(frame * 2, packet.length, true);
      packets.push(packet);
    }
  } finally {
    encoder.delete();
  }
  const output = blood.bytes(
    'provider_ogg',
    Buffer.concat(packets),
    lengths,
    sampleRate,
    samples.length,
  );
  if (!output.length) throw new Error('Invalid Opus packets.');
  return output;
}
