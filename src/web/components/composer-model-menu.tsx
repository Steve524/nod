import { useEffect, useRef, useState } from 'react';
import { Autocomplete } from '@base-ui/react/autocomplete';
import type { Bot } from '../../shared/bots';
import type { ModelChoice, ModelConnection, ModelSelection } from '../../shared/models';
import { effortNames, modelProviderNames, modelSource } from '../../shared/models';
import { fastPriceMultiplier } from '../../shared/model-defaults';
import { modelSelection, recommendedModel, useModels } from '../hooks/use-models';
import { analyticsForCurrentSession } from '../lib/analytics';
import { Check, Zap } from '../ui/common-icons';
import { Tooltip } from '../ui/tooltip';
import { Input, Notice, Toggle, ToggleGroup } from '../ui/ui';
import { ModelProviderLogo } from './model-provider-logo';
import { botTarget } from './model-targets';
import './composer-model-menu.css';

function speedNote(source: ModelConnection, model: ModelChoice) {
  if (!model.fast) return `${model.name} has no fast mode here`;
  if (source.method === 'subscription')
    return source.provider === 'anthropic'
      ? 'Fast is billed to your Claude usage credits'
      : 'Fast uses more of your ChatGPT plan';
  if (source.provider === 'compatible') return 'Fast can cost more';
  return `Fast costs ${fastPriceMultiplier(model.id)}× per token`;
}

export default function ComposerModelMenu({ chat }: { chat?: Bot }) {
  const models = useModels();
  const { data } = models;
  const selected = chat ? chat.model : data?.selection;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState(selected?.connectionId);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) input.current?.focus();
  }, []);
  const connections = (data?.connections ?? []).filter(
    (item) => item.status === 'connected' && item.models.length,
  );
  const source = data?.connections.find((item) => item.id === selected?.connectionId);
  const model = source?.models.find((item) => item.id === selected?.modelId);
  const fast = !!(selected?.fast && model?.fast);
  const busy = models.busy || saving;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = connections.find((item) => item.id === tab) ?? connections[0];
  const rows = (words.length ? connections : shown ? [shown] : []).flatMap((connection) =>
    connection.models
      .filter(
        (item) =>
          (!chat || !item.audio) &&
          words.every((word) =>
            `${item.name} ${item.id} ${connection.label} ${modelProviderNames[connection.provider]}`
              .toLowerCase()
              .includes(word),
          ),
      )
      .map((item) => ({ connection, item, key: `${connection.id}:${item.id}` })),
  );
  const selectedKey = selected ? `${selected.connectionId}:${selected.modelId}` : '';

  async function save(choice: ModelSelection) {
    if (busy) return false;
    setError('');
    if (!chat || !data) return models.change('/api/models/selection', 'PUT', choice);
    setSaving(true);
    const result = await botTarget(data, chat)
      .save(choice)
      .finally(() => setSaving(false));
    if (result !== true) setError(result);
    return result === true;
  }
  async function choose(connection: ModelConnection, item: ModelChoice) {
    const capture = analyticsForCurrentSession();
    const next = modelSelection(connection, item.id);
    if (selected && item.efforts.includes(selected.effort)) next.effort = selected.effort;
    if (await save({ ...next, fast: !!(selected?.fast && item.fast) }))
      capture('model_selected', {
        provider: connection.provider,
        entry: 'chat',
        recommended: item.id === recommendedModel(connection)?.id,
        source: 'picker',
      });
    else capture('ui_error', { area: 'models', action: 'save' });
  }

  return (
    <>
      <div className="composer-model-body">
        <div className="composer-model-picker">
          {connections.length > 1 && (
            <div className="composer-model-rail" role="group" aria-label="Connections">
              {connections.map((connection) => (
                <Tooltip
                  key={connection.id}
                  content={`${modelSource(connection)} · ${connection.label}`}
                >
                  <button
                    type="button"
                    aria-label={`${modelSource(connection)}, ${connection.label}`}
                    aria-pressed={!words.length && connection.id === shown?.id}
                    onClick={() => {
                      setSearch('');
                      setTab(connection.id);
                    }}
                  >
                    <ModelProviderLogo provider={connection.provider} size={20} />
                  </button>
                </Tooltip>
              ))}
            </div>
          )}
          <div className="composer-model-list">
            <Autocomplete.Root
              inline
              open
              filter={null}
              autoHighlight={words.length ? 'always' : false}
              value={search}
              onValueChange={setSearch}
            >
              <Autocomplete.Input
                ref={input}
                render={<Input />}
                className="composer-model-search"
                placeholder="Search models…"
                aria-label="Search models"
              />
              <Autocomplete.List className="composer-model-options" aria-label="Models">
                {rows.map(({ connection, item, key }, index) => (
                  <Autocomplete.Item
                    key={key}
                    value={key}
                    index={index}
                    nativeButton
                    render={<button type="button" />}
                    className="composer-model-row"
                    aria-selected={key === selectedKey}
                    disabled={busy || (item.audio && !item.textModelName)}
                    onClick={() => void choose(connection, item)}
                  >
                    {words.length > 0 && connections.length > 1 && (
                      <ModelProviderLogo provider={connection.provider} />
                    )}
                    <span>{item.name}</span>
                    {key === selectedKey && <Check size={14} />}
                  </Autocomplete.Item>
                ))}
              </Autocomplete.List>
              {!rows.length && (
                <p className="composer-model-empty" role="status">
                  No matching models
                </p>
              )}
            </Autocomplete.Root>
          </div>
        </div>
        {selected && model && (
          <div className="composer-model-efforts">
            <p id="composer-model-effort-label">Effort</p>
            <ToggleGroup
              aria-labelledby="composer-model-effort-label"
              orientation="vertical"
              value={[selected.effort]}
              onValueChange={([next]) => next && void save({ ...selected, effort: next, fast })}
            >
              {model.efforts.map((level) => (
                <Toggle key={level} value={level} disabled={busy} className="composer-model-row">
                  <span>{effortNames[level]}</span>
                  {level === selected.effort && <Check size={14} />}
                </Toggle>
              ))}
            </ToggleGroup>
          </div>
        )}
      </div>
      {(error || models.error) && <Notice>{error || models.error}</Notice>}
      <div className="composer-model-footer">
        {selected && source && model && (
          <>
            <ToggleGroup
              className="composer-model-speed"
              aria-label="Speed"
              value={[fast ? 'fast' : 'standard']}
              onValueChange={([next]) => next && void save({ ...selected, fast: next === 'fast' })}
            >
              <Toggle value="standard" disabled={busy}>
                Standard
              </Toggle>
              <Toggle value="fast" disabled={busy || !model.fast}>
                <Zap size={12} solid />
                Fast
              </Toggle>
            </ToggleGroup>
            <span>{speedNote(source, model)}</span>
          </>
        )}
        <a href="/settings/models">Manage</a>
      </div>
    </>
  );
}
