export interface Collection {
  id: string;
  name: string;
  description: string;
  active: boolean;
  cover: string | null;
}

export interface Product {
  id: string;
  collection_id: string;
  name: string;
  description: string;
  price: number | null;
  previous_price?: number | null;
  available: boolean;
  personalizable: boolean;
  images: string[];
  material?: string;
  featured?: boolean;
  published?: boolean;
  starts: string | null;
  ends: string | null;
}

export interface Catalog {
  collections: Collection[];
  products: Product[];
  demo?: boolean;
}

// Complete com produtos e imagens confirmados para uma apresentação offline.
export const demoCatalog: Catalog = { collections: [], products: [], demo: true };

export const money = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

export function priceLabel(product: Product) {
  return product.price === null ? 'Consultar valor' : money(product.price);
}

export function hasDiscount(product: Product) {
  return product.price !== null && (product.previous_price ?? 0) > product.price;
}
