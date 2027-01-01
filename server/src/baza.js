// Bitta umumiy baza. Sayt ham, bot ham faqat shu jadvallar bilan ishlaydi.

export const SXEMA_RAQAMI = 1;

export const SXEMA = [
  `CREATE TABLE IF NOT EXISTS sozlamalar (kalit TEXT PRIMARY KEY, qiymat TEXT NOT NULL)`,

  `CREATE TABLE IF NOT EXISTS azolar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_id INTEGER UNIQUE,
    tg_ism TEXT NOT NULL DEFAULT '',
    username TEXT,
    ism TEXT,
    jins TEXT CHECK (jins IN ('e', 'a')),
    admin INTEGER NOT NULL DEFAULT 0,
    blok INTEGER NOT NULL DEFAULT 0,
    ozod INTEGER NOT NULL DEFAULT 0,
    faol INTEGER NOT NULL DEFAULT 0,
    royxat_vaqti INTEGER,
    taklif_kodi TEXT NOT NULL UNIQUE,
    taklif_qilgan INTEGER,
    kanalda INTEGER NOT NULL DEFAULT 0,
    kanal_vaqti INTEGER NOT NULL DEFAULT 0,
    eslatma_soat INTEGER DEFAULT 21,
    dm INTEGER NOT NULL DEFAULT 0,
    sir TEXT,
    qoshilgan INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS azo_taklif ON azolar (taklif_qilgan)`,
  `CREATE INDEX IF NOT EXISTS azo_eslatma ON azolar (eslatma_soat, id)`,

  `CREATE TABLE IF NOT EXISTS sessiyalar (hash TEXT PRIMARY KEY, azo_id INTEGER NOT NULL, tugash INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessiya_azo ON sessiyalar (azo_id)`,
  `CREATE TABLE IF NOT EXISTS kodlar (hash TEXT PRIMARY KEY, azo_id INTEGER NOT NULL, tugash INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS urinishlar (kalit TEXT PRIMARY KEY, soni INTEGER NOT NULL, tugash INTEGER NOT NULL)`,

  `CREATE TABLE IF NOT EXISTS kitoblar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    azo_id INTEGER NOT NULL,
    nom TEXT NOT NULL,
    muallif TEXT NOT NULL DEFAULT '',
    kalit TEXT NOT NULL,
    bet INTEGER,
    qoshilgan INTEGER NOT NULL,
    UNIQUE (azo_id, kalit)
  )`,

  `CREATE TABLE IF NOT EXISTS hisobotlar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    azo_id INTEGER NOT NULL,
    kitob_id INTEGER NOT NULL,
    kun INTEGER NOT NULL,
    dan INTEGER NOT NULL,
    gacha INTEGER NOT NULL,
    yangi INTEGER NOT NULL,
    vaqt INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS hisobot_azo ON hisobotlar (azo_id, kun)`,
  `CREATE INDEX IF NOT EXISTS hisobot_kitob ON hisobotlar (kitob_id, dan, gacha)`,
  `CREATE INDEX IF NOT EXISTS hisobot_kun ON hisobotlar (kun)`,

  `CREATE TABLE IF NOT EXISTS musobaqalar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    izoh TEXT NOT NULL DEFAULT '',
    bosh INTEGER NOT NULL,
    oxir INTEGER NOT NULL,
    muddat INTEGER NOT NULL DEFAULT 12,
    tur TEXT NOT NULL DEFAULT 'oddiy',
    arxiv INTEGER NOT NULL DEFAULT 0,
    yashirin INTEGER NOT NULL DEFAULT 0,
    xabar INTEGER NOT NULL DEFAULT 0,
    qayta INTEGER,
    yaratilgan INTEGER NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS natijalar (
    musobaqa_id INTEGER NOT NULL,
    azo_id INTEGER NOT NULL,
    jins TEXT NOT NULL,
    ball INTEGER NOT NULL,
    ortacha REAL NOT NULL,
    PRIMARY KEY (musobaqa_id, azo_id)
  ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS natija_reyting ON natijalar (musobaqa_id, jins, ball DESC, ortacha DESC)`,
  `CREATE INDEX IF NOT EXISTS natija_azo ON natijalar (azo_id)`,

  `CREATE TABLE IF NOT EXISTS navbat (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    azo_id INTEGER NOT NULL,
    matn TEXT NOT NULL,
    tugma TEXT,
    keyin INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS navbat_keyin ON navbat (keyin, id)`,

  `CREATE TABLE IF NOT EXISTS yangiliklar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matn TEXT NOT NULL,
    kimga TEXT NOT NULL,
    soni INTEGER NOT NULL DEFAULT 0,
    vaqt INTEGER NOT NULL
  )`,
];

export const SOZLAMA_ASOSIY = {
  maqsad:
    'Maqsadimiz — mutolaa orqali intizomga erishish. Har kuni oz bo‘lsa ham kitob o‘qish, muntazamlikni saqlash va o‘z ustimizda ishlash',
  kanal: '', // masalan @kanal_nomi; bo‘sh bo‘lsa, a’zolik tekshirilmaydi
  kanal_nomi: 'Soliha Umar',
  dost_soni: '1',
  muddat: '12', // musobaqadan tashqari kunlarda ham hisobot ertasi kuni shu soatgacha
  uzrli_limit: '10', // bir oyda ko‘pi bilan shuncha uzrli kun
  bot: '',
  webhook: '',
  eslatma_kursor: '',
  tozalash: '',
};

const tayyor = new WeakSet();

/** Birinchi so‘rovda jadvallarni o‘zi yaratadi, alohida buyruq kerak emas. */
export async function bazaTayyorla(env) {
  if (tayyor.has(env.DB)) return;
  let raqam = 0;
  try {
    const q = await env.DB.prepare(`SELECT qiymat FROM sozlamalar WHERE kalit = 'sxema'`).first();
    raqam = Number(q?.qiymat ?? 0);
  } catch {
    raqam = 0; // jadval hali yo‘q
  }
  if (raqam < SXEMA_RAQAMI) {
    await env.DB.batch([
      ...SXEMA.map((s) => env.DB.prepare(s)),
      env.DB.prepare(`INSERT INTO sozlamalar (kalit, qiymat) VALUES ('sxema', ?1) ON CONFLICT (kalit) DO UPDATE SET qiymat = ?1`).bind(
        String(SXEMA_RAQAMI),
      ),
    ]);
  }
  tayyor.add(env.DB);
}

// ---------- Sozlamalar (30 soniya xotirada turadi) ----------

const sozlamaXotira = new WeakMap();

export async function sozlamalar(env) {
  const x = sozlamaXotira.get(env.DB);
  if (x && x.vaqt > Date.now() - 30000) return x.qiymat;
  const { results } = await env.DB.prepare(`SELECT kalit, qiymat FROM sozlamalar`).all();
  const qiymat = { ...SOZLAMA_ASOSIY };
  for (const r of results) qiymat[r.kalit] = r.qiymat;
  sozlamaXotira.set(env.DB, { vaqt: Date.now(), qiymat });
  return qiymat;
}

export async function sozlamaYoz(env, yangi) {
  const juftlar = Object.entries(yangi);
  if (!juftlar.length) return;
  await env.DB.batch(
    juftlar.map(([k, v]) =>
      env.DB.prepare(`INSERT INTO sozlamalar (kalit, qiymat) VALUES (?1, ?2) ON CONFLICT (kalit) DO UPDATE SET qiymat = ?2`).bind(k, String(v)),
    ),
  );
  sozlamaXotira.delete(env.DB);
}
