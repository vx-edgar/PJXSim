// Signing in to the free Firebase project with a Google key: for the live cursor (live.ts) and the access codes (src/access).
import { Offline } from './auth';

export interface Pass { idToken: string; refreshToken: string; expiresIn: string; localId: string; email: string; displayName?: string }
export async function firebaseSignIn(key: string, googleToken: string): Promise<Pass> {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: `access_token=${encodeURIComponent(googleToken)}&providerId=google.com`, requestUri: 'http://localhost', returnSecureToken: true }),
  }).catch(() => { throw new Offline(); }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.idToken) throw new Error(j.error?.message ?? `sign-in ${r.status}`);
  return j;
}
