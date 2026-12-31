import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase table SQL for tracking AI Fix request counts per user:
 *
 * create table if not exists public.ai_fix_usage (
 *   user_id uuid primary key references auth.users(id) on delete cascade,
 *   email text,
 *   request_count integer not null default 0,
 *   updated_at timestamptz not null default now()
 * );
 * alter table public.ai_fix_usage enable row level security;
 * create policy "Users can read own usage" on public.ai_fix_usage
 *   for select using (auth.uid() = user_id);
 * create policy "Users can insert own usage" on public.ai_fix_usage
 *   for insert with check (auth.uid() = user_id);
 * create policy "Users can update own usage" on public.ai_fix_usage
 *   for update using (auth.uid() = user_id);
 */

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export async function getUserRequestCount(userId: string): Promise<{ total: number; daily: number }> {
  if (!supabase) return { total: 0, daily: 0 };
  const { data } = await supabase
    .from('ai_fix_usage')
    .select('request_count, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  const total = Number(data?.request_count ?? 0);
  const today = new Date().toISOString().slice(0, 10);
  const updatedDay = typeof data?.updated_at === 'string' ? data.updated_at.slice(0, 10) : '';
  const daily = updatedDay === today ? Math.min(total, 10) : 0;
  return { total, daily };
}

export async function recordUserRequestCount(userId: string, email: string | undefined): Promise<number> {
  if (!supabase) return 0;
  const { total: current } = await getUserRequestCount(userId);
  const next = current + 1;
  const { error } = await supabase
    .from('ai_fix_usage')
    .upsert(
      {
        user_id: userId,
        email: email || null,
        request_count: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  return error ? current : next;
}
