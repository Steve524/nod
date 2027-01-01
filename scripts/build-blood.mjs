import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const cwd = new URL('../blood/', import.meta.url);
execFileSync(
  'blood',
  ['build', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '-o', 'nod.wasm'],
  { cwd, stdio: 'inherit' },
);
const bytes = readFileSync(new URL('nod.wasm', cwd));
const wasm = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(wasm).length)
  throw new Error('Nod Blood must run without host imports.');
writeFileSync(
  new URL('../src/shared/blood.generated.ts', cwd),
  "export default '" + bytes.toString('base64') + "';\n",
);
