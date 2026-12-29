// 《方便面三国》真实时间戳状态树、爵位/多城计算、离线兼容与存档系统
window.FM = window.FM || {};

window.FM.STATE = (function () {
  const SAVE_KEY = 'fangbianmian_sanguo_save_v2';
  let state = null;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function createCity(name, layout, isFamous, mapTileId) {
    const fields = [];
    for (let i = 0; i < layout.wood; i++) fields.push({ type: 'wood', level: 1 });
    for (let i = 0; i < layout.iron; i++) fields.push({ type: 'iron', level: 1 });
    for (let i = 0; i < layout.food; i++) fields.push({ type: 'food', level: 1 });

    return {
      id: uid('city'),
      name,
      isFamous: !!isFamous,
      mapTileId: mapTileId != null ? mapTileId : null,
      maxBuildLv: isFamous ? 23 : 21,
      layout: { ...layout },
      res: { wood: 1000, iron: 900, food: 1200 },
      fields,
      buildings: {
        office: 1, warehouse: 1, cellar: 1, barracks: 1, academy: 1,
        smith: 1, clinic: 1, wall: 1, tavern: 1, market: 1, post: 1
      },
      troops: { danyang: 30 },
      defenderId: null,
      buildQueue: [], // { targetType, key, name, toLevel, finishAt (Unix ms), totalSec }
      trainQueue: []  // { unitId, name, count, remaining, secPerUnit, nextTickAt (Unix ms) }
    };
  }

  function createGeneral(opts) {
    const D = window.FM.DATA;
    const isFemale = opts && opts.gender ? opts.gender === '女' : Math.random() < 0.42;
    const surname = D.SURNAMES[Math.floor(Math.random() * D.SURNAMES.length)];
    const givenPool = isFemale ? D.FEMALE_NAMES : D.MALE_NAMES;
    const given = givenPool[Math.floor(Math.random() * givenPool.length)];
    const stars = opts && opts.stars != null ? opts.stars : (1 + Math.floor(Math.random() * 4));
    const growth = opts && opts.growth != null ? opts.growth : +(2.2 + Math.random() * 1.4).toFixed(2);
    const level = (opts && opts.level) || 1;

    return {
      id: uid('gen'),
      name: (opts && opts.name) || (surname + given),
      title: (opts && opts.title) || (isFemale ? '巾帼' : '校尉'),
      gender: isFemale ? '女' : '男',
      level,
      exp: 0,
      stars,
      growth,
      generation: (opts && opts.generation) || 1,
      atk: (opts && opts.atk) || Math.round(32 + Math.random() * 26),
      def: (opts && opts.def) || Math.round(30 + Math.random() * 24),
      intel: (opts && opts.intel) || Math.round(28 + Math.random() * 26),
      stamina: 100,
      loyalty: 100,
      status: 'idle',
      equip: { weapon: null, armor: null, horse: null }
    };
  }

  function createEquip(tier, forcedSlot, forcedRefine, forcedAffix) {
    const D = window.FM.DATA;
    const pool = D.EQUIP_TEMPLATES.filter(e => e.tier === tier && (!forcedSlot || e.slot === forcedSlot));
    const tpl = pool[Math.floor(Math.random() * pool.length)] || D.EQUIP_TEMPLATES[0];
    let refine = 0;
    if (forcedRefine != null) refine = forcedRefine;
    else {
      const r = Math.random();
      if (r < 0.08) refine = 2;
      else if (r < 0.30) refine = 1;
    }
    // 九万亩风格装备词条（2阶以上必带词条，1阶50%带词条）
    let affix = forcedAffix || null;
    if (!affix && D.EQUIP_AFFIXES && (tier >= 2 || Math.random() < 0.5)) {
      affix = D.EQUIP_AFFIXES[Math.floor(Math.random() * D.EQUIP_AFFIXES.length)].id;
    }
    return {
      id: uid('eq'),
      tplId: tpl.id,
      slot: tpl.slot,
      tier: tpl.tier,
      name: tpl.name,
      icon: tpl.icon,
      baseVal: tpl.baseVal,
      armyPct: tpl.armyPct,
      refine,
      affix,
      sellCopper: tpl.sellCopper
    };
  }

  function generateBlackMarket(now) {
    return {
      refreshAt: now + 4 * 3600 * 1000, // 现实每 4 小时刷新
      deals: [
        { id: 'bm_stone', itemId: 'refine_stone', price: 320, stock: 5, label: '7折炼化石' },
        { id: 'bm_gem',   itemId: 'star_gem',     price: 880, stock: 2, label: '7折星辰宝石' },
        { id: 'bm_seal',  itemId: 'rank_seal',    price: 680, stock: 3, label: '特惠爵位印绶' },
        { id: 'bm_speed', itemId: 'speed_15m',    price: 240, stock: 5, label: '65折加速符' },
        { id: 'bm_eq',    equipTier: 2, equipRefine: 1, price: 780, stock: 2, label: '甄氏一炼2阶装备箱' }
      ]
    };
  }

  function createNewGame(lordName, factionId) {
    const D = window.FM.DATA;
    const now = Date.now();
    const faction = D.FACTIONS[factionId] || D.FACTIONS.wei;
    const mainCity = createCity(`${lordName}主城`, { wood: 4, iron: 4, food: 6 }, false);

    const starterMale = createGeneral({
      name: factionId === 'wei' ? '夏侯尚' : factionId === 'shu' ? '关平' : '凌统',
      gender: '男', stars: 4, growth: 3.4, atk: 58, def: 46, intel: 45, title: '先锋'
    });
    const starterFemale = createGeneral({
      name: factionId === 'wei' ? '蔡文姬' : factionId === 'shu' ? '张星彩' : '步练师',
      gender: '女', stars: 4, growth: 3.3, atk: 48, def: 54, intel: 56, title: '参军'
    });
    mainCity.defenderId = starterFemale.id;
    starterMale.equip.weapon = createEquip(1, 'weapon', 1);

    const npcState = {};
    D.NPC_LORDS.forEach(n => {
      npcState[n.id] = { relation: n.relationInit, power: n.initPower };
    });

    state = {
      version: 2,
      lordName: lordName || '泡面霸王',
      faction: faction.id,
      createdAt: now,
      lastRealTickAt: now,
      copper: 800,
      fame: 50,
      rankLv: 0,
      popBonus: 0, // GM 可直接微调/增加总人口
      newbieGiftClaimed: false,
      claimedOfficeGifts: [], // 已领取的官府升级成长礼包等级列表
      policies: [],           // 已激活的九万亩国策 ID 列表
      policyChoices: null,    // 当前待选的 3 选 1 国策 ID 列表
      lastDailySalaryDate: '',
      starBuffUntil: 0,
      peaceUntil: now + 2 * 3600 * 1000,
      cities: [mainCity],
      activeCityId: mainCity.id,
      researchedUnits: ['danyang', 'jiandun'],
      smithTech: { atk: 0, def: 0 },
      generals: [starterMale, starterFemale],
      tavernPool: [createGeneral(), createGeneral(), createGeneral()],
      tavernNextRefreshAt: now + 2 * 3600 * 1000, // 现实每 2 小时免费刷新
      equips: [createEquip(1, 'armor', 0), createEquip(1, 'horse', 1)],
      items: {
        star_gem: 2,
        refine_stone: 5,
        equip_box: 1,
        speed_15m: 4,
        speed_1h: 2,
        speed_instant: 1,
        build_queue_card: 1,
        recruit_ord: 2,
        rank_seal: 1,
        res_pack: 2,
        food_bag: 2,
        heal_pill: 3,
        stamina_soup: 2,
        loyalty_wine: 1,
        peace_card: 1
      },
      extraBuildQueues: 0,
      ownedWilds: [],
      ownedWildMeta: {}, // tileId -> { subType, level }
      storyStep: 0,
      signinDays: 0,
      lastSigninDate: '',
      dailyDate: '',
      dailyActivity: 0,
      claimedDailyChests: [],
      freeGachaDate: '',
      gachaPity: 0,
      mealLunchDate: '',
      mealDinnerDate: '',
      towerFloor: 0,
      towerSweepDate: '',
      bossHitsDate: '',
      bossHitsToday: 0,
      beauties: {
        b_diaochan: { lv: 1, exp: 0, lastDateAt: 0 },
        b_xiaoqiao: { lv: 1, exp: 0, lastDateAt: 0 }
      },
      beautyBuffUntil: 0,
      beautyNightDate: '',
      enemies: [],
      blackMarket: generateBlackMarket(now),
      marches: [],       // 出征与返程 (Unix ms)
      transports: [],    // 多城间运粮/调兵队列 (Unix ms)
      incomingRaids: [], // 敌对 NPC 来袭倒计时预警！
      conqueredCities: [],
      npcState,
      npcCooldowns: {},  // Unix ms
      nextNpcAutoAt: now + 10 * 60 * 1000, // NPC 每 10~20 分钟自动推演天下事件
      nextEventAt: now + 5 * 60 * 1000,
      activeEvent: null,
      claimedQuests: [],
      marketRates: { wood: 1.0, iron: 1.05, food: 0.95 },
      stats: {
        banditsWon: 0,
        banditsLossless: 0,
        marriages: 0,
        refines: 0,
        maxBanditLv: 0,
        unified: false
      },
      logs: [
        {
          time: formatClock(now),
          type: 'good',
          text: `主公【${lordName || '泡面霸王'}】起兵于${faction.name}！时间已与现实同步，离线亦照常产粮、建城与行军。`
        }
      ]
    };
    save();
    return state;
  }

  function ensureDefaults(st) {
    if (!st) return st;
    const now = Date.now();
    // 兼容旧版 v1 存档无缝升级为 v2 现实时间版
    if (!st.version || st.version < 2) {
      st.version = 2;
      st.lastRealTickAt = now;
      st.starBuffUntil = st.starBuffUntil > 1e12 ? st.starBuffUntil : 0;
      st.peaceUntil = now + 3600 * 1000;
      st.cities.forEach(c => {
        c.buildQueue = [];
        c.trainQueue = [];
      });
      st.marches = [];
    }
    if (st.copper == null) st.copper = 800;
    if (st.fame == null) st.fame = 50;
    if (st.rankLv == null) st.rankLv = 0;
    if (!st.lastDailySalaryDate) st.lastDailySalaryDate = '';
    if (!st.transports) st.transports = [];
    if (!st.incomingRaids) st.incomingRaids = [];
    if (!st.blackMarket) st.blackMarket = generateBlackMarket(now);
    if (!st.tavernNextRefreshAt) st.tavernNextRefreshAt = now + 2 * 3600 * 1000;
    if (!st.nextNpcAutoAt) st.nextNpcAutoAt = now + 10 * 60 * 1000;
    if (!st.nextEventAt || st.nextEventAt < 1e12) st.nextEventAt = now + 5 * 60 * 1000;
    if (!st.npcState) {
      st.npcState = {};
      window.FM.DATA.NPC_LORDS.forEach(n => {
        st.npcState[n.id] = { relation: n.relationInit, power: n.initPower };
      });
    }
    if (!st.npcCooldowns) st.npcCooldowns = {};
    if (!st.claimedQuests) st.claimedQuests = [];
    if (!st.items) st.items = {};
    ['star_gem','refine_stone','equip_box','speed_15m','speed_1h','speed_instant','build_queue_card','recruit_ord','rank_seal','res_pack','food_bag','heal_pill','stamina_soup','loyalty_wine','peace_card'].forEach(k => {
      if (st.items[k] == null) st.items[k] = 0;
    });
    if (st.extraBuildQueues == null) st.extraBuildQueues = 0;
    if (!st.ownedWilds) st.ownedWilds = [];
    if (st.popBonus == null) st.popBonus = 0;
    if (st.newbieGiftClaimed == null) st.newbieGiftClaimed = false;
    if (!st.claimedOfficeGifts) st.claimedOfficeGifts = [];
    if (!st.policies) st.policies = [];
    if (!st.ownedWildMeta) st.ownedWildMeta = {};
    if (st.storyStep == null) st.storyStep = 0;
    if (st.signinDays == null) st.signinDays = 0;
    if (!st.lastSigninDate) st.lastSigninDate = '';
    if (!st.dailyDate) st.dailyDate = '';
    if (st.dailyActivity == null) st.dailyActivity = 0;
    if (!st.claimedDailyChests) st.claimedDailyChests = [];
    if (!st.freeGachaDate) st.freeGachaDate = '';
    if (st.gachaPity == null) st.gachaPity = 0;
    if (!st.mealLunchDate) st.mealLunchDate = '';
    if (!st.mealDinnerDate) st.mealDinnerDate = '';
    if (st.towerFloor == null) st.towerFloor = 0;
    if (!st.towerSweepDate) st.towerSweepDate = '';
    if (!st.bossHitsDate) st.bossHitsDate = '';
    if (st.bossHitsToday == null) st.bossHitsToday = 0;
    if (!st.beauties) {
      st.beauties = {
        b_diaochan: { lv: 1, exp: 0, lastDateAt: 0 },
        b_xiaoqiao: { lv: 1, exp: 0, lastDateAt: 0 }
      };
    }
    if (st.beautyBuffUntil == null) st.beautyBuffUntil = 0;
    if (!st.beautyNightDate) st.beautyNightDate = '';
    if (!st.enemies) st.enemies = [];
    if (st.researchedUnits && !st.researchedUnits.includes('jiandun')) st.researchedUnits.push('jiandun');
    return st;
  }

  function formatClock(ts) {
    const d = new Date(ts || Date.now());
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${mo}-${da} ${hh}:${mm}`;
  }

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function get() { return state; }

  function getActiveCity() {
    if (!state) return null;
    return state.cities.find(c => c.id === state.activeCityId) || state.cities[0];
  }

  function getRank() {
    const lv = (state && state.rankLv) || 0;
    return window.FM.DATA.RANKS[lv] || window.FM.DATA.RANKS[0];
  }

  function isStarBuffActive() {
    return state && state.starBuffUntil > Date.now();
  }

  function getFieldCost(type, toLevel) {
    const f = window.FM.DATA.RESOURCE_FIELDS[type];
    const mult = Math.pow(1.48, toLevel - 1);
    return {
      wood: Math.round(f.baseCost.wood * mult),
      iron: Math.round(f.baseCost.iron * mult),
      food: Math.round(f.baseCost.food * mult)
    };
  }

  function getBuildingCost(key, toLevel) {
    const b = window.FM.DATA.BUILDINGS[key];
    const mult = Math.pow(1.52, toLevel - 1);
    return {
      wood: Math.round(b.baseCost.wood * mult),
      iron: Math.round(b.baseCost.iron * mult),
      food: Math.round(b.baseCost.food * mult)
    };
  }

  function getPolicyTotals() {
    const D = window.FM.DATA;
    const sum = { speed: 0, loot: 0, buildCut: 0, heal: 0, exp: 0, foodProd: 0, refineRate: 0, atk: 0, borderAtk: 0, copper: 0, resProd: 0 };
    if (!state || !state.policies) return sum;
    state.policies.forEach(pid => {
      const p = D.POLICIES.find(x => x.id === pid);
      if (p && p.effect) {
        Object.keys(p.effect).forEach(k => { sum[k] = (sum[k] || 0) + p.effect[k]; });
      }
    });
    return sum;
  }

  function getMaxPolicySlots() {
    if (!state) return 1;
    const maxOffice = Math.max(...state.cities.map(c => c.buildings.office || 1));
    return Math.min(6, 1 + Math.floor(maxOffice / 3));
  }

  // 现实时间轻节奏耗时（受官府与[基建狂魔]国策减免）
  function getBuildTime(baseTime, toLevel, city) {
    const officeLv = city.buildings.office || 1;
    const officeDiscount = Math.max(0.4, 1 - (officeLv - 1) * 0.03);
    const polCut = 1 - Math.min(0.5, getPolicyTotals().buildCut);
    const raw = baseTime * Math.pow(1.36, toLevel - 1) * officeDiscount * polCut;
    return Math.min(4 * 3600, Math.max(12, Math.round(raw)));
  }

  function getFieldHourlyProd(type, level) {
    const f = window.FM.DATA.RESOURCE_FIELDS[type];
    return Math.round(f.baseProd * level * Math.pow(1.13, level - 1));
  }

  // 大幅提高仓库存储上限（Lv.1=2.5万, Lv.10≈58万, Lv.21≈2780万）
  function getWarehouseCap(city) {
    const lv = city.buildings.warehouse || 1;
    return Math.round(25000 * Math.pow(1.42, lv - 1));
  }

  function getCellarCap(city) {
    const lv = city.buildings.cellar || 1;
    const wuBonus = state && state.faction === 'wu' ? 1.15 : 1.0;
    return Math.round(5000 * Math.pow(1.38, lv - 1) * wuBonus);
  }

  function getCityPop(city) {
    let pop = 10;
    city.fields.forEach(f => { pop += f.level * 2; });
    Object.keys(city.buildings).forEach(k => {
      const b = window.FM.DATA.BUILDINGS[k];
      pop += (city.buildings[k] || 0) * (b ? b.popPerLevel : 2);
    });
    return pop;
  }

  function getTotalPop() {
    if (!state) return 0;
    const base = state.cities.reduce((sum, c) => sum + getCityPop(c), 0);
    return Math.max(0, base + (state.popBonus || 0));
  }

  function getCityArmyUpkeep(city) {
    const D = window.FM.DATA;
    let upkeep = 0;
    Object.keys(city.troops).forEach(uId => {
      const cnt = city.troops[uId] || 0;
      const u = D.UNITS[uId];
      if (u && cnt > 0) upkeep += cnt * u.foodUpkeep;
    });
    if (state) {
      state.marches.forEach(m => {
        if (m.cityId === city.id) {
          Object.keys(m.troops).forEach(uId => {
            const u = D.UNITS[uId];
            if (u && m.troops[uId] > 0) upkeep += m.troops[uId] * u.foodUpkeep;
          });
        }
      });
    }
    return upkeep;
  }

  function getMaxWilds() {
    return 8 + ((state && state.rankLv) || 0) * 3;
  }

  function isBeautyBuffActive() {
    return state && state.beautyBuffUntil > Date.now();
  }

  function getBeautyBonuses() {
    const b = { atk: 0, copper: 0, food: 0, refine: 0, speed: 0, heal: 0, totalLv: 0 };
    if (!state || !state.beauties || !window.FM.EXT) return b;
    window.FM.EXT.BEAUTIES.forEach(tpl => {
      const owned = state.beauties[tpl.id];
      if (owned && owned.lv > 0) {
        b.totalLv += owned.lv;
        b[tpl.bonusType] = (b[tpl.bonusType] || 0) + owned.lv * tpl.bonusPerLv;
      }
    });
    if (isBeautyBuffActive()) b.atk += 0.12; // 铜雀留宿【红颜倾城】+12%全军攻击
    return b;
  }

  function getCityProduction(city) {
    const buff = isStarBuffActive() ? 1.25 : 1.0;
    const pol = getPolicyTotals();
    const bty = getBeautyBonuses();
    let wood = 0, iron = 0, foodGross = 0;
    city.fields.forEach(f => {
      const p = getFieldHourlyProd(f.type, f.level);
      if (f.type === 'wood') wood += p;
      else if (f.type === 'iron') iron += p;
      else if (f.type === 'food') foodGross += p;
    });
    // 20x20 野外资源地按真实等级高差计算每小时产出（1级+25 → 10级+950/时 + 铜钱！）
    let wildWood = 0, wildIron = 0, wildFood = 0, wildCopper = 0;
    if (state && state.ownedWilds && window.FM.EXT) {
      state.ownedWilds.forEach(tid => {
        const meta = (state.ownedWildMeta && state.ownedWildMeta[tid]) || { subType: 'food', level: 1 };
        const y = window.FM.EXT.getWildTileHourlyBonus(meta.level);
        if (meta.subType === 'wood') wildWood += y.res;
        else if (meta.subType === 'iron') wildIron += y.res;
        else wildFood += y.res;
        wildCopper += y.copper;
      });
    }
    wood = Math.round((wood + wildWood) * buff * (1 + pol.resProd));
    iron = Math.round((iron + wildIron) * buff * (1 + pol.resProd));
    foodGross = Math.round((foodGross + wildFood) * buff * (1 + pol.foodProd + bty.food));
    const pop = getCityPop(city);
    const armyUpkeep = getCityArmyUpkeep(city);
    const copperPerHour = Math.round((pop * 2.5 + (city.buildings.office || 1) * 35 + wildCopper) * buff * (1 + pol.copper + bty.copper));
    return { wood, iron, foodGross, pop, armyUpkeep, foodNet: foodGross - pop - armyUpkeep, copperPerHour };
  }

  function getEquipEffective(eq) {
    if (!eq) return { val: 0, pct: 0 };
    const refineMult = 1 + (eq.refine || 0) * 0.1;
    return {
      val: Math.round(eq.baseVal * refineMult),
      pct: +(eq.armyPct + (eq.refine || 0) * 0.10).toFixed(2)
    };
  }

  function getGenExpNeed(level) {
    return Math.round(80 * Math.pow(1.16, level - 1));
  }

  // 将军能量值(体力)战力发挥系数（与 COMBAT_LOGIC.md 100% 一致）
  function getEnergyFactor(stamina) {
    const s = stamina == null ? 100 : stamina;
    if (s >= 80) return 1.0;
    if (s >= 50) return 0.9;
    if (s >= 20) return 0.75;
    return 0.55;
  }

  // 检测当前部队触发的《九万亩》阵容羁绊
  function getActiveSynergies(troopsObj) {
    const D = window.FM.DATA;
    const classes = new Set();
    const unitIds = new Set();
    Object.keys(troopsObj || {}).forEach(uId => {
      if ((troopsObj[uId] || 0) > 0 && D.UNITS[uId]) {
        classes.add(D.UNITS[uId].type);
        unitIds.add(uId);
      }
    });
    return D.SYNERGIES.filter(syn => syn.check(classes, unitIds, troopsObj || {}));
  }

  function getGeneralAffixBonus(general) {
    const D = window.FM.DATA;
    const b = { lossReduce: 0, atkPct: 0, speedPct: 0, defPct: 0, lootPct: 0, siegePct: 0, names: [] };
    if (!general || !general.equip) return b;
    ['weapon', 'armor', 'horse'].forEach(slot => {
      const eq = general.equip[slot];
      if (eq && eq.affix) {
        const af = D.EQUIP_AFFIXES.find(x => x.id === eq.affix);
        if (af) {
          b.names.push(af.name);
          if (af.lossReduce) b.lossReduce += af.lossReduce;
          if (af.atkPct) b.atkPct += af.atkPct;
          if (af.speedPct) b.speedPct += af.speedPct;
          if (af.defPct) b.defPct += af.defPct;
          if (af.lootPct) b.lootPct += af.lootPct;
          if (af.siegePct) b.siegePct += af.siegePct;
        }
      }
    });
    return b;
  }

  function calcArmyAttack(general, troopsObj, isSiegeTarget, enemyClass, isBorderTile) {
    const D = window.FM.DATA;
    const pol = getPolicyTotals();
    let baseSoldierAtk = 0;
    let minSpeed = 999;
    let totalCount = 0;
    let counterHits = 0;

    Object.keys(troopsObj || {}).forEach(uId => {
      const cnt = troopsObj[uId] || 0;
      if (cnt <= 0) return;
      const u = D.UNITS[uId];
      if (!u) return;
      totalCount += cnt;

      // 攻城倍率 + 五系克制倍率（克制 +30%，被克制 -20%）
      let mult = (isSiegeTarget && u.siegeBonus) ? u.siegeBonus : 1.0;
      if (enemyClass) {
        const myRule = D.CLASS_COUNTERS[u.type];
        const enRule = D.CLASS_COUNTERS[enemyClass];
        if (myRule && myRule.beats === enemyClass) { mult *= (1 + myRule.bonus); counterHits++; }
        else if (enRule && enRule.beats === u.type) { mult *= 0.80; }
      }
      baseSoldierAtk += u.atk * cnt * mult;
      if (u.speed < minSpeed) minSpeed = u.speed;
    });
    if (totalCount === 0) minSpeed = 15;

    const synergies = getActiveSynergies(troopsObj);
    const synAtk = synergies.reduce((s, x) => s + x.atkBonus + (isSiegeTarget ? x.siegeBonus : 0), 0);
    const synSpeed = synergies.reduce((s, x) => s + x.speedBonus, 0);
    const synLossReduce = synergies.reduce((s, x) => s + x.lossReduce, 0);
    const synLoot = synergies.reduce((s, x) => s + x.lootBonus, 0);

    const affixB = getGeneralAffixBonus(general);
    const bty = getBeautyBonuses();
    const starPct = general ? general.stars * 0.01 : 0;
    const smithPct = (state.smithTech.atk || 0) * 0.02;
    const weaponEff = general && general.equip.weapon ? getEquipEffective(general.equip.weapon) : { val: 0, pct: 0 };
    const buffPct = isStarBuffActive() ? 0.15 : 0;
    const borderPct = isBorderTile ? (0.15 + pol.borderAtk) : 0;
    const totalAtkPct = starPct + smithPct + weaponEff.pct + buffPct + synAtk + affixB.atkPct + (isSiegeTarget ? affixB.siegePct : 0) + pol.atk + borderPct + bty.atk;

    const genAtk = general ? (general.atk + weaponEff.val) : 0;
    const energyFactor = general ? getEnergyFactor(general.stamina) : 1.0;
    const totalAtk = Math.round((baseSoldierAtk * (1 + totalAtkPct) + genAtk) * energyFactor);

    const horseEff = general && general.equip.horse ? getEquipEffective(general.equip.horse) : { val: 0, pct: 0 };
    const shuMult = state.faction === 'shu' ? 1.10 : 1.0;
    const buffSpeedMult = isStarBuffActive() ? 1.20 : 1.0;
    const finalSpeed = +(minSpeed * (1 + horseEff.pct + synSpeed + affixB.speedPct + pol.speed + bty.speed) * shuMult * buffSpeedMult).toFixed(1);

    return {
      totalCount, baseSoldierAtk: Math.round(baseSoldierAtk), totalAtkPct, genAtk,
      energyFactor, totalAtk, finalSpeed, synergies, counterHits,
      lossReduce: synLossReduce + affixB.lossReduce,
      lootBonus: synLoot + affixB.lootPct + pol.loot
    };
  }

  function calcCityDefense(city) {
    const D = window.FM.DATA;
    let soldierDef = 0;
    Object.keys(city.troops).forEach(uId => {
      const u = D.UNITS[uId];
      if (u && (city.troops[uId] || 0) > 0) soldierDef += u.def * city.troops[uId];
    });
    const synergies = getActiveSynergies(city.troops);
    const synDef = synergies.reduce((s, x) => s + x.defBonus, 0);
    const defender = state.generals.find(g => g.id === city.defenderId && g.status === 'idle');
    const armorEff = defender && defender.equip.armor ? getEquipEffective(defender.equip.armor) : { val: 0, pct: 0 };
    const affixB = getGeneralAffixBonus(defender);
    const wallPct = ((city.buildings.wall || 1) - 1) * 0.05;
    const smithDefPct = (state.smithTech.def || 0) * 0.02;
    const buffPct = isStarBuffActive() ? 0.15 : 0;
    const genDef = defender ? (defender.def + armorEff.val) : 0;
    const energyFactor = defender ? getEnergyFactor(defender.stamina) : 1.0;
    return Math.round((soldierDef * (1 + wallPct + smithDefPct + armorEff.pct + buffPct + synDef + affixB.defPct) + genDef * 2) * energyFactor);
  }

  function save() {
    if (!state) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { console.warn('存档失败:', e); }
  }

  function setState(newState) {
    state = ensureDefaults(newState);
    save();
    return state;
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('fangbianmian_sanguo_save_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.cities && parsed.cities.length > 0) {
        state = ensureDefaults(parsed);
        return state;
      }
    } catch (e) { console.warn('读档失败:', e); }
    return null;
  }

  function clearSave() {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('fangbianmian_sanguo_save_v1');
    state = null;
  }

  function exportCode() {
    if (!state) return '';
    return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  }

  function importCode(code) {
    const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    if (!parsed || !parsed.cities || !parsed.generals) throw new Error('无效存档码');
    state = ensureDefaults(parsed);
    save();
    return state;
  }

  function addLog(text, type, ts) {
    if (!state) return;
    state.logs.unshift({ time: formatClock(ts || Date.now()), type: type || 'info', text });
    if (state.logs.length > 80) state.logs.length = 80;
  }

  return {
    uid, createCity, createGeneral, createEquip, generateBlackMarket,
    createNewGame, ensureDefaults, formatClock, getTodayStr,
    get, getActiveCity, getRank, isStarBuffActive, isBeautyBuffActive, getBeautyBonuses, getMaxWilds, getPolicyTotals, getMaxPolicySlots,
    getFieldCost, getBuildingCost, getBuildTime, getFieldHourlyProd,
    getWarehouseCap, getCellarCap, getCityPop, getTotalPop, getCityArmyUpkeep,
    getCityProduction, getEquipEffective, getGenExpNeed, getEnergyFactor, getActiveSynergies, getGeneralAffixBonus, calcArmyAttack, calcCityDefense,
    save, load, setState, clearSave, exportCode, importCode, addLog
  };
})();
