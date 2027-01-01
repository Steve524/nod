import { blood } from '../../shared/blood.ts';

function normalize(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function units(value: string) {
  const result = new Uint16Array(value.length);
  for (let i = 0; i < value.length; i++) result[i] = value.charCodeAt(i);
  return result;
}

export function indexApps<
  T extends { name: string; description: string; category: string; slug?: string },
>(apps: T[]) {
  let rows: Uint16Array | undefined;
  return (query: string) => {
    const term = normalize(query);
    if (!term || !apps.length) return apps;
    rows ??= units(
      apps
        .map((app) =>
          [
            normalize(app.name),
            normalize(app.slug ?? ''),
            normalize(app.description + ' ' + app.category),
            '',
          ].join('\0'),
        )
        .join(''),
    );
    const data = blood.bytes('nod_search', rows, units(term));
    const ranks = new DataView(data.buffer);
    const matches: { app: T; rank: number }[] = [];
    apps.forEach((app, index) => {
      const rank = ranks.getUint32(index * 4, true);
      if (rank) matches.push({ app, rank });
    });
    return matches.sort((a, b) => a.rank - b.rank).map(({ app }) => app);
  };
}
