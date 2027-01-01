// Kirish. Parol yo‘q: odamni Telegram taniydi, chunki kanal a’zoligi baribir Telegram hisobi bo‘yicha tekshiriladi.
//   1) Telegram ichida ochilsa — Telegram imzosi (initData) orqali, hech narsa so‘ralmaydi;
//   2) oddiy brauzerda — bot bergan 6 belgili bir martalik kod bilan.

import { hozir } from './vaqt.js';
import { Xato, bayt16, hmac, sha256, tasodifiyKod, tasodifiyToken } from './yordamchi.js';
import { azoTop } from './azo.js';

const SESSIYA = 180 * 86400;
const KOD_UMRI = 600;

async function sessiyaOch(env, azoId) {
  const token = tasodifiyToken();
  await env.DB.prepare(`INSERT INTO sessiyalar (hash, azo_id, tugash) VALUES (?1, ?2, ?3)`)
    .bind(await sha256(token), azoId, hozir(env) + SESSIYA)
    .run();
  return token;
}

/** So‘rovdagi kalit bo‘yicha a’zo. Bazada kalitning o‘zi emas, xeshi turadi. */
export async function sessiyaAzosi(env, sorov) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(sorov.headers.get('authorization') ?? '');
  if (!m) return null;
  return env.DB.prepare(
    `SELECT a.*, s.hash AS sessiya FROM sessiyalar s JOIN azolar a ON a.id = s.azo_id WHERE s.hash = ?1 AND s.tugash > ?2`,
  )
    .bind(await sha256(m[1]), hozir(env))
    .first();
}

/** Bot so‘raganda beriladigan kod: 10 daqiqa, bir marta. Yangi kod eskisini bekor qiladi. */
export async function kirishKodi(env, azoId) {
  const kod = tasodifiyKod(6);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM kodlar WHERE azo_id = ?1`).bind(azoId),
    env.DB.prepare(`INSERT INTO kodlar (hash, azo_id, tugash) VALUES (?1, ?2, ?3)`).bind(await sha256(`kod:${kod}`), azoId, hozir(env) + KOD_UMRI),
  ]);
  return kod;
}

export async function kodBilan(env, kodXom, ip) {
  const t = hozir(env);
  const kalit = `kod:${(await sha256(`ip:${ip}`)).slice(0, 24)}`;
  const u = await env.DB.prepare(`SELECT soni, tugash FROM urinishlar WHERE kalit = ?1 AND tugash > ?2`).bind(kalit, t).first();
  if (u && u.soni >= 10) throw new Xato(429, 'Juda ko‘p urinish bo‘ldi. 10 daqiqadan keyin qayta yozing');
  const kod = String(kodXom ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const q =
    kod.length === 6
      ? await env.DB.prepare(`DELETE FROM kodlar WHERE hash = ?1 AND tugash > ?2 RETURNING azo_id`).bind(await sha256(`kod:${kod}`), t).first()
      : null;
  if (!q) {
    await env.DB.prepare(
      `INSERT INTO urinishlar (kalit, soni, tugash) VALUES (?1, 1, ?2)
       ON CONFLICT (kalit) DO UPDATE SET soni = CASE WHEN tugash > ?3 THEN soni + 1 ELSE 1 END, tugash = CASE WHEN tugash > ?3 THEN tugash ELSE ?2 END`,
    )
      .bind(kalit, t + 600, t)
      .run();
    throw new Xato(400, 'Kod noto‘g‘ri yoki eskirgan. Botdan yangi kod oling', 'kod');
  }
  return sessiyaOch(env, q.azo_id);
}

/** Telegram ichida ochilgan sahifa yuborgan ma’lumot imzosini tekshiradi. */
export async function initDataTekshir(env, initData) {
  const p = new URLSearchParams(String(initData ?? ''));
  const hash = p.get('hash');
  if (!hash || !env.BOT_TOKEN) return null;
  p.delete('hash');
  const qator = [...p.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const kalit = await hmac(new TextEncoder().encode('WebAppData'), env.BOT_TOKEN);
  if (bayt16(await hmac(kalit, qator)) !== hash) return null;
  if (Math.abs(hozir(env) - Number(p.get('auth_date'))) > 86400) return null;
  try {
    const u = JSON.parse(p.get('user'));
    return Number.isSafeInteger(u.id) && !u.is_bot ? u : null;
  } catch {
    return null;
  }
}

export async function webappBilan(env, initData) {
  const u = await initDataTekshir(env, initData);
  if (!u) throw new Xato(401, 'Telegram ma’lumoti tasdiqlanmadi. Botni yopib, qayta oching', 'telegram');
  const azo = await azoTop(env, u);
  return sessiyaOch(env, azo.id);
}
