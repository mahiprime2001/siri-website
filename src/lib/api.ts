import { API_URL, authToken, replaceToken, signOut } from './auth'
import router from '../router'

export class ApiError extends Error {}

/** A read from siri-api with the signed-in person's token. View only: GET is all this site does. */
export async function apiGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const token = authToken()
  if (!token) {
    toLogin()
    throw new ApiError('Please sign in again.')
  }
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') query.set(k, String(v))
  const url = `${API_URL}${path}${query.toString() ? `?${query}` : ''}`

  let res: Response
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    throw new ApiError('No connection. Check the internet and pull to refresh.')
  }
  const fresh = res.headers.get('X-Access-Token')
  if (fresh) replaceToken(fresh)
  if (res.status === 401) {
    toLogin()
    throw new ApiError('Your sign-in has expired. Please sign in again.')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(body?.error || 'The server had a problem. Try again in a minute.')
  return body as T
}

function toLogin() {
  signOut()
  const here = router.currentRoute.value
  if (here.name !== 'login') router.replace({ name: 'login', query: { redirect: here.fullPath } })
}
