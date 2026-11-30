import { imageUrl } from './dataIndex.ts';
import type { Food, FoodGroup } from './schema.ts';

// Original group illustrations, not photographs of individual ingredients.
const motifs: Record<FoodGroup, [string, string, string]> = {
  fruit: ['#843951', '#ff9a89', 'M50 41Q30 29 24 48C16 65 34 85 47 79Q51 76 56 79C70 84 85 60 76 46Q68 32 51 41ZM49 38Q48 23 62 20Q64 33 49 38Z'],
  vegetable: ['#24664e', '#96e6a8', 'M26 73Q16 33 76 22Q84 80 37 78ZM29 76L66 36M43 61L39 49M54 50L65 52'],
  'nuts-seeds': ['#70472f', '#f4c783', 'M28 66Q24 37 67 21Q83 56 57 74Q40 85 28 66ZM35 67Q40 46 63 31M44 70Q60 57 67 40'],
  'pulses-grains': ['#73612e', '#f9dc88', 'M32 81L64 25M43 60Q26 57 28 42Q45 44 43 60ZM49 50Q47 30 39 28Q33 40 49 50ZM48 57Q62 39 74 42Q69 57 48 57ZM40 70Q55 55 65 60Q58 75 40 70ZM57 36Q53 23 64 16Q70 29 57 36Z'],
  dairy: ['#3d6484', '#d2f3ff', 'M37 24H62V33L67 41V76Q67 80 62 80H36Q32 80 32 76V41L37 33ZM37 31H62M32 47H67M32 69H67'],
  'non-veg': ['#396d7b', '#a8e9ed', 'M18 53Q38 22 68 45L82 34V67L68 57Q42 80 18 53ZM44 37Q58 24 62 35M32 47Q39 53 33 62M25 51H26'],
  kitchen: ['#834c38', '#ffc49a', 'M19 54H76Q73 74 49 76Q25 74 19 54ZM33 79H63M53 51L71 25Q76 18 82 24Q86 28 80 33L60 51'],
  drinks: ['#306d8a', '#a5e6ff', 'M30 28H70L65 78H35ZM33 46Q42 39 51 46T68 45M51 34L59 18H69'],
};

const icons = new Map<FoodGroup, string>();
export function foodArtwork(food: Food, size: number): string {
  if (food.image) return imageUrl(food.image, size);
  const cached = icons.get(food.group);
  if (cached) return cached;
  const [base, ink, path] = motifs[food.group];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 100 100"><defs><radialGradient id="bg" cx=".35" cy=".28" r=".85"><stop stop-color="${base}"/><stop offset="1" stop-color="#12202c"/></radialGradient></defs><rect width="100" height="100" fill="url(#bg)"/><circle cx="50" cy="50" r="44" stroke="${ink}" opacity=".28" fill="none"/><path d="${path}" stroke="${ink}" fill="${ink}" fill-opacity=".29" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  icons.set(food.group, url);
  return url;
}
