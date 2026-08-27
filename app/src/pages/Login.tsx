import { useState } from 'react'
import { supabase } from '../lib/supabase'

// Magic link, restricted to the practice email domain in Supabase Auth
// settings (spec §9). SSO via Entra ID replaces this when available.
export default function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    })
    if (error) setError(error.message)
    else setSent(true)
  }

  return (
    <form className="login" onSubmit={submit}>
      <h1>Pipeline Tracker</h1>
      {sent ? (
        <p>Check your inbox for a sign-in link.</p>
      ) : (
        <>
          <p className="muted">Sign in with your practice email address.</p>
          <input
            type="text"
            inputMode="email"
            placeholder="you@practice.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button type="submit">Send sign-in link</button>
          {error && <p className="error">{error}</p>}
        </>
      )}
    </form>
  )
}
