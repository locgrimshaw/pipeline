import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

type AppRole = 'reader' | 'contributor' | 'lead' | 'admin'
const ROLE_RANK: Record<AppRole, number> = { reader: 0, contributor: 1, lead: 2, admin: 3 }

interface AuthState {
  session: Session | null
  loading: boolean
  role: AppRole
  atLeast: (role: AppRole) => boolean
}

const AuthContext = createContext<AuthState>({
  session: null,
  loading: true,
  role: 'reader',
  atLeast: () => false,
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const meta = (session?.user?.app_metadata ?? {}) as { app_role?: AppRole }
  const role: AppRole = meta.app_role ?? 'reader'
  const atLeast = (required: AppRole) => ROLE_RANK[role] >= ROLE_RANK[required]

  return (
    <AuthContext.Provider value={{ session, loading, role, atLeast }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
