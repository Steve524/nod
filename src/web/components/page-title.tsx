import type { ReactNode } from 'react';
import { Menu } from '../ui/common-icons';
import { Button } from '../ui/controls';
import { sidebarItems } from '../lib/navigation';
import './page-title.css';

const subtitles: Record<string, string> = {
  '/tasks': 'Every schedule in one place.',
};

export const pagesWithOwnHeader = new Set(['/artifacts', '/apps', '/channels']);

export function SidebarButton() {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="sidebar-button"
      aria-label="Open sidebar"
      onClick={() => window.dispatchEvent(new Event('nod:toggle-sidebar'))}
    >
      <Menu size={18} aria-hidden="true" />
    </Button>
  );
}

export function PageHeader({
  path,
  large = false,
  children,
}: {
  path: string;
  large?: boolean;
  children?: ReactNode;
}) {
  const item = sidebarItems.find((entry) => entry.path === path && entry.path !== '/');
  if (!item) return null;
  return (
    <header className={large ? 'chat-header page-header is-large' : 'chat-header page-header'}>
      <SidebarButton />
      <div className="chat-header-copy">
        <h1>{item.label}</h1>
        {subtitles[path] && <p>{subtitles[path]}</p>}
      </div>
      {children}
    </header>
  );
}
