// 《方便面三国》Turso 云端数据库持久化与全服英雄榜模块 (HTTP Pipeline API)
window.FM = window.FM || {};

window.FM.CLOUD = (function () {
  const TURSO_URL = 'https://threekingdoms1-philipkok19900424.aws-ap-northeast-1.turso.io/v2/pipeline';
  const TURSO_TOKEN = 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTg0MjMzMTYsImlkIjoiMDFhMmJhNjEtZDQwMS03OTVlLWE0OWEtZWE2OWM5ODMwZGUzIiwia2lkIjoicjdoODcxUExPS2hxcWxzNGI5cExaTFM5UHEzNHFnU19JWHpJX01zUWd3OCIsInJpZCI6IjU2YTVhMzYxLWNmYmYtNGQzZi05NmNhLWZlYjllMWI1MGY1OSJ9.qzlmfT2OWsMJqZ8AboqDC1pNv67Tme60vw4c1IZtAXu7Avga9GPCMkZobyeipvt9o4P2lqTSduiB44eR2NERBg';
  const CREDS_KEY = 'fm_sanguo_cloud_creds_v1';

  let syncStatus = 'idle'; // 'idle' | 'syncing' | 'ok' | 'offline'
  let lastSyncAt = 0;

  // 轻量确定性哈希（避免明文存储 PIN）
  function hashPin(account, pin) {
    const str = `${account.toLowerCase()}::fm_sanguo::${pin}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'h_' + (h >>> 0).toString(16);
  }

  function getCreds() {
    try {
      const raw = localStorage.getItem(CREDS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setCreds(account, pinHash) {
    localStorage.setItem(CREDS_KEY, JSON.stringify({ account, pinHash }));
  }

  function clearCreds() {
    localStorage.removeItem(CREDS_KEY);
  }

  async function execSQL(sql, args) {
    const formattedArgs = (args || []).map(v => {
      if (v === null || v === undefined) return { type: 'null' };
      if (typeof v === 'number') {
        return Number.isInteger(v)
          ? { type: 'integer', value: String(v) }
          : { type: 'float', value: v };
      }
      return { type: 'text', value: String(v) };
    });

    const resp = await fetch(TURSO_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + TURSO_TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requests: [
          { type: 'execute', stmt: { sql, args: formattedArgs } },
          { type: 'close' }
        ]
      })
    });

    if (!resp.ok) {
      throw new Error('Turso HTTP ' + resp.status);
    }
    const data = await resp.json();
    const first = data.results && data.results[0];
    if (!first || first.type !== 'ok') {
      throw new Error((first && first.error && first.error.message) || 'Turso query error');
    }
    const result = first.response.result;
    const cols = (result.cols || []).map(c => c.name);
    const rows = (result.rows || []).map(r => {
      const obj = {};
      cols.forEach((c, idx) => {
        const cell = r[idx];
        if (!cell || cell.type === 'null') obj[c] = null;
        else if (cell.type === 'integer') obj[c] = Number(cell.value);
        else if (cell.type === 'float') obj[c] = Number(cell.value);
        else obj[c] = cell.value;
      });
      return obj;
    });
    return rows;
  }

  // 严格注册新账号（账号重复则拒绝，确保多玩家隔离）
  async function registerAccount(account, pin, stateObj) {
    const acc = (account || '').trim().toLowerCase();
    if (!acc || acc.length < 3 || acc.length > 24 || !/^[a-z0-9_]+$/.test(acc)) {
      return { ok: false, msg: '账号须为 3~24 位字母、数字或下划线' };
    }
    if (!pin || pin.length < 4) {
      return { ok: false, msg: '密码长度至少为 4 位' };
    }
    const pinHash = hashPin(acc, pin);
    syncStatus = 'syncing';
    try {
      const existing = await execSQL('SELECT account FROM fm_saves WHERE account = ?', [acc]);
      if (existing.length > 0) {
        syncStatus = 'idle';
        return { ok: false, msg: `账号【${acc}】已被注册，请更换账号或直接登录！` };
      }
      setCreds(acc, pinHash);
      const res = await uploadState(stateObj);
      if (res.ok) res.msg = `🎉 注册成功！账号【${acc}】已保存至云端数据库！`;
      return res;
    } catch (e) {
      syncStatus = 'offline';
      return { ok: false, msg: '连接云端数据库失败：' + e.message };
    }
  }

  // 注册或绑定云端账号并上传当前存档
  async function registerAndUpload(account, pin, stateObj) {
    const acc = (account || '').trim().toLowerCase();
    if (!acc || acc.length < 2 || acc.length > 24) {
      return { ok: false, msg: '账号长度需在 2~24 位之间' };
    }
    if (!pin || pin.length < 3) {
      return { ok: false, msg: '密码/PIN 至少需要 3 位' };
    }
    const pinHash = hashPin(acc, pin);
    syncStatus = 'syncing';
    try {
      const existing = await execSQL('SELECT account, pin_hash FROM fm_saves WHERE account = ?', [acc]);
      if (existing.length > 0 && existing[0].pin_hash !== pinHash) {
        syncStatus = 'idle';
        return { ok: false, msg: '该账号已存在且密码不匹配！请换一个账号或点击【云端登录】' };
      }
      setCreds(acc, pinHash);
      const res = await uploadState(stateObj);
      return res;
    } catch (e) {
      syncStatus = 'offline';
      return { ok: false, msg: '连接云端失败：' + e.message };
    }
  }

  // 云端账号登录并拉取存档
  async function loginAndDownload(account, pin) {
    const acc = (account || '').trim().toLowerCase();
    if (!acc || !pin) return { ok: false, msg: '请输入账号和密码' };
    const pinHash = hashPin(acc, pin);
    syncStatus = 'syncing';
    try {
      const rows = await execSQL('SELECT pin_hash, save_json, updated_at FROM fm_saves WHERE account = ?', [acc]);
      if (rows.length === 0) {
        syncStatus = 'idle';
        return { ok: false, msg: '未找到该云端账号，请先注册开局' };
      }
      if (rows[0].pin_hash !== pinHash) {
        syncStatus = 'idle';
        return { ok: false, msg: '密码错误，请重新输入' };
      }
      const parsed = JSON.parse(rows[0].save_json);
      setCreds(acc, pinHash);
      syncStatus = 'ok';
      lastSyncAt = Date.now();
      return { ok: true, msg: `欢迎归来！已从云端恢复【${parsed.lordName}】的存档`, state: parsed };
    } catch (e) {
      syncStatus = 'offline';
      return { ok: false, msg: '云端读档失败：' + e.message };
    }
  }

  // 自动/手动同步当前存档到 Turso
  async function uploadState(stateObj) {
    const creds = getCreds();
    if (!creds || !stateObj) return { ok: false, msg: '尚未绑定云端账号' };
    syncStatus = 'syncing';
    try {
      const S = window.FM.STATE;
      const totalPop = S.getTotalPop();
      const maxBandit = (stateObj.stats && stateObj.stats.maxBanditLv) || 0;
      const citiesCount = (stateObj.cities && stateObj.cities.length) || 1;
      const unified = stateObj.stats && stateObj.stats.unified ? 1 : 0;
      const now = Date.now();
      const saveJson = JSON.stringify(stateObj);

      await execSQL(
        `INSERT INTO fm_saves (account, pin_hash, lord_name, faction, total_pop, max_bandit, cities_count, unified, save_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account) DO UPDATE SET
           lord_name = excluded.lord_name,
           faction = excluded.faction,
           total_pop = excluded.total_pop,
           max_bandit = excluded.max_bandit,
           cities_count = excluded.cities_count,
           unified = excluded.unified,
           save_json = excluded.save_json,
           updated_at = excluded.updated_at`,
        [creds.account, creds.pinHash, stateObj.lordName, stateObj.faction, totalPop, maxBandit, citiesCount, unified, saveJson, now]
      );
      syncStatus = 'ok';
      lastSyncAt = now;
      return { ok: true, msg: '☁️ 已同步至 Turso 云端数据库！' };
    } catch (e) {
      syncStatus = 'offline';
      return { ok: false, msg: '云端同步失败（已保留本地存档）：' + e.message };
    }
  }

  // 拉取全服英雄榜 + 混排内置 NPC 霸主
  async function fetchLeaderboard() {
    const npcLegends = [
      { lord_name: '曹操 (NPC霸主)', faction: 'wei', total_pop: 920, max_bandit: 36, cities_count: 4, unified: 0, isNpc: true },
      { lord_name: '刘备 (NPC霸主)', faction: 'shu', total_pop: 780, max_bandit: 32, cities_count: 3, unified: 0, isNpc: true },
      { lord_name: '孙权 (NPC霸主)', faction: 'wu', total_pop: 840, max_bandit: 34, cities_count: 3, unified: 0, isNpc: true },
      { lord_name: '吕布 (NPC战神)', faction: 'wei', total_pop: 460, max_bandit: 40, cities_count: 2, unified: 0, isNpc: true },
      { lord_name: '袁绍 (NPC盟主)', faction: 'wei', total_pop: 620, max_bandit: 24, cities_count: 3, unified: 0, isNpc: true }
    ];
    try {
      const rows = await execSQL(
        'SELECT account, lord_name, faction, total_pop, max_bandit, cities_count, unified, updated_at FROM fm_saves ORDER BY unified DESC, total_pop DESC, max_bandit DESC LIMIT 30',
        []
      );
      const merged = [...rows, ...npcLegends].sort((a, b) =>
        (b.unified - a.unified) || (b.total_pop - a.total_pop) || (b.max_bandit - a.max_bandit)
      );
      return { ok: true, rows: merged };
    } catch (e) {
      return { ok: false, rows: npcLegends, msg: e.message };
    }
  }

  // GM 后台：拉取所有玩家完整存档列表
  async function adminListAllSaves() {
    try {
      const rows = await execSQL(
        'SELECT account, lord_name, faction, total_pop, max_bandit, cities_count, unified, save_json, updated_at FROM fm_saves ORDER BY updated_at DESC LIMIT 100',
        []
      );
      return { ok: true, rows };
    } catch (e) {
      return { ok: false, rows: [], msg: e.message };
    }
  }

  // GM 后台：直接写回指定玩家存档
  async function adminSavePlayer(account, stateObj) {
    try {
      const totalPop = stateObj.cities.reduce((sum, c) => {
        let p = 10;
        c.fields.forEach(f => { p += f.level * 2; });
        Object.keys(c.buildings).forEach(k => { p += (c.buildings[k] || 0) * 2; });
        return sum + p;
      }, 0) + (stateObj.popBonus || 0);
      const maxBandit = (stateObj.stats && stateObj.stats.maxBanditLv) || 0;
      const citiesCount = (stateObj.cities && stateObj.cities.length) || 1;
      const unified = stateObj.stats && stateObj.stats.unified ? 1 : 0;
      const now = Date.now();
      await execSQL(
        `UPDATE fm_saves SET lord_name=?, faction=?, total_pop=?, max_bandit=?, cities_count=?, unified=?, save_json=?, updated_at=? WHERE account=?`,
        [stateObj.lordName, stateObj.faction, totalPop, maxBandit, citiesCount, unified, JSON.stringify(stateObj), now, account]
      );
      return { ok: true, msg: `✅ 已将【${stateObj.lordName}】修改写回 Turso 云端！` };
    } catch (e) {
      return { ok: false, msg: '写入失败：' + e.message };
    }
  }

  // ===== 多人共享 20x20 世界地图 (400格) API =====
  let mapCache = null;

  async function fetchWorldMap(force) {
    if (mapCache && !force) return { ok: true, tiles: mapCache };
    try {
      const rows = await execSQL('SELECT * FROM fm_world_map ORDER BY id ASC', []);
      mapCache = rows;
      return { ok: true, tiles: rows };
    } catch (e) {
      return { ok: false, tiles: mapCache || [], msg: e.message };
    }
  }

  async function updateMapTile(tileId, patch) {
    try {
      const sets = [];
      const args = [];
      Object.keys(patch).forEach(k => { sets.push(`${k} = ?`); args.push(patch[k]); });
      sets.push('updated_at = ?');
      args.push(Date.now());
      args.push(tileId);
      await execSQL(`UPDATE fm_world_map SET ${sets.join(', ')} WHERE id = ?`, args);
      if (mapCache) {
        const t = mapCache.find(x => x.id === tileId);
        if (t) Object.assign(t, patch, { updated_at: Date.now() });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: e.message };
    }
  }

  async function claimStartingTile(account, lordName, faction, cityName) {
    try {
      const rows = await execSQL("SELECT id, x, y FROM fm_world_map WHERE tile_type = 'empty' LIMIT 1", []);
      if (!rows.length) return { ok: false };
      const t = rows[0];
      await updateMapTile(t.id, {
        tile_type: 'player_city',
        sub_type: 'capital',
        name: cityName,
        level: 1,
        owner_account: account,
        owner_name: lordName,
        faction,
        defense: 1200,
        layout: '4-4-6'
      });
      return { ok: true, tileId: t.id, x: t.x, y: t.y };
    } catch (e) {
      return { ok: false, msg: e.message };
    }
  }

  // GM 后台：永久删除指定账号及释放其在大地图的领地
  async function adminDeletePlayer(account) {
    try {
      await execSQL('DELETE FROM fm_saves WHERE account = ?', [account]);
      await execSQL(
        "UPDATE fm_world_map SET tile_type='empty', sub_type='plain', name='可建城空地(4-4-6)', level=1, owner_account='', owner_name='无主', faction='none', defense=0, updated_at=? WHERE owner_account=? AND tile_type='player_city'",
        [Date.now(), account]
      );
      await execSQL(
        "UPDATE fm_world_map SET owner_account='', owner_name='山贼守军', faction='npc', updated_at=? WHERE owner_account=? AND tile_type='resource'",
        [Date.now(), account]
      );
      mapCache = null;
      return { ok: true, msg: `🗑️ 已永久删除账号【${account}】并释放其大地图领地！` };
    } catch (e) {
      return { ok: false, msg: '删除失败：' + e.message };
    }
  }

  // GM 后台：将指定账号重置为从 0 开始（保留账号密码，释放多城领地）
  async function adminResetPlayer(account, freshState) {
    try {
      await execSQL(
        "UPDATE fm_world_map SET tile_type='empty', sub_type='plain', name='可建城空地(4-4-6)', level=1, owner_account='', owner_name='无主', faction='none', defense=0, updated_at=? WHERE owner_account=? AND tile_type='player_city'",
        [Date.now(), account]
      );
      await execSQL(
        "UPDATE fm_world_map SET owner_account='', owner_name='山贼守军', faction='npc', updated_at=? WHERE owner_account=? AND tile_type='resource'",
        [Date.now(), account]
      );
      const t = await claimStartingTile(account, freshState.lordName, freshState.faction, freshState.cities[0].name);
      if (t && t.ok) freshState.cities[0].mapTileId = t.tileId;
      mapCache = null;
      const res = await adminSavePlayer(account, freshState);
      if (res.ok) res.msg = `🔄 已将账号【${account}】完全重置为从 0 开始！`;
      return res;
    } catch (e) {
      return { ok: false, msg: '重置失败：' + e.message };
    }
  }

  // ===== Turso 全服世界 BOSS（共享血条 + 伤害排行） =====
  async function fetchWorldBoss() {
    const dayKey = window.FM.STATE.getTodayStr();
    const tpl = window.FM.EXT.getTodayBossTemplate();
    try {
      const rows = await execSQL('SELECT * FROM fm_world_boss WHERE day_key = ?', [dayKey]);
      if (rows.length > 0) {
        const b = rows[0];
        b.dmgMap = JSON.parse(b.dmg_json || '{}');
        return { ok: true, boss: b };
      }
      await execSQL(
        'INSERT OR IGNORE INTO fm_world_boss (day_key, boss_name, boss_class, max_hp, cur_hp, dmg_json, updated_at) VALUES (?,?,?,?,?,?,?)',
        [dayKey, tpl.name, tpl.bossClass, tpl.maxHp, tpl.maxHp, '{}', Date.now()]
      );
      return {
        ok: true,
        boss: { day_key: dayKey, boss_name: tpl.name, boss_class: tpl.bossClass, max_hp: tpl.maxHp, cur_hp: tpl.maxHp, dmgMap: {} }
      };
    } catch (e) {
      return {
        ok: false,
        boss: { day_key: dayKey, boss_name: tpl.name, boss_class: tpl.bossClass, max_hp: tpl.maxHp, cur_hp: tpl.maxHp, dmgMap: {} },
        msg: e.message
      };
    }
  }

  async function attackWorldBossCloud(lordName, faction, damage) {
    const res = await fetchWorldBoss();
    const b = res.boss;
    const newHp = Math.max(0, b.cur_hp - damage);
    const dmgMap = b.dmgMap || {};
    const cur = dmgMap[lordName] || { dmg: 0, faction };
    cur.dmg += damage;
    dmgMap[lordName] = cur;
    try {
      await execSQL(
        'UPDATE fm_world_boss SET cur_hp = ?, dmg_json = ?, updated_at = ? WHERE day_key = ?',
        [newHp, JSON.stringify(dmgMap), Date.now(), b.day_key]
      );
      b.cur_hp = newHp;
      b.dmgMap = dmgMap;
      return { ok: true, boss: b, killed: newHp === 0 && b.cur_hp >= 0 };
    } catch (e) {
      return { ok: false, boss: b, msg: e.message };
    }
  }

  // ===== Turso 全服公屏聊天 & 欧皇喜报 =====
  async function fetchGlobalChat() {
    try {
      const rows = await execSQL('SELECT * FROM fm_chat ORDER BY id DESC LIMIT 30', []);
      return { ok: true, messages: rows };
    } catch (e) {
      return { ok: false, messages: [], msg: e.message };
    }
  }

  async function sendGlobalChat(lordName, faction, content, msgType) {
    const creds = getCreds();
    const acc = creds ? creds.account : 'guest';
    const clean = (content || '').trim().slice(0, 120);
    if (!clean) return { ok: false, msg: '请输入聊天内容' };
    try {
      await execSQL(
        'INSERT INTO fm_chat (account, lord_name, faction, msg_type, content, created_at) VALUES (?,?,?,?,?,?)',
        [acc, lordName, faction, msgType || 'chat', clean, Date.now()]
      );
      return { ok: true, msg: '已发送至全服公屏' };
    } catch (e) {
      return { ok: false, msg: '发送失败：' + e.message };
    }
  }

  function getCachedMap() { return mapCache || []; }

  function getStatus() {
    return { syncStatus, lastSyncAt, creds: getCreds() };
  }

  return {
    getCreds,
    clearCreds,
    registerAccount,
    registerAndUpload,
    loginAndDownload,
    uploadState,
    fetchLeaderboard,
    adminListAllSaves,
    adminSavePlayer,
    adminDeletePlayer,
    adminResetPlayer,
    fetchWorldMap,
    updateMapTile,
    claimStartingTile,
    fetchWorldBoss,
    attackWorldBossCloud,
    fetchGlobalChat,
    sendGlobalChat,
    getCachedMap,
    getStatus
  };
})();
