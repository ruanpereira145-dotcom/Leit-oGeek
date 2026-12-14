export const company = {
  name: 'Leitão Geek',
  trade: 'Impressão 3D',
  city: 'Goiânia',
  region: 'GO',
  phone: '(62) 98610-0773',
  whatsapp: '5562986100773',
  instagram: 'https://www.instagram.com/leitaoimpressao3d/',
};

export function whatsapp(message = 'Olá, Leitão Geek! Gostaria de pedir um orçamento de impressão 3D.') {
  return 'https://wa.me/' + company.whatsapp + '?text=' + encodeURIComponent(message);
}
