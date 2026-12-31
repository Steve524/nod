import { blood } from '../../shared/blood.ts';
import { apiBytes, requestAccountVersion } from './api';
import { ownedArtifactUrl } from './attachment-url';

function boundedAudio(bytes: Uint8Array) {
  try {
    return blood.number('provider_bounded_audio', bytes) === 1;
  } catch {
    return false;
  }
}

let previous: Promise<void> = Promise.resolve();

export function loadAudioWaveform(
  url: string,
  size: number,
  duration: number,
  signal: AbortSignal,
) {
  const account = requestAccountVersion();
  const load = previous.then(async () => {
    signal.throwIfAborted();
    if (account !== requestAccountVersion())
      throw new DOMException('The account changed.', 'AbortError');
    const limit = 25 * 1024 * 1024;
    if (
      !ownedArtifactUrl(url) ||
      !Number.isFinite(size) ||
      size <= 0 ||
      size > limit ||
      !Number.isFinite(duration) ||
      duration < 0 ||
      duration > 600
    )
      throw new Error('Waveform unavailable.');
    const bytes = await apiBytes(url, limit, { signal, redirect: 'error' });
    signal.throwIfAborted();
    if (!boundedAudio(bytes)) throw new Error('Waveform unavailable.');
    const decoded = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(bytes.buffer);
    signal.throwIfAborted();
    if (account !== requestAccountVersion())
      throw new DOMException('The account changed.', 'AbortError');
    if (
      !Number.isFinite(decoded.duration) ||
      decoded.duration <= 0 ||
      decoded.duration > 600 ||
      ![1, 2].includes(decoded.numberOfChannels)
    )
      throw new Error('Waveform unavailable.');
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) =>
      decoded.getChannelData(index),
    );
    const width = decoded.length / 64;
    const stride = Math.max(1, Math.floor(width / 256));
    const values = Array.from({ length: 64 }, (_, index) => {
      let sum = 0;
      let count = 0;
      for (const channel of channels)
        for (
          let sample = Math.floor(index * width);
          sample < (index + 1) * width;
          sample += stride
        ) {
          const value = channel[sample] ?? 0;
          if (!Number.isFinite(value)) throw new Error('Waveform unavailable.');
          sum += value ** 2;
          count++;
        }
      return Math.sqrt(sum / Math.max(1, count));
    });
    const top = Math.max(...values) || 1;
    return {
      peaks: values.map((value) => Math.max(0.08, value / top)),
      duration: decoded.duration,
    };
  });
  previous = load.then(
    () => {},
    () => {},
  );
  return load;
}
