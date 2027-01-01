// Telegram bilan aloqa va kanal a’zoligini tekshirish.

import { sozlamalar } from './baza.js';
import { hozir } from './vaqt.js';
import { sha256 } from './yordamchi.js';

/** Telegram Bot API so‘rovi. Hech qachon xato otmaydi: { ok, result } yoki { ok: false, error_code, description }. */
export async function tg(env, usul, tana = {}) {
  if (env.TG) return env.TG(usul, tana); // sinov va namuna rejimida haqiqiy Telegram o‘rniga
  if (!env.BOT_TOKEN) return { ok: false, error_code: 0, description: 'BOT_TOKEN o‘rnatilmagan' };
  try {
    const j = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${usul}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(tana),
    });
    return await j.json();
  } catch (e) {
    return { ok: false, error_code: 0, description: `Telegramga ulanib bo‘lmadi: ${e.message}` };
  }
}

/** Webhook so‘rovi haqiqatan Telegramdan kelganini bildiradigan maxfiy so‘z. */
export const webhookSiri = (env) => sha256(`readup-webhook:${env.BOT_TOKEN}`);

export const saytTugma = (env, matn = 'READUP’ni ochish', yol = '') => ({ text: matn, web_app: { url: env.SAYT + yol } });

/**
 * Kanalga a’zolik. Natija kuniga bir marta yangilanadi.
 * @returns {'ok'|'yoq'|'xato'} xato — bot kanalda administrator emas yoki kanal nomi noto‘g‘ri
 */
export async function kanalTekshir(env, azo, majburiy = false) {
  const s = await sozlamalar(env);
  const t = hozir(env);
  const belgila = async (bor, vaqt) => {
    azo.kanalda = bor;
    azo.kanal_vaqti = vaqt;
    await env.DB.prepare(`UPDATE azolar SET kanalda = ?2, kanal_vaqti = ?3 WHERE id = ?1`).bind(azo.id, bor, vaqt).run();
  };
  if (!s.kanal) {
    if (!azo.kanalda) await belgila(1, 0);
    return 'ok';
  }
  if (!majburiy && azo.kanalda && azo.kanal_vaqti > t - 86400) return 'ok';
  const j = await tg(env, 'getChatMember', { chat_id: s.kanal, user_id: azo.tg_id });
  if (!j.ok) {
    if (/user not found|PARTICIPANT_ID_INVALID|USER_ID_INVALID/i.test(j.description ?? '')) {
      await belgila(0, t);
      return 'yoq';
    }
    // Telegram javob bermadi yoki bot administrator emas: avval tasdiqlangan a’zoni chiqarib yubormaymiz
    return azo.kanalda && azo.kanal_vaqti ? 'ok' : 'xato';
  }
  const h = j.result;
  const bor = ['creator', 'administrator', 'member'].includes(h.status) || (h.status === 'restricted' && h.is_member);
  await belgila(bor ? 1 : 0, t);
  return bor ? 'ok' : 'yoq';
}

export const kanalHavola = (s) => (s.kanal ? `https://t.me/${s.kanal.replace(/^@/, '')}` : null);
