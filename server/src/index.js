// READUP serveri (Cloudflare Worker). Sayt, bot va har daqiqalik ishlar shu yerdan bitta bazaga (D1) boradi.
//
// Sozlamalar (wrangler.jsonc yoki Cloudflare panelida):
//   DB         — D1 bazasi
//   SAYT       — saytning to‘liq manzili, oxirida «/» bilan
//   ADMIN      — birinchi administratorning Telegram nomi
//   BOT_TOKEN  — maxfiy: @BotFather bergan token
//   SIR_KALIT  — maxfiy: 64 ta hex belgi, uzrli kunlarni shifrlaydi (birinchi o‘rnatishda o‘zi yaratiladi)

import { api, javob } from './api.js';
import { bazaTayyorla } from './baza.js';
import { botSozla } from './admin.js';
import { yangilanish } from './bot.js';
import { harDaqiqa } from './navbat.js';
import { webhookSiri } from './tg.js';

function ruxsatliManba(env, manba) {
  if (!manba) return null;
  if (manba === new URL(env.SAYT).origin) return manba;
  return env.SINOV === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(manba) ? manba : null;
}

export default {
  async fetch(sorov, env, ctx) {
    const url = new URL(sorov.url);
    const manba = ruxsatliManba(env, sorov.headers.get('origin'));
    const cors = manba
      ? {
          'access-control-allow-origin': manba,
          'access-control-allow-methods': 'GET, POST, DELETE',
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-max-age': '86400',
          vary: 'origin',
        }
      : {};
    if (sorov.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/telegram' && sorov.method === 'POST') {
      if (!env.BOT_TOKEN || sorov.headers.get('x-telegram-bot-api-secret-token') !== (await webhookSiri(env))) return javob(403, { xato: 'Ruxsat yo‘q' });
      await bazaTayyorla(env);
      const u = await sorov.json().catch(() => null);
      // Telegram 200 javobni kutadi; xato bo‘lsa ham qayta-qayta yuboraverishi kerak emas
      if (u) await yangilanish(env, u).catch((e) => console.error('bot', e));
      return javob(200, {});
    }

    if (url.pathname === '/sozla') {
      await bazaTayyorla(env);
      return javob(200, await botSozla(env, url.origin));
    }

    if (url.pathname.startsWith('/api/')) {
      const r = await api(sorov, env);
      for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
      return r;
    }
    if (url.pathname === '/') return Response.redirect(env.SAYT, 302);
    return javob(404, { xato: 'Topilmadi' });
  },

  async scheduled(_hodisa, env) {
    await bazaTayyorla(env);
    await harDaqiqa(env);
  },
};
