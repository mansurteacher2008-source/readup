// Administrator imkoniyatlari.
// Maxfiylik: «Uzrli kun» bu yerda hech qayerda chiqmaydi. Ayollarning shaxsiy sahifa soni faqat tugagan oylar bo‘yicha
// beriladi, aks holda «sahifasi qo‘shilmadi, lekin balli oshdi» deb solishtirib, belgini taxmin qilish mumkin bo‘lardi.

import { sozlamaYoz, sozlamalar } from './baza.js';
import { hozir, isoKun, kunRaqami, kunTop, sana, sanaMatn, soatMatn } from './vaqt.js';
import { Xato, butun, html, tozala, tozalaMatn } from './yordamchi.js';
import { qaytaHisob, reytingUnut } from './ball.js';
import { azoOl, faollashtir, ismTekshir } from './azo.js';
import { kanalHavola, saytTugma, tg, webhookSiri } from './tg.js';

const SAHIFADA = 50;
const id = (x) => butun(x, 1, Number.MAX_SAFE_INTEGER);

async function umumiy({ env }) {
  const bugun = kunRaqami(hozir(env));
  const { yil, oy } = sana(bugun);
  const [a, k, j, n] = await env.DB.batch([
    env.DB.prepare(
      `SELECT COUNT(*) AS jami, SUM(jins = 'e') AS erkak, SUM(jins = 'a') AS ayol, SUM(faol) AS faol,
              SUM(faol = 0) AS kutmoqda, SUM(blok) AS blok
       FROM azolar WHERE royxat_vaqti IS NOT NULL`,
    ),
    env.DB.prepare(
      `SELECT kun, COUNT(DISTINCT azo_id) AS kishi, SUM(yangi) AS bet FROM hisobotlar WHERE kun > ?1 AND yangi > 0 GROUP BY kun`,
    ).bind(bugun - 30),
    env.DB.prepare(
      `SELECT COALESCE(SUM(CASE WHEN kun >= ?1 THEN yangi END), 0) AS oy, COALESCE(SUM(yangi), 0) AS yil FROM hisobotlar WHERE kun >= ?2`,
    ).bind(kunTop(yil, oy), kunTop(yil, 1)),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM navbat`),
  ]);
  const kunlar = new Map(k.results.map((q) => [q.kun, q]));
  const r = a.results[0];
  return {
    bugun,
    azolar: Object.fromEntries(Object.entries(r).map(([x, v]) => [x, v ?? 0])),
    bet: j.results[0],
    kunlik: Array.from({ length: 30 }, (_, i) => kunlar.get(bugun - 29 + i) ?? { kun: bugun - 29 + i, kishi: 0, bet: 0 }),
    navbat: n.results[0].n,
  };
}

async function azolar({ env, url }) {
  const bugun = kunRaqami(hozir(env));
  const { yil, oy } = sana(bugun);
  const q = tozala(url.searchParams.get('q'), 40).replace(/^@/, '').replace(/[%_\\]/g, '\\$&');
  const jins = ['e', 'a'].includes(url.searchParams.get('jins')) ? url.searchParams.get('jins') : '';
  const holat = ['faol', 'kutmoqda', 'blok'].includes(url.searchParams.get('holat')) ? url.searchParams.get('holat') : '';
  const sahifa = butun(url.searchParams.get('sahifa'), 1, 10000) ?? 1;
  const shart = `a.tg_id IS NOT NULL
    AND (?1 = '' OR a.ism LIKE '%' || ?1 || '%' ESCAPE '\\' OR a.username LIKE '%' || ?1 || '%' ESCAPE '\\' OR a.tg_ism LIKE '%' || ?1 || '%' ESCAPE '\\')
    AND (?2 = '' OR a.jins = ?2)
    AND (?3 = '' OR (?3 = 'faol' AND a.faol = 1 AND a.blok = 0) OR (?3 = 'kutmoqda' AND a.faol = 0 AND a.blok = 0) OR (?3 = 'blok' AND a.blok = 1))`;
  const [r, s] = await env.DB.batch([
    env.DB.prepare(
      `SELECT a.id, a.ism, a.tg_ism, a.username, a.jins, a.admin, a.ozod, a.blok, a.faol, a.kanalda, a.royxat_vaqti, a.qoshilgan,
              (SELECT COUNT(*) FROM azolar d WHERE d.taklif_qilgan = a.id AND d.royxat_vaqti IS NOT NULL) AS dost,
              (SELECT COALESCE(SUM(h.yangi), 0) FROM hisobotlar h WHERE h.azo_id = a.id AND (a.jins = 'e' OR h.kun < ?6)) AS bet
       FROM azolar a WHERE ${shart} ORDER BY a.id DESC LIMIT ?4 OFFSET ?5`,
    ).bind(q, jins, holat, SAHIFADA, (sahifa - 1) * SAHIFADA, kunTop(yil, oy)),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM azolar a WHERE ${shart}`).bind(q, jins, holat),
  ]);
  return { azolar: r.results, soni: s.results[0].n, sahifa, sahifada: SAHIFADA, oy_boshi: kunTop(yil, oy) };
}

async function azoYangila({ env, azo: men, tana, p }) {
  const a = await azoOl(env, id(p[0]));
  if (!a || a.tg_id === null) throw new Xato(404, 'Foydalanuvchi topilmadi');
  const yoz = (ustun, v) => env.DB.prepare(`UPDATE azolar SET ${ustun} = ?2 WHERE id = ?1`).bind(a.id, v).run();
  const ozim = a.id === men.id;

  if (tana.blok !== undefined) {
    if (ozim) throw new Xato(400, 'O‘zingizni to‘xtata olmaysiz');
    await yoz('blok', tana.blok ? 1 : 0);
    reytingUnut(env);
  }
  if (tana.admin !== undefined) {
    if (ozim) throw new Xato(400, 'O‘zingizdan administratorlikni ololmaysiz');
    await env.DB.prepare(`UPDATE azolar SET admin = ?2, ozod = MAX(ozod, ?2) WHERE id = ?1`).bind(a.id, tana.admin ? 1 : 0).run();
  }
  if (tana.ozod) {
    await yoz('ozod', 1);
    a.ozod = 1;
    await faollashtir(env, a);
  }
  if (tana.ism !== undefined) {
    await yoz('ism', ismTekshir(tana.ism));
    reytingUnut(env);
  }
  if (tana.jins !== undefined) {
    if (tana.jins !== 'e' && tana.jins !== 'a') throw new Xato(400, 'Jins noto‘g‘ri');
    if (!a.royxat_vaqti) throw new Xato(400, 'Bu odam hali ro‘yxatdan o‘tmagan');
    await yoz('jins', tana.jins);
    await env.DB.prepare(`UPDATE musobaqalar SET qayta = 0 WHERE arxiv = 0`).run();
    await qaytaDavom(env);
  }
  return { ok: true };
}

/** Qayta hisoblash kerak bo‘lgan musobaqalarni bir necha bo‘lakda davom ettiradi; qolganini cron tugatadi. */
export async function qaytaDavom(env, bolaklar = 4) {
  const { results } = await env.DB.prepare(`SELECT * FROM musobaqalar WHERE qayta IS NOT NULL ORDER BY id LIMIT 5`).all();
  for (const m of results) {
    while (bolaklar-- > 0) if (await qaytaHisob(env, m)) break;
    if (bolaklar <= 0) return;
  }
}

// ---------- Musobaqa ----------

async function musobaqalar({ env }) {
  const bugun = kunRaqami(hozir(env));
  const { results } = await env.DB.prepare(
    `SELECT m.*, (SELECT COUNT(*) FROM natijalar n WHERE n.musobaqa_id = m.id) AS qatnashchi FROM musobaqalar m ORDER BY m.arxiv, m.tur, m.bosh DESC LIMIT 300`,
  ).all();
  return { bugun, musobaqalar: results.map(({ xabar, qayta, ...m }) => ({ ...m, hisoblanmoqda: qayta !== null })) };
}

function musobaqaMaydonlari(t) {
  const nom = tozala(t.nom, 80);
  if (nom.length < 3) throw new Xato(400, 'Musobaqa nomi kamida 3 ta harf bo‘lsin');
  const bosh = isoKun(t.bosh);
  const oxir = isoKun(t.oxir);
  if (bosh === null || oxir === null) throw new Xato(400, 'Boshlanish va tugash sanasini tanlang');
  if (oxir < bosh) throw new Xato(400, 'Tugash sanasi boshlanish sanasidan oldin bo‘lmasin');
  if (oxir - bosh > 730) throw new Xato(400, 'Musobaqa 2 yildan uzun bo‘lmasin');
  const muddat = butun(t.muddat, 0, 23);
  if (muddat === null) throw new Xato(400, 'Hisobot muddati 0 dan 23 gacha bo‘lgan soat bo‘ladi');
  return { nom, izoh: tozalaMatn(t.izoh, 600), bosh, oxir, muddat };
}

async function musobaqaYarat({ env, tana }) {
  const m = musobaqaMaydonlari(tana);
  const t = hozir(env);
  const bugun = kunRaqami(t);
  if (m.oxir < bugun) throw new Xato(400, 'Tugash sanasi o‘tib ketgan');
  const q = await env.DB.prepare(
    `INSERT INTO musobaqalar (nom, izoh, bosh, oxir, muddat, qayta, xabar, yaratilgan) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) RETURNING id`,
  )
    // Bugun yoki oldin boshlangan bo‘lsa, «boshlandi» xabari e’lonning o‘zi bilan ketadi
    .bind(m.nom, m.izoh, m.bosh, m.oxir, m.muddat, m.bosh <= bugun ? 0 : null, m.bosh <= bugun ? 1 : 0, t)
    .first();
  if (tana.xabar) {
    const matn =
      `<b>${html(m.nom)}</b>\n${sanaMatn(m.bosh)} — ${sanaMatn(m.oxir)}` +
      (m.izoh ? `\n\n${html(m.izoh)}` : '') +
      `\n\nHar kungi hisobot ${m.muddat ? `ertasi kuni soat ${soatMatn(m.muddat)} gacha` : 'shu kunning yarim tunigacha'} qabul qilinadi.`;
    await hammaga(env, matn, 'hamma', [[saytTugma(env, 'Musobaqani ko‘rish', `#/musobaqa/${q.id}`)]]);
  }
  await qaytaDavom(env);
  return { id: q.id };
}

async function musobaqaYangila({ env, tana, p }) {
  const m = await env.DB.prepare(`SELECT * FROM musobaqalar WHERE id = ?1`).bind(id(p[0])).first();
  if (!m) throw new Xato(404, 'Musobaqa topilmadi');
  if (tana.yashirin !== undefined) {
    await env.DB.prepare(`UPDATE musobaqalar SET yashirin = ?2 WHERE id = ?1`).bind(m.id, tana.yashirin ? 1 : 0).run();
  }
  if (tana.nom !== undefined) {
    if (m.tur === 'yil') throw new Xato(400, 'Yillik reytingni faqat yashirish yoki ko‘rsatish mumkin');
    const y = musobaqaMaydonlari(tana);
    if (m.arxiv && (y.bosh !== m.bosh || y.oxir !== m.oxir || y.muddat !== m.muddat))
      throw new Xato(400, 'Yakunlangan musobaqaning sanalarini o‘zgartirib bo‘lmaydi');
    const bugun = kunRaqami(hozir(env));
    if (!m.arxiv && y.oxir < bugun && y.oxir !== m.oxir) throw new Xato(400, 'Tugash sanasini o‘tgan kunga qo‘yib bo‘lmaydi. Bugun yakunlash uchun bugungi sanani tanlang');
    const ozgardi = y.bosh !== m.bosh || y.oxir !== m.oxir || y.muddat !== m.muddat;
    await env.DB.prepare(`UPDATE musobaqalar SET nom = ?2, izoh = ?3, bosh = ?4, oxir = ?5, muddat = ?6, qayta = ?7, xabar = ?8 WHERE id = ?1`)
      .bind(m.id, y.nom, y.izoh, y.bosh, y.oxir, y.muddat, ozgardi ? 0 : m.qayta, y.oxir > m.oxir ? m.xabar & ~2 : m.xabar)
      .run();
    if (ozgardi) await qaytaDavom(env);
  }
  reytingUnut(env, m.id);
  return { ok: true };
}

async function musobaqaOchir({ env, p }) {
  const m = await env.DB.prepare(`SELECT * FROM musobaqalar WHERE id = ?1`).bind(id(p[0])).first();
  if (!m) throw new Xato(404, 'Musobaqa topilmadi');
  if (m.tur === 'yil') throw new Xato(400, 'Yillik reytingni o‘chirib bo‘lmaydi, uni yashirish mumkin');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM natijalar WHERE musobaqa_id = ?1`).bind(m.id),
    env.DB.prepare(`DELETE FROM musobaqalar WHERE id = ?1`).bind(m.id),
  ]);
  reytingUnut(env, m.id);
  return { ok: true };
}

// ---------- Yangiliklar ----------

/** Bot orqali hammaga, faqat erkaklarga yoki faqat ayollarga. Navbatga qo‘yiladi, har daqiqada bir bo‘lagi ketadi. */
export async function hammaga(env, matn, kimga = 'hamma', tugma = null) {
  const r = await env.DB.prepare(
    `INSERT INTO navbat (azo_id, matn, tugma) SELECT id, ?1, ?2 FROM azolar WHERE faol = 1 AND blok = 0 AND dm = 1 AND (?3 = 'hamma' OR jins = ?3) RETURNING id`,
  )
    .bind(matn, tugma ? JSON.stringify(tugma) : null, kimga)
    .all();
  return r.results.length;
}

async function yangilikYubor({ env, tana }) {
  const matn = tozalaMatn(tana.matn, 3000);
  if (matn.length < 3) throw new Xato(400, 'Yangilik matnini yozing');
  const kimga = ['hamma', 'e', 'a'].includes(tana.kimga) ? tana.kimga : 'hamma';
  const soni = await hammaga(env, html(matn), kimga, [[saytTugma(env)]]);
  await env.DB.prepare(`INSERT INTO yangiliklar (matn, kimga, soni, vaqt) VALUES (?1, ?2, ?3, ?4)`).bind(matn, kimga, soni, hozir(env)).run();
  return { soni };
}

const yangiliklar = async ({ env }) => ({
  yangiliklar: (await env.DB.prepare(`SELECT * FROM yangiliklar ORDER BY id DESC LIMIT 30`).all()).results,
});

async function yangilikOchir({ env, p }) {
  await env.DB.prepare(`DELETE FROM yangiliklar WHERE id = ?1`).bind(id(p[0])).run();
  return { ok: true };
}

// ---------- Sozlamalar va tizim holati ----------

const SOZLAMA_OCHIQ = ['kanal', 'kanal_nomi', 'dost_soni', 'muddat', 'uzrli_limit', 'maqsad'];

async function sozlamaOl({ env }) {
  const s = await sozlamalar(env);
  return Object.fromEntries(SOZLAMA_OCHIQ.map((k) => [k, s[k]]));
}

async function sozlamaSaqla(c) {
  const { env, tana } = c;
  const s = await sozlamalar(env);
  const y = {};
  if (tana.kanal !== undefined) {
    const xom = String(tana.kanal).trim().replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
    if (xom && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(xom)) throw new Xato(400, 'Kanal manzilini @nom yoki t.me/nom ko‘rinishida yozing');
    y.kanal = xom ? `@${xom}` : '';
  }
  if (tana.kanal_nomi !== undefined) y.kanal_nomi = tozala(tana.kanal_nomi, 60) || s.kanal_nomi;
  if (tana.maqsad !== undefined) y.maqsad = tozalaMatn(tana.maqsad, 500) || s.maqsad;
  for (const [k, kam, kop, xato] of [
    ['dost_soni', 0, 10, 'Do‘stlar soni 0 dan 10 gacha bo‘ladi'],
    ['muddat', 0, 23, 'Hisobot muddati 0 dan 23 gacha bo‘lgan soat bo‘ladi'],
    ['uzrli_limit', 0, 15, 'Uzrli kunlar chegarasi 0 dan 15 gacha bo‘ladi'],
  ]) {
    if (tana[k] === undefined) continue;
    const n = butun(tana[k], kam, kop);
    if (n === null) throw new Xato(400, xato);
    y[k] = n;
  }
  await sozlamaYoz(env, y);

  if (y.kanal !== undefined && y.kanal !== s.kanal) await env.DB.prepare(`UPDATE azolar SET kanal_vaqti = 0`).run();
  if (y.dost_soni !== undefined && y.dost_soni < Number(s.dost_soni)) {
    // Shart yengillashsa, unga yetganlar darrov ochiladi
    await env.DB.prepare(
      `UPDATE azolar SET faol = 1 WHERE faol = 0 AND blok = 0 AND kanalda = 1 AND royxat_vaqti IS NOT NULL AND
       (SELECT COUNT(*) FROM azolar d WHERE d.taklif_qilgan = azolar.id AND d.royxat_vaqti IS NOT NULL AND d.kanalda = 1 AND d.blok = 0) >= ?1`,
    )
      .bind(y.dost_soni)
      .run();
  }
  if (y.muddat !== undefined && y.muddat !== Number(s.muddat)) {
    await env.DB.prepare(`UPDATE musobaqalar SET muddat = ?1, qayta = 0 WHERE arxiv = 0 AND tur = 'yil'`).bind(y.muddat).run();
    await qaytaDavom(env);
  }
  return sozlamaOl(c);
}

/** Nima ishlayapti, nima qolgan — administratorga oddiy tilda. */
async function holat({ env }) {
  const s = await sozlamalar(env);
  const r = [];
  const men = await tg(env, 'getMe');
  r.push(
    men.ok
      ? { nom: 'Bot', ok: true, matn: `@${men.result.username} ishlayapti` }
      : { nom: 'Bot', ok: false, matn: 'Botga ulanib bo‘lmadi. BOT_TOKEN to‘g‘riligini tekshiring' },
  );
  if (men.ok) {
    const w = await tg(env, 'getWebhookInfo');
    const ulangan = w.ok && w.result.url === s.webhook && !!w.result.url;
    r.push({
      nom: 'Bot va sayt bog‘lanishi',
      ok: ulangan,
      matn: ulangan ? 'Bot xabarlari shu bazaga tushyapti' : 'Bot hali shu bazaga ulanmagan. Bir necha daqiqadan keyin qayta tekshiring',
    });
    if (!s.kanal) r.push({ nom: 'Kanal', ok: false, matn: 'Kanal manzili kiritilmagan, a’zolik tekshirilmayapti' });
    else {
      const k = await tg(env, 'getChatMember', { chat_id: s.kanal, user_id: men.result.id });
      const ok = k.ok && ['administrator', 'creator'].includes(k.result.status);
      r.push({
        nom: 'Kanal',
        ok,
        matn: ok ? `${s.kanal} a’zolari tekshirilyapti` : `Bot ${s.kanal} kanalida administrator emas, a’zolikni tekshirib bo‘lmaydi`,
      });
    }
  }
  r.push(
    /^[0-9a-f]{64}$/i.test(env.SIR_KALIT ?? '')
      ? { nom: 'Maxfiylik kaliti', ok: true, matn: 'O‘rnatilgan' }
      : { nom: 'Maxfiylik kaliti', ok: false, matn: 'O‘rnatilmagan, ro‘yxatdan o‘tish ishlamaydi' },
  );
  return { holat: r, kanal_havola: kanalHavola(s) };
}

/** Webhook, buyruqlar va menyu tugmasini bir marta o‘rnatadi. Manzil o‘zgarsa, qayta o‘rnatiladi. */
export async function botSozla(env, manzil) {
  const s = await sozlamalar(env);
  const url = `${manzil}/telegram`;
  if (s.webhook === url && s.bot) return { ok: true, bot: s.bot };
  const men = await tg(env, 'getMe');
  if (!men.ok) return { ok: false, xato: men.description };
  const w = await tg(env, 'setWebhook', {
    url,
    secret_token: await webhookSiri(env),
    allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    max_connections: 20,
  });
  if (!w.ok) return { ok: false, xato: w.description };
  await tg(env, 'setMyCommands', {
    commands: [
      { command: 'start', description: 'READUP’ni ochish' },
      { command: 'stat', description: 'Statistikam' },
      { command: 'musobaqa', description: 'Musobaqa va o‘rnim' },
      { command: 'taklif', description: 'Do‘st taklif qilish' },
      { command: 'eslatma', description: 'Eslatma vaqti' },
      { command: 'kod', description: 'Saytga kirish kodi' },
      { command: 'yordam', description: 'Qanday ishlaydi' },
    ],
  });
  await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'READUP', web_app: { url: env.SAYT } } });
  await sozlamaYoz(env, { bot: men.result.username, webhook: url });
  return { ok: true, bot: men.result.username };
}

export const adminYollari = [
  ['GET', /^\/api\/admin\/umumiy$/, umumiy, 'admin'],
  ['GET', /^\/api\/admin\/azolar$/, azolar, 'admin'],
  ['POST', /^\/api\/admin\/azo\/(\d+)$/, azoYangila, 'admin'],
  ['GET', /^\/api\/admin\/musobaqalar$/, musobaqalar, 'admin'],
  ['POST', /^\/api\/admin\/musobaqa$/, musobaqaYarat, 'admin'],
  ['POST', /^\/api\/admin\/musobaqa\/(\d+)$/, musobaqaYangila, 'admin'],
  ['DELETE', /^\/api\/admin\/musobaqa\/(\d+)$/, musobaqaOchir, 'admin'],
  ['GET', /^\/api\/admin\/yangiliklar$/, yangiliklar, 'admin'],
  ['POST', /^\/api\/admin\/yangilik$/, yangilikYubor, 'admin'],
  ['DELETE', /^\/api\/admin\/yangilik\/(\d+)$/, yangilikOchir, 'admin'],
  ['GET', /^\/api\/admin\/sozlama$/, sozlamaOl, 'admin'],
  ['POST', /^\/api\/admin\/sozlama$/, sozlamaSaqla, 'admin'],
  ['GET', /^\/api\/admin\/holat$/, holat, 'admin'],
];
