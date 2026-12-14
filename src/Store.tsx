import { ArrowDownRight, ArrowRight, ArrowUpRight, Box, ChevronDown, CircleHelp, Instagram,
  Layers3, MapPin, Menu, MessageCircle, PackageCheck, Search, ShoppingBag, X } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from './client';
import { type Catalog, type Product, hasDiscount, money, priceLabel } from './catalog';
import { type Cart, cartKey, maxQuantity, orderMessage, readCart, subtotal, validQuantity } from './cart';
import { company, whatsapp } from './company';
import { Brand, Modal, Photo, WhatsApp } from './ui';

const navigation = [['Início', 'inicio'], ['Catálogo', 'catalogo'], ['Personalizados', 'personalizados'],
  ['Como funciona', 'como-funciona'], ['Perguntas frequentes', 'faq']];
const faq = [
  ['Vocês fazem produtos personalizados?', 'Envie sua ideia, as medidas e a quantidade pelo WhatsApp para avaliarmos a viabilidade.'],
  ['Posso enviar meu próprio arquivo 3D?', 'Sim. Envie seu arquivo STL ou OBJ diretamente na conversa para avaliação.'],
  ['Como solicito um orçamento?', 'Escolha um produto ou preencha o formulário de projeto. O WhatsApp abrirá com a mensagem pronta para você enviar.'],
  ['Quais materiais estão disponíveis?', 'Conte como a peça será usada para consultar os materiais indicados e disponíveis para o projeto.'],
  ['Qual é o prazo de produção?', 'O prazo depende da peça e da quantidade. Confirme a previsão no atendimento.'],
  ['Como funciona a entrega?', 'Informe seu CEP ou sua região no WhatsApp para consultar as opções de entrega.'],
  ['Posso escolher as cores?', 'Consulte as cores e os acabamentos disponíveis para a peça que você quer.'],
];
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();

function Quantity({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="quantity" aria-label="Quantidade" role="group">
    <button type="button" disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label="Diminuir quantidade">−</button>
    <output aria-live="polite">{value}</output>
    <button type="button" disabled={value >= maxQuantity} onClick={() => onChange(value + 1)} aria-label="Aumentar quantidade">+</button>
  </div>;
}

function Price({ product }: { product: Product }) {
  return <p className="price">{hasDiscount(product) && <del>{money(product.previous_price!)}</del>}
    <strong>{priceLabel(product)}</strong></p>;
}

function ProductDetail({ product, close, add }: { product: Product; close: () => void; add: (id: string, count: number) => void }) {
  const [image, setImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  return <Modal title={product.name} onClose={close}>
    <div className="detail-grid">
      <div><div className="detail-image"><Photo url={product.images[image]} alt={product.name} /></div>
        {product.images.length > 1 && <div className="photo-thumbs">{product.images.map((url, index) =>
          <button key={url + index} type="button" aria-label={`Foto ${index + 1}`} aria-pressed={index === image}
            onClick={() => setImage(index)}><Photo url={url} alt="" /></button>)}</div>}</div>
      <div className="detail-info">
        {product.description && <p>{product.description}</p>}
        {product.material && <p>Material · {product.material}</p>}
        {product.personalizable && <p>Personalizável. Consulte cores e acabamentos pelo WhatsApp.</p>}
        <Price product={product} />
        {product.available
          ? <><Quantity value={quantity} onChange={setQuantity} />
            <button className="button primary" onClick={() => { add(product.id, quantity); close(); }}>Adicionar ao carrinho</button>
            <WhatsApp className="button secondary" message={orderMessage([{ product, quantity }])}>Pedir pelo WhatsApp</WhatsApp></>
          : <p>Indisponível no momento.</p>}
      </div>
    </div>
  </Modal>;
}

function CustomForm() {
  const [link, setLink] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = [['Nome', 'name'], ['Tipo de projeto', 'type'], ['Descrição', 'description'],
      ['Quantidade', 'quantity'], ['Dimensões aproximadas', 'dimensions'], ['Observações', 'notes']];
    const message = ['Olá, Leitão Geek! Gostaria de orçar um projeto personalizado.', '',
      ...fields.flatMap(([label, key]) => {
        const value = String(data.get(key) ?? '').trim();
        return value ? [label + ': ' + value] : [];
      })].join('\n');
    const url = whatsapp(message);
    setLink(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return <form className="request-form" onSubmit={submit}>
    <div className="form-row"><label>Seu nome<input name="name" required maxLength={100} placeholder="Como podemos chamar você?" /></label>
      <label>Tipo de projeto<select name="type" required defaultValue=""><option value="" disabled>Selecione</option>
        <option>Colecionável</option><option>Decoração</option><option>Presente</option><option>Outro projeto</option>
      </select></label></div>
    <label>O que você gostaria de criar?<textarea name="description" required maxLength={700} rows={3} placeholder="Conte um pouco sobre a ideia…" /></label>
    <div className="form-row"><label>Quantidade<input type="number" name="quantity" min={1} max={99999} defaultValue={1} required /></label>
      <label>Dimensões aproximadas<input name="dimensions" maxLength={100} placeholder="Ex. 10 × 8 × 5 cm" /></label></div>
    <label>Observações<input name="notes" maxLength={300} placeholder="Cor, acabamento ou outra preferência" /></label>
    <button type="submit" className="button green"><MessageCircle size={18} /> Enviar pelo WhatsApp <ArrowUpRight size={17} /></button>
    {link && <a className="text-link" target="_blank" rel="noopener noreferrer" href={link}>Reabrir a mensagem no WhatsApp</a>}
  </form>;
}

const steps = [
  [Box, 'Escolha ou imagine', 'Escolha uma peça do catálogo ou conte o que você quer criar.'],
  [MessageCircle, 'Converse e receba um orçamento', 'Combine medidas, acabamento, valor e prazo pelo WhatsApp.'],
  [PackageCheck, 'Acompanhe a produção', 'Confirme o pedido e combine a entrega com a equipe.'],
] as const;

export default function Store() {
  const [data, setData] = useState<Catalog>();
  const [error, setError] = useState('');
  const [update, setUpdate] = useState(0);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('featured');
  const [cart, setCart] = useState<Cart>(readCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [detail, setDetail] = useState<Product>();
  const [zoom, setZoom] = useState<{ url: string; name: string }>();
  const [privacy, setPrivacy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const controller = new AbortController();
    api<Catalog>('/api/catalog', { signal: controller.signal }).then(setData).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Falha ao carregar catálogo.');
    });
    return () => controller.abort();
  }, [update]);
  useEffect(() => {
    try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* Use the in-memory cart. */ }
  }, [cart]);

  const collections = data?.collections ?? [];
  const products = data?.products ?? [];
  const categoryNames = new Map(collections.map(item => [item.id, item.name]));
  const visible = products.filter(product =>
    (!category || category === product.collection_id) &&
    normalize([product.name, product.description, product.material, categoryNames.get(product.collection_id)].join(' ')).includes(normalize(search)),
  ).sort((left, right) => {
    if (sort === 'name') return left.name.localeCompare(right.name, 'pt-BR');
    if (sort === 'featured') return Number(Boolean(right.featured)) - Number(Boolean(left.featured));
    if (left.price === null) return Number(right.price !== null);
    if (right.price === null) return -1;
    return sort === 'price-asc' ? left.price - right.price : right.price - left.price;
  });
  const cartIds = Object.keys(cart);
  const cartLines = products.filter(product => cart[product.id] && product.available)
    .map(product => ({ product, quantity: cart[product.id] }));
  const missingCartIds = data ? cartIds.filter(id => !cartLines.some(({ product }) => product.id === id)) : [];
  const gallery = [...new Map(products.flatMap(product => product.images.map(url => [url, { url, name: product.name }] as const))).values()].slice(0, 8);

  function add(id: string, count: number) {
    if (!validQuantity(count)) return;
    setCart(items => ({ ...items, [id]: Math.min((items[id] ?? 0) + count, maxQuantity) }));
    setAnnouncement('Item adicionado ao carrinho.');
    setCartOpen(true);
  }
  function remove(id: string) {
    setCart(items => Object.fromEntries(Object.entries(items).filter(([key]) => key !== id)));
  }

  return <>
    <a href="#conteudo" className="skip-link">Ir para o conteúdo</a>
    <span id="inicio" aria-hidden="true" />
    <header className="site-header"><div className="container header-inner">
      <Brand link="#inicio" />
      <nav id="menu-principal" aria-label="Menu principal" className={menu ? 'nav open' : 'nav'}>{navigation.map(([name, id]) =>
        <a key={id} href={'#' + id} onClick={() => setMenu(false)}>{name}</a>)}</nav>
      <div className="header-actions">
        <button className="icon-button cart-icon" aria-label={`Carrinho, ${cartIds.length} tipos de item`} onClick={() => setCartOpen(true)}>
          <ShoppingBag size={20} />{cartIds.length > 0 && <span>{cartIds.length}</span>}
        </button>
        <a className="button header-cta" href="#personalizados">Pedir orçamento <ArrowUpRight size={17} /></a>
        <button className="icon-button menu-button" aria-label={menu ? 'Fechar menu' : 'Abrir menu'}
          aria-controls="menu-principal" aria-expanded={menu} onClick={() => setMenu(open => !open)}>{menu ? <X /> : <Menu />}</button>
      </div>
    </div></header>
    <main id="conteudo">
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-layout">
          <motion.div className="hero-copy" initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42 }}>
            <p className="hero-location"><span /> IMPRESSÃO 3D · {company.city.toUpperCase()}, {company.region}</p>
            <h1 id="hero-title">Da sua ideia<br />à <em>peça real.</em></h1>
            <p className="hero-description">Colecionáveis, decoração e projetos personalizados em impressão 3D. Conte o que você imagina e vamos dar forma à sua ideia.</p>
            <div className="actions"><a className="button primary" href="#catalogo">Explorar catálogo <ArrowDownRight size={18} /></a>
              <a className="button secondary" href="#personalizados">Criar meu projeto <ArrowUpRight size={17} /></a></div>
          </motion.div>
          <div className="hero-art" aria-hidden="true"><div className="art-grid" /><div className="art-glow" />
            <div className="art-object">{Array.from({ length: 17 }, (_, index) => <i key={index} style={{ '--layer': index } as React.CSSProperties} />)}</div>
          </div>
        </div>
      </section>

      <section id="catalogo" className="section catalog-section">
        <div className="container">
          <div className="section-heading"><div><h2>Explore o catálogo</h2><p>Encontre uma peça ou peça uma versão personalizada.</p></div>
            <label className="search"><Search size={18} /><input aria-label="Buscar produtos" placeholder="Buscar produtos" value={search}
              onChange={event => setSearch(event.target.value)} /></label></div>
          <div className="catalog-tools"><div className="tabs" aria-label="Categorias">
            {[{ id: '', name: 'Tudo' }, ...collections].map(item =>
              <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>)}
          </div><label className="sort"><span>Ordenar</span><select value={sort} onChange={event => setSort(event.target.value)}>
            <option value="featured">Destaques</option><option value="name">Nome (A–Z)</option>
            <option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option>
          </select></label></div>
          {!data && !error && <div className="catalog-state" role="status">Carregando catálogo…</div>}
          {error && <div className="catalog-state" role="alert"><p>{error}</p>
            <button className="button secondary" onClick={() => { setError(''); setUpdate(value => value + 1); }}>Tentar novamente</button></div>}
          {data && !visible.length && <div className="catalog-state">
            <div className="state-icon"><Layers3 size={25} /></div>
            <h3>{products.length ? 'Nenhuma peça encontrada' : 'Catálogo em preparação'}</h3>
            <p>{products.length ? 'Experimente outro termo ou categoria.' : 'Consulte modelos e valores pelo WhatsApp.'}</p>
            {products.length
              ? <button className="button secondary" onClick={() => { setSearch(''); setCategory(''); }}>Limpar filtros</button>
              : <WhatsApp className="button secondary">Consultar modelos</WhatsApp>}
          </div>}
          <div className="product-grid">{visible.map(product => <article key={product.id} className="product-card">
            <button className="product-image" type="button" onClick={() => setDetail(product)} aria-label={`Ver detalhes de ${product.name}`}>
              <Photo url={product.images[0]} alt={product.name} />
              {hasDiscount(product) && <span className="sale-tag">Promoção</span>}
            </button>
            <div className="product-content">
              <p className="product-category">{categoryNames.get(product.collection_id)}</p>
              <h3>{product.name}</h3>
              {product.description && <p className="product-description">{product.description}</p>}
              {product.material && <small>Material · {product.material}</small>}
              <Price product={product} />
              <div className="product-actions"><button className="button secondary" onClick={() => setDetail(product)}>Ver detalhes</button>
                <button type="button" className="icon-button" disabled={!product.available} aria-label={`Adicionar ${product.name} ao carrinho`}
                  onClick={() => add(product.id, 1)}><ShoppingBag size={18} /></button></div>
              {product.available
                ? <WhatsApp className="text-link" message={orderMessage([{ product, quantity: 1 }])}>Pedir pelo WhatsApp</WhatsApp>
                : <p className="muted">Indisponível no momento</p>}
            </div></article>)}</div>
        </div>
      </section>

      <section id="personalizados" className="section custom-section"><div className="container custom-layout">
        <div className="custom-copy"><div className="state-icon"><Box size={25} /></div>
          <h2>Tem uma ideia?<br />Vamos dar forma a ela.</h2>
          <p>Conte o que você quer imprimir e inclua quantidade, medidas ou referências. A equipe avalia a viabilidade e combina os detalhes com você.</p>
          <p className="file-note"><ArrowUpRight size={18} /> Envie as fotos, desenhos ou arquivos STL e OBJ diretamente no WhatsApp.</p>
        </div>
        <CustomForm />
      </div></section>

      <section id="como-funciona" className="section process-section"><div className="container">
        <div className="section-heading"><h2>Como funciona</h2></div>
        <div className="steps">{steps.map(([Icon, name, description]) => <article key={name}>
          <Icon size={27} /><h3>{name}</h3><p>{description}</p></article>)}</div>
      </div></section>

      <section id="galeria" className="section gallery-section"><div className="container">
        <div className="section-heading"><div><h2>Galeria de projetos</h2>
          <p>{gallery.length ? 'Veja os detalhes das peças de perto.' : 'Acompanhe os trabalhos da Leitão Geek no Instagram.'}</p></div>
          <a className="button secondary" href={company.instagram} target="_blank" rel="noopener noreferrer"><Instagram size={18} /> Ver no Instagram <ArrowUpRight size={17} /></a></div>
        {gallery.length > 0 && <div className="gallery-grid">{gallery.map(item =>
          <button key={item.url} className="gallery-tile" aria-label={`Ampliar foto de ${item.name}`} onClick={() => setZoom(item)}>
            <Photo url={item.url} alt={item.name} /></button>)}</div>}
      </div></section>

      <section id="faq" className="section faq-section"><div className="container faq-layout">
        <div><div className="state-icon"><CircleHelp size={24} /></div><h2>Perguntas frequentes</h2>
          <WhatsApp className="text-link">Fale com a equipe <ArrowUpRight size={16} /></WhatsApp></div>
        <div className="faq-list">{faq.map(([question, answer]) => <details key={question} name="faq">
          <summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>)}</div>
      </div></section>
    </main>

    <footer className="site-footer"><div className="container">
      <div className="footer-main"><div><Brand link="#inicio" /><p>Impressão 3D e projetos personalizados.</p></div>
        <nav aria-label="Links do rodapé"><a href="#catalogo">Catálogo</a><a href="#personalizados">Personalizados</a><a href="#faq">FAQ</a></nav>
        <div className="footer-contact"><span><MapPin size={17} /> {company.city}, {company.region}</span>
          <a href={company.instagram} target="_blank" rel="noopener noreferrer"><Instagram size={17} /> Instagram</a>
          <a href={whatsapp()} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> {company.phone}</a></div></div>
      <div className="footer-legal"><small>© {new Date().getFullYear()} {company.name}. Todos os direitos reservados.</small>
        <button type="button" onClick={() => setPrivacy(true)}>Privacidade</button><a href="/admin">Painel</a></div>
    </div></footer>
    <a className="floating" href={whatsapp()} target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp"><MessageCircle size={25} /></a>
    <div className="sr-only" role="status">{announcement}</div>

    {detail && <ProductDetail product={detail} close={() => setDetail(undefined)} add={add} />}
    {zoom && <Modal title={zoom.name} onClose={() => setZoom(undefined)}><div className="zoom-image"><Photo url={zoom.url} alt={zoom.name} /></div></Modal>}
    {privacy && <Modal title="Política de privacidade" onClose={() => setPrivacy(false)}><div className="privacy-copy">
      <p>O site guarda os identificadores e quantidades do carrinho no armazenamento local do navegador. Você pode remover os itens ou limpar os dados do site nas configurações do navegador.</p>
      <p>O formulário monta a mensagem no seu navegador. As informações de orçamento passam ao WhatsApp quando a conversa é aberta por você. O envio é confirmado na própria conversa.</p>
      <p>Links externos abrem Instagram ou WhatsApp e seguem as políticas dessas plataformas. O painel administrativo usa um cookie de sessão para autenticar contas autorizadas.</p>
      <p>Para dúvidas sobre seus dados, entre em contato no WhatsApp informado no rodapé.</p>
    </div></Modal>}
    {cartOpen && <Modal title="Seu carrinho" asDrawer onClose={() => setCartOpen(false)}>
      {!cartIds.length && <div className="cart-empty"><ShoppingBag size={30} /><p>Seu carrinho está vazio.</p>
        <a href="#catalogo" className="button secondary" onClick={() => setCartOpen(false)}>Ver catálogo <ArrowRight size={17} /></a></div>}
      {cartIds.length > 0 && !data && <p>{error || 'Carregando os itens do catálogo…'}</p>}
      {cartLines.map(({ product, quantity }) => <article className="cart-line" key={product.id}>
        <div className="cart-photo"><Photo url={product.images[0]} alt="" /></div>
        <div><h3>{product.name}</h3><p>{priceLabel(product)}{product.price !== null ? ' / un.' : ''}</p>
          <Quantity value={quantity} onChange={value => setCart(items => ({ ...items, [product.id]: value }))} />
          <button className="remove-link" onClick={() => remove(product.id)}>Remover</button></div></article>)}
      {missingCartIds.length > 0 && <p>Há {missingCartIds.length} item(ns) indisponível(is).{' '}
        <button className="remove-link" type="button" onClick={() => setCart(items =>
          Object.fromEntries(Object.entries(items).filter(([id]) => !missingCartIds.includes(id))))}>Remover do carrinho</button></p>}
      {cartLines.length > 0 && <div className="cart-summary"><p>Subtotal dos itens com preço <strong>{money(subtotal(cartLines))}</strong></p>
        {cartLines.some(({ product }) => product.price === null) && <small>Valores sob consulta serão confirmados no atendimento.</small>}
        <WhatsApp className="button green" message={orderMessage(cartLines)}>Finalizar pelo WhatsApp</WhatsApp></div>}
    </Modal>}
  </>;
}
