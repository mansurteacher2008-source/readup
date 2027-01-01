// Sinov muhiti: soxta soat, soxta Telegram va xotiradagi baza. Server kodi haqiqiysining o‘zi.
import { createHmac } from 'node:crypto';
import server from '../server/src/index.js';
import { d1 } from './d1.js';
import { kunBoshi, kunTop } from '../server/src/vaqt.js';
import { webhookSiri } from '../server/src/tg.js';

export const SAYT = 'https://namuna.github.io/readup/';
const TOKEN = '123456:SINOV';

export function muhit({ sana = [2027, 1, 4], soat = 15 } = {}) {
  let t = kunBoshi(kunTop(...sana)) + soat * 3600;
  const xabarlar = [];
  const kanal = new Map(); // tg_id -> holat
  let botKanalda = true;
  let tgXato = null;
  let xabarId = 100;

  const env = {
    DB: d1(),
    SAYT,
    ADMIN: 'boshliq',
    BOT_TOKEN: TOKEN,
    SIR_KALIT: 'ab'.repeat(32),
    SOAT: () => t,
    async TG(usul, tana) {
      if (tgXato) {
        const x = tgXato(usul, tana);
        if (x) return x;
      }
      if (usul === 'getMe') return { ok: true, result: { id: 999, is_bot: true, username: 'readup_sinov_bot' } };
      if (usul === 'getWebhookInfo') return { ok: true, result: { url: 'https://api.sinov/telegram' } };
      if (usul === 'getChatMember') {
        if (!botKanalda) return { ok: false, error_code: 400, description: 'Bad Request: member list is inaccessible' };
        if (tana.user_id === 999) return { ok: true, result: { status: 'administrator' } };
        return { ok: true, result: { status: kanal.get(tana.user_id) ?? 'left' } };
      }
      xabarlar.push({ usul, ...tana });
      return { ok: true, result: { message_id: ++xabarId } };
    },
  };

  const m = {
    env,
    xabarlar,
    kanal,
    get vaqt() {
      return t;
    },
    vaqtQoy(sana, soat = 15, daqiqa = 0) {
      t = kunBoshi(kunTop(...sana)) + soat * 3600 + daqiqa * 60;
    },
    surish(kun = 0, soat = 0) {
      t += kun * 86400 + soat * 3600;
    },
    botKanaldanChiqdi(x = true) {
      botKanalda = !x;
    },
    tgXato(f) {
      tgXato = f;
    },
    cron: () => server.scheduled({}, env),
    async sorov(usul, yol, tana, token, qoshimcha = {}) {
      const r = await server.fetch(
        new Request(`https://api.sinov${yol}`, {
          method: usul,
          headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), origin: 'https://namuna.github.io', ...qoshimcha },
          ...(tana ? { body: JSON.stringify(tana) } : {}),
        }),
        env,
      );
      return { status: r.status, headers: r.headers, tana: r.status === 204 ? null : await r.json() };
    },
    async bot(u) {
      return m.sorov('POST', '/telegram', u, null, { 'x-telegram-bot-api-secret-token': await webhookSiri(env) });
    },
    yoz: (id, matn, qoshimcha = {}) =>
      m.bot({ message: { message_id: ++xabarId, chat: { id, type: 'private' }, from: { id, first_name: `Odam${id}`, ...qoshimcha }, text: matn } }),
    bos: (id, data) =>
      m.bot({ callback_query: { id: 'c1', from: { id, first_name: `Odam${id}` }, data, message: { message_id: 1, chat: { id, type: 'private' } } } }),
    initData(id, qoshimcha = {}, token = TOKEN) {
      const p = { auth_date: String(t), query_id: 'AAE', user: JSON.stringify({ id, first_name: `Odam${id}`, ...qoshimcha }) };
      const qator = Object.keys(p)
        .sort()
        .map((k) => `${k}=${p[k]}`)
        .join('\n');
      const kalit = createHmac('sha256', 'WebAppData').update(token).digest();
      return new URLSearchParams({ ...p, hash: createHmac('sha256', kalit).update(qator).digest('hex') }).toString();
    },
    async kir(id, qoshimcha = {}) {
      const r = await m.sorov('POST', '/api/kirish/telegram', { initData: m.initData(id, qoshimcha) });
      if (r.status !== 200) throw new Error(`kirish: ${JSON.stringify(r.tana)}`);
      return r.tana.token;
    },
  };

  /** Ro‘yxatdan to‘liq o‘tgan a’zo. Sinovga qulay funksiyalar bilan qaytadi. */
  m.azo = async (id, ism, jins, { username } = {}) => {
    await m.yoz(id, '/start', username ? { username } : {});
    const token = await m.kir(id, username ? { username } : {});
    const a = {
      id,
      ism,
      token,
      ol: async (yol) => {
        const r = await m.sorov('GET', yol, null, a.token);
        if (r.status !== 200) throw new Error(`${yol}: ${r.status} ${JSON.stringify(r.tana)}`);
        return r.tana;
      },
      yubor: (yol, tana) => m.sorov('POST', yol, tana, a.token),
      ochir: (yol) => m.sorov('DELETE', yol, null, a.token),
      async kitob(nom, bet) {
        const r = await a.yubor('/api/kitob', { nom, bet });
        if (r.status !== 200) throw new Error(JSON.stringify(r.tana));
        return r.tana.kitob.id;
      },
      hisobot: (kitob_id, dan, gacha, kun) => a.yubor('/api/hisobot', { kitob_id, dan, gacha, kun }),
    };
    const r = await a.yubor('/api/men', { ism, jins });
    if (r.status !== 200) throw new Error(`ro‘yxat: ${JSON.stringify(r.tana)}`);
    a.holat = r.tana;
    a.bazaId = m.env.DB.xom.prepare('SELECT id FROM azolar WHERE tg_id = ?').get(id).id;
    return a;
  };

  /** Administrator va do‘st shartisiz muhit: ko‘p sinovga shu kifoya. */
  m.tayyorla = async ({ dost = 0 } = {}) => {
    await m.sorov('POST', '/sozla');
    const boshliq = await m.azo(1, 'Boshliq', 'e', { username: 'Boshliq' });
    const r = await boshliq.yubor('/api/admin/sozlama', { dost_soni: dost });
    if (r.status !== 200) throw new Error(JSON.stringify(r.tana));
    return boshliq;
  };
  return m;
}
