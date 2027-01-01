// Telegram bot. Alohida bazasi yo‘q: saytdagi jadvallarning o‘zini o‘qiydi va o‘sha yerga yozadi.

import { sozlamalar } from './baza.js';
import { hozir, kunRaqami, sana, sanaMatn, OYLAR, soatMatn } from './vaqt.js';
import { html } from './yordamchi.js';
import { azoTop, dostSoni, faollashtir, qadam } from './azo.js';
import { kanalHavola, kanalTekshir, saytTugma, tg } from './tg.js';
import { kirishKodi } from './kirish.js';
import { shaxsiyStatistika } from './api.js';
import { reyting } from './ball.js';

const yubor = (env, chat, matn, tugma = null) =>
  tg(env, 'sendMessage', {
    chat_id: chat,
    text: matn,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(tugma ? { reply_markup: { inline_keyboard: tugma } } : {}),
  });

export async function yangilanish(env, u) {
  if (u.my_chat_member) {
    const c = u.my_chat_member;
    if (c.chat?.type !== 'private') return;
    const yozaOladi = c.new_chat_member?.status === 'member' ? 1 : 0;
    await env.DB.prepare(`UPDATE azolar SET dm = ?2 WHERE tg_id = ?1`).bind(c.chat.id, yozaOladi).run();
    return;
  }
  if (u.callback_query) return tugmaBosildi(env, u.callback_query);
  const m = u.message;
  if (!m || m.chat?.type !== 'private' || !m.from || m.from.is_bot) return;

  const [, buyruq = '', qoshimcha = ''] = /^\/([a-z]+)(?:@\w+)?(?:\s+(\S+))?/i.exec(m.text ?? '') ?? [];
  const taklif = buyruq === 'start' && /^d_([A-Z0-9]{8})$/.exec(qoshimcha);
  const azo = await azoTop(env, m.from, taklif?.[1] ?? null);
  if (!azo.dm) {
    await env.DB.prepare(`UPDATE azolar SET dm = 1 WHERE id = ?1`).bind(azo.id).run();
    azo.dm = 1;
  }
  const chat = m.chat.id;

  if (azo.blok) return yubor(env, chat, 'Hisobingiz administrator tomonidan to‘xtatilgan.');
  if (buyruq === 'kod' || (buyruq === 'start' && qoshimcha === 'kirish')) return kodYubor(env, azo, chat);
  if (buyruq === 'yordam' || buyruq === 'help') return yordam(env, chat);

  if (!azo.admin) await kanalTekshir(env, azo);
  const q = qadam(azo);
  if (buyruq === 'taklif' && azo.royxat_vaqti) return taklifYubor(env, azo, chat);
  if (q !== 'tayyor' || !buyruq || buyruq === 'start') return bosh(env, azo, chat, q);

  if (buyruq === 'stat') return statYubor(env, azo, chat);
  if (buyruq === 'musobaqa') return musobaqaYubor(env, azo, chat);
  if (buyruq === 'eslatma') return eslatmaYubor(env, azo, chat);
  return bosh(env, azo, chat, q);
}

async function bosh(env, azo, chat, q) {
  const s = await sozlamalar(env);
  if (q === 'kanal')
    return yubor(
      env,
      chat,
      `<b>READUP</b>\n${html(s.maqsad)}.\n\nRo‘yxatdan o‘tish uchun avval «${html(s.kanal_nomi)}» kanaliga a’zo bo‘ling, keyin «Tekshirish» tugmasini bosing.`,
      [[{ text: `«${s.kanal_nomi}» kanali`, url: kanalHavola(s) ?? env.SAYT }], [{ text: 'Tekshirish', callback_data: 'kanal' }]],
    );
  if (q === 'ism')
    return yubor(
      env,
      chat,
      `<b>READUP</b>\n${html(s.maqsad)}.\n\nEndi ismingizni yozib, ro‘yxatdan o‘tishni tugating.`,
      [[saytTugma(env, 'Ro‘yxatdan o‘tish')]],
    );
  if (q === 'dost') return taklifYubor(env, azo, chat);
  return yubor(env, chat, `Salom, ${html(azo.ism)}. Bugungi hisobotni shu yerdan yozing.`, [
    [saytTugma(env, 'Hisobot yozish')],
    [
      { text: 'Statistikam', callback_data: 'stat' },
      { text: 'Musobaqa', callback_data: 'musobaqa' },
    ],
    [
      { text: 'Do‘st taklif qilish', callback_data: 'taklif' },
      { text: 'Eslatma vaqti', callback_data: 'eslatma' },
    ],
  ]);
}

async function tugmaBosildi(env, c) {
  const chat = c.message?.chat?.id;
  const javob = (matn = '', ogoh = false) => tg(env, 'answerCallbackQuery', { callback_query_id: c.id, text: matn, show_alert: ogoh });
  if (!chat || c.message.chat.type !== 'private') return javob();
  const azo = await azoTop(env, c.from);
  if (azo.blok) return javob('Hisobingiz to‘xtatilgan', true);
  const d = c.data ?? '';

  if (d === 'kanal') {
    const k = await kanalTekshir(env, azo, true);
    if (k === 'yoq') return javob('Siz hali kanalga a’zo emassiz. A’zo bo‘lib, yana bosing.', true);
    if (k === 'xato') return javob('Hozir tekshirib bo‘lmadi. Birozdan keyin qayta bosing.', true);
    await faollashtir(env, azo);
    await javob('A’zolik tasdiqlandi');
    return bosh(env, azo, chat, qadam(azo));
  }

  if (!azo.admin) await kanalTekshir(env, azo);
  const q = qadam(azo);
  if (q !== 'tayyor') {
    await javob();
    return bosh(env, azo, chat, q);
  }
  const soat = /^soat:(\d{1,2}|yoq)$/.exec(d);
  if (soat) {
    const v = soat[1] === 'yoq' ? null : Number(soat[1]);
    if (v !== null && v > 23) return javob();
    await env.DB.prepare(`UPDATE azolar SET eslatma_soat = ?2 WHERE id = ?1`).bind(azo.id, v).run();
    await javob(v === null ? 'Eslatma o‘chirildi' : `Eslatma soat ${soatMatn(v)} da keladi`);
    azo.eslatma_soat = v;
    return tg(env, 'editMessageText', {
      chat_id: chat,
      message_id: c.message.message_id,
      text: eslatmaMatni(azo),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: eslatmaTugmalari(azo) },
    });
  }
  await javob();
  if (d === 'stat') return statYubor(env, azo, chat);
  if (d === 'musobaqa') return musobaqaYubor(env, azo, chat);
  if (d === 'taklif') return taklifYubor(env, azo, chat);
  if (d === 'eslatma') return eslatmaYubor(env, azo, chat);
}

async function kodYubor(env, azo, chat) {
  const kod = await kirishKodi(env, azo.id);
  return yubor(
    env,
    chat,
    `Saytga kirish kodi: <code>${kod}</code>\n\nKod 10 daqiqa ishlaydi va bir marta yaraydi. Uni hech kimga bermang: kimda bo‘lsa, hisobingizga o‘sha kiradi.`,
    [[{ text: 'Shu kod bilan saytga kirish', url: `${env.SAYT}#kod=${kod}` }]],
  );
}

async function taklifYubor(env, azo, chat) {
  const s = await sozlamalar(env);
  const havola = `https://t.me/${s.bot}?start=d_${azo.taklif_kodi}`;
  const soni = await dostSoni(env, azo.id);
  const kerak = Number(s.dost_soni);
  const holat = azo.faol
    ? `Shu havola orqali qo‘shilganlar: ${soni}`
    : `Hisobingiz ochilishi uchun ${kerak} ta do‘st qo‘shilishi kerak. Hozircha: ${soni}.\nDo‘stingiz ro‘yxatdan o‘tib, kanalga a’zo bo‘lishi bilan hisobingiz ochiladi.`;
  return yubor(env, chat, `Taklif havolangiz:\n${havola}\n\n${holat}`, [
    [
      {
        text: 'Do‘stga yuborish',
        url: `https://t.me/share/url?url=${encodeURIComponent(havola)}&text=${encodeURIComponent('READUP’da har kuni oz bo‘lsa ham kitob o‘qiyapman. Birga o‘qiymizmi?')}`,
      },
    ],
  ]);
}

async function statYubor(env, azo, chat) {
  const s = await shaxsiyStatistika(env, azo);
  const { yil, oy } = sana(s.bugun);
  const shuOy = s.oylik[oy - 1];
  const shuYil = s.yillik.find((y) => y.yil === yil);
  const bugungi = s.kunlik.at(-1).bet;
  return yubor(
    env,
    chat,
    `<b>Statistikangiz</b>\n\nBugun: ${bugungi} bet\n${OYLAR[oy - 1][0].toUpperCase()}${OYLAR[oy - 1].slice(1)}: ${shuOy.bet} bet, ${shuOy.kun} kun\n${yil}-yil: ${shuYil.bet} bet, ${shuYil.kun} kun\nUzluksiz: ${s.uzluksiz} kun`,
    [[saytTugma(env, 'To‘liq statistika', '#/statistika')]],
  );
}

async function musobaqaYubor(env, azo, chat) {
  const bugun = kunRaqami(hozir(env));
  const { results } = await env.DB.prepare(
    `SELECT id, nom, bosh, oxir, muddat, tur FROM musobaqalar WHERE arxiv = 0 AND yashirin = 0 AND oxir >= ?1 ORDER BY tur, bosh LIMIT 6`,
  )
    .bind(bugun - 1)
    .all();
  if (!results.length) return yubor(env, chat, 'Hozircha musobaqa yo‘q. Boshlanganda shu yerda xabar beramiz.');
  const qism = [];
  for (const m of results) {
    let q = `<b>${html(m.nom)}</b>\n${sanaMatn(m.bosh)} — ${sanaMatn(m.oxir)}`;
    if (m.bosh > bugun) q += `\nBoshlanishiga ${m.bosh - bugun} kun qoldi`;
    else {
      const r = await reyting(env, m.id, azo.jins);
      const men = r.find((x) => x.azo_id === azo.id);
      q += men ? `\nO‘rningiz: ${men.orin} (${r.length} kishidan), ${men.ball} ball` : '\nHali ballingiz yo‘q. Bugungi hisobot bilan boshlang';
    }
    qism.push(q);
  }
  return yubor(env, chat, qism.join('\n\n'), [[saytTugma(env, 'Reytingni ko‘rish', '#/musobaqa')]]);
}

const ESLATMA_SOATLARI = [7, 12, 18, 20, 21, 22];
const eslatmaMatni = (azo) =>
  (azo.eslatma_soat === null ? 'Eslatma o‘chiq.' : `Eslatma har kuni soat ${soatMatn(azo.eslatma_soat)} da keladi.`) +
  ' Shu kunning hisoboti yozilgan bo‘lsa, eslatma kelmaydi.\n\nQaysi vaqt qulay?';
const eslatmaTugmalari = (azo) => [
  ...[ESLATMA_SOATLARI.slice(0, 3), ESLATMA_SOATLARI.slice(3)].map((q) =>
    q.map((s) => ({ text: `${azo.eslatma_soat === s ? '✓ ' : ''}${soatMatn(s)}`, callback_data: `soat:${s}` })),
  ),
  [{ text: `${azo.eslatma_soat === null ? '✓ ' : ''}Eslatma kerak emas`, callback_data: 'soat:yoq' }],
];
const eslatmaYubor = (env, azo, chat) => yubor(env, chat, eslatmaMatni(azo), eslatmaTugmalari(azo));

const yordam = (env, chat) =>
  yubor(
    env,
    chat,
    'Har kuni o‘qigan betlaringizni saytda yozasiz: qaysi kitob, nechanchi betdan nechanchi betgacha.\n\n' +
      'Hisobot berilgan har kun 1 ball. Necha bet o‘qiganingiz ballni o‘zgartirmaydi, muhimi uzilmaslik. Ball teng kelsa, kunlik o‘rtacha bet hal qiladi.\n\n' +
      'Avval hisoblangan betlar qayta sanalmaydi. Sayt va bot bitta bazada ishlaydi, hisobotni bir marta yozish kifoya.',
    [[saytTugma(env)]],
  );
