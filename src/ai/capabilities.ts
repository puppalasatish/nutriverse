/** What this browser can run locally. Every probe is defensive: no API may throw at startup. */
export interface Capabilities {
  webgpu: boolean;
  shaderF16: boolean;
  adapterName: string | null;
  workers: boolean;
  wasm: boolean;
  chromeAi: 'unavailable' | 'downloadable' | 'downloading' | 'available';
  deviceMemoryGB: number | null;
  cores: number | null;
  saveData: boolean;
  isMobile: boolean;
}

interface GpuAdapterLike {
  features: { has(name: string): boolean };
  info?: { vendor?: string; architecture?: string; description?: string };
}
interface NavigatorGpu {
  gpu?: { requestAdapter(opts?: { powerPreference?: string }): Promise<GpuAdapterLike | null> };
  deviceMemory?: number;
  connection?: { saveData?: boolean };
  userAgentData?: { mobile?: boolean };
}

export interface ChromeLanguageModelSession {
  prompt(text: string, opts?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  clone?(opts?: { signal?: AbortSignal }): Promise<ChromeLanguageModelSession>;
  destroy(): void;
}

/** Chrome built-in AI (Prompt API, Gemini Nano). Declared minimally — the API is still evolving. */
export interface ChromeLanguageModelApi {
  availability(opts?: object): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(opts?: {
    monitor?: (m: EventTarget) => void;
    initialPrompts?: { role: 'system' | 'user' | 'assistant'; content: string }[];
    expectedInputs?: { type: 'text'; languages?: string[] }[];
    expectedOutputs?: { type: 'text'; languages?: string[] }[];
    signal?: AbortSignal;
  }): Promise<ChromeLanguageModelSession>;
}

export const chromeLanguageModel = (): ChromeLanguageModelApi | null =>
  ((globalThis as { LanguageModel?: ChromeLanguageModelApi }).LanguageModel ?? null);

export async function detectCapabilities(): Promise<Capabilities> {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & NavigatorGpu;
  const caps: Capabilities = {
    webgpu: false,
    shaderF16: false,
    adapterName: null,
    workers: typeof Worker !== 'undefined',
    wasm: typeof WebAssembly === 'object',
    chromeAi: 'unavailable',
    deviceMemoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    saveData: Boolean(nav.connection?.saveData),
    isMobile: Boolean(nav.userAgentData?.mobile) || /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? ''),
  };
  try {
    const adapter = nav.gpu ? await nav.gpu.requestAdapter({ powerPreference: 'high-performance' }) : null;
    if (adapter) {
      caps.webgpu = true;
      caps.shaderF16 = adapter.features.has('shader-f16');
      const info = adapter.info;
      caps.adapterName = [info?.vendor, info?.architecture].filter(Boolean).join(' ') || info?.description || null;
    }
  } catch {
    caps.webgpu = false;
  }
  try {
    const lm = chromeLanguageModel();
    if (lm) {
      caps.chromeAi = await lm.availability({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
    }
  } catch {
    caps.chromeAi = 'unavailable';
  }
  return caps;
}
