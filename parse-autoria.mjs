// Парсер оголошень дилера з AUTO.RIA -> cars.json
// Запуск: npm install --no-save cheerio@1 && node parse-autoria.mjs
// Запускається GitHub Actions щогодини (.github/workflows/update.yml).
import * as cheerio from 'cheerio';
import { writeFile, readFile } from 'node:fs/promises';

const COMPANY = 2707; // ТОЙОТА Центр Львів "ДІАМАНТ"
const SIZE = 20;
const base = `https://auto.ria.com/uk/search/?category=0&search_type=2&company=${COMPANY}&abroad=0&size=${SIZE}&page=`;
const num = s => +String(s || '').replace(/[^\d]/g, '') || 0;

async function page(p) {
  const res = await fetch(base + p, { headers: { 'user-agent': 'Mozilla/5.0 (trade-in catalog)', 'accept-language': 'uk' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} on page ${p}`);
  const $ = cheerio.load(await res.text());
  return $('a.product-card').map((_, a) => {
    const el = $(a);
    const href = (el.attr('href') || '').split('?')[0];
    const body = el.find('span.body').map((_, s) => $(s).text().trim()).get();
    const uah = body.find(t => t.includes('грн'));
    const rest = body.filter(t => t !== uah);
    const img = el.find('img').first();
    return {
      id: (href.match(/_(\d+)\.html/) || [])[1],
      url: new URL(href, 'https://auto.ria.com').href,
      title: el.find('.titleS').first().text().trim(),
      spec: el.find('.titleS').first().next().text().replace(/\s+/g, ' ').trim(),
      usd: num(el.find('.titleM').first().text()),
      uah: num(uah),
      km: num(rest[0]) * 1000,      // "80 тис. км"
      gear: rest[1] || '',
      fuel: rest[2] || '',
      city: rest[3] || '',
      img: img.attr('data-src') || img.attr('src') || '',
    };
  }).get();
}

const all = new Map();
for (let p = 0; p < 20; p++) {
  const list = await page(p);
  list.forEach(c => c.id && all.set(c.id, c));
  if (list.length < SIZE) break;
  await new Promise(r => setTimeout(r, 1500)); // не навантажуємо сайт
}
const cars = [...all.values()];
if (!cars.length) throw new Error('0 авто: можливо, змінилась верстка AUTO.RIA — перевірте селектори');
let old = null;
try { old = JSON.parse(await readFile('cars.json', 'utf8')); } catch {}
if (old && JSON.stringify(old.cars) === JSON.stringify(cars)) { console.log('Без змін'); process.exit(0); }
await writeFile('cars.json', JSON.stringify({ updated: new Date().toISOString(), cars }, null, 1));
console.log(`Збережено ${cars.length} авто`);
