// 《方便面三国 × 九万亩》完整静态配置表：18兵种五系克制、阵容羁绊、国策三选一、词条神装、官府成长礼、爵位、NPC
window.FM = window.FM || {};

window.FM.DATA = (function () {
  // 三大阵营
  const FACTIONS = {
    wei: {
      id: 'wei', name: '魏国', color: '#2b5ea8', bg: '#e8f0fb', ruler: '曹操',
      slogan: '青州精步、虎豹铁骑，持久战之王',
      trait: '医舍救兵 +10%，青州兵性价比极高'
    },
    shu: {
      id: 'shu', name: '蜀国', color: '#2d7a47', bg: '#e8f7ed', ruler: '刘备',
      slogan: '元戎强弩、无当飞军，全图极速刷山',
      trait: '行军速度 +10%，擅长高速挖地刷山'
    },
    wu: {
      id: 'wu', name: '吴国', color: '#b83227', bg: '#fcece9', ruler: '孙权',
      slogan: '丹阳速招、车下虎士，前期节奏均衡',
      trait: '丹阳兵85折速招，地窖藏粮 +15%'
    }
  };

  // 五大兵种克制链（参考《九万亩》：枪克骑、骑克弓、弓克枪、盾抗弓、器械破城）
  const CLASS_COUNTERS = {
    '枪兵': { beats: '骑兵', bonus: 0.30 },
    '骑兵': { beats: '弓弩', bonus: 0.30 },
    '弓弩': { beats: '枪兵', bonus: 0.30 },
    '盾兵': { beats: '弓弩', bonus: 0.25 },
    '步兵': { beats: '盾兵', bonus: 0.20 },
    '器械': { beats: '城池', bonus: 0.35 }
  };

  // 《九万亩》风格阵容流派羁绊（混编自动触发！）
  const SYNERGIES = [
    {
      id: 'syn_wall',
      name: '铜墙铁壁',
      reqText: '盾兵 + 枪兵（剑盾陌刀流）',
      check: (classes) => classes.has('盾兵') && classes.has('枪兵'),
      atkBonus: 0.12, defBonus: 0.22, lossReduce: 0.15, speedBonus: 0, lootBonus: 0, siegeBonus: 0,
      desc: '全军攻击+12%，防御+22%，战损额外-15%'
    },
    {
      id: 'syn_charge',
      name: '冲锋齐射',
      reqText: '骑兵 + 弓弩（重骑强弩流）',
      check: (classes) => classes.has('骑兵') && classes.has('弓弩'),
      atkBonus: 0.20, defBonus: 0, lossReduce: 0.05, speedBonus: 0.08, lootBonus: 0, siegeBonus: 0,
      desc: '重骑控场掩护齐射：全军攻击+20%，移速+8%'
    },
    {
      id: 'syn_fire',
      name: '烈焰焚城',
      reqText: '火弓兵 + 攻城器械',
      check: (classes, unitIds) => unitIds.has('huogong') && classes.has('器械'),
      atkBonus: 0.10, defBonus: 0, lossReduce: 0, speedBonus: 0, lootBonus: 0, siegeBonus: 0.28,
      desc: '攻城伤害额外+28%，攻击+10%'
    },
    {
      id: 'syn_blitz',
      name: '闪电挖地',
      reqText: '2种及以上骑兵/特战',
      check: (classes, unitIds, troops) => {
        let fastKinds = 0;
        Object.keys(troops).forEach(id => {
          if (troops[id] > 0 && UNITS[id] && (UNITS[id].type === '骑兵' || id === 'wudang')) fastKinds++;
        });
        return fastKinds >= 2;
      },
      atkBonus: 0.12, defBonus: 0, lossReduce: 0, speedBonus: 0.22, lootBonus: 0.18, siegeBonus: 0,
      desc: '行军速度+22%，掠夺资源+18%，攻击+12%'
    },
    {
      id: 'syn_allround',
      name: '三军合璧',
      reqText: '同时包含 3 种不同兵系',
      check: (classes) => classes.size >= 3,
      atkBonus: 0.15, defBonus: 0.15, lossReduce: 0.10, speedBonus: 0, lootBonus: 0.10, siegeBonus: 0.10,
      desc: '全军攻防+15%，战损-10%，掠夺+10%'
    }
  ];

  // 《九万亩》风格国策池（每升官府解锁槽位，随机三选一，可随时重抽）
  const POLICIES = [
    { id: 'pol_speed',   name: '火速行军', icon: '⚡', desc: '全军行军速度 +30%，刷山挖地快人一步！', effect: { speed: 0.30 } },
    { id: 'pol_bounty',  name: '超级赏金', icon: '💰', desc: '刷山/占地掠夺资源与铜钱收益 +35%！', effect: { loot: 0.35 } },
    { id: 'pol_builder', name: '基建狂魔', icon: '🏗️', desc: '所有城内建筑与资源田升级耗时 -25%！', effect: { buildCut: 0.25 } },
    { id: 'pol_vamp',    name: '嗜血战魂', icon: '🩸', desc: '战斗伤兵救回率 +18%，武将获取经验 +30%！', effect: { heal: 0.18, exp: 0.30 } },
    { id: 'pol_farm',    name: '屯田大策', icon: '🌾', desc: '全城粮食总产量 +35%，养百万雄兵无忧！', effect: { foodProd: 0.35 } },
    { id: 'pol_smith',   name: '神匠天工', icon: '⚒️', desc: '装备炼化成功率 +15%，部队攻防科技效果翻倍感提升(+10%全军攻)！', effect: { refineRate: 0.15, atk: 0.10 } },
    { id: 'pol_border',  name: '连地霸权', icon: '🗺️', desc: '20×20地图攻打接壤地块时，总战力额外 +25%！', effect: { borderAtk: 0.25 } },
    { id: 'pol_tax',     name: '厚积薄发', icon: '🪙', desc: '全城铜钱税收 +50%，木铁产量 +20%！', effect: { copper: 0.50, resProd: 0.20 } }
  ];

  // 装备专属词条（参考《九万亩》流星锤/吸血/锁血词条）
  const EQUIP_AFFIXES = [
    { id: 'vamp',   name: '嗜血', desc: '战损-10%',    lossReduce: 0.10 },
    { id: 'pierce', name: '破甲', desc: '全军攻+10%',  atkPct: 0.10 },
    { id: 'swift',  name: '疾风', desc: '行军速+15%',  speedPct: 0.15 },
    { id: 'iron',   name: '锁血', desc: '守城防+18%',  defPct: 0.18 },
    { id: 'greed',  name: '聚宝', desc: '掠夺+20%',    lootPct: 0.20 },
    { id: 'siege',  name: '陨星', desc: '攻城+20%',    siegePct: 0.20 }
  ];

  // 10 阶汉末爵位
  const RANKS = [
    { lv: 0, name: '平民',     maxCities: 1, maxMarches: 2, reqPop: 0,    reqFame: 0,     reqSeal: 0,  dailyCopper: 300,   dailyRes: 400,   dailyStone: 0 },
    { lv: 1, name: '公士',     maxCities: 2, maxMarches: 2, reqPop: 50,   reqFame: 150,   reqSeal: 0,  dailyCopper: 500,   dailyRes: 700,   dailyStone: 1 },
    { lv: 2, name: '上造',     maxCities: 3, maxMarches: 3, reqPop: 90,   reqFame: 450,   reqSeal: 1,  dailyCopper: 800,   dailyRes: 1100,  dailyStone: 1 },
    { lv: 3, name: '大夫',     maxCities: 3, maxMarches: 3, reqPop: 150,  reqFame: 1000,  reqSeal: 2,  dailyCopper: 1200,  dailyRes: 1600,  dailyStone: 2 },
    { lv: 4, name: '官大夫',   maxCities: 4, maxMarches: 4, reqPop: 240,  reqFame: 2200,  reqSeal: 3,  dailyCopper: 1800,  dailyRes: 2400,  dailyStone: 2 },
    { lv: 5, name: '关内侯',   maxCities: 5, maxMarches: 4, reqPop: 360,  reqFame: 4500,  reqSeal: 4,  dailyCopper: 2600,  dailyRes: 3500,  dailyStone: 3 },
    { lv: 6, name: '亭侯',     maxCities: 6, maxMarches: 5, reqPop: 520,  reqFame: 8500,  reqSeal: 6,  dailyCopper: 3600,  dailyRes: 4800,  dailyStone: 3 },
    { lv: 7, name: '县侯',     maxCities: 7, maxMarches: 5, reqPop: 720,  reqFame: 15000, reqSeal: 8,  dailyCopper: 5000,  dailyRes: 6500,  dailyStone: 4 },
    { lv: 8, name: '郡公',     maxCities: 8, maxMarches: 6, reqPop: 980,  reqFame: 26000, reqSeal: 10, dailyCopper: 7000,  dailyRes: 9000,  dailyStone: 5 },
    { lv: 9, name: '三国霸王', maxCities: 10,maxMarches: 6, reqPop: 1300, reqFame: 45000, reqSeal: 15, dailyCopper: 10000, dailyRes: 14000, dailyStone: 8 }
  ];

  // 新手大礼包 & 官府升级成长礼包 (Lv.2 ~ Lv.21 每级必领！)
  const NEWBIE_GIFT = {
    title: '🎁 开国新手豪华大礼包',
    desc: '三资源各3000 + 铜钱1500 + 剑盾兵×25 + 丹阳兵×25 + 2阶一炼武器 + 鲁班加速符×5 + 招贤榜×3 + 星辰宝石×2 + 工匠队列令×1 + 爵位印绶×1',
    res: { wood: 3000, iron: 3000, food: 3000 },
    copper: 1500,
    troops: { danyang: 25, jiandun: 25 },
    equip: { tier: 2, slot: 'weapon', refine: 1 },
    items: { speed_15m: 5, recruit_ord: 3, star_gem: 2, build_queue_card: 1, rank_seal: 1 }
  };

  function getOfficeGift(lv) {
    const resAmt = Math.round(600 * lv * Math.pow(1.16, lv - 2));
    const copper = 350 * lv;
    const items = {
      speed_15m: 2 + Math.floor(lv / 4),
      refine_stone: 1 + Math.floor(lv / 3),
      res_pack: lv >= 4 ? Math.floor(lv / 3) : 1
    };
    if (lv % 2 === 0) items.recruit_ord = 1 + Math.floor(lv / 6);
    if (lv % 3 === 0) items.rank_seal = 1 + Math.floor(lv / 8);
    if (lv === 3 || lv === 8 || lv === 14) items.build_queue_card = 1;
    if (lv % 5 === 0) { items.star_gem = 2; items.equip_box = 1; items.speed_1h = 2; }
    if (lv >= 12) items.speed_instant = 1;
    return {
      level: lv,
      title: `🏛️ 官府 Lv.${lv} 晋升礼包`,
      res: { wood: resAmt, iron: resAmt, food: Math.round(resAmt * 1.2) },
      copper,
      items,
      unlockPolicy: lv % 3 === 0 // 每升3级官府解锁一条新国策！
    };
  }

  function getGeneralQuality(stars) {
    if (stars >= 9) return { name: '绝世', color: '#d97706', bg: '#fef3c7' };
    if (stars >= 7) return { name: '名将', color: '#7c3aed', bg: '#f3e8ff' };
    if (stars >= 5) return { name: '猛将', color: '#2563eb', bg: '#dbeafe' };
    if (stars >= 3) return { name: '良将', color: '#16a34a', bg: '#dcfce7' };
    return { name: '普通', color: '#6b7280', bg: '#f3f4f6' };
  }

  // 城外资源田
  const RESOURCE_FIELDS = {
    wood: { id: 'wood', name: '林场', res: 'wood', icon: '🌲', baseProd: 42, baseCost: { wood: 45, iron: 35, food: 30 }, baseTime: 22, popPerLevel: 2 },
    iron: { id: 'iron', name: '铁矿', res: 'iron', icon: '⛏️', baseProd: 38, baseCost: { wood: 50, iron: 30, food: 35 }, baseTime: 25, popPerLevel: 2 },
    food: { id: 'food', name: '农田', res: 'food', icon: '🌾', baseProd: 52, baseCost: { wood: 40, iron: 30, food: 25 }, baseTime: 20, popPerLevel: 2 }
  };

  // 城内建筑 (11 座)
  const BUILDINGS = {
    office:    { id: 'office',    name: '官府',   icon: '🏛️', desc: '决定建筑上限，每升1级领官府成长大礼包！每3级解锁新国策！', baseCost: { wood: 120, iron: 100, food: 90 }, baseTime: 35, popPerLevel: 4, maxLevel: 21 },
    warehouse: { id: 'warehouse', name: '仓库',   icon: '🏚️', desc: '大幅提升木/铁/粮存储上限，防离线爆仓。', baseCost: { wood: 90, iron: 70, food: 60 }, baseTime: 28, popPerLevel: 2, maxLevel: 21 },
    cellar:    { id: 'cellar',    name: '地窖',   icon: '🕳️', desc: '敌军来袭时藏匿保护资源，防狼必备。', baseCost: { wood: 70, iron: 50, food: 50 }, baseTime: 22, popPerLevel: 1, maxLevel: 21 },
    barracks:  { id: 'barracks',  name: '兵营',   icon: '⛺', desc: '征募18大特色兵种，每级加快征兵速度 4%。', baseCost: { wood: 110, iron: 100, food: 80 }, baseTime: 32, popPerLevel: 3, maxLevel: 21 },
    academy:   { id: 'academy',   name: '讲武堂', icon: '📜', desc: '研发高阶兵种、陌刀、火弓、重骑与攻城器械。', baseCost: { wood: 130, iron: 120, food: 100 }, baseTime: 40, popPerLevel: 3, maxLevel: 21 },
    smith:     { id: 'smith',     name: '铁匠铺', icon: '⚒️', desc: '兵种攻防科技、装备炼化、初炼属性转移与词条重铸。', baseCost: { wood: 120, iron: 140, food: 80 }, baseTime: 36, popPerLevel: 3, maxLevel: 21 },
    clinic:    { id: 'clinic',    name: '医舍',   icon: '🏥', desc: '加快武将能量恢复，每级降低士兵战损 2.5%。', baseCost: { wood: 95, iron: 80, food: 110 }, baseTime: 30, popPerLevel: 2, maxLevel: 21 },
    wall:      { id: 'wall',      name: '城墙',   icon: '🧱', desc: '每级增加 5% 守城总防御力，抵御外敌与NPC。', baseCost: { wood: 100, iron: 130, food: 70 }, baseTime: 35, popPerLevel: 2, maxLevel: 21 },
    tavern:    { id: 'tavern',    name: '茅庐',   icon: '🏮', desc: '扩大武将上限，提升刷出紫/橙绝世名将概率。', baseCost: { wood: 100, iron: 80, food: 100 }, baseTime: 32, popPerLevel: 2, maxLevel: 21 },
    market:    { id: 'market',    name: '市场',   icon: '⚖️', desc: '木铁粮互换与道具买卖，每级降 1% 交易税。', baseCost: { wood: 110, iron: 90, food: 90 }, baseTime: 30, popPerLevel: 2, maxLevel: 21 },
    post:      { id: 'post',      name: '馆驿',   icon: '🚩', desc: '加快多城间运粮与调兵速度，提升运输效率。', baseCost: { wood: 140, iron: 110, food: 120 }, baseTime: 38, popPerLevel: 3, maxLevel: 21 }
  };

  // 18 大兵种（原版方便面三国11兵种 + 九万亩7大战术兵种：剑盾/陌刀/长矛/强弩/火弓/重骑/剑骑！）
  const UNITS = {
    // 通用开荒兵种（免研发即可直接搭配！）
    danyang:  { id: 'danyang',  name: '丹阳兵',   faction: 'all', type: '步兵', icon: '🛡️', atk: 26,  def: 28,  speed: 18, carry: 48, foodUpkeep: 1, cost: { wood: 35,  iron: 30,  food: 30 },  trainTime: 8,  academyReq: 0, researchCost: null, desc: '免研发便宜速招、高负重，前期打野掠夺利器。' },
    jiandun:  { id: 'jiandun',  name: '剑盾兵',   faction: 'all', type: '盾兵', icon: '🔰', atk: 34,  def: 68,  speed: 15, carry: 42, foodUpkeep: 1, cost: { wood: 55,  iron: 65,  food: 45 },  trainTime: 12, academyReq: 0, researchCost: null, desc: '【九万亩王牌前排】免研发！能抗能打克弓弩，搭枪兵触发[铜墙铁壁]！' },
    changmao: { id: 'changmao', name: '长矛兵',   faction: 'all', type: '枪兵', icon: '🔱', atk: 44,  def: 40,  speed: 16, carry: 36, foodUpkeep: 1, cost: { wood: 60,  iron: 45,  food: 40 },  trainTime: 11, academyReq: 1, researchCost: { wood: 220, iron: 180, food: 180 }, desc: '卡门反骑神兵！对骑兵+30%克制，搭盾兵触发[铜墙铁壁]！' },

    // 九万亩进阶通用战术兵种
    modao:    { id: 'modao',    name: '陌刀兵',   faction: 'all', type: '枪兵', icon: '🗡️', atk: 88,  def: 72,  speed: 13, carry: 40, foodUpkeep: 2, cost: { wood: 95,  iron: 140, food: 85 },  trainTime: 22, academyReq: 3, researchCost: { wood: 650, iron: 850, food: 550 }, desc: '重甲斩马神兵！骑兵克星，与剑盾兵堪称全能肝帝流！' },
    qiangnu:  { id: 'qiangnu',  name: '强弩兵',   faction: 'all', type: '弓弩', icon: '🎯', atk: 96,  def: 36,  speed: 14, carry: 35, foodUpkeep: 2, cost: { wood: 125, iron: 95,  food: 75 },  trainTime: 20, academyReq: 3, researchCost: { wood: 750, iron: 620, food: 500 }, desc: '破甲远程主力！克枪兵，配重骑兵触发[冲锋齐射]+20%攻！' },
    huogong:  { id: 'huogong',  name: '火弓兵',   faction: 'all', type: '弓弩', icon: '🔥', atk: 112, def: 32,  speed: 15, carry: 32, foodUpkeep: 2, siegeBonus: 1.5, cost: { wood: 150, iron: 110, food: 90 }, trainTime: 24, academyReq: 4, researchCost: { wood: 950, iron: 800, food: 650 }, desc: '火箭焚营！自带1.5x攻城灼烧，配器械触发[烈焰焚城]！' },
    jianqi:   { id: 'jianqi',   name: '剑骑兵',   faction: 'all', type: '骑兵', icon: '🏇', atk: 118, def: 64,  speed: 30, carry: 70, foodUpkeep: 3, cost: { wood: 155, iron: 190, food: 145 }, trainTime: 26, academyReq: 4, researchCost: { wood: 900, iron: 1150, food: 850 }, desc: '高移速跳斩突击骑！极速挖地抢20×20地图资源！' },
    zhongqi:  { id: 'zhongqi',  name: '重骑兵',   faction: 'all', type: '骑兵', icon: '🐎', atk: 168, def: 118, speed: 22, carry: 75, foodUpkeep: 4, cost: { wood: 210, iron: 260, food: 195 }, trainTime: 34, academyReq: 6, researchCost: { wood: 1400, iron: 1750, food: 1200 }, desc: '冲锋击飞控场！与强弩兵触发[冲锋齐射]，与剑骑触发[闪电挖地]！' },

    // 魏国专属
    qingzhou: { id: 'qingzhou', name: '青州兵',   faction: 'wei', type: '步兵', icon: '⚔️', atk: 74,  def: 46,  speed: 14, carry: 42, foodUpkeep: 1, cost: { wood: 75,  iron: 95,  food: 65 },  trainTime: 16, academyReq: 2, researchCost: { wood: 400, iron: 500, food: 300 }, desc: '魏国核心神步！1粮耗超高攻击，刷山性价比之王。' },
    hubaoqi:  { id: 'hubaoqi',  name: '虎豹骑',   faction: 'wei', type: '骑兵', icon: '🦁', atk: 192, def: 132, speed: 21, carry: 82, foodUpkeep: 4, cost: { wood: 225, iron: 285, food: 210 }, trainTime: 36, academyReq: 6, researchCost: { wood: 1450, iron: 1850, food: 1200 }, desc: '魏国终极精锐重骑，攻防双绝，决战霸主！' },

    // 蜀国专属
    yuanrong: { id: 'yuanrong', name: '元戎弩兵', faction: 'shu', type: '弓弩', icon: '🏹', atk: 72,  def: 38,  speed: 16, carry: 38, foodUpkeep: 1, cost: { wood: 90,  iron: 75,  food: 60 },  trainTime: 15, academyReq: 2, researchCost: { wood: 450, iron: 400, food: 300 }, desc: '蜀国标志性1粮连弩，前期无损刷山神兵。' },
    xiliang:  { id: 'xiliang',  name: '西凉铁骑', faction: 'shu', type: '骑兵', icon: '🐎', atk: 135, def: 82,  speed: 27, carry: 75, foodUpkeep: 3, cost: { wood: 160, iron: 210, food: 160 }, trainTime: 26, academyReq: 5, researchCost: { wood: 1000, iron: 1300, food: 900 }, desc: '高机动突击铁骑，野外扫图效率出众。' },
    wudang:   { id: 'wudang',   name: '无当飞军', faction: 'shu', type: '步兵', icon: '⚡', atk: 168, def: 104, speed: 38, carry: 68, foodUpkeep: 3, cost: { wood: 200, iron: 230, food: 190 }, trainTime: 32, academyReq: 7, researchCost: { wood: 1800, iron: 2000, food: 1500 }, desc: '全游速度之王！配神驹实现闪电刷山挖地。' },

    // 吴国专属
    shanyue:  { id: 'shanyue',  name: '山越兵',   faction: 'wu',  type: '步兵', icon: '🪓', atk: 58,  def: 56,  speed: 17, carry: 52, foodUpkeep: 1, cost: { wood: 70,  iron: 65,  food: 55 },  trainTime: 14, academyReq: 2, researchCost: { wood: 380, iron: 380, food: 320 }, desc: '吴国山地精兵，攻防均衡、负重高。' },
    chexia:   { id: 'chexia',   name: '车下虎士', faction: 'wu',  type: '盾兵', icon: '🗡️', atk: 84,  def: 76,  speed: 15, carry: 46, foodUpkeep: 1, cost: { wood: 90,  iron: 110, food: 75 },  trainTime: 19, academyReq: 4, researchCost: { wood: 800, iron: 950, food: 650 }, desc: '吴国近卫重盾虎士，攻坚守城皆强！' },
    huqi:     { id: 'huqi',     name: '吴虎骑',   faction: 'wu',  type: '骑兵', icon: '🐅', atk: 176, def: 122, speed: 20, carry: 76, foodUpkeep: 3, cost: { wood: 195, iron: 240, food: 185 }, trainTime: 31, academyReq: 6, researchCost: { wood: 1350, iron: 1650, food: 1150 }, desc: '吴国重骑主力，3粮耗超高单兵战力。' },

    // 通用攻城器械
    ram:      { id: 'ram',      name: '冲城车',   faction: 'all', type: '器械', icon: '🪵', atk: 115, def: 88,  speed: 9,  carry: 30, foodUpkeep: 3, siegeBonus: 2.2, cost: { wood: 260, iron: 180, food: 120 }, trainTime: 38, academyReq: 5, researchCost: { wood: 1200, iron: 900, food: 700 }, desc: '对城墙与名城造成 2.2 倍破城伤害。' },
    catapult: { id: 'catapult', name: '霹雳车',   faction: 'all', type: '器械', icon: '☄️', atk: 245, def: 65,  speed: 7,  carry: 20, foodUpkeep: 5, siegeBonus: 3.0, cost: { wood: 420, iron: 360, food: 220 }, trainTime: 55, academyReq: 8, researchCost: { wood: 2600, iron: 2400, food: 1600 }, desc: '终极攻城利器，3倍破城，专克0-0-14帝都名城。' }
  };

  // 装备模板
  const EQUIP_TEMPLATES = [
    { id: 'w1', slot: 'weapon', tier: 1, name: '环首铁刀',   icon: '🗡️', baseVal: 18,  armyPct: 0.04, sellCopper: 180 },
    { id: 'w2', slot: 'weapon', tier: 2, name: '流星狼牙锤', icon: '🔱', baseVal: 46,  armyPct: 0.08, sellCopper: 420 },
    { id: 'w3', slot: 'weapon', tier: 3, name: '古锭宝刀',   icon: '⚔️', baseVal: 88,  armyPct: 0.14, sellCopper: 950 },
    { id: 'w4', slot: 'weapon', tier: 4, name: '青龙偃月刀', icon: '🐉', baseVal: 168, armyPct: 0.22, sellCopper: 2200 },
    { id: 'a1', slot: 'armor',  tier: 1, name: '藤甲轻铠',   icon: '🥋', baseVal: 20,  armyPct: 0.04, sellCopper: 180 },
    { id: 'a2', slot: 'armor',  tier: 2, name: '血怒明光铠', icon: '🛡️', baseVal: 50,  armyPct: 0.08, sellCopper: 420 },
    { id: 'a3', slot: 'armor',  tier: 3, name: '玄铁锁子甲', icon: '🧥', baseVal: 98,  armyPct: 0.14, sellCopper: 950 },
    { id: 'a4', slot: 'armor',  tier: 4, name: '麒麟吞兽铠', icon: '🦁', baseVal: 185, armyPct: 0.22, sellCopper: 2200 },
    { id: 'h1', slot: 'horse',  tier: 1, name: '河曲良马',   icon: '🐴', baseVal: 12,  armyPct: 0.12, sellCopper: 200 },
    { id: 'h2', slot: 'horse',  tier: 2, name: '大宛汗血',   icon: '🐎', baseVal: 24,  armyPct: 0.24, sellCopper: 500 },
    { id: 'h3', slot: 'horse',  tier: 3, name: '的卢宝马',   icon: '🦄', baseVal: 38,  armyPct: 0.38, sellCopper: 1100 },
    { id: 'h4', slot: 'horse',  tier: 4, name: '赤兔神驹',   icon: '🔥', baseVal: 55,  armyPct: 0.55, sellCopper: 2600 }
  ];

  // 道具三大分类：装备(equip) / 药品(medicine) / 资源包(resource)
  const ITEM_CATEGORIES = [
    { id: 'equip',    name: '装备',   icon: '⚔️' },
    { id: 'medicine', name: '药品',   icon: '💊' },
    { id: 'resource', name: '资源包', icon: '📦' }
  ];

  const ITEMS = {
    refine_stone:     { id: 'refine_stone',     cat: 'equip',    name: '炼化石',     icon: '🔮', buyCopper: 450,  sellCopper: 220,  desc: '铁匠铺装备炼化、词条重铸与初炼属性转移材料。', exchangeRes: { wood: 300, iron: 350, food: 250 } },
    equip_box:        { id: 'equip_box',        cat: 'equip',    name: '神兵装备箱', icon: '🎁', buyCopper: 820,  sellCopper: 400,  desc: '开启随机获 1~3 阶带词条武器/防具/坐骑，高率自带初炼！', exchangeRes: { wood: 450, iron: 550, food: 350 } },
    heal_pill:        { id: 'heal_pill',        cat: 'medicine', name: '大还丹',     icon: '💊', buyCopper: 320,  sellCopper: 160,  desc: '立即将指定武将能量(体力)与忠诚回满至 100%。', exchangeRes: { wood: 220, iron: 220, food: 360 } },
    stamina_soup:     { id: 'stamina_soup',     cat: 'medicine', name: '十全补气汤', icon: '🍵', buyCopper: 260,  sellCopper: 130,  desc: '立即将全军所有空闲武将能量(体力)恢复 +50%！', exchangeRes: { wood: 180, iron: 180, food: 300 } },
    loyalty_wine:     { id: 'loyalty_wine',     cat: 'medicine', name: '杜康忠义酒', icon: '🍶', buyCopper: 280,  sellCopper: 140,  desc: '犒赏三军，令麾下全部武将忠诚度瞬间升至 100%！', exchangeRes: { wood: 200, iron: 200, food: 300 } },
    peace_card:       { id: 'peace_card',       cat: 'medicine', name: '休战安神符', icon: '🕊️', buyCopper: 750,  sellCopper: 350,  desc: '开启 2 小时免战保护，并立刻劝退来袭的敌对 NPC。', exchangeRes: { wood: 450, iron: 450, food: 450 } },
    res_pack:         { id: 'res_pack',         cat: 'resource', name: '军需资源包', icon: '📦', buyCopper: 680,  sellCopper: 340,  desc: '立即为当前城池补充木、铁、粮各 1500。', exchangeRes: { wood: 1500, iron: 1500, food: 1500 } },
    food_bag:         { id: 'food_bag',         cat: 'resource', name: '丰收军粮袋', icon: '🌾', buyCopper: 420,  sellCopper: 210,  desc: '立即为当前城池补充 3200 军粮，解负粮燃眉之急！', exchangeRes: { wood: 200, iron: 200, food: 3200 } },
    star_gem:         { id: 'star_gem',         cat: 'resource', name: '星辰宝石',   icon: '💎', buyCopper: 1200, sellCopper: 600,  desc: '开启 30 分钟星辰祝福：产量+25%、攻防+15%、队列+1。', exchangeRes: { wood: 700, iron: 700, food: 700 } },
    speed_15m:        { id: 'speed_15m',        cat: 'resource', name: '鲁班加速符', icon: '⏩', buyCopper: 360,  sellCopper: 180,  desc: '当前城池建造/征兵队列立即减少 15 分钟！', exchangeRes: { wood: 260, iron: 260, food: 260 } },
    speed_1h:         { id: 'speed_1h',         cat: 'resource', name: '急造令(1时)',icon: '⏱️', buyCopper: 880,  sellCopper: 440,  desc: '当前城池建造/征兵队列立即减少 1 小时！', exchangeRes: { wood: 550, iron: 550, food: 550 } },
    speed_instant:    { id: 'speed_instant',    cat: 'resource', name: '神工秒建令', icon: '⚡', buyCopper: 1600, sellCopper: 800,  desc: '立即瞬间完成当前城池正在进行的建筑升级！', exchangeRes: { wood: 900, iron: 900, food: 900 } },
    build_queue_card: { id: 'build_queue_card', cat: 'resource', name: '工匠队列令', icon: '🏗️', buyCopper: 1500, sellCopper: 750,  desc: '永久增加 1 个建筑施工队列上限（最高扩至 5 队）！', exchangeRes: { wood: 800, iron: 800, food: 800 } },
    recruit_ord:      { id: 'recruit_ord',      cat: 'resource', name: '招贤榜',     icon: '📜', buyCopper: 380,  sellCopper: 190,  desc: '立即刷新茅庐，高概率刷出紫/橙绝世名将！', exchangeRes: { wood: 260, iron: 260, food: 320 } },
    rank_seal:        { id: 'rank_seal',        cat: 'resource', name: '爵位印绶',   icon: '🎖️', buyCopper: 900,  sellCopper: 450,  desc: '晋升汉末爵位所需信物，解锁多城与名将资格。', exchangeRes: { wood: 500, iron: 500, food: 500 } }
  };

  // 历史唯一名将池（含《九万亩》T0/T1人气神将：霍去病、关羽、关银屏、白起等！）
  const FAMOUS_GENERALS = [
    { name: '霍去病', gender: '男', stars: 10, growth: 4.9, atk: 98, def: 82, intel: 80, title: '冠军侯',   reqRank: 5 },
    { name: '吕布',   gender: '男', stars: 10, growth: 4.9, atk: 99, def: 80, intel: 42, title: '飞将',     reqRank: 6 },
    { name: '赵云',   gender: '男', stars: 9,  growth: 4.6, atk: 88, def: 84, intel: 76, title: '常胜将军', reqRank: 4 },
    { name: '诸葛亮', gender: '男', stars: 9,  growth: 4.7, atk: 66, def: 78, intel: 99, title: '卧龙',     reqRank: 5 },
    { name: '白起',   gender: '男', stars: 9,  growth: 4.7, atk: 94, def: 82, intel: 84, title: '武安君',   reqRank: 5 },
    { name: '关羽',   gender: '男', stars: 8,  growth: 4.5, atk: 90, def: 74, intel: 70, title: '武圣',     reqRank: 3 },
    { name: '关银屏', gender: '女', stars: 8,  growth: 4.4, atk: 84, def: 76, intel: 72, title: '虎女',     reqRank: 2 },
    { name: '张辽',   gender: '男', stars: 8,  growth: 4.4, atk: 84, def: 78, intel: 78, title: '逍遥津',   reqRank: 3 },
    { name: '周瑜',   gender: '男', stars: 8,  growth: 4.4, atk: 74, def: 74, intel: 94, title: '美周郎',   reqRank: 4 },
    { name: '孙尚香', gender: '女', stars: 8,  growth: 4.3, atk: 82, def: 72, intel: 74, title: '弓腰姬',   reqRank: 2 },
    { name: '貂蝉',   gender: '女', stars: 8,  growth: 4.4, atk: 64, def: 68, intel: 90, title: '闭月',     reqRank: 3 },
    { name: '黄月英', gender: '女', stars: 8,  growth: 4.4, atk: 60, def: 74, intel: 95, title: '奇才',     reqRank: 4 },
    { name: '张飞',   gender: '男', stars: 7,  growth: 4.2, atk: 86, def: 70, intel: 42, title: '万人敌',   reqRank: 2 },
    { name: '典韦',   gender: '男', stars: 7,  growth: 4.2, atk: 85, def: 80, intel: 40, title: '恶来',     reqRank: 2 },
    { name: '太史慈', gender: '男', stars: 7,  growth: 4.1, atk: 82, def: 74, intel: 62, title: '江东猛将', reqRank: 2 },
    { name: '甄姬',   gender: '女', stars: 7,  growth: 4.1, atk: 58, def: 76, intel: 86, title: '洛神',     reqRank: 2 }
  ];

  const SURNAMES = ['李', '王', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '林', '罗'];
  const MALE_NAMES = ['猛', '勇', '威', '霸', '忠', '义', '兴', '平', '安', '顺', '龙', '虎', '豹', '烈', '刚', '毅', '云', '风'];
  const FEMALE_NAMES = ['婉', '瑶', '琳', '嫣', '雪', '兰', '霜', '月', '柔', '英', '琪', '若', '晴', '秀', '红', '玉'];

  const WORLD_CITIES = [
    { id: 'ai_huangjin',    name: '广宗黄巾寨', type: 'ai_city', ruler: '张宝',     dist: 16, power: 4500,  wallLv: 5,  layout: { wood: 4, iron: 4, food: 6 },  reward: { wood: 2600, iron: 2400, food: 3000 }, desc: '黄巾据点，前中期练兵攻城。' },
    { id: 'ai_hulao',       name: '虎牢关',     type: 'famous',  ruler: '董卓军',   dist: 24, power: 14000, wallLv: 10, layout: { wood: 1, iron: 1, food: 12 }, reward: { wood: 6500, iron: 7500, food: 9000 }, desc: '天下雄关，占领化为 1-1-12 粮城！' },
    { id: 'famous_xuchang', name: '许昌名城',   type: 'famous',  ruler: '魏军禁卫', dist: 34, power: 32000, wallLv: 14, layout: { wood: 0, iron: 0, food: 14 }, reward: { wood: 15000, iron: 16000, food: 22000 }, desc: '0-0-14 全粮顶级名城（上限23级）' },
    { id: 'famous_chengdu', name: '成都名城',   type: 'famous',  ruler: '益州禁军', dist: 38, power: 35000, wallLv: 14, layout: { wood: 0, iron: 0, food: 14 }, reward: { wood: 16000, iron: 16000, food: 24000 }, desc: '天府 0-0-14 全粮养兵大本营！' },
    { id: 'famous_luoyang', name: '洛阳帝都',   type: 'capital', ruler: '霸主联军', dist: 46, power: 75000, wallLv: 18, layout: { wood: 0, iron: 0, food: 14 }, reward: { wood: 40000, iron: 40000, food: 60000 }, desc: '攻克帝都即可号令群雄一统天下！' }
  ];

  const NPC_LORDS = [
    { id: 'npc_shuijing', name: '水镜先生', icon: '🧙', role: '隐士', relationInit: 45, initPower: 600,  quote: '携薄礼来访，老夫可指点将领武艺。', actions: ['visit_exp', 'gift'] },
    { id: 'npc_liubiao',  name: '荆州刘表', icon: '📜', role: '名士', relationInit: 30, initPower: 1800, quote: '好感达 60 结盟后，可随时借粮救急。', actions: ['gift', 'borrow_food'] },
    { id: 'npc_lvbu',     name: '飞将吕布', icon: '👹', role: '擂主', relationInit: 10, initPower: 5200, quote: '谁敢与我单挑？不损兵，胜者夺神驹！', actions: ['duel'] },
    { id: 'npc_yuanshao', name: '冀州袁绍', icon: '👑', role: '诸侯', relationInit: 0,  initPower: 2600, quote: '四世三公！可送礼结好，亦可劫我粮车！', actions: ['gift', 'raid_npc'] },
    { id: 'npc_zhangjiao',name: '黄巾张角', icon: '⚡', role: '敌寇', relationInit: -45,initPower: 1100, quote: '黄巾势大！清剿先锋营得粮与初炼装！', actions: ['raid_npc'] },
    { id: 'npc_dongzhuo', name: '西凉董卓', icon: '🔥', role: '霸寇', relationInit: -60,initPower: 3800, quote: '常派西凉铁骑劫掠四方，击退奖重赏！', actions: ['raid_npc'] }
  ];

  const RANDOM_EVENTS = [
    {
      id: 'ev_refugees', title: '🌾 流民来投', desc: '一群壮丁逃难至城下，愿效力军前。',
      choiceA: { label: '开仓收编(耗粮400→剑盾兵×18)', cost: { food: 400 }, reward: { troops: { jiandun: 18 } } },
      choiceB: { label: '施粥安抚(免费→炼化石×1+声望60)', cost: {}, reward: { items: { refine_stone: 1 }, fame: 60 } }
    },
    {
      id: 'ev_huatuo', title: '🏥 华佗云游', desc: '神医华佗途径贵城，愿为全军诊治。',
      choiceA: { label: '重礼挽留(木200粮200→全体满体+大还丹×1)', cost: { wood: 200, food: 200 }, reward: { healAll: true, items: { heal_pill: 1 } } },
      choiceB: { label: '免费义诊(全军武将体力恢复100%)', cost: {}, reward: { healAll: true } }
    },
    {
      id: 'ev_blacksmith', title: '⚒️ 西域神匠', desc: '神秘锻造师兜售一件二炼词条神兵胚子。',
      choiceA: { label: '铁矿买下(耗铁500→必得二炼词条装备)', cost: { iron: 500 }, reward: { equip: { tier: 2, refine: 2 } } },
      choiceB: { label: '免费讨教(获炼化石×2)', cost: {}, reward: { items: { refine_stone: 2 } } }
    },
    {
      id: 'ev_seal', title: '🎖️ 汉室密使', desc: '朝廷密使赞赏主公剿匪有功，特赐嘉奖。',
      choiceA: { label: '领受印绶(免费→爵位印绶×1+声望100)', cost: {}, reward: { items: { rank_seal: 1 }, fame: 100 } },
      choiceB: { label: '折现军饷(免费→铜钱800+星辰宝石×1)', cost: {}, reward: { copper: 800, items: { star_gem: 1 } } }
    }
  ];

  const QUESTS = [
    { id: 'q_newbie',  title: '开国初兴', desc: '领取开国新手大礼包',   check: (st) => !!st.newbieGiftClaimed,       reward: { copper: 400, items: { speed_15m: 2 } } },
    { id: 'q_pop60',   title: '小有规模', desc: '总人口达到 60',        check: (st, S) => S.getTotalPop() >= 60,     reward: { copper: 500, res: { wood: 600, iron: 600, food: 800 }, items: { speed_15m: 2 } } },
    { id: 'q_bandit1', title: '初战告捷', desc: '攻破 1 次野外山寨',    check: (st) => st.stats.banditsWon >= 1,     reward: { copper: 400, items: { star_gem: 1, rank_seal: 1 } } },
    { id: 'q_wild1',   title: '开疆拓土', desc: '在20×20地图占领1块地', check: (st) => (st.ownedWilds || []).length >= 1, reward: { copper: 600, items: { equip_box: 1, refine_stone: 2 } } },
    { id: 'q_rank1',   title: '加官进爵', desc: '爵位晋升至【公士】',   check: (st) => (st.rankLv || 0) >= 1,        reward: { copper: 600, items: { recruit_ord: 2, refine_stone: 2 } } },
    { id: 'q_bandit5', title: '刷山达人', desc: '攻破 5 级以上山寨',    check: (st) => st.stats.maxBanditLv >= 5,    reward: { copper: 800, items: { refine_stone: 3, rank_seal: 1 } } },
    { id: 'q_subcity', title: '多城霸业', desc: '拥有 2 座以上城池',    check: (st) => st.cities.length >= 2,        reward: { copper: 1500, res: { wood: 2000, iron: 2000, food: 3500 }, items: { star_gem: 2 } } },
    { id: 'q_marry',   title: '将门虎子', desc: '完成 1 次武将结婚',    check: (st) => st.stats.marriages >= 1,      reward: { copper: 2000, items: { star_gem: 3, refine_stone: 5 } } },
    { id: 'q_unify',   title: '一统天下', desc: '攻克洛阳帝都',         check: (st) => !!st.stats.unified,           reward: { copper: 9999, items: { star_gem: 10, refine_stone: 10 } } }
  ];

  // 1~40 级山寨（附带守军兵种类型，方便玩家利用五系克制以弱胜强！）
  const BANDIT_CLASSES = ['步兵', '骑兵', '弓弩', '枪兵', '盾兵'];
  function getBanditCamp(level) {
    const lv = Math.max(1, Math.min(40, level));
    const losslessAtk = Math.round(160 + lv * 105 + lv * lv * 20);
    const baseLoot = Math.round(120 + lv * 100 + lv * lv * 13);
    const dist = 6 + Math.floor(lv * 0.65);
    const exp = Math.round(55 + lv * 40 + lv * lv * 4);
    const fame = Math.round(20 + lv * 15);
    const copper = Math.round(70 + lv * 35);
    const enemyClass = BANDIT_CLASSES[lv % BANDIT_CLASSES.length];
    return {
      level: lv,
      name: `${lv}级山寨`,
      enemyClass,
      losslessAtk,
      dist,
      loot: { wood: baseLoot, iron: Math.round(baseLoot * 0.92), food: Math.round(baseLoot * 1.15) },
      copper, fame, exp,
      equipDropChance: Math.min(0.68, 0.20 + lv * 0.012),
      generalDropChance: lv >= 5 ? Math.min(0.28, 0.05 + lv * 0.005) : 0.02,
      stoneDropChance: Math.min(0.45, 0.14 + lv * 0.008),
      sealDropChance: lv >= 3 ? Math.min(0.32, 0.07 + lv * 0.006) : 0.03,
      maxEquipTier: lv < 8 ? 1 : lv < 18 ? 2 : lv < 30 ? 3 : 4
    };
  }

  return {
    FACTIONS, CLASS_COUNTERS, SYNERGIES, POLICIES, EQUIP_AFFIXES,
    RANKS, NEWBIE_GIFT, getOfficeGift, getGeneralQuality,
    RESOURCE_FIELDS, BUILDINGS, UNITS, EQUIP_TEMPLATES, ITEM_CATEGORIES, ITEMS,
    FAMOUS_GENERALS, SURNAMES, MALE_NAMES, FEMALE_NAMES,
    WORLD_CITIES, NPC_LORDS, RANDOM_EVENTS, QUESTS, getBanditCamp
  };
})();
