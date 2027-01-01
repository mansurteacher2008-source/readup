// Server bilan aloqa. Namuna rejimida so‘rovlar internetga chiqmaydi: server kodi brauzerning o‘zida ishlaydi.
const KALIT = 'readup-kalit';
let kalit = null;
try {
  kalit = localStorage.getItem(KALIT);
} catch {}

export const aloqa = { namuna: null };
export const kirganmi = () => !!kalit;

export function kalitQoy(k) {
  kalit = k;
  if (aloqa.namuna) return;
  try {
    k ? localStorage.setItem(KALIT, k) : localStorage.removeItem(KALIT);
  } catch {}
}

async function sorov(usul, yol, tana) {
  const sozlash = {
    method: usul,
    headers: { ...(kalit ? { authorization: `Bearer ${kalit}` } : {}), ...(tana ? { 'content-type': 'application/json' } : {}) },
    ...(tana ? { body: JSON.stringify(tana) } : {}),
  };
  let r;
  try {
    r = aloqa.namuna ? await aloqa.namuna.fetch(yol, sozlash) : await fetch(window.READUP.api + yol, sozlash);
  } catch {
    throw new Error('Serverga ulanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring');
  }
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  const e = new Error(j?.xato ?? 'Server javob bermadi. Birozdan keyin qayta urinib ko‘ring');
  e.kod = j?.kod;
  e.status = r.status;
  throw e;
}

export const ol = (yol) => sorov('GET', yol);
export const yubor = (yol, tana = {}) => sorov('POST', yol, tana);
export const ochir = (yol) => sorov('DELETE', yol);
