import { z } from 'zod';
import type { T3Devices } from '../shared/contracts.ts';
import { t3Result } from './t3-threads.ts';

const label = z
  .string()
  .transform((value) =>
    [...value.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 80).join('').trimEnd(),
  )
  .pipe(z.string().min(1));
const environmentId = z.string().regex(/^[\w.:-]+$/);
const own = z.object({ environmentId, label });
const linked = z.object({
  links: z.array(z.object({ environmentId, label, status: z.string() })),
});

export async function listT3Devices(
  accounts: Array<{ name: string; call: (tool: string) => Promise<unknown> }>,
): Promise<T3Devices> {
  const devices = new Map<string, T3Devices['devices'][number]>();
  const unavailable: string[] = [];
  const results = await Promise.allSettled(
    accounts.map(async ({ call }) => {
      const [machine, network] = await Promise.all([
        call('t3_environment_read').then((result) => t3Result(own, result)),
        call('t3_environment_links').then((result) => t3Result(linked, result)),
      ]);
      return [
        { id: machine.environmentId, name: machine.label, online: true },
        ...network.links.map((link) => ({
          id: link.environmentId,
          name: link.label,
          online: link.status === 'reachable',
        })),
      ];
    }),
  );
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
      unavailable.push(`${accounts[index].name}: ${reason.slice(0, 300)}`);
      return;
    }
    for (const device of result.value)
      if (!devices.get(device.id)?.online) devices.set(device.id, device);
  });
  const all = [...devices.values()];
  return {
    devices: all.map((device) =>
      all.some((other) => other !== device && other.name === device.name)
        ? { ...device, name: `${device.name} (${device.id.slice(0, 8)})` }
        : device,
    ),
    unavailable,
  };
}
