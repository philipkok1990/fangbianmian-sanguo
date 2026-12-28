// 《方便面三国》核心逻辑引擎：建造、征兵、刷山寨、战斗结算、武将结婚配种、装备炼化转移、AI骚扰与名城争夺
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

  // ===== 1. 建造与升级 =====

  function getMaxBuildQueue() {
    return S().isStarBuffActive() ? 3 : 2;
  }

  function upgradeField(city, fieldIdx) {
    const st = S().get();
    const field = city.fields[fieldIdx];
    if (!field) return { ok: false, msg: '无效的资源地块' };
    if (city.buildQueue.length >= getMaxBuildQueue()) {
      return { ok: false, msg: `建造队列已满（上限 ${getMaxBuildQueue()}，开启星辰宝石可+1）` };
    }
    const alreadyQueued = city.buildQueue.some(q => q.targetType === 'field' && q.key === fieldIdx);
    if (alreadyQueued) return { ok: false, msg: '该地块正在升级中' };

    const toLevel = field.level + 1;
    if (toLevel > city.maxBuildLv) return { ok: false, msg: `已达本城建筑上限 ${city.maxBuildLv} 级` };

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
      finishAt: st.gameSeconds + sec
    });
    S().save();
    return { ok: true, msg: `开始升级 ${tpl.name} 至 ${toLevel} 级` };
  }

  function upgradeBuilding(city, key) {
    const st = S().get();
    const tpl = D().BUILDINGS[key];
    if (!tpl) return { ok: false, msg: '无效建筑' };
    if (city.buildQueue.length >= getMaxBuildQueue()) {
      return { ok: false, msg: `建造队列已满（上限 ${getMaxBuildQueue()}）` };
    }
    if (city.buildQueue.some(q => q.targetType === 'building' && q.key === key)) {
      return { ok: false, msg: `${tpl.name} 正在升级中` };
    }

    const curLv = city.buildings[key] || 0;
    const toLevel = curLv + 1;
    const maxLv = Math.min(city.maxBuildLv, tpl.maxLevel);
    if (toLevel > maxLv) return { ok: false, msg: `${tpl.name} 已达满级 ${maxLv}` };
    if (key !== 'office' && toLevel > city.buildings.office) {
      return { ok: false, msg: `需先将官府升至 ${toLevel} 级` };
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
      finishAt: st.gameSeconds + sec
    });
    S().save();
    return { ok: true, msg: `开始升级 ${tpl.name} 至 ${toLevel} 级` };
  }

  // ===== 2. 讲武堂研发 & 兵营征兵 & 铁匠铺兵种科技 =====

  function getAvailableUnits() {
    const st = S().get();
    return Object.values(D().UNITS).filter(u => u.faction === 'all' || u.faction === st.faction);
  }

  function researchUnit(city, unitId) {
    const st = S().get();
    const u = D().UNITS[unitId];
    if (!u) return { ok: false, msg: '未知兵种' };
    if (st.researchedUnits.includes(unitId)) return { ok: false, msg: '该兵种已研发' };
    if (city.buildings.academy < u.academyReq) {
      return { ok: false, msg: `需要讲武堂达到 ${u.academyReq} 级` };
    }
    if (!canAfford(city, u.researchCost)) return { ok: false, msg: '研发资源不足' };

    spend(city, u.researchCost);
    st.researchedUnits.push(unitId);
    S().addLog(`讲武堂成功研发新兵种【${u.name}】！`, 'good');
    S().save();
    return { ok: true, msg: `成功研发【${u.name}】！` };
  }

  function recruitUnit(city, unitId, count) {
    const st = S().get();
    const u = D().UNITS[unitId];
    const n = Math.floor(Number(count));
    if (!u || n <= 0) return { ok: false, msg: '请输入有效的招募数量' };
    if (!st.researchedUnits.includes(unitId)) return { ok: false, msg: '请先在讲武堂研发该兵种' };

    // 吴国丹阳兵特惠 85%
    const wuDanyangDiscount = (st.faction === 'wu' && unitId === 'danyang') ? 0.85 : 1.0;
    const totalCost = {
      wood: Math.round(u.cost.wood * n * wuDanyangDiscount),
      iron: Math.round(u.cost.iron * n * wuDanyangDiscount),
      food: Math.round(u.cost.food * n * wuDanyangDiscount)
    };
    if (!canAfford(city, totalCost)) return { ok: false, msg: '资源不足以招募这么多士兵' };

    const barracksBonus = Math.max(0.28, 1 - (city.buildings.barracks - 1) * 0.04);
    const secPerUnit = Math.max(1, +(u.trainTime * barracksBonus * wuDanyangDiscount).toFixed(1));

    spend(city, totalCost);
    city.trainQueue.push({
      unitId,
      name: u.name,
      count: n,
      remaining: n,
      secPerUnit,
      nextTickAt: st.gameSeconds + secPerUnit
    });
    S().save();
    return { ok: true, msg: `开始招募 ${n} 名${u.name}` };
  }

  function upgradeSmithTech(city, techKey) {
    const st = S().get();
    const curLv = st.smithTech[techKey] || 0;
    const smithLv = city.buildings.smith || 1;
    if (curLv >= smithLv * 2) {
      return { ok: false, msg: `需提升铁匠铺等级（当前上限 Lv.${smithLv * 2}）` };
    }
    const mult = Math.pow(1.42, curLv);
    const cost = {
      wood: Math.round(200 * mult),
      iron: Math.round(280 * mult),
      food: Math.round(150 * mult)
    };
    if (!canAfford(city, cost)) return { ok: false, msg: '资源不足' };
    spend(city, cost);
    st.smithTech[techKey] = curLv + 1;
    const label = techKey === 'atk' ? '部队攻击科技' : '部队防御科技';
    S().addLog(`铁匠铺【${label}】升至 Lv.${curLv + 1}（+${(curLv + 1) * 2}%）`, 'good');
    S().save();
    return { ok: true, msg: `${label}升至 Lv.${curLv + 1}` };
  }

  // ===== 3. 铁匠铺：装备炼化 & 初炼属性转移 =====

  function refineEquip(equipId) {
    const st = S().get();
    const eq = findEquipAnywhere(equipId);
    if (!eq) return { ok: false, msg: '未找到该装备' };
    if (eq.refine >= 6) return { ok: false, msg: '该装备已达最高六炼（+60%）' };

    const stoneNeed = eq.refine + 1;
    if ((st.items.refine_stone || 0) < stoneNeed) {
      return { ok: false, msg: `需要 ${stoneNeed} 颗炼化石（刷山寨掉落）` };
    }
    const city = S().getActiveCity();
    const ironNeed = 150 * (eq.tier) * (eq.refine + 1);
    if (city.res.iron < ironNeed) {
      return { ok: false, msg: `需要 ${ironNeed} 铁矿进行炼化` };
    }

    st.items.refine_stone -= stoneNeed;
    city.res.iron -= ironNeed;

    // 低级装备炼化成功率高，高级装备炼化成功率低——完美还原“先高炼低级胚子再转移”的经典策略！
    const baseRate = eq.tier === 1 ? 0.88 : eq.tier === 2 ? 0.72 : eq.tier === 3 ? 0.56 : 0.42;
    const rate = Math.max(0.25, baseRate - eq.refine * 0.1);
    st.stats.refines++;

    if (Math.random() < rate) {
      eq.refine += 1;
      S().addLog(`⚒️ 炼化成功！【${eq.name}】升至 ${eq.refine} 炼（额外 +${eq.refine * 10}%）！`, 'good');
      S().save();
      return { ok: true, msg: `炼化成功！当前 ${eq.refine} 炼` };
    } else {
      S().addLog(`⚒️ 炼化【${eq.name}】失败，装备未损毁（提示：低阶装备成功率远高于高阶，建议低阶高炼后转移）。`, 'warn');
      S().save();
      return { ok: false, msg: '炼化失败，装备完好，消耗了材料' };
    }
  }

  // 经典“初炼/高炼属性转移”：把 sourceEquip 的炼化等级 100% 转移到 targetEquip，sourceEquip 消耗
  function transferRefine(sourceId, targetId) {
    const st = S().get();
    if (sourceId === targetId) return { ok: false, msg: '源装备与目标装备不能相同' };
    const srcIdx = st.equips.findIndex(e => e.id === sourceId);
    if (srcIdx === -1) return { ok: false, msg: '源装备必须先卸下放在背包中' };
    const src = st.equips[srcIdx];
    const tgt = findEquipAnywhere(targetId);
    if (!tgt) return { ok: false, msg: '未找到目标装备' };
    if (src.slot !== tgt.slot) return { ok: false, msg: '必须同部位装备才可转移炼化（武器→武器、防具→防具、马匹→马匹）' };
    if (src.refine <= tgt.refine) return { ok: false, msg: '源装备的炼化等级必须高于目标装备' };
    if ((st.items.refine_stone || 0) < 1) return { ok: false, msg: '属性转移需要消耗 1 颗炼化石' };

    st.items.refine_stone -= 1;
    tgt.refine = src.refine;
    st.equips.splice(srcIdx, 1);
    S().addLog(`✨ 属性转移成功！将【${src.name}】的 ${tgt.refine} 炼属性完整继承到了【${tgt.name}】！`, 'good');
    S().save();
    return { ok: true, msg: `成功将 ${tgt.refine} 炼转移至【${tgt.name}】` };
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

  // ===== 4. 武将系统：茅庐招贤、装备穿戴、升级、结婚配种！ =====

  function getMaxGenerals() {
    const st = S().get();
    const maxTavern = Math.max(...st.cities.map(c => c.buildings.tavern || 1));
    return 3 + maxTavern * 2;
  }

  function refreshTavern(city, free) {
    const st = S().get();
    if (!free) {
      const cost = { wood: 120, iron: 120, food: 180 };
      if (!canAfford(city, cost)) return { ok: false, msg: '资源不足（需木120/铁120/粮180）' };
      spend(city, cost);
    }
    const tavernLv = city.buildings.tavern || 1;
    const pool = [];
    for (let i = 0; i < 3; i++) {
      // 高级茅庐有概率刷出历史名将
      const famousChance = Math.min(0.32, 0.04 + tavernLv * 0.015);
      if (Math.random() < famousChance) {
        const ownedNames = new Set(st.generals.map(g => g.name));
        const availFamous = D().FAMOUS_GENERALS.filter(fg => !ownedNames.has(fg.name));
        if (availFamous.length > 0) {
          const pick = availFamous[Math.floor(Math.random() * availFamous.length)];
          pool.push(S().createGeneral(pick));
          continue;
        }
      }
      const stars = Math.min(7, 1 + Math.floor(Math.random() * (2 + Math.floor(tavernLv / 3))));
      const growth = +(2.2 + Math.random() * (1.1 + tavernLv * 0.08)).toFixed(2);
      pool.push(S().createGeneral({ stars, growth }));
    }
    st.tavernPool = pool;
    st.tavernRefreshAt = st.gameSeconds;
    S().save();
    return { ok: true, msg: '茅庐已寻访到新的在野武将' };
  }

  function hireGeneral(city, idx) {
    const st = S().get();
    if (st.generals.length >= getMaxGenerals()) {
      return { ok: false, msg: `武将人数已达上限（${getMaxGenerals()}），请升级茅庐或进行武将结婚配种` };
    }
    const g = st.tavernPool[idx];
    if (!g) return { ok: false, msg: '该武将已离开' };
    const cost = {
      wood: 150 * g.stars,
      iron: 150 * g.stars,
      food: 220 * g.stars
    };
    if (!canAfford(city, cost)) return { ok: false, msg: '招募礼金资源不足' };
    spend(city, cost);
    st.tavernPool.splice(idx, 1);
    st.generals.push(g);
    S().addLog(`🏮 成功招募【${g.name}】（${g.gender} · ${g.stars}星 · 成长 ${g.growth}）入麾下！`, 'good');
    S().save();
    return { ok: true, msg: `成功招募 ${g.name}` };
  }

  function equipToGeneral(generalId, equipId) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    const eqIdx = st.equips.findIndex(e => e.id === equipId);
    if (!gen || eqIdx === -1) return { ok: false, msg: '武将或装备无效' };
    if (gen.status !== 'idle') return { ok: false, msg: '出征中的武将无法更换装备' };

    const eq = st.equips[eqIdx];
    const oldEq = gen.equip[eq.slot];
    gen.equip[eq.slot] = eq;
    st.equips.splice(eqIdx, 1);
    if (oldEq) st.equips.push(oldEq);
    S().save();
    return { ok: true, msg: `${gen.name} 装备了【${eq.name}】` };
  }

  function unequipFromGeneral(generalId, slot) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    if (!gen || !gen.equip[slot]) return { ok: false, msg: '无装备可卸下' };
    if (gen.status !== 'idle') return { ok: false, msg: '出征中的武将无法卸下装备' };
    st.equips.push(gen.equip[slot]);
    gen.equip[slot] = null;
    S().save();
    return { ok: true, msg: '已卸下装备至背包' };
  }

  function setDefender(city, generalId) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    if (!gen) return { ok: false, msg: '无效武将' };
    city.defenderId = gen.id;
    S().save();
    return { ok: true, msg: `任命 ${gen.name} 为【${city.name}】守城大将` };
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
      // 成长值直接决定每级三围涨幅（还原“成长值大于初始属性”的经典设定）
      gen.atk = Math.round(gen.atk + gen.growth * (0.9 + Math.random() * 0.4));
      gen.def = Math.round(gen.def + gen.growth * (0.85 + Math.random() * 0.35));
      gen.intel = Math.round(gen.intel + gen.growth * (0.8 + Math.random() * 0.35));
    }
    return leveled;
  }

  // ===== 《方便面三国》灵魂系统：武将结婚配种！ =====
  // 规则：一男一女，主将 >= 50 级，副将 >= 20 级，双方空闲、体力 100、忠诚 100
  // 结果：父母退隐（装备自动回背包），诞生融合双亲优势、更高星级与更高成长值的新一代极品武将！
  function marryGenerals(mainId, subId, focusAttr) {
    const st = S().get();
    if (mainId === subId) return { ok: false, msg: '不能选择同一名武将' };
    const main = st.generals.find(g => g.id === mainId);
    const sub = st.generals.find(g => g.id === subId);
    if (!main || !sub) return { ok: false, msg: '武将不存在' };
    if (main.status !== 'idle' || sub.status !== 'idle') return { ok: false, msg: '两位武将都必须处于空闲状态' };
    if (main.gender === sub.gender) return { ok: false, msg: '结婚配种必须为一男一女两位武将' };
    if (main.level < 50) return { ok: false, msg: `主将【${main.name}】需达到 50 级（当前 ${main.level} 级）` };
    if (sub.level < 20) return { ok: false, msg: `副将【${sub.name}】需达到 20 级（当前 ${sub.level} 级）` };
    if (main.stamina < 100 || sub.stamina < 100) return { ok: false, msg: '双方体力必须均为 100%（可用医舍恢复或服大还丹）' };
    if (main.loyalty < 100 || sub.loyalty < 100) return { ok: false, msg: '双方忠诚度必须均为 100%' };

    // 卸下装备回到背包
    ['weapon', 'armor', 'horse'].forEach(slot => {
      if (main.equip[slot]) { st.equips.push(main.equip[slot]); main.equip[slot] = null; }
      if (sub.equip[slot]) { st.equips.push(sub.equip[slot]); sub.equip[slot] = null; }
    });

    // 清除守城任命
    st.cities.forEach(c => {
      if (c.defenderId === main.id || c.defenderId === sub.id) c.defenderId = null;
    });

    // 计算二代/多代基因融合属性
    const newStars = Math.min(30, Math.max(main.stars, sub.stars) + 2 + (Math.random() < 0.35 ? 1 : 0));
    const newGrowth = +Math.min(12.0, (main.growth * 0.65 + sub.growth * 0.45 + 0.55)).toFixed(2);
    const genNum = Math.max(main.generation || 1, sub.generation || 1) + 1;

    // 攻/防/智轮换培养倾向
    let atk = Math.round(main.atk * 0.42 + sub.atk * 0.28 + 20);
    let def = Math.round(main.def * 0.42 + sub.def * 0.28 + 20);
    let intel = Math.round(main.intel * 0.42 + sub.intel * 0.28 + 20);
    if (focusAttr === 'atk') atk = Math.round(atk * 1.18);
    else if (focusAttr === 'def') def = Math.round(def * 1.18);
    else if (focusAttr === 'intel') intel = Math.round(intel * 1.18);

    const childGender = Math.random() < 0.5 ? '男' : '女';
    const childSurname = main.name.slice(0, 1);
    const pool = childGender === '女' ? D().FEMALE_NAMES : D().MALE_NAMES;
    const childName = childSurname + pool[Math.floor(Math.random() * pool.length)];

    const child = S().createGeneral({
      name: childName,
      gender: childGender,
      stars: newStars,
      growth: newGrowth,
      generation: genNum,
      atk,
      def,
      intel,
      level: 1,
      title: `${genNum}代名门`
    });

    // 移除父母，加入神童
    st.generals = st.generals.filter(g => g.id !== main.id && g.id !== sub.id);
    st.generals.unshift(child);
    st.stats.marriages++;

    S().addLog(
      `💍 喜结连理！【${main.name}】与【${sub.name}】隐退江湖，诞下 ${genNum} 代神将【${child.name}】（${child.gender} · ${child.stars}星 · 成长 ${child.growth} · 部队攻击+${child.stars}%）！`,
      'good'
    );
    S().save();
    return { ok: true, msg: `喜得 ${genNum} 代名将【${child.name}】（${child.stars}星，成长 ${child.growth}）！`, child };
  }

  // ===== 5. 出征刷山寨 & 攻打世界名城 =====

  function dispatchMarch(city, targetType, targetId, generalId, troopsObj) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === generalId);
    if (!gen) return { ok: false, msg: '请选择出征武将' };
    if (gen.status !== 'idle') return { ok: false, msg: `${gen.name} 正在出征中` };
    if (gen.stamina < 10) return { ok: false, msg: `${gen.name} 体力不足（需至少 10 点体力）` };

    // 校验兵力
    let totalSent = 0;
    const cleanTroops = {};
    Object.keys(troopsObj).forEach(uId => {
      const cnt = Math.floor(Number(troopsObj[uId]) || 0);
      if (cnt > 0) {
        if ((city.troops[uId] || 0) < cnt) totalSent = -1;
        else {
          cleanTroops[uId] = cnt;
          totalSent += cnt;
        }
      }
    });
    if (totalSent <= 0) return { ok: false, msg: '请派遣有效的出征兵力' };

    let dist = 10;
    let targetName = '';
    let isSiege = false;
    if (targetType === 'bandit') {
      const camp = D().getBanditCamp(Number(targetId));
      dist = camp.dist;
      targetName = camp.name;
    } else if (targetType === 'world_city') {
      const wc = D().WORLD_CITIES.find(c => c.id === targetId);
      if (!wc) return { ok: false, msg: '无效的世界城池' };
      if (st.conqueredCities.includes(wc.id)) return { ok: false, msg: `【${wc.name}】已在我方治下` };
      dist = wc.dist;
      targetName = wc.name;
      isSiege = true;
    }

    const power = S().calcArmyAttack(gen, cleanTroops, isSiege);
    const travelSec = Math.max(8, Math.round((dist / Math.max(5, power.finalSpeed)) * 60));

    // 扣除在城兵力与武将状态
    Object.keys(cleanTroops).forEach(uId => {
      city.troops[uId] -= cleanTroops[uId];
    });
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
      phase: 'going', // 'going' -> 'returning'
      travelSec,
      finishAt: st.gameSeconds + travelSec,
      loot: { wood: 0, iron: 0, food: 0 }
    });

    S().addLog(`🚩 【${gen.name}】率军 ${totalSent} 人出发攻打【${targetName}】（单程 ${travelSec} 游戏秒，总攻 ${power.totalAtk}）。`, 'info');
    S().save();
    return { ok: true, msg: `大军已出发攻打 ${targetName}！` };
  }

  // 结算到达目标战斗
  function resolveMarchBattle(march) {
    const st = S().get();
    const city = st.cities.find(c => c.id === march.cityId) || st.cities[0];
    const gen = st.generals.find(g => g.id === march.generalId);
    const isSiege = march.targetType === 'world_city';
    const power = S().calcArmyAttack(gen, march.troops, isSiege);

    // 医舍降低死亡率 + 魏国特性
    const clinicLv = city.buildings.clinic || 1;
    const healRate = Math.min(0.65, (clinicLv - 1) * 0.025 + (st.faction === 'wei' ? 0.10 : 0));

    if (march.targetType === 'bandit') {
      const camp = D().getBanditCamp(Number(march.targetId));
      const ratio = power.totalAtk / camp.losslessAtk;

      if (ratio >= 1.0) {
        // 完美无损刷山寨！
        st.stats.banditsWon++;
        st.stats.banditsLossless++;
        if (camp.level > st.stats.maxBanditLv) st.stats.maxBanditLv = camp.level;
        const dropText = handleBanditRewards(march, camp, gen, 1.0);
        S().addLog(`🏆 【无损大捷】${march.generalName} 碾压 ${camp.name}（总攻 ${power.totalAtk} ≥ 无损线 ${camp.losslessAtk}）！${dropText}`, 'good');
      } else if (ratio >= 0.55) {
        // 惨胜/小损，按差额比例战损，医舍救回部分伤兵
        const rawLossRate = Math.min(0.55, (1 - ratio) * 0.95);
        const actualLossRate = rawLossRate * (1 - healRate);
        const lostTotal = applyTroopLoss(march.troops, actualLossRate);
        st.stats.banditsWon++;
        if (camp.level > st.stats.maxBanditLv) st.stats.maxBanditLv = camp.level;
        const dropText = handleBanditRewards(march, camp, gen, 0.9);
        S().addLog(`⚔️ 【胜利】${march.generalName} 攻破 ${camp.name}，阵亡 ${lostTotal} 兵（医舍救回 ${Math.round(healRate * 100)}% 伤兵）。${dropText}`, 'good');
      } else {
        // 战败
        const actualLossRate = Math.min(0.85, 0.72 * (1 - healRate * 0.5));
        const lostTotal = applyTroopLoss(march.troops, actualLossRate);
        if (gen) {
          gen.loyalty = Math.max(50, gen.loyalty - 3);
          grantExpToGeneral(gen, Math.round(camp.exp * 0.25));
        }
        S().addLog(`💀 【战败】${march.generalName} 攻打 ${camp.name} 失利（总攻 ${power.totalAtk} 远低于需求 ${camp.losslessAtk}），折损 ${lostTotal} 兵，残部撤回！`, 'danger');
      }
    } else if (march.targetType === 'world_city') {
      const wc = D().WORLD_CITIES.find(c => c.id === march.targetId);
      const effectiveNeed = Math.round(wc.power * (1 + wc.wallLv * 0.04));
      const ratio = power.totalAtk / effectiveNeed;

      if (ratio >= 1.0) {
        const rawLoss = Math.max(0.05, 0.25 - (ratio - 1) * 0.2);
        const lostTotal = applyTroopLoss(march.troops, rawLoss * (1 - healRate));
        st.conqueredCities.push(wc.id);
        march.loot = { ...wc.reward };

        // 占领名城直接划归玩家版图（1-1-12 或 0-0-14 全粮神城！）
        const newCity = S().createCity(wc.name, wc.layout, wc.type !== 'ai_city');
        newCity.res = { wood: 2500, iron: 2500, food: 3500 };
        newCity.buildings.office = 5;
        newCity.buildings.warehouse = 5;
        st.cities.push(newCity);

        // 必掉一件高阶装备 + 星辰宝石
        const eq = S().createEquip(wc.type === 'capital' ? 4 : 3, null, 1);
        st.equips.push(eq);
        st.items.star_gem = (st.items.star_gem || 0) + 2;
        st.items.refine_stone = (st.items.refine_stone || 0) + 3;

        if (gen) grantExpToGeneral(gen, 1500);
        if (wc.type === 'capital') {
          st.stats.unified = true;
          S().addLog(`👑 【一统天下】${march.generalName} 攻克帝都【${wc.name}】！四海归心，主公已成三国霸主！获赠 0-0-14 全粮帝都与【${eq.refine}炼${eq.name}】！`, 'good');
        } else {
          S().addLog(`🏯 【攻城大捷】${march.generalName} 攻占【${wc.name}】（阵亡 ${lostTotal} 兵），该城已纳入版图（格局 ${wc.layout.wood}-${wc.layout.iron}-${wc.layout.food}），获【${eq.refine}炼${eq.name}】与星辰宝石×2！`, 'good');
        }
      } else {
        const lostTotal = applyTroopLoss(march.troops, 0.65 * (1 - healRate * 0.5));
        S().addLog(`🛡️ 攻打【${wc.name}】受挫（我军攻城总力 ${power.totalAtk} / 守军战力 ${effectiveNeed}，建议造冲城车/霹雳车），折损 ${lostTotal} 兵撤回。`, 'danger');
      }
    }

    // 进入返程阶段
    march.phase = 'returning';
    march.finishAt = st.gameSeconds + march.travelSec;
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
    // 计算部队总负重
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

    const extras = [`掠得木${march.loot.wood}/铁${march.loot.iron}/粮${march.loot.food}`];

    // 武将经验
    if (gen) {
      const lvUp = grantExpToGeneral(gen, camp.exp);
      extras.push(`经验+${camp.exp}${lvUp > 0 ? `（连升${lvUp}级至Lv.${gen.level}！）` : ''}`);
    }

    // 掉落装备 (含初炼/二炼胚子)
    if (Math.random() < camp.equipDropChance) {
      const tier = 1 + Math.floor(Math.random() * camp.maxEquipTier);
      const eq = S().createEquip(tier);
      st.equips.push(eq);
      extras.push(`掉落装备【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】`);
    }

    // 掉落炼化石
    if (Math.random() < camp.stoneDropChance) {
      st.items.refine_stone = (st.items.refine_stone || 0) + 1;
      extras.push(`炼化石×1`);
    }

    // 掉落野生/名将
    if (Math.random() < camp.generalDropChance && st.generals.length < getMaxGenerals()) {
      const owned = new Set(st.generals.map(g => g.name));
      const availFamous = D().FAMOUS_GENERALS.filter(fg => !owned.has(fg.name));
      let newGen;
      if (camp.level >= 12 && availFamous.length > 0 && Math.random() < 0.35) {
        newGen = S().createGeneral(availFamous[Math.floor(Math.random() * availFamous.length)]);
      } else {
        const stars = Math.min(8, 2 + Math.floor(camp.level / 6));
        const growth = +(2.6 + camp.level * 0.04 + Math.random() * 0.6).toFixed(2);
        newGen = S().createGeneral({ stars, growth });
      }
      st.generals.push(newGen);
      extras.push(`俘获投降武将【${newGen.name}(${newGen.stars}星)】`);
    }

    return extras.join('，');
  }

  // ===== 6. 道具使用、宝库兑换、NPC市场倒爷、开拓 1-1-12 分城 =====

  function useItem(itemId, targetGeneralId) {
    const st = S().get();
    const city = S().getActiveCity();
    if ((st.items[itemId] || 0) <= 0) return { ok: false, msg: '道具数量不足' };

    if (itemId === 'star_gem') {
      st.items.star_gem -= 1;
      const base = Math.max(st.gameSeconds, st.starBuffUntil);
      st.starBuffUntil = base + 900; // 15 分钟游戏时间星辰祝福
      S().addLog('💎 开启【星辰宝石】祝福！资源产量+25%、部队攻防+15%、行军+20%、建造队列+1！', 'good');
      S().save();
      return { ok: true, msg: '星辰祝福已生效！' };
    }
    if (itemId === 'res_pack') {
      st.items.res_pack -= 1;
      addResources(city, { wood: 1200, iron: 1200, food: 1200 });
      S().addLog(`📦 开启军需资源包，【${city.name}】获得木/铁/粮各 1200！`, 'good');
      S().save();
      return { ok: true, msg: '获得木/铁/粮各 1200' };
    }
    if (itemId === 'heal_pill') {
      const gen = st.generals.find(g => g.id === targetGeneralId) || st.generals[0];
      if (!gen) return { ok: false, msg: '没有可服用的武将' };
      st.items.heal_pill -= 1;
      gen.stamina = 100;
      gen.loyalty = 100;
      S().addLog(`💊 【${gen.name}】服下大还丹，体力与忠诚瞬间回满至 100%！`, 'good');
      S().save();
      return { ok: true, msg: `${gen.name} 体力与忠诚已满` };
    }
    if (itemId === 'move_scroll') {
      st.items.move_scroll -= 1;
      st.peaceUntil = Math.max(st.gameSeconds, st.peaceUntil) + 3600;
      S().addLog('🧭 使用【迁城符】战略转移城址，获得 1 小时免受 AI 敌军骚扰保护！', 'good');
      S().save();
      return { ok: true, msg: '已战略迁城并开启免战保护' };
    }
    return { ok: false, msg: '该道具需在铁匠铺使用或于宝库兑换' };
  }

  // 官府宝库：把多余道具或装备直接兑换为基础资源
  function exchangeItemInTreasury(itemId) {
    const st = S().get();
    const city = S().getActiveCity();
    const tpl = D().ITEMS[itemId];
    if (!tpl || (st.items[itemId] || 0) <= 0) return { ok: false, msg: '道具不足' };
    st.items[itemId] -= 1;
    addResources(city, tpl.exchangeRes);
    S().addLog(`🏛️ 宝库兑换：将【${tpl.name}】兑换为木${tpl.exchangeRes.wood}/铁${tpl.exchangeRes.iron}/粮${tpl.exchangeRes.food}`, 'info');
    S().save();
    return { ok: true, msg: `已兑换为资源` };
  }

  function sellEquipInTreasury(equipId) {
    const st = S().get();
    const city = S().getActiveCity();
    const idx = st.equips.findIndex(e => e.id === equipId);
    if (idx === -1) return { ok: false, msg: '仅背包中未穿戴装备可兑换' };
    const eq = st.equips[idx];
    const val = Math.round(eq.sellValue * (1 + eq.refine * 0.4));
    st.equips.splice(idx, 1);
    addResources(city, { wood: val, iron: val, food: val });
    S().addLog(`🏛️ 宝库回收【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】，换得木/铁/粮各 ${val}`, 'info');
    S().save();
    return { ok: true, msg: `换得木/铁/粮各 ${val}` };
  }

  // 市场“倒爷”交易
  function marketTrade(city, fromRes, toRes, amount) {
    const st = S().get();
    const amt = Math.floor(Number(amount));
    if (fromRes === toRes || amt <= 0) return { ok: false, msg: '请选择不同资源与有效数量' };
    if (city.res[fromRes] < amt) return { ok: false, msg: '当前城池资源不足' };

    const marketLv = city.buildings.market || 1;
    const fee = Math.max(0.05, 0.18 - (marketLv - 1) * 0.01);
    const rate = (st.marketRates[fromRes] / st.marketRates[toRes]) * (1 - fee);
    const gain = Math.floor(amt * rate);
    if (gain <= 0) return { ok: false, msg: '交易量过小' };

    city.res[fromRes] -= amt;
    addResources(city, { [toRes]: gain });
    S().save();
    return { ok: true, msg: `市场交易成功：消耗 ${amt}，获得 ${gain}（手续费 ${Math.round(fee * 100)}%）` };
  }

  // 馆驿开拓经典 1-1-12 产粮分城！
  function foundSubCity(city, layoutType) {
    const st = S().get();
    const postLv = city.buildings.post || 1;
    const maxCities = 1 + Math.floor(postLv / 3);
    if (st.cities.length >= maxCities) {
      return { ok: false, msg: `当前馆驿 Lv.${postLv} 最多拥有 ${maxCities} 座城池（每 3 级可多开 1 座分城）` };
    }
    const cost = { wood: 1800, iron: 1600, food: 2000 };
    if (!canAfford(city, cost)) return { ok: false, msg: '开荒分城需木1800/铁1600/粮2000' };

    const layout = layoutType === '1-1-12' ? { wood: 1, iron: 1, food: 12 } : { wood: 4, iron: 4, food: 6 };
    const subName = layoutType === '1-1-12' ? `粮仓分城·${st.cities.length}` : `均衡分城·${st.cities.length}`;
    spend(city, cost);
    const newCity = S().createCity(subName, layout, false);
    st.cities.push(newCity);
    S().addLog(`🚩 开荒成功！建立【${subName}】（经典 ${layout.wood}-${layout.iron}-${layout.food} 格局）！`, 'good');
    S().save();
    return { ok: true, msg: `成功建立 ${subName}` };
  }

  // ===== 7. 主循环 Tick =====

  function tick(realDeltaSec) {
    const st = S().get();
    if (!st || st.speed === 0) return;

    const dt = realDeltaSec * st.speed;
    st.gameSeconds += dt;

    // 1. 城池资源产出、建造队列、征兵队列
    st.cities.forEach(city => {
      const prod = S().getCityProduction(city);
      const cap = S().getWarehouseCap(city);
      const hours = dt / 3600;

      city.res.wood = Math.min(cap, city.res.wood + prod.wood * hours);
      city.res.iron = Math.min(cap, city.res.iron + prod.iron * hours);
      city.res.food = Math.min(cap, city.res.food + prod.foodNet * hours);

      // 粮食见底且净产为负：饥荒逃兵警告
      if (city.res.food < 0) {
        city.res.food = 0;
        if (Math.random() < 0.04 * hours * 60) {
          const uKeys = Object.keys(city.troops).filter(k => city.troops[k] > 0);
          if (uKeys.length > 0) {
            const k = uKeys[Math.floor(Math.random() * uKeys.length)];
            const desert = Math.max(1, Math.ceil(city.troops[k] * 0.03));
            city.troops[k] = Math.max(0, city.troops[k] - desert);
            S().addLog(`⚠️ 【${city.name}】军粮告罄！${desert} 名${D().UNITS[k].name}因缺粮逃散，请速升农田或刷山寨补粮！`, 'danger');
          }
        }
      }

      // 建造队列完成检测
      for (let i = city.buildQueue.length - 1; i >= 0; i--) {
        const q = city.buildQueue[i];
        if (st.gameSeconds >= q.finishAt) {
          if (q.targetType === 'field') {
            city.fields[q.key].level = q.toLevel;
          } else {
            city.buildings[q.key] = q.toLevel;
          }
          S().addLog(`🏗️ 【${city.name}】${q.name} 建造完成！`, 'info');
          city.buildQueue.splice(i, 1);
        }
      }

      // 征兵队列结算
      if (city.trainQueue.length > 0) {
        const q = city.trainQueue[0];
        while (q.remaining > 0 && st.gameSeconds >= q.nextTickAt) {
          city.troops[q.unitId] = (city.troops[q.unitId] || 0) + 1;
          q.remaining -= 1;
          q.nextTickAt += q.secPerUnit;
        }
        if (q.remaining <= 0) {
          city.trainQueue.shift();
          if (city.trainQueue.length > 0) {
            city.trainQueue[0].nextTickAt = st.gameSeconds + city.trainQueue[0].secPerUnit;
          }
        }
      }
    });

    // 2. 武将体力恢复（受医舍等级加成）
    const maxClinic = Math.max(...st.cities.map(c => c.buildings.clinic || 1));
    const staminaPerSec = (0.04 + maxClinic * 0.012);
    st.generals.forEach(g => {
      if (g.status === 'idle' && g.stamina < 100) {
        g.stamina = Math.min(100, g.stamina + staminaPerSec * dt);
      }
    });

    // 3. 出征与返程部队结算
    for (let i = st.marches.length - 1; i >= 0; i--) {
      const m = st.marches[i];
      if (st.gameSeconds >= m.finishAt) {
        if (m.phase === 'going') {
          resolveMarchBattle(m);
        } else {
          // 返程归城
          const home = st.cities.find(c => c.id === m.cityId) || st.cities[0];
          Object.keys(m.troops).forEach(uId => {
            home.troops[uId] = (home.troops[uId] || 0) + (m.troops[uId] || 0);
          });
          addResources(home, m.loot);
          const gen = st.generals.find(g => g.id === m.generalId);
          if (gen) gen.status = 'idle';
          st.marches.splice(i, 1);
        }
      }
    }

    // 4. 单机拟真 AI 诸侯骚扰（体现地窖、城墙与守城将的价值！）
    if (st.gameSeconds >= st.nextAiRaidAt) {
      st.nextAiRaidAt = st.gameSeconds + 2400 + Math.floor(Math.random() * 1800);
      if (st.gameSeconds > st.peaceUntil) {
        triggerAiRaid();
      }
    }

    // 5. NPC 市场汇率轻微波动
    if (Math.random() < 0.01) {
      st.marketRates.wood = +(0.85 + Math.random() * 0.32).toFixed(2);
      st.marketRates.iron = +(0.88 + Math.random() * 0.34).toFixed(2);
      st.marketRates.food = +(0.82 + Math.random() * 0.36).toFixed(2);
    }

    // 6. 随机天下奇遇事件（有未处理事件时暂停触发新事件）
    if (!st.activeEvent && st.gameSeconds >= (st.nextEventAt || 300)) {
      const pool = D().RANDOM_EVENTS;
      const ev = pool[Math.floor(Math.random() * pool.length)];
      st.activeEvent = ev.id;
      st.nextEventAt = st.gameSeconds + 600 + Math.floor(Math.random() * 480);
      S().addLog(`✨ 天下奇遇【${ev.title}】触发！请前往顶部或诸侯NPC栏做出抉择。`, 'good');
    }
  }

  // ===== 8. NPC 诸侯互动（拜访、送礼、黑市采购、借粮、清剿、武将单挑） =====

  function interactNpc(npcId, action, generalId) {
    const st = S().get();
    const city = S().getActiveCity();
    const npc = D().NPC_LORDS.find(n => n.id === npcId);
    if (!npc) return { ok: false, msg: '无效 NPC' };

    const cdKey = `${npcId}_${action}`;
    const cdUntil = st.npcCooldowns[cdKey] || 0;
    if (st.gameSeconds < cdUntil) {
      return { ok: false, msg: `冷却中，还需 ${Math.ceil(cdUntil - st.gameSeconds)} 游戏秒` };
    }

    if (action === 'gift') {
      const cost = { wood: 200, iron: 200, food: 200 };
      if (!canAfford(city, cost)) return { ok: false, msg: '送礼需木/铁/粮各 200' };
      spend(city, cost);
      st.npcRelations[npcId] = Math.min(100, (st.npcRelations[npcId] || 0) + 15);
      st.npcCooldowns[cdKey] = st.gameSeconds + 180;
      S().addLog(`🎁 向【${npc.name}】赠送薄礼，好感度提升至 ${st.npcRelations[npcId]}！`, 'good');
      S().save();
      return { ok: true, msg: `好感度 +15（当前 ${st.npcRelations[npcId]}）` };
    }

    if (action === 'visit_exp') {
      const gen = st.generals.find(g => g.id === generalId) || st.generals[0];
      if (!gen) return { ok: false, msg: '没有可受指点的武将' };
      const cost = { food: 180 };
      if (!canAfford(city, cost)) return { ok: false, msg: '拜访请教需粮食 180' };
      spend(city, cost);
      const rel = st.npcRelations[npcId] || 0;
      const expGain = Math.round(180 + rel * 4 + gen.level * 12);
      const lvUp = grantExpToGeneral(gen, expGain);
      st.npcRelations[npcId] = Math.min(100, rel + 5);
      st.npcCooldowns[cdKey] = st.gameSeconds + 240;
      S().addLog(`🧙 【水镜先生】指点【${gen.name}】，获得经验 +${expGain}${lvUp > 0 ? `（升至 Lv.${gen.level}！）` : ''}！`, 'good');
      S().save();
      return { ok: true, msg: `${gen.name} 获得经验 +${expGain}` };
    }

    if (action === 'borrow_food') {
      const rel = st.npcRelations[npcId] || 0;
      if (rel < 60) return { ok: false, msg: `需与刘表好感度达到 60（当前 ${rel}，请先送礼结盟）` };
      const gain = 1800 + Math.round(rel * 15);
      addResources(city, { food: gain });
      st.npcCooldowns[cdKey] = st.gameSeconds + 600;
      S().addLog(`🌾 盟友【刘表】慷慨借粮 ${gain} 支援【${city.name}】！`, 'good');
      S().save();
      return { ok: true, msg: `成功借得军粮 ${gain}` };
    }

    if (action === 'shop_stone' || action === 'shop_gem' || action === 'shop_pill' || action === 'shop_equip') {
      const shopMap = {
        shop_stone: { cost: { wood: 420, iron: 420, food: 300 }, item: 'refine_stone', name: '炼化石×1' },
        shop_gem: { cost: { wood: 750, iron: 750, food: 750 }, item: 'star_gem', name: '星辰宝石×1' },
        shop_pill: { cost: { wood: 300, iron: 250, food: 450 }, item: 'heal_pill', name: '大还丹×1' },
        shop_equip: { cost: { wood: 650, iron: 850, food: 500 }, equip: true, name: '甄氏随机高阶装备' }
      };
      const deal = shopMap[action];
      if (!canAfford(city, deal.cost)) return { ok: false, msg: '资源不足以向甄氏商队采购' };
      spend(city, deal.cost);
      if (deal.equip) {
        const tier = Math.random() < 0.35 ? 3 : 2;
        const eq = S().createEquip(tier, null, Math.random() < 0.5 ? 1 : 0);
        st.equips.push(eq);
        S().addLog(`💃 向甄氏商队购得【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】！`, 'good');
        S().save();
        return { ok: true, msg: `购得【${eq.refine > 0 ? eq.refine + '炼' : ''}${eq.name}】` };
      } else {
        st.items[deal.item] = (st.items[deal.item] || 0) + 1;
        S().addLog(`💃 向甄氏商队购得【${deal.name}】！`, 'good');
        S().save();
        return { ok: true, msg: `购得 ${deal.name}` };
      }
    }

    if (action === 'duel') {
      const gen = st.generals.find(g => g.id === generalId && g.status === 'idle');
      if (!gen) return { ok: false, msg: '请选择一名空闲武将出战单挑' };
      if (gen.stamina < 15) return { ok: false, msg: `${gen.name} 体力不足（需 15 点）` };
      gen.stamina = Math.max(0, gen.stamina - 15);
      st.npcCooldowns[cdKey] = st.gameSeconds + 300;

      const wEff = gen.equip.weapon ? S().getEquipEffective(gen.equip.weapon).val : 0;
      const aEff = gen.equip.armor ? S().getEquipEffective(gen.equip.armor).val : 0;
      const myScore = Math.round(gen.atk * 1.2 + gen.def * 0.8 + gen.intel * 0.5 + wEff + aEff + gen.stars * 8);
      const bossScore = Math.round(140 + gen.level * 5 + Math.random() * 80);

      if (myScore >= bossScore) {
        const expGain = 320 + gen.level * 22;
        const lvUp = grantExpToGeneral(gen, expGain);
        st.items.refine_stone = (st.items.refine_stone || 0) + 1;
        let bonusTxt = '炼化石×1';
        if (Math.random() < 0.45) {
          const eq = S().createEquip(Math.min(4, 2 + Math.floor(gen.level / 25)), 'horse', 1);
          st.equips.push(eq);
          bonusTxt += ` + 【${eq.refine}炼${eq.name}】`;
        }
        S().addLog(`👹 【擂台单挑大胜】${gen.name}（战力 ${myScore}）力压吕布部将（${bossScore}）！经验+${expGain}${lvUp > 0 ? `(升至Lv.${gen.level})` : ''}，获 ${bonusTxt}！`, 'good');
        S().save();
        return { ok: true, msg: `单挑大胜！经验+${expGain}，获 ${bonusTxt}` };
      } else {
        const expGain = 110;
        grantExpToGeneral(gen, expGain);
        S().addLog(`👹 【单挑惜败】${gen.name}（战力 ${myScore}）惜败于吕布擂台（${bossScore}），但实战获益，经验+${expGain}（不损一兵）！`, 'warn');
        S().save();
        return { ok: false, msg: `单挑惜败（${myScore} vs ${bossScore}），获实战经验 +${expGain}` };
      }
    }

    if (action === 'raid_npc') {
      const gen = st.generals.find(g => g.id === generalId && g.status === 'idle');
      if (!gen) return { ok: false, msg: '请选择一名空闲武将带队清剿/劫粮' };
      const power = S().calcArmyAttack(gen, city.troops, false);
      if (power.totalCount <= 0) return { ok: false, msg: '当前城池没有在城士兵' };
      st.npcCooldowns[cdKey] = st.gameSeconds + 360;
      const need = npc.raidPower || 1200;

      if (power.totalAtk >= need) {
        const gain = { wood: Math.round(need * 0.7), iron: Math.round(need * 0.65), food: Math.round(need * 1.1) };
        addResources(city, gain);
        grantExpToGeneral(gen, 240);
        st.npcRelations[npcId] = Math.max(-100, (st.npcRelations[npcId] || 0) - 15);
        let extra = '';
        if (Math.random() < 0.5) {
          const eq = S().createEquip(2, null, 1);
          st.equips.push(eq);
          extra = `，缴获【1炼${eq.name}】`;
        }
        S().addLog(`⚔️ 突袭【${npc.name}】粮队大捷！掠得木${gain.wood}/铁${gain.iron}/粮${gain.food}${extra}！`, 'good');
        S().save();
        return { ok: true, msg: `突袭大捷！掠得大量资源${extra}` };
      } else {
        const lost = applyTroopLoss(city.troops, 0.15);
        S().addLog(`💀 突袭【${npc.name}】受挫（我军总攻 ${power.totalAtk} < 需求 ${need}），损失 ${lost} 名士兵！`, 'danger');
        S().save();
        return { ok: false, msg: `突袭受挫（需总攻 ${need}），损兵 ${lost}` };
      }
    }

    return { ok: false, msg: '未知操作' };
  }

  // 处理奇遇事件决策
  function resolveRandomEvent(choiceKey) {
    const st = S().get();
    const city = S().getActiveCity();
    if (!st.activeEvent) return { ok: false, msg: '当前没有奇遇事件' };
    const ev = D().RANDOM_EVENTS.find(e => e.id === st.activeEvent);
    if (!ev) { st.activeEvent = null; return { ok: false, msg: '事件已失效' }; }

    const choice = choiceKey === 'A' ? ev.choiceA : ev.choiceB;
    if (choice.cost && !canAfford(city, choice.cost)) {
      return { ok: false, msg: '当前城池资源不足以选择该项' };
    }
    if (choice.cost) spend(city, choice.cost);

    const r = choice.reward || {};
    if (r.res) addResources(city, r.res);
    if (r.items) {
      Object.keys(r.items).forEach(k => { st.items[k] = (st.items[k] || 0) + r.items[k]; });
    }
    if (r.troops) {
      Object.keys(r.troops).forEach(u => { city.troops[u] = (city.troops[u] || 0) + r.troops[u]; });
    }
    if (r.healAll) {
      st.generals.forEach(g => { g.stamina = 100; g.loyalty = 100; });
    }
    if (r.equip) {
      st.equips.push(S().createEquip(r.equip.tier, null, r.equip.refine));
    }

    st.activeEvent = null;
    S().addLog(`✨ 奇遇【${ev.title}】已处理：${choice.label}`, 'good');
    S().save();
    return { ok: true, msg: '奇遇奖励已领取！' };
  }

  // 领取发展基金任务奖励
  function claimQuest(questId) {
    const st = S().get();
    const city = S().getActiveCity();
    if (st.claimedQuests.includes(questId)) return { ok: false, msg: '该奖励已领取' };
    const q = D().QUESTS.find(x => x.id === questId);
    if (!q || !q.check(st, S())) return { ok: false, msg: '尚未达成任务条件' };

    st.claimedQuests.push(questId);
    if (q.reward.res) addResources(city, q.reward.res);
    if (q.reward.items) {
      Object.keys(q.reward.items).forEach(k => { st.items[k] = (st.items[k] || 0) + q.reward.items[k]; });
    }
    S().addLog(`🎁 领取发展基金【${q.title}】奖励！`, 'good');
    S().save();
    return { ok: true, msg: `成功领取【${q.title}】奖励！` };
  }

  function triggerAiRaid() {
    const st = S().get();
    const city = st.cities[Math.floor(Math.random() * st.cities.length)];
    const pop = S().getTotalPop();
    const raidPower = Math.round(450 + pop * 18 + st.stats.maxBanditLv * 140);
    const cityDef = S().calcCityDefense(city);

    if (cityDef >= raidPower) {
      const bonus = Math.round(raidPower * 0.25);
      addResources(city, { wood: bonus, iron: bonus, food: bonus });
      S().addLog(`🛡️ 【守城大捷】周边流寇诸侯（战力 ${raidPower}）偷袭【${city.name}】，被我方城墙与守军（防御 ${cityDef}）击退，缴获木/铁/粮各 ${bonus}！`, 'good');
    } else {
      const cellarCap = S().getCellarCap(city);
      const stolenWood = Math.max(0, Math.round((city.res.wood - cellarCap) * 0.25));
      const stolenIron = Math.max(0, Math.round((city.res.iron - cellarCap) * 0.25));
      const stolenFood = Math.max(0, Math.round((city.res.food - cellarCap) * 0.25));
      city.res.wood -= stolenWood;
      city.res.iron -= stolenIron;
      city.res.food -= stolenFood;
      S().addLog(
        `🔥 【敌军掠夺】敌方偏师（战力 ${raidPower}）突袭【${city.name}】（守城力 ${cityDef}）。地窖保护了各 ${cellarCap} 资源，仅损失木${stolenWood}/铁${stolenIron}/粮${stolenFood}！`,
        'danger'
      );
    }
  }

  return {
    getMaxBuildQueue,
    upgradeField,
    upgradeBuilding,
    getAvailableUnits,
    researchUnit,
    recruitUnit,
    upgradeSmithTech,
    refineEquip,
    transferRefine,
    getMaxGenerals,
    refreshTavern,
    hireGeneral,
    equipToGeneral,
    unequipFromGeneral,
    setDefender,
    marryGenerals,
    dispatchMarch,
    useItem,
    exchangeItemInTreasury,
    sellEquipInTreasury,
    marketTrade,
    foundSubCity,
    interactNpc,
    resolveRandomEvent,
    claimQuest,
    tick
  };
})();
