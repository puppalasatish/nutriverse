import { checkIntegrity, datasetSchema, type Dataset } from './schema.ts';

export class DatasetError extends Error {
  readonly details: string[];
  constructor(message: string, details: string[] = []) {
    super(message);
    this.name = 'DatasetError';
    this.details = details;
  }
}

/** Validates raw JSON against the schema and the cross-entity integrity rules. */
export function parseDataset(raw: unknown): Dataset {
  const parsed = datasetSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DatasetError(
      'The food dataset failed validation.',
      parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`),
    );
  }
  const issues = checkIntegrity(parsed.data);
  if (issues.length) {
    throw new DatasetError(
      'The food dataset has broken references.',
      issues.slice(0, 8).map((i) => `${i.path}: ${i.message}`),
    );
  }
  return parsed.data;
}

/**
 * The dataset is a separate, content-hashed chunk: the shell paints first and
 * a new data version invalidates the PWA cache automatically.
 */
export async function loadDataset(): Promise<Dataset> {
  let raw: unknown;
  try {
    raw = (await import('./generated/dataset.json')).default;
  } catch (err) {
    throw new DatasetError('Could not load the food dataset.', [err instanceof Error ? err.message : String(err)]);
  }
  return parseDataset(raw);
}
