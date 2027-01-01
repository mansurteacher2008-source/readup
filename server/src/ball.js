// Ball va reyting qoidasi:
//   • hisobot berilgan har bir kun — 1 ball (necha bet o‘qilganidan qat’i nazar);
//   • uzrli kun ham xuddi shunday 1 ball, tashqaridan oddiy kundan farq qilmaydi;
//   • ball teng kelsa, o‘qilgan kunlardagi o‘rtacha sahifa hal qiladi.
// Boshqalarga faqat o‘rin, ism va ball beriladi.

import { kunRaqami, muddat, hozir, SILJISH } from './vaqt.js';
import { sirOch } from './maxfiy.js';

/** @param {{kun:number, bet:number}[]} kunlar o‘qilgan kunlar  @param {Set<number>} uzrli */
export function natija(kunlar, uzrli, bosh, oxir) {
  const oqilgan = new Map();
  for (const k of kunlar) if (k.bet > 0 && k.kun >= bosh && k.kun <= oxir) oqilgan.set(k.kun, k.bet);
  let ball = oqilgan.size;
  for (const u of uzrli) if (u >= bosh && u <= oxir && !oqilgan.has(u)) ball++;
  let jami = 0;
  for (const b of oqilgan.values()) jami += b;
  return { ball, ortacha: oqilgan.size ? Math.round((jami / oqilgan.size) * 10) / 10 : 0 };
}

/** Bugundan (yoki bugun hali yozilmagan bo‘lsa, kechadan) orqaga uzilmagan kunlar soni. Faqat egasiga ko‘rsatiladi. */
export function uzluksiz(oqilgan, uzrli, bugun) {
  const bor = (k) => oqilgan.has(k) || uzrli.has(k);
  let k = bor(bugun) ? bugun : bugun - 1;
  let n = 0;
  while (bor(k)) {
    n++;
    k--;
  }
  return n;
}

const MUDDATDA = `vaqt <= (kun + 1) * 86400 - ${SILJISH} + `; // + muddat * 3600

/** Bitta a’zoning shu kunga tegishli, hali yakunlanmagan musobaqalardagi ballini qayta hisoblaydi. */
export async function azoBalli(env, azo, kun) {
  const { results: mus } = await env.DB.prepare(
    `SELECT id, bosh, oxir, muddat FROM musobaqalar WHERE arxiv = 0 AND bosh <= ?1 AND oxir >= ?1`,
  )
    .bind(kun)
    .all();
  if (!mus.length) return;
  const uzrli = await sirOch(env, azo);
  const javob = await env.DB.batch(
    mus.map((m) =>
      env.DB.prepare(
        `SELECT kun, SUM(yangi) AS bet FROM hisobotlar
         WHERE azo_id = ?1 AND kun BETWEEN ?2 AND ?3 AND ${MUDDATDA} ?4 * 3600 GROUP BY kun`,
      ).bind(azo.id, m.bosh, m.oxir, m.muddat),
    ),
  );
  await env.DB.batch(
    mus.map((m, i) => {
      const n = natija(javob[i].results, uzrli, m.bosh, m.oxir);
      return n.ball
        ? env.DB.prepare(
            `INSERT INTO natijalar (musobaqa_id, azo_id, jins, ball, ortacha) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT (musobaqa_id, azo_id) DO UPDATE SET jins = ?3, ball = ?4, ortacha = ?5`,
          ).bind(m.id, azo.id, azo.jins, n.ball, n.ortacha)
        : env.DB.prepare(`DELETE FROM natijalar WHERE musobaqa_id = ?1 AND azo_id = ?2`).bind(m.id, azo.id);
    }),
  );
  for (const m of mus) reytingUnut(env, m.id);
}

/**
 * Musobaqani boshidan hisoblash (yaratilganda, muddati o‘zgarganda, yakunlashdan oldin).
 * Katta ro‘yxat bo‘laklab hisoblanadi; `qayta` ustunida to‘xtagan joy turadi, tugagach NULL bo‘ladi.
 * @returns {Promise<boolean>} true — hammasi hisoblandi
 */
export async function qaytaHisob(env, m, bolak = 80) {
  const { results: azolar } = await env.DB.prepare(
    `SELECT id, jins, sir FROM azolar WHERE faol = 1 AND id > ?1 ORDER BY id LIMIT ?2`,
  )
    .bind(m.qayta ?? 0, bolak)
    .all();
  if (!azolar.length) {
    await env.DB.prepare(`UPDATE musobaqalar SET qayta = NULL WHERE id = ?1`).bind(m.id).run();
    m.qayta = null;
    reytingUnut(env, m.id);
    return true;
  }
  const oxirgi = azolar.at(-1).id;
  const { results: qatorlar } = await env.DB.prepare(
    `SELECT azo_id, kun, SUM(yangi) AS bet FROM hisobotlar
     WHERE azo_id > ?1 AND azo_id <= ?2 AND kun BETWEEN ?3 AND ?4 AND ${MUDDATDA} ?5 * 3600
     GROUP BY azo_id, kun`,
  )
    .bind(m.qayta ?? 0, oxirgi, m.bosh, m.oxir, m.muddat)
    .all();
  const kunlar = new Map();
  for (const q of qatorlar) {
    if (!kunlar.has(q.azo_id)) kunlar.set(q.azo_id, []);
    kunlar.get(q.azo_id).push(q);
  }
  const yozuv = [];
  for (const a of azolar) {
    const n = natija(kunlar.get(a.id) ?? [], await sirOch(env, a), m.bosh, m.oxir);
    if (n.ball) yozuv.push([a.id, a.jins, n.ball, n.ortacha]);
  }
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM natijalar WHERE musobaqa_id = ?1 AND azo_id > ?2 AND azo_id <= ?3`).bind(m.id, m.qayta ?? 0, oxirgi),
    env.DB.prepare(
      `INSERT INTO natijalar (musobaqa_id, azo_id, jins, ball, ortacha)
       SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]')
       FROM json_each(?2)`,
    ).bind(m.id, JSON.stringify(yozuv)),
    env.DB.prepare(`UPDATE musobaqalar SET qayta = ?2 WHERE id = ?1`).bind(m.id, oxirgi),
  ]);
  m.qayta = oxirgi;
  return false;
}

// ---------- Reyting (har bir jins alohida), 30 soniya xotirada ----------

const reytingXotira = new WeakMap();

export function reytingUnut(env, musobaqaId) {
  const x = reytingXotira.get(env.DB);
  if (x) for (const k of [...x.keys()]) if (!musobaqaId || k.startsWith(`${musobaqaId}:`)) x.delete(k);
}

/** To‘liq tartiblangan ro‘yxat. Tashqariga faqat `reytingKorinishi` orqali chiqadi. */
export async function reyting(env, musobaqaId, jins) {
  if (!reytingXotira.has(env.DB)) reytingXotira.set(env.DB, new Map());
  const x = reytingXotira.get(env.DB);
  const kalit = `${musobaqaId}:${jins}`;
  const bor = x.get(kalit);
  if (bor && bor.vaqt > Date.now() - 30000) return bor.royxat;
  const { results } = await env.DB.prepare(
    `SELECT n.azo_id, COALESCE(a.ism, 'O‘chirilgan hisob') AS ism, n.ball,
            RANK() OVER (ORDER BY n.ball DESC, n.ortacha DESC) AS orin
     FROM natijalar n JOIN azolar a ON a.id = n.azo_id
     WHERE n.musobaqa_id = ?1 AND n.jins = ?2 AND a.blok = 0
     ORDER BY orin, ism LIMIT 5000`,
  )
    .bind(musobaqaId, jins)
    .all();
  x.set(kalit, { vaqt: Date.now(), royxat: results });
  return results;
}

/** Boshqalarga ko‘rinadigan shakl: o‘rin, ism, ball. Bundan ortiq maydon qo‘shilmasin: sinovda tekshiriladi. */
export const qator = (q, menId) => ({ orin: q.orin, ism: q.ism, ball: q.ball, ...(q.azo_id === menId ? { men: true } : {}) });

export async function reytingKorinishi(env, musobaqaId, jins, menId, chek = 100) {
  const r = await reyting(env, musobaqaId, jins);
  const men = r.find((q) => q.azo_id === menId);
  return {
    soni: r.length,
    qatorlar: r.slice(0, chek).map((q) => qator(q, menId)),
    men: men ? qator(men, menId) : null,
  };
}

// ---------- Hisobot muddati ----------

/** Hozir hisobot yozsa bo‘ladigan kunlar: bugun va muddati tugamagan bo‘lsa, kecha. */
export async function ochiqKunlar(env, asosiyMuddat) {
  const t = hozir(env);
  const bugun = kunRaqami(t);
  const kecha = bugun - 1;
  const q = await env.DB.prepare(
    `SELECT MAX(CASE WHEN bosh <= ?1 AND oxir >= ?1 THEN muddat END) AS b, MAX(CASE WHEN bosh <= ?2 AND oxir >= ?2 THEN muddat END) AS k
     FROM musobaqalar WHERE arxiv = 0`,
  )
    .bind(bugun, kecha)
    .first();
  const kunlar = [{ kun: bugun, muddat: muddat(bugun, Math.max(asosiyMuddat, q?.b ?? 0)) }];
  const km = muddat(kecha, Math.max(asosiyMuddat, q?.k ?? 0));
  if (t <= km) kunlar.push({ kun: kecha, muddat: km });
  return kunlar;
}
