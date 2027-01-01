// Namuna rejimi: haqiqiy server kodi brauzerning o‘zida, xotiradagi bazada ishlaydi.
// Odamlar va raqamlar o‘ylab topilgan, sahifa yangilansa hammasi boshidan quriladi.

import server from '../server/src/index.js';
import { webhookSiri } from '../server/src/tg.js';
import { kunBoshi, kunIso, kunRaqami } from '../server/src/vaqt.js';
import { kalitQoy } from './api.js';
import { h, oyna, xabarcha } from './ui.js';

function d1(db) {
  class Buyruq {
    constructor(sql, q = []) {
      this.sql = sql;
      this.q = q;
    }
    bind(...q) {
      return new Buyruq(this.sql, q);
    }
    hammasi() {
      const st = db.prepare(this.sql);
      try {
        st.bind(this.q);
        const r = [];
        while (st.step()) r.push(st.getAsObject());
        return r;
      } finally {
        st.free();
      }
    }
    async first() {
      return this.hammasi()[0] ?? null;
    }
    async all() {
      return { success: true, results: this.hammasi() };
    }
    run() {
      return this.all();
    }
  }
  return { prepare: (sql) => new Buyruq(sql), batch: async (b) => b.map((x) => ({ success: true, results: x.hammasi() })) };
}

const KITOBLAR = [
  ['O‘tkan kunlar', 'Abdulla Qodiriy', 384],
  ['Mehrobdan chayon', 'Abdulla Qodiriy', 288],
  ['Yulduzli tunlar', 'Pirimqul Qodirov', 528],
  ['Ikki eshik orasi', 'O‘tkir Hoshimov', 624],
  ['Kecha va kunduz', 'Cho‘lpon', 320],
  ['Ufq', 'Said Ahmad', 560],
];
// ism, jins, kuniga bet, necha kunda bir tashlab ketadi
const ODAMLAR = [
  ['Dilnoza', 'a', 18, 0], ['Sardor', 'e', 14, 9], ['Madina', 'a', 25, 0], ['Jasur', 'e', 22, 0], ['Nigora', 'a', 9, 11], ['Otabek', 'e', 30, 6],
  ['Shahnoza', 'a', 32, 7], ['Bekzod', 'e', 8, 13], ['Gulbahor', 'a', 12, 5], ['Ulug‘bek', 'e', 17, 4], ['Zilola', 'a', 21, 4], ['Kamron', 'e', 11, 3], ['Feruza', 'a', 6, 3],
];

const yukla = (src) =>
  new Promise((ok, yoq) => {
    const s = h('script', { src });
    s.onload = ok;
    s.onerror = () => yoq(new Error('Namuna yuklanmadi. Internetni tekshirib, sahifani yangilang'));
    document.head.append(s);
  });

export async function namuna() {
  await yukla('kutubxona/sql-wasm-browser.js');
  const SQL = await window.initSqlJs({ locateFile: () => 'kutubxona/sql-wasm-browser.wasm' });

  let siljish = 0;
  let azolar = new Set();
  const chatlar = new Map(); // tg_id -> xabarlar
  let xabarId = 0;
  const env = {
    DB: d1(new SQL.Database()),
    SAYT: `${location.origin}${location.pathname}`,
    ADMIN: 'boshliq',
    BOT_TOKEN: 'namuna',
    SIR_KALIT: [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join(''),
    SOAT: () => Math.floor(Date.now() / 1000) + siljish,
    async TG(usul, tana) {
      if (usul === 'getMe') return { ok: true, result: { id: 1, is_bot: true, username: 'readup_namuna_bot' } };
      if (usul === 'getWebhookInfo') return { ok: true, result: { url: 'https://namuna/telegram' } };
      if (usul === 'getChatMember') return { ok: true, result: { status: tana.user_id === 1 ? 'administrator' : azolar.has(tana.user_id) ? 'member' : 'left' } };
      const chat = chatlar.get(tana.chat_id) ?? [];
      if (usul === 'sendMessage') chatlar.set(tana.chat_id, [...chat, { id: ++xabarId, matn: tana.text, tugma: tana.reply_markup?.inline_keyboard }]);
      if (usul === 'editMessageText') chatlar.set(tana.chat_id, chat.map((x) => (x.id === tana.message_id ? { ...x, matn: tana.text, tugma: tana.reply_markup?.inline_keyboard } : x)));
      if (usul === 'answerCallbackQuery' && tana.text) xabarcha(tana.text);
      return { ok: true, result: { message_id: xabarId } };
    },
  };

  const sorov = async (yol, sozlash = {}) => server.fetch(new Request(`https://namuna${yol}`, sozlash), env);
  const cron = () => server.scheduled({}, env);
  const botga = async (u) => sorov('/telegram', { method: 'POST', body: JSON.stringify(u), headers: { 'x-telegram-bot-api-secret-token': await webhookSiri(env) } });
  const odam = (id, ism, username) => ({ id, first_name: ism, ...(username ? { username } : {}) });
  const yoz = (u, matn) => botga({ message: { chat: { id: u.id, type: 'private' }, from: u, text: matn } });
  const kodi = async (u) => {
    await yoz(u, '/kod');
    const kod = /<code>(\w+)</.exec(chatlar.get(u.id).pop().matn)[1];
    return (await (await sorov('/api/kirish/kod', { method: 'POST', body: JSON.stringify({ kod }) })).json()).token;
  };
  const post = async (token, yol, tana) => {
    const r = await sorov(yol, { method: 'POST', body: JSON.stringify(tana), headers: { authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (!r.ok) throw new Error(`${yol}: ${j.xato}`);
    return j;
  };

  // ---------- Namuna ma’lumotlari: 26 kunlik mutolaa, haqiqiy qoidalar bilan yoziladi ----------
  await sorov('/sozla');
  const bugun = kunRaqami(Date.now() / 1000);
  const boshi = bugun - 26;
  const qoy = (kun, soat) => (siljish = kunBoshi(kun) + soat * 3600 - Math.floor(Date.now() / 1000));
  qoy(boshi, 9);
  const boshliq = odam(100, 'Administrator', 'boshliq');
  azolar.add(100);
  await yoz(boshliq, '/start');
  const bt = await kodi(boshliq);
  await post(bt, '/api/men', { ism: 'Administrator', jins: 'e' });
  await post(bt, '/api/admin/sozlama', { dost_soni: 0, kanal: '@readup_namuna' });
  await post(bt, '/api/admin/musobaqa', { nom: 'O‘n kunlik sinov', izoh: '', bosh: kunIso(boshi), oxir: kunIso(boshi + 9), muddat: 12 });
  await post(bt, '/api/admin/musobaqa', { nom: 'Qish mutolaasi', izoh: 'Har kuni oz bo‘lsa ham o‘qiymiz. Muhimi, kun uzilmasin.', bosh: kunIso(boshi + 6), oxir: kunIso(bugun + 20), muddat: 12 });
  const a = [];
  for (const [i, [ism, jins, bet, tashlab]] of ODAMLAR.entries()) {
    const u = odam(101 + i, ism);
    azolar.add(u.id);
    await yoz(u, '/start');
    const token = await kodi(u);
    await post(token, '/api/men', { ism, jins });
    a.push({ u, token, jins, bet, tashlab, n: i, joriy: null, oxirgi: 0, k: i + 2 });
  }
  for (let kun = boshi; kun <= bugun; kun++) {
    qoy(kun, 20);
    for (const x of a) {
      const i = kun - boshi;
      if (kun === bugun && (x.n < 2 || x.n % 4 === 3)) continue; // ko‘rayotgan odamning bugungi hisoboti hali yozilmagan
      if (x.n === 0 && i >= 11 && i < 16) {
        await post(x.token, '/api/uzrli', { bor: true });
        continue;
      }
      if (x.tashlab && (i + x.n) % x.tashlab === x.tashlab - 1 && i < 24) continue;
      const k = KITOBLAR[x.k % KITOBLAR.length];
      if (!x.joriy) x.joriy = (await post(x.token, '/api/kitob', { nom: k[0], muallif: k[1], bet: k[2] })).kitob.id;
      const dan = x.oxirgi + 1;
      const gacha = Math.min(k[2], x.oxirgi + Math.max(3, x.bet + (((i + 3) * (x.n + 5)) % 9) - 4));
      await post(x.token, '/api/hisobot', { kitob_id: x.joriy, dan, gacha });
      x.oxirgi = gacha;
      if (gacha >= k[2] - 20) [x.joriy, x.oxirgi, x.k] = [null, 0, x.k + 1];
    }
    if (kun === boshi + 11 || kun === boshi) await cron();
  }
  await post(bt, '/api/admin/yangilik', { matn: '«Qish mutolaasi» davom etyapti. Kechagi hisobotni bugun soat 12:00 gacha yozib qo‘yish mumkin.', kimga: 'hamma' });
  siljish = 0;
  await cron();
  await post(bt, '/api/admin/sozlama', { dost_soni: 1 });
  for (const k of chatlar.keys()) chatlar.set(k, []);

  // ---------- Kim sifatida ko‘rilyapti ----------
  const KIM = { ayol: ['Ayol a’zo (Dilnoza)', a[0].u], erkak: ['Erkak a’zo (Sardor)', a[1].u], admin: ['Administrator', boshliq], yangi: ['Yangi odam (ro‘yxatdan o‘tish)', null] };
  let hozirgi = null;
  let yangiRaqam = 500;
  const n = {
    kirilgan: false,
    fetch: sorov,
    async kim(kalit) {
      hozirgi = kalit;
      let u = KIM[kalit][1];
      if (!u) {
        u = odam(++yangiRaqam, 'Yangi a’zo');
        KIM.yangi[1] = null;
        n.yangi = u;
        await yoz(u, '/start');
        setTimeout(() => azolar.add(u.id), 2500); // «kanalga a’zo bo‘ldi»
      }
      n.u = u;
      kalitQoy(await kodi(u));
      n.kirilgan = true;
    },
    async dostQoshildi() {
      const men = await (await sorov('/api/men', { headers: { authorization: `Bearer ${await kodi(n.u)}` } })).json();
      const d = odam(++yangiRaqam, 'Do‘st');
      azolar.add(d.id);
      await yoz(d, `/start ${men.taklif.havola.split('start=')[1]}`);
      await post(await kodi(d), '/api/men', { ism: 'Do‘stim', jins: 'e' });
      await cron();
    },
    tasma(yurgiz) {
      const s = h('select', { 'aria-label': 'Kim sifatida ko‘rish', onchange: async (e) => (await n.kim(e.target.value), (location.hash = '#/bugun'), yurgiz()) }, !hozirgi && h('option', { value: '' }, 'tanlang'), Object.entries(KIM).map(([k, [nom]]) => h('option', { value: k }, nom)));
      if (hozirgi) s.value = hozirgi;
      return h('div', { class: 'namuna' }, h('div', null, h('span', null, 'Namuna: odamlar va raqamlar o‘ylab topilgan.'), h('label', null, 'Ko‘rinish: ', s), hozirgi ? h('button', { class: 'yozuv-tugma', type: 'button', style: { color: '#fff' }, onclick: () => botOynasi(yurgiz) }, 'Botni sinab ko‘rish') : null));
    },
  };

  // ---------- Bot oynasi: haqiqiy bot javoblarining o‘zi ----------
  const BUYRUQ = ['/start', '/stat', '/musobaqa', '/taklif', '/eslatma', '/yordam'];
  function matnga(xom) {
    const el = h('span');
    const d = new DOMParser().parseFromString(xom, 'text/html').body;
    for (const x of d.childNodes) el.append(x.nodeType === 3 ? x.textContent : h(x.nodeName === 'B' ? 'b' : 'code', null, x.textContent));
    return el;
  }
  function botOynasi(yurgiz) {
    const joy = h('div', { class: 'bot-oyna' });
    const u = n.u;
    const chiz = () => {
      const r = chatlar.get(u.id) ?? [];
      joy.replaceChildren(
        ...(r.length
          ? r.map((x) =>
              h('div', { class: `pufak${x.men ? ' men' : ''}` }, x.men ? x.matn : matnga(x.matn), x.tugma ? h('div', { class: 'tugmalar' }, x.tugma.flat().map((b) => h('button', { class: 'tugma bosh kichkina', type: 'button', onclick: () => bos(x, b) }, b.text))) : null),
            )
          : [h('p', { class: 'xira' }, 'Pastdagi buyruqlardan birini bosing.')]),
      );
      joy.scrollTop = joy.scrollHeight;
    };
    const bos = async (x, b) => {
      if (b.web_app) {
        yop();
        location.hash = new URL(b.web_app.url).hash || '#/bugun';
        return yurgiz();
      }
      if (b.url) return xabarcha('Haqiqiy botda bu tugma havolani ochadi');
      await botga({ callback_query: { id: '1', from: u, data: b.callback_data, message: { message_id: x.id, chat: { id: u.id, type: 'private' } } } });
      chiz();
    };
    const yop = oyna(
      'Telegram bot',
      joy,
      h('div', { class: 'tugmalar' }, BUYRUQ.map((b) => h('button', { class: 'tugma bosh kichkina', type: 'button', onclick: async () => (chatlar.set(u.id, [...(chatlar.get(u.id) ?? []), { men: true, matn: b }]), await yoz(u, b), chiz()) }, b))),
    );
    chiz();
  }
  return n;
}
