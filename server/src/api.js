// Sayt uchun API. Har bir yo‘lning ruxsat darajasi bor:
//   ochiq  — hamma; kirgan — Telegram orqali kirgan; faol — ro‘yxatdan to‘liq o‘tgan; admin — administrator.

import { bazaTayyorla, sozlamalar } from './baza.js';
import { hozir, kunRaqami, kunTop, muddat, oydagiKunlar, sana } from './vaqt.js';
import { Xato, butun, kitobKaliti, tozala } from './yordamchi.js';
import { azoBalli, ochiqKunlar, reyting, reytingKorinishi, uzluksiz } from './ball.js';
import { sirOch, sirYop } from './maxfiy.js';
import { kanalHavola, kanalTekshir } from './tg.js';
import { dostSoni, faollashtir, ismTekshir, qadam, royxat } from './azo.js';
import { kodBilan, sessiyaAzosi, webappBilan } from './kirish.js';
import { adminYollari } from './admin.js';

const KUNLIK_CHEK = 1000; // bir kunda shundan ko‘p bet yozib bo‘lmaydi: adashib yozilgan raqamni ushlaydi
const ENG_KOP_BET = 5000;

// ---------- Umumiy ----------

async function ochiqMalumot({ env }) {
  const s = await sozlamalar(env);
  const bugun = kunRaqami(hozir(env));
  const m = await env.DB.prepare(
    `SELECT nom, bosh, oxir FROM musobaqalar WHERE arxiv = 0 AND tur = 'oddiy' AND oxir >= ?1 ORDER BY bosh LIMIT 1`,
  )
    .bind(bugun)
    .first();
  return { bot: s.bot || null, kanal: kanalHavola(s), kanal_nomi: s.kanal_nomi, maqsad: s.maqsad, musobaqa: m ?? null, bugun };
}

async function men({ env, azo }) {
  const s = await sozlamalar(env);
  return {
    ism: azo.ism,
    jins: azo.jins,
    admin: !!azo.admin,
    qadam: qadam(azo),
    tg_ism: azo.tg_ism,
    eslatma_soat: azo.eslatma_soat,
    dm: !!azo.dm,
    bot: s.bot || null,
    maqsad: s.maqsad,
    kanal: { nom: s.kanal_nomi, havola: kanalHavola(s) },
    taklif: {
      havola: s.bot ? `https://t.me/${s.bot}?start=d_${azo.taklif_kodi}` : null,
      soni: await dostSoni(env, azo.id),
      kerak: azo.admin || azo.ozod ? 0 : Number(s.dost_soni),
    },
    bugun: kunRaqami(hozir(env)),
  };
}

async function menYangila(c) {
  const { env, azo, tana } = c;
  if (!azo.royxat_vaqti) {
    const k = azo.admin ? 'ok' : await kanalTekshir(env, azo);
    if (k !== 'ok') throw kanalXatosi(k);
    await royxat(env, azo, tana.ism, tana.jins);
  } else if (tana.ism !== undefined) {
    const ism = ismTekshir(tana.ism);
    await env.DB.prepare(`UPDATE azolar SET ism = ?2 WHERE id = ?1`).bind(azo.id, ism).run();
    azo.ism = ism;
  }
  if (tana.eslatma_soat !== undefined) {
    const soat = tana.eslatma_soat === null ? null : butun(tana.eslatma_soat, 0, 23);
    if (tana.eslatma_soat !== null && soat === null) throw new Xato(400, 'Eslatma soati 0 dan 23 gacha bo‘ladi');
    await env.DB.prepare(`UPDATE azolar SET eslatma_soat = ?2 WHERE id = ?1`).bind(azo.id, soat).run();
    azo.eslatma_soat = soat;
  }
  return men(c);
}

const kanalXatosi = (h) =>
  h === 'xato'
    ? new Xato(503, 'Kanal a’zoligini hozir tekshirib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring', 'kanal')
    : new Xato(403, 'Avval kanalga a’zo bo‘ling, keyin «Tekshirish» tugmasini bosing', 'kanal');

async function kanalQayta(c) {
  const h = await kanalTekshir(c.env, c.azo, true);
  if (h !== 'ok') throw kanalXatosi(h);
  await faollashtir(c.env, c.azo);
  return men(c);
}

/** Hisobni o‘chirish: shaxsiy yozuvlar o‘chadi, arxivdagi o‘rin «O‘chirilgan hisob» nomi bilan qoladi. */
async function hisobOchir({ env, azo }) {
  const id = azo.id;
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM hisobotlar WHERE azo_id = ?1`).bind(id),
    env.DB.prepare(`DELETE FROM kitoblar WHERE azo_id = ?1`).bind(id),
    env.DB.prepare(`DELETE FROM sessiyalar WHERE azo_id = ?1`).bind(id),
    env.DB.prepare(`DELETE FROM kodlar WHERE azo_id = ?1`).bind(id),
    env.DB.prepare(`DELETE FROM navbat WHERE azo_id = ?1`).bind(id),
    env.DB.prepare(`DELETE FROM natijalar WHERE azo_id = ?1 AND musobaqa_id IN (SELECT id FROM musobaqalar WHERE arxiv = 0)`).bind(id),
    env.DB.prepare(
      `UPDATE azolar SET tg_id = NULL, tg_ism = '', username = NULL, ism = NULL, sir = NULL, admin = 0, ozod = 0, faol = 0,
       royxat_vaqti = NULL, kanalda = 0, dm = 0, eslatma_soat = NULL, taklif_kodi = 'x' || id WHERE id = ?1`,
    ).bind(id),
  ]);
  return { ok: true };
}

// ---------- Mutolaa ----------

/** Ketma-ket yoki ustma-ust tushgan oraliqlarni birlashtiradi: kitobning qaysi joyi o‘qilgani shundan chiziladi. */
export function birlashtir(oraliqlar) {
  const n = [];
  for (const [a, b] of [...oraliqlar].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    if (n.length && a <= n.at(-1)[1] + 1) n.at(-1)[1] = Math.max(n.at(-1)[1], b);
    else n.push([a, b]);
  }
  return n;
}

async function kitoblarOl(env, azoId) {
  const [k, h] = await env.DB.batch([
    env.DB.prepare(`SELECT id, nom, muallif, bet FROM kitoblar WHERE azo_id = ?1`).bind(azoId),
    env.DB.prepare(`SELECT id, kitob_id, dan, gacha, yangi FROM hisobotlar WHERE azo_id = ?1 ORDER BY id`).bind(azoId),
  ]);
  const kitob = new Map(k.results.map((x) => [x.id, { ...x, oraliq: [], oqilgan: 0, oxirgi: 0, tartib: 0 }]));
  for (const q of h.results) {
    const x = kitob.get(q.kitob_id);
    if (!x) continue;
    x.oraliq.push([q.dan, q.gacha]);
    x.oqilgan += q.yangi;
    x.oxirgi = q.gacha;
    x.tartib = q.id;
  }
  return [...kitob.values()]
    .sort((a, b) => b.tartib - a.tartib || b.id - a.id)
    .map(({ tartib, ...x }) => ({ ...x, oraliq: birlashtir(x.oraliq) }));
}

async function bugungi({ env, azo }) {
  const s = await sozlamalar(env);
  const t = hozir(env);
  const bugun = kunRaqami(t);
  const ochiq = await ochiqKunlar(env, Number(s.muddat));
  const { yil, oy } = sana(bugun);
  const oyBoshi = kunTop(yil, oy);
  const uzrli = await sirOch(env, azo);

  const [oqilgan, yozuvlar, faolMus] = await env.DB.batch([
    env.DB.prepare(`SELECT kun, SUM(yangi) AS bet FROM hisobotlar WHERE azo_id = ?1 AND yangi > 0 GROUP BY kun ORDER BY kun DESC LIMIT 800`).bind(azo.id),
    env.DB.prepare(
      `SELECT h.id, h.kitob_id, k.nom, h.kun, h.dan, h.gacha, h.yangi FROM hisobotlar h JOIN kitoblar k ON k.id = h.kitob_id
       WHERE h.azo_id = ?1 AND h.kun >= ?2 ORDER BY h.id DESC`,
    ).bind(azo.id, bugun - 1),
    env.DB.prepare(`SELECT id, nom, bosh, oxir, muddat, tur FROM musobaqalar WHERE arxiv = 0 AND bosh <= ?1 AND oxir >= ?2 ORDER BY tur, oxir`).bind(
      bugun,
      bugun - 1,
    ),
  ]);

  const betlar = new Map(oqilgan.results.map((q) => [q.kun, q.bet]));
  const musobaqalar = [];
  for (const m of faolMus.results) {
    const r = await reyting(env, m.id, azo.jins);
    const q = r.find((x) => x.azo_id === azo.id);
    musobaqalar.push({ id: m.id, nom: m.nom, oxir: m.oxir, tur: m.tur, soni: r.length, orin: q?.orin ?? null, ball: q?.ball ?? 0 });
  }

  const oydagiUzrli = [...uzrli].filter((k) => k >= oyBoshi && k < oyBoshi + oydagiKunlar(yil, oy));
  return {
    hozir: t,
    bugun,
    kunlar: ochiq.map((o) => ({
      ...o,
      bet: betlar.get(o.kun) ?? 0,
      yozuvlar: yozuvlar.results.filter((y) => y.kun === o.kun).map(({ kun, ...y }) => y),
      ...(azo.jins === 'a' ? { uzrli: uzrli.has(o.kun) } : {}),
    })),
    uzluksiz: uzluksiz(new Set(betlar.keys()), uzrli, bugun),
    oy: {
      bosh: oyBoshi,
      soni: oydagiKunlar(yil, oy),
      kunlar: oqilgan.results.filter((q) => q.kun >= oyBoshi),
      ...(azo.jins === 'a' ? { uzrli: oydagiUzrli } : {}),
    },
    ...(azo.jins === 'a' ? { uzrli_qoldi: Math.max(0, Number(s.uzrli_limit) - oydagiUzrli.length) } : {}),
    kitoblar: await kitoblarOl(env, azo.id),
    musobaqalar,
  };
}

/** Istalgan oyning varaqasi (faqat o‘ziniki). */
async function oyVaraqasi({ env, azo, url }) {
  const bugun = sana(kunRaqami(hozir(env)));
  const yil = butun(url.searchParams.get('yil'), 2020, 2200) ?? bugun.yil;
  const oy = butun(url.searchParams.get('oy'), 1, 12) ?? bugun.oy;
  const bosh = kunTop(yil, oy);
  const soni = oydagiKunlar(yil, oy);
  const { results } = await env.DB.prepare(
    `SELECT kun, SUM(yangi) AS bet FROM hisobotlar WHERE azo_id = ?1 AND yangi > 0 AND kun >= ?2 AND kun < ?3 GROUP BY kun`,
  )
    .bind(azo.id, bosh, bosh + soni)
    .all();
  return { bosh, soni, kunlar: results, ...(azo.jins === 'a' ? { uzrli: [...(await sirOch(env, azo))].filter((k) => k >= bosh && k < bosh + soni) } : {}) };
}

function kitobMaydonlari(tana) {
  const nom = tozala(tana.nom, 120);
  const kalit = kitobKaliti(nom);
  if (!kalit) throw new Xato(400, 'Kitob nomini yozing');
  const bosh = tana.bet === undefined || tana.bet === null || tana.bet === '';
  const bet = bosh ? null : butun(tana.bet, 1, ENG_KOP_BET);
  if (!bosh && bet === null) throw new Xato(400, `Kitobning beti 1 dan ${ENG_KOP_BET} gacha son bo‘ladi`);
  return { nom, kalit, bet, muallif: tozala(tana.muallif, 80) };
}

async function kitobQosh({ env, azo, tana }) {
  const m = kitobMaydonlari(tana);
  const bor = await env.DB.prepare(`SELECT id, nom, muallif, bet FROM kitoblar WHERE azo_id = ?1 AND kalit = ?2`).bind(azo.id, m.kalit).first();
  // Nomi boshqacharoq yozilgan o‘sha kitob yangi kitob bo‘lib ochilmaydi, aks holda takroriy betlar ikki marta sanalardi
  if (bor) return { kitob: bor, avvaldan: true };
  const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM kitoblar WHERE azo_id = ?1`).bind(azo.id).first();
  if (n >= 500) throw new Xato(400, 'Kitoblar soni 500 tadan oshmaydi');
  const kitob = await env.DB.prepare(
    `INSERT INTO kitoblar (azo_id, nom, muallif, kalit, bet, qoshilgan) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id, nom, muallif, bet`,
  )
    .bind(azo.id, m.nom, m.muallif, m.kalit, m.bet, hozir(env))
    .first();
  return { kitob };
}

async function kitobOl(env, azoId, idXom) {
  const id = butun(idXom, 1, Number.MAX_SAFE_INTEGER);
  const k = id && (await env.DB.prepare(`SELECT * FROM kitoblar WHERE id = ?1 AND azo_id = ?2`).bind(id, azoId).first());
  if (!k) throw new Xato(404, 'Kitob topilmadi');
  return k;
}

async function kitobYangila({ env, azo, tana, p }) {
  const k = await kitobOl(env, azo.id, p[0]);
  const m = kitobMaydonlari({ nom: k.nom, muallif: k.muallif, bet: k.bet, ...tana });
  const ustma = await env.DB.prepare(`SELECT id FROM kitoblar WHERE azo_id = ?1 AND kalit = ?2 AND id <> ?3`).bind(azo.id, m.kalit, k.id).first();
  if (ustma) throw new Xato(409, 'Bu nomli kitob ro‘yxatingizda bor');
  const { eng } = await env.DB.prepare(`SELECT MAX(gacha) AS eng FROM hisobotlar WHERE kitob_id = ?1`).bind(k.id).first();
  if (m.bet && eng && m.bet < eng) throw new Xato(400, `Siz bu kitobning ${eng}-betigacha hisobot yozgansiz, beti bundan kam bo‘lmaydi`);
  await env.DB.prepare(`UPDATE kitoblar SET nom = ?2, muallif = ?3, kalit = ?4, bet = ?5 WHERE id = ?1`)
    .bind(k.id, m.nom, m.muallif, m.kalit, m.bet)
    .run();
  return { ok: true };
}

async function kitobOchir({ env, azo, p }) {
  const k = await kitobOl(env, azo.id, p[0]);
  const bor = await env.DB.prepare(`SELECT 1 AS x FROM hisobotlar WHERE kitob_id = ?1 LIMIT 1`).bind(k.id).first();
  if (bor) throw new Xato(409, 'Bu kitob bo‘yicha hisobot yozilgan, uni o‘chirib bo‘lmaydi');
  await env.DB.prepare(`DELETE FROM kitoblar WHERE id = ?1`).bind(k.id).run();
  return { ok: true };
}

async function ochiqKun(env, kunXom) {
  const bugun = kunRaqami(hozir(env));
  const kun = kunXom === undefined || kunXom === null ? bugun : butun(kunXom, 0, 99999);
  if (kun === null) throw new Xato(400, 'Kun noto‘g‘ri');
  if (kun > bugun) throw new Xato(400, 'Hali kelmagan kun uchun yozib bo‘lmaydi');
  const ochiq = await ochiqKunlar(env, Number((await sozlamalar(env)).muddat));
  if (!ochiq.some((o) => o.kun === kun)) throw new Xato(400, 'Bu kunning hisobot muddati tugagan', 'muddat');
  return kun;
}

/**
 * Hisobot yozish. Yangi betlar sonini bazaning o‘zi bitta buyruqda sanaydi, shuning uchun
 * bir hisobot saytdan va Telegram ichidan bir vaqtda yuborilsa ham ikki marta hisoblanmaydi.
 */
async function hisobotYoz({ env, azo, tana }) {
  const t = hozir(env);
  const kun = await ochiqKun(env, tana.kun);
  const dan = butun(tana.dan, 1, ENG_KOP_BET);
  const gacha = butun(tana.gacha, 1, ENG_KOP_BET);
  if (dan === null || gacha === null) throw new Xato(400, `Betlarni 1 dan ${ENG_KOP_BET} gacha son bilan yozing`);
  if (gacha < dan) throw new Xato(400, 'Oxirgi bet birinchi betdan kichik bo‘lmasin');
  const k = await kitobOl(env, azo.id, tana.kitob_id);
  if (k.bet && gacha > k.bet) throw new Xato(400, `«${k.nom}» kitobida ${k.bet} bet bor`);
  const uzunlik = gacha - dan + 1;
  const { n: kunlik } = await env.DB.prepare(`SELECT COALESCE(SUM(yangi), 0) AS n FROM hisobotlar WHERE azo_id = ?1 AND kun = ?2`)
    .bind(azo.id, kun)
    .first();
  if (kunlik + uzunlik > KUNLIK_CHEK) throw new Xato(400, `Bir kunda ${KUNLIK_CHEK} betdan ko‘p yozib bo‘lmaydi. Raqamlarni tekshiring`);

  const q = await env.DB.prepare(
    `INSERT INTO hisobotlar (azo_id, kitob_id, kun, dan, gacha, yangi, vaqt)
     SELECT ?1, ?2, ?3, ?4, ?5, y.n, ?6 FROM (
       WITH RECURSIVE b (p) AS (SELECT ?4 UNION ALL SELECT p + 1 FROM b WHERE p < ?5)
       SELECT COUNT(*) AS n FROM b
       WHERE NOT EXISTS (SELECT 1 FROM hisobotlar h WHERE h.azo_id = ?1 AND h.kitob_id = ?2 AND b.p BETWEEN h.dan AND h.gacha)
     ) y WHERE y.n > 0 RETURNING id, yangi`,
  )
    .bind(azo.id, k.id, kun, dan, gacha, t)
    .first();
  if (!q) throw new Xato(409, 'Bu betlar avval hisoblangan, yangi bet yo‘q', 'takror');

  await azoBalli(env, azo, kun);
  const { results: kech } = await env.DB.prepare(
    `SELECT nom, muddat FROM musobaqalar WHERE arxiv = 0 AND tur = 'oddiy' AND bosh <= ?1 AND oxir >= ?1`,
  )
    .bind(kun)
    .all();
  return {
    id: q.id,
    yangi: q.yangi,
    takror: uzunlik - q.yangi,
    kun,
    kunlik: kunlik + q.yangi,
    kech: kech.filter((m) => t > muddat(kun, m.muddat)).map((m) => m.nom),
  };
}

/** Adashib yozilgan hisobotni o‘sha kun yopilguncha o‘chirish mumkin. Keyingi yozuvlar qaytadan sanaladi. */
async function hisobotOchir({ env, azo, p }) {
  const id = butun(p[0], 1, Number.MAX_SAFE_INTEGER);
  const h = id && (await env.DB.prepare(`SELECT * FROM hisobotlar WHERE id = ?1 AND azo_id = ?2`).bind(id, azo.id).first());
  if (!h) throw new Xato(404, 'Hisobot topilmadi');
  await ochiqKun(env, h.kun);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM hisobotlar WHERE id = ?1`).bind(h.id),
    env.DB.prepare(
      `UPDATE hisobotlar SET yangi = (
         WITH RECURSIVE b (p) AS (SELECT hisobotlar.dan UNION ALL SELECT p + 1 FROM b WHERE p < hisobotlar.gacha)
         SELECT COUNT(*) FROM b WHERE NOT EXISTS (
           SELECT 1 FROM hisobotlar h WHERE h.azo_id = ?1 AND h.kitob_id = ?2 AND h.id < hisobotlar.id AND b.p BETWEEN h.dan AND h.gacha))
       WHERE azo_id = ?1 AND kitob_id = ?2 AND id > ?3`,
    ).bind(azo.id, h.kitob_id, h.id),
  ]);
  const bugun = kunRaqami(hozir(env));
  await azoBalli(env, azo, bugun);
  await azoBalli(env, azo, bugun - 1);
  return { ok: true };
}

async function uzrliBelgila({ env, azo, tana }) {
  if (azo.jins !== 'a') throw new Xato(404, 'Topilmadi');
  const kun = await ochiqKun(env, tana.kun);
  const uzrli = await sirOch(env, azo);
  if (tana.bor) {
    const { yil, oy } = sana(kun);
    const bosh = kunTop(yil, oy);
    const shuOy = [...uzrli].filter((k) => k >= bosh && k < bosh + oydagiKunlar(yil, oy) && k !== kun).length;
    const limit = Number((await sozlamalar(env)).uzrli_limit);
    if (shuOy >= limit) throw new Xato(400, `Bir oyda ${limit} kungacha belgilash mumkin`);
    uzrli.add(kun);
  } else uzrli.delete(kun);
  azo.sir = await sirYop(env, azo.id, uzrli);
  await env.DB.prepare(`UPDATE azolar SET sir = ?2 WHERE id = ?1`).bind(azo.id, azo.sir).run();
  await azoBalli(env, azo, kun);
  return { ok: true };
}

// ---------- Statistika ----------

export async function shaxsiyStatistika(env, azo, yilXom) {
  const bugun = kunRaqami(hozir(env));
  const yil = butun(yilXom, 2020, 2200) ?? sana(bugun).yil;
  const { results } = await env.DB.prepare(
    `SELECT kun, SUM(yangi) AS bet FROM hisobotlar WHERE azo_id = ?1 AND yangi > 0 GROUP BY kun ORDER BY kun`,
  )
    .bind(azo.id)
    .all();
  const betlar = new Map(results.map((q) => [q.kun, q.bet]));
  const oylik = Array.from({ length: 12 }, (_, i) => ({ oy: i + 1, bet: 0, kun: 0 }));
  const yillar = new Map([[sana(bugun).yil, { bet: 0, kun: 0 }]]);
  const jami = { bet: 0, kun: results.length };
  for (const q of results) {
    const s = sana(q.kun);
    if (!yillar.has(s.yil)) yillar.set(s.yil, { bet: 0, kun: 0 });
    const y = yillar.get(s.yil);
    y.bet += q.bet;
    y.kun++;
    jami.bet += q.bet;
    if (s.yil === yil) {
      oylik[s.oy - 1].bet += q.bet;
      oylik[s.oy - 1].kun++;
    }
  }
  return {
    bugun,
    yil,
    kunlik: Array.from({ length: 30 }, (_, i) => ({ kun: bugun - 29 + i, bet: betlar.get(bugun - 29 + i) ?? 0 })),
    oylik,
    yillik: [...yillar].sort((a, b) => a[0] - b[0]).map(([y, q]) => ({ yil: y, ...q })),
    jami,
    uzluksiz: uzluksiz(new Set(betlar.keys()), await sirOch(env, azo), bugun),
  };
}

const statistika = async ({ env, azo, url }) => ({
  ...(await shaxsiyStatistika(env, azo, url.searchParams.get('yil'))),
  kitoblar: await kitoblarOl(env, azo.id),
});

// ---------- Musobaqalar ----------

const musobaqaKorinishi = (m) => ({ id: m.id, nom: m.nom, izoh: m.izoh, bosh: m.bosh, oxir: m.oxir, muddat: m.muddat, tur: m.tur, arxiv: !!m.arxiv });

async function musobaqalar({ env, azo }) {
  const bugun = kunRaqami(hozir(env));
  const [mus, ballar, xabarlar] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM musobaqalar WHERE yashirin = 0 ORDER BY tur, bosh DESC, id DESC LIMIT 200`),
    env.DB.prepare(`SELECT musobaqa_id, ball FROM natijalar WHERE azo_id = ?1`).bind(azo.id),
    env.DB.prepare(`SELECT matn, vaqt FROM yangiliklar WHERE kimga IN ('hamma', ?1) ORDER BY id DESC LIMIT 5`).bind(azo.jins),
  ]);
  const ball = new Map(ballar.results.map((q) => [q.musobaqa_id, q.ball]));
  const r = { bugun, faol: [], kutilmoqda: [], arxiv: [], yangiliklar: xabarlar.results };
  for (const m of mus.results) {
    const k = { ...musobaqaKorinishi(m), ball: ball.get(m.id) ?? 0 };
    if (m.arxiv) r.arxiv.push(k);
    else if (m.bosh > bugun) r.kutilmoqda.push(k);
    else r.faol.push(k);
  }
  return r;
}

async function musobaqa({ env, azo, p, url }) {
  const m = await env.DB.prepare(`SELECT * FROM musobaqalar WHERE id = ?1`).bind(butun(p[0], 1, Number.MAX_SAFE_INTEGER)).first();
  if (!m || (m.yashirin && !azo.admin)) throw new Xato(404, 'Musobaqa topilmadi');
  // Har kim faqat o‘z jinsi reytingini ko‘radi, administrator ikkalasini ham
  const soralgan = url.searchParams.get('jins');
  const jins = azo.admin && (soralgan === 'e' || soralgan === 'a') ? soralgan : azo.jins;
  return { musobaqa: musobaqaKorinishi(m), bugun: kunRaqami(hozir(env)), jins, reyting: await reytingKorinishi(env, m.id, jins, azo.id) };
}

// ---------- Yo‘llar ----------

const YOLLAR = [
  ['GET', /^\/api\/ochiq$/, ochiqMalumot, 'ochiq'],
  ['POST', /^\/api\/kirish\/kod$/, async ({ env, tana, ip }) => ({ token: await kodBilan(env, tana.kod, ip) }), 'ochiq'],
  ['POST', /^\/api\/kirish\/telegram$/, async ({ env, tana }) => ({ token: await webappBilan(env, tana.initData) }), 'ochiq'],
  ['POST', /^\/api\/chiqish$/, chiqish, 'kirgan'],
  ['GET', /^\/api\/men$/, men, 'kirgan'],
  ['POST', /^\/api\/men$/, menYangila, 'kirgan'],
  ['POST', /^\/api\/men\/kanal$/, kanalQayta, 'kirgan'],
  ['DELETE', /^\/api\/men$/, hisobOchir, 'kirgan'],
  ['GET', /^\/api\/bugun$/, bugungi, 'faol'],
  ['GET', /^\/api\/oy$/, oyVaraqasi, 'faol'],
  ['POST', /^\/api\/kitob$/, kitobQosh, 'faol'],
  ['POST', /^\/api\/kitob\/(\d+)$/, kitobYangila, 'faol'],
  ['DELETE', /^\/api\/kitob\/(\d+)$/, kitobOchir, 'faol'],
  ['POST', /^\/api\/hisobot$/, hisobotYoz, 'faol'],
  ['DELETE', /^\/api\/hisobot\/(\d+)$/, hisobotOchir, 'faol'],
  ['POST', /^\/api\/uzrli$/, uzrliBelgila, 'faol'],
  ['GET', /^\/api\/statistika$/, statistika, 'faol'],
  ['GET', /^\/api\/musobaqalar$/, musobaqalar, 'faol'],
  ['GET', /^\/api\/musobaqa\/(\d+)$/, musobaqa, 'faol'],
  ...adminYollari,
];

async function chiqish({ env, azo }) {
  await env.DB.prepare(`DELETE FROM sessiyalar WHERE hash = ?1`).bind(azo.sessiya).run();
  return { ok: true };
}

const QADAM_XATO = {
  blok: 'Hisobingiz administrator tomonidan to‘xtatilgan',
  kanal: 'Avval kanalga a’zo bo‘ling',
  ism: 'Avval ro‘yxatdan o‘tishni tugating',
  dost: 'Hisobingiz do‘stingiz qo‘shilgach ochiladi',
};

export async function api(sorov, env) {
  const url = new URL(sorov.url);
  try {
    await bazaTayyorla(env);
    for (const [usul, namuna, ish, daraja] of YOLLAR) {
      const m = sorov.method === usul && namuna.exec(url.pathname);
      if (!m) continue;
      const c = { env, url, p: m.slice(1), tana: {}, ip: sorov.headers.get('cf-connecting-ip') ?? 'mahalliy' };
      if (usul === 'POST') {
        const xom = await sorov.text();
        if (xom.length > 20000) throw new Xato(413, 'So‘rov juda katta');
        try {
          c.tana = xom ? JSON.parse(xom) : {};
        } catch {
          throw new Xato(400, 'So‘rov noto‘g‘ri');
        }
        if (typeof c.tana !== 'object' || c.tana === null || Array.isArray(c.tana)) throw new Xato(400, 'So‘rov noto‘g‘ri');
      }
      if (daraja !== 'ochiq') {
        c.azo = await sessiyaAzosi(env, sorov);
        if (!c.azo) throw new Xato(401, 'Qaytadan kiring', 'kirish');
        if (c.azo.blok && !['/api/men', '/api/chiqish'].includes(url.pathname)) throw new Xato(403, QADAM_XATO.blok, 'blok');
      }
      if (daraja === 'faol' || daraja === 'admin') {
        if (!c.azo.admin) await kanalTekshir(env, c.azo); // kuniga bir marta
        const q = qadam(c.azo);
        if (q !== 'tayyor') throw new Xato(403, QADAM_XATO[q], q);
      }
      if (daraja === 'admin' && !c.azo.admin) throw new Xato(404, 'Topilmadi');
      return javob(200, await ish(c));
    }
    throw new Xato(404, 'Topilmadi');
  } catch (e) {
    if (e instanceof Xato) return javob(e.status, { xato: e.message, kod: e.kod });
    console.error(e);
    return javob(500, { xato: 'Serverda xato yuz berdi. Birozdan keyin qayta urinib ko‘ring' });
  }
}

export const javob = (status, tana) =>
  new Response(JSON.stringify(tana), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
