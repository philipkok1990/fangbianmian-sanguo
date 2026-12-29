// 《方便面三国 × 九万亩》进阶沉迷模块配置：铜雀台红颜、主线一条龙、7日签到、每日活跃、过关斩将、名将大招、高阶地收益
window.FM = window.FM || {};

window.FM.EXT = (function () {
  // 精美古风红颜 SVG 肖像生成器
  function beautySvg(hairCol, dressCol, accCol, bg1, bg2) {
    return `<svg class="b-ava" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bgb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
      <rect x="1.5" y="1.5" width="45" height="45" rx="12" fill="url(#bgb)" stroke="#d9a441" stroke-width="2"/>
      <ellipse cx="24" cy="21" rx="13" ry="13" fill="${hairCol}"/>
      <circle cx="13" cy="14" r="5" fill="${hairCol}"/>
      <circle cx="35" cy="14" r="5" fill="${hairCol}"/>
      <circle cx="13" cy="14" r="2" fill="${accCol}"/>
      <circle cx="35" cy="14" r="2" fill="${accCol}"/>
      <path d="M12 45 C13 34, 35 34, 36 45 Z" fill="${dressCol}" stroke="#fff3d6" stroke-width="1.2"/>
      <path d="M19 36 L24 42 L29 36" fill="none" stroke="#ffd97d" stroke-width="1.6"/>
      <ellipse cx="24" cy="23" rx="9.5" ry="10" fill="#ffe6d5"/>
      <path d="M15 20 Q24 14 33 20" fill="${hairCol}"/>
      <circle cx="20.5" cy="23.5" r="1.4" fill="#3a1e12"/>
      <circle cx="27.5" cy="23.5" r="1.4" fill="#3a1e12"/>
      <ellipse cx="18" cy="26" rx="2.1" ry="1.1" fill="#ff8fa3" opacity="0.7"/>
      <ellipse cx="30" cy="26" rx="2.1" ry="1.1" fill="#ff8fa3" opacity="0.7"/>
      <path d="M22 28 Q24 30 26 28" fill="none" stroke="#d93848" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="24" cy="19.5" r="1.1" fill="#e63946"/>
    </svg>`;
  }

  // 铜雀台 · 6 位三国绝代红颜（轻成人古风浪漫养成：撩人私语 + 赏赐金钗 + 烛影留宿双修BUFF！）
  const INTIMACY_TITLES = [
    { lv: 1, name: '初识佳人' },
    { lv: 3, name: '芳心暗许' },
    { lv: 5, name: '情意绵绵' },
    { lv: 7, name: '倾国宠妃' },
    { lv: 9, name: '绝代皇后' }
  ];

  function getIntimacyTitle(lv) {
    let t = INTIMACY_TITLES[0].name;
    INTIMACY_TITLES.forEach(x => { if (lv >= x.lv) t = x.name; });
    return t;
  }

  const BEAUTIES = [
    {
      id: 'b_diaochan', name: '貂蝉', tag: '闭月舞姬', unlockRank: 0,
      svg: beautySvg('#231626', '#d6336c', '#ffd43b', '#fff0f6', '#fcc2d7'),
      bonusType: 'atk', bonusPerLv: 0.02, bonusDesc: '每级亲密全军攻击 +2%',
      quotes: [
        '「夜色正好，主公可愿独坐铜雀台，看妾身舞一曲水袖？」',
        '「轻纱微解，烛影摇红……今夜军务便暂且放下吧，主公~」',
        '「主公指尖微凉，不如握紧妾身暖一暖，明早再出征也不迟呢。」',
        '「满城烟雨，不及主公回眸一笑。今宵铜雀春深，只为你一人留灯。」'
      ]
    },
    {
      id: 'b_xiaoqiao', name: '小乔', tag: '江东绝色', unlockRank: 0,
      svg: beautySvg('#2b1d14', '#e8590c', '#ffe066', '#fff4e6', '#ffd8a8'),
      bonusType: 'copper', bonusPerLv: 0.05, bonusDesc: '每级亲密铜钱税收 +5%',
      quotes: [
        '「主公整日征战沙场，可曾想起铜雀台里还有人在等你归来？」',
        '「嘘——别出声，让妾身替主公卸下这身沉重的甲胄吧……」',
        '「主公坏死了，赏了这么多金钗胭脂，莫不是要锁住人家一辈子？」',
        '「月挂柳梢头，今夜不谈江山，只谈风月可好？」'
      ]
    },
    {
      id: 'b_daqiao', name: '大乔', tag: '温香暖玉', unlockRank: 1,
      svg: beautySvg('#1e2230', '#2b8a3e', '#ffd97d', '#ebfbee', '#b2f2bb'),
      bonusType: 'food', bonusPerLv: 0.04, bonusDesc: '每级亲密全城粮产 +4%',
      quotes: [
        '「主公疲惫了一日，且饮下这盏温热的合欢酒，松一松眉心。」',
        '「罗帐轻垂，檀香袅袅，今夜主公就在妾身房中安歇吧。」',
        '「只要主公平安凯旋，妾身愿日日为君画眉熏香。」',
        '「夜深露重，主公莫要着凉，再靠得近些罢……」'
      ]
    },
    {
      id: 'b_zhenji', name: '甄姬', tag: '洛水仙子', unlockRank: 2,
      svg: beautySvg('#1a1f36', '#5f3dc4', '#e5dbff', '#f3f0ff', '#d0bfff'),
      bonusType: 'refine', bonusPerLv: 0.015, bonusDesc: '每级亲密炼化成功率 +1.5%',
      quotes: [
        '「翩若惊鸿，婉若游龙——主公这般目不转睛，可是看醉了？」',
        '「轻罗小扇遮不住双颊绯红，主公今夜怎的这般大胆……」',
        '「甄氏珍宝库尽数奉予主公，只求主公莫负今宵良辰。」',
        '「红烛燃尽前，主公可要好好怜惜妾身才行哦。」'
      ]
    },
    {
      id: 'b_shangxiang', name: '孙尚香', tag: '红妆飒爽', unlockRank: 3,
      svg: beautySvg('#2c1614', '#c92a2a', '#ffd43b', '#fff5f5', '#ffc9c9'),
      bonusType: 'speed', bonusPerLv: 0.03, bonusDesc: '每级亲密行军速度 +3%',
      quotes: [
        '「白日里我陪你策马弯弓，到了夜里……自然也要听主公差遣呀！」',
        '「哼，别以为本小姐只懂刀枪，绣房里的温柔可只给你一人看！」',
        '「再敢多看别家美人一眼，小心我半夜把你绑在榻上问罪！」',
        '「赢下洛阳那日，本小姐亲自换上大红嫁衣等你掀盖头！」'
      ]
    },
    {
      id: 'b_bulianshi', name: '步练师', tag: '倾世淑妃', unlockRank: 4,
      svg: beautySvg('#211829', '#a61e4d', '#fcc419', '#fff0f6', '#eebefa'),
      bonusType: 'heal', bonusPerLv: 0.02, bonusDesc: '每级亲密伤兵救回 +2%',
      quotes: [
        '「主公胸口这处旧伤，让妾身轻轻为你涂上秘制香膏吧。」',
        '「后宫诸美皆仰慕主公威仪，但今夜的温存，妾身可不想让给旁人。」',
        '「细雨敲窗，锦被添香，能伴在霸主身侧是妾身三生之幸。」',
        '「主公若累了，便枕在妾身膝上小憩片刻，一切有我照料。」'
      ]
    }
  ];

  // 名将专属战斗大招（可视化回合战棋演出用！）
  const GENERAL_SKILLS = {
    '霍去病': { name: '封狼居胥', mult: 1.45, effect: '骑兵冲锋暴击，破防重创敌阵！' },
    '吕布':   { name: '天下无双', mult: 1.50, effect: '方天画戟连斩两刀，横扫千军！' },
    '赵云':   { name: '七进七出', mult: 1.38, effect: '银枪如龙，反击锁血回血 +15%！', heal: 0.15 },
    '诸葛亮': { name: '火烧连营', mult: 1.42, effect: '东风骤起，烈焰焚烧敌方全军！' },
    '白起':   { name: '武安杀神', mult: 1.46, effect: '杀气震慑全场，敌军士气大跌！' },
    '关羽':   { name: '水淹七军', mult: 1.40, effect: '青龙偃月斩浪破阵，威震华夏！' },
    '关银屏': { name: '虎女裂空', mult: 1.32, effect: '巾帼虎威，重击敌军前排！' },
    '张辽':   { name: '威震逍遥', mult: 1.36, effect: '突袭敌军中军，触发追击！' },
    '周瑜':   { name: '赤壁烈焰', mult: 1.40, effect: '火船连环引爆，大幅灼烧敌阵！' },
    '孙尚香': { name: '枭姬连射', mult: 1.34, effect: '箭雨倾泻并鼓舞全军回血 +10%！', heal: 0.10 },
    '貂蝉':   { name: '闭月倾城', mult: 1.32, effect: '魅影迷魂令敌军自乱阵脚！' },
    '黄月英': { name: '木牛神机', mult: 1.35, effect: '机关连弩齐射，强化全军护甲！', heal: 0.10 }
  };

  function getGeneralSkill(gen) {
    if (gen && GENERAL_SKILLS[gen.name]) return GENERAL_SKILLS[gen.name];
    return { name: '破阵怒斩', mult: 1.22, effect: '全军齐声呐喊，发起致命突击！' };
  }

  // 主线任务一条龙（14 步新手引导，点击直达对应页面，领完立即跳下一步！）
  const MAIN_STORY = [
    { id: 'ms1',  title: '领取开国新手大礼包',        go: 'modal:gifts',       check: (st) => !!st.newbieGiftClaimed,                                  reward: { copper: 400, items: { speed_15m: 2 } },  rewTxt: '🪙400 + 加速符×2' },
    { id: 'ms2',  title: '颁布第一条【九万亩】大国策', go: 'modal:policy',      check: (st) => (st.policies || []).length >= 1,                         reward: { copper: 500, items: { recruit_ord: 1 } },rewTxt: '🪙500 + 招贤榜×1' },
    { id: 'ms3',  title: '前往铜雀台与红颜初次约会',   go: 'tab:jianghu:beauty',check: (st) => (st.stats.beautyDates || 0) >= 1,                        reward: { copper: 500, items: { heal_pill: 2 } },  rewTxt: '🪙500 + 大还丹×2' },
    { id: 'ms4',  title: '在点将台免费抽 1 次名将',    go: 'tab:generals:tavern',check:(st) => (st.stats.gachaDraws || 0) >= 1,                         reward: { copper: 600, items: { refine_stone: 2 } },rewTxt: '🪙600 + 炼化石×2' },
    { id: 'ms5',  title: '升级官府至 Lv.2',            go: 'tab:city:inner',    check: (st) => st.cities.some(c => (c.buildings.office || 1) >= 2),    reward: { copper: 600, items: { speed_15m: 3 } },  rewTxt: '🪙600 + 加速符×3' },
    { id: 'ms6',  title: '领取官府 Lv.2 成长大礼包',   go: 'modal:gifts',       check: (st) => (st.claimedOfficeGifts || []).includes(2),               reward: { copper: 600, items: { food_bag: 1 } },   rewTxt: '🪙600 + 军粮袋×1' },
    { id: 'ms7',  title: '通关【过关斩将】第 1 层',     go: 'tab:bandits:tower', check: (st) => (st.towerFloor || 0) >= 1,                             reward: { copper: 800, items: { equip_box: 1 } },  rewTxt: '🪙800 + 装备箱×1' },
    { id: 'ms8',  title: '攻破 1 次野外山寨',          go: 'tab:bandits:camps', check: (st) => (st.stats.banditsWon || 0) >= 1,                         reward: { copper: 800, items: { rank_seal: 1 } },  rewTxt: '🪙800 + 印绶×1' },
    { id: 'ms9',  title: '在 20×20 方图占领 1 块地',   go: 'tab:bandits:worldmap',check:(st) => (st.ownedWilds || []).length >= 1,                       reward: { copper: 900, items: { star_gem: 1 } },   rewTxt: '🪙900 + 星辰宝石×1' },
    { id: 'ms10', title: '参与 1 次全服世界 BOSS',     go: 'tab:bandits:boss',  check: (st) => (st.stats.bossHits || 0) >= 1,                           reward: { copper: 1000, items: { refine_stone: 3 } },rewTxt: '🪙1000 + 炼化石×3' },
    { id: 'ms11', title: '晋升爵位至【公士】',         go: 'tab:jianghu:rank',  check: (st) => (st.rankLv || 0) >= 1,                                   reward: { copper: 1200, items: { build_queue_card: 1 } }, rewTxt: '🪙1200 + 工匠队列令×1' },
    { id: 'ms12', title: '完成 1 次装备炼化或洗词条',  go: 'tab:military:smith',check: (st) => (st.stats.refines || 0) >= 1,                            reward: { copper: 1200, items: { speed_1h: 2 } },  rewTxt: '🪙1200 + 急造令×2' },
    { id: 'ms13', title: '拥有 2 座城池（开荒/攻占）', go: 'tab:city:multicity',check: (st) => st.cities.length >= 2,                                   reward: { copper: 2000, items: { star_gem: 2, rank_seal: 2 } }, rewTxt: '🪙2000 + 星辰宝石×2 + 印绶×2' },
    { id: 'ms14', title: '通关过关斩将第 10 层',       go: 'tab:bandits:tower', check: (st) => (st.towerFloor || 0) >= 10,                            reward: { copper: 3000, items: { speed_instant: 2, equip_box: 2 } }, rewTxt: '🪙3000 + 秒建令×2 + 装备箱×2' }
  ];

  // 7 日登基豪华签到表
  const SIGNIN_7DAY = [
    { day: 1, title: '第1日 · 开国军资',   desc: '木铁粮各2500 + 鲁班加速符×4',           reward: { res: { wood: 2500, iron: 2500, food: 2500 }, items: { speed_15m: 4 } } },
    { day: 2, title: '第2日 · 虎女来投',   desc: '直接赠送紫将【关银屏 ★8】+ 招贤榜×2！', reward: { famous: '关银屏', items: { recruit_ord: 2 } } },
    { day: 3, title: '第3日 · 神匠锻造',   desc: '炼化石×6 + 神兵装备箱×2 + 🪙1500',      reward: { copper: 1500, items: { refine_stone: 6, equip_box: 2 } } },
    { day: 4, title: '第4日 · 二炼神兵',   desc: '直接赠送【3阶二炼嗜血武器】+ 大还丹×4',  reward: { equip: { tier: 3, slot: 'weapon', refine: 2, affix: 'vamp' }, items: { heal_pill: 4 } } },
    { day: 5, title: '第5日 · 广扩城池',   desc: '工匠队列令×1 + 爵位印绶×3 + 急造令×3',  reward: { items: { build_queue_card: 1, rank_seal: 3, speed_1h: 3 } } },
    { day: 6, title: '第6日 · 星辰赐福',   desc: '星辰宝石×4 + 丰收军粮袋×4 + 🪙3000',    reward: { copper: 3000, items: { star_gem: 4, food_bag: 4 } } },
    { day: 7, title: '第7日 · 冠军侯降世', desc: '直接赠送 T0 绝世橙将【霍去病 ★10】！',  reward: { famous: '霍去病', items: { star_gem: 3, speed_instant: 2 } } }
  ];

  // 每日活跃度宝箱（20 / 40 / 60 / 80 / 100）
  const DAILY_CHESTS = [
    { pts: 20,  label: '20活跃',  reward: { copper: 400, items: { speed_15m: 2 } } },
    { pts: 40,  label: '40活跃',  reward: { copper: 600, items: { refine_stone: 2 } } },
    { pts: 60,  label: '60活跃',  reward: { copper: 900, items: { recruit_ord: 2, heal_pill: 2 } } },
    { pts: 80,  label: '80活跃',  reward: { copper: 1200, items: { equip_box: 1, rank_seal: 1 } } },
    { pts: 100, label: '100满箱', reward: { copper: 2000, items: { star_gem: 2, speed_1h: 2 } } }
  ];

  // 过关斩将 1~100 层关卡生成
  const TOWER_NAMES = ['华雄', '颜良', '文丑', '纪灵', '高顺', '张郃', '夏侯渊', '许褚', '庞德', '吕布'];
  const TOWER_CLASSES = ['步兵', '骑兵', '弓弩', '枪兵', '盾兵'];
  function getTowerFloor(floor) {
    const f = Math.max(1, Math.min(100, floor));
    const bossName = TOWER_NAMES[(f - 1) % TOWER_NAMES.length] + (f > 10 ? `·${Math.ceil(f / 10)}阶` : '');
    const enemyClass = TOWER_CLASSES[f % TOWER_CLASSES.length];
    const power = Math.round(520 + f * 320 + f * f * 26);
    const copper = 180 + f * 45;
    const isMilestone = f % 5 === 0;
    return { floor: f, bossName, enemyClass, power, copper, isMilestone };
  }

  // 20×20 地图资源地按等级高差收益（1级+25 → 5级+175 → 10级+900/时 + 高级地产铜钱！）
  function getWildTileHourlyBonus(level) {
    const lv = Math.max(1, Math.min(10, level || 1));
    const table = [0, 25, 50, 85, 125, 175, 260, 380, 540, 720, 950];
    return {
      res: table[lv] || 25,
      copper: lv >= 6 ? (lv - 5) * 35 : 0
    };
  }

  // 每日世界 BOSS 模板（按星期轮换）
  const WORLD_BOSS_POOL = [
    { name: '魔神·鬼神吕布', bossClass: '骑兵', maxHp: 500000 },
    { name: '暴君·西凉董卓', bossClass: '盾兵', maxHp: 450000 },
    { name: '黄巾·天公张角', bossClass: '弓弩', maxHp: 420000 },
    { name: '南蛮·藤甲孟获', bossClass: '步兵', maxHp: 480000 }
  ];

  function getTodayBossTemplate() {
    const dayIdx = new Date().getDay();
    return WORLD_BOSS_POOL[dayIdx % WORLD_BOSS_POOL.length];
  }

  return {
    BEAUTIES, INTIMACY_TITLES, getIntimacyTitle,
    GENERAL_SKILLS, getGeneralSkill,
    MAIN_STORY, SIGNIN_7DAY, DAILY_CHESTS,
    getTowerFloor, getWildTileHourlyBonus, getTodayBossTemplate
  };
})();
