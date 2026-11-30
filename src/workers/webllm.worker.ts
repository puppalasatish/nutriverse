/**
 * WebLLM engine host. The 0.5B-parameter model runs here on WebGPU so token
 * generation never blocks the UI thread.
 */
import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';
import type { WorkerScope } from './workerScope.ts';

const handler = new WebWorkerMLCEngineHandler();
const scope = self as unknown as WorkerScope<unknown>;
scope.onmessage = (msg: MessageEvent) => handler.onmessage(msg);
