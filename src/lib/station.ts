import type { BodyGroup, EquipmentType } from '../types.ts';

const LEGS_MUSCLES = new Set([
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
]);

const ARMS_MUSCLES = new Set(['biceps', 'triceps', 'forearms']);
const BACK_MUSCLES = new Set(['lats', 'middle back', 'lower back', 'traps']);
const SHOULDER_MUSCLES = new Set(['shoulders', 'neck']);

/** Map raw primary muscles + category to the 7 clean app body groups. */
export function mapBodyGroup(
  primaryMuscles: readonly string[],
  category: string,
): BodyGroup {
  if (category === 'cardio') return 'Cardio';
  const primary = (primaryMuscles[0] ?? '').toLowerCase();
  if (LEGS_MUSCLES.has(primary)) return 'Legs';
  if (ARMS_MUSCLES.has(primary)) return 'Arms';
  if (primary === 'chest') return 'Chest';
  if (BACK_MUSCLES.has(primary)) return 'Back';
  if (SHOULDER_MUSCLES.has(primary)) return 'Shoulders';
  if (primary === 'abdominals') return 'Core';
  return 'Core';
}

const EQUIPMENT_MAP: Record<string, EquipmentType> = {
  'body only': 'Bodyweight',
  machine: 'Machine',
  cable: 'Cable',
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  'e-z curl bar': 'EZ curl bar',
  kettlebells: 'Kettlebell',
  bands: 'Bands',
  'medicine ball': 'Medicine ball',
  'exercise ball': 'Exercise ball',
  'foam roll': 'Foam roll',
};

/** Normalize raw dataset equipment string to a display-ready equipment label. */
export function normalizeEquipment(rawEquipment: string | null): EquipmentType {
  if (!rawEquipment) return 'Other';
  return EQUIPMENT_MAP[rawEquipment.toLowerCase()] ?? 'Other';
}

const SPECIFIC_STATIONS: Array<[RegExp, string]> = [
  [/smith\s+machine/, 'Smith machine'],
  [/leg\s+press/, 'Leg press machine'],
  [/hack\s+squat/, 'Hack squat machine'],
  [/leg\s+extension/, 'Leg extension machine'],
  [/seated\s+leg\s+curl/, 'Seated leg curl machine'],
  [/lying\s+leg\s+curl|standing\s+leg\s+curl|leg\s+curl/, 'Leg curl machine'],
  [/calf\s+raise.*machine|seated\s+calf\s+raise|calf\s+press/, 'Calf raise machine'],
  [/pec\s+deck|butterfly/, 'Pec deck / butterfly machine'],
  [/lat\s+pulldown|wide-grip\s+lat|close-grip\s+front\s+lat|underhand.*pulldown|v-bar\s+pulldown/, 'Lat pulldown station'],
  [/seated\s+cable\s+row|leverage\s+iso\s+row|machine\s+row/, 'Seated row station'],
  [/t-bar\s+row/, 'T-bar row station'],
  [/preacher\s+curl|machine\s+preacher/, 'Preacher curl bench'],
  [/hyperextension|back\s+extension|roman\s+chair/, 'Hyperextension bench'],
  [/dip\s+machine|assisted.*dip|assisted.*pull-up|chin\/dip/, 'Assisted dip / pull-up machine'],
  [/parallel\s+bar|dip\s+station|\bdips\b/, 'Parallel dip bars'],
  [/pull-up|chin-up|muscle\s+up/, 'Pull-up bar'],
  [/ab\s+crunch\s+machine|seated\s+ab/, 'Seated ab crunch machine'],
  [/treadmill/, 'Treadmill'],
  [/stationary|recumbent\s+bike|bicycling/, 'Stationary bike'],
  [/elliptical/, 'Elliptical trainer'],
  [/rowing,\s*stationary|rower|ergometer/, 'Rowing ergometer'],
  [/stairmaster|stair\s+climber|stepmill/, 'Stair climber'],
  [/hip\s+abductor|thigh\s+abductor/, 'Hip abductor machine'],
  [/hip\s+adductor|thigh\s+adductor/, 'Hip adductor machine'],
  [/leverage\s+shoulder\s+press|shoulder\s+press\s+machine/, 'Shoulder press machine'],
  [/leverage\s+chest\s+press|chest\s+press\s+machine/, 'Chest press machine'],
  [/leverage\s+declin|decline.*machine/, 'Decline press machine'],
  [/leverage\s+incline|incline.*machine/, 'Incline press machine'],
  [/glute\s+kickback.*machine|butt\s+blaster/, 'Glute kickback machine'],
];

/** Extract a specific gym machine, pulley setup, or bench/rack label from name & first step. */
export function extractStation(input: {
  name: string;
  equipment: string | null;
  instructions: readonly string[];
}): string {
  const equipment = normalizeEquipment(input.equipment);
  const name = input.name.toLowerCase();
  const setup = (input.instructions[0] ?? '').toLowerCase();
  const text = `${name} ${setup}`;

  for (const [pattern, label] of SPECIFIC_STATIONS) {
    if (pattern.test(text)) {
      if (equipment === 'Cable' && !label.toLowerCase().includes('cable')) {
        return `Cable · ${label}`;
      }
      return label;
    }
  }

  if (equipment === 'Cable') {
    const pulley = /high\s+pulley|top\s+of\s+the\s+tower|upper\s+pulley/.test(text)
      ? 'High pulley'
      : /low\s+pulley|bottom\s+of\s+the\s+tower|lower\s+pulley/.test(text)
        ? 'Low pulley'
        : /crossover|both\s+pulleys|each\s+arm\s+of\s+a\s+cable/.test(text)
          ? 'Dual cable tower'
          : 'Cable tower';

    const attachment = /rope/.test(text)
      ? 'rope'
      : /v-bar|v\s+bar/.test(text)
        ? 'V-bar'
        : /ez|e-z|cambered/.test(text)
          ? 'EZ bar'
          : /straight\s+bar|lat\s+bar/.test(text)
            ? 'straight bar'
            : /ankle/.test(text)
              ? 'ankle strap'
              : /single\s+hand|d-handle|single\s+handle|stirrup/.test(text)
                ? 'single handle'
                : '';

    const bench = /incline\s+bench|incline\s+an\s+bench/.test(text)
      ? ' + incline bench'
      : /flat\s+bench/.test(text)
        ? ' + flat bench'
        : '';

    return attachment
      ? `Cable · ${pulley} + ${attachment}${bench}`
      : `Cable · ${pulley}${bench}`;
  }

  if (equipment === 'Barbell' || equipment === 'Dumbbell' || equipment === 'EZ curl bar') {
    const bench = /incline\s+bench|incline\s+dumbbell|incline\s+barbell/.test(text)
      ? 'Incline bench'
      : /decline\s+bench|decline\s+dumbbell|decline\s+barbell/.test(text)
        ? 'Decline bench'
        : /preacher/.test(text)
          ? 'Preacher bench'
          : /flat\s+bench|bench\s+press/.test(text)
            ? 'Flat bench'
            : /squat\s+rack|power\s+rack/.test(text)
              ? 'Squat rack'
              : '';
    return bench ? `${equipment} · ${bench}` : equipment;
  }

  if (equipment === 'Machine') {
    return 'Selectorized gym machine';
  }

  return equipment;
}
