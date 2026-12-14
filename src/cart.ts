import { type Product, money, priceLabel } from './catalog.ts';

export type Cart = Record<string, number>;
export const cartKey = 'leitao-geek-cart';
export const maxQuantity = 99;
export const validQuantity = (value: number) => Number.isInteger(value) && value >= 1 && value <= maxQuantity;

export function readCart(): Cart {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(cartKey) ?? '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).filter(([id, quantity]) =>
      /^[\da-f-]{36}$/i.test(id) && typeof quantity === 'number' && validQuantity(quantity)));
  } catch { return {}; }
}

interface CartLine { product: Product; quantity: number }

export function subtotal(lines: CartLine[]) {
  return lines.reduce((sum, { product, quantity }) => sum + (product.price ?? 0) * quantity, 0);
}

export function orderMessage(lines: CartLine[]) {
  return [
    'Olá, Leitão Geek! Gostaria de confirmar este pedido:',
    ...lines.map(({ product, quantity }) => `• ${quantity} × ${product.name} — ${priceLabel(product)}${product.price === null ? '' : ' por unidade'}`),
    '',
    `Subtotal dos itens com valor informado: ${money(subtotal(lines))}.`,
    'Podem confirmar os valores, a disponibilidade e a entrega?',
  ].join('\n');
}
