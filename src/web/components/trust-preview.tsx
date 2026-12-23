import { useEffect, useRef, useState } from 'react';
import type { TrustPrediction } from '../../shared/trust';
import { api, errorMessage } from '../lib/api';
import { isPrimaryModifier } from '../lib/navigation';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Field,
  Notice,
} from '../ui/ui';
import './trust-preview.css';

const outcomes = {
  run: 'Nod would do it',
  ask: 'Nod would ask you first',
  refuse: 'Nod would refuse',
};

function Prediction({ result }: { result: TrustPrediction }) {
  if (result.outcome === 'unclear')
    return (
      <section className="trust-preview-result" data-outcome="unclear">
        <h3>Nod needs one more detail</h3>
        <p>{result.missing}</p>
      </section>
    );
  const { action, source } = result;
  return (
    <section className="trust-preview-result" data-outcome={result.outcome}>
      <h3>{outcomes[result.outcome]}</h3>
      <p>{result.reason}</p>
      {source && (
        <figure>
          <figcaption>{source.label}</figcaption>
          <blockquote>{source.text}</blockquote>
        </figure>
      )}
      <div className="trust-preview-reading">
        <h4>What Nod checked</h4>
        <p>{action.summary}</p>
        {action.details.length > 0 && (
          <dl>
            {action.details.map(({ name, value }, index) => (
              <div key={index}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p>{result.situation}</p>
      </div>
      <p className="trust-preview-note">
        This is a prediction, not permission. The real action still gets its own check.
      </p>
    </section>
  );
}

export function TrustPreview() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<TrustPrediction | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function clear() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setResult(null);
    setError('');
  }
  async function check() {
    clear();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const next = await api<TrustPrediction>('/api/trust/preview', {
        method: 'POST',
        body: JSON.stringify({ question }),
        signal: controller.signal,
      });
      if (request.current === controller) setResult(next);
    } catch (cause) {
      if (request.current === controller) setError(errorMessage(cause));
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          clear();
          setQuestion('');
        }
      }}
    >
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Would Nod ask?</DialogTrigger>
      <DialogContent className="trust-preview">
        <DialogTitle>Would Nod ask first?</DialogTitle>
        <DialogDescription>
          Describe one action to see what Nod would do with it. Nothing runs or gets saved.
        </DialogDescription>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (question.trim() && !busy) void check();
          }}
        >
          <Field label="Your question">
            <textarea
              className="input"
              rows={2}
              maxLength={500}
              value={question}
              placeholder="Would you email my landlord about repairs without asking?"
              onChange={(event) => {
                setQuestion(event.target.value);
                clear();
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                if (!isPrimaryModifier(event)) return;
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }}
            />
          </Field>
          <Button type="submit" disabled={!question.trim() || busy}>
            {busy ? 'Checking…' : 'Check'}
          </Button>
        </form>
        <div aria-live="polite">{result && <Prediction result={result} />}</div>
        {error && <Notice>{error}</Notice>}
      </DialogContent>
    </Dialog>
  );
}
