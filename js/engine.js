// 《方便面三国》现实时间同步核心引擎：离线补算、爵位、多城运输、道具买卖、NPC自动化、武将招募配种、刷山寨
window.FM = window.FM || {};

window.FM.ENGINE = (function () {
  const S = () => window.FM.STATE;
  const D = () => window.FM.DATA;

  function canAfford(city, cost) {
    return (
      city.res.wood >= (cost.wood || 0) &&
      city.res.iron >= (cost.iron || 0) &&
      city.res.food >= (cost.food || 0)
    );
  }

  function spend(city, cost) {
    city.res.wood -= (cost.wood || 0);
    city.res.iron -= (cost.iron || 0);
    city.res.food -= (cost.food || 0);
  }

  function addResources(city, gain) {
    const cap = S().getWarehouseCap(city);
    city.res.wood = Math.min(cap, city.res.wood + (gain.wood || 0));
    city.res.iron = Math.min(cap, city.res.iron + (gain.iron || 0));
    city.res.food = Math.min(cap, city.res.food + (gain.food || 0));
  }

  // ===== 1. 建造与升级 (现实时间戳) =====

  function getMaxBuildQueue() {
    const st = S().get();
    const base = 2 + Math.min(3, (st && st.extraBuildQueues) || 0);
    return base + (S().isStarBuffActive() ? 1 : 0);
  }

  function upgradeField(city, fieldIdx) {
    const field = city.fields[fieldIdx];
    if (!field) return { ok: false, msg: '无效资源田' };
    if (city.buildQueue.length >= getMaxBuildQueue()) {
      return { ok: false, msg: `建造队列已满(${getMaxBuildQueue()}，星辰宝石+1)` };
    }
    if (city.buildQueue.some(q => q.targetType === 'field' && q.key === fieldIdx)) {
      return { ok: false, msg: '该地块正在升级中' };
    }
    const toLevel = field.level + 1;
    if (toLevel > city.maxBuildLv) return { ok: false, msg: `已达本城上限 Lv.${city.maxBuildLv}` };
    const cost = S().getFieldCost(field.type, toLevel);
    if (!canAfford(city, cost)) return { ok: false, msg: '资源不足' };

    const tpl = D().RESOURCE_FIELDS[field.type];
    const sec = S().getBuildTime(tpl.baseTime, toLevel, city);
    spend(city, cost);
    city.buildQueue.push({
      targetType: 'field',
      key: fieldIdx,
      name: `${tpl.name} Lv.${toLevel}`,
      toLevel,
      totalSec: sec,
      finishAt: Date.now() + sec * 1000
    });
    S().save();
    return { ok: true, msg: `开始升级 ${tpl.name} 至 Lv.${toLevel}` };
  }

  function upgradeBuilding(city, key) {
    const tpl = D().BUILDINGS[key];
    if (!tpl) return { ok: false, msg: '无效建筑' };
    if (city.buildQueue.length >= getMaxBuildQueue()) {
      return { ok: false, msg: `建造队列已满(${getMaxBuildQueue()})` };
    }
    if (city.buildQueue.some(q => q.targetType === 'building' && q.key === key)) {
      return { ok: false, msg: `${tpl.name} 正在升级中` };
    }
    const curLv = city.buildings[key] || 0;
    const toLevel = curLv + 1;
    const maxLv = Math.min(city.maxBuildLv, tpl.maxLevel);
    if (toLevel > maxLv) return { ok: false, msg: `${tpl.name} 已满级` };
    if (key !== 'office' && toLevel > city.buildings.office) {
      return { ok: false, msg: `需先将官府升至 Lv.${toLevel}` };
    }
    const cost = S().getBuildingCost(key, toLevel);
    if (!canAfford(city, cost)) return { ok: false, msg: '资源不足' };

    const sec = S().getBuildTime(tpl.baseTime, toLevel, city);
    spend(city, cost);
    city.buildQueue.push({
      targetType: 'building',
      key,
      name: `${tpl.name} Lv.${toLevel}`,
      toLevel,
      totalSec: sec,
      finishAt: Date.now() + sec * 1000
    });
    S().save();
    return { ok: true, msg: `开始升级 ${tpl.name} 至 Lv.${toLevel}` };
  }

  // ===== 2. 讲武堂、兵营、铁匠铺 =====

  function getAvailableUnits() {
    const st = S().get();
    return Object.values(D().UNITS).filter(u => u.faction === 'all' || u.faction === st.faction);
  }

  function researchUnit(city, unitId) {
    const st = S().get();
    const u = D().UNITS[unitId];
    if (!u) return { ok: false, msg: '未知兵种' };
    if (st.researchedUnits.includes(unitId)) return { ok: false, msg: '已研发' };
    if (city.buildings.academy < u.academyReq) return { ok: false, msg: `需讲武堂 Lv.${u.academyReq}` };
    if (!canAfford(city, u.researchCost)) return { ok: false, msg: '研发资源不足' };
    spend(city, u.researchCost);
    st.researchedUnits.push(unitId);
    st.fame += 30;
    S().addLog(`📜 讲武堂研发成功：【${u.name}】（声望+30）！`, 'good');
    S().save();
    return { ok: true, msg: `成功研发【${u.name}】！` };
  }

  function recruitUnit(city, unitId, count) {
    const st = S().get();
    const u = D().UNITS[unitId];
    const n = Math.floor(Number(count));
    if (!u || n <= 0) return { ok: false, msg: '请输入有效数量' };
    if (!st.researchedUnits.includes(unitId)) return { ok: false, msg: '请先在讲武堂研发' };

    const disc = (st.faction === 'wu' && unitId === 'danyang') ? 0.85 : 1.0;
    const totalCost = {
      wood: Math.round(u.cost.wood * n * disc),
      iron: Math.round(u.cost.iron * n * disc),
      food: Math.round(u.cost.food * n * disc)
    };
    if (!canAfford(city, totalCost)) return { ok: false, msg: '资源不足' };

    const barracksBonus = Math.max(0.28, 1 - (city.buildings.barracks - 1) * 0.04);
    const secPerUnit = Math.max(2, +(u.trainTime * barracksBonus * disc).toFixed(1));
    spend(city, totalCost);

    const now = Date.now();
    city.trainQueue.push({
      unitId,
      name: u.name,
      count: n,
      remaining: n,
      secPerUnit,
      nextTickAt: now + secPerUnit * 1000
    });
    S().save();
    return { ok: true, msg: `开始招募 ${n} 名${u.name}` };
  }

  function upgradeSmithTech(city, techKey) {
    const st = S().get();
    const curLv = st.smithTech[techKey] || 0;
    const smithLv = city.buildings.smith || 1;
    if (curLv >= smithLv * 2) return { ok: false, msg: `需提升铁匠铺（当前上限 Lv.${smithLv * 2}）` };
    const mult = Math.pow(1.42, curLv);
    const cost = { wood: Math.round(200 * mult), iron: Math.round(280 * mult), food: Math.round(150 * mult) };
    if (!canAfford(city, cost)) return { ok: false, msg: '资源不足' };
    spend(city, cost);
    st.smithTech[techKey] = curLv + 1;
    const label = techKey === 'atk' ? '部队攻击' : '部队防御';
    S().addLog(`⚒️ 铁匠铺【${label}】升至 Lv.${curLv + 1}（+${(curLv + 1) * 2}%）`, 'good');
    S().save();
    return { ok: true, msg: `${label}升至 Lv.${curLv + 1}` };
  }

  function findEquipAnywhere(equipId) {
    const st = S().get();
    const inBag = st.equips.find(e => e.id === equipId);
    if (inBag) return inBag;
    for (const g of st.generals) {
      if (g.equip.weapon && g.equip.weapon.id === equipId) return g.equip.weapon;
      if (g.equip.armor && g.equip.armor.id === equipId) return g.equip.armor;
      if (g.equip.horse && g.equip.horse.id === equipId) return g.equip.horse;
    }
    return null;
  }

  function refineEquip(equipId) {
    const st = S().get();
    const eq = findEquipAnywhere(equipId);
    if (!eq) return { ok: false, msg: '未找到装备' };
    if (eq.refine >= 6) return { ok: false, msg: '已达最高六炼(+60%)' };
    const stoneNeed = eq.refine + 1;
    if ((st.items.refine_stone || 0) < stoneNeed) return { ok: false, msg: `需炼化石 ×${stoneNeed}` };
    const city = S().getActiveCity();
    const ironNeed = 150 * eq.tier * (eq.refine + 1);
    if (city.res.iron < ironNeed) return { ok: false, msg: `需铁矿 ${ironNeed}` };

    st.items.refine_stone -= stoneNeed;
    city.res.iron -= ironNeed;
    const baseRate = eq.tier === 1 ? 0.88 : eq.tier === 2 ? 0.72 : eq.tier === 3 ? 0.56 : 0.42;
    const polRefine = (S().getPolicyTotals().refineRate || 0) + (S().getBeautyBonuses().refine || 0);
    const rate = Math.min(0.98, Math.max(0.25, baseRate - eq.refine * 0.1 + polRefine));
    st.stats.refines++;
    addDailyActivity(10);

    if (Math.random() < rate) {
      eq.refine += 1;
      S().addLog(`⚒️ 炼化成功！【${eq.name}】升至 ${eq.refine} 炼！`, 'good');
      S().save();
      return { ok: true, msg: `炼化成功！当前 ${eq.refine} 炼` };
    }
    S().addLog(`⚒️ 炼化【${eq.name}】失败，装备完好（建议先高炼1阶胚子再转移）`, 'warn');
    S().save();
    return { ok: false, msg: '炼化失败，装备未损毁' };
  }

  function transferRefine(sourceId, targetId) {
    const st = S().get();
    if (!sourceId || !targetId || sourceId === targetId) return { ok: false, msg: '请选择不同的源与目标装备' };
    const srcIdx = st.equips.findIndex(e => e.id === sourceId);
    if (srcIdx === -1) return { ok: false, msg: '源装备须先卸下放在背包中' };
    const src = st.equips[srcIdx];
    const tgt = findEquipAnywhere(targetId);
    if (!tgt) return { ok: false, msg: '目标装备不存在' };
    if (src.slot !== tgt.slot) return { ok: false, msg: '必须同部位才能转移炼化' };
    if (src.refine <= tgt.refine) return { ok: false, msg: '源装备炼化等级必须高于目标' };
    if ((st.items.refine_stone || 0) < 1) return { ok: false, msg: '需消耗 1 颗炼化石' };

    st.items.refine_stone -= 1;
    tgt.refine = src.refine;
    st.equips.splice(srcIdx, 1);
    S().addLog(`✨ 属性转移成功！将 ${tgt.refine} 炼完整继承至【${tgt.name}】！`, 'good');
    S().save();
    return { ok: true, msg: `已转移 ${tgt.refine} 炼至【${tgt.name}】` };
  }

  // ===== 3. 招募将军、遣散、穿戴、结婚配种 =====

  function getMaxGenerals() {
    const st = S().get();
    const maxTavern = Math.max(...st.cities.map(c => c.buildings.tavern || 1));
    return 4 + maxTavern * 2 + st.rankLv;
  }

  function refreshTavern(city, mode) {
    // mode: 'auto' | 'order' (招贤榜高爆率) | 'copper' (花铜钱刷新)
    const st = S().get();
    const now = Date.now();
    let boost = false;

    if (mode === 'order') {
      if ((st.items.recruit_ord || 0) <= 0) return { ok: false, msg: '没有【招贤榜】，可在商店购买' };
      st.items.recruit_ord -= 1;
      boost = true;
    } else if (mode === 'copper') {
      if (st.copper < 180) return { ok: false, msg: '铜钱不足（需 180 铜钱）' };
      st.copper -= 180;
    }

    const tavernLv = city ? (city.buildings.tavern || 1) : 1;
    const pool = [];
    for (let i = 0; i < 3; i++) {
      const famousChance = Math.min(0.45, (boost ? 0.22 : 0.05) + tavernLv * 0.015);
      if (Math.random() < famousChance) {
        const owned = new Set(st.generals.map(g => g.name));
        const availFamous = D().FAMOUS_GENERALS.filter(fg => !owned.has(fg.name) && (fg.reqRank || 0) <= st.rankLv);
        if (availFamous.length > 0) {
          const pick = availFamous[Math.floor(Math.random() * availFamous.length)];
          pool.push(S().createGeneral(pick));
          continue;
        }
      }
      const minStar = boost ? 3 : 1;
      const maxStar = Math.min(8, (boost ? 6 : 3) + Math.floor(tavernLv / 3));
      const stars = minStar + Math.floor(Math.random() * (maxStar - minStar + 1));
      const growth = +(2.2 + (boost ? 0.6 : 0) + Math.random() * (1.2 + tavernLv * 0.08)).toFixed(2);
      pool.push(S().createGeneral({ stars, growth }));
    }
    st.tavernPool = pool;
    st.tavernNextRefreshAt = now + 2 * 3600 * 1000;
    S().save();
    return { ok: true, msg: boost ? '📜 招贤榜生效！高星名将慕名而来' : '🏮 茅庐已刷新在野武将' };
  }

  function hireGeneral(city, idx) {
    const st = S().get();
    if (st.generals.length >= getMaxGenerals()) {
      return { ok: false, msg: `武将已满(${getMaxGenerals()})，可升茅庐/升爵或遣散低星将` };
    }
    const g = st.tavernPool[idx];
    if (!g) return { ok: false, msg: '该武将已离去' };
    const copperCost = 120 * g.stars;
    const foodCost = 160 * g.stars;
    if (st.copper < copperCost || city.res.food < foodCost) {
      return { ok: false, msg: `招募需 🪙${copperCost} 铜钱与 🌾${foodCost} 粮食` };
    }
    st.copper -= copperCost;
    city.res.food -= foodCost;
    st.tavernPool.splice(idx, 1);
    st.generals.push(g);
    S().addLog(`🏮 招募【${g.name}】（${g.gender} · ★${g.stars} · 成长${g.growth}）入麾下！`, 'good');
    S().save();
    return { ok: true, msg: `成功招募 ${g.name}` };
  }

  function dismissGeneral(generalId) {
    const st = S().get();
    if (st.generals.length <= 1) return { ok: false, msg: '至少需保留 1 名武将' };
    const idx = st.generals.findIndex(g => g.id === generalId);
    if (idx === -1) return { ok: false, msg: '武将不存在' };
    const g = st.generals[idx];
    if (g.status !== 'idle') return { ok: false, msg: '出征中的武将无法遣散' };

    ['weapon', 'armor', 'horse'].forEach(slot => {
      if (g.equip[slot]) { st.equips.push(g.equip[slot]); g.equip[slot] = null; }
    });
    st.cities.forEach(c => { if (c.defenderId === g.id) c.defenderId = null; });
    st.generals.splice(idx, 1);
    const refundFood = 100 * g.stars + g.level * 15;
    addResources(S().getActiveCity(), { food: refundFood });
    S().save();
    return { ok: true, msg: `已遣散 ${g.name}，返还粮食 ${refundFood}` };
  }

  function equipToGeneral(generalId, equipId) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    const eqIdx = st.equips.findIndex(e => e.id === equipId);
    if (!gen || eqIdx === -1) return { ok: false, msg: '无效武将或装备' };
    if (gen.status !== 'idle') return { ok: false, msg: '出征中不可换装' };
    const eq = st.equips[eqIdx];
    const oldEq = gen.equip[eq.slot];
    gen.equip[eq.slot] = eq;
    st.equips.splice(eqIdx, 1);
    if (oldEq) st.equips.push(oldEq);
    S().save();
    return { ok: true, msg: `${gen.name} 穿戴【${eq.name}】` };
  }

  function unequipFromGeneral(generalId, slot) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    if (!gen || !gen.equip[slot]) return { ok: false, msg: '无装备' };
    if (gen.status !== 'idle') return { ok: false, msg: '出征中不可卸下' };
    st.equips.push(gen.equip[slot]);
    gen.equip[slot] = null;
    S().save();
    return { ok: true, msg: '已卸下至背包' };
  }

  function setDefender(city, generalId) {
    const gen = S().get().generals.find(g => g.id === generalId);
    if (!gen) return { ok: false, msg: '无效武将' };
    city.defenderId = gen.id;
    S().save();
    return { ok: true, msg: `任命 ${gen.name} 驻守【${city.name}】` };
  }

  function grantExpToGeneral(gen, expGain) {
    gen.exp += expGain;
    let leveled = 0;
    while (gen.level < 100) {
      const need = S().getGenExpNeed(gen.level);
      if (gen.exp < need) break;
      gen.exp -= need;
      gen.level += 1;
      leveled += 1;
      gen.atk = Math.round(gen.atk + gen.growth * (0.9 + Math.random() * 0.4));
      gen.def = Math.round(gen.def + gen.growth * (0.85 + Math.random() * 0.35));
      gen.intel = Math.round(gen.intel + gen.growth * (0.8 + Math.random() * 0.35));
    }
    return leveled;
  }

  function marryGenerals(mainId, subId, focusAttr) {
    const st = S().get();
    if (mainId === subId) return { ok: false, msg: '不能选同一人' };
    const main = st.generals.find(g => g.id === mainId);
    const sub = st.generals.find(g => g.id === subId);
    if (!main || !sub) return { ok: false, msg: '武将不存在' };
    if (main.status !== 'idle' || sub.status !== 'idle') return { ok: false, msg: '双方须空闲' };
    if (main.gender === sub.gender) return { ok: false, msg: '必须一男一女' };
    if (main.level < 50) return { ok: false, msg: `主将需 ≥50级（当前 Lv.${main.level}）` };
    if (sub.level < 20) return { ok: false, msg: `副将需 ≥20级（当前 Lv.${sub.level}）` };
    if (main.stamina < 100 || sub.stamina < 100) return { ok: false, msg: '双方体力须 100%' };
    if (main.loyalty < 100 || sub.loyalty < 100) return { ok: false, msg: '双方忠诚须 100%' };

    ['weapon', 'armor', 'horse'].forEach(slot => {
      if (main.equip[slot]) { st.equips.push(main.equip[slot]); main.equip[slot] = null; }
      if (sub.equip[slot]) { st.equips.push(sub.equip[slot]); sub.equip[slot] = null; }
    });
    st.cities.forEach(c => { if (c.defenderId === main.id || c.defenderId === sub.id) c.defenderId = null; });

    const newStars = Math.min(30, Math.max(main.stars, sub.stars) + 2 + (Math.random() < 0.35 ? 1 : 0));
    const newGrowth = +Math.min(12.0, (main.growth * 0.65 + sub.growth * 0.45 + 0.55)).toFixed(2);
    const genNum = Math.max(main.generation || 1, sub.generation || 1) + 1;
    let atk = Math.round(main.atk * 0.42 + sub.atk * 0.28 + 20);
    let def = Math.round(main.def * 0.42 + sub.def * 0.28 + 20);
    let intel = Math.round(main.intel * 0.42 + sub.intel * 0.28 + 20);
    if (focusAttr === 'atk') atk = Math.round(atk * 1.18);
    else if (focusAttr === 'def') def = Math.round(def * 1.18);
    else if (focusAttr === 'intel') intel = Math.round(intel * 1.18);

    const childGender = Math.random() < 0.5 ? '男' : '女';
    const pool = childGender === '女' ? D().FEMALE_NAMES : D().MALE_NAMES;
    const child = S().createGeneral({
      name: main.name.slice(0, 1) + pool[Math.floor(Math.random() * pool.length)],
      gender: childGender, stars: newStars, growth: newGrowth, generation: genNum,
      atk, def, intel, level: 1, title: `${genNum}代名门`
    });
    st.generals = st.generals.filter(g => g.id !== main.id && g.id !== sub.id);
    st.generals.unshift(child);
    st.stats.marriages++;
    S().addLog(`💍 喜结连理！诞下 ${genNum} 代神将【${child.name}】（★${child.stars} · 成长 ${child.growth}）！`, 'good');
    S().save();
    return { ok: true, msg: `喜得 ${genNum} 代神将【${child.name}】(★${child.stars})！`, child };
  }

  // ===== 4. 爵位晋升 & 每日现实俸禄 =====

  function promoteRank() {
    const st = S().get();
    const next = D().RANKS[st.rankLv + 1];
    if (!next) return { ok: false, msg: '已达最高爵位【三国霸王】！' };
    const pop = S().getTotalPop();
    if (pop < next.reqPop) return { ok: false, msg: `需总人口 ${next.reqPop}（当前 ${pop}）` };
    if (st.fame < next.reqFame) return { ok: false, msg: `需声望 ${next.reqFame}（当前 ${st.fame}）` };
    if ((st.items.rank_seal || 0) < next.reqSeal) return { ok: false, msg: `需爵位印绶 ×${next.reqSeal}` };

    st.items.rank_seal -= next.reqSeal;
    st.rankLv = next.lv;
    S().addLog(`👑 加官进爵！主公晋升为【${next.name}】（可拥 ${next.maxCities} 城 · 同时出征 ${next.maxMarches} 队）！`, 'good');
    S().save();
    return { ok: true, msg: `成功晋升为【${next.name}】！` };
  }

  function claimDailySalary() {
    const st = S().get();
    const today = S().getTodayStr();
    if (st.lastDailySalaryDate === today) return { ok: false, msg: '今日爵位俸禄已领取，明日 00:00 刷新' };
    const r = S().getRank();
    st.lastDailySalaryDate = today;
    st.copper += r.dailyCopper;
    addResources(S().getActiveCity(), { wood: r.dailyRes, iron: r.dailyRes, food: r.dailyRes });
    if (r.dailyStone > 0) st.items.refine_stone = (st.items.refine_stone || 0) + r.dailyStone;
    S().addLog(`👑 领取【${r.name}】今日俸禄：🪙${r.dailyCopper} + 木铁粮各${r.dailyRes}${r.dailyStone ? ` + 炼化石×${r.dailyStone}` : ''}！`, 'good');
    S().save();
    return { ok: true, msg: `已领取今日【${r.name}】俸禄！` };
  }

  // ===== 5. 多城镇开荒 & 城池间运粮/调兵 =====

  function foundSubCity(city, layoutType) {
    const st = S().get();
    const rank = S().getRank();
    if (st.cities.length >= rank.maxCities) {
      return { ok: false, msg: `当前爵位【${rank.name}】最多拥有 ${rank.maxCities} 座城池，请先晋升爵位！` };
    }
    const cost = { wood: 1600, iron: 1400, food: 1800 };
    if (!canAfford(city, cost)) return { ok: false, msg: '开荒分城需木1600/铁1400/粮1800' };

    const layoutMap = {
      '1-1-12': { layout: { wood: 1, iron: 1, food: 12 }, prefix: '粮仓城' },
      '6-6-2':  { layout: { wood: 6, iron: 6, food: 2 },  prefix: '工矿城' },
      '4-4-6':  { layout: { wood: 4, iron: 4, food: 6 },  prefix: '均衡城' }
    };
    const pick = layoutMap[layoutType] || layoutMap['1-1-12'];
    spend(city, cost);
    const newCity = S().createCity(`${pick.prefix}·${st.cities.length}`, pick.layout, false);
    st.cities.push(newCity);
    st.fame += 120;
    S().addLog(`🚩 开荒建城成功！建立【${newCity.name}】（${pick.layout.wood}-${pick.layout.iron}-${pick.layout.food}，声望+120）！`, 'good');
    S().save();
    return { ok: true, msg: `成功建立 ${newCity.name}` };
  }

  function transportBetweenCities(fromCityId, toCityId, resObj, troopsObj) {
    const st = S().get();
    if (fromCityId === toCityId) return { ok: false, msg: '出发城与目标城不能相同' };
    const fromC = st.cities.find(c => c.id === fromCityId);
    const toC = st.cities.find(c => c.id === toCityId);
    if (!fromC || !toC) return { ok: false, msg: '城池不存在' };

    const sendRes = {
      wood: Math.max(0, Math.floor(Number((resObj && resObj.wood) || 0))),
      iron: Math.max(0, Math.floor(Number((resObj && resObj.iron) || 0))),
      food: Math.max(0, Math.floor(Number((resObj && resObj.food) || 0)))
    };
    const sendTroops = {};
    let troopCnt = 0;
    if (troopsObj) {
      Object.keys(troopsObj).forEach(uId => {
        const n = Math.max(0, Math.floor(Number(troopsObj[uId]) || 0));
        if (n > 0) {
          if ((fromC.troops[uId] || 0) < n) troopCnt = -1;
          else { sendTroops[uId] = n; troopCnt += n; }
        }
      });
    }
    if (troopCnt < 0) return { ok: false, msg: '出发城兵力不足' };
    if (sendRes.wood + sendRes.iron + sendRes.food + troopCnt <= 0) return { ok: false, msg: '请输入运输资源或调动兵力' };
    if (!canAfford(fromC, sendRes)) return { ok: false, msg: '出发城资源不足' };

    spend(fromC, sendRes);
    Object.keys(sendTroops).forEach(uId => { fromC.troops[uId] -= sendTroops[uId]; });

    const postLv = fromC.buildings.post || 1;
    const travelSec = Math.max(15, Math.round(60 * Math.max(0.35, 1 - (postLv - 1) * 0.04)));
    st.transports.push({
      id: S().uid('tr'),
      fromName: fromC.name,
      toCityId: toC.id,
      toName: toC.name,
      res: sendRes,
      troops: sendTroops,
      finishAt: Date.now() + travelSec * 1000
    });
    S().addLog(`🚚 【${fromC.name}】→【${toC.name}】运输队出发（${travelSec}秒送达）`, 'info');
    S().save();
    return { ok: true, msg: `运输队已出发，${travelSec} 秒送达 ${toC.name}` };
  }

  // ===== 6. 出征刷山寨 & 攻打名城 =====

  function dispatchMarch(city, targetType, targetId, generalId, troopsObj) {
    const st = S().get();
    const rank = S().getRank();
    if (st.marches.length >= rank.maxMarches) {
      return { ok: false, msg: `当前爵位【${rank.name}】最多同时出征 ${rank.maxMarches} 队` };
    }
    const gen = st.generals.find(g => g.id === generalId);
    if (!gen || gen.status !== 'idle') return { ok: false, msg: '请选择空闲武将' };
    if (gen.stamina < 10) return { ok: false, msg: `${gen.name} 体力不足(需≥10%)` };

    let totalSent = 0;
    const cleanTroops = {};
    Object.keys(troopsObj).forEach(uId => {
      const cnt = Math.floor(Number(troopsObj[uId]) || 0);
      if (cnt > 0) {
        if ((city.troops[uId] || 0) < cnt) totalSent = -1;
        else { cleanTroops[uId] = cnt; totalSent += cnt; }
      }
    });
    if (totalSent <= 0) return { ok: false, msg: '请派遣有效兵力' };

    let dist = 10, targetName = '', isSiege = false;
    if (targetType === 'bandit') {
      const camp = D().getBanditCamp(Number(targetId));
      dist = camp.dist;
      targetName = camp.name;
    } else if (targetType === 'world_city') {
      const wc = D().WORLD_CITIES.find(c => c.id === targetId);
      if (!wc) return { ok: false, msg: '无效城池' };
      if (st.conqueredCities.includes(wc.id)) return { ok: false, msg: '已占领该城' };
      dist = wc.dist;
      targetName = wc.name;
      isSiege = true;
    }

    const power = S().calcArmyAttack(gen, cleanTroops, isSiege);
    // 现实时间轻节奏行军：30秒 ~ 4分钟
    const travelSec = Math.max(20, Math.min(240, Math.round((dist / Math.max(5, power.finalSpeed)) * 70)));

    Object.keys(cleanTroops).forEach(uId => { city.troops[uId] -= cleanTroops[uId]; });
    gen.status = 'marching';
    gen.stamina = Math.max(0, gen.stamina - 10);

    st.marches.push({
      id: S().uid('march'),
      cityId: city.id,
      generalId: gen.id,
      generalName: gen.name,
      targetType,
      targetId,
      targetName,
      troops: cleanTroops,
      phase: 'going',
      travelSec,
      finishAt: Date.now() + travelSec * 1000,
      loot: { wood: 0, iron: 0, food: 0 }
    });
    S().addLog(`🚩 【${gen.name}】率 ${totalSent} 兵攻打【${targetName}】（单程 ${travelSec}秒，总攻 ${power.totalAtk}）`, 'info');
    S().save();
    return { ok: true, msg: `大军出发攻打 ${targetName}！` };
  }

  function resolveMarchBattle(march, ts) {
    const st = S().get();
    const city = st.cities.find(c => c.id === march.cityId) || st.cities[0];
    const gen = st.generals.find(g => g.id === march.generalId);
    const isSiege = march.targetType === 'world_city';
    const enemyClass = march.targetType === 'bandit' ? D().getBanditCamp(Number(march.targetId)).enemyClass : null;
    const power = S().calcArmyAttack(gen, march.troops, isSiege, enemyClass, false);
    const pol = S().getPolicyTotals();
    const healRate = Math.min(0.85, ((city.buildings.clinic || 1) - 1) * 0.025 + (st.faction === 'wei' ? 0.10 : 0) + (pol.heal || 0) + (power.lossReduce || 0));
    const synTag = power.synergies.length ? `【${power.synergies.map(x => x.name).join('+')}】` : '';

    if (march.targetType === 'bandit') {
      const camp = D().getBanditCamp(Number(march.targetId));
      const ratio = power.totalAtk / camp.losslessAtk;
      if (ratio >= 1.0) {
        st.stats.banditsWon++;
        st.stats.banditsLossless++;
        if (camp.level > st.stats.maxBanditLv) st.stats.maxBanditLv = camp.level;
        const dropText = handleBanditRewards(march, camp, gen, 1.0 + (power.lootBonus || 0));
        S().addLog(`🏆 【无损大捷】${synTag}${march.generalName} 碾压 ${camp.name}！${dropText}`, 'good', ts);
      } else if (ratio >= 0.55) {
        const lostTotal = applyTroopLoss(march.troops, Math.min(0.55, (1 - ratio) * 0.95) * (1 - healRate));
        st.stats.banditsWon++;
        if (camp.level > st.stats.maxBanditLv) st.stats.maxBanditLv = camp.level;
        const dropText = handleBanditRewards(march, camp, gen, 0.9 + (power.lootBonus || 0));
        S().addLog(`⚔️ 【胜利】${synTag}${march.generalName} 破 ${camp.name}，阵亡 ${lostTotal} 兵。${dropText}`, 'good', ts);
      } else {
        const lostTotal = applyTroopLoss(march.troops, Math.min(0.85, 0.72 * (1 - healRate * 0.5)));
        if (gen) { gen.loyalty = Math.max(50, gen.loyalty - 3); grantExpToGeneral(gen, Math.round(camp.exp * 0.25)); }
        S().addLog(`💀 【战败】${march.generalName} 攻 ${camp.name} 失利，折损 ${lostTotal} 兵撤回`, 'danger', ts);
      }
    } else if (march.targetType === 'world_city') {
      const wc = D().WORLD_CITIES.find(c => c.id === march.targetId);
      const effectiveNeed = Math.round(wc.power * (1 + wc.wallLv * 0.04));
      const ratio = power.totalAtk / effectiveNeed;
      if (ratio >= 1.0) {
        const lostTotal = applyTroopLoss(march.troops, Math.max(0.05, 0.25 - (ratio - 1) * 0.2) * (1 - healRate));
        st.conqueredCities.push(wc.id);
        march.loot = { ...wc.reward };
        st.fame += wc.type === 'capital' ? 5000 : 800;
        st.copper += wc.type === 'capital' ? 5000 : 1200;

        const newCity = S().createCity(wc.name, wc.layout, wc.type !== 'ai_city');
        newCity.res = { wood: 2500, iron: 2500, food: 3500 };
        newCity.buildings.office = 5;
        newCity.buildings.warehouse = 5;
        st.cities.push(newCity);

        const eq = S().createEquip(wc.type === 'capital' ? 4 : 3, null, 1);
        st.equips.push(eq);
        st.items.star_gem += 2;
        st.items.rank_seal += 2;
        if (gen) grantExpToGeneral(gen, 1500);
        if (wc.type === 'capital') {
          st.stats.unified = true;
          S().addLog(`👑 【一统天下】${march.generalName} 攻克帝都【${wc.name}】！四海归心！`, 'good', ts);
        } else {
          S().addLog(`🏯 【攻城大捷】占领【${wc.name}】（阵亡 ${lostTotal} 兵），获【${eq.refine}炼${eq.name}】与印绶×2！`, 'good', ts);
        }
      } else {
        const lostTotal = applyTroopLoss(march.troops, 0.65 * (1 - healRate * 0.5));
        S().addLog(`🛡️ 攻【${wc.name}】受挫（我方 ${power.totalAtk} / 守军 ${effectiveNeed}），折损 ${lostTotal} 兵`, 'danger', ts);
      }
    }

    march.phase = 'returning';
    march.finishAt = ts + march.travelSec * 1000;
  }

  function applyTroopLoss(troopsObj, lossRate) {
    let lostTotal = 0;
    Object.keys(troopsObj).forEach(uId => {
      const cnt = troopsObj[uId] || 0;
      if (cnt <= 0) return;
      const lost = Math.min(cnt, Math.ceil(cnt * lossRate));
      troopsObj[uId] = cnt - lost;
      lostTotal += lost;
    });
    return lostTotal;
  }

  function handleBanditRewards(march, camp, gen, lootMult) {
    const st = S().get();
    let totalCarry = 0;
    Object.keys(march.troops).forEach(uId => {
      const u = D().UNITS[uId];
      if (u) totalCarry += u.carry * (march.troops[uId] || 0);
    });
    const rawTotal = camp.loot.wood + camp.loot.iron + camp.loot.food;
    const carryRatio = totalCarry > 0 ? Math.min(1, totalCarry / Math.max(1, rawTotal)) : 0.2;

    march.loot = {
      wood: Math.round(camp.loot.wood * lootMult * carryRatio),
      iron: Math.round(camp.loot.iron * lootMult * carryRatio),
      food: Math.round(camp.loot.food * lootMult * carryRatio)
    };
    st.copper += camp.copper;
    st.fame += camp.fame;

    const extras = [`木${march.loot.wood}/铁${march.loot.iron}/粮${march.loot.food}`, `🪙+${camp.copper}`, `声望+${camp.fame}`];
    if (gen) {
      const lvUp = grantExpToGeneral(gen, camp.exp);
      extras.push(`经验+${camp.exp}${lvUp > 0 ? `(升至Lv.${gen.level})` : ''}`);
    }
    if (Math.random() < camp.equipDropChance) {
      const eq = S().createEquip(1 + Math.floor(Math.random() * camp.maxEquipTier));
      st.equips.push(eq);
      extras.push(`掉【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】`);
    }
    if (Math.random() < camp.stoneDropChance) { st.items.refine_stone += 1; extras.push('炼化石×1'); }
    if (Math.random() < camp.sealDropChance) { st.items.rank_seal += 1; extras.push('印绶×1'); }
    if (Math.random() < camp.generalDropChance && st.generals.length < getMaxGenerals()) {
      const stars = Math.min(8, 2 + Math.floor(camp.level / 6));
      const newGen = S().createGeneral({ stars, growth: +(2.6 + camp.level * 0.04 + Math.random() * 0.6).toFixed(2) });
      st.generals.push(newGen);
      extras.push(`俘将【${newGen.name}★${newGen.stars}】`);
    }
    return extras.join('，');
  }

  // ===== 7. 道具使用、商店买卖、黑市限购、市场倒爷 =====

  function useItem(itemId, targetGeneralId) {
    const st = S().get();
    const city = S().getActiveCity();
    if ((st.items[itemId] || 0) <= 0) return { ok: false, msg: '道具不足' };
    const now = Date.now();

    if (itemId === 'star_gem') {
      st.items.star_gem -= 1;
      st.starBuffUntil = Math.max(now, st.starBuffUntil) + 30 * 60 * 1000;
      S().addLog('💎 开启 30 分钟【星辰祝福】！产量+25%、攻防+15%、队列+1！', 'good');
      S().save();
      return { ok: true, msg: '星辰祝福生效 30 分钟！' };
    }
    if (itemId === 'speed_15m') {
      if (city.buildQueue.length === 0 && city.trainQueue.length === 0) {
        return { ok: false, msg: '当前城池没有建造或征兵队列' };
      }
      st.items.speed_15m -= 1;
      const cutMs = 15 * 60 * 1000;
      city.buildQueue.forEach(q => { q.finishAt -= cutMs; });
      city.trainQueue.forEach(q => { q.nextTickAt -= cutMs; });
      tick();
      S().save();
      return { ok: true, msg: '⏩ 鲁班加速符生效！队列减少 15 分钟！' };
    }
    if (itemId === 'speed_1h') {
      if (city.buildQueue.length === 0 && city.trainQueue.length === 0) {
        return { ok: false, msg: '当前城池没有建造或征兵队列' };
      }
      st.items.speed_1h -= 1;
      const cutMs = 60 * 60 * 1000;
      city.buildQueue.forEach(q => { q.finishAt -= cutMs; });
      city.trainQueue.forEach(q => { q.nextTickAt -= cutMs; });
      tick();
      S().save();
      return { ok: true, msg: '⏱️ 急造令生效！所有队列立即减少 1 小时！' };
    }
    if (itemId === 'speed_instant') {
      if (city.buildQueue.length === 0) return { ok: false, msg: '当前城池没有正在升级的建筑' };
      st.items.speed_instant -= 1;
      city.buildQueue[0].finishAt = Date.now() - 1000;
      tick();
      S().save();
      return { ok: true, msg: '⚡ 神工秒建令生效！首项建筑已瞬间完工！' };
    }
    if (itemId === 'build_queue_card') {
      if ((st.extraBuildQueues || 0) >= 3) return { ok: false, msg: '已达工匠队列令上限（基础+道具最多 5 队，星辰宝石可再+1）' };
      st.items.build_queue_card -= 1;
      st.extraBuildQueues = (st.extraBuildQueues || 0) + 1;
      S().addLog(`🏗️ 使用【工匠队列令】！建筑同时施工上限永久提升至 ${getMaxBuildQueue()} 队！`, 'good');
      S().save();
      return { ok: true, msg: `🏗️ 建筑队列上限提升至 ${getMaxBuildQueue()} 队！` };
    }
    if (itemId === 'recruit_ord') {
      return refreshTavern(city, 'order');
    }
    if (itemId === 'res_pack') {
      st.items.res_pack -= 1;
      addResources(city, { wood: 1500, iron: 1500, food: 1500 });
      S().save();
      return { ok: true, msg: '📦 获得木/铁/粮各 1500' };
    }
    if (itemId === 'food_bag') {
      st.items.food_bag -= 1;
      addResources(city, { food: 3200 });
      S().save();
      return { ok: true, msg: '🌾 开启丰收军粮袋，获得粮食 3200！' };
    }
    if (itemId === 'equip_box') {
      st.items.equip_box -= 1;
      const tier = Math.random() < 0.25 ? 3 : Math.random() < 0.65 ? 2 : 1;
      const eq = S().createEquip(tier, null, Math.random() < 0.55 ? 1 : 0);
      st.equips.push(eq);
      S().addLog(`🎁 开启【神兵装备箱】，获得【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】（${eq.tier}阶）！`, 'good');
      S().save();
      return { ok: true, msg: `🎁 获得【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】！` };
    }
    if (itemId === 'heal_pill') {
      const gen = st.generals.find(g => g.id === targetGeneralId) || st.generals[0];
      if (!gen) return { ok: false, msg: '无可用武将' };
      st.items.heal_pill -= 1;
      gen.stamina = 100;
      gen.loyalty = 100;
      S().save();
      return { ok: true, msg: `💊 ${gen.name} 体力与忠诚回满 100%` };
    }
    if (itemId === 'stamina_soup') {
      st.items.stamina_soup -= 1;
      st.generals.forEach(g => { if (g.status === 'idle') g.stamina = Math.min(100, g.stamina + 50); });
      S().save();
      return { ok: true, msg: '🍵 全军空闲武将体力恢复 +50%！' };
    }
    if (itemId === 'loyalty_wine') {
      st.items.loyalty_wine -= 1;
      st.generals.forEach(g => { g.loyalty = 100; });
      S().save();
      return { ok: true, msg: '🍶 犒赏三军！麾下全部武将忠诚升至 100%！' };
    }
    if (itemId === 'peace_card') {
      st.items.peace_card -= 1;
      st.peaceUntil = Math.max(now, st.peaceUntil) + 2 * 3600 * 1000;
      const cancelled = st.incomingRaids.length;
      st.incomingRaids = [];
      S().addLog(`🕊️ 开启 2 小时【免战牌】${cancelled ? `，并劝退了 ${cancelled} 支来袭敌军` : ''}！`, 'good');
      S().save();
      return { ok: true, msg: '已开启 2 小时免战保护！' };
    }
    return { ok: false, msg: '该道具需在对应界面使用或出售' };
  }

  function buyShopItem(itemId) {
    const st = S().get();
    const tpl = D().ITEMS[itemId];
    if (!tpl) return { ok: false, msg: '商品不存在' };
    if (st.copper < tpl.buyCopper) return { ok: false, msg: `铜钱不足（需 🪙${tpl.buyCopper}）` };
    st.copper -= tpl.buyCopper;
    st.items[itemId] = (st.items[itemId] || 0) + 1;
    S().save();
    return { ok: true, msg: `购得【${tpl.name}】×1` };
  }

  function buyBlackMarket(dealId) {
    const st = S().get();
    const deal = st.blackMarket.deals.find(d => d.id === dealId);
    if (!deal || deal.stock <= 0) return { ok: false, msg: '该特惠商品已售罄' };
    if (st.copper < deal.price) return { ok: false, msg: `铜钱不足（需 🪙${deal.price}）` };
    st.copper -= deal.price;
    deal.stock -= 1;
    if (deal.equipTier) {
      const eq = S().createEquip(deal.equipTier, null, deal.equipRefine || 0);
      st.equips.push(eq);
      S().addLog(`💃 黑市抢购【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】！`, 'good');
      S().save();
      return { ok: true, msg: `购得【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】` };
    } else {
      st.items[deal.itemId] = (st.items[deal.itemId] || 0) + 1;
      S().save();
      return { ok: true, msg: `黑市抢购成功：${deal.label}` };
    }
  }

  function sellItem(itemId, toResource) {
    const st = S().get();
    const tpl = D().ITEMS[itemId];
    if (!tpl || (st.items[itemId] || 0) <= 0) return { ok: false, msg: '道具不足' };
    st.items[itemId] -= 1;
    if (toResource) {
      addResources(S().getActiveCity(), tpl.exchangeRes);
      S().save();
      return { ok: true, msg: `已换得木${tpl.exchangeRes.wood}/铁${tpl.exchangeRes.iron}/粮${tpl.exchangeRes.food}` };
    } else {
      st.copper += tpl.sellCopper;
      S().save();
      return { ok: true, msg: `卖出【${tpl.name}】得 🪙${tpl.sellCopper} 铜钱` };
    }
  }

  function sellEquip(equipId) {
    const st = S().get();
    const idx = st.equips.findIndex(e => e.id === equipId);
    if (idx === -1) return { ok: false, msg: '仅背包装备可卖出' };
    const eq = st.equips[idx];
    const gainCopper = Math.round((eq.sellCopper || 200) * (1 + eq.refine * 0.45));
    st.equips.splice(idx, 1);
    st.copper += gainCopper;
    S().save();
    return { ok: true, msg: `卖出【${eq.name}】得 🪙${gainCopper} 铜钱` };
  }

  function marketTrade(city, fromRes, toRes, amount) {
    const st = S().get();
    const amt = Math.floor(Number(amount));
    if (fromRes === toRes || amt <= 0) return { ok: false, msg: '无效交易' };
    if (city.res[fromRes] < amt) return { ok: false, msg: '资源不足' };
    const fee = Math.max(0.05, 0.18 - ((city.buildings.market || 1) - 1) * 0.01);
    const gain = Math.floor(amt * (st.marketRates[fromRes] / st.marketRates[toRes]) * (1 - fee));
    if (gain <= 0) return { ok: false, msg: '数量过小' };
    city.res[fromRes] -= amt;
    addResources(city, { [toRes]: gain });
    S().save();
    return { ok: true, msg: `兑换成功，获得 ${gain}（税率 ${Math.round(fee * 100)}%）` };
  }

  // ===== 8. NPC 互动 & 自动化世界推演 =====

  function interactNpc(npcId, action, generalId) {
    const st = S().get();
    const city = S().getActiveCity();
    const npc = D().NPC_LORDS.find(n => n.id === npcId);
    if (!npc) return { ok: false, msg: '无效 NPC' };
    const now = Date.now();
    const cdKey = `${npcId}_${action}`;
    if (now < (st.npcCooldowns[cdKey] || 0)) {
      return { ok: false, msg: `冷却中（余 ${Math.ceil((st.npcCooldowns[cdKey] - now) / 1000)} 秒）` };
    }
    const nState = st.npcState[npcId] || { relation: npc.relationInit, power: npc.initPower };

    if (action === 'gift') {
      if (st.copper < 180) return { ok: false, msg: '送礼需 🪙180 铜钱' };
      st.copper -= 180;
      nState.relation = Math.min(100, nState.relation + 15);
      st.npcCooldowns[cdKey] = now + 10 * 60 * 1000;
      S().addLog(`🎁 赠礼【${npc.name}】，好感升至 ${nState.relation}`, 'good');
      S().save();
      return { ok: true, msg: `好感 +15（当前 ${nState.relation}）` };
    }

    if (action === 'visit_exp') {
      const gen = st.generals.find(g => g.id === generalId) || st.generals[0];
      if (!gen) return { ok: false, msg: '无可用武将' };
      if (city.res.food < 180) return { ok: false, msg: '拜访需粮食 180' };
      city.res.food -= 180;
      const expGain = Math.round(200 + nState.relation * 4 + gen.level * 12);
      const lvUp = grantExpToGeneral(gen, expGain);
      nState.relation = Math.min(100, nState.relation + 5);
      st.npcCooldowns[cdKey] = now + 20 * 60 * 1000;
      S().addLog(`🧙 水镜先生指点【${gen.name}】，经验+${expGain}${lvUp ? `(升至Lv.${gen.level})` : ''}`, 'good');
      S().save();
      return { ok: true, msg: `${gen.name} 经验 +${expGain}` };
    }

    if (action === 'borrow_food') {
      if (nState.relation < 60) return { ok: false, msg: `需好感 ≥60 结盟（当前 ${nState.relation}）` };
      const gain = 2000 + nState.relation * 20;
      addResources(city, { food: gain });
      st.npcCooldowns[cdKey] = now + 60 * 60 * 1000;
      S().addLog(`🌾 盟友【刘表】借粮 ${gain} 支援【${city.name}】`, 'good');
      S().save();
      return { ok: true, msg: `成功借得粮食 ${gain}` };
    }

    if (action === 'duel') {
      const gen = st.generals.find(g => g.id === generalId && g.status === 'idle');
      if (!gen) return { ok: false, msg: '请选择空闲武将' };
      if (gen.stamina < 15) return { ok: false, msg: '体力不足(需≥15%)' };
      gen.stamina = Math.max(0, gen.stamina - 15);
      st.npcCooldowns[cdKey] = now + 20 * 60 * 1000;

      const wEff = gen.equip.weapon ? S().getEquipEffective(gen.equip.weapon).val : 0;
      const aEff = gen.equip.armor ? S().getEquipEffective(gen.equip.armor).val : 0;
      const myScore = Math.round(gen.atk * 1.2 + gen.def * 0.8 + gen.intel * 0.5 + wEff + aEff + gen.stars * 8);
      const bossScore = Math.round(140 + gen.level * 5 + Math.random() * 80);

      if (myScore >= bossScore) {
        const expGain = 350 + gen.level * 22;
        grantExpToGeneral(gen, expGain);
        st.items.refine_stone += 1;
        st.fame += 60;
        let bonus = '炼化石×1 + 声望60';
        if (Math.random() < 0.45) {
          const eq = S().createEquip(Math.min(4, 2 + Math.floor(gen.level / 25)), 'horse', 1);
          st.equips.push(eq);
          bonus += ` + 【1炼${eq.name}】`;
        }
        S().addLog(`👹 擂台单挑大胜！${gen.name} 经验+${expGain}，获 ${bonus}`, 'good');
        S().save();
        return { ok: true, msg: `单挑大胜！获 ${bonus}` };
      }
      grantExpToGeneral(gen, 120);
      S().save();
      return { ok: false, msg: `单挑惜败(${myScore} vs ${bossScore})，获经验 +120` };
    }

    if (action === 'raid_npc') {
      const gen = st.generals.find(g => g.id === generalId && g.status === 'idle');
      if (!gen) return { ok: false, msg: '请选择空闲武将' };
      const power = S().calcArmyAttack(gen, city.troops, false);
      if (power.totalCount <= 0) return { ok: false, msg: '城中无兵' };
      st.npcCooldowns[cdKey] = now + 30 * 60 * 1000;
      const need = Math.round(nState.power * 0.85);
      if (power.totalAtk >= need) {
        const gain = { wood: Math.round(need * 0.65), iron: Math.round(need * 0.6), food: Math.round(need * 1.0) };
        addResources(city, gain);
        st.copper += 260;
        st.fame += 80;
        nState.relation = Math.max(-100, nState.relation - 15);
        nState.power = Math.max(600, Math.round(nState.power * 0.85));
        S().addLog(`⚔️ 突袭【${npc.name}】大捷！掠木${gain.wood}/铁${gain.iron}/粮${gain.food} + 🪙260 + 声望80`, 'good');
        S().save();
        return { ok: true, msg: '突袭大捷！满载而归' };
      }
      const lost = applyTroopLoss(city.troops, 0.15);
      S().save();
      return { ok: false, msg: `突袭受挫(需总攻 ${need})，折损 ${lost} 兵` };
    }
    return { ok: false, msg: '未知操作' };
  }

  function runNpcAutomation(now) {
    const st = S().get();
    const npcs = D().NPC_LORDS;
    // 1. 所有 NPC 诸侯自动成长兵力
    npcs.forEach(n => {
      const ns = st.npcState[n.id];
      if (ns) ns.power = Math.min(80000, Math.round(ns.power * 1.03 + 35));
    });

    const roll = Math.random();
    if (roll < 0.35 && now > st.peaceUntil && st.incomingRaids.length === 0) {
      // 敌对 NPC 发兵预警（提前 15 分钟倒计时！）
      const hostile = npcs.filter(n => (st.npcState[n.id]?.relation || 0) < 0);
      const attacker = hostile[Math.floor(Math.random() * hostile.length)] || npcs[4];
      const targetCity = st.cities[Math.floor(Math.random() * st.cities.length)];
      const raidPower = Math.round(400 + S().getTotalPop() * 14 + st.stats.maxBanditLv * 110);
      st.incomingRaids.push({
        id: S().uid('raid'),
        npcName: attacker.name,
        cityId: targetCity.id,
        cityName: targetCity.name,
        power: raidPower,
        arriveAt: now + 15 * 60 * 1000
      });
      S().addLog(`🚨 【军情急报】${attacker.name} 发兵（战力 ${raidPower}）直扑【${targetCity.name}】，15 分钟后抵达！可调兵、升墙或开免战牌！`, 'danger', now);
    } else if (roll < 0.65) {
      // NPC 互相攻伐天下播报
      const a = npcs[Math.floor(Math.random() * npcs.length)];
      const b = npcs[Math.floor(Math.random() * npcs.length)];
      if (a.id !== b.id) {
        S().addLog(`📢 【天下大势】${a.name} 率军突袭 ${b.name} 边境粮仓，双方激战百余合！`, 'info', now);
      }
    } else {
      // 友善 NPC 主动送礼援助
      const friendly = npcs.filter(n => (st.npcState[n.id]?.relation || 0) >= 40);
      if (friendly.length > 0) {
        const ally = friendly[Math.floor(Math.random() * friendly.length)];
        st.copper += 150;
        addResources(st.cities[0], { food: 400 });
        S().addLog(`💌 【盟友来信】${ally.name} 遣使送来 🪙150 铜钱与 🌾400 军粮以示友好！`, 'good', now);
      }
    }
  }

  function resolveIncomingRaid(raid, ts) {
    const st = S().get();
    const city = st.cities.find(c => c.id === raid.cityId) || st.cities[0];
    const cityDef = S().calcCityDefense(city);
    if (cityDef >= raid.power) {
      const bonus = Math.round(raid.power * 0.25);
      addResources(city, { wood: bonus, iron: bonus, food: bonus });
      st.fame += 60;
      S().addLog(`🛡️ 【守城大捷】击退 ${raid.npcName} 来袭（守城力 ${cityDef} ≥ ${raid.power}），缴获木铁粮各 ${bonus} + 声望60！`, 'good', ts);
    } else {
      const cellar = S().getCellarCap(city);
      const sw = Math.max(0, Math.round((city.res.wood - cellar) * 0.22));
      const si = Math.max(0, Math.round((city.res.iron - cellar) * 0.22));
      const sf = Math.max(0, Math.round((city.res.food - cellar) * 0.22));
      city.res.wood -= sw; city.res.iron -= si; city.res.food -= sf;
      S().addLog(`🔥 【敌军掠夺】${raid.npcName} 突袭【${city.name}】！地窖保底各 ${cellar}，损失木${sw}/铁${si}/粮${sf}`, 'danger', ts);
    }
  }

  function resolveRandomEvent(choiceKey) {
    const st = S().get();
    const city = S().getActiveCity();
    const ev = D().RANDOM_EVENTS.find(e => e.id === st.activeEvent);
    if (!ev) { st.activeEvent = null; return { ok: false, msg: '事件已结束' }; }
    const ch = choiceKey === 'A' ? ev.choiceA : ev.choiceB;
    if (ch.cost && !canAfford(city, ch.cost)) return { ok: false, msg: '资源不足' };
    if (ch.cost) spend(city, ch.cost);
    const r = ch.reward || {};
    if (r.res) addResources(city, r.res);
    if (r.copper) st.copper += r.copper;
    if (r.fame) st.fame += r.fame;
    if (r.items) Object.keys(r.items).forEach(k => { st.items[k] = (st.items[k] || 0) + r.items[k]; });
    if (r.troops) Object.keys(r.troops).forEach(u => { city.troops[u] = (city.troops[u] || 0) + r.troops[u]; });
    if (r.healAll) st.generals.forEach(g => { g.stamina = 100; g.loyalty = 100; });
    if (r.equip) st.equips.push(S().createEquip(r.equip.tier, null, r.equip.refine));
    st.activeEvent = null;
    S().addLog(`✨ 奇遇【${ev.title}】：${ch.label}`, 'good');
    S().save();
    return { ok: true, msg: '奇遇奖励已领取！' };
  }

  function claimQuest(questId) {
    const st = S().get();
    if (st.claimedQuests.includes(questId)) return { ok: false, msg: '已领取' };
    const q = D().QUESTS.find(x => x.id === questId);
    if (!q || !q.check(st, S())) return { ok: false, msg: '未达成条件' };
    st.claimedQuests.push(questId);
    if (q.reward.copper) st.copper += q.reward.copper;
    if (q.reward.res) addResources(S().getActiveCity(), q.reward.res);
    if (q.reward.items) Object.keys(q.reward.items).forEach(k => { st.items[k] = (st.items[k] || 0) + q.reward.items[k]; });
    S().addLog(`🎁 领取发展基金【${q.title}】奖励！`, 'good');
    S().save();
    return { ok: true, msg: `领取【${q.title}】成功！` };
  }

  // ===== 9. 现实时间主循环 & 完整离线补算 =====

  function tick() {
    const st = S().get();
    if (!st) return;
    const now = Date.now();
    const dtSec = Math.max(0, Math.min(72 * 3600, (now - (st.lastRealTickAt || now)) / 1000));
    if (dtSec <= 0) return;
    st.lastRealTickAt = now;
    const hours = dtSec / 3600;

    // 1. 城池资源产出 + 铜钱税收 + 建造 + 征兵
    st.cities.forEach(city => {
      const prod = S().getCityProduction(city);
      const cap = S().getWarehouseCap(city);
      city.res.wood = Math.min(cap, city.res.wood + prod.wood * hours);
      city.res.iron = Math.min(cap, city.res.iron + prod.iron * hours);
      city.res.food = Math.min(cap, city.res.food + prod.foodNet * hours);
      st.copper += prod.copperPerHour * hours;

      if (city.res.food < 0) {
        city.res.food = 0;
      }

      for (let i = city.buildQueue.length - 1; i >= 0; i--) {
        const q = city.buildQueue[i];
        if (now >= q.finishAt) {
          if (q.targetType === 'field') city.fields[q.key].level = q.toLevel;
          else city.buildings[q.key] = q.toLevel;
          st.fame += 12 * q.toLevel;
          S().addLog(`🏗️ 【${city.name}】${q.name} 完工（声望+${12 * q.toLevel}）`, 'info', q.finishAt);
          city.buildQueue.splice(i, 1);
        }
      }

      if (city.trainQueue.length > 0) {
        const q = city.trainQueue[0];
        while (q.remaining > 0 && now >= q.nextTickAt) {
          city.troops[q.unitId] = (city.troops[q.unitId] || 0) + 1;
          q.remaining -= 1;
          q.nextTickAt += q.secPerUnit * 1000;
        }
        if (q.remaining <= 0) {
          city.trainQueue.shift();
          if (city.trainQueue.length > 0) {
            city.trainQueue[0].nextTickAt = now + city.trainQueue[0].secPerUnit * 1000;
          }
        }
      }
    });

    // 2. 武将体力恢复（受医舍等级加成）
    const maxClinic = Math.max(...st.cities.map(c => c.buildings.clinic || 1));
    const stamPerSec = 0.015 + maxClinic * 0.004;
    st.generals.forEach(g => {
      if (g.status === 'idle' && g.stamina < 100) {
        g.stamina = Math.min(100, g.stamina + stamPerSec * dtSec);
      }
    });

    // 3. 出征与返程（支持离线时直接完成往返！）
    for (let i = st.marches.length - 1; i >= 0; i--) {
      const m = st.marches[i];
      if (m.phase === 'going' && now >= m.finishAt) {
        resolveMarchBattle(m, m.finishAt);
      }
      if (m.phase === 'returning' && now >= m.finishAt) {
        const home = st.cities.find(c => c.id === m.cityId) || st.cities[0];
        Object.keys(m.troops).forEach(uId => { home.troops[uId] = (home.troops[uId] || 0) + (m.troops[uId] || 0); });
        addResources(home, m.loot);
        const gen = st.generals.find(g => g.id === m.generalId);
        if (gen) gen.status = 'idle';
        st.marches.splice(i, 1);
      }
    }

    // 4. 多城间运输队到达
    for (let i = st.transports.length - 1; i >= 0; i--) {
      const t = st.transports[i];
      if (now >= t.finishAt) {
        const dest = st.cities.find(c => c.id === t.toCityId);
        if (dest) {
          addResources(dest, t.res);
          Object.keys(t.troops || {}).forEach(uId => {
            dest.troops[uId] = (dest.troops[uId] || 0) + t.troops[uId];
          });
          S().addLog(`🚚 【${t.fromName}】物资/援军已安全抵达【${dest.name}】！`, 'good', t.finishAt);
        }
        st.transports.splice(i, 1);
      }
    }

    // 5. 敌对 NPC 来袭倒计时结算
    for (let i = st.incomingRaids.length - 1; i >= 0; i--) {
      const r = st.incomingRaids[i];
      if (now >= r.arriveAt) {
        resolveIncomingRaid(r, r.arriveAt);
        st.incomingRaids.splice(i, 1);
      }
    }

    // 6. 定时自动刷新：茅庐(2h)、甄氏黑市(4h)、NPC自动推演(15m)、奇遇事件(20m)
    if (now >= st.tavernNextRefreshAt) {
      refreshTavern(st.cities[0], 'auto');
    }
    if (now >= st.blackMarket.refreshAt) {
      st.blackMarket = S().generateBlackMarket(now);
    }
    if (now >= st.nextNpcAutoAt) {
      runNpcAutomation(now);
      st.nextNpcAutoAt = now + (12 + Math.floor(Math.random() * 10)) * 60 * 1000;
    }
    if (!st.activeEvent && now >= st.nextEventAt) {
      const pool = D().RANDOM_EVENTS;
      st.activeEvent = pool[Math.floor(Math.random() * pool.length)].id;
      st.nextEventAt = now + (18 + Math.floor(Math.random() * 15)) * 60 * 1000;
    }
  }

  // 放弃城市 -> 自动转化为大地图上的 NPC 城市！
  async function abandonCity(cityId) {
    const st = S().get();
    if (st.cities.length <= 1) return { ok: false, msg: '至少须保留 1 座主城，不可全部放弃' };
    const idx = st.cities.findIndex(c => c.id === cityId);
    if (idx === -1) return { ok: false, msg: '城池不存在' };
    const city = st.cities[idx];
    const tileId = city.mapTileId;
    const defPower = Math.max(1500, S().calcCityDefense(city));

    st.cities.splice(idx, 1);
    if (st.activeCityId === cityId) st.activeCityId = st.cities[0].id;

    // 同步至 Turso 20x20 共享地图，自动变为 NPC 城市！
    if (tileId != null && window.FM.CLOUD && window.FM.CLOUD.updateMapTile) {
      await window.FM.CLOUD.updateMapTile(tileId, {
        tile_type: 'town',
        sub_type: city.isFamous ? 'famous' : 'village',
        name: city.name + '(NPC)',
        owner_account: '',
        owner_name: 'NPC守军',
        faction: 'npc',
        defense: defPower
      });
    }
    S().addLog(`🏳️ 已放弃【${city.name}】，该城已自动转化为大地图 NPC 城市（释放 1 个爵位城池名额）！`, 'warn');
    S().save();
    return { ok: true, msg: `已放弃【${city.name}】，该城已变为 NPC 城市` };
  }

  // 20x20 共享大地图地块互动：空地建城 / 占领资源地 / 攻占村镇或玩家城池
  async function interactMapTile(tile, action, generalId, layoutType) {
    const st = S().get();
    const city = S().getActiveCity();
    const rank = S().getRank();
    const C = window.FM.CLOUD;
    const creds = C && C.getCreds ? C.getCreds() : null;
    const myAcc = creds ? creds.account : 'local';

    if (action === 'build_on_empty') {
      if (tile.tile_type !== 'empty') return { ok: false, msg: '仅空白建城地可开荒建城' };
      if (st.cities.length >= rank.maxCities) {
        return { ok: false, msg: `当前爵位【${rank.name}】城池已达上限(${rank.maxCities})！请先晋升爵位或放弃旧城` };
      }
      const cost = { wood: 1600, iron: 1400, food: 1800 };
      if (!canAfford(city, cost)) return { ok: false, msg: '开荒建城需木1600/铁1400/粮1800' };
      const layoutStr = layoutType || tile.layout || '1-1-12';
      const parts = layoutStr.split('-').map(Number);
      const layout = { wood: parts[0] || 1, iron: parts[1] || 1, food: parts[2] || 12 };
      spend(city, cost);
      const newName = `${st.lordName}城(${tile.x},${tile.y})`;
      const newCity = S().createCity(newName, layout, false, tile.id);
      st.cities.push(newCity);
      st.fame += 120;
      if (C && C.updateMapTile) {
        await C.updateMapTile(tile.id, {
          tile_type: 'player_city',
          sub_type: 'sub',
          name: newName,
          level: 1,
          owner_account: myAcc,
          owner_name: st.lordName,
          faction: st.faction,
          defense: 1200,
          layout: layoutStr
        });
      }
      S().addLog(`🏗️ 在大地图 (${tile.x},${tile.y}) 成功建城【${newName}】（${layoutStr}）！`, 'good');
      S().save();
      return { ok: true, msg: `成功在 (${tile.x},${tile.y}) 建立新城！` };
    }

    if (action === 'attack_tile') {
      const gen = st.generals.find(g => g.id === generalId && g.status === 'idle');
      if (!gen) return { ok: false, msg: '请选择空闲武将带兵出战' };
      if (gen.stamina < 10) return { ok: false, msg: '武将能量值(体力)不足 10%' };
      const isSiege = tile.tile_type === 'town' || tile.tile_type === 'player_city';
      // 检测 20x20 地图是否与我方领地上下左右接壤（《九万亩》连地加成！）
      const allTiles = (C && C.getCachedMap) ? C.getCachedMap() : [];
      const isBorder = allTiles.some(nt =>
        nt.owner_account && nt.owner_account === myAcc &&
        (Math.abs(nt.x - tile.x) + Math.abs(nt.y - tile.y) === 1)
      );
      const tileClasses = ['步兵', '骑兵', '弓弩', '枪兵', '盾兵'];
      const enemyClass = tileClasses[tile.id % tileClasses.length];
      const power = S().calcArmyAttack(gen, city.troops, isSiege, enemyClass, isBorder);
      if (power.totalCount <= 0) return { ok: false, msg: '当前城池无可用士兵' };

      gen.stamina = Math.max(0, gen.stamina - 10);
      const def = Math.max(200, Number(tile.defense) || 500);
      const ratio = power.totalAtk / def;
      const pol = S().getPolicyTotals();
      const healRate = Math.min(0.85, ((city.buildings.clinic || 1) - 1) * 0.025 + (st.faction === 'wei' ? 0.10 : 0) + (pol.heal || 0) + (power.lossReduce || 0));

      if (ratio >= 1.0) {
        const rawLoss = isSiege ? Math.max(0.05, 0.25 - (ratio - 1) * 0.2) : 0;
        const lost = rawLoss > 0 ? applyTroopLoss(city.troops, rawLoss * (1 - healRate)) : 0;
        const lootRes = { wood: Math.round(def * 0.5), iron: Math.round(def * 0.45), food: Math.round(def * 0.65) };
        addResources(city, lootRes);
        st.copper += Math.round(80 + tile.level * 25);
        st.fame += Math.round(30 + tile.level * 15);
        grantExpToGeneral(gen, Math.round(120 + tile.level * 45));

        if (tile.tile_type === 'resource') {
          if (!st.ownedWilds.includes(tile.id)) {
            if (st.ownedWilds.length >= S().getMaxWilds()) {
              S().addLog(`⚔️ 击破 (${tile.x},${tile.y})【${tile.name}】！因领地已达上限(${S().getMaxWilds()})，改为掠夺资源（可放弃低级地换高级地）！`, 'warn');
              S().save();
              return { ok: true, msg: `领地已达上限(${S().getMaxWilds()})，已掠夺资源！可放弃低级地再占` };
            }
            st.ownedWilds.push(tile.id);
          }
          st.ownedWildMeta[tile.id] = { subType: tile.sub_type, level: tile.level };
          addDailyActivity(20);
          if (C && C.updateMapTile) {
            await C.updateMapTile(tile.id, { owner_account: myAcc, owner_name: st.lordName, faction: st.faction });
          }
          S().addLog(`🚩 占领 (${tile.x},${tile.y})【${tile.name}】！产量暴涨！掠木${lootRes.wood}/铁${lootRes.iron}/粮${lootRes.food}`, 'good');
          S().save();
          return { ok: true, msg: `占领成功【${tile.name}】！` };
        }

        // 攻下村镇 / 玩家城池：若未达爵位上限则收编为己城！
        if (st.cities.length < rank.maxCities) {
          const parts = (tile.layout || '4-4-6').split('-').map(Number);
          const layout = { wood: parts[0] || 4, iron: parts[1] || 4, food: parts[2] || 6 };
          const newCity = S().createCity(tile.name.replace('(NPC)', ''), layout, tile.sub_type === 'famous', tile.id);
          st.cities.push(newCity);
          if (C && C.updateMapTile) {
            await C.updateMapTile(tile.id, {
              tile_type: 'player_city',
              owner_account: myAcc,
              owner_name: st.lordName,
              faction: st.faction,
              defense: Math.max(1500, Math.round(def * 0.6))
            });
          }
          S().addLog(`🏯 攻占 (${tile.x},${tile.y})【${tile.name}】并纳入版图（阵亡 ${lost} 兵）！`, 'good');
          S().save();
          return { ok: true, msg: `攻城大捷！【${tile.name}】已收入版图！` };
        } else {
          S().addLog(`⚔️ 攻破 (${tile.x},${tile.y})【${tile.name}】（阵亡 ${lost} 兵）！因爵位城池已满(${rank.maxCities})，改为全额掠夺资源！`, 'warn');
          S().save();
          return { ok: true, msg: `攻破成功！爵位城池已满，已全额掠夺（可在多城页放弃旧城后再占）` };
        }
      } else {
        const lost = applyTroopLoss(city.troops, (isSiege ? 0.65 : 0.45) * (1 - healRate * 0.5));
        S().addLog(`💀 攻打 (${tile.x},${tile.y})【${tile.name}】失利（总攻 ${power.totalAtk} < 守力 ${def}），折损 ${lost} 兵！`, 'danger');
        S().save();
        return { ok: false, msg: `攻打失利（总攻 ${power.totalAtk} < 守力 ${def}），折损 ${lost} 兵` };
      }
    }
    return { ok: false, msg: '无效地图操作' };
  }

  // ===== 10. 新手大礼包、官府每级成长礼包、九万亩国策三选一、装备词条重铸 =====

  function claimNewbieGift() {
    const st = S().get();
    if (st.newbieGiftClaimed) return { ok: false, msg: '新手大礼包已领取过' };
    const g = D().NEWBIE_GIFT;
    const city = S().getActiveCity();
    st.newbieGiftClaimed = true;
    addResources(city, g.res);
    st.copper += g.copper;
    Object.keys(g.troops).forEach(u => { city.troops[u] = (city.troops[u] || 0) + g.troops[u]; });
    Object.keys(g.items).forEach(k => { st.items[k] = (st.items[k] || 0) + g.items[k]; });
    const eq = S().createEquip(g.equip.tier, g.equip.slot, g.equip.refine, 'pierce');
    st.equips.push(eq);
    S().addLog(`🎁 领取【${g.title}】！获剑盾+丹阳兵、初炼破甲神兵与海量军资！`, 'good');
    S().save();
    return { ok: true, msg: '🎁 新手豪华大礼包领取成功！战力暴涨！' };
  }

  function getClaimableOfficeGifts() {
    const st = S().get();
    if (!st) return [];
    const maxOffice = Math.max(...st.cities.map(c => c.buildings.office || 1));
    const list = [];
    for (let lv = 2; lv <= maxOffice; lv++) {
      if (!st.claimedOfficeGifts.includes(lv)) list.push(D().getOfficeGift(lv));
    }
    return list;
  }

  function claimOfficeGift(lv) {
    const st = S().get();
    const maxOffice = Math.max(...st.cities.map(c => c.buildings.office || 1));
    if (lv < 2 || lv > maxOffice) return { ok: false, msg: `官府需先达到 Lv.${lv}` };
    if (st.claimedOfficeGifts.includes(lv)) return { ok: false, msg: `官府 Lv.${lv} 礼包已领取` };
    const gift = D().getOfficeGift(lv);
    const city = S().getActiveCity();
    st.claimedOfficeGifts.push(lv);
    addResources(city, gift.res);
    st.copper += gift.copper;
    Object.keys(gift.items).forEach(k => { st.items[k] = (st.items[k] || 0) + gift.items[k]; });
    S().addLog(`🏛️ 领取【${gift.title}】：三资源+${gift.res.wood}、🪙+${gift.copper}及大量珍稀道具！`, 'good');
    S().save();
    return { ok: true, msg: `🏛️ 已领取官府 Lv.${lv} 成长大礼包！` };
  }

  function rollPolicyChoices() {
    const st = S().get();
    const slots = S().getMaxPolicySlots();
    if (st.policies.length >= slots) return { ok: false, msg: `当前国策槽已满（${st.policies.length}/${slots}，每升3级官府+1槽）` };
    const avail = D().POLICIES.filter(p => !st.policies.includes(p.id));
    const shuffled = avail.sort(() => Math.random() - 0.5).slice(0, 3);
    st.policyChoices = shuffled.map(p => p.id);
    S().save();
    return { ok: true, choices: shuffled };
  }

  function choosePolicy(policyId) {
    const st = S().get();
    const slots = S().getMaxPolicySlots();
    if (st.policies.length >= slots) return { ok: false, msg: '国策槽已满' };
    if (st.policies.includes(policyId)) return { ok: false, msg: '已激活该国策' };
    const p = D().POLICIES.find(x => x.id === policyId);
    if (!p) return { ok: false, msg: '无效国策' };
    st.policies.push(policyId);
    st.policyChoices = null;
    S().addLog(`📜 颁布大国策【${p.icon}${p.name}】：${p.desc}`, 'good');
    S().save();
    return { ok: true, msg: `📜 已激活国策【${p.name}】！` };
  }

  function rerollEquipAffix(equipId) {
    const st = S().get();
    const eq = findEquipAnywhere(equipId);
    if (!eq) return { ok: false, msg: '未找到装备' };
    if ((st.items.refine_stone || 0) < 1) return { ok: false, msg: '重铸词条需消耗 1 颗炼化石' };
    st.items.refine_stone -= 1;
    const pool = D().EQUIP_AFFIXES.filter(a => a.id !== eq.affix);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    eq.affix = pick.id;
    S().addLog(`✨ 词条重铸！【${eq.name}】获得【${pick.name}】(${pick.desc})！`, 'good');
    S().save();
    return { ok: true, msg: `重铸成功！获得词条【${pick.name}】(${pick.desc})` };
  }

  // ===== 11. 每日活跃、主线一条龙、7日签到、点将台抽卡保底、铜雀台红颜、过关斩将、世界BOSS、可视化战棋脚本 =====

  function ensureDailyReset() {
    const st = S().get();
    const today = S().getTodayStr();
    if (st.dailyDate !== today) {
      st.dailyDate = today;
      st.dailyActivity = 0;
      st.claimedDailyChests = [];
      st.bossHitsDate = today;
      st.bossHitsToday = 0;
    }
  }

  function addDailyActivity(pts) {
    ensureDailyReset();
    const st = S().get();
    st.dailyActivity = Math.min(120, (st.dailyActivity || 0) + pts);
  }

  function claimDailyChest(pts) {
    ensureDailyReset();
    const st = S().get();
    const ch = window.FM.EXT.DAILY_CHESTS.find(x => x.pts === pts);
    if (!ch) return { ok: false, msg: '无效宝箱' };
    if (st.dailyActivity < pts) return { ok: false, msg: `今日活跃度需达 ${pts}（当前 ${st.dailyActivity}）` };
    if (st.claimedDailyChests.includes(pts)) return { ok: false, msg: '今日已领取该宝箱' };
    st.claimedDailyChests.push(pts);
    if (ch.reward.copper) st.copper += ch.reward.copper;
    if (ch.reward.items) Object.keys(ch.reward.items).forEach(k => { st.items[k] = (st.items[k] || 0) + ch.reward.items[k]; });
    S().save();
    return { ok: true, msg: `🎁 领取今日【${ch.label}】活跃宝箱成功！` };
  }

  function claimCampMeal() {
    const st = S().get();
    const today = S().getTodayStr();
    const h = new Date().getHours();
    let meal = null;
    if (h >= 11 && h < 15 && st.mealLunchDate !== today) meal = 'lunch';
    else if (h >= 17 && h < 23 && st.mealDinnerDate !== today) meal = 'dinner';
    if (!meal) return { ok: false, msg: '午宴(11-15点) / 晚宴(17-23点) 暂未到点或今日已领' };
    if (meal === 'lunch') st.mealLunchDate = today;
    else st.mealDinnerDate = today;
    st.generals.forEach(g => { if (g.status === 'idle') g.stamina = Math.min(100, g.stamina + 50); });
    addResources(S().getActiveCity(), { food: 1200 });
    addDailyActivity(15);
    S().save();
    return { ok: true, msg: `🍖 军营${meal === 'lunch' ? '午宴' : '晚宴'}开席！全军能量 +50%、军粮 +1200！` };
  }

  function claimStoryStep() {
    const st = S().get();
    const step = window.FM.EXT.MAIN_STORY[st.storyStep || 0];
    if (!step) return { ok: false, msg: '全部主线任务已完成！' };
    if (!step.check(st, S())) return { ok: false, msg: `尚未达成：${step.title}` };
    st.storyStep = (st.storyStep || 0) + 1;
    if (step.reward.copper) st.copper += step.reward.copper;
    if (step.reward.items) Object.keys(step.reward.items).forEach(k => { st.items[k] = (st.items[k] || 0) + step.reward.items[k]; });
    addDailyActivity(15);
    S().addLog(`📌 主线完成【${step.title}】！获 ${step.rewTxt}`, 'good');
    S().save();
    return { ok: true, msg: `🎉 主线完成！获得 ${step.rewTxt}` };
  }

  function claim7DaySignin() {
    const st = S().get();
    const today = S().getTodayStr();
    if (st.lastSigninDate === today) return { ok: false, msg: '今日已完成登基签到，明日再来！' };
    if (st.signinDays >= 7) return { ok: false, msg: '7 日登基大礼已全部领完！' };
    const dayObj = window.FM.EXT.SIGNIN_7DAY[st.signinDays];
    st.signinDays += 1;
    st.lastSigninDate = today;
    const r = dayObj.reward;
    if (r.copper) st.copper += r.copper;
    if (r.res) addResources(S().getActiveCity(), r.res);
    if (r.items) Object.keys(r.items).forEach(k => { st.items[k] = (st.items[k] || 0) + r.items[k]; });
    if (r.equip) st.equips.push(S().createEquip(r.equip.tier, r.equip.slot, r.equip.refine, r.equip.affix));
    if (r.famous) {
      const tpl = D().FAMOUS_GENERALS.find(x => x.name === r.famous);
      if (tpl) st.generals.unshift(S().createGeneral(tpl));
    }
    addDailyActivity(20);
    S().addLog(`📅 完成【${dayObj.title}】：${dayObj.desc}`, 'good');
    S().save();
    return { ok: true, msg: `📅 签到成功！获得 ${dayObj.desc}` };
  }

  // 点将台抽卡（每日免费1抽 + 单抽/十连 + 10抽必出紫/橙绝世名将保底！）
  function gachaDraw(mode) {
    const st = S().get();
    const today = S().getTodayStr();
    const count = mode === 'ten' ? 10 : 1;

    if (mode === 'free') {
      if (st.freeGachaDate === today) return { ok: false, msg: '今日免费抽将已用完，明日 00:00 刷新' };
      st.freeGachaDate = today;
    } else if (mode === 'order') {
      if ((st.items.recruit_ord || 0) < 1) return { ok: false, msg: '招贤榜不足' };
      st.items.recruit_ord -= 1;
    } else if (mode === 'single') {
      if (st.copper < 300) return { ok: false, msg: '需 🪙300 铜钱' };
      st.copper -= 300;
    } else if (mode === 'ten') {
      if (st.copper < 2700) return { ok: false, msg: '十连抽需 🪙2700 铜钱（9折保底紫/橙！）' };
      st.copper -= 2700;
    }

    const pulled = [];
    const ownedNames = new Set(st.generals.map(g => g.name));
    const maxG = getMaxGenerals();
    let refunded = 0;

    for (let i = 0; i < count; i++) {
      st.gachaPity = (st.gachaPity || 0) + 1;
      const hitPity = st.gachaPity >= 10;
      const roll = Math.random();
      let gen;
      if (hitPity || roll < 0.14) {
        st.gachaPity = 0;
        const availFamous = D().FAMOUS_GENERALS.filter(fg => !ownedNames.has(fg.name));
        if (availFamous.length > 0 && (hitPity || Math.random() < 0.65)) {
          const pick = availFamous[Math.floor(Math.random() * availFamous.length)];
          gen = S().createGeneral(pick);
          ownedNames.add(gen.name);
        } else {
          gen = S().createGeneral({ stars: 7 + Math.floor(Math.random() * 3), growth: +(4.1 + Math.random() * 0.7).toFixed(2), title: '绝世猛将' });
        }
        // 抽到绝世名将自动发全服喜报！
        if (gen.stars >= 8 && window.FM.CLOUD && window.FM.CLOUD.sendGlobalChat) {
          window.FM.CLOUD.sendGlobalChat(st.lordName, st.faction, `🎉 欧皇降世！主公【${st.lordName}】在点将台喜获绝世名将【${gen.name} ★${gen.stars}】！`, 'announce');
        }
      } else if (roll < 0.45) {
        gen = S().createGeneral({ stars: 5 + Math.floor(Math.random() * 2), growth: +(3.3 + Math.random() * 0.7).toFixed(2) });
      } else {
        gen = S().createGeneral({ stars: 2 + Math.floor(Math.random() * 3), growth: +(2.4 + Math.random() * 0.8).toFixed(2) });
      }

      if (st.generals.length < maxG) {
        st.generals.push(gen);
        pulled.push({ gen, kept: true });
      } else {
        // 武将槽满自动折算成炼化石/铜钱，绝不浪费！
        st.copper += 120 * gen.stars;
        if (gen.stars >= 7) st.items.refine_stone += 2;
        refunded++;
        pulled.push({ gen, kept: false });
      }
    }

    st.stats.gachaDraws = (st.stats.gachaDraws || 0) + count;
    addDailyActivity(15);
    S().save();
    return { ok: true, msg: `点将完成！共寻访 ${count} 名将领${refunded ? `（${refunded}名槽满已折现铜钱）` : ''}`, pulled };
  }

  // 铜雀台红颜互动（约会 / 赏赐金钗 / 每日烛影留宿双修BUFF）
  function interactBeauty(beautyId, mode) {
    const st = S().get();
    const tpl = window.FM.EXT.BEAUTIES.find(b => b.id === beautyId);
    if (!tpl) return { ok: false, msg: '无效红颜' };
    if ((st.rankLv || 0) < tpl.unlockRank) {
      return { ok: false, msg: `需爵位达到【${D().RANKS[tpl.unlockRank].name}】方可迎【${tpl.name}】入铜雀台！` };
    }
    if (!st.beauties[beautyId]) st.beauties[beautyId] = { lv: 1, exp: 0, lastDateAt: 0 };
    const bState = st.beauties[beautyId];
    const now = Date.now();
    const today = S().getTodayStr();

    let expAdd = 0;
    let extraTxt = '';
    if (mode === 'date') {
      if (now < (bState.lastDateAt || 0) + 15 * 60 * 1000) {
        const rem = Math.ceil((bState.lastDateAt + 15 * 60 * 1000 - now) / 1000);
        return { ok: false, msg: `${tpl.name}正在梳妆更衣，请 ${rem} 秒后再来约会` };
      }
      bState.lastDateAt = now;
      expAdd = 35;
      st.stats.beautyDates = (st.stats.beautyDates || 0) + 1;
      addDailyActivity(15);
    } else if (mode === 'gift') {
      if (st.copper < 300) return { ok: false, msg: '赏赐金钗胭脂需 🪙300 铜钱' };
      st.copper -= 300;
      expAdd = 75;
      st.stats.beautyDates = (st.stats.beautyDates || 0) + 1;
      addDailyActivity(10);
    } else if (mode === 'night') {
      if (st.beautyNightDate === today) return { ok: false, msg: '今日已在铜雀台留宿过啦，明晚再来温存~' };
      st.beautyNightDate = today;
      st.beautyBuffUntil = now + 60 * 60 * 1000; // 1 小时【红颜倾城】全战力+12%
      st.generals.forEach(g => { if (g.status === 'idle') { g.stamina = 100; g.loyalty = 100; } });
      st.items.refine_stone += 1;
      expAdd = 100;
      extraTxt = '全军能量回满 + 1小时【红颜倾城】攻+12% + 佳人赠炼化石×1！';
      addDailyActivity(20);
    }

    bState.exp += expAdd;
    let lvUp = false;
    while (bState.lv < 10) {
      const need = bState.lv * 100;
      if (bState.exp < need) break;
      bState.exp -= need;
      bState.lv += 1;
      lvUp = true;
    }
    const quote = tpl.quotes[Math.floor(Math.random() * tpl.quotes.length)];
    S().save();
    return {
      ok: true,
      quote,
      lvUp,
      beauty: tpl,
      bState,
      msg: `${tpl.name} 亲密度 +${expAdd}${lvUp ? `（升至 Lv.${bState.lv} · ${window.FM.EXT.getIntimacyTitle(bState.lv)}！）` : ''}${extraTxt ? ' ' + extraTxt : ''}`
    };
  }

  // 可视化 5 回合战棋动画脚本生成器
  function simulateBattleTheater(gen, troops, enemyName, enemyClass, enemyPower, isSiege) {
    const p = S().calcArmyAttack(gen, troops, isSiege, enemyClass, false);
    const skill = window.FM.EXT.getGeneralSkill(gen);
    const myHpMax = Math.max(1000, p.totalAtk * 2);
    const enHpMax = Math.max(1000, enemyPower * 2);
    let myHp = myHpMax, enHp = enHpMax;
    const rounds = [];

    for (let r = 1; r <= 5; r++) {
      let myDmg = Math.round((p.totalAtk / 2.2) * (0.9 + Math.random() * 0.25));
      let eventTxt = '';
      if (r === 1 && p.synergies.length) {
        eventTxt = `✨ 触发羁绊【${p.synergies[0].name}】！`;
      } else if (r === 2 && p.counterHits > 0) {
        myDmg = Math.round(myDmg * 1.25);
        eventTxt = `🎯 兵系克制敌方【${enemyClass}】+30% 伤害！`;
      } else if (r === 3) {
        myDmg = Math.round(myDmg * skill.mult);
        eventTxt = `🔥 ${gen.name}发动绝技【${skill.name}】！${skill.effect}`;
        if (skill.heal) myHp = Math.min(myHpMax, myHp + Math.round(myHpMax * skill.heal));
      } else if (r === 4) {
        myDmg = Math.round(myDmg * 1.15);
        eventTxt = `💥 全军暴击冲锋！`;
      } else {
        eventTxt = `⚔️ 终局决战齐射！`;
      }
      enHp = Math.max(0, enHp - myDmg);
      const enDmg = enHp > 0 ? Math.round((enemyPower / 2.5) * (0.85 + Math.random() * 0.25)) : 0;
      myHp = Math.max(0, myHp - enDmg);
      rounds.push({ round: r, myDmg, enDmg, myHp, enHp, myHpMax, enHpMax, eventTxt });
      if (enHp <= 0 || myHp <= 0) break;
    }

    const win = p.totalAtk >= enemyPower || enHp <= 0;
    return { win, power: p, skill, enemyName, enemyClass, enemyPower, rounds };
  }

  // 过关斩将 1~100 层（不死兵纯策略闯关 + 每日一键扫荡！）
  function challengeTower(generalId) {
    const st = S().get();
    const city = S().getActiveCity();
    const nextFloor = (st.towerFloor || 0) + 1;
    if (nextFloor > 100) return { ok: false, msg: '恭喜主公已通关全部 100 层过关斩将！请每日一键扫荡！' };
    const gen = st.generals.find(g => g.id === generalId && g.status === 'idle') || st.generals[0];
    if (!gen) return { ok: false, msg: '请先准备一名空闲武将' };
    const totalTroops = Object.values(city.troops).reduce((a, b) => a + b, 0);
    if (totalTroops <= 0) return { ok: false, msg: '当前城池无兵可派' };

    const stage = window.FM.EXT.getTowerFloor(nextFloor);
    const battle = simulateBattleTheater(gen, city.troops, `第${nextFloor}层 · ${stage.bossName}`, stage.enemyClass, stage.power, false);
    addDailyActivity(15);

    if (battle.win) {
      st.towerFloor = nextFloor;
      st.copper += stage.copper;
      st.fame += 25 + nextFloor * 5;
      grantExpToGeneral(gen, 120 + nextFloor * 25);
      let extra = `🪙+${stage.copper}`;
      if (stage.isMilestone) {
        st.items.refine_stone += 2;
        st.items.equip_box += 1;
        extra += ' + 🔮炼化石×2 + 🎁装备箱×1';
      }
      S().addLog(`🗼 【过关斩将】通关第 ${nextFloor} 层（斩 ${stage.bossName}，0死兵）！获 ${extra}`, 'good');
      S().save();
      return { ok: true, msg: `🗼 通关第 ${nextFloor} 层！获 ${extra}`, battle };
    }
    S().save();
    return { ok: false, msg: `惜败于第 ${nextFloor} 层（0死兵！可换克制【${stage.enemyClass}】的兵种再战）`, battle };
  }

  function sweepTower() {
    const st = S().get();
    const today = S().getTodayStr();
    if ((st.towerFloor || 0) <= 0) return { ok: false, msg: '请先至少通关第 1 层再扫荡' };
    if (st.towerSweepDate === today) return { ok: false, msg: '今日已完成过关斩将扫荡，明日再来！' };
    st.towerSweepDate = today;
    const f = st.towerFloor;
    const copper = f * 140;
    const stones = Math.max(1, Math.floor(f / 3));
    st.copper += copper;
    st.items.refine_stone += stones;
    if (f >= 10) st.items.equip_box += 1;
    addDailyActivity(20);
    S().save();
    return { ok: true, msg: `🗼 一键扫荡 ${f} 层完成！获 🪙${copper} + 🔮炼化石×${stones}${f >= 10 ? ' + 🎁装备箱×1' : ''}！` };
  }

  // 全服世界 BOSS（Turso 共享血条，每日 3 次）
  async function attackWorldBoss(generalId) {
    ensureDailyReset();
    const st = S().get();
    const city = S().getActiveCity();
    if (st.bossHitsToday >= 3) return { ok: false, msg: '今日 3 次世界 BOSS 挑战机会已用完！' };
    const gen = st.generals.find(g => g.id === generalId && g.status === 'idle') || st.generals[0];
    if (!gen) return { ok: false, msg: '无空闲武将' };
    const tpl = window.FM.EXT.getTodayBossTemplate();
    const battle = simulateBattleTheater(gen, city.troops, tpl.name, tpl.bossClass, 25000, false);
    const totalDmg = battle.rounds.reduce((s, r) => s + r.myDmg, 0);
    st.bossHitsToday += 1;
    st.stats.bossHits = (st.stats.bossHits || 0) + 1;
    const copperGain = Math.min(2500, Math.round(280 + totalDmg * 0.08));
    st.copper += copperGain;
    st.fame += 80;
    st.items.refine_stone += 1;
    addDailyActivity(20);

    let cloudRes = null;
    if (window.FM.CLOUD && window.FM.CLOUD.attackWorldBossCloud) {
      cloudRes = await window.FM.CLOUD.attackWorldBossCloud(st.lordName, st.faction, totalDmg);
    }
    S().addLog(`👹 讨伐全服世界 BOSS【${tpl.name}】造成 ${totalDmg} 点伤害！获 🪙${copperGain} + 炼化石×1！`, 'good');
    S().save();
    return { ok: true, msg: `对世界 BOSS 造成 ${totalDmg} 伤害！获 🪙${copperGain} + 🔮×1`, battle, boss: cloudRes && cloudRes.boss };
  }

  // 放弃 20x20 地图低级资源地（弃低换高）
  async function abandonWildTile(tileId) {
    const st = S().get();
    const idx = st.ownedWilds.indexOf(tileId);
    if (idx === -1) return { ok: false, msg: '未占领该地块' };
    st.ownedWilds.splice(idx, 1);
    delete st.ownedWildMeta[tileId];
    if (window.FM.CLOUD && window.FM.CLOUD.updateMapTile) {
      await window.FM.CLOUD.updateMapTile(tileId, { owner_account: '', owner_name: '山贼守军', faction: 'npc' });
    }
    S().save();
    return { ok: true, msg: '已放弃该资源地，腾出 1 个领地名额去抢高级地！' };
  }

  return {
    getMaxBuildQueue, upgradeField, upgradeBuilding,
    getAvailableUnits, researchUnit, recruitUnit,
    upgradeSmithTech, refineEquip, transferRefine, rerollEquipAffix,
    getMaxGenerals, refreshTavern, hireGeneral, dismissGeneral,
    equipToGeneral, unequipFromGeneral, setDefender, marryGenerals,
    promoteRank, claimDailySalary,
    claimNewbieGift, getClaimableOfficeGifts, claimOfficeGift, rollPolicyChoices, choosePolicy,
    claimStoryStep, claim7DaySignin, addDailyActivity, claimDailyChest, claimCampMeal,
    gachaDraw, interactBeauty, simulateBattleTheater, challengeTower, sweepTower, attackWorldBoss, abandonWildTile,
    foundSubCity, abandonCity, transportBetweenCities, interactMapTile, dispatchMarch,
    useItem, buyShopItem, buyBlackMarket, sellItem, sellEquip, marketTrade,
    interactNpc, resolveRandomEvent, claimQuest, tick
  };
})();
