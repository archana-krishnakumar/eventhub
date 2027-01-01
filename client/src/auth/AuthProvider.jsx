import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { getMyProfile } from '../lib/api.js'
import { getApiErrorMessage } from '../lib/format.js'
import supabase from '../lib/supabase.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [sessionRevision, setSessionRevision] = useState(0)
  const sessionRevisionRef = useRef(0)

  useEffect(() => {
    let active = true
    let authEventReceived = false

    const updateSession = (nextSession) => {
      sessionRevisionRef.current += 1
      setSessionRevision(sessionRevisionRef.current)
      setSession(nextSession)
      setProfile(null)
      setProfileError('')
      setProfileLoading(Boolean(nextSession?.user?.id))
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        authEventReceived = true
        updateSession(nextSession)
        setAuthError('')
        setLoading(false)
      }
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active || authEventReceived) return

      if (error) {
        setAuthError(error.message)
      } else {
        updateSession(data.session)
        setAuthError('')
      }

      setLoading(false)
    }).catch((error) => {
      if (!active || authEventReceived) return
      setAuthError(getApiErrorMessage(error))
      updateSession(null)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    const requestRevision = sessionRevision

    if (!session?.user?.id) {
      return () => {
        active = false
      }
    }

    getMyProfile()
      .then((nextProfile) => {
        if (active && sessionRevisionRef.current === requestRevision) {
          setProfile(nextProfile)
        }
      })
      .catch((error) => {
        if (active && sessionRevisionRef.current === requestRevision) {
          setProfile(null)
          setProfileError(getApiErrorMessage(error))
        }
      })
      .finally(() => {
        if (active && sessionRevisionRef.current === requestRevision) {
          setProfileLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [session?.user?.id, sessionRevision])

  const signUp = ({ email, password, fullName }) =>
    supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim() },
      },
    })

  const signIn = ({ email, password }) =>
    supabase.auth.signInWithPassword({ email, password })

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        authError,
        profile,
        profileLoading,
        profileError,
        signUp,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.')
  }

  return context
}
