import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseBackupJson } from './gym.ts';
import type { SessionChange } from './workoutHistory.ts';

function connect() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  try {
    return url && key ? createClient(url, key) : null;
  } catch {
    return null;
  }
}

export const supabase = connect();

export async function syncWorkoutHistory(
  client: SupabaseClient,
  userId: string,
  changes: readonly SessionChange[],
  signal: AbortSignal,
) {
  const rows = changes.map(({ id, session }) => ({ user_id: userId, session_id: id, payload: session }));
  const table = () => client.from('workout_sessions');
  const saves = rows.filter(({ payload }) => payload !== null);
  const deletions = rows.filter(({ payload }) => payload === null);
  const onConflict = 'user_id,session_id';

  if (saves.length > 0) {
    const { error } = await table().upsert(saves, { onConflict, ignoreDuplicates: true }).abortSignal(signal);
    if (error) throw error;
  }

  // A delayed save cannot fill in a previously deleted row.
  if (deletions.length > 0) {
    const { error } = await table().upsert(deletions, { onConflict }).abortSignal(signal);
    if (error) throw error;
  }

  const sessions: unknown[] = [];
  const pageSize = 200;
  let after: string | undefined;
  for (;;) {
    let query = table()
      .select('session_id, payload')
      .eq('user_id', userId)
      .not('payload', 'is', null)
      .order('session_id')
      .limit(pageSize);
    if (after !== undefined) query = query.gt('session_id', after);

    const { data, error } = await query.abortSignal(signal);
    if (error) throw error;
    sessions.push(...data.map(({ payload }) => payload));
    if (data.length < pageSize) break;
    after = data.at(-1)!.session_id;
  }

  return parseBackupJson(JSON.stringify({ routines: [], sessions })).sessions;
}
