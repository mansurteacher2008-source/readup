// Kichik yordamchilar: xato turi, tasodifiy kod, xesh, matnni tozalash.

/** Foydalanuvchiga ko‘rsatiladigan xato. `kod` bo‘yicha sayt qaysi ekranni ochishni biladi. */
export class Xato extends Error {
  constructor(status, matn, kod = null) {
    super(matn);
    this.status = status;
    this.kod = kod;
  }
}

const enc = new TextEncoder();

export const bayt16 = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(matn) {
  return bayt16(await crypto.subtle.digest('SHA-256', enc.encode(matn)));
}

export async function hmac(kalitBayt, matn) {
  const k = await crypto.subtle.importKey('raw', kalitBayt, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(matn)));
}

// Chalkashadigan belgilar (0 va O, 1, I va L) yo‘q
const ALIFBO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function tasodifiyKod(uzunlik) {
  let kod = '';
  while (kod.length < uzunlik) {
    for (const b of crypto.getRandomValues(new Uint8Array(uzunlik * 2))) {
      // 248 = 31 * 8: qoldiq hisobida hamma harf teng ehtimolda chiqishi uchun
      if (b < 248 && kod.length < uzunlik) kod += ALIFBO[b % 31];
    }
  }
  return kod;
}

export const tasodifiyToken = () => bayt16(crypto.getRandomValues(new Uint8Array(32)));

/** Ko‘rinmas belgilar va ortiqcha bo‘shliqlarni olib tashlaydi. */
export const tozala = (matn, uzunlik = 200) =>
  String(matn ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, uzunlik);

/** Qatorlari saqlanadigan uzun matn (yangilik, izoh) */
export const tozalaMatn = (matn, uzunlik = 3000) =>
  String(matn ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, uzunlik);

/** Kitob nomini solishtirish kaliti: «O‘tkan kunlar», "O'tkan  Kunlar!" va «otkan kunlar» bitta kitob. */
export const kitobKaliti = (nom) =>
  tozala(nom)
    .toLowerCase()
    .replace(/\p{Lm}/gu, '') // oʻ va gʻ dagi belgi Unicode’da «harf» sanaladi
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Telegram HTML matni uchun */
export const html = (matn) => String(matn ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function butun(qiymat, eng_kam, eng_kop) {
  const n = typeof qiymat === 'number' ? qiymat : /^-?\d+$/.test(String(qiymat ?? '').trim()) ? Number(qiymat) : NaN;
  return Number.isInteger(n) && n >= eng_kam && n <= eng_kop ? n : null;
}
