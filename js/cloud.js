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

  function getStatus() {
    return { syncStatus, lastSyncAt, creds: getCreds() };
  }

  return {
    getCreds,
    clearCreds,
    registerAndUpload,
    loginAndDownload,
    uploadState,
    fetchLeaderboard,
    getStatus
  };
})();
