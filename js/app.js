// READUP sayti: kirish, sahifalar va ular orasida yurish.
import { aloqa, kalitQoy, kirganmi, ochir, ol, yubor } from './api.js';
import { bosilganda, h, ikon, kattaBosh, kitobChizigi, kopiya, kunNomi, maydon, oyna, son, tanlov, tasdiq, ustunlar, varaqa, xabarcha, yangiBetlar } from './ui.js';
import { boshSahifa } from './kirish.js';
import { OYLAR, OY_QISQA, kunRaqami, sana, sanaMatn, soatMatn } from '../server/src/vaqt.js';

const ilova = document.getElementById('ilova');
export const holat = { men: null, kitobId: null };
const t = (n) => document.createTextNode(n);

// ---------- Qobiq ----------

const NAV = [
  ['bugun', 'Bugun'],
  ['statistika', 'Statistika'],
  ['musobaqa', 'Musobaqa'],
  ['taklif', 'Taklif'],
  ['profil', 'Profil'],
];

function qobiq(qaysi, ...ichi) {
  const ikki = ichi[0]?.ikki;
  ilova.replaceChildren(
    ...(aloqa.namuna ? [aloqa.namuna.tasma(yurgiz)] : []),
    h('header', { class: 'tepa' }, h('div', { class: 'tepa-ichi' }, h('a', { class: 'nom', href: '#/bugun' }, 'READUP'), h('span', { class: 'sana' }, kunNomi(holat.men.bugun)))),
    h('nav', { class: 'nav', 'aria-label': 'Bo‘limlar' }, NAV.map(([k, nom]) => h('a', { href: `#/${k}`, 'aria-current': k === qaysi ? 'page' : null }, ikon(k), nom))),
    h('main', { class: `asosiy${ikki ? ' ikki' : ''}` }, ...(ikki ? ichi[0].ikki : ichi)),
  );
}

// ---------- Bugun ----------

async function bugunSahifa(yangiKun = null) {
  const d = await ol('/api/bugun');
  const ayol = 'uzrli' in d.kunlar[0];

  qobiq('bugun', {
    ikki: [
      h('div', { class: 'forma' }, hisobotQismi(d, ayol)),
      h(
        'div',
        { class: 'forma' },
        oyVaraqasi(d, yangiKun),
        d.musobaqalar.length
          ? h('section', null, h('h2', null, 'Musobaqalar'), h('ul', null, d.musobaqalar.map((m) => musobaqaQatori(m, d.bugun))))
          : null,
      ),
    ],
  });
}

/** Shaxsiy varaqa: har hisobotli va uzrli kunga bir xil muhr. Farqi faqat kun bosilganda, egasining o‘ziga yoziladi. */
function oyVaraqasi(d, yangiKun) {
  const joy = h('div');
  let { yil, oy } = sana(d.oy.bosh);
  const chiz = (o, oxirida) => {
    const muhrlar = new Map(o.kunlar.map((k) => [k.kun, `${son(k.bet)} bet`]));
    for (const u of o.uzrli ?? []) muhrlar.set(u, muhrlar.has(u) ? `${muhrlar.get(u)}, uzrli kun` : 'uzrli kun');
    joy.replaceChildren(
      varaqa({
        bosh: o.bosh,
        soni: o.soni,
        bugun: d.bugun,
        muhrlar,
        yangiKun,
        oxirida,
        varaqla: async (n) => {
          [yil, oy] = oy + n === 0 ? [yil - 1, 12] : oy + n === 13 ? [yil + 1, 1] : [yil, oy + n];
          chiz(await ol(`/api/oy?yil=${yil}&oy=${oy}`), 'Kunni bossangiz, o‘sha kungi hisob chiqadi.');
        },
      }),
    );
  };
  chiz(d.oy, d.uzluksiz ? `Uzluksiz ${d.uzluksiz} kun. Kunni bossangiz, o‘sha kungi hisob chiqadi.` : 'Birinchi hisobotdan keyin shu yerga muhr tushadi.');
  return joy;
}

const qoldi = (oxir, bugun) => (oxir > bugun ? `${oxir - bugun} kun qoldi` : oxir === bugun ? 'bugun oxirgi kun' : 'yakunlanyapti');

const musobaqaQatori = (m, bugun) =>
  h(
    'li',
    null,
    h(
      'a',
      { class: 'havola-qator', href: `#/musobaqa/${m.id}` },
      h('span', null, h('b', null, m.nom), h('br'), h('span', { class: 'kichik xira' }, m.tur === 'yil' && m.oxir >= bugun ? 'yil davomida' : qoldi(m.oxir, bugun))),
      h('span', { class: 'on' }, m.orin ? h('span', { class: 'katta' }, `${m.orin}-o‘rin`) : null, m.ball ? `${m.ball} ball` : 'hali ball yo‘q'),
    ),
  );

function hisobotQismi(d, ayol) {
  const joy = h('div', { class: 'forma' });
  let kun = d.bugun;
  let kitob = d.kitoblar.find((k) => k.id === holat.kitobId) ?? d.kitoblar[0] ?? null;

  const chiz = () => {
    const k = d.kunlar.find((x) => x.kun === kun);
    const kecha = d.kunlar.find((x) => x.kun !== d.bugun);
    const dan = h('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: 4, 'aria-label': 'Nechanchi betdan', placeholder: '1' });
    const gacha = h('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: 4, 'aria-label': 'Nechanchi betgacha', placeholder: '0' });
    if (kitob) dan.value = String(kitob.bet ? Math.min(kitob.oxirgi + 1, kitob.bet) : kitob.oxirgi + 1);
    const chiziqJoyi = h('div');
    const hisob = h('p', { class: 'hisob', 'aria-live': 'polite' });
    const tugma = h('button', { class: 'tugma toliq', type: 'submit' }, 'Hisobotni yozish');

    const hisobla = () => {
      for (const x of [dan, gacha]) x.value = x.value.replace(/\D/g, '');
      const [a, b] = [Number(dan.value), Number(gacha.value)];
      const togri = a >= 1 && b >= a && (!kitob.bet || b <= kitob.bet);
      chiziqJoyi.replaceChildren(kitobChizigi({ ...kitob, ...(togri ? { dan: a, gacha: b } : {}) }));
      tugma.disabled = !togri;
      if (!gacha.value) return hisob.replaceChildren(t(kitob.oxirgi ? `Oxirgi marta ${kitob.oxirgi}-betda to‘xtagansiz.` : 'Qaysi betgacha o‘qiganingizni yozing.'));
      if (kitob.bet && b > kitob.bet) return hisob.replaceChildren(t(`Bu kitobda ${kitob.bet} bet bor.`));
      if (b < a) return hisob.replaceChildren(t('Oxirgi bet birinchi betdan kichik.'));
      const n = yangiBetlar(kitob.oraliq, a, b);
      const takror = b - a + 1 - n;
      tugma.disabled = !n;
      hisob.replaceChildren(
        n ? h('b', null, `${n} ta yangi bet.`) : t('Bu betlar avval hisoblangan, yangi bet yo‘q.'),
        ...(n && takror ? [t(` ${takror} beti avval hisoblangan, qayta sanalmaydi.`)] : []),
      );
    };
    dan.addEventListener('input', () => hisobla());
    gacha.addEventListener('input', () => hisobla());

    const forma = kitob
      ? h(
          'form',
          {
            class: 'forma',
            novalidate: true,
            onsubmit: bosilganda(async () => {
              const r = await yubor('/api/hisobot', { kitob_id: kitob.id, kun, dan: Number(dan.value), gacha: Number(gacha.value) });
              holat.kitobId = kitob.id;
              xabarcha(
                r.kech.length
                  ? `Yozildi: ${r.yangi} bet. «${r.kech[0]}» muddati tugagan, unga qo‘shilmadi`
                  : `Yozildi: ${r.yangi} ta yangi bet`,
              );
              await bugunSahifa(k.bet ? null : kun);
            }),
          },
          h(
            'button',
            { class: 'kitob-tanla', type: 'button', onclick: () => kitobTanlash(d.kitoblar, (x) => ((kitob = x), chiz())) },
            h('span', null, h('span', { class: 'kitob-nomi' }, kitob.nom), kitob.muallif && h('small', null, kitob.muallif)),
            h('em', null, 'almashtirish'),
          ),
          h('div', { class: 'betlar' }, h('label', null, 'Nechanchi betdan', dan), h('label', null, 'Nechanchi betgacha', gacha)),
          chiziqJoyi,
          hisob,
          tugma,
        )
      : h(
          'div',
          { class: 'forma' },
          h('p', null, 'Avval o‘qiyotgan kitobingizni qo‘shing. Keyin faqat betini yozasiz.'),
          h('button', { class: 'tugma', type: 'button', onclick: () => kitobQoshish((x) => (d.kitoblar.unshift(x), (kitob = x), chiz())) }, 'Kitob qo‘shish'),
        );

    joy.replaceChildren(
      h('h1', null, kun === d.bugun ? 'Bugun qaysi betlarni o‘qidingiz?' : 'Kecha qaysi betlarni o‘qigandingiz?'),
      ...(kecha
        ? [
            h(
              'div',
              null,
              tanlov([[d.bugun, 'Bugun'], [kecha.kun, 'Kecha']], kun, (x) => ((kun = x), chiz()), 'Qaysi kun uchun'),
              h('p', { class: 'kichik xira', style: { marginTop: '6px' } }, `Kecha uchun hisobot bugun soat ${soatMatn(Math.round((kecha.muddat - (d.bugun * 86400 - 18000)) / 3600))} gacha qabul qilinadi.`),
            ),
          ]
        : []),
      forma,
      ...(k.yozuvlar.length
        ? [
            h(
              'section',
              null,
              h('h2', null, `${kun === d.bugun ? 'Bugun' : 'Kecha'} yozilgani: ${son(k.bet)} bet`),
              h(
                'ul',
                { class: 'yozuvlar' },
                k.yozuvlar.map((y) =>
                  h(
                    'li',
                    null,
                    h('span', null, `${y.nom}, ${y.dan}–${y.gacha}-betlar`, y.yangi !== y.gacha - y.dan + 1 && h('span', { class: 'xira kichik' }, ` (yangisi ${y.yangi})`)),
                    h(
                      'button',
                      {
                        class: 'yozuv-tugma xavfli kichik',
                        type: 'button',
                        onclick: () =>
                          tasdiq('Hisobotni o‘chirasizmi?', `${y.nom}, ${y.dan}–${y.gacha}-betlar. Adashib yozgan bo‘lsangiz, o‘chirib qaytadan yozing.`, 'O‘chirish', async () => {
                            try {
                              await ochir(`/api/hisobot/${y.id}`);
                              await bugunSahifa();
                            } catch (e) {
                              xabarcha(e.message, true);
                            }
                          }),
                      },
                      'O‘chirish',
                    ),
                  ),
                ),
              ),
            ),
          ]
        : []),
      ...(ayol
        ? [
            h(
              'button',
              {
                class: 'kalit',
                type: 'button',
                role: 'switch',
                'aria-checked': String(k.uzrli),
                onclick: bosilganda(async () => {
                  await yubor('/api/uzrli', { kun, bor: !k.uzrli });
                  await bugunSahifa();
                }),
              },
              h(
                'span',
                null,
                h('b', null, 'Uzrli kun'),
                h('span', { class: 'kichik xira' }, `Hisobot so‘ralmaydi, ball va uzluksizlik saqlanadi. Boshqalarga va administrator paneliga ko‘rinmaydi. Bu oyda yana ${d.uzrli_qoldi} kun belgilash mumkin.`),
              ),
              h('i'),
            ),
          ]
        : []),
    );
    if (kitob) hisobla();
  };
  chiz();
  return joy;
}

function kitobTanlash(kitoblar, tanlandi) {
  const yop = oyna(
    'Qaysi kitob?',
    h(
      'ul',
      { class: 'tanla-royxat' },
      kitoblar.map((k) => h('li', null, h('button', { type: 'button', onclick: () => (yop(), tanlandi(k)) }, h('span', { class: 'kitob-nomi' }, k.nom), h('br'), h('span', { class: 'kichik xira' }, kitobHolati(k))))),
    ),
    h('button', { class: 'tugma bosh', type: 'button', onclick: () => (yop(), kitobQoshish((x) => (kitoblar.some((k) => k.id === x.id) || kitoblar.unshift(x), tanlandi(kitoblar.find((k) => k.id === x.id))))) }, 'Yangi kitob qo‘shish'),
  );
}

const kitobHolati = (k) => [k.muallif, k.bet ? `${k.bet} betdan ${k.oqilgan} tasi o‘qilgan` : k.oqilgan ? `${k.oqilgan} bet o‘qilgan` : 'hali boshlanmagan'].filter(Boolean).join(', ');

function kitobQoshish(qoshildi, k = null) {
  const nom = h('input', { required: true, maxlength: 120, autocomplete: 'off', value: k?.nom ?? '' });
  const muallif = h('input', { maxlength: 80, autocomplete: 'off', value: k?.muallif ?? '' });
  const bet = h('input', { inputmode: 'numeric', maxlength: 4, autocomplete: 'off', value: k?.bet ?? '' });
  const yop = oyna(
    k ? 'Kitobni tahrirlash' : 'Kitob qo‘shish',
    h(
      'form',
      {
        class: 'forma',
        onsubmit: bosilganda(async () => {
          const tana = { nom: nom.value, muallif: muallif.value, bet: bet.value };
          if (k) {
            await yubor(`/api/kitob/${k.id}`, tana);
            yop();
            return qoshildi();
          }
          const r = await yubor('/api/kitob', tana);
          yop();
          if (r.avvaldan) xabarcha('Bu kitob ro‘yxatingizda bor ekan, o‘shani ochdik');
          qoshildi({ oraliq: [], oqilgan: 0, oxirgi: 0, ...r.kitob });
        }),
      },
      maydon('Kitob nomi', nom),
      maydon('Muallifi', muallif, 'Yozmasangiz ham bo‘ladi.'),
      maydon('Jami beti', bet, 'Yozsangiz, kitobning qancha qismi o‘qilgani ko‘rinib turadi.'),
      h('button', { class: 'tugma toliq', type: 'submit' }, k ? 'Saqlash' : 'Kitobni qo‘shish'),
    ),
  );
  nom.focus();
}

// ---------- Statistika ----------

async function statistikaSahifa() {
  let turi = 'kunlik';
  let yil = null;
  const chiz = async () => {
    const d = await ol(`/api/statistika${yil ? `?yil=${yil}` : ''}`);
    const qator = {
      kunlik: () => d.kunlik.map((k, i) => ({ qiymat: k.bet, izoh: `${sanaMatn(k.kun)}: ${k.bet} bet`, tagi: i % 7 === 5 ? `${sana(k.kun).kun}-${OY_QISQA[sana(k.kun).oy - 1]}` : '' })),
      oylik: () => d.oylik.map((o) => ({ qiymat: o.bet, izoh: `${kattaBosh(OYLAR[o.oy - 1])}: ${son(o.bet)} bet, ${o.kun} kun`, tagi: OY_QISQA[o.oy - 1] })),
      yillik: () => d.yillik.map((y) => ({ qiymat: y.bet, izoh: `${y.yil}-yil: ${son(y.bet)} bet, ${y.kun} kun`, tagi: String(y.yil) })),
    }[turi]();
    const sarlavha = { kunlik: 'Oxirgi 30 kun', oylik: `${d.yil}-yil, oylar bo‘yicha`, yillik: 'Yillar bo‘yicha' }[turi];
    qobiq(
      'statistika',
      h('h1', null, 'Statistika'),
      h('div', { class: 'raqamlar' }, [[d.jami.bet, 'bet jami'], [d.jami.kun, 'hisobotli kun'], [d.uzluksiz, 'kun uzluksiz']].map(([n, m]) => h('div', null, h('b', null, son(n)), h('span', null, m)))),
      h(
        'section',
        { class: 'forma tor-ustun' },
        tanlov([['kunlik', 'Kunlik'], ['oylik', 'Oylik'], ['yillik', 'Yillik']], turi, (x) => ((turi = x), chiz()), 'Davr'),
        h('h2', null, sarlavha),
        turi === 'oylik' && d.yillik.length > 1 ? tanlov(d.yillik.map((y) => [y.yil, String(y.yil)]), d.yil, (x) => ((yil = x), chiz()), 'Yil') : null,
        ustunlar(qator, { nomi: sarlavha }),
        h(
          'details',
          null,
          h('summary', null, 'Jadval ko‘rinishida'),
          h('table', { class: 'jadval' }, h('tbody', null, [...qator].reverse().filter((q) => q.qiymat).map((q) => h('tr', null, h('td', null, kattaBosh(q.izoh.split(': ')[0])), h('td', { class: 'son' }, q.izoh.split(': ')[1]))))),
        ),
      ),
      h(
        'section',
        { class: 'tor-ustun' },
        h('h2', null, 'Kitoblarim'),
        d.kitoblar.length
          ? h(
              'ul',
              { class: 'kitoblar' },
              d.kitoblar.map((k) =>
                h(
                  'li',
                  null,
                  h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '14px' } }, h('span', null, h('span', { class: 'kitob-nomi' }, k.nom), h('br'), h('span', { class: 'kichik xira' }, kitobHolati(k))), h('button', { class: 'yozuv-tugma kichik', type: 'button', onclick: () => kitobQoshish(chiz, k) }, 'tahrirlash')),
                  kitobChizigi(k),
                ),
              ),
            )
          : h('p', { class: 'xira' }, 'Hali kitob qo‘shilmagan. «Bugun» bo‘limida birinchi kitobingizni qo‘shing.'),
      ),
    );
  };
  await chiz();
}

// ---------- Musobaqa ----------

const davr = (m) => `${sanaMatn(m.bosh)} — ${sanaMatn(m.oxir, sana(m.bosh).yil !== sana(m.oxir).yil)}`;

async function musobaqaSahifa(id) {
  if (id) return musobaqaBittasi(id);
  const d = await ol('/api/musobaqalar');
  const qism = (nom, r, on) =>
    r.length
      ? h(
          'section',
          null,
          h('h2', null, nom),
          h('ul', null, r.map((m) => h('li', null, h('a', { class: 'havola-qator', href: `#/musobaqa/${m.id}` }, h('span', null, h('b', null, m.nom), h('br'), h('span', { class: 'kichik xira' }, davr(m))), h('span', { class: 'on' }, on(m)))))),
        )
      : null;
  qobiq(
    'musobaqa',
    h('h1', null, 'Musobaqa'),
    qism('Hozir ketayotgani', d.faol, (m) => `${m.ball} ball`) ?? h('p', { class: 'xira' }, 'Hozir musobaqa yo‘q. Boshlanganda bot xabar beradi.'),
    qism('Yaqinda boshlanadi', d.kutilmoqda, (m) => `${m.bosh - d.bugun} kundan keyin`),
    qism('Arxiv', d.arxiv, (m) => (m.ball ? `${m.ball} ball` : 'qatnashmagansiz')),
    d.yangiliklar.length ? h('section', null, h('h2', null, 'Yangiliklar'), h('ul', { class: 'kitoblar' }, d.yangiliklar.map((y) => h('li', null, h('span', { class: 'kichik xira' }, sanaMatn(kunRaqami(y.vaqt))), h('p', { style: { whiteSpace: 'pre-wrap' } }, y.matn))))) : null,
  );
}

export function reytingRoyxati(r) {
  const qator = (q) =>
    h('li', { class: q.men ? 'men' : null }, h('span', { class: 'orin' }, q.orin), h('span', { class: 'ism' }, q.men ? `${q.ism} (siz)` : q.ism), h('span', { class: 'ball' }, q.ball, h('small', null, ' ball')));
  if (!r.soni) return h('p', { class: 'xira' }, 'Hali hech kim ball olmagan. Birinchi hisobot bilan ro‘yxat ochiladi.');
  return h('ol', { class: 'daftar' }, r.qatorlar.map(qator), r.men && !r.qatorlar.some((q) => q.men) ? qator(r.men) : null);
}

async function musobaqaBittasi(id, jins) {
  const d = await ol(`/api/musobaqa/${id}${jins ? `?jins=${jins}` : ''}`);
  const m = d.musobaqa;
  qobiq(
    'musobaqa',
    h(
      'div',
      { class: 'forma tor-ustun' },
      h('a', { href: '#/musobaqa' }, 'Hamma musobaqalar'),
      h('h1', null, m.nom),
      h('p', null, davr(m), m.arxiv ? '. Yakunlangan' : m.bosh > d.bugun ? `. ${m.bosh - d.bugun} kundan keyin boshlanadi` : m.tur === 'yil' ? '' : `. ${kattaBosh(qoldi(m.oxir, d.bugun))}`, '.'),
      m.izoh ? h('p', { style: { whiteSpace: 'pre-wrap' } }, m.izoh) : null,
      m.arxiv ? null : h('p', { class: 'xabar' }, `Kunlik hisobot ${m.muddat ? `ertasi kuni soat ${soatMatn(m.muddat)} gacha` : 'yarim tungacha'} qabul qilinadi. Har kun 1 ball, ball teng kelsa kunlik o‘rtacha bet hal qiladi.`),
      h('h2', null, d.jins === 'a' ? 'Ayollar reytingi' : 'Erkaklar reytingi'),
      holat.men.admin ? tanlov([['e', 'Erkaklar'], ['a', 'Ayollar']], d.jins, (x) => musobaqaBittasi(id, x), 'Qaysi reyting') : null,
      reytingRoyxati(d.reyting),
    ),
  );
}

// ---------- Taklif ----------

function taklifQismi(men) {
  const matn = 'READUP’da har kuni oz bo‘lsa ham kitob o‘qiyapman. Birga o‘qiymizmi?';
  return [
    h('span', { class: 'havola-nusxa' }, men.taklif.havola ?? 'Bot ulangach, havola shu yerda chiqadi'),
    h(
      'div',
      { class: 'tugmalar' },
      h('a', { class: 'tugma', target: '_blank', rel: 'noopener', href: `https://t.me/share/url?url=${encodeURIComponent(men.taklif.havola ?? '')}&text=${encodeURIComponent(matn)}` }, 'Telegram’da yuborish'),
      h('button', { class: 'tugma bosh', type: 'button', onclick: () => kopiya(men.taklif.havola ?? '') }, 'Nusxa olish'),
    ),
  ];
}

async function taklifSahifa() {
  const men = (holat.men = await ol('/api/men'));
  qobiq(
    'taklif',
    h(
      'div',
      { class: 'forma tor-ustun' },
      h('h1', null, 'Do‘stingizni taklif qiling'),
      h('p', null, 'Havolani yuboring. Do‘stingiz shu havola orqali ro‘yxatdan o‘tsa, sizning taklifingiz bo‘lib hisoblanadi.'),
      taklifQismi(men),
      h('div', { class: 'raqamlar' }, h('div', null, h('b', null, men.taklif.soni), h('span', null, 'kishi taklifingiz bilan qo‘shilgan'))),
    ),
  );
}

// ---------- Profil ----------

async function profilSahifa() {
  const men = (holat.men = await ol('/api/men'));
  const ism = h('input', { value: men.ism, maxlength: 40, required: true });
  const soat = h('select', null, h('option', { value: '' }, 'Eslatma kerak emas'), Array.from({ length: 24 }, (_, i) => h('option', { value: i }, soatMatn(i))));
  soat.value = men.eslatma_soat ?? '';
  qobiq(
    'profil',
    h(
      'div',
      { class: 'forma tor-ustun' },
      h('h1', null, 'Profil'),
      men.admin ? h('a', { class: 'tugma', href: '#/boshqaruv' }, 'Administrator paneli') : null,
      h(
        'form',
        {
          class: 'forma',
          onsubmit: bosilganda(async () => {
            holat.men = await yubor('/api/men', { ism: ism.value, eslatma_soat: soat.value === '' ? null : Number(soat.value) });
            xabarcha('Saqlandi');
          }),
        },
        maydon('Reytingda ko‘rinadigan ism', ism),
        maydon('Eslatma vaqti', soat, men.dm ? 'Shu kunning hisoboti yozilgan bo‘lsa, bot bezovta qilmaydi.' : 'Eslatma olish uchun avval botga «Start» bosing.'),
        h('button', { class: 'tugma', type: 'submit' }, 'Saqlash'),
      ),
      h('section', { class: 'forma' }, h('h2', null, 'READUP haqida'), h('p', null, `${men.maqsad}.`), men.bot ? h('a', { href: `https://t.me/${men.bot}`, target: '_blank', rel: 'noopener' }, 'Telegram botni ochish') : null),
      h(
        'div',
        { class: 'tugmalar' },
        h('button', { class: 'tugma bosh', type: 'button', onclick: bosilganda(async () => (await yubor('/api/chiqish').catch(() => {}), kalitQoy(null), (location.hash = ''), yurgiz())) }, 'Chiqish'),
        h(
          'button',
          {
            class: 'tugma xavfli',
            type: 'button',
            onclick: () =>
              tasdiq('Hisobingiz o‘chirilsinmi?', 'Hamma hisobot, kitob va statistikangiz butunlay o‘chadi, qaytarib bo‘lmaydi.', 'Butunlay o‘chirish', async () => {
                await ochir('/api/men');
                kalitQoy(null);
                location.hash = '';
                yurgiz();
              }),
          },
          'Hisobni o‘chirish',
        ),
      ),
    ),
  );
}

// ---------- Ro‘yxatdan o‘tish bosqichlari ----------

const BOSQICH = [['kanal', 'Kanal'], ['ism', 'Ism'], ['dost', 'Do‘st']];

function bosqichSahifa(men) {
  const n = BOSQICH.findIndex(([k]) => k === men.qadam);
  const ichi = {
    blok: () => [h('h1', null, 'Hisobingiz to‘xtatilgan'), h('p', null, 'Administrator hisobingizni to‘xtatgan. Sababini undan so‘rang.')],
    kanal: () => [
      h('h1', null, `«${men.kanal.nom}» kanaliga a’zo bo‘ling`),
      h('p', null, 'READUP shu kanal a’zolari uchun. Kanalga o‘tib a’zo bo‘ling, keyin shu yerga qaytib tekshiring.'),
      h(
        'div',
        { class: 'tugmalar' },
        h('a', { class: 'tugma', href: men.kanal.havola ?? '#', target: '_blank', rel: 'noopener' }, 'Kanalni ochish'),
        h('button', { class: 'tugma bosh', type: 'button', onclick: bosilganda(async () => (await yubor('/api/men/kanal'), yurgiz())) }, 'Tekshirish'),
      ),
    ],
    ism: () => {
      const ism = h('input', { value: men.tg_ism, maxlength: 40, required: true, autocomplete: 'name' });
      let jins = null;
      return [
        h('h1', null, 'Ismingizni yozing'),
        h(
          'form',
          {
            class: 'forma',
            onsubmit: bosilganda(async () => {
              if (!jins) throw new Error('Erkak yoki ayol ekaningizni belgilang');
              await yubor('/api/men', { ism: ism.value, jins });
              await yurgiz();
            }),
          },
          maydon('Reytingda ko‘rinadigan ism', ism, 'Xohlasangiz, taxallus yozing.'),
          h('div', { class: 'maydon' }, h('span', null, 'Qaysi reytingda qatnashasiz?'), tanlov([['e', 'Erkaklar'], ['a', 'Ayollar']], null, (x) => (jins = x), 'Reyting'), h('small', null, 'Reytinglar alohida yuritiladi. Keyin buni faqat administrator o‘zgartira oladi.')),
          h('button', { class: 'tugma toliq', type: 'submit' }, 'Davom etish'),
        ),
      ];
    },
    dost: () => [
      h('h1', null, `${men.taklif.kerak} ta do‘stingizni taklif qiling`),
      h('p', null, 'Do‘stingiz shu havola orqali ro‘yxatdan o‘tib, kanalga a’zo bo‘lishi bilan hisobingiz ochiladi. Bot sizga xabar beradi.'),
      taklifQismi(men),
      h('p', { class: 'xabar' }, `Hozircha qo‘shilgani: ${men.taklif.soni}`),
      h('button', { class: 'tugma bosh', type: 'button', onclick: bosilganda(() => yurgiz()) }, 'Yangilash'),
      aloqa.namuna ? h('button', { class: 'yozuv-tugma', type: 'button', onclick: bosilganda(async () => (await aloqa.namuna.dostQoshildi(), yurgiz())) }, 'Namuna uchun: do‘st qo‘shildi deb ko‘rish') : null,
    ],
  }[men.qadam]();
  ilova.replaceChildren(
    ...(aloqa.namuna ? [aloqa.namuna.tasma(yurgiz)] : []),
    h('header', { class: 'tepa' }, h('div', { class: 'tepa-ichi' }, h('span', { class: 'nom' }, 'READUP'), h('button', { class: 'yozuv-tugma', type: 'button', style: { color: '#fff' }, onclick: () => (kalitQoy(null), yurgiz()) }, 'Chiqish'))),
    h('main', { class: 'asosiy' }, h('div', { class: 'bosqich' }, n >= 0 ? h('ol', { class: 'bosqichlar' }, BOSQICH.map(([, nom], i) => h('li', { class: i < n ? 'otdi' : i === n ? 'hozir' : null, 'aria-current': i === n ? 'step' : null }, nom))) : null, ...ichi)),
  );
}

// ---------- Kirmagan odam ----------

async function mehmonSahifa() {
  const o = aloqa.namuna ? { bugun: kunRaqami(Date.now() / 1000) } : await ol('/api/ochiq').catch(() => ({ bugun: kunRaqami(Date.now() / 1000) }));
  let amal;
  if (aloqa.namuna)
    amal = h('div', { class: 'tugmalar' }, h('button', { class: 'tugma', type: 'button', onclick: bosilganda(async () => (await aloqa.namuna.kim('ayol'), (location.hash = '#/bugun'), yurgiz())) }, 'Ichkarisini ko‘rish'), h('button', { class: 'yozuv-tugma', type: 'button', onclick: bosilganda(async () => (await aloqa.namuna.kim('yangi'), yurgiz())) }, 'Ro‘yxatdan o‘tish qanday bo‘ladi'));
  else {
    const kod = h('input', { maxlength: 8, autocomplete: 'one-time-code', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Bot bergan kod', placeholder: 'KOD' });
    amal = h(
      'form',
      { class: 'forma', onsubmit: bosilganda(async () => (kalitQoy((await yubor('/api/kirish/kod', { kod: kod.value })).token), await yurgiz())) },
      h('div', null, h('a', { class: 'tugma', href: o.bot ? `https://t.me/${o.bot}?start=kirish` : null, target: '_blank', rel: 'noopener' }, 'Telegram orqali kirish')),
      h('p', null, 'Bot sizga kod beradi. Shu kodni yozing:'),
      h('div', { class: 'kod-maydon' }, kod, h('button', { class: 'tugma', type: 'submit' }, 'Kirish')),
    );
  }
  ilova.replaceChildren(...(aloqa.namuna ? [aloqa.namuna.tasma(yurgiz)] : []), ...boshSahifa({ maqsad: o.maqsad, bugun: o.bugun, amal }));
}

// ---------- Yurgizish ----------

let navbat = 0;
export async function yurgiz() {
  const men = ++navbat;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  try {
    if (!aloqa.namuna?.kirilgan && !kirganmi()) return await mehmonSahifa();
    holat.men = await ol('/api/men');
    if (men !== navbat) return;
    if (holat.men.qadam !== 'tayyor') return bosqichSahifa(holat.men);
    const [, sahifa = 'bugun', qoshimcha] = location.hash.split('/');
    window.scrollTo(0, 0);
    if (sahifa === 'statistika') await statistikaSahifa();
    else if (sahifa === 'musobaqa') await musobaqaSahifa(qoshimcha);
    else if (sahifa === 'taklif') await taklifSahifa();
    else if (sahifa === 'profil') await profilSahifa();
    else if (sahifa === 'boshqaruv' && holat.men.admin) await (await import('./admin.js')).boshqaruv(qoshimcha, qobiq);
    else await bugunSahifa();
  } catch (e) {
    if (e.status === 401) {
      kalitQoy(null);
      return mehmonSahifa();
    }
    if (['kanal', 'ism', 'dost', 'blok'].includes(e.kod) && holat.men) return bosqichSahifa({ ...holat.men, qadam: e.kod });
    ilova.replaceChildren(h('main', { class: 'asosiy' }, h('div', { class: 'bosqich' }, h('h1', null, 'Sahifa ochilmadi'), h('p', null, `${e.message}.`), h('button', { class: 'tugma', type: 'button', onclick: () => yurgiz() }, 'Qayta urinish'))));
  }
}

async function boshla() {
  const kuni = new URLSearchParams(location.hash.slice(1));
  if (!window.READUP?.api || new URLSearchParams(location.search).has('namuna')) {
    // Bosh sahifa darrov ochiladi, namuna bazasi esa orqa fonda tayyorlanadi
    const vada = import('./namuna.js').then((m) => m.namuna());
    vada.catch(() => {});
    aloqa.namuna = {
      kirilgan: false,
      tasma: () => h('div', { class: 'namuna' }, h('div', null, h('span', null, 'Namuna: odamlar va raqamlar o‘ylab topilgan.'))),
      async kim(k) {
        xabarcha('Ochilyapti…');
        const n = await vada;
        await n.kim(k);
        aloqa.namuna = n;
        document.querySelector('.xabarcha')?.remove();
      },
    };
  } else if (kuni.has('tgWebAppData')) {
    // Telegram ichida ochildi: kod so‘ralmaydi
    const s = h('script', { src: 'https://telegram.org/js/telegram-web-app.js' });
    s.onload = () => (window.Telegram?.WebApp?.ready(), window.Telegram?.WebApp?.expand());
    document.head.append(s);
    const r = await yubor('/api/kirish/telegram', { initData: kuni.get('tgWebAppData') }).catch((e) => (xabarcha(e.message, true), null));
    if (r) kalitQoy(r.token);
    history.replaceState(null, '', `${location.pathname}#/bugun`);
  } else if (kuni.has('kod')) {
    const r = await yubor('/api/kirish/kod', { kod: kuni.get('kod') }).catch((e) => (xabarcha(e.message, true), null));
    if (r) kalitQoy(r.token);
    history.replaceState(null, '', `${location.pathname}#/bugun`);
  }
  window.addEventListener('hashchange', yurgiz);
  await yurgiz();
}
boshla();
