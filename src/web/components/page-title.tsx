import type { ReactNode } from 'react';
import { sidebarItems } from '../lib/navigation';
import { SidebarTrigger } from './sidebar-trigger';
import './page-title.css';

export function PageHeader({ path, children }: { path: string; children?: ReactNode }) {
  const item = sidebarItems.find((entry) => entry.path === path && entry.path !== '/');
  if (!item)
    return (
      <header className="page-header is-bare">
        <SidebarTrigger />
      </header>
    );
  return (
    <header className="page-header">
      <SidebarTrigger />
      <h1>{item.label}</h1>
      {children}
    </header>
  );
}
