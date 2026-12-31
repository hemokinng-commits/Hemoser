import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const stripQuotes = (value: string | undefined): string =>
  (value || '').trim().replace(/^['"]+|['"]+$/g, '').trim();

const isValidHttpUrl = (value: string): boolean => {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
};

const rawSupabaseUrl = stripQuotes(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const supabaseAnonKey = stripQuotes(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

const createSafeSupabaseClient = (): SupabaseClient | null => {
  if (!rawSupabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (!isValidHttpUrl(rawSupabaseUrl)) {
    console.warn(
      'Supabase disabled: VITE_SUPABASE_URL must be a valid http:// or https:// URL.'
    );
    return null;
  }
  try {
    return createClient(rawSupabaseUrl, supabaseAnonKey);
  } catch (err) {
    console.warn('Supabase client initialization failed:', err);
    return null;
  }
};

export const supabase: SupabaseClient | null = createSafeSupabaseClient();
export const isSupabaseConfigured = Boolean(supabase);
