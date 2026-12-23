export interface AgentStep {
  tool: string;
  args: unknown;
  text: string;
  failed?: boolean;
  read?: string[];
}

export interface SentDetail {
  kind: 'link' | 'email' | 'amount';
  key: string;
  text: string;
  needles?: string[];
  value?: number;
  tolerance?: number;
}

export const heldOpening = 'Held for a check. Nothing was sent and this step did not run.';

const codes =
  'usd|eur|gbp|jpy|chf|cad|aud|nzd|sek|nok|dkk|pln|czk|huf|ron|inr|cny|brl|mxn|sgd|hkd|zar|ils|try|aed|kr|zł|kč|ft';
const symbols = '[$€£¥₹₩₽₺₫₴₪฿₦₱]';
const scale = '(?:\\s?(k|m|mm|bn|b|thousand|million|billion)(?![\\p{L}\\d]))?';
const grouped = "\\d+(?:[.,'’\\u00a0\\u202f]\\d{3})*(?:[.,]\\d{1,2})?(?![\\d])";
const spaced = '\\d{1,3}(?: \\d{3})+(?!\\d)(?:[.,]\\d{1,2})?(?!\\d)';
const amountPattern = new RegExp(
  `(?:${symbols}|(?<![\\p{L}\\d])(?:${codes}))\\s?(${spaced}|${grouped})${scale}` +
    `|(?<![\\p{L}\\d.,])(${spaced}|${grouped})${scale}\\s?(?:${symbols}|(?:${codes}|dollars?|euros?)(?![\\p{L}\\d]))`,
  'giu',
);
const everydayWord = /(?<!\p{L})(?:[Tt]ry|[Rr]on|ft|FT|[Cc]ad|[Ss]ek)(?!\p{L})/u;
const numberPattern =
  /\d[\d.,'’\u00a0\u202f]*(?: \d{3}(?!\d)[\d.,]*)*(?: ?(?:thousand|million|billion|bn|mm|[kmb])(?![a-z\d]))?/g;
const centsPattern =
  /"\w*(?:amount|price|total|cost|balance|cents|fee|due|tax|paid)\w*"\s*:\s*"?(\d{3,})(?![\d.,])/gi;
const columnPattern = /"(\w+)"\s*:\s*"?[^\d"{[\]}:,-]{0,4}(\d[\d.,]*)/g;
const linkPattern = /(?:https?:\/\/|(?<![\w.@/-])www\.)[^\s<>"'`|)\]}\\]+/gi;
const emailPattern = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const longId = /[\w-]{16,}/g;
const tracking = /^(?:utm_\w+|usp|gclid|fbclid|mc_[ce]id|igshid|si)$/i;
const markupHosts = /^(?:w3\.org|schemas\.microsoft\.com|schemas\.openxmlformats\.org)(?:\/|$)/;
const absent =
  /\b(?:not found|no (?:results?|match(?:es)?|contacts?|messages?)\b|(?:does not|doesn[’']t) exist|(?:could not|couldn[’']t) find|failed to (?:fetch|load)|(?:error|http|status)\W{0,3}404\b)|"(?:results|messages|items|contacts|connections|people|matches|records)"\s*:\s*\[\s*\]/i;

const scales: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mm: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

function decoded(text: string) {
  return text
    .replace(/\\u([0-9a-f]{4})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/\\+([/"])/g, '$1')
    .replace(/\\+[nrt]/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ');
}

const hostLowered = (address: string) => address.replace(/^[^/?]*/, (host) => host.toLowerCase());

function readings(raw: string, suffix?: string) {
  const multiplier = scales[suffix?.toLowerCase() ?? ''] ?? 1;
  const digits = raw.replace(/[ '’\u00a0\u202f]/g, '');
  const marks = digits.match(/[.,]/g) ?? [];
  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  const whole = Number(digits.replace(/[.,]/g, ''));
  if (last < 0) return [whole * multiplier];
  const decimals = digits.length - last - 1;
  const decimal = Number(`${digits.slice(0, last).replace(/[.,]/g, '')}.${digits.slice(last + 1)}`);
  const mixed = new Set(marks).size > 1;
  if (mixed) return [decimal * multiplier];
  if (marks.length > 1) return [whole * multiplier];
  return decimals === 3 && multiplier === 1 ? [whole, decimal] : [decimal * multiplier];
}

function link(raw: string): SentDetail | undefined {
  const text = raw.replace(/[.,;:!?*_~]+$/, '');
  const bare = hostLowered(
    decoded(text)
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/#.*$/, ''),
  );
  const [path = '', query = ''] = bare.split(/\?(.*)/s);
  const kept = query
    .split('&')
    .filter((part) => part && !tracking.test(part.split('=')[0]!))
    .sort()
    .join('&');
  const page = path.replace(/\/+$/, '');
  if (!page || markupHosts.test(page)) return undefined;
  const key = kept ? `${page}?${kept}` : page;
  return { kind: 'link', key: `link:${key}`, text, needles: [...new Set([key, bare])] };
}

export function sentDetails(texts: string[]): SentDetail[] {
  const found = new Map<string, SentDetail>();
  const add = (detail: SentDetail | undefined) => {
    if (detail && !found.has(detail.key)) found.set(detail.key, detail);
  };
  for (const original of texts) {
    const text = original.replace(/&amp;/gi, '&').replace(/&nbsp;/gi, '\u00a0');
    for (const [raw] of text.matchAll(linkPattern)) add(link(raw));
    const rest = text.replace(linkPattern, ' ');
    for (const [raw] of rest.matchAll(emailPattern))
      add({ kind: 'email', key: `email:${raw.toLowerCase()}`, text: raw });
    for (const match of rest.matchAll(amountPattern)) {
      if (everydayWord.test(match[0])) continue;
      const number = match[1] ?? match[3]!;
      const suffix = match[2] ?? match[4];
      const value = readings(number, suffix)[0]!;
      if (!value) continue;
      const decimals = /[.,](\d{1,2})$/.exec(number)?.[1]?.length ?? 0;
      const tolerance = suffix
        ? (scales[suffix.toLowerCase()]! * 10 ** -decimals) / 2
        : decimals
          ? 0.0051
          : 0.999;
      add({ kind: 'amount', key: `amount:${value}`, text: match[0].trim(), value, tolerance });
    }
  }
  return [...found.values()];
}

export function sentTexts(value: unknown, key = ''): string[] {
  if (typeof value === 'string')
    return /(?:^|_)ids?$|(?:connection|path)Id$/i.test(key) ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((item) => sentTexts(item, key));
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([name, item]) => sentTexts(item, name));
  return [];
}

const near = (detail: SentDetail, value: number) =>
  Math.abs(detail.value! - value) <= detail.tolerance!;

function hasPhrase({ text, raw }: Source, phrase: string, kind: 'link' | 'email') {
  const needle = phrase.toLowerCase();
  const host = kind === 'link' && !/[/?]/.test(needle);
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
    const before = text[at - 1] ?? ' ';
    const after = text.slice(at + needle.length, at + needle.length + 2);
    if (kind === 'email') {
      if (!/[a-z0-9._%+-]/.test(before) && !/^(?:[a-z0-9-]|\.[a-z0-9])/.test(after)) return true;
      continue;
    }
    if (/[a-z0-9_-]/.test(before)) continue;
    if (hostLowered(raw.slice(at, at + needle.length)) !== phrase) continue;
    if (/[.@]/.test(before) && !host && !text.slice(0, at).endsWith('www.')) continue;
    if (/^(?:[a-z0-9_%~+=&-]|\.[a-z0-9])/.test(after)) continue;
    if (/^\/[a-z0-9_%~.-]/.test(after) && !host) continue;
    return true;
  }
  return false;
}

export interface Source {
  text: string;
  raw: string;
  links(): Set<string>;
  numbers(): Set<number>;
  totals(): Set<number>;
}

const codeBefore = new RegExp(`(?:^|[^\\p{L}\\d])(?:${codes})$`, 'u');
const currencyBefore = new RegExp(`(?:${symbols}|(?:^|[^\\p{L}\\d])(?:${codes})) ?$`, 'u');
const currencyAfter = new RegExp(`^ ?(?:${symbols}|(?:${codes})(?![\\p{L}\\d]))`, 'u');
const oneNumber = /^\d+(?:[., '’\u00a0\u202f]\d{3})*(?:[.,]\d{0,2})?$/;
const numberSuffix = /^(.*?) ?([a-z]+)$/;

function amounts(raw: string, whole: boolean) {
  const [, digits = raw, suffix] = numberSuffix.exec(raw) ?? [];
  const parts = !whole && digits.includes(' ') ? digits.split(' ') : [];
  return [digits, ...parts, ...(oneNumber.test(digits) ? [] : digits.split(','))]
    .filter((part) => /\d/.test(part))
    .map((part) => part.replace(/[^\d]+$/, ''))
    .flatMap((part) => [...readings(part, suffix), ...(suffix ? readings(part) : [])]);
}

export function source(original: string): Source {
  const raw = decoded(original);
  const text = raw.toLowerCase();
  let links: Set<string> | undefined;
  let numbers: Set<number> | undefined;
  let totals: Set<number> | undefined;
  return {
    text,
    raw,
    links: () =>
      (links ??= new Set([...raw.matchAll(linkPattern)].map(([found]) => link(found)?.key ?? ''))),
    numbers() {
      if (numbers) return numbers;
      const found = new Map<string, boolean>();
      for (const { 0: match, index } of text.matchAll(numberPattern)) {
        const before = text.slice(Math.max(0, index - 6), index);
        if (/[\p{L}_.]$/u.test(before) && !codeBefore.test(before)) continue;
        const whole =
          currencyBefore.test(before) ||
          currencyAfter.test(text.slice(index + match.length, index + match.length + 8));
        found.set(match, whole && found.get(match) !== false);
      }
      numbers = new Set([...found].flatMap(([match, whole]) => amounts(match, whole)));
      for (const [, cents] of text.matchAll(centsPattern)) numbers.add(Number(cents) / 100);
      return numbers;
    },
    totals() {
      if (totals) return totals;
      const columns = new Map<string, number[]>();
      for (const [, name, raw] of text.matchAll(columnPattern)) {
        const values = columns.get(name!) ?? [];
        values.push(readings(raw!.replace(/[.,]+$/, ''))[0]!);
        columns.set(name!, values);
      }
      totals = new Set(
        [...columns.values()].flatMap((values) =>
          values.length > 1 ? [values.reduce((total, value) => total + value, 0)] : [],
        ),
      );
      return totals;
    },
  };
}

const amongst = (detail: SentDetail, values: Set<number>) => {
  for (const value of values) if (near(detail, value)) return true;
  return false;
};

export function mentions(source: Source, detail: SentDetail): boolean {
  if (detail.kind === 'email') return hasPhrase(source, detail.key.slice(6), 'email');
  if (detail.kind === 'link') {
    if (source.links().has(detail.key)) return true;
    if (detail.needles!.some((needle) => hasPhrase(source, needle, 'link'))) return true;
    const ids = (detail.key.slice(5).match(longId) ?? []).filter((id) => /\d/.test(id));
    return ids.length > 0 && ids.every((id) => source.raw.includes(id));
  }
  return amongst(detail, source.numbers());
}

function shownArithmetic(detail: SentDetail, known: number[], factors: number[]) {
  const values = known.slice(0, 12);
  const sums = [{ total: 0, count: 0 }];
  for (const value of values)
    sums.push(...sums.map(({ total, count }) => ({ total: total + value, count: count + 1 })));
  if (sums.some(({ total, count }) => count > 1 && near(detail, total))) return true;
  return values.some(
    (value) =>
      values.some((other) => other !== value && near(detail, value - other)) ||
      factors.some((factor) =>
        [
          value * factor,
          value / factor,
          (value * factor) / 100,
          value * (1 - factor / 100),
          value * (1 + factor / 100),
        ].some((result) => near(detail, result)),
      ),
  );
}

const readVerbs = new Set(
  'GET LIST SEARCH FETCH FIND READ QUERY RETRIEVE LOOKUP DOWNLOAD CHECK VIEW SHOW'.split(' '),
);
const sendVerbs = new Set(
  'SEND SENT REPLY FORWARD POST REPOST TWEET COMMENT COMMENTS PUBLISH RESPOND'.split(' '),
);
const otherVerbs = new Set(
  'CREATE UPDATE DELETE REMOVE EDIT PATCH ADD MOVE MARK SCHEDULE UNPUBLISH HIDE'.split(' '),
);

const words = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);

const sentKinds = /^(?:MESSAGE|E?MAIL|POST|TWEET|COMMENT|STATUSE)S?$|^REPL(?:Y|IES)$/;

function called(action: string, args: Record<string, unknown>) {
  if (action === 'CONNECTED_MCP_CALL')
    return { names: words(String(args.tool ?? '')), content: args.input };
  if (action === 'CONNECTED_HTTP') {
    const read = !args.method || args.method === 'GET';
    const path = words(String(args.path ?? '').split('?')[0]!);
    if (read || (args.method === 'POST' && readVerbs.has(path.at(-1) ?? '')))
      return { names: ['GET'], content: args.body };
    const sends = args.method === 'POST' && path.some((word) => sentKinds.test(word));
    return { names: sends ? ['SEND', ...path] : path, content: args.body };
  }
  if (action === 'CONNECTED_CLI') {
    const argv = Array.isArray(args.argv) ? args.argv.map(String) : [];
    return { names: argv.slice(0, 3).flatMap(words), content: argv };
  }
  return { names: words(action).slice(1), content: args };
}

const firstVerb = (names: string[]) =>
  names.find((word) => readVerbs.has(word) || sendVerbs.has(word) || otherVerbs.has(word));

const record = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function appCall(step: AgentStep) {
  if (step.tool.startsWith('mcp__'))
    return called('CONNECTED_MCP_CALL', {
      tool: step.tool.split('__').slice(2).join('__'),
      input: step.args,
    });
  const { action, args } = record(step.args);
  return step.tool === 'apps'
    ? called(String(action ?? '').toUpperCase(), record(args))
    : undefined;
}

export function outgoing(action: string, args: Record<string, unknown>) {
  const { names, content } = called(action, args);
  const verb = firstVerb(names);
  if (!verb || readVerbs.has(verb)) return undefined;
  if (['DELETE', 'REMOVE', 'UNPUBLISH', 'HIDE', 'MARK'].includes(verb)) return undefined;
  if (names.includes('DRAFT') && !names.includes('SEND')) return undefined;
  const sends =
    names.some((word) => sendVerbs.has(word)) ||
    (verb === 'SCHEDULE' && names.some((word) => /^(?:MESSAGE|EMAIL)$/.test(word)));
  return sends ? { content, draft: names.includes('DRAFT') } : undefined;
}

export function draftedContent(sent: unknown, steps: AgentStep[]) {
  const ids = Object.entries(record(sent)).flatMap(([name, value]) =>
    /draft/i.test(name) && typeof value === 'string' && value.length > 3 ? [value] : [],
  );
  const drafts = steps.flatMap((step) => {
    const call = step.failed ? undefined : appCall(step);
    if (!call?.names.includes('DRAFT') || readVerbs.has(firstVerb(call.names) ?? '')) return [];
    const seen = `${JSON.stringify(call.content)}\n${step.text}`;
    return ids.some((id) => seen.includes(id)) ? [record(call.content)] : [];
  });
  return Object.assign({}, ...drafts) as Record<string, unknown>;
}

const inside = new Set('bash read ls find grep write edit codemode browser_run'.split(' '));
const silent = new Set(
  'send_message ask_user task bot react_to_message share_file create_audio pay nod_tool_search tool_search'.split(
    ' ',
  ),
);
const pages = new Set(['fetch_content', 'browser', 'nod_browser', 'chrome']);
const typing = /^(?:type|fill|press|select|evaluate|upload|find_type)$/;

function writes(step: AgentStep) {
  const call = appCall(step);
  if (call) return !readVerbs.has(firstVerb(call.names) ?? '');
  const action = String(record(step.args).action ?? '');
  if (['browser', 'nod_browser', 'chrome', 'computer'].includes(step.tool))
    return typing.test(action);
  if (!action) return false;
  return !words(action).some((word) => readVerbs.has(word));
}

const createdId = /"\w*id"\s*:\s*"?(?!null\b|true\b|false\b)([^"\s,}\]]{4,})/gi;

interface ReadStep {
  step: AgentStep;
  own: Source;
  shown: Source;
}

const readSteps = (steps: AgentStep[]): ReadStep[] =>
  steps
    .filter(
      (step) =>
        !step.failed &&
        !silent.has(step.tool) &&
        !step.text.startsWith(heldOpening) &&
        !(step.tool === 'memory' && record(step.args).action === 'history_search'),
    )
    .map((step) => ({
      step,
      own: source(JSON.stringify(step.args ?? '')),
      shown: source(step.text),
    }));

function hasSource(detail: SentDetail, known: Source[], steps: ReadStep[]): boolean {
  if (known.some((text) => mentions(text, detail))) return true;
  let written = false;
  let published = false;
  const ownIds = new Set<string>();
  for (const { step, own: input, shown: output } of steps) {
    if (step.tool === 'delegate') {
      if (step.read?.includes(detail.key)) return true;
      continue;
    }
    const own = mentions(input, detail);
    const shown = mentions(output, detail);
    if (inside.has(step.tool)) {
      if (shown && !own && !written) return true;
      written ||= own;
      continue;
    }
    const write = writes(step);
    const readsOwn =
      published &&
      (!ownIds.size || [...ownIds].some((id) => output.raw.includes(id) || input.raw.includes(id)));
    const missing = own && absent.test(step.text.slice(0, 2_000));
    if (shown && !readsOwn && !(own && write) && !missing) return true;
    if (own && !write && !missing && detail.kind === 'link' && pages.has(step.tool)) return true;
    if (detail.kind === 'amount' && !write && !own && !readsOwn && amongst(detail, output.totals()))
      return true;
    if (own && write) {
      published = true;
      for (const [, id] of output.raw.matchAll(createdId)) ownIds.add(id!);
    }
  }
  return false;
}

export function withoutSource(texts: string[], known: string[], steps: AgentStep[]): SentDetail[] {
  const details = sentDetails(texts);
  if (!details.length) return [];
  const said = known.map(source);
  const read = readSteps(steps);
  let missing = details.filter((detail) => !hasSource(detail, said, read));
  const amounts = details.filter((detail) => detail.kind === 'amount' && !missing.includes(detail));
  const factors = [
    ...new Set(
      texts.flatMap((text) =>
        [
          ...text
            .replace(amountPattern, ' ')
            .matchAll(/(?<![\w.,])\d{1,3}(?:[.,]\d{1,2})?(?![\w])/g),
        ].map(([raw]) => readings(raw)[0]!),
      ),
    ),
  ]
    .filter((factor) => factor > 1)
    .slice(0, 20);
  for (;;) {
    const next = missing.find(
      (detail) =>
        detail.kind === 'amount' &&
        shownArithmetic(
          detail,
          amounts.map(({ value }) => value!),
          factors,
        ),
    );
    if (!next) return missing;
    missing = missing.filter((detail) => detail !== next);
    amounts.push(next);
  }
}
