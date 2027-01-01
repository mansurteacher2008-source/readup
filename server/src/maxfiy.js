// «Uzrli kun» belgisi bazada ochiq yotmaydi: har bir a’zoda bir xil uzunlikdagi shifrlangan yozuv bor
// (erkaklarda ham, belgi qo‘ymaganlarda ham). Shuning uchun jadvalga qarab kimda belgi borligini bilib bo‘lmaydi.
// Kalit (SIR_KALIT) bazada emas, serverning maxfiy sozlamasida turadi.

const SOATLAR = 500; // 0-katak: nechta kun yozilgan; qolganlari: kun raqamlari
const BOSHI = 20000; // kun raqami 16 bitga sig‘ishi uchun shu songa kamaytirib yoziladi

const kalitlar = new Map();

async function kalit(env) {
  const hex = env.SIR_KALIT;
  if (!/^[0-9a-f]{64}$/i.test(hex ?? '')) throw new Error('SIR_KALIT o‘rnatilmagan yoki noto‘g‘ri');
  if (!kalitlar.has(hex)) {
    const bayt = Uint8Array.from(hex.match(/../g), (x) => parseInt(x, 16));
    kalitlar.set(hex, crypto.subtle.importKey('raw', bayt, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  return kalitlar.get(hex);
}

const b64 = (bayt) => btoa(String.fromCharCode(...bayt));
const b64Och = (matn) => Uint8Array.from(atob(matn), (c) => c.charCodeAt(0));
const egasi = (azoId) => new TextEncoder().encode(`readup:${azoId}`);

/** Kunlar to‘plamini shifrlaydi. Yozuv egasining raqamiga bog‘langan: boshqa odamga ko‘chirib bo‘lmaydi. */
export async function sirYop(env, azoId, kunlar) {
  const royxat = [...kunlar].sort((a, b) => a - b).slice(-(SOATLAR - 1));
  const ochiq = new Uint16Array(SOATLAR);
  ochiq[0] = royxat.length;
  royxat.forEach((k, i) => (ochiq[i + 1] = k - BOSHI));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const yopiq = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: egasi(azoId) }, await kalit(env), ochiq),
  );
  const hammasi = new Uint8Array(12 + yopiq.length);
  hammasi.set(iv);
  hammasi.set(yopiq, 12);
  return b64(hammasi);
}

/** Faqat egasining o‘z sahifasi va ball hisoblash uchun ochiladi. */
export async function sirOch(env, azo) {
  if (azo.jins !== 'a' || !azo.sir) return new Set();
  const hammasi = b64Och(azo.sir);
  const ochiq = new Uint16Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: hammasi.slice(0, 12), additionalData: egasi(azo.id) },
      await kalit(env),
      hammasi.slice(12),
    ),
  );
  return new Set([...ochiq.slice(1, 1 + ochiq[0])].map((k) => k + BOSHI));
}
