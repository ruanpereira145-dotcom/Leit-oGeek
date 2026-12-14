import { type Collection, type Product, demoCatalog } from '../src/catalog';
import { admin, sessionCookie, tokenFrom } from './session';
import { bucket, configured, type Env, rows, supabase, tables } from './supabase';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const mediaPath = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('/media/') && uuid.test(value.slice(7));
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const jsonHeaders = { 'Content-Type': 'application/json' };
const maxPhotoBytes = 5 * 1024 * 1024;
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;

function json(body: unknown, status = 200, suppliedHeaders: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...suppliedHeaders } });
}

const error = (message: string, status: number) => json({ error: message }, status);

async function catalog(env: Env, token?: string) {
  if (!configured(env)) return json(demoCatalog);
  const [collections, products] = await Promise.all([
    rows<Collection>(env, tables.collection, token),
    rows<Product>(env, tables.product, token, 'created_at.desc'),
  ]);
  return json({ collections, products });
}

async function login(request: Request, env: Env) {
  const { email, password } = await request.json() as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' || !password || password.length > 1024) {
    return error('Preencha e-mail e senha.', 400);
  }
  const result = await supabase(env, '/auth/v1/token?grant_type=password', {
    method: 'POST', headers: jsonHeaders, body: JSON.stringify({ email: email.trim(), password }),
  });
  if (result.status === 429) return error('Muitas tentativas. Aguarde e tente novamente.', 429);
  const failure = () => error('Credenciais inválidas ou conta sem acesso ao painel.', 401);
  if (!result.ok) return failure();
  const { access_token, expires_in } = await result.json() as { access_token: string; expires_in: number };
  const account = await admin(env, access_token);
  if (!account) return failure();
  return json({ email: account.email }, 200, {
    'Set-Cookie': sessionCookie(request, access_token, Math.min(expires_in || 3600, 3600)),
  });
}

function itemPayload(body: Record<string, unknown>, type: keyof typeof tables, id: string) {
  const { name, description, price, previous_price, available, personalizable, featured,
    published, images, collection_id, material, starts, ends, active, cover } = body;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > (type === 'product' ? 150 : 100)) return;
  const base = { id, name: name.trim(), description: typeof description === 'string' ? description.trim().slice(0, 3000) : '' };
  if (type === 'collection') {
    if (typeof active !== 'boolean' || (cover != null && !mediaPath(cover))) return;
    return { ...base, active, cover: cover ?? null };
  }
  if (typeof collection_id !== 'string' || !uuid.test(collection_id) ||
      !Array.isArray(images) || images.length > 8 || !images.every(mediaPath) ||
      ![available, personalizable, featured, published].every(value => typeof value === 'boolean') ||
      (price !== null && !amount(price)) ||
      (previous_price != null && (!amount(previous_price) || !amount(price) || previous_price <= price))) return;
  const dates = [starts, ends].map(value => value == null ? null : typeof value === 'string' ? Date.parse(value) : NaN);
  if (dates.some(value => Number.isNaN(value)) || (dates[0] !== null && dates[1] !== null && dates[0] >= dates[1])) return;
  return {
    ...base, collection_id, price, previous_price: previous_price ?? null, available, personalizable,
    featured, published, images, starts: starts ?? null, ends: ends ?? null,
    material: typeof material === 'string' ? material.trim().slice(0, 120) : '',
  };
}

async function changeItem(request: Request, env: Env, token: string) {
  const body = await request.json() as Record<string, unknown>;
  const type = body.type;
  const id = body.id ?? (request.method === 'POST' ? crypto.randomUUID() : null);
  if ((type !== 'product' && type !== 'collection') || typeof id !== 'string' || !uuid.test(id)) {
    return error('Identificador inválido.', 400);
  }
  const path = '/rest/v1/' + tables[type];
  if (request.method === 'DELETE') {
    const deleted = await supabase(env, path + '?id=eq.' + id, {
      method: 'DELETE', headers: { Prefer: 'return=representation' },
    }, token);
    if (deleted.status === 409) return error('Mova os produtos da categoria antes de removê-la.', 409);
    if (!deleted.ok) return error('Falha ao excluir item.', 502);
    return (await deleted.json() as unknown[]).length ? json({ id }) : error('Item não encontrado.', 404);
  }
  const payload = itemPayload(body, type, id);
  if (!payload) return error('Confira os campos, valores, datas e fotos antes de salvar.', 400);
  const saved = await supabase(env, path + '?on_conflict=id', {
    method: 'POST', headers: { ...jsonHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(payload),
  }, token);
  return saved.ok ? json({ id }) : error('O banco recusou o cadastro. Verifique os campos e a migração SQL.', 422);
}

async function upload(request: Request, env: Env, token: string) {
  const type = request.headers.get('Content-Type') ?? '';
  if (!imageTypes.includes(type)) return error('Envie uma imagem JPG, PNG ou WebP.', 415);
  const length = Number(request.headers.get('Content-Length'));
  if (length > maxPhotoBytes || !request.body) return error('Envie uma imagem de até 5 MB.', 413);
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxPhotoBytes);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > maxPhotoBytes) {
      await reader.cancel();
      return error('Envie uma imagem de até 5 MB.', 413);
    }
    bytes.set(value, size);
    size += value.length;
  }
  const signature = new TextDecoder().decode(bytes.subarray(0, 12));
  const matches = type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : type === 'image/png' ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
    : signature.startsWith('RIFF') && signature.endsWith('WEBP');
  if (size < 12 || !matches) return error('O arquivo não corresponde ao formato de imagem.', 400);
  const key = crypto.randomUUID();
  const result = await supabase(env, `/storage/v1/object/${bucket}/${key}`, {
    method: 'POST', headers: { 'Content-Type': type, 'x-upsert': 'false' }, body: bytes.subarray(0, size),
  }, token);
  return result.ok ? json({ url: '/media/' + key }) : error('Não foi possível guardar a fotografia.', 502);
}

async function media(request: Request, env: Env, pathname: string) {
  if (!mediaPath(pathname) || !configured(env)) return new Response(null, { status: 404 });
  const path = '/storage/v1/object/authenticated/' + bucket + '/' + pathname.slice(7);
  const method = request.method;
  let result = await supabase(env, path, { method });
  if (!result.ok && tokenFrom(request)) {
    const account = await admin(env, tokenFrom(request));
    if (account) result = await supabase(env, path, { method }, account.token);
  }
  if (!result.ok) return new Response(null, { status: result.status >= 500 ? 503 : 404 });
  const type = result.headers.get('Content-Type') ?? '';
  if (!imageTypes.includes(type)) return new Response(null, { status: 415 });
  return new Response(result.body, {
    headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function seo(path: string, env: Env) {
  const origin = env.SITE_URL ? new URL(env.SITE_URL).origin : null;
  if (path === '/robots.txt') {
    return new Response(origin ? `User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n` :
      'User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  const loc = origin?.replaceAll('&', '&amp;');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${loc ? `<url><loc>${loc}/</loc></url>` : ''}</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname: path } = url;
    const { method } = request;
    try {
      if (path === '/robots.txt' || path === '/sitemap.xml') return seo(path, env);
      if (path.startsWith('/media/')) return ['GET', 'HEAD'].includes(method)
        ? await media(request, env, path) : error('Método inválido.', 405);
      if (path === '/admin' || path.startsWith('/admin/')) {
        const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
        const headers = new Headers(page.headers);
        headers.set('X-Robots-Tag', 'noindex');
        return new Response(page.body, { status: page.status, headers });
      }
      if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
      if (path === '/api/catalog' && method === 'GET') return await catalog(env);
      if (!path.startsWith('/api/admin/')) return error('Página não encontrada.', 404);
      if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return error('Origem inválida.', 403);
      if (!configured(env)) return error('Painel indisponível. Configure o Supabase.', 503);
      if (path === '/api/admin/session' && method === 'POST') return await login(request, env);
      const token = tokenFrom(request);
      if (path === '/api/admin/session' && method === 'DELETE') {
        if (token) await supabase(env, '/auth/v1/logout?scope=local', { method: 'POST' }, token).catch(() => {});
        return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
      }
      const account = await admin(env, token);
      if (!account) return error('Entre com uma conta autorizada.', 401);
      if (path === '/api/admin/session' && method === 'GET') return json({ email: account.email });
      if (path === '/api/admin/catalog' && method === 'GET') return await catalog(env, account.token);
      if (path === '/api/admin/catalog' && ['POST', 'DELETE'].includes(method)) return await changeItem(request, env, account.token);
      if (path === '/api/admin/upload' && method === 'POST') return await upload(request, env, account.token);
      return error('Rota indisponível.', 404);
    } catch (cause) {
      if (cause instanceof SyntaxError) return error('Dados inválidos.', 400);
      return error('Serviço indisponível. Tente novamente.', 503);
    }
  },
};
