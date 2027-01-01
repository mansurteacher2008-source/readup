import { h, xabarcha } from './ui.js';
import { boshSahifa } from './kirish.js';
import { kunRaqami } from '../server/src/vaqt.js';
document.getElementById('ilova').replaceChildren(...boshSahifa({
  bugun: kunRaqami(Date.now() / 1000),
  amal: h('button', { class: 'tugma', type: 'button', onclick: () => xabarcha('Bot ulanyapti, kirish tez orada ochiladi') }, 'Telegram orqali kirish'),
}));
