export type Unit = 'kg' | 'lb';

export type BodyGroup =
  | 'Legs'
  | 'Arms'
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Core'
  | 'Cardio';

export type WorkoutFocus = BodyGroup | 'Full body';

export type EquipmentType =
  | 'Machine'
  | 'Cable'
  | 'Barbell'
  | 'Dumbbell'
  | 'EZ curl bar'
  | 'Bodyweight'
  | 'Kettlebell'
  | 'Bands'
  | 'Medicine ball'
  | 'Exercise ball'
  | 'Foam roll'
  | 'Other';

export interface Exercise {
  id: string;
  name: string;
  group: BodyGroup;
  equipment: EquipmentType;
  station: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  mechanic: string | null;
  level: string;
  images: string[];
  instructions: string[];
}

export interface RoutineSet {
  id: string;
  weightKg: number;
  reps: number;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  sets: RoutineSet[];
}

export interface WorkoutRoutine {
  id: string;
  name: string;
  focus: WorkoutFocus;
  exercises: RoutineExercise[];
  lastPerformedAt?: string;
}

export interface SessionSet {
  id: string;
  weightKg: number;
  reps: number;
  completed: boolean;
  completedAt?: string;
  isPR?: boolean;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  sets: SessionSet[];
}

export interface ActiveSession {
  id: string;
  routineId?: string;
  name: string;
  focus: WorkoutFocus;
  startedAt: string;
  accumulatedMs: number;
  runningSince: number | null;
  restEndsAt: number | null;
  restTotalSec: number;
  exercises: SessionExercise[];
}

export interface CompletedSession {
  id: string;
  routineId?: string;
  name: string;
  focus: WorkoutFocus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  exercises: SessionExercise[];
}

export interface BodyweightEntry {
  id: string;
  date: string;
  weightKg: number;
}

export interface AppSettings {
  unit: Unit;
  defaultRestSec: number;
  autoStartRest: boolean;
}

export interface AppState {
  routines: WorkoutRoutine[];
  activeSession: ActiveSession | null;
  sessions: CompletedSession[];
  machineNotes: Record<string, string>;
  bodyweightLog: BodyweightEntry[];
  settings: AppSettings;
}
