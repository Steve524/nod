import type { T3Devices } from '../../shared/contracts';
import { usePageData } from '../hooks/use-page-data';
import { ActionMenu, ActionMenuItem } from '../ui/action-menu';
import { Monitor } from '../ui/icons';
import { Button, Loading, Notice } from '../ui/ui';

function DeviceList({ onPick }: { onPick(name: string): void }) {
  const { data, error } = usePageData<T3Devices>('/api/apps/t3code/devices');
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <Loading label="Finding your devices…" />;
  return (
    <>
      {data.devices.map((device) => (
        <ActionMenuItem
          key={device.id}
          textValue={device.name}
          disabled={!device.online}
          onClick={() => onPick(device.name)}
        >
          <Monitor size={16} />
          <span>
            {device.name}
            {!device.online && <small>Can’t be reached</small>}
          </span>
        </ActionMenuItem>
      ))}
      {data.unavailable.map((reason) => (
        <Notice key={reason}>{reason}</Notice>
      ))}
    </>
  );
}

export default function DevicePicker({ onPick }: { onPick(name: string): void }) {
  return (
    <ActionMenu
      label="Choose a device"
      side="top"
      trigger={
        <Button type="button" variant="ghost" size="icon" title="Choose a T3 Code device">
          <Monitor size={16} />
        </Button>
      }
    >
      {(close) => (
        <DeviceList
          onPick={(name) => {
            close();
            onPick(name);
          }}
        />
      )}
    </ActionMenu>
  );
}
