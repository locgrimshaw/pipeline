import { useEffect, useState } from 'react'

// Minimal data-fetching hook: run a supabase query, get { data, error, loading }.
// deps re-runs the query (filters, route params).
export function useQuery<T>(
  fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>,
  deps: unknown[] = [],
) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    setLoading(true)
    fn().then(({ data, error }) => {
      if (!live) return
      setData(data)
      setError(error?.message ?? null)
      setLoading(false)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, loading, setData }
}
