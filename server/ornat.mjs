// Serverni Cloudflare’ga o‘rnatadi: baza, maxfiy kalitlar, bot ulanishi. GitHub Actions ichida ishlaydi.
// Kerakli maxfiy qiymatlar: CLOUDFLARE_API_TOKEN va BOT_TOKEN. Qayta ishga tushirilsa, mavjud baza va kalitlarga tegmaydi.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

const { CLOUDFLARE_API_TOKEN: TOKEN, BOT_TOKEN, SAYT, GITHUB_OUTPUT } = process.env;
const NOM = 'readup';
const toxta = (m) => {
  console.error(`::error::${m}`);
  process.exit(1);
};
if (!TOKEN || !BOT_TOKEN) toxta('CLOUDFLARE_API_TOKEN va BOT_TOKEN kerak');

async function cf(yol, sozlash = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4${yol}`, { ...sozlash, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' } });
  return r.json();
}
const sabab = (j) => (j.errors ?? []).map((e) => `${e.code} ${e.message}`).join('; ') || 'noma’lum xato';

// 1. Bot tokeni to‘g‘rimi
const men = await (await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`)).json();
if (!men.ok) toxta('BOT_TOKEN noto‘g‘ri. @BotFather bergan tokenni boshidan oxirigacha nusxalang');
console.log(`Bot: @${men.result.username}`);

// 2. Hisob
const hisoblar = await cf('/accounts?per_page=5');
if (!hisoblar.success || !hisoblar.result.length) toxta(`CLOUDFLARE_API_TOKEN ishlamadi (${sabab(hisoblar)})`);
const hisob = hisoblar.result[0].id;
const muhit = { ...process.env, CLOUDFLARE_ACCOUNT_ID: hisob, CI: '1' };

// 3. workers.dev manzili (yangi hisobda hali bo‘lmaydi)
let sub = await cf(`/accounts/${hisob}/workers/subdomain`);
if (!sub.success || !sub.result?.subdomain) {
  sub = await cf(`/accounts/${hisob}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: `readup-${randomBytes(3).toString('hex')}` }) });
  if (!sub.success) toxta(`workers.dev manzili ochilmadi (${sabab(sub)})`);
}
const manzil = `https://${NOM}.${sub.result.subdomain}.workers.dev`;

// 4. Baza
const bazalar = await cf(`/accounts/${hisob}/d1/database?name=${NOM}`);
if (!bazalar.success) toxta(`Bazaga ruxsat yo‘q (${sabab(bazalar)}). Token yaratishda D1 ruxsati ham bo‘lsin`);
let baza = bazalar.result.find((b) => b.name === NOM);
if (!baza) {
  const y = await cf(`/accounts/${hisob}/d1/database`, { method: 'POST', body: JSON.stringify({ name: NOM, primary_location_hint: 'eeur' }) });
  if (!y.success) toxta(`Baza yaratilmadi (${sabab(y)})`);
  baza = y.result;
  console.log('Yangi baza yaratildi');
}

// 5. Server kodi
const sozlama = JSON.parse(readFileSync('server/wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
sozlama.vars.SAYT = SAYT;
sozlama.d1_databases[0].database_id = baza.uuid;
writeFileSync('server/wrangler.ornat.json', JSON.stringify(sozlama));
const wrangler = (...a) => execFileSync('npx', ['--yes', 'wrangler@4', ...a, '--config', 'server/wrangler.ornat.json'], { env: muhit, stdio: ['pipe', 'pipe', 'inherit'] }).toString();
console.log(wrangler('deploy'));

// 6. Maxfiy qiymatlar. SIR_KALIT bir marta yaratiladi: almashtirilsa, avvalgi uzrli kunlarni o‘qib bo‘lmay qoladi
const bor = JSON.parse(wrangler('secret', 'list', '--format', 'json')).map((s) => s.name);
const sirlar = { BOT_TOKEN, ...(bor.includes('SIR_KALIT') ? {} : { SIR_KALIT: randomBytes(32).toString('hex') }) };
writeFileSync('server/.sirlar.json', JSON.stringify(sirlar), { mode: 0o600 });
try {
  wrangler('secret', 'bulk', 'server/.sirlar.json');
} finally {
  rmSync('server/.sirlar.json', { force: true });
}

// 7. Botni shu serverga ulash
let ulandi;
for (let i = 0; i < 12 && !ulandi?.ok; i++) {
  await new Promise((ok) => setTimeout(ok, 5000));
  ulandi = await fetch(`${manzil}/sozla`).then((r) => r.json()).catch((e) => ({ ok: false, xato: e.message }));
}
if (!ulandi.ok) toxta(`Bot ulanmadi: ${ulandi.xato}`);
console.log(`Tayyor: ${manzil}, @${ulandi.bot}`);
if (GITHUB_OUTPUT) writeFileSync(GITHUB_OUTPUT, `api=${manzil}\n`, { flag: 'a' });
