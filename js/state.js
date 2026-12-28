// 《方便面三国》状态树管理、公式计算与 localStorage 存档系统
window.FM = window.FM || {};

window.FM.STATE = (function () {
  const SAVE_KEY = 'fangbianmian_sanguo_save_v1';

  let state = null;

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  // 创建城池对象 (支持 4-4-6 主城、1-1-12 分城、0-0-14 名城)
  function createCity(name, layout, isFamous) {
    const fields = [];
    for (let i = 0; i < layout.wood; i++) fields.push({ type: 'wood', level: 1 });
    for (let i = 0; i < layout.iron; i++) fields.push({ type: 'iron', level: 1 });
    for (let i = 0; i < layout.food; i++) fields.push({ type: 'food', level: 1 });

    return {
      id: uid('city'),
      name,
      isFamous: !!isFamous,
      maxBuildLv: isFamous ? 23 : 21,
      layout: { ...layout },
      res: { wood: 900, iron: 800, food: 1100 },
      fields,
      buildings: {
        office: 1,
        warehouse: 1,
        cellar: 1,
        barracks: 1,
        academy: 1,
        smith: 1,
        clinic: 1,
        wall: 1,
        tavern: 1,
        market: 1,
        post: 1
      },
      troops: {
        danyang: 25
      },
      defenderId: null,
      buildQueue: [], // { targetType:'field'|'building', key, toLevel, finishAt, totalSec }
      trainQueue: []  // { unitId, count, remaining, secPerUnit, nextTickAt }
    };
  }

  // 生成初始随机武将或名将
  function createGeneral(opts) {
    const D = window.FM.DATA;
    const isFemale = opts && opts.gender ? opts.gender === '女' : Math.random() < 0.42;
    const surname = D.SURNAMES[Math.floor(Math.random() * D.SURNAMES.length)];
    const givenPool = isFemale ? D.FEMALE_NAMES : D.MALE_NAMES;
    const given = givenPool[Math.floor(Math.random() * givenPool.length)];
    const stars = opts && opts.stars != null ? opts.stars : (1 + Math.floor(Math.random() * 4));
    const growth = opts && opts.growth != null ? opts.growth : +(2.2 + Math.random() * 1.4).toFixed(2);
    const level = (opts && opts.level) || 1;

    const baseAtk = (opts && opts.atk) || Math.round(32 + Math.random() * 26);
    const baseDef = (opts && opts.def) || Math.round(30 + Math.random() * 24);
    const baseIntel = (opts && opts.intel) || Math.round(28 + Math.random() * 26);

    return {
      id: uid('gen'),
      name: (opts && opts.name) || (surname + given),
      title: (opts && opts.title) || (isFemale ? '巾帼' : '校尉'),
      gender: isFemale ? '女' : '男',
      level,
      exp: 0,
      stars, // 1颗星 = +1% 部队攻击加成
      growth, // 每次升级增加的基础属性权重
      generation: (opts && opts.generation) || 1,
      atk: baseAtk,
      def: baseDef,
      intel: baseIntel,
      stamina: 100,
      loyalty: 100,
      status: 'idle', // 'idle' | 'marching'
      equip: { weapon: null, armor: null, horse: null }
    };
  }

  // 生成装备实例 (含初炼概率！还原低级高炼胚子)
  function createEquip(tier, forcedSlot, forcedRefine) {
    const D = window.FM.DATA;
    const pool = D.EQUIP_TEMPLATES.filter(e => e.tier === tier && (!forcedSlot || e.slot === forcedSlot));
    const tpl = pool[Math.floor(Math.random() * pool.length)] || D.EQUIP_TEMPLATES[0];
    let refine = 0;
    if (forcedRefine != null) {
      refine = forcedRefine;
    } else {
      const r = Math.random();
      if (r < 0.08) refine = 2;      // 二炼 (+20%)
      else if (r < 0.30) refine = 1; // 初炼 (+10%)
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
      refine, // 每炼 +10% 对应效果
      sellValue: tpl.sellValue
    };
  }

  // 初始化新游戏状态
  function createNewGame(lordName, factionId) {
    const D = window.FM.DATA;
    const faction = D.FACTIONS[factionId] || D.FACTIONS.wei;
    const mainCity = createCity(`${lordName}主城`, { wood: 4, iron: 4, food: 6 }, false);

    // 初始赠送 1 男 1 女武将，方便体验刷山与后期结婚配种
    const starterMale = createGeneral({
      name: factionId === 'wei' ? '夏侯尚' : factionId === 'shu' ? '关平' : '凌统',
      gender: '男',
      stars: 4,
      growth: 3.4,
      atk: 58,
      def: 46,
      intel: 45,
      title: '先锋'
    });
    const starterFemale = createGeneral({
      name: factionId === 'wei' ? '蔡文姬' : factionId === 'shu' ? '张星彩' : '步练师',
      gender: '女',
      stars: 4,
      growth: 3.3,
      atk: 48,
      def: 54,
      intel: 56,
      title: '参军'
    });
    mainCity.defenderId = starterFemale.id;

    // 初始赠送一件初炼武器胚子 + 道具
    const starterWeapon = createEquip(1, 'weapon', 1);
    starterMale.equip.weapon = starterWeapon;

    state = {
      version: 1,
      lordName: lordName || '泡面主公',
      faction: faction.id,
      createdAt: Date.now(),
      lastTickAt: Date.now(),
      gameSeconds: 0,
      speed: 5, // 默认 5x 单机舒适节奏，可随时切 1x / 20x / 60x
      starBuffUntil: 0, // 星辰宝石祝福截止时间戳(游戏秒)
      peaceUntil: 3600, // 新手保护期(游戏秒)
      cities: [mainCity],
      activeCityId: mainCity.id,
      researchedUnits: ['danyang'],
      smithTech: { atk: 0, def: 0 }, // 铁匠铺兵种攻防等级
      generals: [starterMale, starterFemale],
      tavernPool: [createGeneral(), createGeneral(), createGeneral()],
      tavernRefreshAt: 0,
      equips: [createEquip(1, 'armor', 0), createEquip(1, 'horse', 1)],
      items: {
        star_gem: 2,
        refine_stone: 5,
        res_pack: 2,
        heal_pill: 3,
        move_scroll: 1
      },
      marches: [], // 进行中的出征/返回部队
      conqueredCities: [], // 已占领的世界名城 ID
      nextAiRaidAt: 4200, // 下次 AI 骚扰游戏秒
      nextEventAt: 320,   // 下次奇遇事件触发游戏秒
      activeEvent: null,  // 当前待决策的奇遇事件
      npcRelations: {
        npc_shuijing: 45,
        npc_zhenshi: 35,
        npc_liubiao: 25,
        npc_lvbu: 10,
        npc_yuanshao: 0,
        npc_zhangjiao: -40
      },
      npcCooldowns: {},   // NPC 互动冷却时间戳
      claimedQuests: [],  // 已领取的发展基金任务 ID
      marketRates: { wood: 1.0, iron: 1.05, food: 0.95 }, // NPC 市场动态价格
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
          time: '建安元年',
          type: 'info',
          text: `主公【${lordName || '泡面主公'}】起兵于${faction.name}！获赠【初炼环首铁刀】与两名初始武将。建议先升级资源田、征丹阳兵刷 1 级山寨！`
        }
      ]
    };
    save();
    return state;
  }

  function get() {
    return state;
  }

  function getActiveCity() {
    if (!state) return null;
    return state.cities.find(c => c.id === state.activeCityId) || state.cities[0];
  }

  // ===== 核心数值公式 =====

  function isStarBuffActive() {
    return state && state.starBuffUntil > state.gameSeconds;
  }

  // 建筑升级费用：指数增长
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

  function getBuildTime(baseTime, toLevel, city) {
    const officeLv = city.buildings.office || 1;
    const officeDiscount = Math.max(0.35, 1 - (officeLv - 1) * 0.03);
    const raw = baseTime * Math.pow(1.38, toLevel - 1) * officeDiscount;
    return Math.max(5, Math.round(raw));
  }

  // 单个资源田每小时产量
  function getFieldHourlyProd(type, level) {
    const f = window.FM.DATA.RESOURCE_FIELDS[type];
    return Math.round(f.baseProd * level * Math.pow(1.13, level - 1));
  }

  // 仓库上限
  function getWarehouseCap(city) {
    const lv = city.buildings.warehouse || 1;
    return Math.round(1800 * Math.pow(1.36, lv - 1));
  }

  // 地窖保护上限
  function getCellarCap(city) {
    const lv = city.buildings.cellar || 1;
    const wuBonus = state && state.faction === 'wu' ? 1.15 : 1.0;
    return Math.round(600 * Math.pow(1.34, lv - 1) * wuBonus);
  }

  // 城市人口计算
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
    return state.cities.reduce((sum, c) => sum + getCityPop(c), 0);
  }

  // 城市军队每小时总粮耗
  function getCityArmyUpkeep(city) {
    const D = window.FM.DATA;
    let upkeep = 0;
    Object.keys(city.troops).forEach(uId => {
      const cnt = city.troops[uId] || 0;
      const u = D.UNITS[uId];
      if (u && cnt > 0) upkeep += cnt * u.foodUpkeep;
    });
    // 在途部队同样消耗出发城粮食
    if (state) {
      state.marches.forEach(m => {
        if (m.cityId === city.id) {
          Object.keys(m.troops).forEach(uId => {
            const cnt = m.troops[uId] || 0;
            const u = D.UNITS[uId];
            if (u && cnt > 0) upkeep += cnt * u.foodUpkeep;
          });
        }
      });
    }
    return upkeep;
  }

  // 城池每小时净产量 (木材、铁矿、粮食净剩量)
  function getCityProduction(city) {
    const buff = isStarBuffActive() ? 1.25 : 1.0;
    let wood = 0, iron = 0, foodGross = 0;
    city.fields.forEach(f => {
      const p = getFieldHourlyProd(f.type, f.level);
      if (f.type === 'wood') wood += p;
      else if (f.type === 'iron') iron += p;
      else if (f.type === 'food') foodGross += p;
    });
    wood = Math.round(wood * buff);
    iron = Math.round(iron * buff);
    foodGross = Math.round(foodGross * buff);

    const pop = getCityPop(city);
    const armyUpkeep = getCityArmyUpkeep(city);
    const foodNet = foodGross - pop - armyUpkeep;

    return { wood, iron, foodGross, pop, armyUpkeep, foodNet };
  }

  // 装备实际加成 (含炼化: 每炼 +10% 额外倍率)
  function getEquipEffective(eq) {
    if (!eq) return { val: 0, pct: 0 };
    const refineMult = 1 + (eq.refine || 0) * 0.1;
    // 炼化同时直接提供显著百分比加成（还原原版初炼+10%、二炼+20%核心爽点）
    return {
      val: Math.round(eq.baseVal * refineMult),
      pct: +(eq.armyPct + (eq.refine || 0) * 0.10).toFixed(2)
    };
  }

  // 计算武将升级所需经验
  function getGenExpNeed(level) {
    return Math.round(80 * Math.pow(1.16, level - 1));
  }

  // 原版核心战斗力计算公式：
  // 总攻击力 = [ (士兵攻击 × 数量) × (1 + 部队攻击加成%) ] + 武将攻击力
  function calcArmyAttack(general, troopsObj, isSiegeTarget) {
    const D = window.FM.DATA;
    let baseSoldierAtk = 0;
    let minSpeed = 999;
    let totalCount = 0;

    Object.keys(troopsObj).forEach(uId => {
      const cnt = troopsObj[uId] || 0;
      if (cnt <= 0) return;
      const u = D.UNITS[uId];
      if (!u) return;
      totalCount += cnt;
      const siegeMult = (isSiegeTarget && u.siegeBonus) ? u.siegeBonus : 1;
      baseSoldierAtk += u.atk * cnt * siegeMult;
      if (u.speed < minSpeed) minSpeed = u.speed;
    });

    if (totalCount === 0) minSpeed = 15;

    // 部队攻击加成% = 武将星级(1星=1%) + 铁匠铺攻击科技(每级2%) + 武器炼化加成% + 星辰宝石(15%)
    const starPct = general ? general.stars * 0.01 : 0;
    const smithPct = (state.smithTech.atk || 0) * 0.02;
    const weaponEff = general && general.equip.weapon ? getEquipEffective(general.equip.weapon) : { val: 0, pct: 0 };
    const buffPct = isStarBuffActive() ? 0.15 : 0;
    const totalAtkPct = starPct + smithPct + weaponEff.pct + buffPct;

    const genAtk = general ? (general.atk + weaponEff.val) : 0;
    const totalAtk = Math.round(baseSoldierAtk * (1 + totalAtkPct) + genAtk);

    // 行军速度 (木桶效应 + 蜀国加成 + 马匹 + 星辰宝石)
    const horseEff = general && general.equip.horse ? getEquipEffective(general.equip.horse) : { val: 0, pct: 0 };
    const shuMult = state.faction === 'shu' ? 1.10 : 1.0;
    const buffSpeedMult = isStarBuffActive() ? 1.20 : 1.0;
    const finalSpeed = +(minSpeed * (1 + horseEff.pct) * shuMult * buffSpeedMult).toFixed(1);

    return {
      totalCount,
      baseSoldierAtk: Math.round(baseSoldierAtk),
      totalAtkPct,
      genAtk,
      totalAtk,
      finalSpeed
    };
  }

  // 计算城池守备力 (用于抵御 AI 掠夺)
  function calcCityDefense(city) {
    const D = window.FM.DATA;
    let soldierDef = 0;
    Object.keys(city.troops).forEach(uId => {
      const cnt = city.troops[uId] || 0;
      const u = D.UNITS[uId];
      if (u && cnt > 0) soldierDef += u.def * cnt;
    });
    const defender = state.generals.find(g => g.id === city.defenderId && g.status === 'idle');
    const armorEff = defender && defender.equip.armor ? getEquipEffective(defender.equip.armor) : { val: 0, pct: 0 };
    const wallPct = ((city.buildings.wall || 1) - 1) * 0.05;
    const smithDefPct = (state.smithTech.def || 0) * 0.02;
    const buffPct = isStarBuffActive() ? 0.15 : 0;
    const defMult = 1 + wallPct + smithDefPct + armorEff.pct + buffPct;
    const genDef = defender ? (defender.def + armorEff.val) : 0;
    return Math.round(soldierDef * defMult + genDef * 2);
  }

  // ===== 存档读写 & 导出导入 =====

  function save() {
    if (!state) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('存档失败:', e);
    }
  }

  function ensureDefaults(st) {
    if (!st) return st;
    if (!st.npcRelations) {
      st.npcRelations = { npc_shuijing: 45, npc_zhenshi: 35, npc_liubiao: 25, npc_lvbu: 10, npc_yuanshao: 0, npc_zhangjiao: -40 };
    }
    if (!st.npcCooldowns) st.npcCooldowns = {};
    if (!st.claimedQuests) st.claimedQuests = [];
    if (st.nextEventAt == null) st.nextEventAt = (st.gameSeconds || 0) + 300;
    return st;
  }

  function setState(newState) {
    state = ensureDefaults(newState);
    save();
    return state;
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.cities && parsed.cities.length > 0) {
        state = ensureDefaults(parsed);
        return state;
      }
    } catch (e) {
      console.warn('读档失败:', e);
    }
    return null;
  }

  function clearSave() {
    localStorage.removeItem(SAVE_KEY);
    state = null;
  }

  function exportCode() {
    if (!state) return '';
    const json = JSON.stringify(state);
    return btoa(unescape(encodeURIComponent(json)));
  }

  function importCode(code) {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const parsed = JSON.parse(json);
    if (!parsed || !parsed.cities || !parsed.generals) {
      throw new Error('无效的存档码');
    }
    state = parsed;
    save();
    return state;
  }

  function addLog(text, type) {
    if (!state) return;
    const days = Math.floor(state.gameSeconds / 3600) + 1;
    const year = Math.floor((days - 1) / 360) + 1;
    const dayOfYear = ((days - 1) % 360) + 1;
    state.logs.unshift({
      time: `建安${year}年第${dayOfYear}日`,
      type: type || 'info',
      text
    });
    if (state.logs.length > 80) state.logs.length = 80;
  }

  return {
    uid,
    createCity,
    createGeneral,
    createEquip,
    createNewGame,
    get,
    getActiveCity,
    isStarBuffActive,
    getFieldCost,
    getBuildingCost,
    getBuildTime,
    getFieldHourlyProd,
    getWarehouseCap,
    getCellarCap,
    getCityPop,
    getTotalPop,
    getCityArmyUpkeep,
    getCityProduction,
    getEquipEffective,
    getGenExpNeed,
    calcArmyAttack,
    calcCityDefense,
    save,
    load,
    setState,
    clearSave,
    exportCode,
    importCode,
    addLog
  };
})();
