export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SITE_URL?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export const bucket = 'jlc-fotos';
export const tables = { collection: 'jlc_collections', product: 'jlc_products' } as const;
export const configured = (env: Env) => Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);

export async function supabase(env: Env, path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  const key = env.SUPABASE_PUBLISHABLE_KEY!;
  headers.set('apikey', key);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  return fetch(new URL(path, env.SUPABASE_URL), {
    ...init, headers, redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
}

export async function rows<T>(env: Env, table: string, token?: string, order = 'created_at.asc') {
  const all: T[] = [];
  let offset = 0;
  for (;;) {
    const result = await supabase(env, `/rest/v1/${table}?select=*&order=${order},id.asc&limit=250&offset=${offset}`,
      { headers: { Prefer: 'count=exact' } }, token);
    if (!result.ok) throw new Error('Catalog read failed');
    const page = await result.json() as T[];
    all.push(...page);
    offset += page.length;
    const total = Number(result.headers.get('Content-Range')?.split('/')[1]);
    if (!page.length || (Number.isFinite(total) ? offset >= total : page.length < 250)) return all;
  }
}
