// Vaqt bilan ishlash. Hamma hisob Toshkent vaqtida (UTC+5, yozgi vaqt yo‘q).
// «Kun raqami» — 1970-yil 1-yanvardan beri o‘tgan kunlar soni. Kunlarni qo‘shish va solishtirish oson bo‘lsin deb shunday saqlanadi.

export const SILJISH = 5 * 3600;

export const OYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const OY_QISQA = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const HAFTA = ['dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba', 'yakshanba'];
export const HAFTA_QISQA = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/** Hozirgi vaqt, soniyada. Sinovda env.SOAT orqali istalgan paytni berish mumkin. */
export const hozir = (env) => (env?.SOAT ? env.SOAT() : Math.floor(Date.now() / 1000));

export const kunRaqami = (sek) => Math.floor((sek + SILJISH) / 86400);
export const kunBoshi = (kun) => kun * 86400 - SILJISH;
export const soatRaqami = (sek) => Math.floor((((sek + SILJISH) % 86400) + 86400) % 86400 / 3600);

/** kun uchun hisobot shu paytgacha qabul qilinadi: ertasi kuni soat `soat` gacha. 0 bo‘lsa, yarim tungacha. */
export const muddat = (kun, soat) => kunBoshi(kun + 1) + soat * 3600;

export function sana(kun) {
  const d = new Date(kun * 86400000);
  return { yil: d.getUTCFullYear(), oy: d.getUTCMonth() + 1, kun: d.getUTCDate(), hafta: (d.getUTCDay() + 6) % 7 };
}

export const kunTop = (yil, oy, kun = 1) => Math.floor(Date.UTC(yil, oy - 1, kun) / 86400000);
export const oydagiKunlar = (yil, oy) => kunTop(oy === 12 ? yil + 1 : yil, oy === 12 ? 1 : oy + 1) - kunTop(yil, oy);

/** «1-yanvar» yoki yil bilan «1-yanvar 2027» */
export function sanaMatn(kun, yilBilan = false) {
  const s = sana(kun);
  return `${s.kun}-${OYLAR[s.oy - 1]}${yilBilan ? ` ${s.yil}` : ''}`;
}

/** «2027-01-31» → kun raqami; noto‘g‘ri bo‘lsa null */
export function isoKun(matn) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(matn ?? ''));
  if (!m) return null;
  const k = kunTop(+m[1], +m[2], +m[3]);
  const s = sana(k);
  return s.yil === +m[1] && s.oy === +m[2] && s.kun === +m[3] ? k : null;
}

export function kunIso(kun) {
  const s = sana(kun);
  return `${s.yil}-${String(s.oy).padStart(2, '0')}-${String(s.kun).padStart(2, '0')}`;
}

export const soatMatn = (soat) => `${String(soat).padStart(2, '0')}:00`;
