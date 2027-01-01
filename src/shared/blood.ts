import source from './blood.generated.ts';

type Input = number | string | Uint8Array | Uint16Array | Float32Array;
type Kernel = Record<string, (...args: number[]) => number> & { memory: WebAssembly.Memory };

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
let module: WebAssembly.Module | undefined;
let instance: Kernel | undefined;

function load() {
  module ??=
    typeof source === 'string'
      ? new WebAssembly.Module(Uint8Array.from(atob(source), (c) => c.charCodeAt(0)))
      : source;
  const exports = new WebAssembly.Instance(module).exports as Kernel;
  exports.__wasm_call_ctors?.();
  return exports;
}

function invoke(name: string, inputs: Input[], output: boolean) {
  const kernel = (instance ??= load());
  const args: number[] = [];
  const buffers: [number, number][] = [];
  function allocate(size: number) {
    const address = kernel.blood_alloc!(size, 16) >>> 0;
    if (!address) throw new RangeError('Blood allocation failed.');
    buffers.push([address, size]);
    return address;
  }
  try {
    let capacity = 256;
    for (const input of inputs) {
      if (typeof input === 'number') {
        args.push(input);
        continue;
      }
      const bytes = typeof input === 'string' ? encoder.encode(input) : input;
      const address = allocate(Math.max(1, bytes.byteLength));
      new Uint8Array(kernel.memory.buffer, address, bytes.byteLength).set(
        new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      );
      args.push(address, bytes.length);
      capacity += bytes.byteLength;
    }
    const run = kernel[name]!;
    if (!output) return run(...args);
    let address = allocate(capacity);
    let length = run(...args, address, capacity);
    if (length < 0) {
      capacity = -length;
      address = allocate(capacity);
      length = run(...args, address, capacity);
    }
    if (length < 0 || length > capacity) throw new RangeError('Invalid Blood output size.');
    return new Uint8Array(kernel.memory.buffer, address, length).slice();
  } catch (error) {
    instance = undefined;
    throw error;
  } finally {
    if (instance) {
      for (const [address, size] of buffers) {
        new Uint8Array(kernel.memory.buffer, address, size).fill(0);
        kernel.blood_free!(address, size);
      }
    }
  }
}

export const blood = {
  number: (name: string, ...args: Input[]) => invoke(name, args, false) as number,
  bytes: (name: string, ...args: Input[]) => invoke(name, args, true) as Uint8Array,
  text: (name: string, ...args: Input[]) => decoder.decode(invoke(name, args, true) as Uint8Array),
};
