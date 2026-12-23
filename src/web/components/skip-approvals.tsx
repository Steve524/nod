import { useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { CircleAlert, ShieldCheck } from '../ui/common-icons';
import {
  AlertDialog,
  AlertDialogTrigger,
  Button,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Notice,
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

export function SkipApprovalsButton(props: SkipApprovalsProps) {
  const [open, setOpen] = useState(false);
  const { busy, error, setError, change } = useSkipApprovals(props);
  return (
    <AlertDialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Skip approvals"
            title="Skip approvals in this conversation"
            onClick={() => setError('')}
          />
        }
      >
        <ShieldCheck size={16} />
      </AlertDialogTrigger>
      <DialogContent className="skip-approvals-dialog">
        <DialogTitle>Skip approvals in this conversation?</DialogTitle>
        <DialogDescription render={<div />} className="skip-approvals-means">
          <p>{props.name} will send, post and change things without asking you first.</p>
          <p>
            <strong>The risk:</strong> a malicious email or web page could trick {props.name} into
            doing something you didn’t want, and nobody would ask you. Use it only for work you
            would have approved anyway.
          </p>
          <p>
            <strong>Still asks:</strong> deleting, paying, passwords and sign-ins, security and
            sharing settings, Nod’s own settings, your own computer, anything your rules say to ask
            about, and anything unclear. A check decides which kind an action is, and it can be
            wrong.
          </p>
          <p>
            <strong>Covers:</strong> work you start here, including its tasks. Schedules, background
            work, Telegram and WhatsApp still ask.
          </p>
        </DialogDescription>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="skip-approvals-actions">
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void change(true).then((done) => done && setOpen(false))}
          >
            {busy ? 'Turning on…' : 'Skip approvals'}
          </Button>
        </div>
      </DialogContent>
    </AlertDialog>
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
