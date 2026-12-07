import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractStation, mapBodyGroup, normalizeEquipment } from '../src/lib/station.ts';

const SOURCE_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../src/data/exercises.json');

const response = await fetch(SOURCE_URL);
if (!response.ok) {
  throw new Error(`Failed to fetch exercises: ${response.status} ${response.statusText}`);
}

const rawList = await response.json();
if (!Array.isArray(rawList) || rawList.length === 0) {
  throw new Error('Unexpected exercise dataset format');
}

const groupCounts = {};
const transformed = rawList.map((item) => {
  const group = mapBodyGroup(item.primaryMuscles ?? [], item.category ?? 'strength');
  const equipment = normalizeEquipment(item.equipment ?? null);
  const station = extractStation({
    name: item.name ?? '',
    equipment: item.equipment ?? null,
    instructions: item.instructions ?? [],
  });

  groupCounts[group] = (groupCounts[group] ?? 0) + 1;

  return {
    id: item.id,
    name: item.name,
    group,
    equipment,
    station,
    primaryMuscles: item.primaryMuscles ?? [],
    secondaryMuscles: item.secondaryMuscles ?? [],
    mechanic: item.mechanic ?? null,
    level: item.level ?? 'beginner',
    images: Array.isArray(item.images) ? item.images : [],
    instructions: Array.isArray(item.instructions) ? item.instructions : [],
  };
});

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(transformed), 'utf8');

console.log(`Prepared ${transformed.length} exercises -> ${OUT_PATH}`);
console.log('By body group:', groupCounts);
console.log(
  'Sample stations:',
  transformed
    .filter((e) => e.equipment === 'Machine' || e.equipment === 'Cable')
    .slice(0, 8)
    .map((e) => `${e.name} => ${e.station}`),
);
