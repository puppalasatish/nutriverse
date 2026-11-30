# NutriVerse: AI models, benefits and setup

Checked on 30 November 2026 against the running development app and its source.

## The short answer

You already have AI running. The default is the instant dictionary plus a small
MiniLM semantic model inside the browser. The browser-LLM and Jev integrations
are already implemented; they are optional and switched off until you enable
them. Jev also needs a server-side API key.

My recommendation: keep the current default, try the smallest Qwen browser LLM
first, and evaluate Jev separately. Neither addition has yet demonstrated a
measured accuracy improvement on this app. More enabled models do not
automatically produce better recommendations.

## 1. Models used to build the project versus models inside the app

These are different things.

### Coding-session models

The earlier Copilot SDK session's local usage records contain:

| Recorded model ID | Recorded role | Recorded calls |
| --- | --- | ---: |
| `claude-opus-5.5` | Main coding session | 648 |
| `claude-sonnet-5.5` | Supporting agent | 85 |
| `gpt-6-sol` | Main session, short interval | 6 |
| `gpt-6-astra` | Main session, final verification/repair interval | 94 |

These records identify usage, not authorship of individual functions. They do
not establish that one particular model wrote a particular feature. None of
these coding-assistant models is bundled into NutriVerse.

For the printable-planner and catalog expansion, Claude Opus 5.5 was assigned
the planner implementation and food-composition ingestion. The coordinating
session handled goal curation, ranking integration and release verification.

### App runtime

| Engine | Actual model/technology | Job | Default |
| --- | --- | --- | --- |
| Instant dictionary | Curated aliases and typo rules; not an LLM | Recognizes known goals, foods, nutrients and common phrasings | Always on |
| Semantic understanding | `Xenova/all-MiniLM-L6-v2`, Transformers.js | Maps paraphrases to existing wellness/nutrient concepts using sentence embeddings | On |
| Browser LLM | One selected WebLLM/MLC instruction model from the table below | Classifies a query into existing topic/nutrient IDs | Off |
| Chrome built-in AI | Prompt API, labelled Gemini Nano; browser-managed version | Another optional local topic classifier | Off |
| Jev | TypeSafe System One, default alias `jev-latest` | Structured topic probabilities and additional safety signals | Off; also requires key |
| Food ranking | TypeScript weighted scoring, not a model | Selects and orders foods from the curated dataset | Always available |
| Orb graphics | PixiJS, WebGPU/WebGL and physics, not an AI model | Draws and animates the food universe | Automatic renderer selection |

MiniLM is an embedding model, not a conversational chatbot. It produces
384-dimensional vectors. This app uses WebGPU/fp16 when supported, otherwise
WebAssembly/q8; the UI estimates approximately 43 MB and 22 MB respectively.

Sources: [runtime defaults](src/ai/aiRuntime.ts#L70),
[embedding model and configuration](src/ai/engines/embeddingEngine.ts#L9),
[Chrome engine](src/ai/engines/chromeAiEngine.ts),
[ranking](src/ranking/rankFoods.ts#L71).

### Browser LLM choices

All five configured IDs were found in the installed WebLLM model registry.
This validates their availability in the runtime, not inference quality.

| UI choice | Exact model ID | App's estimated download | Requirement |
| --- | --- | ---: | --- |
| Qwen2.5 0.5B (fast) | `Qwen2.5-0.5B-Instruct-q4f16_1-MLC` | 290 MB | WebGPU + shader-f16 |
| Qwen2.5 0.5B (f32) | `Qwen2.5-0.5B-Instruct-q4f32_1-MLC` | 300 MB | WebGPU |
| SmolLM2 360M (smallest) | `SmolLM2-360M-Instruct-q4f16_1-MLC` | 200 MB | WebGPU + shader-f16 |
| Llama 3.2 1B (smarter) | `Llama-3.2-1B-Instruct-q4f16_1-MLC` | 700 MB | WebGPU + shader-f16 |
| Qwen2.5 1.5B (best) | `Qwen2.5-1.5B-Instruct-q4f16_1-MLC` | 1,000 MB | WebGPU + shader-f16 |

You select ONE of these for the Browser LLM engine. They perform the same job;
they are not five models assigned to different body systems. "Smarter" and
"best" are existing UI labels, not results of an app-specific benchmark.
Download size is not the same as total RAM/VRAM usage.

The default is the 0.5B f16 variant if shader-f16 is available, otherwise the
0.5B f32 variant: [model options and selection](src/ai/engines/webLlmEngine.ts#L15).

## 2. Why the current output already looks good

About shows the current catalog counts and distinguishes deck links, measured
food composition and food-group guidance. Its dictionary and semantic engine identify the
query; ordinary code then selects existing data and renders the result.

Adding an LLM or Jev does NOT automatically add new foods, medical knowledge,
recipes, diagnosis, a conversational interface or better graphics. In the
current implementation both are deliberately restricted to understanding the
query. **Planner**, immediately after **Body signals**, builds weekly and monthly
food checklists from explicit selections without asking any model. Neither the
planner nor the optional classifiers generate a prescription or a full meal plan.

The local LLM's response contract is:

```json
{
  "topics": ["better-sleep"],
  "nutrients": [],
  "urgent": false
}
```

This is an illustrative valid response, NOT a response measured from an
enabled LLM during this check. The schema allows at most three topics and two
nutrients, restricted to known IDs. Generation uses `temperature: 0` and
`max_tokens: 80`.

See [prompt/schema](src/ai/engines/llmPrompt.ts#L28) and
[WebLLM request](src/ai/engines/webLlmEngine.ts#L64).

### What I observed without changing your settings

The running app reported:

- Dictionary: Ready.
- MiniLM: Ready on WebGPU; 1,143 indexed phrasings, including rejection anchors.
- Browser LLM: Off; Qwen2.5 0.5B (fast) selected.
- Chrome built-in AI: Off; capability reported Downloadable.
- Jev: Not available here, with "No TYPESAFE_API_KEY on this server".
- WebGPU and shader-f16 were available on the checked browser.

For the built-in example "mind won't switch off at bedtime", the dictionary
had no match. MiniLM contributed Better sleep (83%) AND Focus (80%); the whole
analysis took 295 ms in that run. This demonstrates genuine semantic
understanding, but also an extra interpretation worth improving.

The engine states were observed before submitting the query, and the trace
was inspected after analysis. During analysis the app calls its currently
ready engines and waits within their budgets. I did not activate or download
an optional LLM, enable Chrome AI, send a Jev POST, or change your engine settings.

## 3. What you gain, and what you trade off

| Option | Potential advantage | Trade-off / limitation |
| --- | --- | --- |
| Current dictionary + MiniLM | Fast, private, inexpensive semantic search; already works | Can attach related but unintended goals |
| Browser LLM | Another way to interpret less familiar wording and multiple clauses; strong local-AI demonstration | Larger download, RAM/VRAM/battery usage, slower inference; small models can misclassify |
| Jev | Structured Choice probabilities and two Noul checks, no client GPU needed for Jev itself; useful comparison with local engines | Requires network, provider account/key and applicable API charges; submitted query leaves the device |
| Both | Useful experiment or demonstration of local versus cloud interpretation | More latency, resource use and possible disagreement; not proven to improve this app's accuracy |

Jev is NOT an animation library and does not generate the food universe.
TypeSafe describes it as a structured-decision model, rather than a text
generation model: [official introduction](https://docs.typesafe.ai/introduction.md).

### Why you might enable a model and see no difference

1. It must reach Ready BEFORE the search is submitted.
2. Submit the query again after enabling it. The app uses `readyEngines()` at
   search time; it does not automatically reinterpret an already completed
   search when another model finishes loading.
3. If the dictionary covers the whole query, the pipeline skips Browser LLM,
   Chrome AI and Jev. MiniLM still runs. The trace says
   `dictionary understood every word`.
4. An engine may agree with the existing interpretation, so the visible foods
   remain the same.
5. A weak, invalid, late or failed answer may be ignored. Check the trace.

Current per-search budgets: MiniLM 1.5 s, Browser LLM 8 s, Chrome AI 6 s,
Jev 3 s. These are inference budgets, not download time limits.

Sources: [App search call](src/app/App.tsx#L107),
[pipeline budgets](src/ai/intentPipeline.ts#L8),
[fast-path skip](src/ai/intentPipeline.ts#L114).

## 4. Enable the browser LLM: no API key or new package needed

1. Keep the existing development server running:

   ```powershell
   npm run dev
   ```

   Open the URL Vite prints, currently `http://localhost:5173/`.

2. Use a current Chrome or Edge browser on your laptop/desktop. The integrated
   browser worked for MiniLM/WebGPU, but optional WebLLM inference has not been
   benchmarked here. Check **AI lab > This device** for WebGPU and shader-f16.

3. Open the **AI lab** using the AI badge in the top bar.

4. In **Browser LLM**, select **Qwen2.5 0.5B (fast)** while the switch is OFF.
   If shader-f16 is unavailable, select **Qwen2.5 0.5B (f32)** instead.

5. Turn **Browser LLM** ON. Keep the tab open and the internet connected for the
   initial download. Model files and compiled kernels are loaded before use.

   Expected states from the implementation:

   ```text
   Off -> Queued -> Downloading/Loading -> warm-up -> Ready
   ```

   These are expected setup states, not a claimed successful optional-model run.
   Download/cache progress appears in the card. Models are cached by the browser;
   cache eviction, a different browser/origin, or clearing site data may require
   another download.

6. Wait for **Ready**, then submit a new search such as
   **"mind won't switch off at bedtime"**.

7. Reopen **AI lab > Last search, step by step**. Look for **Browser LLM** and
   its result, time and JSON note:
   - **Contributed**: added an interpretation.
   - **Agreed**: matched the dictionary interpretation.
   - **Skipped**: the dictionary fully covered the query.
   - **Timed out / Error / No match**: it did not provide a usable contribution.

8. Compare with the same query while Browser LLM is OFF. Keep MiniLM ON in both
   runs. Do not treat a different answer as automatically better.

9. Only then try Qwen2.5 1.5B, selecting it while OFF before enabling again.
   It may be more capable but also slower; the current 8-second budget matters.

No OpenAI key, Ollama installation or separate Python server is required for
this path. WebLLM executes locally on WebGPU after loading its assets.

Source: [EngineCard controls](src/components/AiPanel.tsx#L96),
[runtime start](src/ai/aiRuntime.ts#L203),
[WebLLM loading](src/ai/engines/webLlmEngine.ts#L46),
[official WebLLM usage](https://webllm.mlc.ai/docs/user/basic_usage.html).

### Browser LLM troubleshooting

| Symptom | Action |
| --- | --- |
| "Needs WebGPU" | Try a current supported Chrome/Edge installation with hardware acceleration and a supported GPU; restart the browser if its settings changed |
| shader-f16 unavailable | Use the f32 variant; do not force an f16 model |
| "Fell back" | Read the error on the card; check download connectivity, browser storage and GPU availability |
| Long first load | Allow the download and compilation to finish; use the 0.5B model first |
| Repeated timeouts | Compare the smaller model; record timing before changing budgets |
| Ready but unchanged results | Resubmit the query and inspect the trace; it may have been skipped or agreed |

## 5. Enable Jev: configure the existing server adapter

1. Create/sign into a TypeSafe account and obtain an API key from the
   [TypeSafe console](https://console.typesafe.ai/keys).
   Check current access, billing and limits there; do not assume free API usage.
   The [official quickstart](https://docs.typesafe.ai/introduction/quickstart.md)
   confirms this key location and `jev-latest` usage.

2. In the project root, create or edit `.env.local` yourself:

   ```dotenv
   TYPESAFE_API_KEY=YOUR_REAL_KEY_HERE
   TYPESAFE_MODEL=jev-latest
   ```

   Replace the placeholder locally. Do not paste the real key into chat,
   screenshots, React code or a `VITE_*` variable. Preserve any other entries in
   an existing environment file. This check did not open your environment files.

3. Stop YOUR current dev server with Ctrl+C in its terminal, then restart:

   ```powershell
   npm run dev
   ```

   Vite reads these variables when starting; changing the file alone is not
   enough for a running instance. Use the newly printed URL.

4. Verify configuration without exposing the key:

   ```powershell
   Invoke-RestMethod http://localhost:5173/api/jev-intent | ConvertTo-Json -Compress
   ```

   Expected configuration response after setup:

   ```json
   {"enabled":true,"model":"jev-latest"}
   ```

   IMPORTANT: `enabled:true` only means a non-empty key is configured. It does
   not validate the key, account balance, API access or inference response.

5. Refresh the app, open **AI lab**, and switch **Jev by TypeSafe** ON.
   The card should change from unavailable/off through checking to Ready.
   Ready also checks configuration, not a paid inference request.

6. Submit a fresh natural-language query, then inspect **Last search, step by
   step**. A Jev trace with returned topics/probabilities confirms that it was
   actually invoked, unless the trace explicitly says it was skipped.

7. Compare the result with Jev OFF, using the same query and filters.
   Note correctness, extra unwanted goals, latency and provider cost.

The existing request route is:

```text
Browser POST /api/jev-intent
    -> server-held TYPESAFE_API_KEY
    -> https://api.typesafe.ai/v1/systemone
    -> Jev topic probabilities + safety signals
    -> validated app concepts
    -> existing food ranking and UI
```

The server asks one **Choice** question over known wellness/nutrient topics
plus "none", and two **Noul** questions about emergency and self-harm signals.
It is not asking Jev to invent treatments or medicines.

The browser sends up to 280 characters. The local adapter has a 30-request/minute
per-IP limiter and an 8-second upstream timeout. The app currently stops waiting
for Jev after 3 seconds; an answer arriving later may not affect the search.

Sources: [environment loading](vite.config.ts#L37),
[dev/preview middleware](server/jevPlugin.ts),
[request structure](server/jev.ts#L66),
[configuration versus inference](server/jev.ts#L131),
[browser adapter](src/ai/engines/jevEngine.ts).

### Jev troubleshooting

| Symptom | Meaning / next check |
| --- | --- |
| `enabled:false` | This running server did not receive a non-empty key; check root location, variable name and restart |
| `enabled:true`, but UI unavailable | Refresh after restarting the server; confirm you are on its URL |
| Trace says Skipped | Dictionary coverage triggered the fast path; this is intentional |
| Proxy error | Inspect the server/network response; configuration alone does not prove the key works |
| HTTP 429 | Local rate limit was reached |
| HTTP 502 with an upstream status | TypeSafe rejected the request or the upstream failed; check key, access, quota and response |
| Timeout | Check actual latency and the 3-second browser versus 8-second server budgets |

For public hosting, the static front end alone cannot run Jev. Deploy an
appropriate server/API function with server-side environment variables.
[The API entry](api/jev-intent.ts) exists, but deployment must be adapted and
verified on the chosen host. Do not put a secret in the static bundle.

## 6. What I would improve next, in priority order

1. **Interpretation precision and user correction.** The actual bedtime example
   added Focus to Better sleep. Add a clear way to remove an unwanted interpreted
   goal, and consider a confirmation question for close competing interpretations.
   The current additive merge means a new LLM does not automatically remove a
   wrong dictionary match or an already selected semantic concept.

2. **A small, labelled evaluation set.** Compare current defaults, MiniLM plus
   browser LLM, and MiniLM plus Jev on the same English/Hinglish/Telugu examples.
   Measure correct topics, unwanted extra topics, abstentions, emergency false
   negatives, latency and cost. Include negation and mixed concerns. Keep only
   improvements demonstrated on held-out examples.

3. **Better Jev multi-goal design.** The current Choice selects among competing
   topics. For genuinely independent goals, evaluate per-goal Noul questions on
   a shortlisted candidate set rather than interpreting a single-choice
   distribution as independent multi-label probabilities. This is a proposed
   change, not how the current integration works.

4. **Confidence and deadline clarity.** Align frontend/backend time budgets and
   cancellation. Separate relevance scores, model probabilities and clinical
   evidence in the UI. The local LLM's first topic receives a fixed score of
   0.82, then 0.75 and 0.68 by position; these are not measured model probabilities.

5. **More useful food decisions, not just more models.** Consider meal suggestions
   using selected foods, realistic servings, affordability/local availability
   and shopping lists, while preserving allergens and diet filters. Health
   constraints require conservative handling and appropriate professional review.

6. **Evidence quality before public health deployment.** Review approximate deck
   quantities and food-goal links with a qualified professional, maintain
   formulation-specific medicine references, and confirm image reuse rights.
   More powerful query classification does not clinically validate the dataset.

### Implementation details behind these recommendations

- `analyze(query, ctx)` runs deterministic safety first, parses the dictionary,
  then consults ready AI engines in parallel. Blocking safety results return
  before model calls.
- `mergeMatches(lexical, ai, coverage)` uses a 0.6 AI admission floor, or 0.8
  when dictionary coverage is complete. Agreement adds
  `0.04 * (numberOfVotes - 1)`, capped at 0.97. Exact/joined dictionary matches
  are retained. These values are not probabilities of health benefit.
- `answerToMatches(...)` assigns local LLM topic scores as `0.82 - 0.07 * index`
  and nutrient scores as `0.8 - 0.07 * index`.
- The Jev adapter maps a returned topic probability `p` and answer confidence
  `c` to `min(0.95, p * (0.6 + 0.4 * c) + 0.15)`.
- Food ranking uses
  `0.40*concern + 0.25*nutrient + 0.15*evidence + 0.10*datasetConfidence + 0.10*crossGoal`.
  The confidence term here is FOOD DATA confidence, not LLM confidence.
  Displayed food scores are relative to the best result.
- `withAiAdvisory(...)` considers an AI signal at 0.7 or above only when
  deterministic safety found nothing. It never reduces an existing rule-based
  warning and does not independently block foods.

Sources: [analysis and merge](src/ai/intentPipeline.ts#L48),
[local LLM scoring](src/ai/engines/llmPrompt.ts#L70),
[Jev mapping](src/ai/engines/jevEngine.ts),
[ranking/display](src/ranking/rankFoods.ts#L71),
[safety advisory](src/safety/classifySafety.ts#L72).

## 7. Verification transcript

No application code or credentials were changed for this guide. The optional
LLM and Jev have NOT been live-benchmarked. The following are the commands and
browser snippets used for this check, with relevant returned output preserved.

<details>
<summary>Commands, browser snippets and observed output</summary>

### Development server discovery

Attempted a separate dev instance without changing AI defaults:

```powershell
npm run dev -- --host 127.0.0.1 --port 4331 --strictPort
```

Output:

```text
> nutriverse@1.0.0 dev
> vite --host 127.0.0.1 --port 4331 --strictPort

error when starting dev server:
Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 22700).
Pass --bypass-lock to bypass this check.
```

The duplicate instance exited. I did not bypass the lock or stop your existing
server. A probe made before retrieving that startup failure was:

```powershell
Invoke-RestMethod http://127.0.0.1:4331/api/jev-intent | ConvertTo-Json -Compress
```

It reported:

```text
Invoke-RestMethod : Unable to connect to the remote server
```

I then used the existing server:

```powershell
Invoke-RestMethod http://localhost:5173/api/jev-intent | ConvertTo-Json -Compress
```

Actual output:

```json
{"enabled":false,"model":"jev-latest"}
```

### Inspecting the actual AI panel

A new QA browser tab opened `http://localhost:5173/`; an earlier QA tab handle
was no longer available. The following Playwright snippet inspected the panel:

```javascript
await page.getByRole('button', { name: /^AI lab:/ }).click();
return await page.getByRole('dialog').innerText();
```

Relevant returned lines, with line breaks expanded:

```text
Model: Xenova/all-MiniLM-L6-v2
Ready · 1143 phrasings indexed
Qwen2.5 0.5B (fast) · ~290 MB
No TYPESAFE_API_KEY on this server
```

The full panel showed Browser LLM and Chrome built-in AI Off, MiniLM Ready on
WebGPU, and the Jev switch disabled. On first load the top bar said
`Preparing local intelligence…`; it later said `On-device AI · Semantic`.

### Testing the semantic example

The first selector was too broad because the same example exists in both the
home page and the dialog:

```javascript
await page.getByRole('button', { name: /^“mind won’t switch off at bedtime”/ }).click();
await page.getByRole('heading', { level: 2, name: /Foods that may support/ }).waitFor();
await page.getByRole('button', { name: /^AI lab:/ }).click();
await page.locator('.trace tbody tr').filter({ hasText: 'Semantic understanding' }).waitFor();
return await page.locator('.trace').innerText();
```

The browser tool reported:

```text
locator.click: Error: strict mode violation: getByRole('button', { name: /^“mind won’t switch off at bedtime”/ }) resolved to 2 elements:
```

The corrected, successful snippet scoped the click to the dialog:

```javascript
await page.getByRole('dialog').getByRole('button', { name: /^“mind won’t switch off at bedtime”/ }).click();
await page.getByRole('heading', { level: 2, name: /Foods that may support/ }).waitFor();
await page.getByRole('button', { name: /^AI lab:/ }).click();
await page.locator('.trace tbody tr').filter({ hasText: 'Semantic understanding' }).waitFor();
return await page.locator('.trace').innerText();
```

Returned result, exactly as serialized by the browser tool:

```text
Result: "“mind won’t switch off at bedtime” · 295 ms total\n\nENGINE\tRESULT\tTIME\tUNDERSTOOD\nInstant dictionary\tNo match\nno dictionary match\n\t5 ms\t\nSemantic understanding\tContributed\nnearest: Better sleep (cos 0.70)\n\t287 ms\tBetter sleep 83%Focus 80%\n\nFinal:\nBetter sleep\nSemantic AI\nFocus\nSemantic AI"
```

### Verifying available WebLLM model IDs without downloading weights

```powershell
@'
import { prebuiltAppConfig } from '@mlc-ai/web-llm';
const ids = [
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
  'SmolLM2-360M-Instruct-q4f16_1-MLC',
  'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
];
for (const id of ids) {
  console.log(`${id}: ${prebuiltAppConfig.model_list.some(m => m.model_id === id) ? 'available' : 'NOT FOUND'}`);
}
'@ | node --input-type=module
```

Actual output:

```text
Qwen2.5-0.5B-Instruct-q4f16_1-MLC: available
Qwen2.5-0.5B-Instruct-q4f32_1-MLC: available
SmolLM2-360M-Instruct-q4f16_1-MLC: available
Llama-3.2-1B-Instruct-q4f16_1-MLC: available
Qwen2.5-1.5B-Instruct-q4f16_1-MLC: available
```

</details>
