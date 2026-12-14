import { Box, ImageOff, MessageCircle, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { company, whatsapp } from './company';

export function Brand({ link = '/' }: { link?: string }) {
  return <a className="brand" href={link}>
    <span className="brand-icon"><Box size={24} aria-hidden="true" /></span>
    <span>{company.name}<small>{company.trade}</small></span>
  </a>;
}

export function WhatsApp({ children, message, className = 'button primary' }:
  { children: ReactNode; message?: string; className?: string }) {
  return <a className={className} href={whatsapp(message)} target="_blank" rel="noopener noreferrer">
    <MessageCircle size={18} aria-hidden="true" />{children}
  </a>;
}

export function Photo({ url, alt }: { url?: string; alt: string }) {
  const [failed, setFailed] = useState('');
  return url && failed !== url
    ? <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(url)} />
    : <div className="photo-missing"><ImageOff size={24} aria-hidden="true" /><span>Sem foto</span></div>;
}

export function Modal({ title, onClose, children, asDrawer = false }:
  { title: string; onClose: () => void; children: ReactNode; asDrawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} aria-label={title} className={asDrawer ? 'dialog drawer' : 'dialog'}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-content">
      <div className="dialog-title"><h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>;
}
