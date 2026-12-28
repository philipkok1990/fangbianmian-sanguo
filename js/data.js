// 《方便面三国》静态配置表 (纯前端只读“数据库”)
window.FM = window.FM || {};

window.FM.DATA = (function () {
  // 三大阵营
  const FACTIONS = {
    wei: {
      id: 'wei',
      name: '魏国',
      color: '#2b5ea8',
      bg: '#e8f0fb',
      ruler: '曹操',
      slogan: '青州精步、虎豹铁骑，高性价比持久战之王',
      trait: '医舍伤兵恢复率 +10%，青州兵性价比极高',
      bonus: { healBonus: 0.1 }
    },
    shu: {
      id: 'shu',
      name: '蜀国',
      color: '#2d7a47',
      bg: '#e8f7ed',
      ruler: '刘备',
      slogan: '元戎强弩、无当飞军，全图极速刷山之王',
      trait: '部队基础行军速度 +10%，擅长高速刷山寨',
      bonus: { speedBonus: 0.1 }
    },
    wu: {
      id: 'wu',
      name: '吴国',
      color: '#b83227',
      bg: '#fcece9',
      ruler: '孙权',
      slogan: '丹阳速招、车下虎士，前期节奏与守御均衡',
      trait: '丹阳兵无需研发且征兵极快，地窖藏粮 +15%',
      bonus: { cellarBonus: 0.15 }
    }
  };

  // 城外资源田 (木-铁-粮)
  const RESOURCE_FIELDS = {
    wood: {
      id: 'wood',
      name: '林场',
      res: 'wood',
      icon: '🌲',
      baseProd: 28,
      baseCost: { wood: 45, iron: 35, food: 30 },
      baseTime: 18,
      popPerLevel: 2
    },
    iron: {
      id: 'iron',
      name: '铁矿',
      res: 'iron',
      icon: '⛏️',
      baseProd: 25,
      baseCost: { wood: 50, iron: 30, food: 35 },
      baseTime: 20,
      popPerLevel: 2
    },
    food: {
      id: 'food',
      name: '农田',
      res: 'food',
      icon: '🌾',
      baseProd: 34,
      baseCost: { wood: 40, iron: 30, food: 25 },
      baseTime: 16,
      popPerLevel: 2
    }
  };

  // 城内建筑
  const BUILDINGS = {
    office: {
      id: 'office',
      name: '官府',
      icon: '🏛️',
      desc: '城池核心，决定其他建筑最高等级，每级减少建造耗时 3%，内置宝库。',
      baseCost: { wood: 120, iron: 100, food: 90 },
      baseTime: 35,
      popPerLevel: 4,
      maxLevel: 21
    },
    warehouse: {
      id: 'warehouse',
      name: '仓库',
      icon: '🏚️',
      desc: '提升木材、铁矿、粮食的存储上限，防止爆仓浪费。',
      baseCost: { wood: 90, iron: 70, food: 60 },
      baseTime: 25,
      popPerLevel: 2,
      maxLevel: 21
    },
    cellar: {
      id: 'cellar',
      name: '地窖',
      icon: '🕳️',
      desc: '在敌军掠夺时藏匿保护一定量资源，前期防狼必备。',
      baseCost: { wood: 70, iron: 50, food: 50 },
      baseTime: 20,
      popPerLevel: 1,
      maxLevel: 21
    },
    barracks: {
      id: 'barracks',
      name: '兵营',
      icon: '⛺',
      desc: '招募士兵，每级加快征兵速度 4%。',
      baseCost: { wood: 110, iron: 100, food: 80 },
      baseTime: 30,
      popPerLevel: 3,
      maxLevel: 21
    },
    academy: {
      id: 'academy',
      name: '讲武堂',
      icon: '📜',
      desc: '研发解锁本国高级兵种与攻城器械。',
      baseCost: { wood: 130, iron: 120, food: 100 },
      baseTime: 38,
      popPerLevel: 3,
      maxLevel: 21
    },
    smith: {
      id: 'smith',
      name: '铁匠铺',
      icon: '⚒️',
      desc: '升级部队攻击/防御科技，并进行装备炼化与初炼属性转移。',
      baseCost: { wood: 120, iron: 140, food: 80 },
      baseTime: 35,
      popPerLevel: 3,
      maxLevel: 21
    },
    clinic: {
      id: 'clinic',
      name: '医舍',
      icon: '🏥',
      desc: '加速武将体力恢复，并降低战斗中士兵阵亡率（每级 +2.5% 伤兵救回）。',
      baseCost: { wood: 95, iron: 80, food: 110 },
      baseTime: 28,
      popPerLevel: 2,
      maxLevel: 21
    },
    wall: {
      id: 'wall',
      name: '城墙',
      icon: '🧱',
      desc: '提升守城部队与守将防御力（每级 +5% 守城防御加成）。',
      baseCost: { wood: 100, iron: 130, food: 70 },
      baseTime: 32,
      popPerLevel: 2,
      maxLevel: 21
    },
    tavern: {
      id: 'tavern',
      name: '茅庐',
      icon: '🏮',
      desc: '招贤纳士，等级越高可容纳武将越多、刷出高成长名将概率越高。',
      baseCost: { wood: 100, iron: 80, food: 100 },
      baseTime: 30,
      popPerLevel: 2,
      maxLevel: 21
    },
    market: {
      id: 'market',
      name: '市场',
      icon: '⚖️',
      desc: '与 NPC 商队互换木/铁/粮，做“倒爷”调剂余缺，等级越高手续费越低。',
      baseCost: { wood: 110, iron: 90, food: 90 },
      baseTime: 28,
      popPerLevel: 2,
      maxLevel: 21
    },
    post: {
      id: 'post',
      name: '馆驿',
      icon: '🚩',
      desc: '管理分城开拓与情报，3级起可开拓经典 1-1-12 产粮分城。',
      baseCost: { wood: 140, iron: 110, food: 120 },
      baseTime: 40,
      popPerLevel: 3,
      maxLevel: 21
    }
  };

  // 兵种定义 (按魏/蜀/吴经典特色 + 通用攻城器械)
  const UNITS = {
    // 通用基础兵（吴国特长，三国均可用作前期过渡，吴国造价与时间更优）
    danyang: {
      id: 'danyang',
      name: '丹阳兵',
      faction: 'all',
      type: '步兵',
      icon: '🛡️',
      atk: 26,
      def: 28,
      speed: 18,
      carry: 45,
      foodUpkeep: 1,
      cost: { wood: 35, iron: 30, food: 30 },
      trainTime: 10,
      academyReq: 0,
      researchCost: null,
      desc: '无需研发即可招募，便宜快招、负重高，前期打野与掠夺利器。'
    },
    // 魏国特色
    qingzhou: {
      id: 'qingzhou',
      name: '青州兵',
      faction: 'wei',
      type: '步兵',
      icon: '⚔️',
      atk: 70,
      def: 42,
      speed: 14,
      carry: 40,
      foodUpkeep: 1,
      cost: { wood: 75, iron: 95, food: 65 },
      trainTime: 18,
      academyReq: 2,
      researchCost: { wood: 400, iron: 500, food: 300 },
      desc: '魏国核心王牌步兵！每点粮耗提供超高攻击，刷山寨与偷袭名城神兵。'
    },
    hubaoqi: {
      id: 'hubaoqi',
      name: '虎豹骑',
      faction: 'wei',
      type: '骑兵',
      icon: '🐎',
      atk: 180,
      def: 120,
      speed: 20,
      carry: 80,
      foodUpkeep: 4,
      cost: { wood: 220, iron: 280, food: 210 },
      trainTime: 36,
      academyReq: 6,
      researchCost: { wood: 1400, iron: 1800, food: 1200 },
      desc: '魏国精锐重骑，攻防兼备但粮耗较高，后期决战主力。'
    },
    // 蜀国特色
    yuanrong: {
      id: 'yuanrong',
      name: '元戎弩兵',
      faction: 'shu',
      type: '弩兵',
      icon: '🏹',
      atk: 65,
      def: 35,
      speed: 16,
      carry: 38,
      foodUpkeep: 1,
      cost: { wood: 90, iron: 75, food: 60 },
      trainTime: 16,
      academyReq: 2,
      researchCost: { wood: 450, iron: 400, food: 300 },
      desc: '蜀国标志性连弩精兵，性价比均衡，前中期无损刷山寨主力。'
    },
    xiliang: {
      id: 'xiliang',
      name: '西凉铁骑',
      faction: 'shu',
      type: '骑兵',
      icon: '🐎',
      atk: 125,
      def: 75,
      speed: 26,
      carry: 75,
      foodUpkeep: 3,
      cost: { wood: 160, iron: 210, food: 160 },
      trainTime: 28,
      academyReq: 5,
      researchCost: { wood: 1000, iron: 1300, food: 900 },
      desc: '高机动突击骑兵，行军迅捷，野外刷山效率出众。'
    },
    wudang: {
      id: 'wudang',
      name: '无当飞军',
      faction: 'shu',
      type: '特战',
      icon: '⚡',
      atk: 155,
      def: 95,
      speed: 38,
      carry: 65,
      foodUpkeep: 3,
      cost: { wood: 200, iron: 230, food: 190 },
      trainTime: 34,
      academyReq: 7,
      researchCost: { wood: 1800, iron: 2000, food: 1500 },
      desc: '全游速度之王！搭配极品坐骑可实现闪电刷山寨。'
    },
    // 吴国特色
    shanyue: {
      id: 'shanyue',
      name: '山越兵',
      faction: 'wu',
      type: '步兵',
      icon: '🪓',
      atk: 54,
      def: 52,
      speed: 17,
      carry: 50,
      foodUpkeep: 1,
      cost: { wood: 70, iron: 65, food: 55 },
      trainTime: 15,
      academyReq: 2,
      researchCost: { wood: 380, iron: 380, food: 320 },
      desc: '吴国山地精兵，攻防均衡、负重高，适合稳健扩张。'
    },
    chexia: {
      id: 'chexia',
      name: '车下虎士',
      faction: 'wu',
      type: '步兵',
      icon: '🗡️',
      atk: 78,
      def: 60,
      speed: 15,
      carry: 45,
      foodUpkeep: 1,
      cost: { wood: 90, iron: 110, food: 75 },
      trainTime: 20,
      academyReq: 4,
      researchCost: { wood: 800, iron: 950, food: 650 },
      desc: '吴国近卫虎士，攻坚稳健，兼顾刷山与守城。'
    },
    huqi: {
      id: 'huqi',
      name: '吴虎骑',
      faction: 'wu',
      type: '骑兵',
      icon: '🐎',
      atk: 165,
      def: 115,
      speed: 19,
      carry: 75,
      foodUpkeep: 3,
      cost: { wood: 195, iron: 240, food: 185 },
      trainTime: 32,
      academyReq: 6,
      researchCost: { wood: 1350, iron: 1650, food: 1150 },
      desc: '吴国精锐重骑，单兵战力扎实，攻守平衡。'
    },
    // 通用攻城器械
    ram: {
      id: 'ram',
      name: '冲城车',
      faction: 'all',
      type: '器械',
      icon: '🪵',
      atk: 110,
      def: 85,
      speed: 9,
      carry: 30,
      foodUpkeep: 3,
      siegeBonus: 2.2,
      cost: { wood: 260, iron: 180, food: 120 },
      trainTime: 40,
      academyReq: 5,
      researchCost: { wood: 1200, iron: 900, food: 700 },
      desc: '对城墙与名城守军造成 2.2 倍破城伤害，但行军较慢。'
    },
    catapult: {
      id: 'catapult',
      name: '霹雳车',
      faction: 'all',
      type: '器械',
      icon: '☄️',
      atk: 230,
      def: 60,
      speed: 7,
      carry: 20,
      foodUpkeep: 5,
      siegeBonus: 3.0,
      cost: { wood: 420, iron: 360, food: 220 },
      trainTime: 60,
      academyReq: 8,
      researchCost: { wood: 2600, iron: 2400, food: 1600 },
      desc: '终极攻城利器，攻打 14 粮名城与一统天下的核心武器。'
    }
  };

  // 装备模板 (武器加部队攻/武将攻、防具加防、马匹加行军速度)
  const EQUIP_TEMPLATES = [
    // 武器
    { id: 'w1', slot: 'weapon', tier: 1, name: '环首铁刀', icon: '🗡️', baseVal: 18, armyPct: 0.04, sellValue: 180 },
    { id: 'w2', slot: 'weapon', tier: 2, name: '百炼长枪', icon: '🔱', baseVal: 42, armyPct: 0.08, sellValue: 420 },
    { id: 'w3', slot: 'weapon', tier: 3, name: '古锭宝刀', icon: '⚔️', baseVal: 85, armyPct: 0.14, sellValue: 950 },
    { id: 'w4', slot: 'weapon', tier: 4, name: '青龙偃月刀', icon: '🐉', baseVal: 160, armyPct: 0.22, sellValue: 2200 },
    // 防具
    { id: 'a1', slot: 'armor', tier: 1, name: '藤甲轻铠', icon: '🥋', baseVal: 20, armyPct: 0.04, sellValue: 180 },
    { id: 'a2', slot: 'armor', tier: 2, name: '明光铁甲', icon: '🛡️', baseVal: 48, armyPct: 0.08, sellValue: 420 },
    { id: 'a3', slot: 'armor', tier: 3, name: '玄铁锁子甲', icon: '🧥', baseVal: 95, armyPct: 0.14, sellValue: 950 },
    { id: 'a4', slot: 'armor', tier: 4, name: '麒麟吞兽铠', icon: '🦁', baseVal: 180, armyPct: 0.22, sellValue: 2200 },
    // 坐骑 (主要加行军速度 %)
    { id: 'h1', slot: 'horse', tier: 1, name: '河曲良马', icon: '🐴', baseVal: 12, armyPct: 0.12, sellValue: 200 },
    { id: 'h2', slot: 'horse', tier: 2, name: '大宛汗血', icon: '🐎', baseVal: 24, armyPct: 0.24, sellValue: 500 },
    { id: 'h3', slot: 'horse', tier: 3, name: '的卢宝马', icon: '🦄', baseVal: 38, armyPct: 0.38, sellValue: 1100 },
    { id: 'h4', slot: 'horse', tier: 4, name: '赤兔神驹', icon: '🔥', baseVal: 55, armyPct: 0.55, sellValue: 2600 }
  ];

  // 道具定义
  const ITEMS = {
    star_gem: {
      id: 'star_gem',
      name: '星辰宝石',
      icon: '💎',
      desc: '开启 15 分钟全城星辰祝福：资源产量 +25%、部队攻防 +15%、行军速度 +20%。',
      exchangeRes: { wood: 600, iron: 600, food: 600 }
    },
    refine_stone: {
      id: 'refine_stone',
      name: '炼化石',
      icon: '🔮',
      desc: '铁匠铺装备炼化与属性转移所需材料，也可在宝库兑换资源。',
      exchangeRes: { wood: 300, iron: 350, food: 250 }
    },
    res_pack: {
      id: 'res_pack',
      name: '军需资源包',
      icon: '📦',
      desc: '立即获得木、铁、粮各 1200 点（受仓库上限限制）。',
      exchangeRes: { wood: 1200, iron: 1200, food: 1200 }
    },
    heal_pill: {
      id: 'heal_pill',
      name: '大还丹',
      icon: '💊',
      desc: '立即将指定武将体力与忠诚恢复至 100%（配种/连刷神器）。',
      exchangeRes: { wood: 250, iron: 250, food: 400 }
    },
    move_scroll: {
      id: 'move_scroll',
      name: '迁城符',
      icon: '🧭',
      desc: '可重置周边敌军仇恨并进入短期休战保护，或调整主城方位。',
      exchangeRes: { wood: 500, iron: 500, food: 500 }
    }
  };

  // 历史名将池 (可通过山寨掉落或高级茅庐刷出)
  const FAMOUS_GENERALS = [
    { name: '关羽', gender: '男', stars: 8, growth: 4.4, atk: 88, def: 72, intel: 68, title: '武圣' },
    { name: '张飞', gender: '男', stars: 7, growth: 4.2, atk: 86, def: 70, intel: 42, title: '万人敌' },
    { name: '赵云', gender: '男', stars: 9, growth: 4.5, atk: 84, def: 82, intel: 74, title: '常胜将军' },
    { name: '吕布', gender: '男', stars: 10, growth: 4.8, atk: 98, def: 78, intel: 38, title: '飞将' },
    { name: '典韦', gender: '男', stars: 7, growth: 4.2, atk: 85, def: 80, intel: 40, title: '古之恶来' },
    { name: '张辽', gender: '男', stars: 8, growth: 4.3, atk: 82, def: 78, intel: 76, title: '威震逍遥津' },
    { name: '周瑜', gender: '男', stars: 8, growth: 4.3, atk: 70, def: 72, intel: 92, title: '美周郎' },
    { name: '太史慈', gender: '男', stars: 7, growth: 4.1, atk: 82, def: 74, intel: 62, title: '江东猛将' },
    { name: '貂蝉', gender: '女', stars: 8, growth: 4.3, atk: 62, def: 66, intel: 88, title: '闭月' },
    { name: '孙尚香', gender: '女', stars: 8, growth: 4.2, atk: 78, def: 70, intel: 70, title: '弓腰姬' },
    { name: '黄月英', gender: '女', stars: 8, growth: 4.4, atk: 58, def: 72, intel: 94, title: '奇才' },
    { name: '甄姬', gender: '女', stars: 7, growth: 4.1, atk: 56, def: 74, intel: 84, title: '洛神' },
    { name: '大乔', gender: '女', stars: 7, growth: 4.0, atk: 54, def: 76, intel: 82, title: '江东二乔' },
    { name: '祝融', gender: '女', stars: 7, growth: 4.1, atk: 80, def: 68, intel: 58, title: '火神后裔' }
  ];

  const SURNAMES = ['李', '王', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '林', '罗'];
  const MALE_NAMES = ['猛', '勇', '威', '霸', '忠', '义', '兴', '平', '安', '顺', '龙', '虎', '豹', '烈', '刚', '毅', '云', '风'];
  const FEMALE_NAMES = ['婉', '瑶', '琳', '嫣', '雪', '兰', '霜', '月', '柔', '英', '琪', '若', '晴', '秀', '红', '玉'];

  // 大地图名城 & AI 割据势力 (可攻打占领，名城为 0-0-14 全粮神城！)
  const WORLD_CITIES = [
    {
      id: 'ai_huangjin',
      name: '广宗黄巾寨',
      type: 'ai_city',
      ruler: '张宝',
      dist: 18,
      power: 4500,
      wallLv: 5,
      layout: { wood: 4, iron: 4, food: 6 },
      reward: { wood: 2600, iron: 2400, food: 3000 },
      desc: '黄巾余党据点，适合前中期练兵攻城。'
    },
    {
      id: 'ai_hulao',
      name: '虎牢关',
      type: 'famous',
      ruler: '董卓军',
      dist: 28,
      power: 14000,
      wallLv: 10,
      layout: { wood: 1, iron: 1, food: 12 },
      reward: { wood: 6500, iron: 7500, food: 9000 },
      desc: '天下雄关，占领后可化为 1-1-12 产粮要塞！'
    },
    {
      id: 'famous_xuchang',
      name: '许昌名城',
      type: 'famous',
      ruler: '魏军禁卫',
      dist: 40,
      power: 32000,
      wallLv: 14,
      layout: { wood: 0, iron: 0, food: 14 },
      reward: { wood: 15000, iron: 16000, food: 22000 },
      desc: '0-0-14 全粮顶级名城！建筑上限可达 23 级。'
    },
    {
      id: 'famous_chengdu',
      name: '成都名城',
      type: 'famous',
      ruler: '益州禁军',
      dist: 44,
      power: 35000,
      wallLv: 14,
      layout: { wood: 0, iron: 0, food: 14 },
      reward: { wood: 16000, iron: 16000, food: 24000 },
      desc: '天府之国 0-0-14 全粮名城，养兵大本营！'
    },
    {
      id: 'famous_luoyang',
      name: '洛阳帝都',
      type: 'capital',
      ruler: '汉室残军/霸主联军',
      dist: 55,
      power: 75000,
      wallLv: 18,
      layout: { wood: 0, iron: 0, food: 14 },
      reward: { wood: 40000, iron: 40000, food: 60000 },
      desc: '天下中心！攻克洛阳即可号令群雄、一统天下！'
    }
  ];

  // 生成 1~40 级山寨数据 (含经典无损攻击门槛：5级≈900, 10级≈2600, 20级≈10000, 40级≈42000)
  function getBanditCamp(level) {
    const lv = Math.max(1, Math.min(40, level));
    // 平滑贴合原版 5级~900, 20级~10000 的无损门槛曲线
    const losslessAtk = Math.round(160 + lv * 105 + lv * lv * 20);
    const baseLoot = Math.round(110 + lv * 95 + lv * lv * 12);
    const dist = 6 + Math.floor(lv * 0.65);
    const exp = Math.round(45 + lv * 35 + lv * lv * 3.5);
    const equipDropChance = Math.min(0.65, 0.16 + lv * 0.012);
    const generalDropChance = lv >= 5 ? Math.min(0.28, 0.05 + lv * 0.005) : 0.02;
    const stoneDropChance = Math.min(0.45, 0.12 + lv * 0.008);
    const maxEquipTier = lv < 8 ? 1 : lv < 18 ? 2 : lv < 30 ? 3 : 4;
    return {
      level: lv,
      name: `${lv}级山寨`,
      losslessAtk,
      dist,
      loot: {
        wood: baseLoot,
        iron: Math.round(baseLoot * 0.92),
        food: Math.round(baseLoot * 1.15)
      },
      exp,
      equipDropChance,
      generalDropChance,
      stoneDropChance,
      maxEquipTier
    };
  }

  // 6 位性格鲜明的 NPC 诸侯/邻居 (拜访、交易、结盟、借粮、掠夺、武将单挑！)
  const NPC_LORDS = [
    {
      id: 'npc_shuijing',
      name: '水镜先生 · 司马徽',
      icon: '🧙',
      role: '友善隐士',
      relationInit: 45,
      quote: '伏龙凤雏，得一可安天下。主公若携薄礼来访，老夫愿指点将领武艺。',
      actions: ['visit_exp', 'gift']
    },
    {
      id: 'npc_zhenshi',
      name: '甄氏商队 · 甄宓',
      icon: '💃',
      role: '豪门行商',
      relationInit: 35,
      quote: '商队途径贵城，炼化石、星辰宝石、大还丹应有尽有，童叟无欺！',
      actions: ['shop_stone', 'shop_gem', 'shop_pill', 'shop_equip']
    },
    {
      id: 'npc_liubiao',
      name: '荆州牧 · 刘表',
      icon: '📜',
      role: '中立名士',
      relationInit: 25,
      quote: '荆襄富庶，若与我交好结盟（好感≥60），危急之时可向我借粮救急。',
      actions: ['gift', 'borrow_food']
    },
    {
      id: 'npc_lvbu',
      name: '并州飞将 · 吕布',
      icon: '👹',
      role: '武痴擂主',
      relationInit: 10,
      quote: '天下英雄谁敢与我单挑？不损一兵一卒，胜者带走神装与海量经验！',
      duelPower: 220,
      actions: ['duel']
    },
    {
      id: 'npc_yuanshao',
      name: '冀州盟主 · 袁绍',
      icon: '👑',
      role: '傲慢诸侯',
      relationInit: 0,
      quote: '四世三公，粮草堆积如山！你可以送礼结好，也可以派轻骑劫我运粮车！',
      raidPower: 1800,
      actions: ['gift', 'raid_npc']
    },
    {
      id: 'npc_zhangjiao',
      name: '天公将军 · 张角',
      icon: '⚡',
      role: '黄巾敌寇',
      relationInit: -40,
      quote: '苍天已死，黄天当立！清剿黄巾先锋营可获大批军粮与初炼装备！',
      raidPower: 950,
      actions: ['raid_npc']
    }
  ];

  // 随机天下奇遇事件 (二选一互动决策)
  const RANDOM_EVENTS = [
    {
      id: 'ev_refugees',
      title: '🌾 流民来投',
      desc: '一群躲避战乱的流民来到城下，其中不乏身强力壮的青壮年。',
      choiceA: { label: '开仓收编（耗粮400 → 得丹阳兵×18）', cost: { food: 400 }, reward: { troops: { danyang: 18 } } },
      choiceB: { label: '施粥安抚（免费 → 得民心宝箱：炼化石×1）', cost: {}, reward: { items: { refine_stone: 1 } } }
    },
    {
      id: 'ev_huatuo',
      title: '🏥 神医华佗路过',
      desc: '名医华佗云游至此，愿为主公麾下将士诊治调理。',
      choiceA: { label: '盛情款待（耗木200粮200 → 全军武将体力忠诚满 + 大还丹×1）', cost: { wood: 200, food: 200 }, reward: { healAll: true, items: { heal_pill: 1 } } },
      choiceB: { label: '请教医术（免费 → 全军武将体力恢复至100%）', cost: {}, reward: { healAll: true } }
    },
    {
      id: 'ev_blackmarket',
      title: '⚒️ 神秘锻造师',
      desc: '一名西域铁匠兜售一件自带初炼光芒的神秘兵器胚子。',
      choiceA: { label: '重金买下（耗铁500 → 必得二炼随机装备）', cost: { iron: 500 }, reward: { equip: { tier: 2, refine: 2 } } },
      choiceB: { label: '交换炼石（免费 → 获炼化石×2）', cost: {}, reward: { items: { refine_stone: 2 } } }
    },
    {
      id: 'ev_messenger',
      title: '💎 洛阳星象异动',
      desc: '夜观天象，帝星南移，城外拾得天外陨星宝石。',
      choiceA: { label: '献祭祈福（免费 → 获得星辰宝石×1）', cost: {}, reward: { items: { star_gem: 1 } } },
      choiceB: { label: '熔炼军资（免费 → 获得木铁粮各 900）', cost: {}, reward: { res: { wood: 900, iron: 900, food: 900 } } }
    }
  ];

  // 原版经典“君主发展基金 / 悬赏成就”
  const QUESTS = [
    { id: 'q_pop60', title: '小有规模', desc: '总人口达到 60', check: (st, S) => S.getTotalPop() >= 60, reward: { res: { wood: 600, iron: 600, food: 800 }, items: { refine_stone: 2 } } },
    { id: 'q_bandit1', title: '初战告捷', desc: '成功攻破 1 次山寨', check: (st) => st.stats.banditsWon >= 1, reward: { res: { wood: 500, iron: 500, food: 600 }, items: { star_gem: 1 } } },
    { id: 'q_bandit5', title: '无损刷山达人', desc: '攻破 5 级或以上山寨', check: (st) => st.stats.maxBanditLv >= 5, reward: { items: { refine_stone: 3, res_pack: 1 } } },
    { id: 'q_refine1', title: '神兵初炼', desc: '在铁匠铺进行 1 次装备炼化', check: (st) => st.stats.refines >= 1, reward: { items: { refine_stone: 2, heal_pill: 2 } } },
    { id: 'q_pop150', title: '一方诸侯', desc: '总人口达到 150', check: (st, S) => S.getTotalPop() >= 150, reward: { items: { star_gem: 2, res_pack: 2 } } },
    { id: 'q_bandit15', title: '扫荡群盗', desc: '攻破 15 级或以上山寨', check: (st) => st.stats.maxBanditLv >= 15, reward: { items: { star_gem: 2, refine_stone: 4 } } },
    { id: 'q_subcity', title: '广积粮草', desc: '拥有 2 座或以上城池（开荒分城或攻占名城）', check: (st) => st.cities.length >= 2, reward: { res: { wood: 2500, iron: 2500, food: 4000 }, items: { star_gem: 2 } } },
    { id: 'q_marry', title: '将门虎子', desc: '完成 1 次武将结婚配种', check: (st) => st.stats.marriages >= 1, reward: { items: { star_gem: 3, heal_pill: 5, refine_stone: 5 } } },
    { id: 'q_unify', title: '一统天下', desc: '攻克洛阳帝都，号令群雄', check: (st) => !!st.stats.unified, reward: { items: { star_gem: 10, refine_stone: 10 } } }
  ];

  return {
    FACTIONS,
    RESOURCE_FIELDS,
    BUILDINGS,
    UNITS,
    EQUIP_TEMPLATES,
    ITEMS,
    FAMOUS_GENERALS,
    SURNAMES,
    MALE_NAMES,
    FEMALE_NAMES,
    WORLD_CITIES,
    NPC_LORDS,
    RANDOM_EVENTS,
    QUESTS,
    getBanditCamp
  };
})();
