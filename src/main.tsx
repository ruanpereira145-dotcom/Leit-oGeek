import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';

const Admin = lazy(() => import('./Admin'));
const Store = lazy(() => import('./Store'));
const isAdmin = /^\/admin(?:\/|$)/.test(location.pathname);

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p className="container" role="status">Carregando…</p>}>
    {isAdmin ? <Admin /> : <Store />}
  </Suspense>,
);
