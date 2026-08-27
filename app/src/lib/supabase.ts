import { createClient } from '@supabase/supabase-js'

// The anon key is public by design; RLS protects the data (docs/security.md).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
)
