import type { DataIndex } from '../data/dataIndex.ts';
import { assessDataQuality } from '../data/dataQuality.ts';
import { Dialog } from './Dialog.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { BrandMark } from './TopBar.tsx';

const STACK: { icon: IconName; name: string; text: string }[] = [
  { icon: 'orbit', name: 'Pixi.js v8 on WebGPU', text: 'GPU-rendered food universe with spring physics, collision and glow; WebGL → Canvas → DOM fallbacks.' },
  { icon: 'sparkles', name: 'Transformers.js', text: 'MiniLM sentence embeddings in a Web Worker on WebGPU or WebAssembly — meaning-based search.' },
  { icon: 'chip', name: 'WebLLM', text: 'A full instruction-tuned LLM running inside the tab, constrained to JSON with curated ids.' },
  { icon: 'bolt', name: 'Chrome Prompt API', text: 'Gemini Nano, built into Chrome, when the browser exposes it.' },
  { icon: 'cloud', name: 'Jev by TypeSafe', text: 'Calibrated probabilities and yes/no safety checks through a tiny server proxy — opt-in.' },
  { icon: 'offline', name: 'Installable PWA', text: 'Works offline after the first visit; the dictionary engine never needs a network.' },
];

export function AboutDialog({ index, onClose }: { index: DataIndex; onClose: () => void }) {
  const d = index.data;
  const quality = assessDataQuality(d);
  const counts: [number, string][] = [
    [d.foods.length, 'foods'],
    [d.concerns.length, 'health & planning goals'],
    [d.nutrients.length, 'nutrient topics'],
    [d.relationships.length, 'food–goal links'],
    [d.medicines.length, 'medicine labels'],
    [d.signals.length, 'body signals'],
    [d.diets.length, 'diets compared'],
    [d.sources.length, 'source records'],
  ];
  const publishers = [...new Set(d.sources.filter((s) => s.kind !== 'deck' && s.kind !== 'product-page').map((s) => s.publisher))].slice(0, 14);
  return (
    <Dialog title="About NutriVerse" eyebrow="Knowledge base & data quality" onClose={onClose} size="lg" className="about">
      <div className="about__hero">
        <BrandMark size={64} />
        <p className="lead">
          Explore the Indian foods in the {d.meta.deck.slides}-slide nutrition deck alongside foods with published composition records.
          Search or build a checklist without an account or a language model.
        </p>
      </div>
      <div className="about__stats">
        {counts.map(([n, label]) => (
          <div key={label} className="stat">
            <strong>{n}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <h3 className="section-title">
        <Icon name="book" size={17} /> Knowledge base & data quality
      </h3>
      <section className="quality-panel" aria-label="Knowledge base data quality">
        <h4>Catalog coverage</h4>
        <p className="dock-note">
          The {d.concerns.length} topics include {d.concerns.filter(c => !c.planningBasis).length} original health and wellness topics,{' '}
          {d.concerns.filter(c => c.planningBasis === 'condition-guidance').length} additional condition-specific guides,{' '}
          {d.concerns.filter(c => c.planningBasis === 'nutrient-role').length} nutrient-function goals and{' '}
          {d.concerns.filter(c => c.planningBasis === 'ingredient').length} ingredient and shopping goals. They are not all medical conditions.
        </p>
        <div className="quality-targets">
          {quality.targets.map((target) => (
            <div className="quality-target" key={target.id}>
              <div className="quality-target__head">
                <strong>{target.label}</strong>
                <span>
                  {target.currentDetail} / {target.target}
                </span>
              </div>
              <div
                className="quality-track"
                role="progressbar"
                aria-label={`${target.label}: progress toward target`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={target.progress}
                aria-valuetext={`${target.current} of ${target.minimum} requested`}
              >
                <span style={{ width: `${target.progress}%` }} />
              </div>
              <small>
                {target.current >= target.minimum ? 'Target reached' : `${target.progress}% of target`} · <span className={`quality-priority quality-priority--${target.priority.toLowerCase()}`}>{target.priority} priority</span>
              </small>
            </div>
          ))}
        </div>

        <h4>Nutrient coverage detail</h4>
        <ul className="quality-gaps">
          {quality.nutrientGaps.map((gap) => (
            <li key={gap.id}>
              <strong>{gap.name}</strong>
              <span>
                {gap.foods} linked foods · {gap.vegetarianFoods} vegetarian · {gap.eggFoods} egg · {gap.nonVegetarianFoods} non-vegetarian · {gap.foodGroups.length} food groups
              </span>
            </li>
          ))}
          <li>
            <strong>Indian regional variety</strong>
            <span>{quality.regionalTagsTracked ? 'Regional origin tags are tracked.' : 'Regional origin is not yet a structured dataset field, so regional coverage cannot be measured reliably.'}</span>
          </li>
        </ul>

        <h4>Quality requirements and priorities</h4>
        <div className="quality-areas">
          {quality.qualityAreas.map((area) => (
            <article className="quality-area" key={area.id}>
              <div className="quality-area__head">
                <strong>{area.label}</strong>
                <span className={`quality-priority quality-priority--${area.priority.toLowerCase()}`}>{area.priority}</span>
              </div>
              <p><b>Current:</b> {area.current}</p>
              <p><b>Target:</b> {area.target}</p>
            </article>
          ))}
        </div>
        <p className="quality-note">
          These counts measure coverage, not clinical effectiveness. A shopping goal can match a food group in dietary guidance;
          a nutrient goal can match a measured nutrient and its normal role. Neither means the food treats a condition.
        </p>
      </section>

      <h3 className="section-title">
        <Icon name="chip" size={17} /> Built with
      </h3>
      <div className="stack">
        {STACK.map((s) => (
          <div key={s.name} className="stack__item">
            <Icon name={s.icon} size={20} />
            <strong>{s.name}</strong>
            <small>{s.text}</small>
          </div>
        ))}
      </div>

      <h3 className="section-title">
        <Icon name="shield" size={17} /> Safety by design
      </h3>
      <ul className="ticks">
        <li>Red-flag phrases (chest pain, fainting, self-harm…) are caught by deterministic rules before any AI runs, and food suggestions pause.</li>
        <li>AI models only map words to curated topic ids. They never write health advice, and their output is validated.</li>
        <li>Ranking is a transparent weighted formula you can inspect on every food.</li>
        <li>Food cards show source references and cautions. A missing warning is not a guarantee of safety.</li>
      </ul>

      <h3 className="section-title">
        <Icon name="book" size={17} /> Sources include
      </h3>
      <div className="pill-row">
        {publishers.map((p) => (
          <span key={p} className="pill">
            {p}
          </span>
        ))}
      </div>
      <p className="dock-note">
        Slide references document the deck's content, not clinical validation. Nutrient-based links describe food composition, not proof that a food
        treats a symptom. Product listings describe specific medicine packs; formulations and prescription status can change. Check the linked source
        and your current pack with a pharmacist. The dataset generation date below is a build date, not a medical review date.
      </p>

      <h3 className="section-title">
        <Icon name="phone" size={17} /> Help in India
      </h3>
      <div className="pill-row">
        <a className="pill pill--btn" href="tel:112">
          112 · Emergency
        </a>
        <a className="pill pill--btn" href="tel:108">
          108 · Ambulance
        </a>
        <a className="pill pill--btn" href="tel:14416">
          14416 · Tele-MANAS (mental health, 24×7)
        </a>
      </div>

      <p className="disclaimer">
        <Icon name="info" size={16} />
        Education, not diagnosis. NutriVerse does not provide medical advice. Food can support health but does not treat disease. Talk to a qualified
        doctor about symptoms, medicines and supplements. Keyboard: press <kbd>/</kbd> to search, <kbd>Esc</kbd> to close panels.
      </p>
      <p className="dock-note">Dataset v{d.meta.version} · generated {d.meta.generatedAt.slice(0, 10)}</p>
    </Dialog>
  );
}
