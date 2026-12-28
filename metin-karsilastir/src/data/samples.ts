import type { Doc } from '../engine/text';
import { random } from '../lib/random';

export interface Sample {
  id: string;
  title: string;
  about: string;
  make: () => [Doc, Doc];
}

const doc = (name: string, text: string): Doc => ({ name, text, eol: 'LF' });

const CODE_OLD = `import { formatMoney } from './money';

const FREE_SHIPPING_FROM = 50;
const VAT = 0.2;

export interface Item {
  sku: string;
  price: number;
  count: number;
}

export function isValidCode(code: string) {
  const trimmed = code.trim().toUpperCase();
  return /^[A-Z]{4}[0-9]{2}$/.test(trimmed);
}

export function subtotal(items: Item[]) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.count;
  }
  return sum;
}

export function shipping(total: number) {
  if (total > FREE_SHIPPING_FROM) return 0;
  return 4.9;
}

export function summary(items: Item[]) {
  const goods = subtotal(items);
  const delivery = shipping(goods);
  const tax = goods * VAT;
  console.log('summary', goods, delivery, tax);
  return {
    goods: formatMoney(goods),
    delivery: formatMoney(delivery),
    total: formatMoney(goods + delivery + tax),
  };
}
`;

const CODE_NEW = `import { formatMoney, roundCents } from './money';

const FREE_SHIPPING_FROM = 75;
const VAT = 0.2;

export interface Item {
  sku: string;
  price: number;
  count: number;
  giftWrap?: boolean;
}

export function subtotal(items: Item[]) {
  return items.reduce((sum, item) => sum + item.price * item.count, 0);
}

export function shipping(total: number) {
  if (total >= FREE_SHIPPING_FROM) return 0;
  return 4.9;
}

export function giftWrapping(items: Item[]) {
  return items.filter((item) => item.giftWrap).length * 2.5;
}

export function summary(items: Item[]) {
  const goods = subtotal(items);
  const delivery = shipping(goods);
  const wrapping = giftWrapping(items);
  const tax = roundCents((goods + wrapping) * VAT);
  return {
    goods: formatMoney(goods),
    delivery: formatMoney(delivery),
    total: formatMoney(goods + wrapping + delivery + tax),
  };
}

export function isValidCode(code: string) {
  const trimmed = code.trim().toUpperCase();
  return /^[A-Z]{4}[0-9]{2}$/.test(trimmed);
}
`;

const TEXT_OLD = `Studio rental terms

1. Booking
A booking is confirmed when we receive a deposit of 30% of the price. The rest is due on the day of the rental.

2. Cancelling
You can cancel free of charge up to 14 days before your booking. After that we keep the deposit.

3. Keys
Keys are collected from the front desk between 9:00 and 18:00. A lost key costs 40 euros.

4. Using the studio
Please leave the studio as you found it. Food is allowed in the kitchen only. Smoking is not allowed anywhere in the building.

5. Noise
Neighbours live above the studio. Amplified music must stop at 22:00.
`;

const TEXT_NEW = `Studio rental terms

1. Booking
A booking is confirmed when we receive a deposit of 25% of the price. The rest is due seven days before the rental.

2. Cancelling
You can cancel free of charge up to 7 days before your booking. After that we keep the deposit. If we can rent the day to someone else, you get it back.

3. Noise
Neighbours live above the studio. Amplified music must stop at 22:00.

4. Using the studio
Please leave the studio as you found it. Food is allowed in the kitchen and on the terrace. Smoking is not allowed anywhere in the building.

5. Door code
You receive a door code by email on the morning of your booking. It stops working one hour after the rental ends.
`;

function stock(): [Doc, Doc] {
  const rnd = random(28);
  const goods = ['lamp', 'chair', 'desk', 'shelf', 'mirror', 'rug', 'stool', 'vase'];
  const colours = ['oak', 'black', 'white', 'sand', 'green'];
  const pick = (list: string[]) => list[Math.floor(rnd() * list.length)]!;
  const before = ['id,product,colour,stock,price'];
  const after = [...before];
  for (let id = 10_001; id <= 60_000; id++) {
    const [product, colour, count, price] = [pick(goods), pick(colours), Math.floor(rnd() * 90), (5 + rnd() * 200).toFixed(2)];
    const line = `${id},${product},${colour},${count},${price}`;
    const dice = rnd();
    before.push(line);
    if (dice < 0.0015) continue;
    after.push(dice < 0.006 ? `${id},${product},${colour},${Math.floor(rnd() * 90)},${price}` : line);
    if (dice > 0.999) after.push(`${id}-B,${product},${pick(colours)},${count},${price}`);
  }
  return [doc('stock-monday.csv', before.join('\n')), doc('stock-friday.csv', after.join('\n'))];
}

export const SAMPLES: Sample[] = [
  { id: 'code', title: 'Code', about: 'A checkout module after a refactoring', make: () => [doc('checkout.ts', CODE_OLD), doc('checkout-new.ts', CODE_NEW)] },
  { id: 'terms', title: 'Terms', about: 'Two versions of a rental agreement', make: () => [doc('terms-2025.txt', TEXT_OLD), doc('terms-2026.txt', TEXT_NEW)] },
  { id: 'stock', title: 'Large file', about: 'A stock list with 50,000 lines', make: stock },
];
