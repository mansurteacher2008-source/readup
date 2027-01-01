// Bosh sahifa: kirmagan odam ko‘radigan joy.
import { h, varaqa } from './ui.js';
import { kunTop, oydagiKunlar, sana } from '../server/src/vaqt.js';

export const MAQSAD = 'Maqsadimiz — mutolaa orqali intizomga erishish. Har kuni oz bo‘lsa ham kitob o‘qish, muntazamlikni saqlash va o‘z ustimizda ishlash';

export function boshSahifa({ maqsad = MAQSAD, bugun, amal }) {
  const [birinchi, ...qolgan] = maqsad.split('. ');
  const s = sana(bugun);
  const bosh = kunTop(s.yil, s.oy);
  const soni = oydagiKunlar(s.yil, s.oy);
  // Namuna varaqa: to‘liq bir oy qanday ko‘rinishini ko‘rsatadi
  const muhrlar = new Map();
  for (let i = 0; i < soni; i++) if (![5, 13, 22].includes(i)) muhrlar.set(bosh + i, 'hisobot berilgan kun');
  return [
    h('div', { class: 'kirish' },
      h('div', { class: 'kirish-ichi' },
        h('div', { class: 'nom' }, 'READUP'),
        h('div', null, h('h1', null, `${birinchi}.`), qolgan.length ? h('p', { class: 'davomi' }, `${qolgan.join('. ')}.`) : null, h('div', { style: { marginTop: '28px' } }, amal)),
        varaqa({ bosh, soni, bugun: bosh - 1, muhrlar, oxirida: 'Har hisobotli kunga bitta muhr tushadi.' }))),
    h('section', { class: 'qoida' },
      h('h2', null, 'Qanday ishlaydi'),
      h('ol', null,
        h('li', null, h('h3', null, 'O‘qigan betlaringizni yozasiz'), h('p', null, 'Qaysi kitob, nechanchi betdan nechanchi betgacha. Avval hisoblangan betlar qayta sanalmaydi.')),
        h('li', null, h('h3', null, 'Har kuni 1 ball'), h('p', null, 'Besh bet ham, ellik bet ham bir kun uchun 1 ball. Ko‘p o‘qigan emas, uzilmagan oldinda bo‘ladi.')),
        h('li', null, h('h3', null, 'Musobaqada birga o‘qiysiz'), h('p', null, 'Erkaklar va ayollar reytingi alohida. Boshqalar faqat ismingiz, o‘rningiz va ballingizni ko‘radi.')))),
  ];
}
