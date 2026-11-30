/** The slice of DedicatedWorkerGlobalScope our workers use (avoids mixing the DOM and WebWorker libs). */
export interface WorkerScope<In> {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<In>) => void) | null;
}
