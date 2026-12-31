import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { type Session, type User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { setCurrentUserId } from '../services/db'

type AuthResult = { error: Error | null }
type SignUpResult = AuthResult & { confirmation: string | null }
type ResetPasswordResult = { error: Error | null; message: string | null }
type AuthContextValue = {
  user: User | null
  session: Session | null
  loading: boolean
  isDemoMode: boolean
  signIn: (email: string, password: string) => Promise<AuthResult>
  signInWithGoogle: () => Promise<AuthResult>
  signUp: (email: string, password: string, displayName: string) => Promise<SignUpResult>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<ResetPasswordResult>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const user = session?.user ?? null

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession)
        setCurrentUserId(nextSession?.user?.id ?? null)
        setLoading(false)
      }
    })
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) console.error('Unable to restore the auth session:', error.message)
      setSession(data.session)
      setCurrentUserId(data.session?.user?.id ?? null)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return { error: new Error('Supabase is not configured.') }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? new Error(error.message) : null }
  }, [])

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return { error: new Error('Supabase is not configured.') }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    return { error: error ? new Error(error.message) : null }
  }, [])

  const signUp = useCallback(async (email: string, password: string, displayName: string): Promise<SignUpResult> => {
    if (!isSupabaseConfigured) return { error: new Error('Supabase is not configured.'), confirmation: null }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: displayName.trim() } },
    })
    if (error) return { error: new Error(error.message), confirmation: null }
    return {
      error: null,
      confirmation: data.session ? null : 'Check your email to confirm your account.',
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return
    const { error } = await supabase.auth.signOut()
    if (error) throw new Error(error.message)
  }, [])

  const resetPassword = useCallback(async (email: string): Promise<ResetPasswordResult> => {
    if (!isSupabaseConfigured) return { error: new Error('Supabase is not configured.'), message: null }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    })
    if (error) return { error: new Error(error.message), message: null }
    return { error: null, message: 'Password reset email sent. Check your inbox.' }
  }, [])

  const isDemoMode = !isSupabaseConfigured

  return <AuthContext.Provider value={{ user, session, loading, isDemoMode, signIn, signInWithGoogle, signUp, signOut, resetPassword }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
