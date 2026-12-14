import { ArrowLeft, Box, ImagePlus, Layers3, LogOut, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { type Catalog, type Collection, type Product, priceLabel } from './catalog';
import { api, ApiError, jsonBody } from './client';
import { Brand, Modal, Photo } from './ui';

type Editor = { type: 'product'; item: Product } | { type: 'collection'; item: Collection };
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Operação indisponível.';

const blankProduct = (collection = ''): Product => ({
  id: crypto.randomUUID(), name: '', collection_id: collection, description: '', price: null, previous_price: null,
  available: true, personalizable: false, published: false, featured: false, material: '', images: [], starts: null, ends: null,
});
const blankCollection = (): Collection => ({ id: crypto.randomUUID(), name: '', description: '', cover: null, active: true });

const inputDate = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

async function optimizePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Escolha JPG, PNG ou WebP.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Escolha uma foto de até 20 MB.');
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Não foi possível otimizar a foto.')),
      'image/webp', 0.86,
    ));
  } finally { image.close(); }
}

function EditForm({ editor, collections, saved, close, authExpired }:
  { editor: Editor; collections: Collection[]; saved: (id: string) => Promise<void>; close: () => void; authExpired: () => void }) {
  const { type, item } = editor;
  const product = editor.type === 'product' ? editor.item : null;
  const collection = editor.type === 'collection' ? editor.item : null;
  const [images, setImages] = useState(product?.images ?? (collection?.cover ? [collection.cover] : []));
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const limit = product ? 8 : 1;

  function handleError(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401) authExpired();
    setError(errorMessage(cause));
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    if (images.length + files.length > limit) {
      setError(`Limite de ${limit} foto(s).`);
      return;
    }
    setWorking(true);
    setError('');
    try {
      for (const file of files) {
        const body = await optimizePhoto(file);
        const { url } = await api<{ url: string }>('/api/admin/upload',
          { method: 'POST', headers: { 'Content-Type': body.type }, body });
        setImages(current => [...current, url]);
      }
    } catch (cause) { handleError(cause); }
    finally { setWorking(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setWorking(true);
    try {
      const data = new FormData(event.currentTarget);
      const get = (key: string) => String(data.get(key) ?? '').trim();
      const cents = (key: string) => get(key) === '' ? null : Math.round(Number(get(key)) * 100);
      const date = (key: string) => get(key) ? new Date(get(key)).toISOString() : null;
      const base = { type, id: item.id, name: get('name'), description: get('description') };
      const payload = product ? {
        ...base, collection_id: get('collection'), material: get('material'), images,
        price: cents('price'), previous_price: cents('previous_price'), available: data.has('available'),
        personalizable: data.has('personalizable'), featured: data.has('featured'), published: data.has('published'),
        starts: date('starts'), ends: date('ends'),
      } : { ...base, active: data.has('active'), cover: images[0] ?? null };
      await api('/api/admin/catalog', jsonBody('POST', payload));
      await saved(item.id);
    } catch (cause) { handleError(cause); }
    finally { setWorking(false); }
  }

  return <Modal title={(item.name ? 'Editar ' : 'Nova ') + (product ? 'peça' : 'categoria')}
    onClose={() => { if (!working) close(); }}>
    <form className="admin-form" onSubmit={submit}>
      <label>Nome<input name="name" required defaultValue={item.name} maxLength={product ? 150 : 100} /></label>
      <label>Descrição<textarea name="description" defaultValue={item.description} maxLength={3000} rows={3} /></label>
      {product ? <>
        <div className="form-row"><label>Categoria<select name="collection" required defaultValue={product.collection_id}>
          <option value="" disabled>Selecione</option>{collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Material<input name="material" maxLength={120} defaultValue={product.material} /></label></div>
        <div className="form-row"><label>Preço atual (R$)<input name="price" type="number" min="0" max="1000000" step="0.01"
          defaultValue={product.price === null ? '' : product.price / 100} placeholder="Consultar valor" /></label>
          <label>Preço anterior (R$)<input name="previous_price" type="number" min="0" max="1000000" step="0.01"
            defaultValue={product.previous_price == null ? '' : product.previous_price / 100} placeholder="Opcional para promoção" /></label></div>
        <div className="form-row"><label>Publicar a partir de<input name="starts" type="datetime-local" defaultValue={inputDate(product.starts)} /></label>
          <label>Ocultar a partir de<input name="ends" type="datetime-local" defaultValue={inputDate(product.ends)} /></label></div>
        <div className="checks">{([
          ['available', 'Disponível para pedido', product.available],
          ['personalizable', 'Personalizável', product.personalizable],
          ['featured', 'Em destaque', Boolean(product.featured)],
          ['published', 'Publicado', product.published ?? true],
        ] as const).map(([key, label, value]) => <label key={key}><input name={key} type="checkbox" defaultChecked={value} />{label}</label>)}</div>
      </> : <label className="check"><input name="active" type="checkbox" defaultChecked={collection?.active} /> Categoria ativa</label>}
      <div className="image-editor">
        <span>{product ? 'Fotografias' : 'Capa da categoria'}</span>
        <div className="image-list">{images.map((url, index) => <div key={url + index}>
          <Photo url={url} alt={`Foto ${index + 1}`} />
          <button type="button" className="icon-button" disabled={working} aria-label={`Remover foto ${index + 1}`}
            onClick={() => setImages(current => current.filter((_, position) => position !== index))}><X size={17} /></button>
        </div>)}</div>
        {images.length < limit && <label className="image-upload"><ImagePlus size={18} /> Adicionar {product ? 'fotos' : 'capa'}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple={Boolean(product)} disabled={working} onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            void upload(files);
          }} /></label>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button className="button primary" disabled={working} type="submit">{working ? 'Aguarde…' : 'Salvar'}</button>
        <button className="button secondary" type="button" disabled={working} onClick={close}>Cancelar</button></div>
    </form>
  </Modal>;
}

export default function Admin() {
  const [account, setAccount] = useState('');
  const [checking, setChecking] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [data, setData] = useState<Catalog>();
  const [type, setType] = useState<Editor['type']>('product');
  const [editor, setEditor] = useState<Editor>();
  const [deleting, setDeleting] = useState<Editor>();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function expired() {
    setAccount('');
    setEditor(undefined);
    setDeleting(undefined);
    setData(undefined);
    setError('Sessão encerrada. Entre novamente.');
  }
  function handleError(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401 && account) expired();
    else setError(errorMessage(cause));
  }
  async function load(signal?: AbortSignal) {
    const current = await api<Catalog>('/api/admin/catalog', { signal });
    if (!signal?.aborted) setData(current);
  }
  useEffect(() => {
    const controller = new AbortController();
    api<{ email: string }>('/api/admin/session', { signal: controller.signal })
      .then(result => setAccount(result.email))
      .catch(cause => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) return;
        setDisabled(cause instanceof ApiError && cause.status === 503);
        setError(errorMessage(cause));
      }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    load(controller.signal).catch(cause => { if (!controller.signal.aborted) handleError(cause); });
    return () => controller.abort();
  }, [account]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError('');
    try {
      const result = await api<{ email: string }>('/api/admin/session',
        jsonBody('POST', { email: form.get('email'), password: form.get('password') }));
      setAccount(result.email);
    } catch (cause) { handleError(cause); }
    finally { setWorking(false); }
  }
  async function signOut() {
    setWorking(true);
    setError('');
    try {
      await api('/api/admin/session', { method: 'DELETE' });
      setAccount('');
      setData(undefined);
      setMessage('');
    } catch (cause) { handleError(cause); }
    finally { setWorking(false); }
  }
  async function deleteItem() {
    if (!deleting) return;
    setWorking(true);
    setError('');
    setMessage('');
    try {
      await api('/api/admin/catalog', jsonBody('DELETE', { type: deleting.type, id: deleting.item.id }));
      setDeleting(undefined);
      setMessage('Item excluído.');
      await load();
    } catch (cause) { handleError(cause); }
    finally { setWorking(false); }
  }

  const collections = data?.collections ?? [];
  const products = data?.products ?? [];
  const list = type === 'product' ? products : collections;

  return <div className="admin-page">
    <header className="site-header"><div className="container header-inner"><Brand />
      <a href="/" className="text-link"><ArrowLeft size={17} /> Voltar à loja</a>
    </div></header>
    <main className="container admin-main">
      {checking ? <p role="status">Verificando sessão…</p> : !account ? <section className="login-card">
        <h1>Painel da loja</h1><p>Entre para gerenciar o catálogo da Leitão Geek.</p>
        <form className="admin-form" onSubmit={signIn}><label>E-mail<input required name="email" type="email" autoComplete="username" /></label>
          <label>Senha<input required name="password" type="password" autoComplete="current-password" /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={disabled || working}>{working ? 'Entrando…' : 'Entrar'}</button></form>
      </section> : <>
        <div className="section-heading"><div><h1>Painel da loja</h1><p>{account}</p></div>
          <button type="button" className="button secondary" disabled={working} onClick={signOut}><LogOut size={18} /> Sair</button></div>
        {data && <div className="dashboard">
          {[[Box, 'Produtos', products.length], [Layers3, 'Categorias', collections.length],
            [Star, 'Em destaque', products.filter(product => product.featured).length]].map(([Icon, label, count]) => {
            const DashboardIcon = Icon as typeof Box;
            return <article key={String(label)}><DashboardIcon size={22} /><div><strong>{String(count)}</strong><p>{String(label)}</p></div></article>;
          })}
        </div>}
        {message && <p role="status">{message}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {!data && <button className="button secondary" type="button" onClick={() => {
          setError(''); void load().catch(handleError);
        }}>Carregar catálogo</button>}
        {data && <>
          <div className="catalog-tools"><div className="tabs">
            <button type="button" aria-pressed={type === 'product'} onClick={() => setType('product')}>Produtos</button>
            <button type="button" aria-pressed={type === 'collection'} onClick={() => setType('collection')}>Categorias</button></div>
            <button type="button" className="button primary" onClick={() => setEditor(type === 'collection' || !collections.length
              ? { type: 'collection', item: blankCollection() }
              : { type: 'product', item: blankProduct(collections[0]?.id) })}>
              <Plus size={18} /> {type === 'collection' || !collections.length ? 'Nova categoria' : 'Novo produto'}</button></div>
          <div className="admin-list">{!list.length && <p>{type === 'product' && !collections.length
            ? 'Crie uma categoria para cadastrar a primeira peça.' : 'Nenhum item cadastrado.'}</p>}
            {list.map(item => {
              const product = 'collection_id' in item ? item : null;
              const target: Editor = 'collection_id' in item ? { type: 'product', item } : { type: 'collection', item };
              return <article key={item.id}><div><h3>{item.name}</h3>
                <p>{product ? [priceLabel(product), product.published === false ? 'Rascunho' : 'Publicado',
                  product.available ? 'Disponível' : 'Indisponível'].join(' · ') : ('active' in item && item.active ? 'Ativa' : 'Inativa')}</p></div>
                <div className="actions"><button type="button" className="icon-button" aria-label={`Editar ${item.name}`} onClick={() => setEditor(target)}><Pencil size={17} /></button>
                  <button type="button" className="icon-button" aria-label={`Excluir ${item.name}`} onClick={() => { setError(''); setDeleting(target); }}><Trash2 size={17} /></button></div>
              </article>;
            })}</div>
        </>}
      </>}
    </main>
    {editor && <EditForm key={editor.item.id} editor={editor} collections={collections} close={() => setEditor(undefined)}
      authExpired={expired} saved={async () => {
        setEditor(undefined); setError(''); setMessage('Alterações salvas.'); await load().catch(handleError);
      }} />}
    {deleting && <Modal title="Excluir item" onClose={() => { if (!working) setDeleting(undefined); }}>
      <p>Excluir “{deleting.item.name}” do catálogo?</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button type="button" className="button danger" disabled={working} onClick={deleteItem}>Excluir</button>
        <button type="button" className="button secondary" disabled={working} onClick={() => setDeleting(undefined)}>Cancelar</button></div>
    </Modal>}
  </div>;
}
