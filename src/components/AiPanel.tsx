import type { CSSProperties } from 'react';
import { ENGINE_INFO, ENGINE_ORDER, type AiRuntime, type AiSnapshot, type OptionalEngine } from '../ai/aiRuntime.ts';
import { ENGINE_TIMEOUT_MS, type Analysis, type TraceStatus } from '../ai/intentPipeline.ts';
import { WEBLLM_MODELS, defaultWebLlmModel } from '../ai/engines/webLlmEngine.ts';
import type { EngineId, EngineState } from '../ai/types.ts';
import type { DataIndex } from '../data/dataIndex.ts';
import type { RendererKind } from '../visualization/renderer.ts';
import type { UniverseStats } from '../visualization/universe.ts';
import { EXAMPLE_QUERIES, VIA_LABEL, entityName } from '../app/describe.ts';
import { useStore, type Store } from '../app/store.ts';
import { Dialog } from './Dialog.tsx';
import { Icon, type IconName } from './Icon.tsx';

interface AiPanelProps {
  ai: AiSnapshot;
  runtime: AiRuntime;
  index: DataIndex;
  analysis: Analysis | null;
  statsStore: Store<UniverseStats | null>;
  renderer: 'auto' | RendererKind;
  onRenderer: (r: 'auto' | RendererKind) => void;
  onQuery: (text: string) => void;
  onClose: () => void;
}

const ENGINE_ICON: Record<EngineId, IconName> = {
  lexical: 'book',
  embeddings: 'sparkles',
  webllm: 'chip',
  'chrome-ai': 'bolt',
  jev: 'cloud',
};

const STATUS_LABEL: Record<EngineState['status'], string> = {
  off: 'Off',
  unavailable: 'Not available here',
  queued: 'Queued',
  downloading: 'Downloading',
  loading: 'Loading',
  indexing: 'Indexing',
  ready: 'Ready',
  error: 'Fell back',
};

const TRACE_LABEL: Record<TraceStatus, string> = {
  used: 'Contributed',
  agreed: 'Agreed',
  skipped: 'Skipped',
  timeout: 'Timed out',
  error: 'Error',
  empty: 'No match',
};

const RENDERERS: { id: 'auto' | RendererKind; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'webgpu', label: 'WebGPU' },
  { id: 'webgl', label: 'WebGL' },
  { id: 'canvas', label: 'Canvas 2D' },
  { id: 'dom', label: 'DOM' },
];

function Cap({ ok, label, value }: { ok: boolean | null; label: string; value: string }) {
  return (
    <div className={`cap${ok === true ? ' cap--ok' : ok === false ? ' cap--no' : ''}`}>
      <span className="cap__dot" aria-hidden="true" />
      <span className="cap__label">{label}</span>
      <span className="cap__value">{value}</span>
    </div>
  );
}

function EngineCard({ id, ai, runtime }: { id: EngineId; ai: AiSnapshot; runtime: AiRuntime }) {
  const st = ai.engines[id];
  const info = ENGINE_INFO[id];
  const optional = id !== 'lexical';
  const on = id === 'lexical' || ai.settings[id as OptionalEngine];
  const busy = ['queued', 'downloading', 'loading', 'indexing'].includes(st.status);
  const cloud = id === 'jev';
  const model = id === 'webllm' && ai.caps ? (WEBLLM_MODELS.find((m) => m.id === ai.settings.webllmModel) ?? defaultWebLlmModel(ai.caps)) : null;
  return (
    <article className={`engine engine--${st.status}${cloud ? ' engine--cloud' : ''}`} aria-busy={busy}>
      <header className="engine__head">
        <span className="engine__icon" aria-hidden="true">
          <Icon name={ENGINE_ICON[id]} size={22} />
        </span>
        <div className="engine__titles">
          <h3>{info.name}</h3>
          <p className="engine__tech">{info.tech}</p>
        </div>
        {optional && (
          <label className="switch" title={st.status === 'unavailable' ? st.detail : on ? 'Turn off' : 'Turn on'}>
            <input
              type="checkbox"
              checked={on}
              disabled={st.status === 'unavailable'}
              onChange={(e) => runtime.setEnabled(id as OptionalEngine, e.target.checked)}
              aria-label={`${info.name}: ${on ? 'on' : 'off'}`}
            />
            <span aria-hidden="true" />
          </label>
        )}
      </header>
      <p className="engine__blurb">{info.blurb}</p>
      <div className="engine__status">
        <span className={`status status--${st.status}`}>{STATUS_LABEL[st.status]}</span>
        <span className={`where where--${cloud ? 'cloud' : 'device'}`}>
          <Icon name={cloud ? 'cloud' : 'lock'} size={12} /> {info.where}
        </span>
        {st.device && <span className="chip-mini">{st.device.toUpperCase()}</span>}
        {st.lastLatencyMs !== null && <span className="chip-mini">{st.lastLatencyMs} ms</span>}
        {st.sizeMB !== null && <span className="chip-mini">{st.sizeMB} MB</span>}
      </div>
      {busy && (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={st.progress === null ? undefined : Math.round(st.progress * 100)}>
          <i style={{ width: st.progress === null ? '30%' : `${Math.max(3, Math.round(st.progress * 100))}%` }} className={st.progress === null ? 'is-indeterminate' : ''} />
        </div>
      )}
      <p className="engine__detail">{st.detail}</p>
      {st.model && <p className="engine__model">Model: {st.model}</p>}
      {id === 'webllm' && st.status !== 'unavailable' && (
        <label className="engine__select">
          <span>Model</span>
          <select value={model?.id ?? ''} onChange={(e) => runtime.setWebLlmModel(e.target.value)}>
            {WEBLLM_MODELS.map((m) => (
              <option key={m.id} value={m.id} disabled={m.needsF16 && ai.caps?.shaderF16 === false}>
                {m.label} · ~{m.sizeMB} MB
              </option>
            ))}
          </select>
        </label>
      )}
      {id === 'webllm' && !on && st.status === 'off' && (
        <p className="engine__hint">One-time download (cached by the browser). Best on a laptop/desktop with a GPU.</p>
      )}
      {id === 'jev' && (
        <p className="engine__hint">
          {ai.jevAvailable
            ? 'Opt-in. When on, your search text is sent through this site’s server to TypeSafe’s Jev API. The API key never reaches the browser.'
            : 'Configure TYPESAFE_API_KEY on the server (see README) to enable calibrated cloud understanding.'}
        </p>
      )}
      <p className="engine__timeout">Time budget per search: {ENGINE_TIMEOUT_MS[id] >= 1000 ? `${ENGINE_TIMEOUT_MS[id] / 1000} s` : `${ENGINE_TIMEOUT_MS[id]} ms`}</p>
    </article>
  );
}

export function AiPanel({ ai, runtime, index, analysis, statsStore, renderer, onRenderer, onQuery, onClose }: AiPanelProps) {
  const stats = useStore(statsStore);
  const caps = ai.caps;
  const steps: { icon: IconName; title: string; text: string }[] = [
    { icon: 'shield', title: 'Safety first', text: 'Deterministic red-flag rules run before any model' },
    { icon: 'book', title: 'Dictionary', text: 'Aliases, Hinglish & typo fixing in < 1 ms' },
    { icon: 'sparkles', title: 'AI engines', text: 'Semantic, LLM, Nano & Jev race in parallel, time-boxed' },
    { icon: 'check', title: 'Vote & merge', text: 'Agreement raises confidence; ids are validated' },
    { icon: 'gauge', title: 'Transparent ranking', text: 'A weighted formula over curated links — no AI' },
    { icon: 'orbit', title: 'Universe', text: `${stats?.renderer?.toUpperCase() ?? 'GPU'} physics at ${stats?.fps ?? 60} fps` },
  ];

  return (
    <Dialog title="AI lab" eyebrow="How NutriVerse understands you" onClose={onClose} size="xl" className="ai-panel">
      <p className="lead">
        Your words are understood by a <strong>stack of AI engines that run inside this browser tab</strong> — no account, no server round-trip. Models
        never write advice: they only map your words to curated topics, and every food and fact comes from the reviewed dataset.
      </p>

      <ol className="pipeline" aria-label="Pipeline">
        {steps.map((s, i) => (
          <li key={s.title} style={{ '--i': i } as CSSProperties}>
            <span className="pipeline__icon" aria-hidden="true">
              <Icon name={s.icon} size={18} />
            </span>
            <strong>{s.title}</strong>
            <small>{s.text}</small>
          </li>
        ))}
      </ol>

      <h3 className="section-title">
        <Icon name="gauge" size={17} /> This device
      </h3>
      <div className="caps">
        <Cap ok={caps?.webgpu ?? null} label="WebGPU" value={caps ? (caps.webgpu ? caps.adapterName ?? 'Available' : 'Not available') : 'Checking…'} />
        <Cap ok={caps?.shaderF16 ?? null} label="shader-f16" value={caps ? (caps.shaderF16 ? 'Yes — faster LLM' : 'No') : '…'} />
        <Cap ok={caps?.wasm ?? null} label="WebAssembly" value={caps ? (caps.wasm ? 'Yes' : 'No') : '…'} />
        <Cap ok={caps?.workers ?? null} label="Web Workers" value={caps ? (caps.workers ? 'Yes' : 'No') : '…'} />
        <Cap
          ok={caps ? caps.chromeAi === 'available' : null}
          label="Gemini Nano"
          value={caps ? { unavailable: 'Not exposed', downloadable: 'Downloadable', downloading: 'Downloading', available: 'Available' }[caps.chromeAi] : '…'}
        />
        <Cap ok={null} label="Memory / cores" value={caps ? `${caps.deviceMemoryGB ?? '?'} GB · ${caps.cores ?? '?'} cores` : '…'} />
        <Cap ok={stats ? stats.fps >= 50 : null} label="Universe renderer" value={stats ? `${stats.renderer.toUpperCase()} · ${stats.fps} fps · ${stats.orbs} orbs` : 'Starting…'} />
        <label className="cap cap--select">
          <span className="cap__label">Force renderer</span>
          <select value={renderer} onChange={(e) => onRenderer(e.target.value as 'auto' | RendererKind)}>
            {RENDERERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <h3 className="section-title">
        <Icon name="chip" size={17} /> Understanding engines
      </h3>
      <div className="engines">
        {ENGINE_ORDER.map((id) => (
          <EngineCard key={id} id={id} ai={ai} runtime={runtime} />
        ))}
      </div>

      <h3 className="section-title">
        <Icon name="pulse" size={17} /> Last search, step by step
      </h3>
      {analysis ? (
        <div className="trace">
          <p className="trace__head">
            “{analysis.query}” · {Math.round(analysis.trace.totalMs)} ms total
            {analysis.trace.fastPath && <span className="chip-mini">fast path — the dictionary was confident</span>}
            {analysis.safety.level !== 'none' && <span className="chip-mini chip-mini--warn">safety: {analysis.safety.level}</span>}
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Engine</th>
                <th scope="col">Result</th>
                <th scope="col">Time</th>
                <th scope="col">Understood</th>
              </tr>
            </thead>
            <tbody>
              {analysis.trace.engines.map((t) => (
                <tr key={t.engine} className={`trace--${t.status}`}>
                  <td>{ENGINE_INFO[t.engine].name}</td>
                  <td>
                    <span className={`status status--trace-${t.status}`}>{TRACE_LABEL[t.status]}</span>
                    {t.note && <small>{t.note}</small>}
                  </td>
                  <td>{t.latencyMs === null ? '—' : `${Math.round(t.latencyMs)} ms`}</td>
                  <td>
                    {t.matches.slice(0, 4).map((m) => (
                      <span key={`${m.kind}:${m.id}`} className="chip-mini">
                        {entityName(index, m.kind, m.id)} {Math.round(m.score * 100)}%
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="trace__final">
            Final:{' '}
            {analysis.matches.length
              ? analysis.matches.slice(0, 5).map((m) => (
                  <span key={`${m.kind}:${m.id}`} className={`understood__chip via-${m.via}`}>
                    {entityName(index, m.kind, m.id)} <small>{VIA_LABEL[m.via]}</small>
                  </span>
                ))
              : 'nothing recognised'}
          </p>
        </div>
      ) : (
        <p className="dock-note">Search for something to see each engine’s answer and timing here.</p>
      )}

      <h3 className="section-title">
        <Icon name="sparkles" size={17} /> Try the understanding layer
      </h3>
      <div className="try-grid">
        {EXAMPLE_QUERIES.map((q) => (
          <button
            key={q.text}
            type="button"
            className="try"
            onClick={() => {
              onClose();
              onQuery(q.text);
            }}
          >
            <span>“{q.text}”</span>
            <small>
              {q.shows}
              {q.needsAi && ' · needs an AI engine'}
            </small>
          </button>
        ))}
      </div>

      <p className="privacy">
        <Icon name="lock" size={16} />
        On-device engines keep your words on this device. Models are downloaded once from Hugging Face / MLC and cached by the browser. Jev is opt-in and
        clearly marked when on. Nothing is stored about you — settings live in this browser only.
      </p>
    </Dialog>
  );
}
