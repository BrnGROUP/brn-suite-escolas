
/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const isValidUrl = (url: string | undefined): url is string => {
  try {
    if (!url) return false;
    new URL(url);
    return true;
  } catch (_) {
    return false;
  }
};

if (!isValidUrl(supabaseUrl) || !supabaseAnonKey) {
  const errorMsg = '🚨 [BRN Suite] Supabase URL or Anon Key is missing or invalid. Check your .env.local file for VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.';
  console.error(errorMsg);
  throw new Error(errorMsg);
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const SUPABASE_PAGE_SIZE = 1000;

/**
 * Fetches all rows from a PostgREST/Supabase query by paginating in chunks of 1000,
 * preventing silent truncation at PostgREST's default 1000-row limit.
 * Callers MUST include a deterministic .order(...) (with a unique tie-breaker like id)
 * inside uildQuery so rows are never skipped or duplicated across pages.
 */
export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize: number = SUPABASE_PAGE_SIZE
): Promise<T[]> {
  const allRows: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) throw error;
    const batch = data || [];
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}
