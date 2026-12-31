import { blood } from '../shared/blood.ts';

export interface PageSnapshotState {
  url: string;
  lines: string[];
}

function sameDocument(a: string, b: string): boolean {
  if (a === b) return true;
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return ua.origin === ub.origin && ua.pathname === ub.pathname && ua.search === ub.search;
  } catch {
    return false;
  }
}

function computeLineDiff(prev: string[], next: string[]): string | null {
  const ids = new Map<string, number>();
  function encode(lines: string[]) {
    const data = new DataView(new ArrayBuffer(lines.length * 4));
    lines.forEach((line, index) => {
      let id = ids.get(line);
      if (id === undefined) {
        id = ids.size;
        ids.set(line, id);
      }
      data.setUint32(index * 4, id, true);
    });
    return new Uint8Array(data.buffer);
  }

  const mask = blood.text('server_line_diff', encode(prev), encode(next));
  if (!mask) return null;
  const removed = prev.filter((_, index) => mask[index] === '1');
  const added = next.filter((_, index) => mask[prev.length + index] === '1');
  if (!removed.length && !added.length) return '';

  const parts: string[] = [];
  if (removed.length > 0) {
    parts.push(`Removed (${removed.length} lines):`);
    for (const line of removed) parts.push(`- ${line}`);
  }
  if (added.length > 0) {
    parts.push(`Added (${added.length} lines):`);
    for (const line of added) parts.push(`+ ${line}`);
  }
  const output = parts.join('\n');
  const nextChars = next.reduce((total, line) => total + line.length + 1, 0);
  if (nextChars > 0 && output.length > nextChars) return null;
  return output;
}

export function createPageDiffer() {
  let last: PageSnapshotState | undefined;

  return {
    reset() {
      last = undefined;
    },
    format(url: string, text: string, options?: { full?: boolean }): string {
      const lines = text.split('\n');
      const prev = last;
      last = { url, lines };

      if (!options?.full && prev && sameDocument(prev.url, url)) {
        const diff = computeLineDiff(prev.lines, lines);
        if (diff === '') return `URL: ${url}\n(page unchanged)`;
        if (diff !== null) {
          return `URL: ${url}\n(changes since previous view; call snapshot for full page)\n${diff}`;
        }
      }
      return `URL: ${url}\n${text}`;
    },
  };
}
