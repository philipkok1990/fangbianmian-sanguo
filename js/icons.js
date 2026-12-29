// 《方便面三国》自定义Q版古风 SVG 小图库（资源、兵种、道具、装备）
window.FM = window.FM || {};

window.FM.ICONS = (function () {
  function svg(body, bg1, bg2) {
    return `<svg class="g-ico" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1 || '#fff5dc'}"/>
          <stop offset="100%" stop-color="${bg2 || '#e6cfa3'}"/>
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="url(#bg)" stroke="#8c5a2b" stroke-width="1.8"/>
      ${body}
    </svg>`;
  }

  // 资源小图
  const RES = {
    wood: svg(`
      <rect x="6" y="19" width="24" height="6" rx="3" fill="#8b5a2b" stroke="#4a2b10" stroke-width="1.2"/>
      <rect x="8" y="13" width="20" height="6" rx="3" fill="#a66f38" stroke="#4a2b10" stroke-width="1.2"/>
      <circle cx="27" cy="22" r="2.6" fill="#deb887" stroke="#4a2b10" stroke-width="1"/>
      <circle cx="25" cy="16" r="2.5" fill="#deb887" stroke="#4a2b10" stroke-width="1"/>
      <path d="M12 12 L18 6 L24 12 Z" fill="#2e8b57" stroke="#1b5735" stroke-width="1"/>
    `, '#e9f7e8', '#c5e6c3'),

    iron: svg(`
      <polygon points="8,24 13,12 24,11 29,22 22,28 11,27" fill="#708090" stroke="#2f3b47" stroke-width="1.4"/>
      <polygon points="13,12 24,11 21,19 11,19" fill="#a9bac9"/>
      <polygon points="24,11 29,22 21,19" fill="#52616e"/>
      <path d="M15 15 L19 15" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>
    `, '#eef3f8', '#cbd7e3'),

    food: svg(`
      <path d="M10 27 C10 17, 26 17, 26 27 Z" fill="#d9a441" stroke="#6e4a0c" stroke-width="1.3"/>
      <ellipse cx="18" cy="15" rx="3.2" ry="6.5" fill="#f2c94c" stroke="#8a6110" stroke-width="1.2"/>
      <ellipse cx="12" cy="17" rx="2.5" ry="5" transform="rotate(-24 12 17)" fill="#f2c94c" stroke="#8a6110" stroke-width="1.1"/>
      <ellipse cx="24" cy="17" rx="2.5" ry="5" transform="rotate(24 24 17)" fill="#f2c94c" stroke="#8a6110" stroke-width="1.1"/>
    `, '#fff8e1', '#f5dca0'),

    copper: svg(`
      <circle cx="18" cy="18" r="11" fill="#e6b43c" stroke="#875b0e" stroke-width="1.6"/>
      <circle cx="18" cy="18" r="8.2" fill="none" stroke="#fff0b8" stroke-width="1"/>
      <rect x="14.5" y="14.5" width="7" height="7" fill="#4b2b14" stroke="#875b0e" stroke-width="1"/>
    `, '#fff4cf', '#ebd07e')
  };

  // 兵种小图
  const UNITS = {
    danyang: svg(`
      <path d="M18 7 L28 11 L26 23 L18 29 L10 23 L8 11 Z" fill="#b85d38" stroke="#54220f" stroke-width="1.5"/>
      <path d="M18 11 L24 14 L22.5 21 L18 25 L13.5 21 L12 14 Z" fill="#e6a756"/>
      <circle cx="18" cy="18" r="2.5" fill="#7a2518"/>
    `, '#fcece4', '#e8c4b0'),

    jiandun: svg(`
      <path d="M18 7 L27 11 L25 24 L18 29 L11 24 L9 11 Z" fill="#2e86c1" stroke="#154360" stroke-width="1.5"/>
      <line x1="12" y1="24" x2="24" y2="11" stroke="#ffd97d" stroke-width="3" stroke-linecap="round"/>
      <circle cx="18" cy="18" r="3" fill="#fff"/>
    `, '#e4f2fc', '#aed6f1'),

    changmao: svg(`
      <line x1="11" y1="28" x2="24" y2="9" stroke="#784212" stroke-width="2.6" stroke-linecap="round"/>
      <polygon points="26,6 20,10 25,13" fill="#bdc3c7" stroke="#2c3e50" stroke-width="1.1"/>
      <path d="M19 13 Q23 16 20 19" fill="none" stroke="#c0392b" stroke-width="2"/>
    `, '#f7efe0', '#e5cba0'),

    modao: svg(`
      <line x1="9" y1="28" x2="25" y2="8" stroke="#34495e" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M20 9 L28 7 L25 16 Z" fill="#e74c3c" stroke="#641e16" stroke-width="1.2"/>
      <circle cx="15" cy="21" r="2.4" fill="#f1c40f"/>
    `, '#fdecec', '#f2bdbd'),

    qiangnu: svg(`
      <path d="M9 17 Q18 6 27 17" fill="none" stroke="#5b2c6f" stroke-width="2.8"/>
      <line x1="9" y1="17" x2="27" y2="17" stroke="#d9a441" stroke-width="1.4"/>
      <line x1="18" y1="8" x2="18" y2="28" stroke="#8e44ad" stroke-width="2.6"/>
      <polygon points="18,5 14,11 22,11" fill="#f39c12"/>
    `, '#f5e8fc', '#d7bde2'),

    huogong: svg(`
      <path d="M10 18 Q18 8 26 18" fill="none" stroke="#a04000" stroke-width="2.6"/>
      <line x1="18" y1="11" x2="18" y2="27" stroke="#c0392b" stroke-width="2.4"/>
      <path d="M18 5 C22 9, 22 14, 18 15 C14 14, 14 9, 18 5 Z" fill="#ff7043" stroke="#b71c1c" stroke-width="1"/>
    `, '#fff0e5', '#f8c4a0'),

    jianqi: svg(`
      <path d="M8 25 C10 15, 17 10, 26 10 L28 15 L22 18 L25 26 L18 26 L16 20 L12 26 Z" fill="#16a085" stroke="#0e6251" stroke-width="1.4"/>
      <line x1="10" y1="10" x2="26" y2="22" stroke="#ffe066" stroke-width="2.4"/>
    `, '#e5f9f4', '#a3e4d7'),

    zhongqi: svg(`
      <path d="M8 25 C10 14, 17 9, 26 10 L28 16 L22 19 L25 26 L18 26 L16 20 L12 26 Z" fill="#5d6d7e" stroke="#1b2631" stroke-width="1.6"/>
      <rect x="13" y="13" width="9" height="6" rx="2" fill="#e6b43c" stroke="#78530b" stroke-width="1"/>
    `, '#ebeff5', '#bfc9d6'),

    qingzhou: svg(`
      <path d="M11 26 L25 10" stroke="#3b6ea5" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M25 26 L11 10" stroke="#4f86c6" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="18" cy="18" r="5" fill="#2b5ea8" stroke="#fff" stroke-width="1.3"/>
      <text x="18" y="21" text-anchor="middle" font-size="8" font-weight="900" fill="#ffd97d">青</text>
    `, '#e4effc', '#b7d2f2'),

    hubaoqi: svg(`
      <path d="M9 24 C10 15, 16 10, 24 10 L27 15 L23 18 L26 25 L19 25 L17 20 L13 25 Z" fill="#2b5ea8" stroke="#16335e" stroke-width="1.4"/>
      <circle cx="22" cy="13.5" r="1.4" fill="#ffd97d"/>
      <path d="M11 12 L18 7 L20 11" fill="#d9a441" stroke="#6b4a0c" stroke-width="1"/>
    `, '#ddeafa', '#a6c6eb'),

    yuanrong: svg(`
      <path d="M10 16 Q18 7 26 16" fill="none" stroke="#7c4a1d" stroke-width="2.6"/>
      <line x1="10" y1="16" x2="26" y2="16" stroke="#c89e5a" stroke-width="1.2"/>
      <line x1="18" y1="9" x2="18" y2="27" stroke="#2d7a47" stroke-width="2.5"/>
      <polygon points="18,6 15,11 21,11" fill="#c0392b"/>
    `, '#e5f7ea', '#b6e3c4'),

    xiliang: svg(`
      <path d="M8 24 C11 14, 18 10, 26 11 L28 16 L22 19 L25 26 L18 26 L16 21 L12 26 Z" fill="#2d7a47" stroke="#154726" stroke-width="1.4"/>
      <line x1="9" y1="11" x2="27" y2="25" stroke="#d9a441" stroke-width="2.2"/>
    `, '#e4f7ea', '#b1e0c0'),

    wudang: svg(`
      <polygon points="20,6 10,19 17,19 15,30 26,16 19,16" fill="#27ae60" stroke="#145a32" stroke-width="1.4"/>
      <circle cx="18" cy="18" r="2.2" fill="#ffe785"/>
    `, '#dffae8', '#9be3b5'),

    shanyue: svg(`
      <line x1="12" y1="27" x2="24" y2="9" stroke="#6e3f19" stroke-width="3" stroke-linecap="round"/>
      <path d="M18 10 C25 9, 28 15, 24 20 L17 16 Z" fill="#b83227" stroke="#5e140e" stroke-width="1.3"/>
    `, '#fdeae8', '#f0bfb9'),

    chexia: svg(`
      <path d="M18 7 L23 13 L21 25 L18 28 L15 25 L13 13 Z" fill="#c0392b" stroke="#64160e" stroke-width="1.4"/>
      <rect x="11" y="21" width="14" height="3.2" rx="1.5" fill="#e6b43c" stroke="#75500c" stroke-width="1"/>
      <circle cx="18" cy="15" r="2.4" fill="#ffd97d"/>
    `, '#fde9e6', '#f2b8b0'),

    huqi: svg(`
      <path d="M9 24 C11 14, 17 10, 25 11 L27 16 L22 19 L25 26 L18 26 L16 21 L12 26 Z" fill="#b83227" stroke="#5e150e" stroke-width="1.4"/>
      <circle cx="22" cy="14" r="1.5" fill="#ffd97d"/>
    `, '#fce6e4', '#edb3ad'),

    ram: svg(`
      <rect x="7" y="14" width="21" height="8" rx="3" fill="#8b5a2b" stroke="#42260d" stroke-width="1.4"/>
      <polygon points="27,13 32,18 27,23" fill="#708090" stroke="#2c353d" stroke-width="1.2"/>
      <circle cx="12" cy="25" r="3.5" fill="#4a2b10" stroke="#d9a441" stroke-width="1.2"/>
      <circle cx="23" cy="25" r="3.5" fill="#4a2b10" stroke="#d9a441" stroke-width="1.2"/>
    `, '#f5ebd8', '#dec79e'),

    catapult: svg(`
      <line x1="10" y1="25" x2="26" y2="25" stroke="#5a3318" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="18" y1="25" x2="12" y2="11" stroke="#8b5a2b" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="24" cy="12" r="4.5" fill="#d35400" stroke="#7a2c00" stroke-width="1.3"/>
      <circle cx="13" cy="26" r="3" fill="#4a2b10"/>
      <circle cx="23" cy="26" r="3" fill="#4a2b10"/>
    `, '#fdebd0', '#f5cba7')
  };

  // 道具 & 装备小图
  const ITEMS = {
    // 装备槽位
    weapon: svg(`
      <line x1="10" y1="26" x2="26" y2="10" stroke="#7f8c8d" stroke-width="3.6" stroke-linecap="round"/>
      <polygon points="26,10 29,7 24,8" fill="#ecf0f1"/>
      <line x1="12" y1="20" x2="16" y2="24" stroke="#d9a441" stroke-width="3" stroke-linecap="round"/>
    `, '#f2f4f8', '#d3dae6'),

    armor: svg(`
      <path d="M11 10 L18 8 L25 10 L27 16 L24 27 L12 27 L9 16 Z" fill="#5d6d7e" stroke="#2c3e50" stroke-width="1.5"/>
      <circle cx="18" cy="17" r="3.5" fill="#e6b43c" stroke="#7d580d" stroke-width="1.2"/>
    `, '#eef2f7', '#cad5e3'),

    horse: svg(`
      <path d="M9 26 C10 16, 15 10, 23 10 L27 14 L23 18 L25 26 L19 26 L17 20 L13 26 Z" fill="#a04000" stroke="#521f00" stroke-width="1.4"/>
      <path d="M16 11 C19 8, 23 8, 25 11" fill="none" stroke="#ffd97d" stroke-width="2"/>
    `, '#fdeee2', '#f2cfb1'),

    // 药品类
    heal_pill: svg(`
      <circle cx="18" cy="18" r="9.5" fill="#e74c3c" stroke="#78281f" stroke-width="1.5"/>
      <ellipse cx="15" cy="14.5" rx="3" ry="1.8" transform="rotate(-30 15 14.5)" fill="#ffaba3"/>
      <path d="M18 13 V23 M13 18 H23" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    `, '#fdeae8', '#f5b7b1'),

    stamina_soup: svg(`
      <path d="M9 17 H27 C27 25, 22 27, 18 27 C14 27, 9 25, 9 17 Z" fill="#27ae60" stroke="#145a32" stroke-width="1.4"/>
      <path d="M14 13 Q15 9 14 7 M21 13 Q22 9 21 7" fill="none" stroke="#52be80" stroke-width="1.6" stroke-linecap="round"/>
    `, '#e8f8f0', '#b8ebd0'),

    loyalty_wine: svg(`
      <path d="M15 8 H21 L20 13 C24 15, 25 20, 23 26 H13 C11 20, 12 15, 16 13 Z" fill="#8e44ad" stroke="#4a235a" stroke-width="1.4"/>
      <rect x="14" y="18" width="8" height="4" rx="1" fill="#ffd97d"/>
    `, '#f5eef8', '#d7bde2'),

    peace_card: svg(`
      <rect x="10" y="7" width="16" height="22" rx="3" fill="#2e86c1" stroke="#1b4f72" stroke-width="1.5"/>
      <text x="18" y="22" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">免</text>
    `, '#e8f4fc', '#b6dcf5'),

    // 装备/强化类
    refine_stone: svg(`
      <polygon points="18,6 28,15 24,28 12,28 8,15" fill="#9b59b6" stroke="#4a235a" stroke-width="1.5"/>
      <polygon points="18,6 23,16 18,22 13,16" fill="#d7bde2"/>
    `, '#f5e8fc', '#d9b3f0'),

    equip_box: svg(`
      <rect x="7" y="13" width="22" height="15" rx="3" fill="#b9770e" stroke="#5c3a04" stroke-width="1.5"/>
      <rect x="7" y="12" width="22" height="6" rx="2" fill="#f39c12" stroke="#5c3a04" stroke-width="1.3"/>
      <rect x="15.5" y="16" width="5" height="5" rx="1" fill="#fff3c4" stroke="#5c3a04" stroke-width="1"/>
    `, '#fef5e7', '#fad7a0'),

    // 资源包/补给类
    res_pack: svg(`
      <rect x="8" y="12" width="20" height="16" rx="3" fill="#d4ac0d" stroke="#7d6608" stroke-width="1.5"/>
      <line x1="18" y1="12" x2="18" y2="28" stroke="#a63429" stroke-width="3"/>
      <line x1="8" y1="19" x2="28" y2="19" stroke="#a63429" stroke-width="3"/>
      <circle cx="18" cy="12" r="3" fill="#e74c3c"/>
    `, '#fef9e7', '#f9e79f'),

    food_bag: svg(`
      <path d="M13 11 L23 11 L26 26 C26 28, 10 28, 10 26 Z" fill="#e5b349" stroke="#78530b" stroke-width="1.5"/>
      <path d="M14 8 L18 11 L22 8" fill="none" stroke="#78530b" stroke-width="1.6"/>
      <text x="18" y="23" text-anchor="middle" font-size="10" font-weight="900" fill="#5e3708">粮</text>
    `, '#fff8e1', '#f7dc96'),

    star_gem: svg(`
      <polygon points="18,6 21.5,14 30,14.8 23.5,20.5 25.5,29 18,24.5 10.5,29 12.5,20.5 6,14.8 14.5,14" fill="#a855f7" stroke="#581c87" stroke-width="1.4"/>
      <circle cx="18" cy="18" r="3" fill="#fde047"/>
    `, '#f3e8ff', '#d8b4fe'),

    speed_15m: svg(`
      <polygon points="8,10 19,18 8,26" fill="#e67e22" stroke="#7e3f07" stroke-width="1.3"/>
      <polygon points="17,10 28,18 17,26" fill="#f39c12" stroke="#7e3f07" stroke-width="1.3"/>
    `, '#fef5e7', '#f8c471'),

    speed_1h: svg(`
      <circle cx="18" cy="18" r="10.5" fill="#e67e22" stroke="#783b06" stroke-width="1.5"/>
      <circle cx="18" cy="18" r="7.5" fill="#fff5e0"/>
      <path d="M18 12 V18 L22 20" fill="none" stroke="#c0392b" stroke-width="2" stroke-linecap="round"/>
    `, '#fdebd0', '#f5cba7'),

    speed_instant: svg(`
      <polygon points="20,6 9,19 17,19 14,30 27,16 19,16" fill="#f1c40f" stroke="#8a6507" stroke-width="1.4"/>
    `, '#fff9db', '#f7dc6f'),

    build_queue_card: svg(`
      <rect x="8" y="8" width="20" height="20" rx="3" fill="#2e86c1" stroke="#154360" stroke-width="1.5"/>
      <path d="M18 12 V24 M12 18 H24" stroke="#ffd97d" stroke-width="3" stroke-linecap="round"/>
    `, '#e8f4fc', '#aed6f1'),

    recruit_ord: svg(`
      <rect x="9" y="8" width="18" height="20" rx="2" fill="#f5deb3" stroke="#7a4c1d" stroke-width="1.5"/>
      <text x="18" y="22" text-anchor="middle" font-size="11" font-weight="900" fill="#a63429">招</text>
    `, '#fdf5e6', '#ebd2a4'),

    rank_seal: svg(`
      <rect x="10" y="16" width="16" height="12" rx="2" fill="#d9a441" stroke="#6e4b0a" stroke-width="1.5"/>
      <circle cx="18" cy="12" r="4.5" fill="#f5c856" stroke="#6e4b0a" stroke-width="1.4"/>
      <text x="18" y="25" text-anchor="middle" font-size="8" font-weight="900" fill="#591c11">印</text>
    `, '#fff5d6', '#f2cf7e')
  };

  function res(k) { return RES[k] || ''; }
  function unit(id) { return UNITS[id] || UNITS.danyang; }
  function item(id) { return ITEMS[id] || ITEMS.res_pack; }
  function equip(slot) { return ITEMS[slot] || ITEMS.weapon; }

  return { res, unit, item, equip };
})();
