// 《方便面三国》移动端+桌面端交互界面渲染、NPC互动、奇遇事件与Turso云存档界面
window.FM = window.FM || {};

window.FM.UI = (function () {
  const S = () => window.FM.STATE;
  const D = () => window.FM.DATA;
  const E = () => window.FM.ENGINE;
  const C = () => window.FM.CLOUD;

  let activeTab = 'outer';
  let selectedFaction = 'wei';
  let selectedBanditLv = 1;
  let lastQueueSig = '';
  let cachedLeaderboard = null;

  function $(id) { return document.getElementById(id); }

  function fmtNum(n) {
    return Math.floor(n || 0).toLocaleString('zh-CN');
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}分${r}秒` : `${r}秒`;
  }

  function toast(msg, isErr) {
    const box = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function act(result, shouldRender) {
    if (!result) return;
    toast(result.msg, !result.ok);
    if (shouldRender !== false) {
      updateTopbar();
      renderTab();
    }
  }

  function openModal(title, html) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-overlay').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-overlay').classList.add('hidden');
  }

  // ===== 新手选国 / 云端登录界面 =====
  function showSetup() {
    $('topbar').classList.add('hidden');
    $('app-shell').classList.add('hidden');
    $('mobile-nav').classList.add('hidden');
    $('event-banner').classList.add('hidden');
    $('setup-overlay').classList.remove('hidden');

    const picker = $('faction-picker');
    picker.innerHTML = Object.values(D().FACTIONS).map(f => `
      <div class="faction-card ${selectedFaction === f.id ? 'selected' : ''}"
           data-faction="${f.id}"
           style="border-color:${selectedFaction === f.id ? f.color : ''};background:${selectedFaction === f.id ? f.bg : '#fff'}">
        <div class="card-title" style="color:${f.color}">${f.name} · ${f.ruler}</div>
        <p style="margin:6px 0;font-size:13px">${f.slogan}</p>
        <div class="muted">特性：${f.trait}</div>
      </div>
    `).join('');

    picker.querySelectorAll('.faction-card').forEach(card => {
      card.onclick = () => {
        selectedFaction = card.dataset.faction;
        showSetup();
      };
    });
  }

  function enterGame() {
    $('setup-overlay').classList.add('hidden');
    $('topbar').classList.remove('hidden');
    $('app-shell').classList.remove('hidden');
    $('mobile-nav').classList.remove('hidden');
    updateTopbar();
    renderTab();
  }

  // ===== 顶部栏、红点、奇遇横幅、队列实时刷新 =====
  function updateTopbar() {
    const st = S().get();
    if (!st) return;
    const city = S().getActiveCity();
    const fac = D().FACTIONS[st.faction];
    const prod = S().getCityProduction(city);
    const cap = S().getWarehouseCap(city);

    const badge = $('faction-badge');
    badge.textContent = fac.name;
    badge.style.background = fac.color;
    $('lord-name').textContent = st.lordName;
    $('pop-badge').textContent = `👥 ${S().getTotalPop()}`;

    const sel = $('city-select');
    if (sel.options.length !== st.cities.length || sel.value !== city.id) {
      sel.innerHTML = st.cities.map(c =>
        `<option value="${c.id}" ${c.id === city.id ? 'selected' : ''}>${c.isFamous ? '👑' : '🏯'} ${c.name} (${c.layout.wood}-${c.layout.iron}-${c.layout.food})</option>`
      ).join('');
    }

    $('res-wood').textContent = `${fmtNum(city.res.wood)}/${fmtNum(cap)}`;
    $('res-iron').textContent = `${fmtNum(city.res.iron)}/${fmtNum(cap)}`;
    $('res-food').textContent = `${fmtNum(city.res.food)}/${fmtNum(cap)}`;

    $('rate-wood').textContent = `+${prod.wood}/时`;
    $('rate-iron').textContent = `+${prod.iron}/时`;
    const rFood = $('rate-food');
    rFood.textContent = `${prod.foodNet >= 0 ? '+' : ''}${prod.foodNet}/时`;
    rFood.className = prod.foodNet < 0 ? 'neg' : '';

    // 云存档按钮状态
    const cs = C().getStatus();
    const cBtn = $('btn-save-modal');
    if (cs.creds) {
      cBtn.textContent = cs.syncStatus === 'syncing' ? '☁️ 同步中' : cs.syncStatus === 'offline' ? '📴 离线' : `☁️ ${cs.creds.account}`;
    } else {
      cBtn.textContent = '☁️ 绑定云档';
    }

    const buffPill = $('star-buff-pill');
    if (S().isStarBuffActive()) {
      buffPill.classList.remove('hidden');
      buffPill.textContent = `💎 ${fmtSec(st.starBuffUntil - st.gameSeconds)}`;
    } else {
      buffPill.classList.add('hidden');
    }

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === st.speed);
    });

    // 奇遇事件悬浮条
    const evBanner = $('event-banner');
    if (st.activeEvent) {
      const ev = D().RANDOM_EVENTS.find(e => e.id === st.activeEvent);
      if (ev) {
        $('event-banner-text').textContent = `✨ 奇遇触发：${ev.title}`;
        evBanner.classList.remove('hidden');
      }
    } else {
      evBanner.classList.add('hidden');
    }

    // 发展基金红点
    const hasClaimable = D().QUESTS.some(q => !st.claimedQuests.includes(q.id) && q.check(st, S()));
    $('quest-dot-pc').classList.toggle('hidden', !hasClaimable);
    $('quest-dot-mb').classList.toggle('hidden', !hasClaimable);

    // 侧边 & 手机端抽屉实时队列
    const chips = [];
    city.buildQueue.forEach(q => {
      chips.push(`<div class="queue-chip">🏗️ ${q.name} <small class="muted">余 ${fmtSec(q.finishAt - st.gameSeconds)}</small></div>`);
    });
    city.trainQueue.forEach(q => {
      chips.push(`<div class="queue-chip">⛺ 征 ${q.name} ×${q.remaining} <small class="muted">(${q.secPerUnit}s/兵)</small></div>`);
    });
    st.marches.forEach(m => {
      const icon = m.phase === 'going' ? '🚩 出征' : '🏠 返程';
      chips.push(`<div class="queue-chip">${icon} ${m.targetName} <small class="muted">${m.generalName} · ${fmtSec(m.finishAt - st.gameSeconds)}</small></div>`);
    });
    const qHtml = chips.length ? chips.join('') : '<div class="muted">暂无进行中的队列</div>';
    $('sidebar-queues').innerHTML = qHtml;
    $('mobile-queues').innerHTML = qHtml;

    const sig = `${city.buildQueue.length}_${city.trainQueue.length}_${st.marches.length}_${st.logs.length}_${st.cities.length}_${st.activeEvent || ''}`;
    if (lastQueueSig && lastQueueSig !== sig) {
      renderTab();
    }
    lastQueueSig = sig;
  }

  // ===== 主页签路由 =====
  function switchTab(tab) {
    activeTab = tab;
    $('more-drawer').classList.add('hidden');
    renderTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderTab() {
    const st = S().get();
    if (!st) return;

    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === activeTab);
    });
    document.querySelectorAll('.mnav-btn').forEach(b => {
      const mt = b.dataset.mtab;
      const isAct = mt === activeTab || (mt === 'outer' && activeTab === 'inner') ||
        (mt === 'more' && !['outer', 'inner', 'military', 'bandits', 'npcs'].includes(activeTab));
      b.classList.toggle('active', isAct);
    });

    const el = $('main-content');
    if (activeTab === 'outer') el.innerHTML = viewOuter();
    else if (activeTab === 'inner') el.innerHTML = viewInner();
    else if (activeTab === 'military') el.innerHTML = viewMilitary();
    else if (activeTab === 'generals') el.innerHTML = viewGenerals();
    else if (activeTab === 'smith') el.innerHTML = viewSmith();
    else if (activeTab === 'bandits') el.innerHTML = viewBandits();
    else if (activeTab === 'npcs') el.innerHTML = viewNpcs();
    else if (activeTab === 'quests') el.innerHTML = viewQuests();
    else if (activeTab === 'world') el.innerHTML = viewWorld();
    else if (activeTab === 'treasury') el.innerHTML = viewTreasury();
    else if (activeTab === 'rank') el.innerHTML = viewRank();
    else if (activeTab === 'logs') el.innerHTML = viewLogs();

    bindTabEvents();
  }

  function citySubSwitchHtml() {
    return `
      <div class="sub-switch">
        <button class="btn btn-sm ${activeTab === 'outer' ? 'btn-primary' : ''}" data-act="go-tab" data-tab="outer">🌾 城外资源田</button>
        <button class="btn btn-sm ${activeTab === 'inner' ? 'btn-primary' : ''}" data-act="go-tab" data-tab="inner">🏛️ 城内建筑</button>
      </div>
    `;
  }

  // --- 1. 城外资源田 ---
  function viewOuter() {
    const city = S().getActiveCity();
    const prod = S().getCityProduction(city);
    const l = city.layout;
    return `
      ${citySubSwitchHtml()}
      <div class="section-head">
        <div>
          <h2>🌾 城外资源田 · ${city.name}（${l.wood}-${l.iron}-${l.food} 格局）</h2>
          <div class="muted">粮总产 ${prod.foodGross}/时 - 人口 ${prod.pop} - 军粮 ${prod.armyUpkeep} = 净剩 <strong class="${prod.foodNet < 0 ? 'text-danger' : 'text-good'}">${prod.foodNet}/时</strong></div>
        </div>
        <span class="tag">上限 Lv.${city.maxBuildLv}</span>
      </div>
      <div class="grid-fields">
        ${city.fields.map((f, idx) => {
          const tpl = D().RESOURCE_FIELDS[f.type];
          const curProd = S().getFieldHourlyProd(f.type, f.level);
          const nextProd = S().getFieldHourlyProd(f.type, f.level + 1);
          const cost = S().getFieldCost(f.type, f.level + 1);
          const sec = S().getBuildTime(tpl.baseTime, f.level + 1, city);
          const busy = city.buildQueue.some(q => q.targetType === 'field' && q.key === idx);
          const isMax = f.level >= city.maxBuildLv;
          return `
            <div class="card">
              <div class="card-title">
                <span>${tpl.icon} ${tpl.name} #${idx + 1}</span>
                <span class="tag">Lv.${f.level}</span>
              </div>
              <div class="muted"><strong>${curProd}</strong>/时 ${isMax ? '' : `→ ${nextProd}`}</div>
              ${isMax ? '<div class="text-good">已满级</div>' : `
                <div class="cost-line">
                  <span>🌲${cost.wood}</span><span>⛏️${cost.iron}</span><span>🌾${cost.food}</span><span>⏱️${sec}s</span>
                </div>
                <button class="btn btn-primary btn-sm" data-act="up-field" data-idx="${idx}" ${busy ? 'disabled' : ''}>
                  ${busy ? '升级中...' : `升至 Lv.${f.level + 1}`}
                </button>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 2. 城内建筑 ---
  function viewInner() {
    const city = S().getActiveCity();
    const cellarCap = S().getCellarCap(city);
    const cityDef = S().calcCityDefense(city);
    return `
      ${citySubSwitchHtml()}
      <div class="section-head">
        <div>
          <h2>🏛️ 城内建筑 · ${city.name}</h2>
          <div class="muted">仓库 ${fmtNum(S().getWarehouseCap(city))} · 地窖藏 ${fmtNum(cellarCap)} · 守城力 <strong>${fmtNum(cityDef)}</strong></div>
        </div>
        <span class="tag">队列 ${city.buildQueue.length}/${E().getMaxBuildQueue()}</span>
      </div>
      <div class="grid-cards">
        ${Object.values(D().BUILDINGS).map(b => {
          const lv = city.buildings[b.id] || 0;
          const maxLv = Math.min(city.maxBuildLv, b.maxLevel);
          const isMax = lv >= maxLv;
          const cost = S().getBuildingCost(b.id, lv + 1);
          const sec = S().getBuildTime(b.baseTime, lv + 1, city);
          const busy = city.buildQueue.some(q => q.targetType === 'building' && q.key === b.id);
          const needOffice = b.id !== 'office' && (lv + 1) > city.buildings.office;
          return `
            <div class="card">
              <div class="card-title">
                <span>${b.icon} ${b.name}</span>
                <span class="tag">Lv.${lv}/${maxLv}</span>
              </div>
              <div class="muted">${b.desc}</div>
              ${isMax ? '<div class="text-good">已满级</div>' : `
                <div class="cost-line">
                  <span>🌲${cost.wood}</span><span>⛏️${cost.iron}</span><span>🌾${cost.food}</span><span>⏱️${sec}s</span>
                </div>
                <button class="btn btn-primary btn-sm" data-act="up-build" data-key="${b.id}" ${busy || needOffice ? 'disabled' : ''}>
                  ${busy ? '升级中...' : needOffice ? `需官府 Lv.${lv + 1}` : `升至 Lv.${lv + 1}`}
                </button>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 3. 军事征兵 ---
  function viewMilitary() {
    const st = S().get();
    const city = S().getActiveCity();
    const units = E().getAvailableUnits();
    return `
      <div class="section-head">
        <div>
          <h2>⚔️ 讲武堂研发 & 兵营征兵</h2>
          <div class="muted">讲武堂 Lv.${city.buildings.academy} · 兵营 Lv.${city.buildings.barracks} · 行军速度取决于队中最慢兵种</div>
        </div>
      </div>
      <div class="grid-cards">
        ${units.map(u => {
          const unlocked = st.researchedUnits.includes(u.id);
          const owned = city.troops[u.id] || 0;
          const discount = (st.faction === 'wu' && u.id === 'danyang') ? 0.85 : 1;
          const cWood = Math.round(u.cost.wood * discount);
          const cIron = Math.round(u.cost.iron * discount);
          const cFood = Math.round(u.cost.food * discount);
          return `
            <div class="card ${unlocked ? '' : 'highlight'}">
              <div class="card-title">
                <span>${u.icon} ${u.name} <small class="muted">[${u.type}]</small></span>
                <span class="tag">现役 ${owned}</span>
              </div>
              <div class="cost-line">
                <span>攻 <strong>${u.atk}</strong></span>
                <span>防 ${u.def}</span>
                <span>速 ${u.speed}</span>
                <span>负重 ${u.carry}</span>
                <span>粮耗 ${u.foodUpkeep}</span>
              </div>
              <div class="muted">${u.desc}</div>
              ${unlocked ? `
                <div class="cost-line">单兵：🌲${cWood} ⛏️${cIron} 🌾${cFood}</div>
                <div class="form-row" style="margin:4px 0 0">
                  <input type="number" min="1" value="10" id="rec-${u.id}" style="width:76px" />
                  <button class="btn btn-primary btn-sm" data-act="recruit" data-uid="${u.id}">征兵</button>
                  <button class="btn btn-sm" data-act="recruit-max" data-uid="${u.id}">最大</button>
                </div>
              ` : `
                <div class="cost-line">需讲武堂 Lv.${u.academyReq}：🌲${u.researchCost.wood} ⛏️${u.researchCost.iron} 🌾${u.researchCost.food}</div>
                <button class="btn btn-good btn-sm" data-act="research" data-uid="${u.id}" ${city.buildings.academy < u.academyReq ? 'disabled' : ''}>
                  📜 讲武堂研发
                </button>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 4. 武将配种 ---
  function viewGenerals() {
    const st = S().get();
    const city = S().getActiveCity();
    const idleGens = st.generals.filter(g => g.status === 'idle');
    return `
      <div class="section-head">
        <div>
          <h2>🎖️ 武将府 · 茅庐招贤 · 结婚配种</h2>
          <div class="muted">武将 ${st.generals.length}/${E().getMaxGenerals()} · 1星=+1%部队攻 · 成长值决定升级涨幅</div>
        </div>
        <button class="btn btn-primary btn-sm" data-act="refresh-tavern">🏮 寻访茅庐</button>
      </div>

      <div class="split-panel">
        <div class="box">
          <h3>⚔️ 麾下武将</h3>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${st.generals.map(g => {
              const isDef = city.defenderId === g.id;
              const expNeed = S().getGenExpNeed(g.level);
              return `
                <div class="card ${isDef ? 'highlight' : ''}">
                  <div class="card-title">
                    <span>${g.gender === '女' ? '👩' : '🧔'} ${g.name} <small class="muted">[${g.title}·${g.generation}代]</small></span>
                    <div>
                      <span class="tag tag-star">★${g.stars} (+${g.stars}%)</span>
                      <span class="tag">Lv.${g.level}</span>
                      ${isDef ? '<span class="tag tag-good">守将</span>' : ''}
                      ${g.status === 'marching' ? '<span class="tag tag-danger">出征</span>' : ''}
                    </div>
                  </div>
                  <div class="cost-line">
                    <span>成长 <strong>${g.growth}</strong></span>
                    <span>攻<strong>${g.atk}</strong></span>
                    <span>防<strong>${g.def}</strong></span>
                    <span>智<strong>${g.intel}</strong></span>
                    <span>体${Math.floor(g.stamina)}%</span>
                    <span>忠${g.loyalty}%</span>
                    <span>经${g.exp}/${expNeed}</span>
                  </div>
                  <div class="cost-line">
                    <span>武：${g.equip.weapon ? `<span class="tag tag-refine">${g.equip.weapon.refine > 0 ? g.equip.weapon.refine + '炼' : ''}${g.equip.weapon.name}</span> <a href="#" data-act="unequip" data-gid="${g.id}" data-slot="weapon">卸</a>` : '无'}</span>
                    <span>防：${g.equip.armor ? `<span class="tag tag-refine">${g.equip.armor.refine > 0 ? g.equip.armor.refine + '炼' : ''}${g.equip.armor.name}</span> <a href="#" data-act="unequip" data-gid="${g.id}" data-slot="armor">卸</a>` : '无'}</span>
                    <span>马：${g.equip.horse ? `<span class="tag tag-refine">${g.equip.horse.refine > 0 ? g.equip.horse.refine + '炼' : ''}${g.equip.horse.name}</span> <a href="#" data-act="unequip" data-gid="${g.id}" data-slot="horse">卸</a>` : '无'}</span>
                  </div>
                  <div class="form-row" style="margin:2px 0 0">
                    <button class="btn btn-sm" data-act="open-equip-modal" data-gid="${g.id}" ${g.status !== 'idle' ? 'disabled' : ''}>🛡️ 穿装备</button>
                    <button class="btn btn-sm" data-act="set-defender" data-gid="${g.id}" ${isDef ? 'disabled' : ''}>🏰 守城</button>
                    <button class="btn btn-sm" data-act="use-pill" data-gid="${g.id}">💊 大还丹(${st.items.heal_pill || 0})</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="box">
            <h3>💍 武将结婚配种</h3>
            <p class="muted" style="margin-bottom:8px">一男一女 · 主将≥50级 · 副将≥20级 · 满体满忠 → 合体诞下更高星、高成长多代神将！</p>
            <div class="form-row">
              <label>主将：</label>
              <select id="marry-main" style="flex:1">
                ${idleGens.map(g => `<option value="${g.id}">${g.name} (${g.gender} Lv.${g.level} ★${g.stars} 成长${g.growth})</option>`).join('')}
              </select>
            </div>
            <div class="form-row">
              <label>副将：</label>
              <select id="marry-sub" style="flex:1">
                ${idleGens.map((g, i) => `<option value="${g.id}" ${i === 1 ? 'selected' : ''}>${g.name} (${g.gender} Lv.${g.level} ★${g.stars} 成长${g.growth})</option>`).join('')}
              </select>
            </div>
            <div class="form-row">
              <label>偏重：</label>
              <select id="marry-focus" style="flex:1">
                <option value="atk">攻击（刷山/出征）</option>
                <option value="def">防御（守城）</option>
                <option value="intel">智谋（综合）</option>
              </select>
            </div>
            <button class="btn btn-primary" data-act="do-marry">💍 喜结连理 · 培育后代</button>
          </div>

          <div class="box">
            <h3>🏮 茅庐在野名将（Lv.${city.buildings.tavern}）</h3>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${st.tavernPool.length === 0 ? '<div class="muted">暂无在野武将，点击右上角寻访。</div>' : st.tavernPool.map((g, idx) => `
                <div class="card">
                  <div class="card-title">
                    <span>${g.gender === '女' ? '👩' : '🧔'} ${g.name} [${g.title}]</span>
                    <span class="tag tag-star">★${g.stars} · 成长 ${g.growth}</span>
                  </div>
                  <div class="cost-line">
                    <span>攻${g.atk} 防${g.def} 智${g.intel}</span>
                    <span>🌲${150 * g.stars} ⛏️${150 * g.stars} 🌾${220 * g.stars}</span>
                  </div>
                  <button class="btn btn-good btn-sm" data-act="hire-gen" data-idx="${idx}">招募麾下</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // --- 5. 铁匠炼化 ---
  function viewSmith() {
    const st = S().get();
    const allEquips = [];
    st.equips.forEach(e => allEquips.push({ eq: e, owner: '背包', inBag: true }));
    st.generals.forEach(g => {
      ['weapon', 'armor', 'horse'].forEach(slot => {
        if (g.equip[slot]) allEquips.push({ eq: g.equip[slot], owner: g.name, inBag: false });
      });
    });

    const atkMult = Math.pow(1.42, st.smithTech.atk);
    const defMult = Math.pow(1.42, st.smithTech.def);
    const bagRefined = st.equips.filter(e => e.refine > 0);

    return `
      <div class="section-head">
        <div>
          <h2>⚒️ 铁匠铺 · 装备炼化 & 初炼属性转移</h2>
          <div class="muted">持有炼化石 <strong>🔮 ${st.items.refine_stone || 0}</strong> · 技巧：1阶装备炼化成功率 88%，高炼后转移给高阶神装！</div>
        </div>
      </div>

      <div class="grid-cards" style="margin-bottom:12px">
        <div class="card">
          <div class="card-title"><span>⚔️ 部队攻击强化</span><span class="tag">Lv.${st.smithTech.atk} (+${st.smithTech.atk * 2}%)</span></div>
          <div class="cost-line">🌲${Math.round(200 * atkMult)} ⛏️${Math.round(280 * atkMult)} 🌾${Math.round(150 * atkMult)}</div>
          <button class="btn btn-primary btn-sm" data-act="up-smith" data-key="atk">升级攻击科技</button>
        </div>
        <div class="card">
          <div class="card-title"><span>🛡️ 部队防御强化</span><span class="tag">Lv.${st.smithTech.def} (+${st.smithTech.def * 2}%)</span></div>
          <div class="cost-line">🌲${Math.round(200 * defMult)} ⛏️${Math.round(280 * defMult)} 🌾${Math.round(150 * defMult)}</div>
          <button class="btn btn-primary btn-sm" data-act="up-smith" data-key="def">升级防御科技</button>
        </div>
      </div>

      <div class="box highlight" style="margin-bottom:12px">
        <h3>✨ 初炼/高炼属性转移（消耗 🔮1，100% 继承）</h3>
        <div class="form-row">
          <select id="trans-src" style="flex:1">
            ${bagRefined.length ? bagRefined.map(e => `<option value="${e.id}">[${e.refine}炼] ${e.name} (${e.tier}阶·${e.slot})</option>`).join('') : '<option value="">背包暂无带炼化装备</option>'}
          </select>
          <span>➡️</span>
          <select id="trans-tgt" style="flex:1">
            ${allEquips.map(x => `<option value="${x.eq.id}">[${x.eq.refine}炼] ${x.eq.name} (${x.eq.tier}阶·${x.eq.slot}·${x.owner})</option>`).join('')}
          </select>
          <button class="btn btn-primary btn-sm" data-act="do-transfer">✨ 转移属性</button>
        </div>
      </div>

      <div class="box">
        <h3>🔨 装备炼化（每炼 +10% 部队效果）</h3>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr><th>装备</th><th>持有</th><th>加成</th><th>成功率</th><th>操作</th></tr>
            </thead>
            <tbody>
              ${allEquips.map(({ eq, owner, inBag }) => {
                const eff = S().getEquipEffective(eq);
                const baseRate = eq.tier === 1 ? 88 : eq.tier === 2 ? 72 : eq.tier === 3 ? 56 : 42;
                const rate = Math.max(25, baseRate - eq.refine * 10);
                const ironNeed = 150 * eq.tier * (eq.refine + 1);
                const stoneNeed = eq.refine + 1;
                return `
                  <tr>
                    <td>${eq.icon} ${eq.refine > 0 ? `<span class="tag tag-refine">${eq.refine}炼</span> ` : ''}<strong>${eq.name}</strong> <small class="muted">${eq.tier}阶</small></td>
                    <td>${owner}</td>
                    <td>+${eff.val} / <strong>+${Math.round(eff.pct * 100)}%</strong></td>
                    <td>${eq.refine >= 6 ? '满炼' : `${rate}%`}</td>
                    <td>
                      <button class="btn btn-primary btn-sm" data-act="do-refine" data-eqid="${eq.id}" ${eq.refine >= 6 ? 'disabled' : ''}>炼(🔮${stoneNeed} ⛏️${ironNeed})</button>
                      ${inBag ? `<button class="btn btn-sm" data-act="sell-equip" data-eqid="${eq.id}">换粮</button>` : ''}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // --- 6. 刷山寨 ---
  function viewBandits() {
    const st = S().get();
    const city = S().getActiveCity();
    const camp = D().getBanditCamp(selectedBanditLv);
    const idleGens = st.generals.filter(g => g.status === 'idle');
    const troopKeys = Object.keys(city.troops).filter(k => (city.troops[k] || 0) > 0);

    return `
      <div class="section-head">
        <div>
          <h2>🏔️ 野外山寨（1~40级 · 无损刷山）</h2>
          <div class="muted">击破 ${st.stats.banditsWon} 次（无损 ${st.stats.banditsLossless} 次 · 最高 ${st.stats.maxBanditLv} 级）</div>
        </div>
      </div>

      <div class="split-panel">
        <div class="box">
          <h3>🎯 选择山寨等级</h3>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:10px">
            ${Array.from({ length: 40 }, (_, i) => i + 1).map(lv => `
              <button class="btn btn-sm ${lv === selectedBanditLv ? 'btn-primary' : ''}" data-act="pick-bandit" data-lv="${lv}">${lv}级</button>
            `).join('')}
          </div>
          <div class="card highlight">
            <div class="card-title">
              <span>🏔️ ${camp.name}</span>
              <span class="tag tag-danger">无损线：${fmtNum(camp.losslessAtk)}</span>
            </div>
            <div class="cost-line">
              <span>距 ${camp.dist} 里</span>
              <span>🌲${camp.loot.wood} ⛏️${camp.loot.iron} 🌾${camp.loot.food}</span>
              <span>经验 +${camp.exp}</span>
            </div>
            <div class="cost-line">
              <span>装备掉率 ${Math.round(camp.equipDropChance * 100)}%（最高${camp.maxEquipTier}阶）</span>
              <span>俘将 ${Math.round(camp.generalDropChance * 100)}%</span>
            </div>
          </div>
        </div>

        <div class="box">
          <h3>🚩 派兵出征 & 无损计算器</h3>
          <div class="form-row">
            <label>主帅：</label>
            <select id="raid-gen" style="flex:1">
              ${idleGens.length ? idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars} 攻${g.atk} 体${Math.floor(g.stamina)}%)</option>`).join('') : '<option value="">暂无空闲武将</option>'}
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;margin:8px 0">
            ${troopKeys.length === 0 ? '<div class="text-danger">暂无在城士兵，请先去征兵！</div>' : troopKeys.map(uId => {
              const u = D().UNITS[uId];
              const maxCnt = city.troops[uId];
              return `
                <div class="form-row" style="margin:0;justify-content:space-between">
                  <span>${u.icon} ${u.name}（攻${u.atk} · 现役 ${maxCnt}）</span>
                  <input type="number" class="raid-unit-input" data-uid="${uId}" min="0" max="${maxCnt}" value="${maxCnt}" style="width:86px" />
                </div>
              `;
            }).join('')}
          </div>
          <div id="raid-calc-preview" class="calc-box"></div>
          <div class="form-row" style="margin-top:10px">
            <button class="btn btn-primary" data-act="dispatch-bandit" ${idleGens.length === 0 || troopKeys.length === 0 ? 'disabled' : ''}>⚔️ 立即出征</button>
            <button class="btn btn-sm" data-act="auto-lossless">🧮 自动无损配兵</button>
          </div>
        </div>
      </div>
    `;
  }

  // --- 7. 诸侯 NPC 互动（好玩核心！） ---
  function viewNpcs() {
    const st = S().get();
    const idleGens = st.generals.filter(g => g.status === 'idle');
    const actLabels = {
      visit_exp: '🧙 请教武艺(粮180→海量经验)',
      gift: '🎁 送礼结好(各200→好感+15)',
      borrow_food: '🌾 盟友借粮(好感≥60免费借粮)',
      shop_stone: '🔮 买炼化石(木420铁420粮300)',
      shop_gem: '💎 买星辰宝石(各750)',
      shop_pill: '💊 买大还丹(木300铁250粮450)',
      shop_equip: '⚔️ 淘高阶装备(木650铁850粮500)',
      duel: '👹 武将单挑擂台(不损兵！赢经验+神驹)',
      raid_npc: '⚔️ 突袭劫粮(赢资源+1炼装备)'
    };

    return `
      <div class="section-head">
        <div>
          <h2>🤝 天下诸侯 & NPC 江湖互动</h2>
          <div class="muted">拜访名士、甄氏黑市采购、与刘表结盟借粮、与吕布单挑擂台、清剿张角/劫袁绍粮车！</div>
        </div>
      </div>

      <div class="form-row" style="margin-bottom:12px">
        <label><strong>派遣互动/单挑武将：</strong></label>
        <select id="npc-gen-select">
          ${idleGens.length ? idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars} 攻${g.atk} 体${Math.floor(g.stamina)}%)</option>`).join('') : '<option value="">暂无空闲武将</option>'}
        </select>
      </div>

      <div class="grid-cards">
        ${D().NPC_LORDS.map(npc => {
          const rel = st.npcRelations[npc.id] != null ? st.npcRelations[npc.id] : npc.relationInit;
          const relTag = rel >= 60 ? '<span class="tag tag-good">盟友</span>' : rel < 0 ? '<span class="tag tag-danger">敌对</span>' : '<span class="tag">中立</span>';
          return `
            <div class="card ${npc.id === 'npc_lvbu' || npc.id === 'npc_zhenshi' ? 'highlight' : ''}">
              <div class="card-title">
                <span>${npc.icon} ${npc.name}</span>
                <div>${relTag} <span class="tag">好感 ${rel}</span></div>
              </div>
              <div class="muted">「${npc.quote}」</div>
              ${npc.raidPower ? `<div class="muted">突袭参考总攻：<strong>${npc.raidPower}</strong></div>` : ''}
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
                ${npc.actions.map(aKey => {
                  const cdUntil = st.npcCooldowns[`${npc.id}_${aKey}`] || 0;
                  const rem = Math.ceil(cdUntil - st.gameSeconds);
                  return `
                    <button class="btn ${aKey === 'duel' || aKey === 'raid_npc' ? 'btn-primary' : ''} btn-sm"
                            data-act="npc-act" data-npcid="${npc.id}" data-npcact="${aKey}"
                            ${rem > 0 ? 'disabled' : ''}>
                      ${rem > 0 ? `⏳ 冷却中 (${fmtSec(rem)})` : actLabels[aKey]}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 8. 发展基金 / 成就任务 ---
  function viewQuests() {
    const st = S().get();
    return `
      <div class="section-head">
        <div>
          <h2>🎁 君主发展基金 & 霸业悬赏</h2>
          <div class="muted">复刻《方便面三国》经典人口发展基金，达成里程碑即领星辰宝石、炼化石与军需！</div>
        </div>
      </div>
      <div class="grid-cards">
        ${D().QUESTS.map(q => {
          const claimed = st.claimedQuests.includes(q.id);
          const done = q.check(st, S());
          const rewParts = [];
          if (q.reward.res) rewParts.push(`木${q.reward.res.wood}/铁${q.reward.res.iron}/粮${q.reward.res.food}`);
          if (q.reward.items) {
            Object.keys(q.reward.items).forEach(k => {
              const it = D().ITEMS[k];
              if (it) rewParts.push(`${it.icon}${it.name}×${q.reward.items[k]}`);
            });
          }
          return `
            <div class="card ${!claimed && done ? 'highlight' : ''}">
              <div class="card-title">
                <span>🎯 ${q.title}</span>
                <span class="tag ${claimed ? '' : done ? 'tag-good' : ''}">${claimed ? '已领取' : done ? '可领取！' : '进行中'}</span>
              </div>
              <div class="muted">${q.desc}</div>
              <div class="cost-line">奖励：<strong>${rewParts.join(' + ')}</strong></div>
              <button class="btn btn-primary btn-sm" data-act="claim-quest" data-qid="${q.id}" ${claimed || !done ? 'disabled' : ''}>
                ${claimed ? '✅ 已领取' : done ? '🎁 立即领取奖励' : '尚未达成'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 9. 名城天下 ---
  function viewWorld() {
    const st = S().get();
    const city = S().getActiveCity();
    const postLv = city.buildings.post || 1;
    const maxCities = 1 + Math.floor(postLv / 3);
    const idleGens = st.generals.filter(g => g.status === 'idle');

    return `
      <div class="section-head">
        <div>
          <h2>🗺️ 九州名城争夺 & 1-1-12 分城开荒</h2>
          <div class="muted">城池 ${st.cities.length} 座（馆驿 Lv.${postLv} 上限 ${maxCities} 座）· 攻克洛阳一统天下！</div>
        </div>
        ${st.stats.unified ? '<span class="tag tag-good">👑 已一统天下</span>' : ''}
      </div>

      <div class="box highlight" style="margin-bottom:12px">
        <h3>🚩 馆驿开荒分城（木1800 / 铁1600 / 粮2000）</h3>
        <div class="form-row">
          <button class="btn btn-primary btn-sm" data-act="found-city" data-layout="1-1-12">🌾 开荒 1-1-12 产粮分城</button>
          <button class="btn btn-sm" data-act="found-city" data-layout="4-4-6">⚖️ 开荒 4-4-6 均衡分城</button>
        </div>
      </div>

      <div class="grid-cards">
        ${D().WORLD_CITIES.map(wc => {
          const conquered = st.conqueredCities.includes(wc.id);
          const effPower = Math.round(wc.power * (1 + wc.wallLv * 0.04));
          return `
            <div class="card ${wc.type === 'capital' ? 'highlight' : ''}">
              <div class="card-title">
                <span>${wc.type === 'capital' ? '👑' : '🏯'} ${wc.name}</span>
                <span class="tag ${conquered ? 'tag-good' : 'tag-danger'}">${conquered ? '已占领' : `守力 ${fmtNum(effPower)}`}</span>
              </div>
              <div class="cost-line">
                <span>守将：${wc.ruler}</span>
                <span>城墙 Lv.${wc.wallLv}</span>
                <span>格局 <strong>${wc.layout.wood}-${wc.layout.iron}-${wc.layout.food}</strong></span>
              </div>
              <div class="muted">${wc.desc}</div>
              ${conquered ? '<div class="text-good">已归入城池列表</div>' : `
                <button class="btn btn-primary btn-sm" data-act="attack-world" data-wcid="${wc.id}" ${idleGens.length === 0 ? 'disabled' : ''}>
                  ⚔️ 全军攻城（建议配冲城/霹雳车）
                </button>
              `}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 10. 宝库与市场 ---
  function viewTreasury() {
    const st = S().get();
    const city = S().getActiveCity();
    const fee = Math.max(5, 18 - (city.buildings.market - 1));
    return `
      <div class="section-head">
        <div>
          <h2>💎 官府宝库 & NPC 市场倒爷</h2>
          <div class="muted">市场 Lv.${city.buildings.market}（当前税率 ${fee}%）</div>
        </div>
      </div>
      <div class="split-panel">
        <div class="box">
          <h3>💎 宝库道具</h3>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${Object.values(D().ITEMS).map(it => {
              const cnt = st.items[it.id] || 0;
              return `
                <div class="card">
                  <div class="card-title">
                    <span>${it.icon} ${it.name}</span>
                    <span class="tag">×${cnt}</span>
                  </div>
                  <div class="muted">${it.desc}</div>
                  <div class="form-row" style="margin:2px 0 0">
                    ${it.id !== 'refine_stone' ? `<button class="btn btn-primary btn-sm" data-act="use-item" data-iid="${it.id}" ${cnt <= 0 ? 'disabled' : ''}>使用</button>` : ''}
                    <button class="btn btn-sm" data-act="exchange-item" data-iid="${it.id}" ${cnt <= 0 ? 'disabled' : ''}>宝库换资源</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <div class="box">
          <h3>⚖️ NPC 市场倒爷</h3>
          <div class="cost-line" style="margin-bottom:8px">
            <span>行情：🌲${st.marketRates.wood} · ⛏️${st.marketRates.iron} · 🌾${st.marketRates.food}</span>
          </div>
          <div class="form-row">
            <select id="mkt-from"><option value="wood">🌲木材</option><option value="iron">⛏️铁矿</option><option value="food">🌾粮食</option></select>
            <input id="mkt-amt" type="number" min="100" step="100" value="500" style="width:90px" />
          </div>
          <div class="form-row">
            <span>换取：</span>
            <select id="mkt-to"><option value="food">🌾粮食</option><option value="wood">🌲木材</option><option value="iron">⛏️铁矿</option></select>
            <button class="btn btn-primary btn-sm" data-act="do-trade">⚖️ 兑换</button>
          </div>
        </div>
      </div>
    `;
  }

  // --- 11. Turso 云端英雄榜 ---
  function viewRank() {
    const rows = cachedLeaderboard || [];
    return `
      <div class="section-head">
        <div>
          <h2>🏆 云端九州英雄榜（Turso 实时同步 + NPC霸主）</h2>
          <div class="muted">绑定云端账号后，您的主公战绩将自动同步至全服榜单！</div>
        </div>
        <button class="btn btn-primary btn-sm" data-act="refresh-rank">🔄 刷新榜单</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>排名</th><th>主公</th><th>阵营</th><th>总人口</th><th>最高山寨</th><th>城池数</th><th>状态</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0 ? '<tr><td colspan="7" class="muted">正在从 Turso 云端加载英雄榜...</td></tr>' : rows.map((r, i) => {
              const fac = D().FACTIONS[r.faction] || D().FACTIONS.wei;
              return `
                <tr>
                  <td><strong>#${i + 1}</strong></td>
                  <td>${r.lord_name}</td>
                  <td><span class="badge" style="background:${fac.color}">${fac.name}</span></td>
                  <td><strong>${r.total_pop}</strong></td>
                  <td>${r.max_bandit} 级</td>
                  <td>${r.cities_count} 座</td>
                  <td>${r.unified ? '<span class="tag tag-good">👑 已统一</span>' : r.isNpc ? '<span class="tag">NPC</span>' : '<span class="tag tag-star">玩家</span>'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 12. 军情战报 ---
  function viewLogs() {
    const st = S().get();
    return `
      <div class="section-head">
        <h2>📜 军情战报与日志</h2>
        <span class="muted">最近 80 条</span>
      </div>
      <div class="log-list">
        ${st.logs.map(l => `<div class="log-item ${l.type}"><small class="muted">[${l.time}]</small> ${l.text}</div>`).join('')}
      </div>
    `;
  }

  function refreshRaidCalculator() {
    const box = $('raid-calc-preview');
    if (!box) return;
    const st = S().get();
    const genSel = $('raid-gen');
    const gen = st.generals.find(g => g.id === (genSel ? genSel.value : ''));
    const troops = {};
    document.querySelectorAll('.raid-unit-input').forEach(inp => {
      troops[inp.dataset.uid] = Math.max(0, Math.floor(Number(inp.value) || 0));
    });
    const camp = D().getBanditCamp(selectedBanditLv);
    const p = S().calcArmyAttack(gen, troops, false);
    const travelSec = Math.max(8, Math.round((camp.dist / Math.max(5, p.finalSpeed)) * 60));

    let verdict = '<span class="text-danger">❌ 战力不足，极可能战败！</span>';
    if (p.totalAtk >= camp.losslessAtk) verdict = '<span class="text-good">✅ 达到无损线！预计完美无损刷山！</span>';
    else if (p.totalAtk >= camp.losslessAtk * 0.55) verdict = '<span class="text-warn">⚠️ 可攻破但有战损，建议增兵或炼化武器</span>';

    box.innerHTML = `
      <div><strong>公式</strong>：(${fmtNum(p.baseSoldierAtk)} × (1+${Math.round(p.totalAtkPct * 100)}%)) + ${fmtNum(p.genAtk)} = <strong>${fmtNum(p.totalAtk)}</strong></div>
      <div>无损线 <strong>${fmtNum(camp.losslessAtk)}</strong> · 移速 ${p.finalSpeed}（单程 ${fmtSec(travelSec)}）</div>
      <div>${verdict}</div>
    `;
  }

  function bindTabEvents() {
    const st = S().get();
    const city = S().getActiveCity();
    const main = $('main-content');

    main.querySelectorAll('[data-act]').forEach(el => {
      el.onclick = (ev) => {
        if (el.tagName === 'A') ev.preventDefault();
        const a = el.dataset.act;

        if (a === 'go-tab') switchTab(el.dataset.tab);
        else if (a === 'up-field') act(E().upgradeField(city, Number(el.dataset.idx)));
        else if (a === 'up-build') act(E().upgradeBuilding(city, el.dataset.key));
        else if (a === 'research') act(E().researchUnit(city, el.dataset.uid));
        else if (a === 'recruit') act(E().recruitUnit(city, el.dataset.uid, $(`rec-${el.dataset.uid}`).value));
        else if (a === 'recruit-max') {
          const u = D().UNITS[el.dataset.uid];
          const disc = (st.faction === 'wu' && u.id === 'danyang') ? 0.85 : 1;
          const maxN = Math.min(
            Math.floor(city.res.wood / (u.cost.wood * disc)),
            Math.floor(city.res.iron / (u.cost.iron * disc)),
            Math.floor(city.res.food / (u.cost.food * disc))
          );
          if (maxN <= 0) toast('资源不足', true);
          else act(E().recruitUnit(city, u.id, maxN));
        } else if (a === 'refresh-tavern') act(E().refreshTavern(city, false));
        else if (a === 'hire-gen') act(E().hireGeneral(city, Number(el.dataset.idx)));
        else if (a === 'set-defender') act(E().setDefender(city, el.dataset.gid));
        else if (a === 'use-pill') act(E().useItem('heal_pill', el.dataset.gid));
        else if (a === 'unequip') act(E().unequipFromGeneral(el.dataset.gid, el.dataset.slot));
        else if (a === 'open-equip-modal') showEquipModal(el.dataset.gid);
        else if (a === 'do-marry') act(E().marryGenerals($('marry-main').value, $('marry-sub').value, $('marry-focus').value));
        else if (a === 'up-smith') act(E().upgradeSmithTech(city, el.dataset.key));
        else if (a === 'do-refine') act(E().refineEquip(el.dataset.eqid));
        else if (a === 'sell-equip') act(E().sellEquipInTreasury(el.dataset.eqid));
        else if (a === 'do-transfer') act(E().transferRefine($('trans-src').value, $('trans-tgt').value));
        else if (a === 'pick-bandit') { selectedBanditLv = Number(el.dataset.lv); renderTab(); }
        else if (a === 'auto-lossless') autoFillLossless();
        else if (a === 'dispatch-bandit') {
          const troops = {};
          document.querySelectorAll('.raid-unit-input').forEach(inp => {
            troops[inp.dataset.uid] = Math.max(0, Math.floor(Number(inp.value) || 0));
          });
          act(E().dispatchMarch(city, 'bandit', selectedBanditLv, $('raid-gen').value, troops));
        } else if (a === 'npc-act') {
          const gSel = $('npc-gen-select');
          act(E().interactNpc(el.dataset.npcid, el.dataset.npcact, gSel ? gSel.value : null));
        } else if (a === 'claim-quest') act(E().claimQuest(el.dataset.qid));
        else if (a === 'found-city') act(E().foundSubCity(city, el.dataset.layout));
        else if (a === 'attack-world') {
          const idleGen = st.generals.find(g => g.status === 'idle');
          if (!idleGen) return toast('没有空闲武将', true);
          act(E().dispatchMarch(city, 'world_city', el.dataset.wcid, idleGen.id, { ...city.troops }));
        } else if (a === 'use-item') act(E().useItem(el.dataset.iid));
        else if (a === 'exchange-item') act(E().exchangeItemInTreasury(el.dataset.iid));
        else if (a === 'do-trade') act(E().marketTrade(city, $('mkt-from').value, $('mkt-to').value, $('mkt-amt').value));
        else if (a === 'refresh-rank') loadLeaderboard(true);
      };
    });

    if (activeTab === 'bandits') {
      const genSel = $('raid-gen');
      if (genSel) genSel.onchange = refreshRaidCalculator;
      document.querySelectorAll('.raid-unit-input').forEach(inp => { inp.oninput = refreshRaidCalculator; });
      refreshRaidCalculator();
    }
    if (activeTab === 'rank' && !cachedLeaderboard) {
      loadLeaderboard(false);
    }
  }

  async function loadLeaderboard(showToast) {
    const res = await C().fetchLeaderboard();
    cachedLeaderboard = res.rows;
    if (activeTab === 'rank') renderTab();
    if (showToast) toast(res.ok ? '英雄榜已更新' : '云端拉取失败，显示 NPC 榜单', !res.ok);
  }

  function autoFillLossless() {
    const st = S().get();
    const city = S().getActiveCity();
    const camp = D().getBanditCamp(selectedBanditLv);
    const genSel = $('raid-gen');
    const gen = st.generals.find(g => g.id === (genSel ? genSel.value : ''));
    const baseInfo = S().calcArmyAttack(gen, {}, false);
    const needSoldierAtk = Math.max(0, (camp.losslessAtk - baseInfo.genAtk) / (1 + baseInfo.totalAtkPct));

    const inputs = Array.from(document.querySelectorAll('.raid-unit-input'));
    inputs.sort((a, b) => D().UNITS[b.dataset.uid].atk - D().UNITS[a.dataset.uid].atk);
    let rem = needSoldierAtk;
    inputs.forEach(inp => {
      const u = D().UNITS[inp.dataset.uid];
      const avail = city.troops[u.id] || 0;
      if (rem <= 0) inp.value = 0;
      else {
        const take = Math.min(avail, Math.ceil(rem / u.atk));
        inp.value = take;
        rem -= take * u.atk;
      }
    });
    refreshRaidCalculator();
    toast('已按无损线自动配兵');
  }

  function showEquipModal(genId) {
    const st = S().get();
    const gen = st.generals.find(g => g.id === genId);
    if (!gen) return;
    if (st.equips.length === 0) {
      openModal(`为 ${gen.name} 穿戴装备`, '<p class="muted">背包暂无装备，去【刷山寨】或【甄氏商队】获取！</p>');
      return;
    }
    const html = st.equips.map(eq => {
      const eff = S().getEquipEffective(eq);
      return `
        <div class="card" style="margin-bottom:8px">
          <div class="card-title">
            <span>${eq.icon} ${eq.refine > 0 ? `[${eq.refine}炼] ` : ''}${eq.name} (${eq.tier}阶)</span>
            <button class="btn btn-primary btn-sm" data-equip-pick="${eq.id}">穿戴</button>
          </div>
          <div class="muted">属性 +${eff.val} · 部队加成 +${Math.round(eff.pct * 100)}%</div>
        </div>
      `;
    }).join('');
    openModal(`为 ${gen.name} 穿戴装备`, html);
    $('modal-body').querySelectorAll('[data-equip-pick]').forEach(btn => {
      btn.onclick = () => {
        act(E().equipToGeneral(genId, btn.dataset.equipPick));
        closeModal();
      };
    });
  }

  function showEventModal() {
    const st = S().get();
    if (!st || !st.activeEvent) return;
    const ev = D().RANDOM_EVENTS.find(e => e.id === st.activeEvent);
    if (!ev) return;
    openModal(`✨ 天下奇遇 · ${ev.title}`, `
      <p style="margin-bottom:14px;line-height:1.6">${ev.desc}</p>
      <div style="display:flex;flex-direction:column;gap:10px">
        <button class="btn btn-primary" id="ev-btn-a">${ev.choiceA.label}</button>
        <button class="btn btn-good" id="ev-btn-b">${ev.choiceB.label}</button>
      </div>
    `);
    $('ev-btn-a').onclick = () => { const r = E().resolveRandomEvent('A'); act(r); if (r.ok) closeModal(); };
    $('ev-btn-b').onclick = () => { const r = E().resolveRandomEvent('B'); act(r); if (r.ok) closeModal(); };
  }

  function showSaveModal() {
    const creds = C().getCreds();
    const code = S().exportCode();
    openModal('☁️ Turso 云端存档 & 跨设备同步', `
      <div class="box" style="margin-bottom:12px">
        <h3>☁️ Turso 云端数据库状态</h3>
        ${creds ? `
          <p class="text-good" style="margin-bottom:8px">已绑定云端账号：<strong>${creds.account}</strong>（每 30 秒自动同步）</p>
          <div class="form-row">
            <button class="btn btn-primary btn-sm" id="btn-cloud-push">☁️ 立即上传云端</button>
            <button class="btn btn-sm" id="btn-cloud-unbind">切换账号</button>
          </div>
        ` : `
          <p class="muted" style="margin-bottom:8px">绑定账号后，电脑与手机打开同一网址即可无缝同步城池进度！</p>
          <div class="form-row">
            <input id="bind-acc" type="text" placeholder="设置云端账号" style="flex:1" />
            <input id="bind-pin" type="password" placeholder="密码/PIN" style="flex:1" />
          </div>
          <div class="form-row">
            <button class="btn btn-primary btn-sm" id="btn-cloud-bind">☁️ 注册并上传当前存档</button>
            <button class="btn btn-good btn-sm" id="btn-cloud-pull">📥 登录拉取云端存档</button>
          </div>
        `}
      </div>

      <div class="box">
        <h3>💾 本地存档与离线存档码</h3>
        <div class="form-row">
          <button class="btn btn-sm" id="btn-manual-save">本地保存</button>
          <button class="btn btn-sm" id="btn-copy-code">复制存档码</button>
          <button class="btn btn-sm" id="btn-reset-game" style="color:#a82419">🗑️ 删档重开</button>
        </div>
        <textarea id="save-code-area" rows="3" style="width:100%;margin:6px 0">${code}</textarea>
        <button class="btn btn-sm" id="btn-import-code">📥 导入上方存档码</button>
      </div>
    `);

    if (creds) {
      $('btn-cloud-push').onclick = async () => {
        toast('正在同步至 Turso 云端...');
        const res = await C().uploadState(S().get());
        toast(res.msg, !res.ok);
        updateTopbar();
      };
      $('btn-cloud-unbind').onclick = () => {
        C().clearCreds();
        updateTopbar();
        showSaveModal();
      };
    } else {
      $('btn-cloud-bind').onclick = async () => {
        const res = await C().registerAndUpload($('bind-acc').value, $('bind-pin').value, S().get());
        toast(res.msg, !res.ok);
        updateTopbar();
        if (res.ok) showSaveModal();
      };
      $('btn-cloud-pull').onclick = async () => {
        const res = await C().loginAndDownload($('bind-acc').value, $('bind-pin').value);
        toast(res.msg, !res.ok);
        if (res.ok && res.state) {
          S().setState(res.state);
          closeModal();
          enterGame();
        }
      };
    }

    $('btn-manual-save').onclick = () => { S().save(); toast('已保存至本地浏览器'); };
    $('btn-copy-code').onclick = () => { $('save-code-area').select(); document.execCommand('copy'); toast('存档码已复制'); };
    $('btn-import-code').onclick = () => {
      try { S().importCode($('save-code-area').value); closeModal(); enterGame(); toast('导入成功！'); }
      catch (e) { toast('存档码无效', true); }
    };
    $('btn-reset-game').onclick = () => {
      if (confirm('确定删除本地存档并重新开局吗？（云端存档仍会保留）')) {
        S().clearSave(); C().clearCreds(); closeModal(); showSetup();
      }
    };
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    document.querySelectorAll('.mnav-btn').forEach(btn => {
      btn.onclick = () => {
        const t = btn.dataset.mtab;
        if (t === 'more') $('more-drawer').classList.remove('hidden');
        else switchTab(t);
      };
    });

    $('more-close').onclick = () => $('more-drawer').classList.add('hidden');
    $('more-drawer').onclick = (e) => { if (e.target === $('more-drawer')) $('more-drawer').classList.add('hidden'); };
    document.querySelectorAll('.more-item').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    $('city-select').onchange = (e) => {
      S().get().activeCityId = e.target.value;
      updateTopbar();
      renderTab();
    };

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.onclick = () => { S().get().speed = Number(btn.dataset.speed); updateTopbar(); };
    });

    $('btn-save-modal').onclick = showSaveModal;
    $('btn-open-event').onclick = showEventModal;
    $('modal-close').onclick = closeModal;
    $('modal-overlay').onclick = (e) => { if (e.target === $('modal-overlay')) closeModal(); };

    // 开局页签切换
    $('tab-new-lord').onclick = () => {
      $('tab-new-lord').classList.add('btn-primary');
      $('tab-cloud-login').classList.remove('btn-primary');
      $('panel-new-lord').classList.remove('hidden');
      $('panel-cloud-login').classList.add('hidden');
    };
    $('tab-cloud-login').onclick = () => {
      $('tab-cloud-login').classList.add('btn-primary');
      $('tab-new-lord').classList.remove('btn-primary');
      $('panel-cloud-login').classList.remove('hidden');
      $('panel-new-lord').classList.add('hidden');
    };

    $('btn-start-game').onclick = async () => {
      const name = ($('input-lord-name').value || '').trim() || '泡面主公';
      const acc = ($('input-cloud-acc').value || '').trim();
      const pin = ($('input-cloud-pin').value || '').trim();
      const st = S().createNewGame(name, selectedFaction);
      enterGame();
      if (acc && pin) {
        toast('正在创建 Turso 云端存档...');
        const res = await C().registerAndUpload(acc, pin, st);
        toast(res.msg, !res.ok);
        updateTopbar();
      } else {
        toast('立国成功！可随时点右上角【绑定云档】同步到手机');
      }
    };

    $('btn-do-cloud-login').onclick = async () => {
      toast('正在连接 Turso 云端读档...');
      const res = await C().loginAndDownload($('login-acc').value, $('login-pin').value);
      toast(res.msg, !res.ok);
      if (res.ok && res.state) {
        S().setState(res.state);
        enterGame();
      }
    };

    $('btn-import-on-start').onclick = () => {
      openModal('📥 导入存档码', `
        <textarea id="start-import-text" rows="4" style="width:100%" placeholder="粘贴存档码..."></textarea>
        <div class="modal-actions"><button class="btn btn-primary" id="btn-do-start-import">确认导入</button></div>
      `);
      $('btn-do-start-import').onclick = () => {
        try { S().importCode($('start-import-text').value); closeModal(); enterGame(); toast('存档恢复成功！'); }
        catch (e) { toast('存档码无效', true); }
      };
    };
  }

  return {
    bindGlobalEvents,
    showSetup,
    enterGame,
    updateTopbar,
    renderTab
  };
})();
