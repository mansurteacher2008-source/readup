// A’zo: topish, ro‘yxatdan o‘tish bosqichlari, do‘st taklifi.

import { sozlamalar } from './baza.js';
import { hozir } from './vaqt.js';
import { Xato, tasodifiyKod, tozala } from './yordamchi.js';
import { sirYop } from './maxfiy.js';
import { saytTugma } from './tg.js';

export const azoOl = (env, id) => env.DB.prepare(`SELECT * FROM azolar WHERE id = ?1`).bind(id).first();

/**
 * Telegram foydalanuvchisiga mos a’zoni topadi, bo‘lmasa yaratadi.
 * Kim taklif qilgani faqat birinchi kirishda yoziladi, keyin o‘zgarmaydi: ikki kishi bir-birini taklif qilib olmaydi.
 */
export async function azoTop(env, u, taklifKodi = null) {
  const t = hozir(env);
  const tgIsm = tozala([u.first_name, u.last_name].filter(Boolean).join(' '), 80);
  const username = u.username ? String(u.username).slice(0, 64) : null;
  const ol = () => env.DB.prepare(`SELECT * FROM azolar WHERE tg_id = ?1`).bind(u.id).first();
  let azo = await ol();
  if (!azo) {
    const taklif = taklifKodi
      ? await env.DB.prepare(`SELECT id FROM azolar WHERE taklif_kodi = ?1 AND royxat_vaqti IS NOT NULL AND blok = 0`).bind(taklifKodi).first()
      : null;
    await env.DB.prepare(
      `INSERT INTO azolar (tg_id, tg_ism, username, taklif_kodi, taklif_qilgan, qoshilgan)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (tg_id) DO NOTHING`,
    )
      .bind(u.id, tgIsm, username, tasodifiyKod(8), taklif?.id ?? null, t)
      .run();
    azo = await ol();
  } else if (azo.tg_ism !== tgIsm || azo.username !== username) {
    await env.DB.prepare(`UPDATE azolar SET tg_ism = ?2, username = ?3 WHERE id = ?1`).bind(azo.id, tgIsm, username).run();
    azo.tg_ism = tgIsm;
    azo.username = username;
  }
  // Birinchi administrator: sozlamadagi Telegram nomi egasi. Bitta administrator bo‘lgach bu yo‘l yopiladi.
  if (!azo.admin && username && env.ADMIN && username.toLowerCase() === env.ADMIN.replace(/^@/, '').toLowerCase()) {
    await env.DB.prepare(
      `UPDATE azolar SET admin = 1, ozod = 1 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM azolar WHERE admin = 1)`,
    )
      .bind(azo.id)
      .run();
    azo = await ol();
  }
  return azo;
}

/** Ro‘yxatdan o‘tishning qaysi bosqichida turibdi. */
export function qadam(azo) {
  if (azo.blok) return 'blok';
  if (!azo.kanalda && !azo.admin) return 'kanal';
  if (!azo.royxat_vaqti) return 'ism';
  if (!azo.faol) return 'dost';
  return 'tayyor';
}

/** Havola orqali kelib, ro‘yxatdan o‘tgan va kanalga a’zo bo‘lganlar. Ularning o‘zi do‘st chaqirishi kutilmaydi. */
export async function dostSoni(env, azoId) {
  const q = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM azolar WHERE taklif_qilgan = ?1 AND royxat_vaqti IS NOT NULL AND kanalda = 1 AND blok = 0`,
  )
    .bind(azoId)
    .first();
  return q.n;
}

/** Shartlar bajarilgan bo‘lsa, hisobni ochadi. Bir marta ochilgan hisob qayta yopilmaydi. */
export async function faollashtir(env, azo) {
  if (azo.faol || azo.blok || !azo.royxat_vaqti || !(azo.kanalda || azo.admin)) return false;
  const kerak = Number((await sozlamalar(env)).dost_soni);
  if (!azo.admin && !azo.ozod && (await dostSoni(env, azo.id)) < kerak) return false;
  await env.DB.prepare(`UPDATE azolar SET faol = 1 WHERE id = ?1`).bind(azo.id).run();
  azo.faol = 1;
  return true;
}

export async function royxat(env, azo, ismXom, jins) {
  const ism = ismTekshir(ismXom);
  if (azo.royxat_vaqti) throw new Xato(409, 'Ro‘yxatdan o‘tib bo‘lgansiz');
  if (jins !== 'e' && jins !== 'a') throw new Xato(400, 'Erkak yoki ayol ekaningizni belgilang');
  const t = hozir(env);
  const sir = await sirYop(env, azo.id, []);
  const r = await env.DB.prepare(
    `UPDATE azolar SET ism = ?2, jins = ?3, royxat_vaqti = ?4, sir = ?5 WHERE id = ?1 AND royxat_vaqti IS NULL RETURNING *`,
  )
    .bind(azo.id, ism, jins, t, sir)
    .first();
  if (!r) throw new Xato(409, 'Ro‘yxatdan o‘tib bo‘lgansiz');
  Object.assign(azo, r);
  await faollashtir(env, azo);
  if (azo.taklif_qilgan) await taklifchigaXabar(env, azo.taklif_qilgan);
  return azo;
}

async function taklifchigaXabar(env, id) {
  const t = await azoOl(env, id);
  if (!t || t.blok) return;
  const ochildi = await faollashtir(env, t);
  let matn;
  if (ochildi) matn = 'Do‘stingiz qo‘shildi. Ro‘yxatdan o‘tishingiz tugadi, endi hisobot yozishingiz mumkin.';
  else if (t.faol) matn = 'Taklifingiz bilan yana bir kishi qo‘shildi.';
  else {
    const qoldi = Number((await sozlamalar(env)).dost_soni) - (await dostSoni(env, id));
    matn = `Do‘stingiz qo‘shildi. Hisobingiz ochilishi uchun yana ${qoldi} ta do‘st kerak.`;
  }
  await navbatga(env, id, matn, ochildi ? [[saytTugma(env, 'Hisobot yozish')]] : null);
}

export function ismTekshir(xom) {
  const ism = tozala(xom, 40);
  if (ism.length < 2 || !/\p{L}/u.test(ism)) throw new Xato(400, 'Ism kamida 2 ta harf bo‘lsin');
  return ism;
}

/** Botdan yuboriladigan xabar navbatga qo‘yiladi, har daqiqada bo‘lib-bo‘lib jo‘natiladi. Matn — Telegram HTML. */
export const navbatga = (env, azoId, matn, tugma = null, keyin = 0) =>
  env.DB.prepare(`INSERT INTO navbat (azo_id, matn, tugma, keyin) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM azolar WHERE id = ?1 AND dm = 1)`)
    .bind(azoId, matn, tugma ? JSON.stringify(tugma) : null, keyin)
    .run();
