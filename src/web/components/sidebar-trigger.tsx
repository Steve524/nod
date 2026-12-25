import { Menu } from '../ui/common-icons';
import { Button } from '../ui/ui';
import './sidebar-trigger.css';

export function SidebarTrigger() {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="sidebar-trigger"
      aria-label="Open sidebar"
      onClick={() => window.dispatchEvent(new Event('nod:toggle-sidebar'))}
    >
      <Menu size={20} aria-hidden="true" />
    </Button>
  );
}
