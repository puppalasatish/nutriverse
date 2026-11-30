# NutriVerse — ask your body what it needs, and watch the foods answer

NutriVerse is a visual food and everyday-wellness explorer for the Indian plate. You type something like
"I'm always tired", "foods rich in iron", "acidity after dinner" or "mind won't switch off at bedtime". A
floating food universe reorganises itself around the answer. The best matches glide to the
centre, foods that help more than one goal sit between goal zones, and things to go easy on drift
away.

The data comes from the 272-slide deck `FOOD_VIT_MIN_PPT_V5.pptx`, extended with public-health research
(source records from NHS, NIH Office of Dietary Supplements, ICMR-NIN, WHO, MedlinePlus, MoHFW, USDA,
and 1mg product listings for medicine labels). The query is understood **inside the
browser**, from an instant dictionary and semantic embeddings up to optional local LLMs.
TypeSafe's **Jev** is the fifth, opt-in cloud engine; unlike the local engines it sends your query to a server.

> Education, not diagnosis. NutriVerse does not prescribe or calculate personal doses, never invents foods, and routes red-flag
> symptoms (chest pain, stroke signs, overdose, self-harm…) to **112 / 108 / Tele-MANAS 14416**.

---

## Highlights

| Area | What you get |
| --- | --- |
| **Food universe** | Food photos (192/384/768 px WebP, smart-cropped from the deck) drawn as physics-driven orbs with GPU rendering targeting 60 fps; actual performance depends on the device. Hover and focus labels, animated links, multi-goal zones and nutrient hubs. |
| **Multi-goal search** | "Tired and constipated" creates two goal zones. Foods that help both are ringed in gold and placed between the zones. |
| **Planner** | After **Body signals** in the top navigation (under **Menu** on phones). Choose up to three goals and three nutrients, or leave both empty for general eating. Diet and allergen filters apply. Tick and print a weekly checklist or a monthly calendar, including with the optional AI engines off. |
| **Knowledge base quality** | About compares actual counts with **350+ foods, 150+ health and food-planning goals, 45+ nutrient topics and 3,500+ externally sourced relationships**. Nutrient composition, food-group guidance and clinical treatment evidence are not interchangeable. |
| **Insight dock** | For each goal: nutrients that matter, foods to go easy on, everyday habits, public-health guidance, when to see a doctor, related goals and sources. |
| **Food drawer** | Large photo, why it fits your query, key nutrients, classic pairings (e.g. iron + vitamin C), cautions and previous/next navigation. |
| **Filters** | Vegetarian, Veg + Egg or Non-veg; food groups; allergen exclusion (tree nuts, peanuts, milk, egg, fish, shellfish, soy, gluten, sesame, mustard). Switch between the universe and a list view. |
| **Everyday medicine guide** | 34 medicine-label records: 23 listed OTC and 11 explicitly marked **Prescription required**, each with ingredients, uses and cautions. Includes Dolo/paracetamol, Coldact variants, cetirizine, Digene and Electral. Prescription products are included for awareness, not as OTC recommendations. A limited **combination checker** flags duplicate paracetamol, stacked NSAIDs, antihistamines, decongestants and other common clashes. No flags does **not** mean a combination is safe. |
| **Guides** | Ten popular diets compared honestly (Keto, 16:8, Mediterranean, DASH, Low-GI…), and "What your body may be telling you" with 22 body signals. |
| **Safety first** | Red-flag rules run before any food result and show one-tap call buttons (112, 108, Tele-MANAS, AIIMS poison info). They read English, Hinglish and Hindi (Devanagari). Negation only applies to the symptom it directly governs: `no chest pain` stays quiet, while `not feeling well, chest pain` and `never had chest pain like this` alert. Self-harm language is never discounted. Goal phrasing such as `foods to keep blood sugar low` does not trigger a low-sugar alert. LLM and Jev safety signals can only *add* a gentle advisory when the rules saw nothing. They never lower a rule-based level and never block foods on their own. |
| **Everywhere** | Responsive from 320 px phones to 4K. Installable offline PWA. Keyboard and screen-reader friendly, respects `prefers-reduced-motion`. Voice input, shareable `?q=` links. |

---

## Quick start

Requires **Node ≥ 20.19**.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload. Also serves `/api/jev-intent`. |
| `npm run build` | Validates the dataset, type-checks and builds to `dist/`, including the PWA service worker and CSP. |
| `npm run preview` | Serves `dist/` locally, including `/api/jev-intent`. |
| `npm test` | Vitest unit and component tests. |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc -b --noEmit`. |
| `npm run extract-ppt -- --ppt <path>` | Re-extracts the deck (only needed when it changes). |
| `npm run build-data` / `npm run validate-data` | Rebuilds / validates `src/data/generated/dataset.json`. |
| `npm run icons` | Regenerates the favicon and PWA icons. |

Useful URL parameters:

- `?q=foods rich in iron` runs a search on load.
- `?renderer=webgpu|webgl|canvas|dom` forces a specific renderer.

### Print a food checklist

1. Open **Planner**, immediately after **Body signals** (on a phone: **Menu → Planner**). Typing `no issues` or `general` into the home search also opens it.
2. Leave Focus empty for a general checklist, or search and select goals and nutrients. Press **Enter** to choose the first match. If both lists are used, foods must match at least one selected goal and one selected nutrient. An empty result is not padded with unrelated foods.
3. Choose a diet, exclude labelled allergens, then choose **Weekly** and a Monday–Sunday week or **Monthly** and a calendar month. Tick foods on the screen or leave the boxes blank for paper.
4. **Weekly:** each food shows its suggested count. Dots mark planned dates; the other boxes are an optional food journal, not extra groceries. **Monthly:** switch between **Day-by-day calendar** and **Coverage by food**. Change **Times** to add or remove occasions; completed dates are kept. Both views tick the same dates.
5. **Variety & nutrient check** counts each different logged food once and lists key catalog nutrient links. This is not a measurement of intake or nutritional adequacy. **What to buy or prepare** groups the dated plan by aisle for one person. Counts are for the full period, not the remaining unticked dates. Example: 10 curd occasions using the 150 g katori reference = about 1.5 kg over the month, not one purchase or a prescribed serving.
6. Under **Screen & PDF style** choose **Light** (less ink) or **Dark**. Select **Print checklist → Save as PDF**, paper **A4**, default margins and 100% scale. In Chrome/Edge's **More settings**, enable **Background graphics** and disable **Headers and footers** to omit the browser's URL/date. The selected layout prints with its food notes and a separate market sheet; the navigation does not print.

On desktop windows (at least 961 × 600 px) the settings panel and the checklist panel scroll independently, so **Saved data** stays reachable without scrolling past the whole checklist. Smaller screens use one normal page scroll.

Preferences and date-specific ticks use this browser's local storage, not an account. On a shared computer, use **Clear saved planner data** and confirm before leaving. Allergen exclusion uses known ingredient tags; it cannot detect brand substitutions or kitchen cross-contact.

### Verify the catalog figures

Open **ⓘ Knowledge base and data quality** on desktop or **Menu → About** on mobile. **Catalog coverage** compares live counts to targets; **Nutrient coverage detail** breaks out B12, vitamin D and other narrower topics; **Quality requirements and priorities** reports aliases, cautions, nutrient measurements and external vs deck-only references. The 159 topics include planning goals, not 159 diseases. The links measure documented relationships, not clinical trials. To independently check the bundled catalog, run `npm run validate-data` and `npm test -- src/data/dataQuality.test.ts`.

---

## How NutriVerse understands you

```
query ─▶ safety red-flags ─▶ instant dictionary ─┬─▶ merge (dictionary wins) ─▶ rank foods ─▶ universe
                                                 ├─ MiniLM embeddings   (on device, default on)
                                                 ├─ WebLLM              (on device, opt-in)
                                                 ├─ Chrome Prompt API   (on device, opt-in)
                                                 └─ Jev by TypeSafe     (cloud proxy, opt-in)
```

| Engine | Tech | Runs | Notes |
| --- | --- | --- | --- |
| Instant dictionary | 1,000+ curated phrasings (English, Hinglish, Telugu), joined-word splitting, Damerau–Levenshtein typo correction | Main thread, < 1 ms | Always on and works offline. Short words accept only letter swaps ("iorn" → iron). Everyday words are never "corrected" into foods (wife ≠ wine, price ≠ rice). |
| Semantic understanding | `Xenova/all-MiniLM-L6-v2` via **Transformers.js** in a Web Worker | **WebGPU (fp16)**, or WebAssembly (q8) | Embeds every concern, nutrient and "how people describe it" phrase. Vectors are cached in IndexedDB. An **open-set reject class** (keyboard-mash anchors, calibrated on fp16) plus a margin test rejects gibberish such as "qwzx blorft" instead of guessing. |
| Browser LLM | **WebLLM (MLC)** with Qwen2.5 0.5B/1.5B, SmolLM2 360M or Llama 3.2 1B | WebGPU, in a worker | Opt-in download (200 MB–1 GB, cached by the browser). Output is **JSON-schema constrained** to curated topic ids, so it can only *choose* topics. |
| Chrome built-in AI | **Prompt API / Gemini Nano** | On device, managed by Chrome | Used only when Chrome exposes `LanguageModel`. |
| Jev by TypeSafe | System One: calibrated **Choice** over every curated topic plus two **Noul** safety checks (emergency, self-harm) | Server proxy | Opt-in. The key stays on the server. Text leaves the device only when you switch it on. |

Rules that keep AI honest (see [`src/ai/intentPipeline.ts`](src/ai/intentPipeline.ts)):

- AI engines map text to **existing** concern and nutrient ids. They never add foods, limits or advice.
- Dictionary matches win. AI suggestions merge in only above a score floor, and when engines agree the match gets a small bonus.
- Any engine can fail, time out or be unsupported. The app falls back to the dictionary without blocking the UI.
- The **AI lab** (top-bar badge) shows each engine's status, device (WebGPU or WASM), model, download progress, latency, and a live "what each engine heard" comparison.

### Enabling Jev (optional)

Create `.env.local` (git-ignored) or set the variables on your host:

```bash
TYPESAFE_API_KEY=your-key        # required to enable Jev
TYPESAFE_MODEL=jev-latest        # optional
BASE_PATH=./                     # optional; Vite base (defaults to relative)
```

- **Local:** `npm run dev` and `npm run preview` serve `/api/jev-intent` through [`server/jevPlugin.ts`](server/jevPlugin.ts).
- **Production:** deploy [`api/jev-intent.ts`](api/jev-intent.ts), a Web-standard handler for Vercel-style `api/` functions.
- **Protections:** the endpoint sanitises input (max 280 characters), rate-limits each IP (30/min) and times out after 8 s.
- **Without a key:** the Jev card shows "unavailable" and everything else works.

---

## Rendering

[`src/visualization/universe.ts`](src/visualization/universe.ts) picks the best renderer available:

**PixiJS 8 on WebGPU → PixiJS on WebGL → Canvas2D → plain DOM list.**

- **Simulation:** a custom spring and collision model ([`physics.ts`](src/visualization/physics.ts)) and a zone layout engine ([`layout.ts`](src/visualization/layout.ts)). Panels mark themselves with `data-exclude` for collision handling. Labels shift or hide to avoid overlap and screen-edge clipping.
- **Photo resolution:** artwork upgrades from placeholders to larger textures as needed. Dynamic GPU textures refresh sprite geometry, keeping photos at the full orb diameter after upgrades and viewport changes.
- **Fallback:** if GPU initialisation fails, the universe falls back to the next tier automatically.
- **Reduced motion:** with `prefers-reduced-motion`, collision-free targets are precomputed before display, orbs move directly to them, and ambient drift stops. Shared multi-goal foods do not stack at clamped ring positions.

---

## Data pipeline

```
FOOD_VIT_MIN_PPT_V5.pptx ──extract-ppt──▶ data-src/ppt/deck.json + image-manifest.json + public/assets/foods/*.webp
                                                    │
data-src/curation/*.ts  (concerns, foods, nutrients, limits, diets, signals, pairings, medicines, sources)
data-src/research/otc-and-sources.json  (web research: OTC products, guidance, citations)
                                                    │
                                     build-data ──▶ src/data/generated/dataset.json ──validate-data (Zod + integrity)
```

- **Dataset contents:** 355 distinct foods, 45 nutrient topics and 159 health and food-planning topics: 54 original health/wellness topics, 7 additional condition guides, 58 nutrient-role goals and 40 ingredient/shopping goals. There are also 21 "go easy on" limits, 10 diets, 22 body signals, 7 pairings and 34 medicine labels.
- **Evidence:** 7,012 food–goal links, of which 6,241 have both an external nutrition reference and a dietary-guidance or nutrient-basis label. 749 cite only the deck. Of 2,486 food–nutrient links, 2,257 trace to USDA composition evidence, including 2,124 with numeric amounts and 133 B-vitamin-group tags. The remaining links are not measured composition claims. About computes its counts from the actual data.
- **Food records:** 199 new foods use [USDA FoodData Central](https://fdc.nal.usda.gov/) records, including Indian dishes in the US dietary survey. Their recipes need not match your household's. The separately identified proxy records do **not** create measured nutrient links. Seven entries (including kheer and upma) have no qualifying food–goal, nutrient or diet link; they can be looked up by name.
- **Planning research:** [WHO healthy diet](https://www.who.int/news-room/fact-sheets/detail/healthy-diet), [NHLBI DASH](https://www.nhlbi.nih.gov/health/dash-eating-plan), [Harvard's Nutrition Source](https://nutritionsource.hsph.harvard.edu/healthy-eating-plate/) and [MedlinePlus nutrient references](https://medlineplus.gov/ency/article/002399.htm) inform the new criteria. A shopping goal matches ingredient identity or food group. A nutrient-role goal requires a qualifying measured food–nutrient pair and separately cites the relevant nutrient role. A keyword, a relative species, or a passing mention on a slide is not sufficient. The reported weight/form is a comparison basis, not a portion or intake recommendation.
- **The deck is not needed at runtime.** It is only needed to re-extract, and `/source/*.pptx` is git-ignored.
- **Validation runs before every build** and fails on schema errors, unknown ids, invalid slide citations, missing/corrupt images, incorrect image dimensions or image-manifest provenance mismatches. Alias collisions and orphan foods are reported as warnings.

### Source and image verification

The supplied original PPT was reopened and compared with the extracted files, not just counted:

| Checked | Result |
| --- | --- |
| Slide text and image references | All 272 slides matched `data-src/ppt/deck.json`. |
| Structured extraction | 140 decoded food cards, 21 wellness boards and 67 tile boards matched a fresh parse of the original PPT. |
| Image sources | 175 photos trace to embedded PPT media; one ORS illustration is generated locally. These include food and "limit" visuals. All source photos have a shortest edge of at least 1000 px. |
| Optimized assets | 528 real WebP files at 192, 384 and 768 px; the validator fully decodes each image and checks its declared size. Four representative assets were regenerated from original PPT media and matched byte-for-byte. |
| Example recommendation | The Better Sleep board on slide 114 supplies milk, banana, almonds, oats and pumpkin seeds. Food-card references include almonds 123, banana 137, oats 210, milk 217 and pumpkin seeds 257. |

Source traceability is **not** medical validation. Original deck portions and highlights may be approximate; the newer measurements show the cited USDA food form and reference weight.
Nutrient-overlap links do not establish that a food treats a symptom, and a high relevance score is not a probability of benefit.
Source records include individual composition-table entries, the deck, dietary guidance and product references. The number of records is not a count of clinical studies.

Web spot-checks on **2026-11-30 (India)** confirmed Dolo 650's paracetamol strength and listing,
New Coldact's two-ingredient formula and prescription requirement, Cetzine's cetirizine strength and
prescription requirement, NHS paracetamol cautions, and WHO's ORS/dehydration guidance.
These checks are recorded on the relevant medicine cards. Other catalogue entries retain the earlier research;
do not interpret a new build date as a new clinical review. Formulations and local requirements can change.

The X post's title was accessible but not its video; the supplied screenshots provided the visual reference.
Food imagery comes from the user's deck, not a newly licensed stock library. Confirm rights before public redistribution.

### Editing the knowledge base

- **Add/edit a food:** edit `data-src/curation/foods.ts`. Use a `decodedSlide` to reuse a decoded card, or a
  `manual` record with serving, benefits, preparation, cautions and sources. Supply a deck `tileImage` or original
  illustration, plus categories, diet and allergens. Run `extract-ppt` for new images, then `build-data`.
  Use `excludeNutrients` for reviewed exceptions to automated tags: lemon's vitamin C helps iron absorption,
  but the deck does not establish lemon as an iron-rich food. Pairings remain separate from nutrient-source lists.
- **Add/edit a concern:** edit `data-src/curation/concerns.ts` with aliases, key nutrients, escalation rules and
  source references. Link a wellness `board`, `tiles`, or explicit `curated` food relationships.
- **Rebuild USDA evidence:** [`catalogFoods.ts`](data-src/curation/catalogFoods.ts) provides ingredient, form, serving, aliases and allergen metadata. [`composition.ts`](data-src/curation/composition.ts) defines nutrient-specific thresholds and preparation/fortification exclusions. `npm run build-data` uses the shipped [USDA extract](data-src/composition/usda-fdc.json) offline. Use `npm run extract-composition` when changing the records; the importer uses checksum-pinned USDA releases.
- **Update relationships:** use a curated relationship with a reason, evidence level, score, caution and source.
  Set `derive: false` when generic nutrient-overlap expansion is inappropriate.
- **Update a planning goal:** edit [`planningGoals.ts`](data-src/curation/planningGoals.ts). Specify an explicit ingredient rule or named nutrient criteria, original wording and appropriate references. [`expandFoodGoals.ts`](data-src/curation/expandFoodGoals.ts) joins these rules to foods; it rejects a goal with no qualifying food. Existing symptom relationships are not multiplied by these rules.
- **Update medicines:** edit `data-src/research/otc-and-sources.json`, verifying the exact formulation and product
  source. Set `access` explicitly to `otc` or `prescription`; it is never inferred from prose or defaulted to OTC.
  Ingredient-key mappings live in `data-src/curation/medicines.ts`.
- Do not hand-edit `src/data/generated/dataset.json`. Run `npm run build-data`, `npm run validate-data` and
  `npm test` after curation. A qualified clinician/pharmacist should review content before a public health deployment.

---

## Offline, privacy and security

- **PWA:** Workbox precaches the app shell, the dataset and the small food images. Larger images are cached on first view. Model weights are cached by Transformers.js and WebLLM.
- **Updates:** the service worker explicitly activates and claims clients after a successful update so an old worker cannot indefinitely hide corrected content. The current search is preserved in the URL.
- **Food visuals:** 156 original foods retain their deck photos or original artwork. The 199 added foods use scalable food-group illustrations across the universe, results, planner and detail cards; these are not presented as ingredient photos.
- **Privacy:** no analytics and no accounts. Settings live in `localStorage`; embeddings live in IndexedDB. The only network calls are model downloads (Hugging Face, jsDelivr, GitHub raw) and, if you opt in, Jev.
- **CSP:** production builds inject a strict Content-Security-Policy ([`vite.config.ts`](vite.config.ts)). Scripts come only from `self` plus ONNX wasm, and there is no `eval` apart from `wasm-unsafe-eval`.
- **Dependencies:** `npm audit` is clean. A scoped `overrides` entry moves `workbox-build` to patched `glob@14` / `minimatch@11` without downgrading `vite-plugin-pwa`.

---

## Project structure

```
src/
  ai/              intent pipeline, AI runtime, capabilities, engines (dictionary, embeddings, WebLLM, Chrome AI, Jev)
  app/             App shell, state reducer, URL sync, copy helpers
  components/      TopBar, SearchPanel, FoodUniverse, InsightDock, FoodDrawer, FilterBar, PharmacyDialog, Guides, AiPanel…
  data/            Zod schema, dataset loader + index, generated dataset.json
  medicines/       OTC groups + combination checker
  ranking/         food ranking, multi-goal scoring, filters
  safety/          red-flag rules + classifier
  search/          normaliser, lexicon, typo correction, query parser
  visualization/   universe controller, physics, layout, Pixi / Canvas renderers, textures
  workers/         embedding + WebLLM workers
server/            Jev adapter + Vite dev/preview middleware
api/               serverless Jev endpoint
scripts/           extract-ppt, build-data, validate-data, make-icons
data-src/          extracted deck, curation sources, research JSON
```

## Deploying

`npm run build` produces a fully static `dist/` folder. It works on any static host (GitHub Pages, Netlify, Azure Static Web Apps, S3) because the base path is relative by default. To use Jev in production, deploy on a host that runs the `api/` function and set `TYPESAFE_API_KEY` there.

**Live site:** https://puppalasatish.github.io/nutriverse/ — every push to `main` is built and published by [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) (GitHub Pages, source "GitHub Actions"). GitHub Pages is static-only, so Jev shows as unavailable there.

## Testing

Tests use Vitest, Testing Library and jsdom. They cover:

- query parsing and typo rules;
- the semantic gate;
- engine merging;
- ranking and layout;
- GPU photo-resolution upgrades and reduced-motion packing;
- safety classification;
- medicine interactions;
- dataset integrity;
- the Jev adapter;
- the full App flow.

Final verification passed 84 tests, lint, TypeScript and the production build. Chromium checks included
320, 390, 768 and 1440 px widths with no horizontal overflow, WebGPU rendering (observed at 60 fps),
WebGL fallback, offline reload/search, emergency handling and stationary reduced-motion layouts.

Known QA caveat: explicitly disposing WebGPU renderers logs PixiJS `BindGroup` texture-destruction
warnings. These occurred during test-harness teardown; active rendering and photo upgrades worked.

## Disclaimer & sources

NutriVerse is for general education about food and everyday wellness. It is not medical advice, and it
does not diagnose, treat or prescribe. Medicine information is a summary of each product's label for
self-care awareness: always read the pack, follow a pharmacist's or doctor's advice, and seek urgent care
for red-flag symptoms. Every concern, nutrient and medicine links to its sources in the app. Food photos
come from the source deck.
