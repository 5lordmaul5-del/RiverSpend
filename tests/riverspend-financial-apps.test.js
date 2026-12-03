const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('app catalogue exposes the three RiverSpend financial apps', () => {
  const app = read('pages/app.js');
  for (const name of ['RiverSSBank', 'RiverSSMoney', 'RiverSSPay', 'RiverSpendStyle']) assert.ok(app.includes("name: '" + name + "'"));
  assert.match(app, /href: '\/riverssbank'/);
  assert.match(app, /href: '\/riverssmoney'/);
  assert.match(app, /href: '\/riversspay'/);
  assert.match(app, /href: '\/riverspendstyle'/);
});

test('RiverSSBank uses its generated icon and links companion apps', () => {
  const bank = read('pages/riverssbank.js');
  assert.ok(bank.includes('/icons/riverssbank-app-192.png'));
  assert.ok(bank.includes('href="/riverssmoney"'));
  assert.ok(bank.includes('href="/riversspay"'));
});

test('Money and Pay pages preserve partner and ledger boundaries', () => {
  const money = read('pages/riverssmoney.js');
  const pay = read('pages/riversspay.js');
  assert.match(money, /partner autorizzato/);
  assert.match(money, /non è un conto bancario/i);
  assert.match(pay, /RiverPay/);
  assert.match(pay, /non duplica il registro contabile/);
});

test('RSSUniverse finance catalogue includes all three apps', () => {
  const catalog = JSON.parse(read('config/rssuniverse-catalog.json'));
  const finance = catalog.worlds.find((world) => world.id === 'finance');
  assert.ok(finance);
  for (const name of ['RiverSSBank', 'RiverSSMoney', 'RiverSSPay']) assert.ok(finance.apps.includes(name), 'Missing ' + name + ' in finance world');
});

test('generated RiverSSBank icon is a valid PNG file signature', () => {
  const icon = fs.readFileSync(path.join(process.cwd(), 'public/icons/riverssbank-app-192.png'));
  assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('RiverSpendStyle page and commerce catalogue are connected', () => {
  const style = read('pages/riverspendstyle.js');
  const catalog = JSON.parse(read('config/rssuniverse-catalog.json'));
  const commerce = catalog.worlds.find((world) => world.id === 'commerce');
  assert.ok(style.includes('La tua Moda nello Shop'));
  assert.ok(style.includes('Abbigliamento'));
  assert.ok(commerce.apps.includes('RiverSpendStyle'));
  assert.ok(read('public/icons/riverspendstyle.svg').includes('<svg'));
});
