// READUP qoidalarining avtomatik sinovi: node --test sinov/
// Har bir sinov haqiqiy server kodini xotiradagi bazada ishlatadi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { muhit, SAYT } from './muhit.js';
import { natija, uzluksiz } from '../server/src/ball.js';
import { birlashtir } from '../server/src/api.js';
import { isoKun, kunIso, kunRaqami, kunTop, muddat, sana, soatRaqami } from '../server/src/vaqt.js';
import { kitobKaliti } from '../server/src/yordamchi.js';

const teng = assert.deepEqual;
const ok = (r) => {
  assert.equal(r.status, 200, JSON.stringify(r.tana));
  return r.tana;
};
const xato = (r, status, matn) => {
  assert.equal(r.status, status, JSON.stringify(r.tana));
  if (matn) assert.match(r.tana.xato, matn);
};

// ---------- Vaqt ----------

test('kun Toshkent vaqtida almashadi, UTC bo‘yicha emas', () => {
  const k = kunTop(2027, 1, 4);
  const utc = (s) => Date.parse(s) / 1000;
  assert.equal(kunRaqami(utc('2027-01-03T18:59:59Z')), k - 1); // Toshkentda 23:59:59
  assert.equal(kunRaqami(utc('2027-01-03T19:00:00Z')), k); // Toshkentda 00:00
  assert.equal(soatRaqami(utc('2027-01-03T19:00:00Z')), 0);
  assert.equal(soatRaqami(utc('2027-01-04T16:30:00Z')), 21);
  assert.equal(muddat(k, 12), utc('2027-01-05T07:00:00Z')); // ertasi 12:00
  assert.equal(muddat(k, 0), utc('2027-01-04T19:00:00Z')); // yarim tun
  teng(sana(k), { yil: 2027, oy: 1, kun: 4, hafta: 0 }); // dushanba
  assert.equal(isoKun('2027-02-29'), null);
  assert.equal(kunIso(isoKun('2028-02-29')), '2028-02-29');
});

// ---------- Ball qoidasi ----------

test('ball: hisobotli kun 1, uzrli kun 1, ikkalasi bir kunda bo‘lsa ham 1', () => {
  const k = [{ kun: 10, bet: 5 }, { kun: 11, bet: 50 }, { kun: 13, bet: 20 }];
  teng(natija(k, new Set(), 10, 20), { ball: 3, ortacha: 25 });
  teng(natija(k, new Set([12, 13]), 10, 20), { ball: 4, ortacha: 25 });
  teng(natija(k, new Set([9, 21]), 11, 20), { ball: 2, ortacha: 35 }); // oraliqdan tashqarisi sanalmaydi
  teng(natija([], new Set([10]), 10, 20), { ball: 1, ortacha: 0 });
});

test('uzluksizlik: bugun hali yozilmagan bo‘lsa uzilmaydi, kecha yozilmagan bo‘lsa uziladi', () => {
  assert.equal(uzluksiz(new Set([8, 9, 10]), new Set(), 10), 3);
  assert.equal(uzluksiz(new Set([8, 9]), new Set(), 10), 2);
  assert.equal(uzluksiz(new Set([7, 8]), new Set(), 10), 0);
  assert.equal(uzluksiz(new Set([7, 10]), new Set([8, 9]), 10), 4);
});

test('oraliqlar birlashadi', () => {
  teng(birlashtir([[20, 50], [1, 30], [60, 70], [51, 55]]), [[1, 55], [60, 70]]);
});

test('kitob nomi: apostrof, katta harf va belgilar farqi bitta kitob', () => {
  const k = kitobKaliti('O‘tkan kunlar');
  for (const n of ["O'tkan  Kunlar", 'Oʻtkan kunlar!', '«OTKAN KUNLAR»']) assert.equal(kitobKaliti(n), k);
  assert.notEqual(kitobKaliti('Ўткан кунлар'), k);
  assert.notEqual(kitobKaliti('O‘tkan kunlar 2'), k);
});

// ---------- 2-band: takroriy sahifalar ----------

test('takroriy betlar qayta hisoblanmaydi: 1–30 va 20–50 = 50 bet', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const k = await a.kitob('O‘tkan kunlar', 384);
  teng(ok(await a.hisobot(k, 1, 30)).yangi, 30);
  const r = ok(await a.hisobot(k, 20, 50));
  teng([r.yangi, r.takror, r.kunlik], [20, 11, 50]);
  xato(await a.hisobot(k, 5, 45), 409, /avval hisoblangan/);
  const b = await a.ol('/api/bugun');
  assert.equal(b.kunlar[0].bet, 50);
  teng(b.kitoblar[0].oraliq, [[1, 50]]);
  // Keyingi kunlarda ham, keyingi yilda ham o‘sha betlar qayta sanalmaydi
  m.vaqtQoy([2028, 3, 1]);
  a.token = await m.kir(10); // sessiya 180 kunda eskiradi
  xato(await a.hisobot(k, 1, 50), 409);
  assert.equal(ok(await a.hisobot(k, 40, 60)).yangi, 10);
});

test('kitobni boshqacharoq yozib, betlarni ikki marta sanatib bo‘lmaydi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const k1 = await a.kitob('O‘tkan kunlar', 384);
  const r = ok(await a.yubor('/api/kitob', { nom: "o'tkan kunlar!" }));
  assert.equal(r.kitob.id, k1);
  assert.equal(r.avvaldan, true);
});

test('bir vaqtda ikki joydan yuborilgan bir xil hisobot bir marta sanaladi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const k = await a.kitob('Mehrobdan chayon', 300);
  const r = await Promise.all([a.hisobot(k, 1, 25), a.hisobot(k, 1, 25), a.hisobot(k, 1, 25)]);
  teng(r.map((x) => x.status).sort(), [200, 409, 409]);
  assert.equal((await a.ol('/api/statistika')).jami.bet, 25);
});

test('hisobot o‘chirilsa, qolganlari qaytadan to‘g‘ri sanaladi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const k = await a.kitob('Kecha va kunduz', 300);
  const b = ok(await a.hisobot(k, 1, 30));
  ok(await a.hisobot(k, 20, 50)); // 20 yangi
  ok(await a.hisobot(k, 45, 60)); // 10 yangi
  ok(await a.ochir(`/api/hisobot/${b.id}`));
  const s = await a.ol('/api/statistika');
  assert.equal(s.jami.bet, 41); // 20–60
  teng(s.kitoblar[0].oraliq, [[20, 60]]);
  // Tasodifiy ketma-ketlikda ham yig‘indi har doim birlashma uzunligiga teng
  let urug = 7;
  const tas = (n) => (urug = (urug * 16807) % 2147483647) % n;
  const a2 = await m.azo(11, 'Zarina', 'a');
  const k2 = await a2.kitob('Sinov', 400);
  const bor = [];
  for (let i = 0; i < 60; i++) {
    if (bor.length && tas(4) === 0) {
      const [q] = bor.splice(tas(bor.length), 1);
      ok(await a2.ochir(`/api/hisobot/${q.id}`));
    } else {
      const dan = 1 + tas(380);
      const r = await a2.hisobot(k2, dan, Math.min(400, dan + tas(25)));
      if (r.status === 200) bor.push({ id: r.tana.id });
    }
    const q = m.env.DB.xom.prepare('SELECT dan, gacha, yangi FROM hisobotlar WHERE azo_id = ?').all(a2.bazaId);
    const betlar = new Set(q.flatMap((x) => Array.from({ length: x.gacha - x.dan + 1 }, (_, j) => x.dan + j)));
    assert.equal(q.reduce((s, x) => s + x.yangi, 0), betlar.size, `${i}-qadam`);
  }
});

test('noto‘g‘ri raqamlar qabul qilinmaydi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const b = await m.azo(11, 'Zarina', 'a');
  const k = await a.kitob('O‘tkan kunlar', 384);
  xato(await a.hisobot(k, 30, 20), 400, /kichik bo‘lmasin/);
  xato(await a.hisobot(k, 0, 20), 400);
  xato(await a.hisobot(k, 1.5, 20), 400);
  xato(await a.hisobot(k, 'a', 20), 400);
  xato(await a.hisobot(k, 380, 390), 400, /384 bet bor/);
  xato(await b.hisobot(k, 1, 5), 404); // birovning kitobi
  const katta = await a.kitob('Katta kitob', 3000);
  xato(await a.hisobot(katta, 1, 1500), 400, /1000 betdan/);
  xato(await a.hisobot(k, 1, 5, kunTop(2027, 1, 5)), 400, /kelmagan/);
  xato(await a.hisobot(k, 1, 5, kunTop(2027, 1, 2)), 400, /muddati tugagan/);
  xato(await a.yubor('/api/kitob', { nom: '!!!' }), 400, /nomini yozing/);
  xato(await a.yubor(`/api/kitob/${k}`, { bet: 0 }), 400);
  ok(await a.hisobot(k, 1, 100));
  xato(await a.yubor(`/api/kitob/${k}`, { bet: 90 }), 400, /100-betigacha/);
});

// ---------- 1-band: statistika hisobotlardan hisoblanadi ----------

test('kunlik, oylik va yillik statistika haqiqiy hisobotlardan chiqadi', async () => {
  const m = muhit({ sana: [2026, 12, 30] });
  await m.tayyorla();
  const a = await m.azo(10, 'Sardor', 'e');
  const k = await a.kitob('Yulduzli tunlar', 480);
  ok(await a.hisobot(k, 1, 10));
  m.vaqtQoy([2026, 12, 31]);
  ok(await a.hisobot(k, 11, 25));
  m.vaqtQoy([2027, 1, 1], 9);
  ok(await a.hisobot(k, 26, 30, kunTop(2026, 12, 31))); // kecha uchun, muddat ichida
  ok(await a.hisobot(k, 31, 50));
  m.vaqtQoy([2027, 2, 3]);
  ok(await a.hisobot(k, 51, 57));
  const s = await a.ol('/api/statistika');
  teng(s.yillik, [{ yil: 2026, bet: 30, kun: 2 }, { yil: 2027, bet: 27, kun: 2 }]);
  teng(s.oylik.slice(0, 3), [{ oy: 1, bet: 20, kun: 1 }, { oy: 2, bet: 7, kun: 1 }, { oy: 3, bet: 0, kun: 0 }]);
  teng(s.jami, { bet: 57, kun: 4 });
  assert.equal(s.kunlik.length, 30);
  assert.equal(s.kunlik.at(-1).bet, 7);
  const e = await a.ol('/api/statistika?yil=2026');
  teng(e.oylik[11], { oy: 12, bet: 30, kun: 2 });
});

test('hisobot muddati: kechagi kun ertasi 12:00 da yopiladi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Sardor', 'e');
  const k = await a.kitob('Kitob', 300);
  const kecha = kunTop(2027, 1, 4);
  m.vaqtQoy([2027, 1, 5], 12, 0);
  ok(await a.hisobot(k, 1, 5, kecha));
  m.vaqtQoy([2027, 1, 5], 12, 1);
  xato(await a.hisobot(k, 6, 9, kecha), 400, /muddati tugagan/);
  assert.equal((await a.ol('/api/bugun')).kunlar.length, 1);
});

// ---------- Musobaqa ----------

const musobaqa = (q = {}) => ({ nom: 'Qish mutolaasi', izoh: '', bosh: '2027-01-04', oxir: '2027-01-10', muddat: 12, ...q });

test('musobaqa: ball kunlar bo‘yicha, teng bo‘lsa o‘rtacha bet hal qiladi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa()));
  const [a, b, c] = [await m.azo(10, 'Ali', 'e'), await m.azo(11, 'Bek', 'e'), await m.azo(12, 'Chori', 'e')];
  const k = new Map();
  for (const x of [a, b, c]) k.set(x, await x.kitob('Kitob', 2000));
  // Ali 2 kun ozdan, Bek 2 kun ko‘pdan, Chori 1 kunda juda ko‘p
  ok(await a.hisobot(k.get(a), 1, 5));
  ok(await b.hisobot(k.get(b), 1, 40));
  ok(await c.hisobot(k.get(c), 1, 900));
  m.surish(1);
  ok(await a.hisobot(k.get(a), 6, 8));
  ok(await b.hisobot(k.get(b), 41, 60));
  const r = (await a.ol(`/api/musobaqa/${id}`)).reyting;
  teng(r.qatorlar, [
    { orin: 1, ism: 'Bek', ball: 2 },
    { orin: 2, ism: 'Ali', ball: 2, men: true },
    { orin: 3, ism: 'Chori', ball: 1 },
  ]);
});

test('musobaqa muddati administrator belgilagan soatda tugaydi, kundalikda esa qoladi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ muddat: 6 })));
  const a = await m.azo(10, 'Ali', 'e');
  const k = await a.kitob('Kitob', 300);
  m.vaqtQoy([2027, 1, 5], 10); // kechagi kun uchun musobaqa muddati 06:00 da o‘tgan, umumiy muddat 12:00
  const r = ok(await a.hisobot(k, 1, 10, kunTop(2027, 1, 4)));
  teng(r.kech, ['Qish mutolaasi']);
  assert.equal((await a.ol(`/api/musobaqa/${id}`)).reyting.men, null);
  const yil = (await a.ol('/api/musobaqalar')).faol.find((x) => x.tur === 'yil');
  assert.equal(yil, undefined); // yillik reytingni cron ochadi
  await m.cron();
  const y2 = (await a.ol('/api/musobaqalar')).faol.find((x) => x.tur === 'yil');
  assert.equal(y2.ball, 1);
  ok(await a.hisobot(k, 11, 20));
  assert.equal((await a.ol(`/api/musobaqa/${id}`)).reyting.men.ball, 1);
});

test('musobaqa o‘rtasida ochilsa yoki sanasi o‘zgarsa, ball hisobotlardan qayta sanaladi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const a = await m.azo(10, 'Ali', 'e');
  const k = await a.kitob('Kitob', 300);
  for (let i = 0; i < 4; i++) {
    ok(await a.hisobot(k, i * 10 + 1, i * 10 + 10));
    m.surish(1);
  }
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa()));
  const ball = async () => (await a.ol(`/api/musobaqa/${id}`)).reyting.men?.ball ?? 0;
  assert.equal(await ball(), 4);
  ok(await bosh.yubor(`/api/admin/musobaqa/${id}`, musobaqa({ bosh: '2027-01-06' })));
  assert.equal(await ball(), 2);
});

test('musobaqa tugagach natija arxivda qoladi va xabar boradi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ oxir: '2027-01-05' })));
  const a = await m.azo(10, 'Ali', 'e');
  const k = await a.kitob('Kitob', 300);
  ok(await a.hisobot(k, 1, 10));
  m.vaqtQoy([2027, 1, 6], 11, 59);
  await m.cron();
  assert.equal((await a.ol('/api/musobaqalar')).arxiv.length, 0); // oxirgi kun muddati hali tugamagan
  m.vaqtQoy([2027, 1, 6], 12, 1);
  m.xabarlar.length = 0;
  await m.cron();
  const r = await a.ol('/api/musobaqalar');
  assert.equal(r.arxiv[0].nom, 'Qish mutolaasi');
  assert.equal(r.arxiv[0].ball, 1);
  await m.cron();
  assert.ok(m.xabarlar.some((x) => x.chat_id === 10 && /1-o‘rin, 1 ball/.test(x.text)));
  // Keyingi hisobot arxivni o‘zgartirmaydi
  ok(await a.hisobot(k, 11, 20));
  assert.equal((await a.ol(`/api/musobaqa/${id}`)).reyting.men.ball, 1);
  // Administrator arxivni boshqaradi: yashiradi, nomini o‘zgartiradi, sanasini o‘zgartirolmaydi, o‘chiradi
  ok(await bosh.yubor(`/api/admin/musobaqa/${id}`, { yashirin: true }));
  assert.equal((await a.ol('/api/musobaqalar')).arxiv.length, 0);
  xato(await m.sorov('GET', `/api/musobaqa/${id}`, null, a.token), 404);
  ok(await bosh.yubor(`/api/admin/musobaqa/${id}`, { yashirin: false }));
  ok(await bosh.yubor(`/api/admin/musobaqa/${id}`, musobaqa({ nom: 'Yanvar sinovi', oxir: '2027-01-05' })));
  xato(await bosh.yubor(`/api/admin/musobaqa/${id}`, musobaqa({ oxir: '2027-02-05' })), 400, /sanalarini/);
  ok(await bosh.ochir(`/api/admin/musobaqa/${id}`));
  assert.equal((await a.ol('/api/musobaqalar')).arxiv.length, 0);
});

// ---------- 3-band: reyting ajratilishi ----------

test('erkaklar va ayollar reytingi to‘liq alohida', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa()));
  const e = await m.azo(10, 'Ali', 'e');
  const a = await m.azo(11, 'Dilnoza', 'a');
  for (const x of [e, a]) ok(await x.hisobot(await x.kitob('Kitob', 300), 1, 10));
  const er = await e.ol(`/api/musobaqa/${id}?jins=a`); // so‘rasa ham o‘z ro‘yxati keladi
  const ay = await a.ol(`/api/musobaqa/${id}?jins=e`);
  teng(er.reyting.qatorlar.map((q) => q.ism), ['Ali']);
  teng(ay.reyting.qatorlar.map((q) => q.ism), ['Dilnoza']);
  teng((await bosh.ol(`/api/musobaqa/${id}?jins=a`)).reyting.qatorlar.map((q) => q.ism), ['Dilnoza']);
  teng((await bosh.ol(`/api/musobaqa/${id}?jins=e`)).reyting.qatorlar.map((q) => q.ism), ['Ali']);
});

// ---------- 4-band: uzrli kun maxfiyligi ----------

test('uzrli kun: ball va uzluksizlik saqlanadi, erkaklarda yo‘q, oyiga chegarasi bor', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ oxir: '2027-01-31' })));
  const e = await m.azo(10, 'Ali', 'e');
  const a = await m.azo(11, 'Dilnoza', 'a');
  xato(await e.yubor('/api/uzrli', { bor: true }), 404);
  assert.equal('uzrli' in (await e.ol('/api/bugun')).kunlar[0], false);
  ok(await a.hisobot(await a.kitob('Kitob', 300), 1, 10));
  for (let i = 0; i < 10; i++) {
    m.surish(1);
    ok(await a.yubor('/api/uzrli', { bor: true }));
  }
  let b = await a.ol('/api/bugun');
  assert.equal(b.uzluksiz, 11);
  assert.equal(b.uzrli_qoldi, 0);
  assert.equal((await a.ol(`/api/musobaqa/${id}`)).reyting.men.ball, 11);
  m.surish(1);
  xato(await a.yubor('/api/uzrli', { bor: true }), 400, /10 kungacha/);
  m.surish(-1);
  ok(await a.yubor('/api/uzrli', { bor: false }));
  b = await a.ol('/api/bugun');
  assert.equal(b.uzluksiz, 10);
  assert.equal(b.kunlar[0].uzrli, false);
  assert.equal((await a.ol(`/api/musobaqa/${id}`)).reyting.men.ball, 10);
});

test('uzrli kun tashqaridan bilinmaydi: ikki xil holatda boshqalar va administrator bir xil javob oladi', async () => {
  // Bir xil ikki muhit. Birida Dilnoza 3 kun uzrli, ikkinchisida o‘sha kunlari odatdagidek o‘qigan.
  const kuzatuv = async (uzrli) => {
    const m = muhit();
    const bosh = await m.tayyorla();
    const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ oxir: '2027-01-20' })));
    const d = await m.azo(10, 'Dilnoza', 'a');
    const z = await m.azo(11, 'Zarina', 'a');
    const e = await m.azo(12, 'Ali', 'e');
    const [kd, kz] = [await d.kitob('Kitob', 900), await z.kitob('Kitob', 900)];
    const javoblar = [];
    for (let kun = 0; kun < 8; kun++) {
      if (uzrli && kun >= 3 && kun < 6) ok(await d.yubor('/api/uzrli', { bor: true }));
      else ok(await d.hisobot(kd, kun * 10 + 1, kun * 10 + 10));
      if (kun !== 4) ok(await z.hisobot(kz, kun * 12 + 1, kun * 12 + 12));
      await m.cron();
      // Boshqa ayol, erkak va administrator har kuni hamma joyni ko‘radi
      for (const [kim, a] of [['zarina', z], ['ali', e], ['admin', bosh]])
        for (const yol of ['/api/men', '/api/bugun', '/api/statistika', '/api/musobaqalar', `/api/musobaqa/${id}`, `/api/musobaqa/${id}?jins=a`])
          javoblar.push([kun, kim, yol, await a.ol(yol)]);
      for (const yol of ['azolar', 'azolar?jins=a', 'musobaqalar', 'yangiliklar', 'sozlama', 'holat'])
        javoblar.push([kun, 'admin', yol, await bosh.ol(`/api/admin/${yol}`)]);
      m.surish(1);
    }
    const botXabar = m.xabarlar.filter((x) => x.chat_id !== 10 && !/kod/.test(x.text ?? ''));
    return { javoblar, botXabar: botXabar.map(({ chat_id, text }) => [chat_id, text]), m, d };
  };
  const [A, B] = [await kuzatuv(true), await kuzatuv(false)];
  // Taklif kodi tasodifiy; yozuvning tartib raqami esa platformadagi jami hisobotlar soniga bog‘liq, odamga emas
  const tozala = (x) => JSON.stringify(x).replace(/d_[A-Z0-9]{8}/g, 'd_KOD').replace(/"yozuvlar":\[\{"id":\d+/g, '"yozuvlar":[{"id":0');
  assert.equal(A.javoblar.length, B.javoblar.length);
  for (let i = 0; i < A.javoblar.length; i++) assert.equal(tozala(A.javoblar[i]), tozala(B.javoblar[i]));
  teng(A.botXabar, B.botXabar);

  // Platforma bo‘yicha umumiy jamlanma (kim ekani ko‘rinmaydi) ikki holatda farq qilishi tabiiy, lekin unda ism yo‘q
  const u = await (async () => JSON.stringify(ok(await A.m.sorov('GET', '/api/admin/umumiy', null, (await A.m.kir(1, { username: 'Boshliq' }))))))();
  assert.equal(/Dilnoza|uzrli/i.test(u), false);

  // Javoblarning hech birida «uzrli» so‘zi yo‘q (o‘zining sahifasidan tashqari)
  for (const [, kim, , j] of A.javoblar) if (kim !== 'zarina' && kim !== 'admin') assert.equal(/uzrli/i.test(JSON.stringify(j)), false);

  // Bazada ham ochiq yotmaydi: har bir ayol va erkakda bir xil uzunlikdagi shifrlangan yozuv
  const q = A.m.env.DB.xom.prepare('SELECT ism, length(sir) AS n, sir FROM azolar WHERE royxat_vaqti IS NOT NULL').all();
  assert.equal(new Set(q.map((x) => x.n)).size, 1);
  const jadvallar = A.m.env.DB.xom.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND sql LIKE '%uzrli%'`).all();
  assert.equal(jadvallar.length, 0);
});

test('uzrli kunda eslatma kelmaydi, hisobot yozganga ham kelmaydi', async () => {
  const m = muhit();
  await m.tayyorla();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const b = await m.azo(11, 'Zarina', 'a');
  const c = await m.azo(12, 'Gulnora', 'a');
  ok(await a.yubor('/api/uzrli', { bor: true }));
  ok(await b.hisobot(await b.kitob('Kitob', 300), 1, 3));
  m.vaqtQoy([2027, 1, 4], 21, 5);
  m.xabarlar.length = 0;
  await m.cron();
  await m.cron();
  await m.cron();
  const kimga = m.xabarlar.filter((x) => /hali yozilmagan/.test(x.text ?? '')).map((x) => x.chat_id);
  teng(kimga.sort((x, y) => x - y), [1, 12]); // administrator va Gulnora, har biriga bir marta
  ok(await c.yubor('/api/men', { eslatma_soat: null }));
});

// ---------- 5-band: taklif va do‘stlar soni ----------

test('taklif: 1 ta do‘st qo‘shilishi bilan hisob ochiladi, do‘stning o‘zi do‘st chaqirishi kutilmaydi', async () => {
  const m = muhit();
  await m.tayyorla({ dost: 1 });
  const a = await m.azo(10, 'Ali', 'e');
  assert.equal(a.holat.qadam, 'dost');
  xato(await m.sorov('GET', '/api/bugun', null, a.token), 403, /do‘stingiz/);
  const kod = a.holat.taklif.havola.split('start=')[1];
  m.xabarlar.length = 0;
  await m.yoz(11, `/start ${kod}`);
  assert.equal((await a.ol('/api/men')).taklif.soni, 0); // hali ro‘yxatdan o‘tmadi
  const t = await m.kir(11);
  ok(await m.sorov('POST', '/api/men', { ism: 'Bek', jins: 'e' }, t));
  const men = await a.ol('/api/men');
  teng([men.qadam, men.taklif.soni], ['tayyor', 1]);
  assert.equal((await m.sorov('GET', '/api/men', null, t)).tana.qadam, 'dost'); // Bekning o‘ziga ham do‘st kerak
  await m.cron();
  assert.ok(m.xabarlar.some((x) => x.chat_id === 10 && /endi hisobot yozishingiz mumkin/.test(x.text)));
});

test('taklif: ikki kishi bir-birini taklif qilib, yoki o‘zini o‘zi taklif qilib o‘tolmaydi', async () => {
  const m = muhit();
  await m.tayyorla({ dost: 1 });
  const a = await m.azo(10, 'Ali', 'e');
  const kodA = a.holat.taklif.havola.split('start=')[1];
  await m.yoz(10, `/start ${kodA}`); // o‘zi
  assert.equal((await a.ol('/api/men')).taklif.soni, 0);
  await m.yoz(11, `/start ${kodA}`);
  const t = await m.kir(11);
  const bek = ok(await m.sorov('POST', '/api/men', { ism: 'Bek', jins: 'e' }, t));
  await m.yoz(10, `/start ${bek.taklif.havola.split('start=')[1]}`); // Ali avvaldan bor, Bekka yozilmaydi
  assert.equal((await m.sorov('GET', '/api/men', null, t)).tana.taklif.soni, 0);
});

test('taklif: shart soni bitta sozlama, sayt ham bot ham o‘shani o‘qiydi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla({ dost: 3 });
  const a = await m.azo(10, 'Ali', 'e');
  assert.equal(a.holat.taklif.kerak, 3);
  await m.yoz(10, '/start');
  assert.match(m.xabarlar.at(-1).text, /3 ta do‘st/);
  ok(await bosh.yubor('/api/admin/sozlama', { dost_soni: 1 }));
  assert.equal((await a.ol('/api/men')).taklif.kerak, 1);
  await m.yoz(10, '/start');
  assert.match(m.xabarlar.at(-1).text, /1 ta do‘st/);
  ok(await bosh.yubor('/api/admin/sozlama', { dost_soni: 0 }));
  assert.equal((await a.ol('/api/men')).qadam, 'tayyor');
  xato(await bosh.yubor('/api/admin/sozlama', { dost_soni: 50 }), 400);
});

// ---------- Kanal a’zoligi ----------

test('kanal: a’zo bo‘lmagan o‘tolmaydi, chiqib ketsa qayta so‘raladi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  ok(await bosh.yubor('/api/admin/sozlama', { kanal: 'https://t.me/sinov_kanali' }));
  assert.equal((await bosh.ol('/api/admin/sozlama')).kanal, '@sinov_kanali');
  await m.yoz(10, '/start');
  assert.match(m.xabarlar.at(-1).text, /kanaliga a’zo bo‘ling/);
  const t = await m.kir(10);
  xato(await m.sorov('POST', '/api/men', { ism: 'Ali', jins: 'e' }, t), 403, /kanalga a’zo/);
  await m.bos(10, 'kanal');
  assert.match(m.xabarlar.at(-1).text, /hali kanalga a’zo emassiz/);
  m.kanal.set(10, 'member');
  await m.bos(10, 'kanal');
  ok(await m.sorov('POST', '/api/men', { ism: 'Ali', jins: 'e' }, t));
  ok(await m.sorov('GET', '/api/bugun', null, t));
  m.kanal.set(10, 'left');
  ok(await m.sorov('GET', '/api/bugun', null, t)); // kuniga bir marta tekshiriladi
  m.surish(1, 1);
  const r = await m.sorov('GET', '/api/bugun', null, t);
  xato(r, 403);
  assert.equal(r.tana.kod, 'kanal');
  m.kanal.set(10, 'member');
  ok(await m.sorov('POST', '/api/men/kanal', {}, t));
  ok(await m.sorov('GET', '/api/bugun', null, t));
});

test('kanal: bot administrator bo‘lmasa, administratorga aytiladi va eski a’zolar chiqarilmaydi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  ok(await bosh.yubor('/api/admin/sozlama', { kanal: '@sinov_kanali' }));
  m.kanal.set(10, 'member');
  const a = await m.azo(10, 'Ali', 'e');
  await a.ol('/api/bugun');
  m.botKanaldanChiqdi();
  m.surish(2);
  await a.ol('/api/bugun');
  const h = (await bosh.ol('/api/admin/holat')).holat.find((x) => x.nom === 'Kanal');
  assert.equal(h.ok, false);
  assert.match(h.matn, /administrator emas/);
  await m.yoz(20, '/start');
  const t = await m.kir(20);
  const r = await m.sorov('POST', '/api/men', { ism: 'Yangi', jins: 'e' }, t);
  xato(r, 503, /tekshirib bo‘lmadi/);
});

// ---------- 6-band: bot va sayt bitta bazada ----------

test('bot va sayt bitta baza: saytda yozilgani botda darrov ko‘rinadi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  ok(await bosh.yubor('/api/admin/musobaqa', musobaqa()));
  const a = await m.azo(10, 'Ali', 'e');
  ok(await a.hisobot(await a.kitob('Kitob', 300), 1, 17));
  await m.yoz(10, '/stat');
  assert.match(m.xabarlar.at(-1).text, /Bugun: 17 bet/);
  assert.match(m.xabarlar.at(-1).text, /Yanvar: 17 bet, 1 kun/);
  await m.yoz(10, '/musobaqa');
  assert.match(m.xabarlar.at(-1).text, /O‘rningiz: 1 \(1 kishidan\), 1 ball/);
  // Botda o‘zgartirilgan eslatma saytda ko‘rinadi
  await m.bos(10, 'soat:7');
  assert.equal((await a.ol('/api/men')).eslatma_soat, 7);
  await m.bos(10, 'soat:yoq');
  assert.equal((await a.ol('/api/men')).eslatma_soat, null);
});

test('kirish: bot bergan kod bir marta yaraydi, 10 daqiqada eskiradi, taxmin qilish cheklangan', async () => {
  const m = muhit();
  await m.tayyorla();
  await m.azo(10, 'Ali', 'e');
  const kodOl = async () => {
    await m.yoz(10, '/kod');
    return /<code>([A-Z0-9]{6})<\/code>/.exec(m.xabarlar.at(-1).text)[1];
  };
  const kod = await kodOl();
  assert.ok(m.xabarlar.at(-1).reply_markup.inline_keyboard[0][0].url.startsWith(`${SAYT}#kod=`));
  const t = ok(await m.sorov('POST', '/api/kirish/kod', { kod: ` ${kod.toLowerCase().slice(0, 3)} ${kod.slice(3)}` })).token;
  assert.equal(ok(await m.sorov('GET', '/api/men', null, t)).ism, 'Ali');
  xato(await m.sorov('POST', '/api/kirish/kod', { kod }), 400, /eskirgan/);
  const k2 = await kodOl();
  const k3 = await kodOl();
  xato(await m.sorov('POST', '/api/kirish/kod', { kod: k2 }), 400); // yangisi eskisini bekor qiladi
  m.surish(0, 1);
  xato(await m.sorov('POST', '/api/kirish/kod', { kod: k3 }), 400);
  for (let i = 0; i < 12; i++) await m.sorov('POST', '/api/kirish/kod', { kod: 'AAAAAA' });
  const k4 = await kodOl();
  xato(await m.sorov('POST', '/api/kirish/kod', { kod: k4 }), 429);
  m.surish(0, 1);
  xato(await m.sorov('POST', '/api/kirish/kod', { kod: k4 }), 400); // endi eskirgan
  ok(await m.sorov('POST', '/api/kirish/kod', { kod: await kodOl() }));
  ok(await m.sorov('POST', '/api/chiqish', {}, t));
  xato(await m.sorov('GET', '/api/men', null, t), 401);
});

test('kirish: soxta Telegram ma’lumoti o‘tmaydi', async () => {
  const m = muhit();
  await m.tayyorla();
  const yubor = (initData) => m.sorov('POST', '/api/kirish/telegram', { initData });
  xato(await yubor(m.initData(1, { username: 'Boshliq' }, '999:BOSHQA')), 401);
  const togri = m.initData(10);
  xato(await yubor(togri.replace('Odam10', 'Odam11')), 401);
  m.surish(1, 1);
  xato(await yubor(togri), 401); // bir kundan eski
  xato(await yubor(''), 401);
  xato(await m.sorov('POST', '/telegram', { message: {} }, null, { 'x-telegram-bot-api-secret-token': 'x' }), 403);
  xato(await m.sorov('GET', '/api/men', null, 'f'.repeat(64)), 401);
});

// ---------- 7-band: administrator ----------

test('administrator bo‘limi begonalarga yopiq, birinchi administrator faqat sozlamadagi nom egasi', async () => {
  const m = muhit();
  await m.sorov('POST', '/sozla');
  const a = await m.azo(10, 'Ali', 'e');
  for (const yol of ['umumiy', 'azolar', 'musobaqalar', 'yangiliklar', 'sozlama', 'holat'])
    xato(await m.sorov('GET', `/api/admin/${yol}`, null, a.token), 403);
  const bosh = await m.tayyorla();
  for (const yol of ['umumiy', 'azolar', 'musobaqalar', 'yangiliklar', 'sozlama', 'holat'])
    xato(await m.sorov('GET', `/api/admin/${yol}`, null, a.token), 404);
  xato(await a.yubor('/api/admin/musobaqa', musobaqa()), 404);
  xato(await a.yubor(`/api/admin/azo/${bosh.bazaId}`, { blok: true }), 404);
  // O‘sha nomni keyin olgan boshqa odam administrator bo‘lib qolmaydi
  await m.azo(66, 'Soxta', 'e', { username: 'boshliq' });
  assert.equal((await m.sorov('GET', '/api/men', null, await m.kir(66, { username: 'boshliq' }))).tana.admin, false);
});

test('administrator: ro‘yxat, qidirish, to‘xtatish, jinsni tuzatish, qo‘lda ochish, yangi administrator', async () => {
  const m = muhit();
  const bosh = await m.tayyorla({ dost: 1 });
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa()));
  const a = await m.azo(10, 'Ali', 'e', { username: 'ali_uz' });
  const d = await m.azo(11, 'Dilnoza', 'a');
  assert.equal(a.holat.qadam, 'dost');
  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { ozod: true }));
  ok(await bosh.yubor(`/api/admin/azo/${d.bazaId}`, { ozod: true }));
  ok(await a.hisobot(await a.kitob('Kitob', 300), 1, 10));
  ok(await d.hisobot(await d.kitob('Kitob', 300), 1, 20));

  let r = await bosh.ol('/api/admin/azolar?q=ali_');
  teng(r.azolar.map((x) => [x.ism, x.bet]), [['Ali', 10]]);
  r = await bosh.ol('/api/admin/azolar?jins=a');
  teng(r.azolar.map((x) => [x.ism, x.bet]), [['Dilnoza', 0]]); // joriy oy ayollarda ko‘rsatilmaydi
  assert.equal(JSON.stringify(r).includes('sir'), false);
  m.vaqtQoy([2027, 2, 1]);
  assert.equal((await bosh.ol('/api/admin/azolar?jins=a')).azolar[0].bet, 20);
  m.vaqtQoy([2027, 1, 4]);

  const ism = async (j) => (await bosh.ol(`/api/musobaqa/${id}?jins=${j}`)).reyting.qatorlar.map((q) => q.ism);
  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { jins: 'a' }));
  teng([await ism('e'), (await ism('a')).sort()], [[], ['Ali', 'Dilnoza']]);
  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { jins: 'e' }));
  teng(await ism('e'), ['Ali']);

  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { blok: true }));
  teng(await ism('e'), []);
  xato(await m.sorov('GET', '/api/bugun', null, a.token), 403, /to‘xtatilgan/);
  await m.yoz(10, '/start');
  assert.match(m.xabarlar.at(-1).text, /to‘xtatilgan/);
  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { blok: false }));
  xato(await bosh.yubor(`/api/admin/azo/${bosh.bazaId}`, { blok: true }), 400);
  xato(await bosh.yubor(`/api/admin/azo/${bosh.bazaId}`, { admin: false }), 400);
  ok(await bosh.yubor(`/api/admin/azo/${a.bazaId}`, { admin: true }));
  ok(await m.sorov('GET', '/api/admin/umumiy', null, a.token));
});

test('administrator: umumiy statistika hisobotlarga teng', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const a = await m.azo(10, 'Ali', 'e');
  const d = await m.azo(11, 'Dilnoza', 'a');
  const [ka, kd] = [await a.kitob('K', 300), await d.kitob('K', 300)];
  ok(await a.hisobot(ka, 1, 10));
  m.surish(1);
  ok(await a.hisobot(ka, 11, 15));
  ok(await d.hisobot(kd, 1, 30));
  const u = await bosh.ol('/api/admin/umumiy');
  teng(u.azolar, { jami: 3, erkak: 2, ayol: 1, faol: 3, kutmoqda: 0, blok: 0 });
  teng(u.bet, { oy: 45, yil: 45 });
  teng(u.kunlik.slice(-2).map(({ kishi, bet }) => [kishi, bet]), [[1, 10], [2, 35]]);
});

test('yangilik: bot orqali tanlangan guruhga boradi, botni to‘xtatganga qayta yozilmaydi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const a = await m.azo(10, 'Ali', 'e');
  const d = await m.azo(11, 'Dilnoza', 'a');
  m.xabarlar.length = 0;
  assert.equal(ok(await bosh.yubor('/api/admin/yangilik', { matn: 'Salom <b>hammaga</b> & xush kelibsiz', kimga: 'hamma' })).soni, 3);
  m.tgXato((usul, t) => (usul === 'sendMessage' && t.chat_id === 11 ? { ok: false, error_code: 403, description: 'bot was blocked by the user' } : null));
  await m.cron();
  m.tgXato(null);
  teng(m.xabarlar.map((x) => x.chat_id).sort(), [1, 10]);
  assert.equal(m.xabarlar[0].text, 'Salom &lt;b&gt;hammaga&lt;/b&gt; &amp; xush kelibsiz');
  assert.equal(ok(await bosh.yubor('/api/admin/yangilik', { matn: 'Ayollarga', kimga: 'a' })).soni, 0);
  await m.yoz(11, '/start'); // qaytadan yozdi, endi xabar boradi
  assert.equal(ok(await bosh.yubor('/api/admin/yangilik', { matn: 'Ayollarga', kimga: 'a' })).soni, 1);
  // Saytda ham ko‘rinadi, lekin har kimga o‘ziga tegishlisi
  teng((await d.ol('/api/musobaqalar')).yangiliklar.map((y) => y.matn), ['Ayollarga', 'Ayollarga', 'Salom <b>hammaga</b> & xush kelibsiz']);
  teng((await a.ol('/api/musobaqalar')).yangiliklar.length, 1);
});

test('navbat: Telegram sekinlashtirsa kutadi, xabar yo‘qolmaydi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  await m.azo(10, 'Ali', 'e');
  ok(await bosh.yubor('/api/admin/yangilik', { matn: 'Xabar', kimga: 'hamma' }));
  m.tgXato((usul) => (usul === 'sendMessage' ? { ok: false, error_code: 429, parameters: { retry_after: 120 } } : null));
  await m.cron();
  m.tgXato(null);
  m.xabarlar.length = 0;
  await m.cron();
  assert.equal(m.xabarlar.length, 0);
  m.surish(0, 1);
  await m.cron();
  assert.equal(m.xabarlar.filter((x) => x.text === 'Xabar').length, 2);
});

test('musobaqa xabarlari: boshlanishi, oxirgi kuni va yakuni bir martadan', async () => {
  const m = muhit({ sana: [2027, 1, 3] });
  const bosh = await m.tayyorla();
  const a = await m.azo(10, 'Ali', 'e');
  ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ bosh: '2027-01-04', oxir: '2027-01-06', xabar: true })));
  ok(await a.yubor('/api/men', { eslatma_soat: null }));
  const k = await a.kitob('K', 300);
  m.xabarlar.length = 0;
  for (let kun = 3; kun <= 8; kun++)
    for (let soat = 0; soat < 24; soat++) {
      m.vaqtQoy([2027, 1, kun], soat, 10);
      if (soat === 15 && kun >= 4 && kun <= 6) ok(await a.hisobot(k, kun * 10, kun * 10 + 5));
      await m.cron();
      await m.cron();
    }
  const menga = m.xabarlar.filter((x) => x.chat_id === 10).map((x) => x.text);
  assert.equal(menga.length, 4, menga.join('\n---\n'));
  assert.match(menga[0], /4-yanvar — 6-yanvar/);
  assert.match(menga[1], /bugun boshlandi/);
  assert.match(menga[2], /oxirgi kun/);
  assert.match(menga[3], /1-o‘rin, 3 ball/);
});

// ---------- Boshqa ----------

test('hisob o‘chirilsa, shaxsiy yozuvlar yo‘qoladi, arxivda ism qolmaydi', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  const { id } = ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ oxir: '2027-01-04' })));
  const a = await m.azo(10, 'Ali', 'e');
  ok(await a.hisobot(await a.kitob('Kitob', 300), 1, 10));
  m.surish(2);
  await m.cron();
  ok(await a.ochir('/api/men'));
  xato(await m.sorov('GET', '/api/men', null, a.token), 401);
  for (const j of ['hisobotlar', 'kitoblar', 'sessiyalar'])
    assert.equal(m.env.DB.xom.prepare(`SELECT COUNT(*) n FROM ${j} WHERE azo_id = ?`).get(a.bazaId).n, 0);
  const q = m.env.DB.xom.prepare('SELECT * FROM azolar WHERE id = ?').get(a.bazaId);
  teng([q.tg_id, q.ism, q.username, q.tg_ism, q.sir], [null, null, null, '', null]);
  teng((await bosh.ol(`/api/musobaqa/${id}?jins=e`)).reyting.qatorlar.map((x) => x.ism), ['O‘chirilgan hisob']);
  // Xohlasa qaytadan ro‘yxatdan o‘tadi
  assert.equal((await m.azo(10, 'Ali', 'e')).holat.qadam, 'tayyor');
});

test('CORS: faqat o‘z saytimizga ruxsat', async () => {
  const m = muhit();
  const a = await m.sorov('GET', '/api/ochiq');
  assert.equal(a.headers.get('access-control-allow-origin'), 'https://namuna.github.io');
  const b = await m.sorov('GET', '/api/ochiq', null, null, { origin: 'https://yomon.example' });
  assert.equal(b.headers.get('access-control-allow-origin'), null);
  assert.equal((await m.sorov('OPTIONS', '/api/men')).status, 204);
});

test('har bir so‘rov Cloudflare bepul tarifining 50 ta buyruq chegarasidan ancha past', async () => {
  const m = muhit();
  const bosh = await m.tayyorla();
  for (let i = 0; i < 3; i++) ok(await bosh.yubor('/api/admin/musobaqa', musobaqa({ nom: `Musobaqa ${i}` })));
  await m.cron();
  const a = await m.azo(10, 'Dilnoza', 'a');
  const k = await a.kitob('Kitob', 300);
  const olch = async (f) => {
    const n = m.env.DB.buyruqlarSoni;
    await f();
    return m.env.DB.buyruqlarSoni - n;
  };
  const son = {
    bugun: await olch(() => a.ol('/api/bugun')),
    hisobot: await olch(() => a.hisobot(k, 1, 10)),
    uzrli: await olch(() => a.yubor('/api/uzrli', { bor: true })),
    statistika: await olch(() => a.ol('/api/statistika')),
    cron: await olch(() => m.cron()),
  };
  for (const [nom, n] of Object.entries(son)) assert.ok(n <= 30, `${nom}: ${n}`);
});
