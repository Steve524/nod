import { useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { api, errorMessage } from '../lib/api';
import { ChevronDown, CircleAlert, ShieldCheck, ShieldOff } from '../ui/common-icons';
import { Tooltip } from '../ui/tooltip';
import {
  Button,
  keepFocusInside,
  Notice,
  PopoverPositioner,
  PopoverRoot,
  Toggle,
  ToggleGroup,
} from '../ui/ui';
import './skip-approvals.css';

interface SkipApprovalsProps {
  name: string;
  threadId: string;
  botId?: string;
  onChanged(on: boolean): Promise<unknown>;
}

function useSkipApprovals({ threadId, botId, onChanged }: SkipApprovalsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function change(on: boolean) {
    setBusy(true);
    setError('');
    try {
      await api('/api/skip-approvals', {
        method: 'PUT',
        body: JSON.stringify({ threadId, on, ...(botId ? { botId } : {}) }),
      });
      await onChanged(on);
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, change };
}

export function SkipApprovalsButton({ on, ...props }: SkipApprovalsProps & { on: boolean }) {
  const [open, setOpen] = useState(false);
  const popup = useRef<HTMLDivElement>(null);
  const { busy, error, setError, change } = useSkipApprovals(props);
  return (
    <PopoverRoot
      open={open}
      onOpenChange={(value) => {
        if (busy) return;
        setError('');
        setOpen(value);
      }}
    >
      <Tooltip content={on ? 'Skip approvals is on' : 'Skip approvals'} disabled={open}>
        <Popover.Trigger
          render={<Button type="button" variant="ghost" size="icon" />}
          className="skip-approvals-trigger"
          aria-label={`Skip approvals: ${on ? 'on' : 'off'}`}
          data-on={on || undefined}
        >
          {on ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <PopoverPositioner
          className="skip-approvals-positioner"
          side="top"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          collisionAvoidance={{ side: 'shift', align: 'shift' }}
        >
          <Popover.Popup
            ref={popup}
            className="skip-approvals-popup"
            initialFocus={popup}
            onKeyDown={keepFocusInside}
          >
            <Popover.Title className="skip-approvals-title">
              Approvals in this conversation
            </Popover.Title>
            <ToggleGroup
              className="skip-approvals-modes"
              aria-label="Approvals"
              aria-busy={busy || undefined}
              value={[on ? 'skip' : 'ask']}
              onValueChange={([value]) => {
                if (!value || busy) return;
                void change(value === 'skip').then((done) => done && setOpen(false));
              }}
            >
              <Toggle value="ask">
                <ShieldCheck size={16} />
                Ask first
              </Toggle>
              <Toggle value="skip">
                <ShieldOff size={16} className="skip-approvals-off" />
                Skip approvals
              </Toggle>
            </ToggleGroup>
            <Popover.Description className="skip-approvals-risk">
              Skipping lets {props.name} send, post and change things without asking you.{' '}
              <strong>
                A malicious email or web page could trick {props.name} into doing something you
                didn’t want.
              </strong>
            </Popover.Description>
            {error && <Notice kind="error">{error}</Notice>}
            <details className="skip-approvals-more">
              <summary>
                What it covers
                <ChevronDown size={12} />
              </summary>
              <p>
                <strong>Still asks:</strong> deleting, paying, passwords and sign-ins, security and
                sharing settings, Nod’s own settings, your own computer, anything your rules say to
                ask about, and anything unclear. A check decides which kind an action is, and it can
                be wrong.
              </p>
              <p>
                <strong>Covers:</strong> work you start here, including its tasks. Schedules,
                background work, Telegram and WhatsApp still ask.
              </p>
              <p>Use it only for work you would have approved anyway.</p>
            </details>
          </Popover.Popup>
        </PopoverPositioner>
      </Popover.Portal>
    </PopoverRoot>
  );
}

export function SkipApprovalsLine(props: SkipApprovalsProps) {
  const { busy, error, change } = useSkipApprovals(props);
  return (
    <section className="skip-approvals-line" aria-label="Skip approvals">
      <CircleAlert size={16} aria-hidden="true" />
      <p role="status">
        <strong>Skip approvals is on.</strong> {props.name} acts without asking you.
        {error && <span role="alert"> {error}</span>}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label="Turn off Skip approvals"
        disabled={busy}
        onClick={() => void change(false)}
      >
        {busy ? 'Turning off…' : 'Turn off'}
      </Button>
    </section>
  );
}
