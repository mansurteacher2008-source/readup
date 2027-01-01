// Har daqiqada bir ishlaydigan qism: xabar jo‘natish, eslatmalar, musobaqani boshlash va yakunlash.

import { sozlamaYoz, sozlamalar } from './baza.js';
import { SILJISH, hozir, kunRaqami, kunTop, muddat, sana, sanaMatn, soatMatn, soatRaqami } from './vaqt.js';
import { html } from './yordamchi.js';
import { sirOch } from './maxfiy.js';
import { qaytaHisob } from './ball.js';
import { saytTugma, tg } from './tg.js';
import { hammaga, qaytaDavom } from './admin.js';

const BIR_YUBORISHDA = 25; // Telegram soniyasiga 30 tagacha xabarga ruxsat beradi
const BIR_ESLATMADA = 60;

export async function harDaqiqa(env) {
  await yilReytingi(env);
  await qaytaDavom(env, 3);
  await musobaqaXabarlari(env);
  await eslatmalar(env);
  await jonat(env);
  await tozalash(env);
}

/** Navbatdagi xabarlarni bo‘lib jo‘natadi. Botni to‘xtatgan odamga boshqa yozilmaydi. */
export async function jonat(env) {
  const t = hozir(env);
  const { results } = await env.DB.prepare(
    `SELECT n.id, n.azo_id, n.matn, n.tugma, a.tg_id, a.dm FROM navbat n LEFT JOIN azolar a ON a.id = n.azo_id WHERE n.keyin <= ?1 ORDER BY n.id LIMIT ?2`,
  )
    .bind(t, BIR_YUBORISHDA)
    .all();
  if (!results.length) return 0;
  const tugadi = [];
  const yopiq = [];
  let kut = 0;
  await Promise.all(
    results.map(async (x) => {
      if (!x.tg_id || !x.dm) return tugadi.push(x.id);
      const j = await tg(env, 'sendMessage', {
        chat_id: x.tg_id,
        text: x.matn,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...(x.tugma ? { reply_markup: { inline_keyboard: JSON.parse(x.tugma) } } : {}),
      });
      if (j.ok) return tugadi.push(x.id);
      if (j.error_code === 429 || !j.error_code || j.error_code >= 500) {
        kut = Math.max(kut, j.parameters?.retry_after ?? 60);
        return;
      }
      if (j.error_code === 403) yopiq.push(x.azo_id);
      tugadi.push(x.id);
    }),
  );
  const buyruq = [env.DB.prepare(`DELETE FROM navbat WHERE id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(tugadi))];
  if (yopiq.length) buyruq.push(env.DB.prepare(`UPDATE azolar SET dm = 0 WHERE id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(yopiq)));
  if (kut) buyruq.push(env.DB.prepare(`UPDATE navbat SET keyin = ?1 WHERE keyin < ?1`).bind(t + kut));
  await env.DB.batch(buyruq);
  return tugadi.length;
}

/**
 * Har kim tanlagan soatda, faqat bugun hali hisobot yozmaganlarga.
 * Uzrli kunda eslatma kelmaydi. Kimga kelmagani hech qayerga yozilmaydi.
 */
export async function eslatmalar(env) {
  const t = hozir(env);
  const soatKaliti = Math.floor((t + SILJISH) / 3600);
  const s = await sozlamalar(env);
  let [qaysi, oxirgi, tugadi] = (s.eslatma_kursor || '0:0:0').split(':').map(Number);
  if (qaysi !== soatKaliti) [qaysi, oxirgi, tugadi] = [soatKaliti, 0, 0];
  if (tugadi) return 0;
  const bugun = kunRaqami(t);
  const { results } = await env.DB.prepare(
    `SELECT id, jins, sir FROM azolar a WHERE eslatma_soat = ?1 AND id > ?2 AND faol = 1 AND blok = 0 AND dm = 1
       AND NOT EXISTS (SELECT 1 FROM hisobotlar h WHERE h.azo_id = a.id AND h.kun = ?3 AND h.yangi > 0)
     ORDER BY id LIMIT ?4`,
  )
    .bind(soatRaqami(t), oxirgi, bugun, BIR_ESLATMADA)
    .all();
  const kimga = [];
  for (const a of results) if (!(await sirOch(env, a)).has(bugun)) kimga.push(a.id);
  const buyruq = [];
  if (kimga.length) {
    const m = Number(s.muddat);
    const matn = `Bugungi hisobot hali yozilmagan. Bir bet o‘qigan bo‘lsangiz ham yozib qo‘ying${m ? `, muddat ertaga soat ${soatMatn(m)} gacha` : ''}.`;
    buyruq.push(
      env.DB.prepare(`INSERT INTO navbat (azo_id, matn, tugma) SELECT value, ?1, ?2 FROM json_each(?3)`).bind(
        matn,
        JSON.stringify([[saytTugma(env, 'Hisobot yozish')]]),
        JSON.stringify(kimga),
      ),
    );
    await env.DB.batch(buyruq);
  }
  await sozlamaYoz(env, { eslatma_kursor: `${qaysi}:${results.at(-1)?.id ?? oxirgi}:${results.length < BIR_ESLATMADA ? 1 : 0}` });
  return kimga.length;
}

/** Har yil uchun umumiy reyting o‘zi ochiladi: «Yillik natijalar» shu yerdan ko‘rinadi. */
export async function yilReytingi(env) {
  const bugun = kunRaqami(hozir(env));
  const { yil } = sana(bugun);
  const s = await sozlamalar(env);
  await env.DB.prepare(
    `INSERT INTO musobaqalar (nom, izoh, bosh, oxir, muddat, tur, qayta, xabar, yaratilgan)
     SELECT ?1, '', ?2, ?3, ?4, 'yil', 0, 7, ?5 WHERE NOT EXISTS (SELECT 1 FROM musobaqalar WHERE tur = 'yil' AND bosh = ?2)`,
  )
    .bind(`${yil}-yil reytingi`, kunTop(yil, 1), kunTop(yil + 1, 1) - 1, Number(s.muddat), hozir(env))
    .run();
}

// xabar ustuni: 1 — boshlangani aytildi, 2 — oxirgi kuni aytildi, 4 — natijasi aytildi
export async function musobaqaXabarlari(env) {
  const t = hozir(env);
  const bugun = kunRaqami(t);
  const soat = soatRaqami(t);
  const { results } = await env.DB.prepare(`SELECT * FROM musobaqalar WHERE arxiv = 0 AND bosh <= ?1 ORDER BY id`).bind(bugun).all();
  for (const m of results) {
    const belgila = (b) => env.DB.prepare(`UPDATE musobaqalar SET xabar = xabar | ?2 WHERE id = ?1`).bind(m.id, b).run();
    const tugma = [[saytTugma(env, 'Hisobot yozish')]];

    if (t > muddat(m.oxir, m.muddat)) {
      // Yakunlash: avval hamma ball hisobotlardan qaytadan sanaladi, keyin natija arxivga yopiladi
      if (!(m.xabar & 8)) {
        await env.DB.prepare(`UPDATE musobaqalar SET qayta = 0, xabar = xabar | 8 WHERE id = ?1`).bind(m.id).run();
        m.qayta = 0;
      }
      let bolak = 3;
      while (m.qayta !== null && bolak-- > 0) await qaytaHisob(env, m);
      if (m.qayta !== null) continue; // qolgani keyingi daqiqada
      const buyruq = [env.DB.prepare(`UPDATE musobaqalar SET arxiv = 1, xabar = xabar | 7 WHERE id = ?1`).bind(m.id)];
      if (!(m.xabar & 4))
        buyruq.push(
          env.DB.prepare(
            `INSERT INTO navbat (azo_id, matn, tugma)
             SELECT a.id, ?2 || r.orin || '-o‘rin, ' || r.ball || ' ball.', ?3
             FROM (SELECT n.azo_id, n.ball, RANK() OVER (PARTITION BY n.jins ORDER BY n.ball DESC, n.ortacha DESC) AS orin
                   FROM natijalar n JOIN azolar b ON b.id = n.azo_id WHERE n.musobaqa_id = ?1 AND b.blok = 0) r
             JOIN azolar a ON a.id = r.azo_id WHERE a.dm = 1`,
          ).bind(m.id, `<b>${html(m.nom)}</b> yakunlandi.\nNatijangiz: `, JSON.stringify([[saytTugma(env, 'Natijalarni ko‘rish', `#/musobaqa/${m.id}`)]])),
        );
      await env.DB.batch(buyruq);
      continue;
    }
    if (!(m.xabar & 1) && soat >= 8) {
      await belgila(1);
      await hammaga(env, `<b>${html(m.nom)}</b> bugun boshlandi va ${sanaMatn(m.oxir)} kuni tugaydi.`, 'hamma', tugma);
    } else if (!(m.xabar & 2) && m.oxir === bugun && m.bosh < m.oxir && soat >= 9) {
      await belgila(2);
      await hammaga(
        env,
        `<b>${html(m.nom)}</b>: bugun oxirgi kun. Bugungi hisobot ${m.muddat ? `ertaga soat ${soatMatn(m.muddat)} gacha` : 'yarim tungacha'} qabul qilinadi.`,
        'hamma',
        tugma,
      );
    }
  }
}

/** Muddati o‘tgan kirish kodlari va sessiyalar kuniga bir marta o‘chiriladi. */
async function tozalash(env) {
  const t = hozir(env);
  const bugun = String(kunRaqami(t));
  const s = await sozlamalar(env);
  if (s.tozalash === bugun) return;
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessiyalar WHERE tugash < ?1`).bind(t),
    env.DB.prepare(`DELETE FROM kodlar WHERE tugash < ?1`).bind(t),
    env.DB.prepare(`DELETE FROM urinishlar WHERE tugash < ?1`).bind(t),
  ]);
  await sozlamaYoz(env, { tozalash: bugun });
}
