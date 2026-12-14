import assert from 'node:assert/strict';
import test from 'node:test';
import { orderMessage, subtotal, validQuantity } from '../src/cart.ts';
import { hasDiscount, priceLabel, type Product } from '../src/catalog.ts';

const product: Product = {
  id: '6fd37066-07dd-4e88-b682-e42ebf4d274a', name: 'Peça de teste', collection_id: '',
  description: '', price: 1250, previous_price: 2000, available: true, personalizable: false,
  images: [], starts: null, ends: null,
};

test('subtotal e pedido incluem o preço disponível e sinalizam itens sob consulta', () => {
  const quote = { ...product, name: 'Sob encomenda', price: null };
  const lines = [{ product, quantity: 2 }, { product: quote, quantity: 3 }];
  assert.equal(subtotal(lines), 2500);
  assert.match(orderMessage(lines), /2 × Peça de teste/);
  assert.match(orderMessage(lines), /3 × Sob encomenda — Consultar valor/);
  assert.match(orderMessage(lines), /25,00/);
  assert.equal(priceLabel({ ...product, price: 0 }).replace(/\s/g, ''), 'R$0,00');
});

test('preço sob consulta nunca tem desconto e a quantidade exige inteiro positivo', () => {
  assert.equal(hasDiscount(product), true);
  assert.equal(hasDiscount({ ...product, price: null }), false);
  assert.equal(hasDiscount({ ...product, previous_price: 1000 }), false);
  assert.deepEqual([0, 1, 1.5, 99, 100].map(validQuantity), [false, true, false, true, false]);
});
