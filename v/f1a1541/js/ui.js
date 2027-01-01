// Sahifa qismlarini yasash: element, oyna, xabarcha, varaqa, kitob chizig‘i, ustunlar.

import { HAFTA, HAFTA_QISQA, OYLAR, OY_QISQA, sana, sanaMatn } from '../server/src/vaqt.js';

const SVG = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline']);

/** Element yasaydi. Matn har doim matn bo‘lib qo‘yiladi (innerHTML ishlatilmaydi), shuning uchun yozilgan narsa kodga aylanmaydi. */
export function h(teg, atr, ...bola) {
  const el = SVG.has(teg) ? document.createElementNS('http://www.w3.org/2000/svg', teg) : document.createElement(teg);
  for (const [k, v] of Object.entries(atr ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...bola.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export const son = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const kattaBosh = (s) => s[0].toUpperCase() + s.slice(1);
export const kunNomi = (kun) => `${kattaBosh(HAFTA[sana(kun).hafta])}, ${sanaMatn(kun)}`;

const IKON = {
  bugun: 'M6 3h9l4 4v14H6zM15 3v4h4M9.5 12h6M9.5 16h6',
  statistika: 'M5 20V11M12 20V4M19 20v-6M3 20h18',
  musobaqa: 'M4 20v-6h5v6M9 20V8h6v12M15 20v-9h5v9M3 20h18M12 3v2',
  taklif: 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M3 20c0-4 3-6 7-6 1.5 0 2.8.3 3.9.8M18 14v6M15 17h6',
  profil: 'M12 12a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4M4 21c0-4.5 3.5-6.6 8-6.6s8 2.1 8 6.6',
};
export const ikon = (nom) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: IKON[nom] }));

// ---------- Xabarcha va oyna ----------

let taymer;
export function xabarcha(matn, xato = false) {
  document.querySelector('.xabarcha')?.remove();
  const el = h('div', { class: `xabarcha${xato ? ' xato' : ''}`, role: xato ? 'alert' : 'status' }, matn);
  document.body.append(el);
  clearTimeout(taymer);
  taymer = setTimeout(() => el.remove(), xato ? 6000 : 3500);
}

export function oyna(sarlavha, ...ichi) {
  const d = h('dialog', { 'aria-label': sarlavha });
  const yop = () => d.close();
  d.append(
    h('div', { class: 'oyna' }, h('div', { class: 'oyna-tepa' }, h('h2', null, sarlavha), h('button', { class: 'yopish', type: 'button', 'aria-label': 'Yopish', onclick: yop }, '×')), ...ichi),
  );
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => e.target === d && yop());
  document.body.append(d);
  d.showModal();
  return yop;
}

export function tasdiq(savol, izoh, tugma, ish) {
  const yop = oyna(
    savol,
    h('p', null, izoh),
    h(
      'div',
      { class: 'tugmalar' },
      h('button', { class: 'tugma xavfli', type: 'button', onclick: async () => (yop(), ish()) }, tugma),
      h('button', { class: 'tugma bosh', type: 'button', onclick: () => yop() }, 'Bekor qilish'),
    ),
  );
}

export const maydon = (nom, kirit, izoh) => h('label', { class: 'maydon' }, h('span', null, nom), kirit, izoh && h('small', null, izoh));

export function tanlov(variantlar, tanlangan, ozgardi, nomi) {
  const el = h('div', { class: 'tanlov', role: 'group', 'aria-label': nomi });
  for (const [q, matn] of variantlar)
    el.append(
      h('button', {
        type: 'button',
        'aria-pressed': String(q === tanlangan),
        onclick(e) {
          for (const b of el.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
          ozgardi(q);
        },
      }, matn),
    );
  return el;
}

/** Tugma bosilganda ish tugaguncha qayta bosilmaydi, xato chiqsa o‘zbekcha ko‘rsatiladi. */
export const bosilganda = (ish) => async (e) => {
  e?.preventDefault?.();
  const b = e?.submitter ?? e?.currentTarget;
  if (b?.tagName === 'BUTTON') b.disabled = true;
  try {
    await ish(e);
  } catch (x) {
    xabarcha(x.message, true);
  } finally {
    if (b?.tagName === 'BUTTON') b.disabled = false;
  }
};

// ---------- Kitob chizig‘i: qaysi betlar o‘qilgani ----------

export function kitobChizigi({ bet, oraliq, dan, gacha }) {
  const eng = bet || Math.max(50, Math.ceil(Math.max(gacha ?? 0, ...oraliq.map((o) => o[1]), 1) * 1.2));
  const bolak = (a, b, tur) => h('span', { class: tur, style: { left: `${((a - 1) / eng) * 100}%`, width: `${((b - a + 1) / eng) * 100}%` } });
  const el = h('div', { class: 'chiziq', role: 'img', 'aria-label': oraliq.length ? `O‘qilgan betlar: ${oraliq.map((o) => o.join('–')).join(', ')}` : 'Hali bet o‘qilmagan' });
  for (const [a, b] of oraliq) el.append(bolak(a, b, 'oqilgan'));
  if (dan && gacha >= dan) {
    const g = Math.min(gacha, eng);
    el.append(bolak(dan, g, 'yangi'));
    for (const [a, b] of oraliq) if (Math.max(a, dan) <= Math.min(b, g)) el.append(bolak(Math.max(a, dan), Math.min(b, g), 'takror'));
  }
  return h('div', null, el, h('div', { class: 'chiziq-tagi' }, h('span', null, '1-bet'), h('span', null, bet ? `${bet}-bet` : 'jami beti yozilmagan')));
}

export function yangiBetlar(oraliq, dan, gacha) {
  let n = gacha - dan + 1;
  for (const [a, b] of oraliq) n -= Math.max(0, Math.min(b, gacha) - Math.max(a, dan) + 1);
  return n;
}

// ---------- Muddat varaqasi ----------

/** muhrlar: Map(kun → izoh). Har bir muhr bir xil ko‘rinadi; izoh faqat egasi kunni bossa chiqadi. */
export function varaqa({ bosh, soni, bugun, muhrlar, oxirida, yangiKun, varaqla }) {
  const s = sana(bosh);
  const izoh = h('p', { class: 'varaqa-izoh', 'aria-live': 'polite' }, oxirida);
  const panjara = h('div', { class: 'varaqa-panjara' }, HAFTA_QISQA.map((x) => h('div', { class: 'hafta' }, x)));
  for (let i = 0; i < s.hafta; i++) panjara.append(h('div', { class: 'kun' }));
  for (let i = 0; i < soni; i++) {
    const kun = bosh + i;
    const m = muhrlar.get(kun);
    const burchak = ((kun * 7919) % 11) - 5;
    panjara.append(
      h(
        'button',
        {
          type: 'button',
          class: `kun${kun === bugun ? ' bugungi' : ''}${kun > bugun ? ' kelmagan' : ''}`,
          'aria-label': `${sanaMatn(kun)}: ${m ?? (kun > bugun ? 'hali kelmagan' : 'hisobot yo‘q')}`,
          onclick: () => (izoh.textContent = `${kattaBosh(sanaMatn(kun))}: ${m ?? (kun > bugun ? 'hali kelmagan' : 'hisobot yo‘q')}`),
        },
        m
          ? h('span', { class: `muhr${kun === yangiKun ? ' yangi' : ''}`, style: { rotate: `${burchak}deg`, opacity: 0.8 + ((kun * 31) % 5) / 25 } }, `${i + 1}`, h('small', null, OY_QISQA[s.oy - 1]))
          : `${i + 1}`,
      ),
    );
  }
  return h('section', { class: 'varaqa', 'aria-label': 'Oy varaqasi' }, h(
      'div',
      { class: 'varaqa-tepa' },
      h(
        'span',
        { class: 'oy' },
        varaqla && h('button', { type: 'button', 'aria-label': 'Oldingi oy', onclick: () => varaqla(-1) }, '‹'),
        h('b', null, `${kattaBosh(OYLAR[s.oy - 1])} ${s.yil}`),
        varaqla && h('button', { type: 'button', 'aria-label': 'Keyingi oy', disabled: bosh + soni > bugun, onclick: () => varaqla(1) }, '›'),
      ),
      h('span', null, `${muhrlar.size} kun`),
    ), panjara, izoh);
}

// ---------- Ustunli diagramma (bitta qator ma’lumot, bitta rang) ----------

export function ustunlar(qatorlar, { nomi }) {
  const eng = Math.max(1, ...qatorlar.map((q) => q.qiymat));
  const izoh = h('p', { class: 'kichik', 'aria-live': 'polite' }, 'Ustunni bossangiz, aniq son chiqadi.');
  const el = h('div', { class: 'ustunlar', role: 'group', 'aria-label': nomi });
  for (const q of qatorlar)
    el.append(
      h(
        'button',
        {
          type: 'button',
          title: q.izoh,
          'aria-label': q.izoh,
          'aria-pressed': 'false',
          onclick(e) {
            for (const b of el.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
            izoh.textContent = q.izoh;
          },
        },
        h('i', { style: { height: q.qiymat ? `${Math.max(2, (q.qiymat / eng) * 100)}%` : '0' } }),
      ),
    );
  return h('figure', null, el, h('div', { class: 'ustun-tagi', 'aria-hidden': 'true' }, qatorlar.map((q) => h('span', null, q.tagi ?? ''))), izoh);
}

export const kopiya = async (matn) => {
  try {
    await navigator.clipboard.writeText(matn);
  } catch {
    const t = h('textarea', { value: matn, style: { position: 'fixed', opacity: 0 } });
    document.body.append(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  xabarcha('Nusxa olindi');
};
