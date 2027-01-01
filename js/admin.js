// Administrator paneli: umumiy ko‘rinish, a’zolar, musobaqalar va arxiv, yangilik, sozlamalar.
import { ochir, ol, yubor } from './api.js';
import { bosilganda, h, maydon, oyna, son, tanlov, tasdiq, ustunlar, xabarcha } from './ui.js';
import { kunIso, kunRaqami, sana, sanaMatn, soatMatn, OY_QISQA } from '../server/src/vaqt.js';

const BOLIM = [
  ['umumiy', 'Umumiy'],
  ['azolar', 'A’zolar'],
  ['musobaqalar', 'Musobaqalar'],
  ['yangilik', 'Yangilik'],
  ['sozlama', 'Sozlamalar'],
];

export async function boshqaruv(bolim = 'umumiy', qobiq) {
  const qism = { umumiy, azolar, musobaqalar, yangilik, sozlama }[bolim] ?? umumiy;
  const joy = h('div', { class: 'forma' });
  qobiq(
    'profil',
    h('h1', null, 'Administrator paneli'),
    h('div', { class: 'surilma' }, h('div', { class: 'tanlov', role: 'group', 'aria-label': 'Bo‘lim' }, BOLIM.map(([k, nom]) => h('button', { type: 'button', 'aria-pressed': String(k === bolim), onclick: () => (location.hash = `#/boshqaruv/${k}`) }, nom)))),
    joy,
  );
  await qism(joy);
}

const raqam = (n, matn) => h('div', null, h('b', null, son(n)), h('span', null, matn));

// ---------- Umumiy ----------

async function umumiy(joy) {
  const d = await ol('/api/admin/umumiy');
  const b = d.kunlik.at(-1);
  joy.replaceChildren(
    h('div', { class: 'raqamlar' }, raqam(b.kishi, 'kishi bugun yozdi'), raqam(b.bet, 'bet bugun'), raqam(d.bet.oy, 'bet shu oyda')),
    h('section', { class: 'forma tor-ustun' }, h('h2', null, 'Kuniga necha kishi hisobot yozgan'), ustunlar(d.kunlik.map((k, i) => ({ qiymat: k.kishi, izoh: `${sanaMatn(k.kun)}: ${k.kishi} kishi, ${son(k.bet)} bet`, tagi: i % 7 === 5 ? `${sana(k.kun).kun}-${OY_QISQA[sana(k.kun).oy - 1]}` : '' })), { nomi: 'Kuniga necha kishi hisobot yozgan' })),
    h(
      'table',
      { class: 'jadval tor-ustun' },
      h('tbody', null, [['Ro‘yxatdan o‘tganlar', d.azolar.jami], ['Erkaklar', d.azolar.erkak], ['Ayollar', d.azolar.ayol], ['Hisobi ochilgan', d.azolar.faol], ['Do‘st qo‘shilishini kutayotgan', d.azolar.kutmoqda], ['To‘xtatilgan', d.azolar.blok], ['Shu yilda o‘qilgan betlar', d.bet.yil], ['Jo‘natilishini kutayotgan xabarlar', d.navbat]].map(([n, q]) => h('tr', null, h('td', null, n), h('td', { class: 'son' }, son(q))))),
    ),
  );
}

// ---------- A’zolar ----------

async function azolar(joy) {
  const f = { q: '', jins: '', holat: '', sahifa: 1 };
  const royxat = h('div', { class: 'forma' });
  const yukla = async () => {
    const d = await ol(`/api/admin/azolar?${new URLSearchParams(f)}`);
    const betlar = Math.ceil(d.soni / d.sahifada);
    royxat.replaceChildren(
      h('p', { class: 'kichik xira' }, `${son(d.soni)} kishi topildi. Ayollarning sahifa soni o‘tgan oy oxirigacha ko‘rsatiladi, maxfiylik uchun.`),
      h(
        'div',
        { class: 'surilma' },
        h(
          'table',
          { class: 'jadval' },
          h('thead', null, h('tr', null, ['Ism', 'Holati', 'Bet', 'Do‘st', ''].map((x, i) => h('th', { class: i === 2 || i === 3 ? 'son' : null }, x)))),
          h(
            'tbody',
            null,
            d.azolar.map((a) =>
              h(
                'tr',
                null,
                h('td', null, h('b', null, a.ism ?? a.tg_ism), a.admin ? ' (administrator)' : '', h('br'), h('span', { class: 'xira' }, [a.jins === 'e' ? 'erkak' : a.jins === 'a' ? 'ayol' : 'hali tanlamagan', a.username && `@${a.username}`].filter(Boolean).join(', '))),
                h('td', null, a.blok ? 'to‘xtatilgan' : a.faol ? 'ochiq' : a.royxat_vaqti ? 'do‘st kutmoqda' : 'ro‘yxatdan o‘tmagan'),
                h('td', { class: 'son' }, son(a.bet)),
                h('td', { class: 'son' }, a.dost),
                h('td', null, h('button', { class: 'yozuv-tugma kichik', type: 'button', onclick: () => azoOynasi(a, yukla) }, 'boshqarish')),
              ),
            ),
          ),
        ),
      ),
      betlar > 1
        ? h('div', { class: 'tugmalar' }, h('button', { class: 'tugma bosh kichkina', type: 'button', disabled: f.sahifa <= 1, onclick: () => (f.sahifa--, yukla()) }, 'Oldingi'), h('span', null, `${f.sahifa} / ${betlar}`), h('button', { class: 'tugma bosh kichkina', type: 'button', disabled: f.sahifa >= betlar, onclick: () => (f.sahifa++, yukla()) }, 'Keyingi'))
        : '',
    );
  };
  const tanla = (k, variantlar, nomi) => h('select', { 'aria-label': nomi, onchange: (e) => ((f[k] = e.target.value), (f.sahifa = 1), yukla()) }, variantlar.map(([q, m]) => h('option', { value: q }, m)));
  let kut;
  joy.replaceChildren(
    h(
      'div',
      { class: 'qator2 tor-ustun' },
      maydon('Qidirish', h('input', { type: 'search', placeholder: 'ism yoki @nom', oninput: (e) => (clearTimeout(kut), (kut = setTimeout(() => ((f.q = e.target.value), (f.sahifa = 1), yukla()), 300))) })),
      maydon('Holati', tanla('holat', [['', 'hammasi'], ['faol', 'ochiq'], ['kutmoqda', 'kutayotgan'], ['blok', 'to‘xtatilgan']], 'Holati')),
    ),
    tanlov([['', 'Hammasi'], ['e', 'Erkaklar'], ['a', 'Ayollar']], '', (x) => ((f.jins = x), (f.sahifa = 1), yukla()), 'Jins'),
    royxat,
  );
  await yukla();
}

function azoOynasi(a, yangila) {
  const ish = (tana, xabar) =>
    bosilganda(async () => {
      await yubor(`/api/admin/azo/${a.id}`, tana);
      yop();
      xabarcha(xabar);
      await yangila();
    });
  const ism = h('input', { value: a.ism ?? '', maxlength: 40 });
  const yop = oyna(
    a.ism ?? a.tg_ism,
    h('p', { class: 'kichik xira' }, `Telegram: ${a.tg_ism}${a.username ? `, @${a.username}` : ''}. Qo‘shilgan: ${sanaMatn(kunRaqami(a.qoshilgan), true)}.`),
    a.royxat_vaqti ? h('form', { class: 'forma', onsubmit: (e) => ish({ ism: ism.value }, 'Ism o‘zgartirildi')(e) }, maydon('Reytingdagi ismi', ism), h('button', { class: 'tugma bosh', type: 'submit' }, 'Ismni saqlash')) : null,
    h(
      'div',
      { class: 'tugmalar' },
      !a.faol && a.royxat_vaqti ? h('button', { class: 'tugma', type: 'button', onclick: ish({ ozod: true }, 'Hisob ochildi') }, 'Do‘st shartisiz ochish') : null,
      a.royxat_vaqti ? h('button', { class: 'tugma bosh', type: 'button', onclick: ish({ jins: a.jins === 'e' ? 'a' : 'e' }, 'Reyting almashtirildi') }, a.jins === 'e' ? 'Ayollar reytingiga o‘tkazish' : 'Erkaklar reytingiga o‘tkazish') : null,
      h('button', { class: 'tugma bosh', type: 'button', onclick: ish({ admin: !a.admin }, a.admin ? 'Administratorlik olindi' : 'Administrator qilindi') }, a.admin ? 'Administratorlikni olish' : 'Administrator qilish'),
      h('button', { class: 'tugma xavfli', type: 'button', onclick: ish({ blok: !a.blok }, a.blok ? 'Hisob qayta ochildi' : 'Hisob to‘xtatildi') }, a.blok ? 'Qayta ochish' : 'To‘xtatish'),
    ),
  );
}

// ---------- Musobaqalar va arxiv ----------

async function musobaqalar(joy) {
  const d = await ol('/api/admin/musobaqalar');
  const yangila = () => musobaqalar(joy);
  const qator = (m) =>
    h(
      'li',
      null,
      h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '14px' } }, h('span', null, h('b', null, m.nom), h('br'), h('span', { class: 'kichik xira' }, `${sanaMatn(m.bosh, true)} — ${sanaMatn(m.oxir, true)}. Hisobot ertasi kuni ${soatMatn(m.muddat)} gacha. ${m.qatnashchi} qatnashchi.${m.yashirin ? ' Yashirilgan.' : ''}`))),
      h(
        'div',
        { class: 'tugmalar' },
        h('a', { class: 'tugma bosh kichkina', href: `#/musobaqa/${m.id}` }, 'Reyting'),
        m.tur === 'yil' ? null : h('button', { class: 'tugma bosh kichkina', type: 'button', onclick: () => musobaqaOynasi(d.bugun, yangila, m) }, 'Tahrirlash'),
        h('button', { class: 'tugma bosh kichkina', type: 'button', onclick: bosilganda(async () => (await yubor(`/api/admin/musobaqa/${m.id}`, { yashirin: !m.yashirin }), yangila())) }, m.yashirin ? 'Ko‘rsatish' : 'Yashirish'),
        m.tur === 'yil'
          ? null
          : h('button', { class: 'tugma xavfli kichkina', type: 'button', onclick: () => tasdiq(`«${m.nom}» o‘chirilsinmi?`, 'Reytingi ham o‘chadi, qaytarib bo‘lmaydi. Odamlarning hisobotlari joyida qoladi.', 'O‘chirish', async () => (await ochir(`/api/admin/musobaqa/${m.id}`).catch((e) => xabarcha(e.message, true)), yangila())) }, 'O‘chirish'),
      ),
    );
  const qism = (nom, r) => (r.length ? h('section', null, h('h2', null, nom), h('ul', { class: 'kitoblar' }, r.map(qator))) : null);
  joy.replaceChildren(
    h('div', null, h('button', { class: 'tugma', type: 'button', onclick: () => musobaqaOynasi(d.bugun, yangila) }, 'Yangi musobaqa')),
    ...[qism('Ochiq musobaqalar', d.musobaqalar.filter((m) => !m.arxiv)), qism('Arxiv', d.musobaqalar.filter((m) => m.arxiv))].filter(Boolean),
  );
}

function musobaqaOynasi(bugun, yangila, m = null) {
  const nom = h('input', { required: true, maxlength: 80, value: m?.nom ?? '' });
  const izoh = h('textarea', { maxlength: 600, value: m?.izoh ?? '' });
  const bosh = h('input', { type: 'date', required: true, value: kunIso(m?.bosh ?? bugun), disabled: !!m?.arxiv });
  const oxir = h('input', { type: 'date', required: true, value: kunIso(m?.oxir ?? bugun + 29), disabled: !!m?.arxiv });
  const muddat = h('select', { disabled: !!m?.arxiv }, Array.from({ length: 24 }, (_, i) => h('option', { value: i }, i ? `ertasi kuni ${soatMatn(i)} gacha` : 'shu kun yarim tungacha')));
  muddat.value = m?.muddat ?? 12;
  const xabar = h('input', { type: 'checkbox', checked: true, style: { width: '22px', height: '22px' } });
  const yop = oyna(
    m ? 'Musobaqani tahrirlash' : 'Yangi musobaqa',
    h(
      'form',
      {
        class: 'forma',
        onsubmit: bosilganda(async () => {
          const tana = { nom: nom.value, izoh: izoh.value, bosh: bosh.value, oxir: oxir.value, muddat: Number(muddat.value) };
          await yubor(m ? `/api/admin/musobaqa/${m.id}` : '/api/admin/musobaqa', m ? tana : { ...tana, xabar: xabar.checked });
          yop();
          xabarcha(m ? 'Saqlandi' : 'Musobaqa ochildi');
          await yangila();
        }),
      },
      maydon('Nomi', nom),
      h('div', { class: 'qator2' }, maydon('Boshlanishi', bosh), maydon('Tugashi', oxir)),
      maydon('Kunlik hisobot muddati', muddat),
      maydon('Izoh', izoh, 'Shartlari yoki sovrini bo‘lsa, shu yerga yozing.'),
      m ? null : h('label', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, xabar, 'Bot orqali hammaga xabar berilsin'),
      h('button', { class: 'tugma toliq', type: 'submit' }, m ? 'Saqlash' : 'Musobaqani ochish'),
    ),
  );
}

// ---------- Yangilik ----------

async function yangilik(joy) {
  const d = await ol('/api/admin/yangiliklar');
  const matn = h('textarea', { required: true, maxlength: 3000, style: { minHeight: '140px' } });
  let kimga = 'hamma';
  joy.replaceChildren(
    h(
      'form',
      {
        class: 'forma tor-ustun',
        onsubmit: bosilganda(async () => {
          const r = await yubor('/api/admin/yangilik', { matn: matn.value, kimga });
          xabarcha(`${r.soni} kishiga yuborilyapti`);
          await yangilik(joy);
        }),
      },
      maydon('Yangilik matni', matn, 'Bot orqali yuboriladi va saytning «Musobaqa» bo‘limida ko‘rinadi.'),
      tanlov([['hamma', 'Hammaga'], ['e', 'Erkaklarga'], ['a', 'Ayollarga']], kimga, (x) => (kimga = x), 'Kimga'),
      h('button', { class: 'tugma', type: 'submit' }, 'Yuborish'),
    ),
    d.yangiliklar.length
      ? h('section', { class: 'tor-ustun' }, h('h2', null, 'Yuborilganlar'), h('ul', { class: 'kitoblar' }, d.yangiliklar.map((y) => h('li', null, h('p', { style: { whiteSpace: 'pre-wrap' } }, y.matn), h('span', { class: 'kichik xira' }, `${sanaMatn(kunRaqami(y.vaqt))}, ${{ hamma: 'hammaga', e: 'erkaklarga', a: 'ayollarga' }[y.kimga]}, ${y.soni} kishi`), h('div', null, h('button', { class: 'yozuv-tugma xavfli kichik', type: 'button', onclick: bosilganda(async () => (await ochir(`/api/admin/yangilik/${y.id}`), yangilik(joy))) }, 'Saytdan olib tashlash'))))))
      : '',
  );
}

// ---------- Sozlamalar ----------

async function sozlama(joy) {
  const s = await ol('/api/admin/sozlama');
  const kirit = (k, q = {}) => h('input', { value: s[k], ...q });
  const m = { kanal: kirit('kanal', { placeholder: '@kanal_nomi' }), kanal_nomi: kirit('kanal_nomi', { maxlength: 60 }), dost_soni: kirit('dost_soni', { inputmode: 'numeric', maxlength: 2 }), muddat: kirit('muddat', { inputmode: 'numeric', maxlength: 2 }), uzrli_limit: kirit('uzrli_limit', { inputmode: 'numeric', maxlength: 2 }), maqsad: h('textarea', { value: s.maqsad, maxlength: 500 }) };
  const holatJoyi = h('ul', { class: 'kitoblar' }, h('li', { class: 'xira' }, 'Tekshirilyapti…'));
  joy.replaceChildren(
    h('section', { class: 'tor-ustun' }, h('h2', null, 'Tizim holati'), holatJoyi),
    h(
      'form',
      {
        class: 'forma tor-ustun',
        onsubmit: bosilganda(async () => {
          await yubor('/api/admin/sozlama', Object.fromEntries(Object.entries(m).map(([k, el]) => [k, el.value])));
          xabarcha('Saqlandi');
          await sozlama(joy);
        }),
      },
      h('h2', null, 'Ro‘yxatdan o‘tish'),
      h('div', { class: 'qator2' }, maydon('Kanal manzili', m.kanal, 'Bot shu kanalda administrator bo‘lishi kerak.'), maydon('Kanal nomi', m.kanal_nomi)),
      maydon('Nechta do‘st taklif qilish kerak', m.dost_soni, 'Sayt ham, bot ham shu raqamni o‘qiydi. 0 bo‘lsa, shart yo‘q.'),
      h('h2', null, 'Hisobot'),
      h('div', { class: 'qator2' }, maydon('Umumiy muddat, soat', m.muddat, 'Kechagi hisobot bugun shu soatgacha qabul qilinadi.'), maydon('Bir oyda uzrli kun', m.uzrli_limit, 'Ko‘pi bilan shuncha kun.')),
      maydon('Maqsad matni', m.maqsad, 'Bosh sahifada, profilda va botda ko‘rinadi.'),
      h('button', { class: 'tugma', type: 'submit' }, 'Saqlash'),
    ),
  );
  const t = await ol('/api/admin/holat');
  holatJoyi.replaceChildren(...t.holat.map((x) => h('li', null, h('span', null, h('b', null, `${x.nom}: `), x.ok ? 'ishlayapti' : h('span', { style: { color: 'var(--qizil)' } }, 'e’tibor kerak')), h('span', { class: 'kichik xira' }, x.matn))));
}
