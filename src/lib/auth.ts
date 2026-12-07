import { ref, computed } from 'vue'
import type { User } from './types'

const STORAGE_KEY = 'siri_admin_session'
const SESSION_TTL_HOURS = 8
export const API_URL = (import.meta.env.VITE_API_URL || 'https://api.ifleon.com').replace(/\/+$/, '')

interface Session {
  user: User
  expiresAt: number
  /** siri-api access token (for moving the data pages onto siri-api next) */
  token?: string
}

const session = ref<Session | null>(loadSession())

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    if (!parsed?.expiresAt || parsed.expiresAt < Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function persistSession(s: Session | null) {
  if (s) localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
  else localStorage.removeItem(STORAGE_KEY)
}

/** The siri-api token of the signed-in person, if any. */
export function authToken(): string | null {
  return session.value?.token ?? null
}

/** siri-api hands out a fresh token near expiry (X-Access-Token); keep it. */
export function replaceToken(token: string) {
  if (!session.value) return
  session.value = { ...session.value, token }
  persistSession(session.value)
}

/** The token was refused (expired, or signed in before tokens were kept): sign out. */
export function signOut() {
  session.value = null
  persistSession(null)
}

export function useAuth() {
  const user = computed(() => session.value?.user ?? null)
  const isAuthenticated = computed(() => session.value !== null)
  const isAdmin = computed(
    () => session.value?.user.role?.toLowerCase() === 'super_admin'
  )

  // The password is checked by siri-api; it never comes to the browser.
  async function login(email: string, password: string): Promise<User> {
    let res: Response
    try {
      res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      })
    } catch {
      throw new Error('Could not reach the server. Check the internet and try again.')
    }
    if (res.status === 401 || res.status === 400) {
      throw new Error('Invalid email or password')
    }
    const body = await res.json().catch(() => null)
    if (!res.ok || !body?.user || !body?.access_token) {
      throw new Error('Sign-in failed. Please try again.')
    }
    const data = body.user as User
    const role = String(body.user_role ?? data.role ?? '')

    const status = (data.status ?? '').toLowerCase()
    if (status && status !== 'active') {
      throw new Error('Account is not active. Contact your administrator.')
    }

    if (role.toLowerCase() !== 'super_admin') {
      throw new Error('Only super_admin accounts can sign in here.')
    }

    const u: User = {
      id: data.id,
      name: data.name,
      email: data.email,
      role: role || data.role,
      status: data.status,
    }
    const s: Session = {
      user: u,
      token: body.access_token,
      expiresAt: Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000,
    }
    session.value = s
    persistSession(s)
    return u
  }

  function logout() {
    signOut()
  }

  return { user, isAuthenticated, isAdmin, login, logout }
}
