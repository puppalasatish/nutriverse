/**
 * Readers for the USDA FoodData Central bulk downloads used by the
 * composition pipeline. Both datasets are public domain (CC0 1.0) releases
 * from USDA ARS; we only read the archives cached in data-src/composition/raw.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import JSZip from 'jszip';

export interface UsdaDataset {
  id: 'usda-sr-legacy' | 'usda-fndds';
  title: string;
  release: string;
  url: string;
  file: string;
  sha256: string;
}

export const USDA_DATASETS: UsdaDataset[] = [
  {
    id: 'usda-sr-legacy',
    title: 'FoodData Central — SR Legacy',
    release: '2018-04',
    url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip',
    file: 'sr_legacy_csv_2018-04.zip',
    sha256: 'b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0',
  },
  {
    id: 'usda-fndds',
    title: 'FoodData Central — FNDDS 2021–2023 (survey foods)',
    release: '2024-10-31',
    url: 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip',
    file: 'fndds_json_2024-10-31.zip',
    sha256: 'dfb06ae7ddc397ccd570b91c14b75438ab2ba39f64f22d321f61d4a52a77f3eb',
  },
];

export interface UsdaRecord {
  fdcId: number;
  dataset: UsdaDataset['id'];
  description: string;
  category: string | null;
  /** Amount per 100 g keyed by the USDA nutrient number ("203" = protein…). */
  nutrients: Record<string, number>;
}

/** Downloads the archive if it is missing, then verifies its checksum. */
export async function ensureArchive(ds: UsdaDataset, dir: string): Promise<Buffer> {
  const path = `${dir}/${ds.file}`;
  if (!existsSync(path)) {
    console.log(`downloading ${ds.url}`);
    const res = await fetch(ds.url);
    if (!res.ok) throw new Error(`${ds.url}: HTTP ${res.status}`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(await res.arrayBuffer()));
  }
  const buf = await readFile(path);
  const hash = createHash('sha256').update(buf).digest('hex');
  if (hash !== ds.sha256) throw new Error(`${ds.file}: checksum ${hash} does not match the pinned release`);
  return buf;
}

function parseCsv(t: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n') {
      row.push(f.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      f = '';
    } else f += c;
  }
  if (f || row.length) rows.push([...row, f]);
  const [head, ...rest] = rows;
  return rest.filter((r) => r.length > 1).map((r) => Object.fromEntries(head!.map((k, i) => [k, r[i] ?? ''])));
}

async function loadSrLegacy(buf: Buffer): Promise<UsdaRecord[]> {
  const zip = await JSZip.loadAsync(buf);
  const read = async (name: string) => {
    const file = Object.values(zip.files).find((f) => f.name.endsWith(`/${name}`));
    if (!file) throw new Error(`SR Legacy archive has no ${name}`);
    return parseCsv(await file.async('string'));
  };
  const numberById = new Map((await read('nutrient.csv')).map((n) => [n.id!, n.nutrient_nbr!]));
  const categories = new Map((await read('food_category.csv')).map((c) => [c.id!, c.description!]));
  const records = new Map<number, UsdaRecord>();
  for (const f of await read('food.csv')) {
    const fdcId = Number(f.fdc_id);
    records.set(fdcId, {
      fdcId,
      dataset: 'usda-sr-legacy',
      description: f.description!,
      category: categories.get(f.food_category_id!) ?? null,
      nutrients: {},
    });
  }
  for (const fn of await read('food_nutrient.csv')) {
    const rec = records.get(Number(fn.fdc_id));
    const nbr = numberById.get(fn.nutrient_id!);
    if (rec && nbr && fn.amount !== '') rec.nutrients[nbr] = Number(fn.amount);
  }
  return [...records.values()];
}

interface FnddsFood {
  fdcId: number;
  description: string;
  wweiaFoodCategory?: { wweiaFoodCategoryDescription?: string };
  foodNutrients: { nutrient: { number: string }; amount?: number }[];
}

async function loadFndds(buf: Buffer): Promise<UsdaRecord[]> {
  const zip = await JSZip.loadAsync(buf);
  const file = Object.values(zip.files).find((f) => f.name.endsWith('.json'));
  if (!file) throw new Error('FNDDS archive has no JSON file');
  const json = JSON.parse(await file.async('string')) as { SurveyFoods: FnddsFood[] };
  return json.SurveyFoods.map((f) => ({
    fdcId: f.fdcId,
    dataset: 'usda-fndds' as const,
    description: f.description,
    category: f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? null,
    nutrients: Object.fromEntries(
      f.foodNutrients.filter((n) => typeof n.amount === 'number').map((n) => [n.nutrient.number, n.amount!]),
    ),
  }));
}

/** Every SR Legacy and FNDDS record, keyed by FDC ID. */
export async function loadUsdaRecords(dir: string): Promise<Map<number, UsdaRecord>> {
  const [sr, fndds] = USDA_DATASETS;
  const all = [...(await loadSrLegacy(await ensureArchive(sr!, dir))), ...(await loadFndds(await ensureArchive(fndds!, dir)))];
  return new Map(all.map((r) => [r.fdcId, r]));
}
