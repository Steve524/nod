import { blood } from './blood.ts';

const foldedCharacters = [
  'drop',
  'ball',
  'ghost',
  'heart',
  'flower',
  'planet',
  'crystal',
  'pencil',
  'fox',
  'cat',
  'dog',
  'owl',
  'frog',
  'penguin',
  'duck',
] as const;

export const clayCharacters = ['buddy', 'phantom', ...foldedCharacters] as const;

export const nodCharacters = ['nod', ...clayCharacters] as const;

export const clayColors = [
  'pink',
  'tangerine',
  'butter',
  'leaf',
  'mint',
  'sky',
  'iris',
  'ink',
] as const;

export type ClayCharacter = (typeof nodCharacters)[number];
export type ClayColor = (typeof clayColors)[number];

export interface ClayAvatarConfig {
  character: ClayCharacter;
  color: ClayColor;
}

export const defaultNodClayAvatar: ClayAvatarConfig = { character: 'nod', color: 'pink' };
export const defaultBotClayAvatar: ClayAvatarConfig = { character: 'ball', color: 'pink' };
const buddyClayAvatar: ClayAvatarConfig = { character: 'buddy', color: 'pink' };

const formerLookalikes: Record<string, ClayCharacter> = {
  sphere: 'ball',
  diamond: 'crystal',
  'crystal-kite': 'crystal',
  'crystal-scoop-wide': 'crystal',
  clover: 'flower',
  bear: 'dog',
  'penguin-2': 'penguin',
  'pixel-heart': 'heart',
  'pixel-cat': 'cat',
};

const formerCharacters = new Set([
  'blob',
  'pill',
  'bolt',
  'star',
  'cube',
  'hexagon',
  'triangle',
  'robot',
  'pet',
  'rover',
  'computer',
  'ufo-2',
  'helmet',
  'mushroom',
  'floppy',
  'elephant',
  'octopus',
  'hedgehog',
  'phone',
  'tv',
  'monitor',
  'handheld',
  'top',
  'unicycle',
  'floppy-bot',
  'cloud',
  'invader',
  'pixel-skull',
  'pixel-slime',
  'pixel-rocket',
  'pixel-cactus',
  'pixel-potion',
  'pixel-star',
]);

function formerCharacter(saved: string, value: string): ClayCharacter | null {
  if (Object.hasOwn(formerLookalikes, saved)) return formerLookalikes[saved]!;
  if (!formerCharacters.has(saved)) return null;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return foldedCharacters[(hash >>> 0) % foldedCharacters.length]!;
}

const characterSet = new Set<string>(clayCharacters);
const colorSet = new Set<string>(clayColors);
const formerBuddy = 'nod-buddy';
const formerAccessory = /^[hfb]=[a-z]+$/;

const folded = foldedCharacters.join(':');
const colors = clayColors.join(':');

function parseAvatar(value: string, allowNod: boolean): ClayAvatarConfig | null {
  const result = blood.text('text_clay_avatar', value, folded, colors, Number(allowNod));
  if (!result) return null;
  if (result === 'buddy') return buddyClayAvatar;
  const [character, color] = result.split(':') as [ClayCharacter, ClayColor];
  return { character, color };
}

export function formatClayAvatar(config: ClayAvatarConfig): string {
  return `clay:${config.character}:${config.color}`;
}

export function parseClayAvatar(value: string): ClayAvatarConfig | null {
  if (import.meta.env?.SSR !== false) return parseAvatar(value, false);
  if (value === formerBuddy) return buddyClayAvatar;
  if (!value.startsWith('clay:')) return null;
  const [, saved, color, ...rest] = value.split(':');
  if (!saved || !color || !colorSet.has(color) || rest.length > 3) return null;
  if (!rest.every((part) => formerAccessory.test(part))) return null;
  const character = characterSet.has(saved)
    ? (saved as ClayCharacter)
    : formerCharacter(saved, value);
  if (!character) return null;
  return { character, color: color as ClayColor };
}

export function parseNodClayAvatar(value = ''): ClayAvatarConfig {
  if (import.meta.env?.SSR !== false) return parseAvatar(value, true) ?? defaultNodClayAvatar;
  const [kind, character, color = ''] = value.split(':');
  if (kind === 'clay' && character === 'nod' && colorSet.has(color))
    return { character, color: color as ClayColor };
  return parseClayAvatar(value) ?? defaultNodClayAvatar;
}

export function isClayAvatar(value: string): boolean {
  return parseClayAvatar(value) !== null;
}

export const defaultBotClayPresets: readonly string[] = [
  'owl:mint',
  'fox:tangerine',
  'duck:butter',
  'dog:sky',
  'cat:iris',
  'frog:leaf',
  'ghost:ink',
  'penguin:sky',
  'flower:pink',
].map((preset) => `clay:${preset}`);

export function pickBotClayAvatar(usedAvatars: readonly string[]): string {
  if (import.meta.env?.SSR === false) {
    const used = new Set(usedAvatars);
    const free = defaultBotClayPresets.filter((preset) => !used.has(preset));
    const choices = free.length ? free : defaultBotClayPresets;
    return choices[Math.floor(Math.random() * choices.length)]!;
  }
  return blood.text(
    'text_pick_clay_avatar',
    JSON.stringify(usedAvatars),
    defaultBotClayPresets.join('\n'),
    Math.random(),
  );
}
