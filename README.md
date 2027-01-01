# READUP

Mutolaa intizomi platformasi: sayt va Telegram bot, ikkalasi bitta bazada.

Sayt: https://mansurteacher2008-source.github.io/readup/

> Maqsadimiz — mutolaa orqali intizomga erishish. Har kuni oz bo‘lsa ham kitob o‘qish, muntazamlikni saqlash va o‘z ustimizda ishlash.

## Hozirgi holat

Server ulanmagan bo‘lsa, sayt **namuna rejimida** ochiladi: o‘sha server kodi brauzerning o‘zida, o‘ylab topilgan odamlar bilan ishlaydi. Yozilgan narsa saqlanmaydi.

## Haqiqiy ishga tushirish

Ikkita maxfiy qiymat kerak. Ikkalasi ham shu sahifada qo‘shiladi: [Settings → Secrets → New repository secret](https://github.com/mansurteacher2008-source/readup/settings/secrets/actions/new). Ularni hech kimga yubormang, chatga ham yozmang.

1. **BOT_TOKEN.** Telegram’da [@BotFather](https://t.me/BotFather) ga `/newbot` yozing, botga nom bering, chiqqan tokenni nusxalang.
2. **CLOUDFLARE_API_TOKEN.** [cloudflare.com](https://dash.cloudflare.com/sign-up) da bepul hisob oching (karta kerak emas). Keyin [shu havolani](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=*&zoneId=all&name=READUP) oching: ruxsatlar belgilangan bo‘ladi, **Continue to summary → Create Token** ni bosib, tokenni nusxalang.
3. [Actions → Saytni chiqarish → Run workflow](https://github.com/mansurteacher2008-source/readup/actions/workflows/chiqarish.yml). Baza, server va bot o‘zi o‘rnatiladi, sayt namuna rejimidan chiqadi.
4. Botga `/start` yozing. Birinchi administrator — `server/wrangler.jsonc` dagi `ADMIN` nomli Telegram egasi.
5. Administrator paneli → Sozlamalar: kanal manzilini yozing. Kanal egasi botni o‘sha kanalga **administrator** qilib qo‘shsin, aks holda a’zolik tekshirilmaydi.

## Qoidalar

| Mavzu | Qoida |
| --- | --- |
| Ball | Hisobot berilgan har kun 1 ball. Teng bo‘lsa, o‘qilgan kunlardagi o‘rtacha bet hal qiladi |
| Takroriy betlar | Bir kitobning bir beti bir odamga bir marta sanaladi, keyingi yillarda ham |
| Hisobot muddati | Ertasi kuni soat 12:00 gacha. Har musobaqada administrator o‘zi belgilaydi |
| Reyting | Erkaklar va ayollarniki alohida, har kim faqat o‘zinikini ko‘radi, administrator ikkalasini |
| Uzrli kun | 1 ball beradi, uzluksizlikni saqlaydi, eslatma kelmaydi. Oyiga 10 kungacha |
| Do‘st taklifi | 1 ta. Do‘st ro‘yxatdan o‘tib, kanalga a’zo bo‘lishi bilan sanaladi. Raqam Sozlamalarda |

## Uzrli kun maxfiyligi

- Boshqa a’zolar va administrator paneli faqat o‘rin, ism va ballni ko‘radi. Ayollarning sahifa soni administratorga faqat tugagan oylar bo‘yicha chiqadi.
- Bazada belgi shifrlangan, har bir a’zoda bir xil uzunlikdagi yozuv turadi.
- Chegarasi: Cloudflare bazasini to‘g‘ridan-to‘g‘ri ocha oladigan odam hisobotlar soni bilan ballni solishtirib, taxmin qilishi mumkin. Shuning uchun Cloudflare hisobiga kirish faqat bitta ishonchli odamda bo‘lsin.

## Papkalar

| Joy | Nima |
| --- | --- |
| `index.html`, `css/`, `js/` | Sayt |
| `server/src/` | Server, bot va har daqiqalik ishlar |
| `server/ornat.mjs` | Cloudflare’ga o‘rnatish |
| `sinov/` | Qoidalar sinovi: `npm run sinov` |
| `.github/workflows/` | `main` ga yozilganda sinaydi va chiqaradi |

`gh-pages` shoxi avtomatik to‘ldiriladi, uni qo‘lda o‘zgartirmang.
