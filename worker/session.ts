import { type Env, supabase } from './supabase';

const cookieName = 'leitao_admin';

export function tokenFrom(request: Request) {
  const token = request.headers.get('Cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  return token && /^[\w.-]+$/.test(token) ? token : undefined;
}

export function sessionCookie(request: Request, token: string, seconds: number) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}`;
}

export async function admin(env: Env, token?: string) {
  if (!token) return null;
  const user = await supabase(env, '/auth/v1/user', {}, token);
  if (!user.ok) return null;
  const { id, email, email_confirmed_at } = await user.json() as {
    id?: string; email?: string; email_confirmed_at?: string;
  };
  if (!id || !email || !email_confirmed_at) return null;
  const allowed = await supabase(env, '/rest/v1/rpc/jlc_is_admin', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  }, token);
  return allowed.ok && await allowed.json() === true ? { email, token } : null;
}
