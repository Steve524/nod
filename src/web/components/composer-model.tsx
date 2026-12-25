import { lazy, Suspense, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import type { Bot } from '../../shared/bots';
import { effortNames, type ModelsResponse } from '../../shared/models';
import { currentModel } from '../hooks/use-models';
import { usePageData } from '../hooks/use-page-data';
import { ChevronDown, Plus, Zap } from '../ui/common-icons';
import { Button, keepFocusInside, PopoverPositioner, PopoverRoot } from '../ui/ui';
import { ModelProviderLogo } from './model-provider-logo';
import './composer-model.css';

const ComposerModelMenu = lazy(() => import('./composer-model-menu'));

export default function ComposerModel({ chat }: { chat?: Bot }) {
  const { data } = usePageData<ModelsResponse>('/api/models');
  const [open, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  if (!data) return null;
  if (!data.connections.some((item) => item.status === 'connected' && item.models.length))
    return (
      <Button
        variant="ghost"
        size="sm"
        className="composer-model-trigger"
        render={<a href="/settings/models" />}
      >
        <Plus size={16} />
        Connect a model
      </Button>
    );
  const { selected, source, model } = currentModel(data, chat);
  const family = /^\S+(?=\s+\S)/.exec(model?.name ?? '')?.[0] ?? '';
  const effort = selected && model && model.efforts.length > 1 ? effortNames[selected.effort] : '';
  const fast = !!(selected?.fast && model?.fast);
  return (
    <PopoverRoot open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={<Button type="button" variant="ghost" size="sm" />}
        className="composer-model-trigger"
        aria-label={[
          `Model: ${model?.name ?? 'none chosen'}`,
          effort && `${effort} effort`,
          fast && 'fast mode on',
        ]
          .filter(Boolean)
          .join(', ')}
      >
        {source && model && <ModelProviderLogo provider={source.provider} />}
        <span className="composer-model-name">
          {family && <span className="composer-model-family">{family} </span>}
          {model ? model.name.slice(family.length).trim() : 'Choose a model'}
        </span>
        {effort && <span className="composer-model-effort">{effort}</span>}
        {fast && <Zap size={12} solid />}
        <ChevronDown size={12} />
      </Popover.Trigger>
      <Popover.Portal>
        <PopoverPositioner
          className="composer-model-positioner"
          align="start"
          side="top"
          sideOffset={8}
          collisionPadding={12}
          collisionAvoidance={{ side: 'shift', align: 'shift' }}
        >
          <Popover.Popup
            ref={popup}
            className="composer-model-popup"
            aria-label="Choose a model"
            initialFocus={popup}
            onKeyDown={keepFocusInside}
          >
            <Suspense fallback={<div className="composer-model-body" aria-busy="true" />}>
              <ComposerModelMenu chat={chat} />
            </Suspense>
          </Popover.Popup>
        </PopoverPositioner>
      </Popover.Portal>
    </PopoverRoot>
  );
}
