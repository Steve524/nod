import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [mode, id, ...rest] = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = rest.indexOf(`--${name}`);
  return at === -1 ? fallback : rest[at + 1];
};
if (!['sheet', 'film', 'speed'].includes(mode) || !id)
  throw new Error(
    'Usage: preview.mjs <sheet|film|speed> <character id> [--out folder] [--color id] [--against id] [--software]',
  );

const clay = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../src/web/lib/clay');
const out = resolve(flag('out', mkdtempSync(join(tmpdir(), 'nod-character-'))));
mkdirSync(out, { recursive: true });
const software = rest.includes('--software');
const chrome = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((path) => path && existsSync(path));
if (!chrome) throw new Error('No Chrome found: set CHROME to its binary');

const page = `<!doctype html><script type="module">
const { mode, id, color, against, software } = ${JSON.stringify({ mode, id, color: flag('color', 'pink'), against: flag('against', 'frog'), software })};
const send = (path, body) => fetch(path, { method: 'POST', body });
const fail = (error) => send('/end', 'FAILED: ' + (error?.stack ?? error));
addEventListener('error', (event) => fail(event.error ?? event.message));
addEventListener('unhandledrejection', (event) => fail(event.reason));
let broken;
console.error = (...all) => { broken ??= all.map((one) => one?.stack ?? one).join(' '); };
const { start, draw } = await import('/clay/clay.js');
const { MODELS } = await import('/clay/models.js');
const { CHARACTERS } = await import('/clay/catalog.js');
for (const one of [id, against]) if (!Object.hasOwn(CHARACTERS, one) && !Object.hasOwn(MODELS, one)) throw new Error('Unknown character ' + one + ': add it to catalog.js');
const { Rig, restPose } = await import('/clay/rig.js');
const { COLORS, roles, rgb, BLACK } = await import('/clay/palette.js');
const gl = new OffscreenCanvas(720, 720).getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
start(gl);
const sheetOf = (name) => { const c = roles(name); return Float32Array.from([...c.ramp.flatMap(rgb), ...rgb(c.ink), ...BLACK.ramp.flatMap(rgb)]); };
const cell = document.createElement('canvas').getContext('2d');
let ready;
const show = (who, px, pose = {}, look = {}) => {
  const css = look.css ?? px / 2;
  draw(cell, { px, layers: [{ id: who, grow: 1, seen: 1 }], sheet: sheetOf(look.color ?? color), pose: { ...restPose(), ...pose }, opts: { ground: look.ground ?? false }, eyes: css < 44 ? 1.22 : css < 72 ? 1.1 : 1, size: css }, look.dark ?? true, look.flat ?? false, ready);
  return cell.canvas;
};
for (const who of new Set([id, against])) {
  if (Object.hasOwn(MODELS, who)) continue;
  const loaded = new Promise((done) => (ready = done));
  show(who, 100);
  await loaded;
  if (broken) throw new Error(broken);
}
const picture = document.createElement('canvas');
const g = picture.getContext('2d');
const save = (name, type) => new Promise((done) => picture.toBlob((blob) => send('/file/' + name, blob).then(done), type, 0.95));

if (mode === 'sheet') {
  const thinking = { scrunchL: 1, eyeY: -0.72, eyeScale: 1.04 };
  const both = (mood) => ({ mood, moodL: mood, moodR: mood });
  const big = [
    ['front', {}], ['look left', { eyeX: -0.7 }], ['look right', { eyeX: 0.7 }], ['side', { turn: 75 }], ['back', { turn: 180 }],
    ['half blink', { openL: 0.4, openR: 0.4 }], ['blink', { openL: 0, openR: 0 }], ['happy', both(1)], ['asleep', both(-1)], ['stuck', { scrunchL: 1, scrunchR: 1, eyeY: 0.4, tilt: 4 }],
    ['think left', { ...thinking, eyeX: -0.82, tilt: -6.5 }], ['think right', { ...thinking, eyeX: 0.82, tilt: 6.5 }], ['work', { eyeY: 0.8, openL: 0.74, openR: 0.74 }], ['light', {}, { dark: false, ground: true }], ['flat', {}, { flat: true }],
  ];
  const S = 360;
  picture.width = S * 5; picture.height = S * 3 + 300;
  const back = (light, ...box) => { g.fillStyle = light ? '#fff' : '#17171a'; g.fillRect(...box); };
  back(false, 0, 0, picture.width, picture.height);
  g.font = '18px sans-serif';
  big.forEach(([name, pose, look = {}], i) => {
    const x = (i % 5) * S, y = Math.floor(i / 5) * S, light = look.dark === false;
    back(light, x, y, S, S); g.drawImage(show(id, S, pose, look), x, y);
    g.fillStyle = light ? '#000' : '#fff'; g.fillText(name, x + 10, y + 24);
  });
  for (const [row, light] of [false, true].entries()) {
    let x = 0;
    const y = S * 3 + row * 150;
    back(light, 0, y, picture.width, 150);
    for (const css of [28, 38, 60, 84, 136]) { g.drawImage(show(id, css, {}, { css, dark: !light }), x + 8, y + 7); x += css + 16; }
    for (const one of COLORS) { g.drawImage(show(id, 120, {}, { color: one.id, dark: !light }), x + 8, y + 15); x += 132; }
  }
  await save('sheet.png', 'image/png');
  await send('/end', 'gl error ' + gl.getError());
}

if (mode === 'film') {
  const rigs = [id, against].map((who) => [who, Object.assign(new Rig(), { t: 3 })]);
  const acts = [['idle', 2], ['look', 3], ['thinking', 6], ['working', 2.5], ['asking', 3], ['done', 3], ['stuck', 2.5], ['sleeping', 2.5], ['poke', 1.6]];
  picture.width = 1040; picture.height = 560;
  let n = 0;
  for (const [act, seconds] of acts) {
    for (const [, rig] of rigs) { rig.setState(act === 'look' || act === 'poke' ? 'idle' : act); if (act === 'poke') rig.poke(); }
    for (let i = 0; i < seconds * 30; i++) {
      g.fillStyle = '#17171a'; g.fillRect(0, 0, picture.width, picture.height);
      for (const [at, [who, rig]] of rigs.entries()) {
        rig.look = act === 'look' ? [Math.sin(i / 14) * 0.7, Math.cos(i / 14) * 0.28] : null;
        g.drawImage(show(who, 500, { ...rig.step(1 / 30) }, { ground: true }), 10 + at * 520, 0);
      }
      g.fillStyle = '#fff'; g.font = '24px sans-serif'; g.fillText(act, 20, 540);
      await save(String(n++).padStart(4, '0') + '.jpg', 'image/jpeg');
    }
  }
  await send('/end', n + ' frames at 30 a second');
}

if (mode === 'speed') {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const lines = [info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown renderer'];
  const rounds = software ? 5 : 60, pixel = new Uint8Array(4);
  for (const css of [28, 38, 60, 84, 136, 212]) {
    const row = [String(css).padStart(3) + ' px'];
    for (const who of [id, against]) {
      const times = [];
      for (let r = 0; r < 4; r++) {
        const from = performance.now();
        for (let i = 0; i < rounds; i++) show(who, css * 2, { eyeX: 0.4 + Math.sin(i) * 0.3, scrunchL: 1, breath: i % 3 }, { css });
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        times.push((performance.now() - from) / rounds);
      }
      row.push(who + ' ' + times.slice(1).sort((a, b) => a - b)[1].toFixed(2) + ' ms');
    }
    lines.push(row.join('   '));
  }
  await send('/end', [...lines, 'context lost: ' + gl.isContextLost() + ', gl error ' + gl.getError()].join('\\n'));
}
</script>`;

const types = { '.js': 'text/javascript', '.webp': 'image/webp' };
let finish;
const finished = new Promise((done) => (finish = done));
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (request.method === 'POST') {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const body = Buffer.concat(chunks);
      if (path.startsWith('/file/'))
        writeFileSync(join(out, path.slice(6).replace(/[^\w.]/g, '')), body);
      else console.log(body.toString());
      response.end();
      if (path === '/end') finish(!body.toString().startsWith('FAILED'));
    });
    return;
  }
  if (path === '/') return response.setHeader('content-type', 'text/html').end(page);
  const file = resolve(clay, path.replace(/^\/clay\//, ''));
  if (!path.startsWith('/clay/') || !file.startsWith(clay) || !existsSync(file))
    return response.writeHead(404).end();
  response
    .setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
    .end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const gpu = software
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    ];
const browser = spawn(
  chrome,
  [
    '--headless=new',
    ...gpu,
    '--no-first-run',
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'nod-chrome-'))}`,
    `http://127.0.0.1:${server.address().port}/`,
  ],
  { stdio: 'ignore' },
);
const late = setTimeout(() => {
  console.log('FAILED: no result in 90 seconds');
  finish(false);
}, 90_000);
const worked = await finished;
clearTimeout(late);
browser.kill();
server.close();
if (mode !== 'speed') console.log(out);
process.exit(worked ? 0 : 1);
