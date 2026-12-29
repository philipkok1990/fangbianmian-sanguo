// 《方便面三国》9:16 竖屏免滚动交互界面：瓷砖网格 + 分页 + 底部操作抽屉 + 现实时间同步 + Turso云档
window.FM = window.FM || {};

window.FM.UI = (function () {
  const S = () => window.FM.STATE;
  const D = () => window.FM.DATA;
  const X = () => window.FM.EXT;
  const E = () => window.FM.ENGINE;
  const C = () => window.FM.CLOUD;
  const I = () => window.FM.ICONS;

  const SUB_TABS = {
    city:     [{ id: 'outer', label: '🌾资源田' }, { id: 'inner', label: '🏛️内城' }, { id: 'multicity', label: '🚚多城管理' }],
    military: [{ id: 'recruit', label: '⛺征兵' }, { id: 'academy', label: '📜讲武堂' }, { id: 'smith', label: '⚒️炼化词条' }],
    bandits:  [{ id: 'worldmap', label: '🗺️方图' }, { id: 'camps', label: '🏔️刷山' }, { id: 'tower', label: '🗼斩将' }, { id: 'boss', label: '👹BOSS' }],
    generals: [{ id: 'roster', label: '🎖️麾下' }, { id: 'tavern', label: '🎰点将台' }, { id: 'marry', label: '💍配种' }],
    jianghu:  [{ id: 'beauty', label: '💃铜雀台' }, { id: 'npcs', label: '🤝NPC' }, { id: 'shop', label: '🛒商店' }, { id: 'rank', label: '👑爵位' }],
    more:     [{ id: 'daily', label: '📅签到' }, { id: 'chat', label: '💬公屏' }, { id: 'ranklist', label: '🏆排行' }, { id: 'logs', label: '📜战报' }, { id: 'gm', label: '🛠️GM' }]
  };

  let mainTab = 'city';
  let subTab = 'outer';
  let selectedFaction = 'wei';
  let banditRange = 0;
  let selectedBanditLv = 1;
  let shopMode = 'store';
  let itemCat = 'equip';
  let mapMode = '20x20';
  let mapCamX = 0;
  let mapCamY = 0;
  let pageIdx = 0;
  let lastSig = '';
  let cachedLeaderboard = null;
  let cachedBoss = null;
  let cachedChat = null;

  function $(id) { return document.getElementById(id); }

  function fmtNum(n) {
    const v = Math.floor(n || 0);
    if (v >= 100000) return (v / 10000).toFixed(1) + '万';
    return v.toLocaleString('zh-CN');
  }

  function fmtMs(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}时${m}分`;
    if (m > 0) return `${m}分${r}秒`;
    return `${r}秒`;
  }

  function toast(msg, isErr) {
    const box = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function act(res, closeAfter) {
    if (!res) return;
    toast(res.msg, !res.ok);
    if (closeAfter && res.ok) closeModal();
    updateTopbar();
    renderStage();
  }

  function openModal(title, html) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-overlay').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-overlay').classList.add('hidden');
  }

  // ===== 新手选国 / 云端登录 =====
  function showSetup() {
    $('topbar').classList.add('hidden');
    $('subnav').classList.add('hidden');
    $('main-stage').classList.add('hidden');
    $('bottom-nav').classList.add('hidden');
    $('setup-overlay').classList.remove('hidden');

    const picker = $('faction-picker');
    picker.innerHTML = Object.values(D().FACTIONS).map(f => `
      <div class="faction-card ${selectedFaction === f.id ? 'selected' : ''}" data-faction="${f.id}"
           style="border-color:${selectedFaction === f.id ? f.color : ''};background:${selectedFaction === f.id ? f.bg : '#fff'}">
        <div style="font-weight:800;color:${f.color};font-size:14px">${f.name}</div>
        <div class="muted" style="font-size:11px;margin-top:3px">${f.ruler}</div>
        <div class="muted" style="font-size:10px;margin-top:4px">${f.trait}</div>
      </div>
    `).join('');

    picker.querySelectorAll('.faction-card').forEach(c => {
      c.onclick = () => { selectedFaction = c.dataset.faction; showSetup(); };
    });
  }

  function enterGame() {
    $('setup-overlay').classList.add('hidden');
    $('topbar').classList.remove('hidden');
    $('subnav').classList.remove('hidden');
    $('main-stage').classList.remove('hidden');
    $('bottom-nav').classList.remove('hidden');
    // 注入顶部资源小图
    $('ico-wood').innerHTML = I().res('wood');
    $('ico-iron').innerHTML = I().res('iron');
    $('ico-food').innerHTML = I().res('food');
    $('ico-copper').innerHTML = I().res('copper');
    updateTopbar();
    renderSubnav();
    renderStage();
  }

  // ===== 顶部 HUD 实时刷新 =====
  function updateTopbar() {
    const st = S().get();
    if (!st) return;
    const now = Date.now();
    const city = S().getActiveCity();
    const fac = D().FACTIONS[st.faction];
    const prod = S().getCityProduction(city);
    const rank = S().getRank();

    const fb = $('faction-badge');
    fb.textContent = fac.name;
    fb.style.background = fac.color;
    $('rank-badge').textContent = rank.name;

    const d = new Date(now);
    $('real-clock').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

    const sel = $('city-select');
    if (sel.options.length !== st.cities.length || sel.value !== city.id) {
      sel.innerHTML = st.cities.map(c =>
        `<option value="${c.id}" ${c.id === city.id ? 'selected' : ''}>${c.isFamous ? '👑' : '🏯'}${c.name}</option>`
      ).join('');
    }

    $('res-wood').textContent = fmtNum(city.res.wood);
    $('res-iron').textContent = fmtNum(city.res.iron);
    $('res-food').textContent = fmtNum(city.res.food);
    $('res-copper').textContent = fmtNum(st.copper);
    $('rate-wood').textContent = `+${prod.wood}/时`;
    $('rate-iron').textContent = `+${prod.iron}/时`;
    const rf = $('rate-food');
    rf.textContent = `${prod.foodNet >= 0 ? '+' : ''}${prod.foodNet}/时`;
    rf.className = prod.foodNet < 0 ? 'neg' : '';
    $('pop-mini').textContent = `👥${S().getTotalPop()} 声${fmtNum(st.fame)}`;

    const cs = C().getStatus();
    $('btn-save-modal').textContent = cs.creds ? (cs.syncStatus === 'syncing' ? '☁️同步' : '☁️' + cs.creds.account.slice(0, 6)) : '☁️云档';

    // 实时队列摘要条
    const qParts = [];
    if (city.buildQueue.length) qParts.push(`🏗️${city.buildQueue[0].name}(${fmtMs(city.buildQueue[0].finishAt - now)})`);
    if (city.trainQueue.length) qParts.push(`⛺${city.trainQueue[0].name}×${city.trainQueue[0].remaining}`);
    if (st.marches.length) qParts.push(`🚩${st.marches[0].targetName}(${fmtMs(st.marches[0].finishAt - now)})`);
    if (st.transports.length) qParts.push(`🚚运往${st.transports[0].toName}`);
    $('strip-queue').textContent = qParts.length ? qParts.join(' · ') : '📌 城池空闲（点此查看全部队列/使用加速符）';

    // 敌袭预警 / 奇遇 / 星辰祝福
    const raidBtn = $('btn-raid-alert');
    if (st.incomingRaids.length > 0) {
      raidBtn.classList.remove('hidden');
      raidBtn.textContent = `🚨敌袭 ${fmtMs(st.incomingRaids[0].arriveAt - now)}`;
    } else raidBtn.classList.add('hidden');

    $('btn-open-event').classList.toggle('hidden', !st.activeEvent);

    const bb = $('beauty-buff-pill');
    if (S().isBeautyBuffActive()) {
      bb.classList.remove('hidden');
      bb.textContent = `💃${fmtMs(st.beautyBuffUntil - now)}`;
    } else bb.classList.add('hidden');

    const sb = $('star-buff-pill');
    if (S().isStarBuffActive()) {
      sb.classList.remove('hidden');
      sb.textContent = `💎${fmtMs(st.starBuffUntil - now)}`;
    } else sb.classList.add('hidden');

    // 主线任务一条龙指引条
    const storyStepObj = X().MAIN_STORY[st.storyStep || 0];
    const sBar = $('story-bar');
    if (storyStepObj) {
      sBar.classList.remove('hidden');
      const done = storyStepObj.check(st, S());
      $('story-text').textContent = `📌 主线 ${(st.storyStep || 0) + 1}/${X().MAIN_STORY.length}：${storyStepObj.title} → ${storyStepObj.rewTxt}`;
      const btn = $('btn-story-act');
      btn.textContent = done ? '🎁领奖' : '前往';
      btn.className = 'story-btn' + (done ? ' ready' : '');
    } else {
      sBar.classList.add('hidden');
    }

    // 新手礼包 / 官府成长礼包 / 国策三选一红点与按钮
    const officeGifts = E().getClaimableOfficeGifts();
    const giftCount = (!st.newbieGiftClaimed ? 1 : 0) + officeGifts.length;
    const gBtn = $('btn-gift-pill');
    if (giftCount > 0) {
      gBtn.classList.remove('hidden');
      gBtn.textContent = !st.newbieGiftClaimed ? '🎁新手礼' : `🎁官府礼(${officeGifts.length})`;
    } else gBtn.classList.add('hidden');

    const policyReady = st.policies.length < S().getMaxPolicySlots();
    const pBtn = $('btn-policy-pill');
    pBtn.classList.toggle('hidden', !policyReady);

    const hasClaim = D().QUESTS.some(q => !st.claimedQuests.includes(q.id) && q.check(st, S()));
    const salaryReady = st.lastDailySalaryDate !== S().getTodayStr();
    $('quest-dot').classList.toggle('hidden', !(hasClaim || salaryReady || giftCount > 0 || policyReady));

    const sig = `${city.buildQueue.length}_${city.trainQueue.length}_${st.marches.length}_${st.transports.length}_${st.incomingRaids.length}_${st.cities.length}_${st.logs.length}`;
    if (lastSig && lastSig !== sig) renderStage();
    lastSig = sig;
  }

  function switchMainTab(tab) {
    mainTab = tab;
    subTab = SUB_TABS[tab][0].id;
    pageIdx = 0;
    document.querySelectorAll('.bnav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === mainTab));
    renderSubnav();
    renderStage();
  }

  function renderSubnav() {
    const list = SUB_TABS[mainTab] || [];
    $('subnav').innerHTML = list.map(s =>
      `<button class="sub-btn ${s.id === subTab ? 'active' : ''}" data-sub="${s.id}">${s.label}</button>`
    ).join('');
    $('subnav').querySelectorAll('.sub-btn').forEach(b => {
      b.onclick = () => { subTab = b.dataset.sub; pageIdx = 0; renderSubnav(); renderStage(); };
    });
  }

  // ===== 主舞台渲染（全部一屏免滚动） =====
  function renderStage() {
    const el = $('main-stage');
    if (subTab === 'outer') el.innerHTML = viewOuter();
    else if (subTab === 'inner') el.innerHTML = viewInner();
    else if (subTab === 'multicity') el.innerHTML = viewMultiCity();
    else if (subTab === 'recruit') el.innerHTML = viewRecruit();
    else if (subTab === 'academy') el.innerHTML = viewAcademy();
    else if (subTab === 'smith') el.innerHTML = viewSmith();
    else if (subTab === 'worldmap') el.innerHTML = viewWorldMap();
    else if (subTab === 'camps') el.innerHTML = viewBandits();
    else if (subTab === 'tower') el.innerHTML = viewTower();
    else if (subTab === 'boss') el.innerHTML = viewBoss();
    else if (subTab === 'world') el.innerHTML = viewWorld();
    else if (subTab === 'roster') el.innerHTML = viewRoster();
    else if (subTab === 'tavern') el.innerHTML = viewTavern();
    else if (subTab === 'marry') el.innerHTML = viewMarry();
    else if (subTab === 'beauty') el.innerHTML = viewBeauties();
    else if (subTab === 'npcs') el.innerHTML = viewNpcs();
    else if (subTab === 'shop') el.innerHTML = viewShop();
    else if (subTab === 'rank') el.innerHTML = viewRank();
    else if (subTab === 'daily') el.innerHTML = viewDaily();
    else if (subTab === 'chat') el.innerHTML = viewChat();
    else if (subTab === 'quests') el.innerHTML = viewQuests();
    else if (subTab === 'ranklist') el.innerHTML = viewLeaderboard();
    else if (subTab === 'logs') el.innerHTML = viewLogs();
    else if (subTab === 'gm') el.innerHTML = viewGmEntry();

    bindStageEvents();
  }

  // 分页辅助工具（保证直屏无需滚动）
  function paginate(arr, perPage) {
    const totalPages = Math.max(1, Math.ceil(arr.length / perPage));
    if (pageIdx >= totalPages) pageIdx = totalPages - 1;
    if (pageIdx < 0) pageIdx = 0;
    return {
      items: arr.slice(pageIdx * perPage, (pageIdx + 1) * perPage),
      page: pageIdx + 1,
      totalPages
    };
  }

  function pagerHtml(page, totalPages) {
    if (totalPages <= 1) return '';
    return `
      <div class="pager">
        <button class="btn btn-sm" data-act="page-prev" ${page <= 1 ? 'disabled' : ''}>‹ 上一页</button>
        <span class="muted">第 ${page} / ${totalPages} 页</span>
        <button class="btn btn-sm" data-act="page-next" ${page >= totalPages ? 'disabled' : ''}>下一页 ›</button>
      </div>
    `;
  }

  // --- 城外资源田 (14 块 4×4 一屏全显) ---
  function viewOuter() {
    const city = S().getActiveCity();
    const l = city.layout;
    return `
      <div class="stage-head">
        <h3>🌾 ${city.name} 资源田（${l.wood}-${l.iron}-${l.food}）</h3>
        <span class="tag">点击地块升级 · 上限Lv.${city.maxBuildLv}</span>
      </div>
      <div class="tile-grid-4">
        ${city.fields.map((f, idx) => {
          const tpl = D().RESOURCE_FIELDS[f.type];
          const busy = city.buildQueue.some(q => q.targetType === 'field' && q.key === idx);
          const prod = S().getFieldHourlyProd(f.type, f.level);
          return `
            <div class="tile ${busy ? 'busy' : ''}" data-act="tap-field" data-idx="${idx}">
              <span class="tile-lv">${f.level}</span>
              <span class="tile-ico">${I().res(f.type)}</span>
              <span class="tile-name">${tpl.name}</span>
              <span class="tile-sub">${busy ? '升级中' : `+${prod}/时`}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 城内建筑 (11 座 3×4 一屏全显) ---
  function viewInner() {
    const city = S().getActiveCity();
    return `
      <div class="stage-head">
        <h3>🏛️ 内城建筑（队列 ${city.buildQueue.length}/${E().getMaxBuildQueue()}）</h3>
        <span class="tag">守城力 ${fmtNum(S().calcCityDefense(city))}</span>
      </div>
      <div class="tile-grid-3">
        ${Object.values(D().BUILDINGS).map(b => {
          const lv = city.buildings[b.id] || 0;
          const busy = city.buildQueue.some(q => q.targetType === 'building' && q.key === b.id);
          return `
            <div class="tile ${busy ? 'busy' : ''}" data-act="tap-build" data-key="${b.id}">
              <span class="tile-lv">Lv.${lv}</span>
              <span class="tile-ico">${b.icon}</span>
              <span class="tile-name">${b.name}</span>
              <span class="tile-sub">${busy ? '建造中...' : '点击升级'}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 多城联动与放弃变NPC ---
  function viewMultiCity() {
    const st = S().get();
    const rank = S().getRank();
    const pg = paginate(st.cities, 3);
    return `
      <div class="stage-head">
        <h3>🚚 多城管理（${st.cities.length}/${rank.maxCities}城）</h3>
        <div style="display:flex;gap:4px">
          <button class="btn btn-primary btn-sm" data-act="open-found-modal">🚩开荒</button>
          <button class="btn btn-gold btn-sm" data-act="open-trans-modal" ${st.cities.length < 2 ? 'disabled' : ''}>🚚运粮调兵</button>
        </div>
      </div>
      <div class="card-stack">
        ${pg.items.map((c, i) => {
          const p = S().getCityProduction(c);
          const isCur = c.id === st.activeCityId;
          const troopsSum = Object.values(c.troops).reduce((a, b) => a + b, 0);
          return `
            <div class="card ${isCur ? 'highlight' : ''}">
              <div class="card-row">
                <span class="card-title">${c.isFamous ? '👑' : '🏯'} ${c.name} (${c.layout.wood}-${c.layout.iron}-${c.layout.food})</span>
                <div style="display:flex;gap:4px">
                  <button class="btn btn-sm ${isCur ? 'btn-good' : 'btn-primary'}" data-act="switch-city" data-cid="${c.id}" ${isCur ? 'disabled' : ''}>${isCur ? '当前' : '切换'}</button>
                  ${st.cities.length > 1 ? `<button class="btn btn-sm" style="color:#a82419" data-act="abandon-city" data-cid="${c.id}">🏳️放弃</button>` : ''}
                </div>
              </div>
              <div class="muted">🌲${fmtNum(c.res.wood)} ⛏️${fmtNum(c.res.iron)} 🌾${fmtNum(c.res.food)}（粮净 ${p.foodNet >= 0 ? '+' : ''}${p.foodNet}/时）</div>
              <div class="muted">驻军 ${troopsSum} · 城防 ${fmtNum(S().calcCityDefense(c))} · 弃城将自动变为大地图NPC城</div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 军事：征兵 ---
  function viewRecruit() {
    const st = S().get();
    const city = S().getActiveCity();
    const unlocked = E().getAvailableUnits().filter(u => st.researchedUnits.includes(u.id));
    const pg = paginate(unlocked, 3);
    return `
      <div class="stage-head">
        <h3>⛺ 兵营征兵（兵营 Lv.${city.buildings.barracks}）</h3>
        <span class="tag">现役队列 ${city.trainQueue.length}</span>
      </div>
      <div class="card-stack">
        ${pg.items.map(u => {
          const owned = city.troops[u.id] || 0;
          const disc = (st.faction === 'wu' && u.id === 'danyang') ? 0.85 : 1;
          return `
            <div class="card">
              <div class="card-row">
                <span class="card-title ico-title">${I().unit(u.id)} ${u.name} <span class="tag">${u.type}</span></span>
                <span class="tag tag-good">现役 ${owned}</span>
              </div>
              <div class="muted">攻${u.atk} 防${u.def} 速${u.speed} 粮耗${u.foodUpkeep} · 🌲${Math.round(u.cost.wood * disc)} ⛏️${Math.round(u.cost.iron * disc)} 🌾${Math.round(u.cost.food * disc)}</div>
              <div class="form-row" style="margin:2px 0 0">
                <input type="number" min="1" value="10" id="rec-${u.id}" style="width:74px" />
                <button class="btn btn-primary btn-sm" data-act="recruit" data-uid="${u.id}">征兵</button>
                <button class="btn btn-sm" data-act="recruit-max" data-uid="${u.id}">最大</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 军事：讲武堂研发 & 铁匠铺兵种科技 ---
  function viewAcademy() {
    const st = S().get();
    const city = S().getActiveCity();
    const locked = E().getAvailableUnits().filter(u => !st.researchedUnits.includes(u.id));
    const atkM = Math.pow(1.42, st.smithTech.atk);
    const defM = Math.pow(1.42, st.smithTech.def);
    const pg = paginate(locked, 2);
    return `
      <div class="stage-head">
        <h3>📜 讲武堂(Lv.${city.buildings.academy}) & 铁匠科技</h3>
      </div>
      <div class="seg-row" style="margin:0">
        <button class="btn btn-primary btn-sm" style="flex:1" data-act="up-smith" data-key="atk">⚔️攻科技 Lv.${st.smithTech.atk} (铁${Math.round(280 * atkM)})</button>
        <button class="btn btn-good btn-sm" style="flex:1" data-act="up-smith" data-key="def">🛡️防科技 Lv.${st.smithTech.def} (铁${Math.round(280 * defM)})</button>
      </div>
      <div class="card-stack">
        ${pg.items.length === 0 ? '<div class="card"><div class="text-good">🎉 本国全部兵种与攻城器械均已研发完毕！</div></div>' : pg.items.map(u => `
          <div class="card highlight">
            <div class="card-row">
              <span class="card-title ico-title">${I().unit(u.id)} ${u.name}（攻${u.atk} 速${u.speed}）</span>
              <span class="tag">需讲武堂 Lv.${u.academyReq}</span>
            </div>
            <div class="muted">${u.desc}</div>
            <div class="card-row">
              <span class="muted">🌲${u.researchCost.wood} ⛏️${u.researchCost.iron} 🌾${u.researchCost.food}</span>
              <button class="btn btn-good btn-sm" data-act="research" data-uid="${u.id}" ${city.buildings.academy < u.academyReq ? 'disabled' : ''}>研发解锁</button>
            </div>
          </div>
        `).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 军事：铁匠铺炼化与初炼转移 ---
  function viewSmith() {
    const st = S().get();
    const allEq = [];
    st.equips.forEach(e => allEq.push({ eq: e, owner: '背包', inBag: true }));
    st.generals.forEach(g => ['weapon', 'armor', 'horse'].forEach(s => { if (g.equip[s]) allEq.push({ eq: g.equip[s], owner: g.name, inBag: false }); }));
    const pg = paginate(allEq, 3);
    return `
      <div class="stage-head">
        <h3>⚒️ 装备炼化（🔮炼化石 ×${st.items.refine_stone || 0}）</h3>
        <button class="btn btn-gold btn-sm" data-act="open-transfer-modal">✨初炼属性转移</button>
      </div>
      <div class="card-stack">
        ${pg.items.length === 0 ? '<div class="card"><div class="muted">暂无装备，刷山寨或甄氏黑市可得！</div></div>' : pg.items.map(({ eq, owner, inBag }) => {
          const eff = S().getEquipEffective(eq);
          const polR = Math.round((S().getPolicyTotals().refineRate || 0) * 100);
          const baseRate = eq.tier === 1 ? 88 : eq.tier === 2 ? 72 : eq.tier === 3 ? 56 : 42;
          const rate = Math.min(98, Math.max(25, baseRate - eq.refine * 10 + polR));
          const stoneNeed = eq.refine + 1;
          const ironNeed = 150 * eq.tier * (eq.refine + 1);
          const af = eq.affix ? D().EQUIP_AFFIXES.find(x => x.id === eq.affix) : null;
          return `
            <div class="card">
              <div class="card-row">
                <span class="card-title ico-title">${I().equip(eq.slot)} ${eq.refine > 0 ? `<span class="tag tag-refine">${eq.refine}炼</span>` : ''}${af ? `<span class="tag tag-star">${af.name}</span>` : ''}${eq.name}</span>
                <span class="tag">${owner}</span>
              </div>
              <div class="muted">${eq.tier}阶 · 属性+${eff.val} 部队+${Math.round(eff.pct * 100)}% ${af ? `· 词条:${af.desc}` : ''} · 炼率${eq.refine >= 6 ? '满' : rate + '%'}</div>
              <div class="form-row" style="margin:2px 0 0">
                <button class="btn btn-primary btn-sm" data-act="do-refine" data-eqid="${eq.id}" ${eq.refine >= 6 ? 'disabled' : ''}>炼(🔮${stoneNeed} ⛏️${ironNeed})</button>
                <button class="btn btn-gold btn-sm" data-act="reroll-affix" data-eqid="${eq.id}">🎲洗词条(🔮1)</button>
                ${inBag ? `<button class="btn btn-sm" data-act="sell-eq" data-eqid="${eq.id}">卖🪙</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 正统四方形 20×20 九州大地图（支持 20×20 全图方盘 + 5×5 正方形战术放大镜） ---
  function viewWorldMap() {
    const tiles = C().getCachedMap();
    const creds = C().getCreds();
    const myAcc = creds ? creds.account : '';
    const myTilesCount = tiles.filter(t => myAcc && t.owner_account === myAcc).length;

    let gridHtml = '<div class="card"><div class="muted">正在从 Turso 同步 20×20 正方形九州棋盘...</div></div>';
    if (tiles.length === 400) {
      if (mapMode === '20x20') {
        const cells20 = tiles.map(t => {
          let cls = 't-empty';
          if (myAcc && t.owner_account === myAcc) cls = 't-mine';
          else if (t.tile_type === 'player_city') cls = 't-player';
          else if (t.tile_type === 'town') cls = t.sub_type === 'famous' ? 't-famous' : 't-town';
          else if (t.tile_type === 'resource') cls = 'r-' + t.sub_type;
          const inLens = (t.x >= mapCamX && t.x < mapCamX + 5 && t.y >= mapCamY && t.y < mapCamY + 5) ? 'in-lens' : '';
          return `<div class="m20-cell ${cls} ${inLens}" data-act="tap-tile" data-tid="${t.id}" title="(${t.x},${t.y}) ${t.name}"></div>`;
        }).join('');
        gridHtml = `<div class="square-map-wrap"><div class="map-grid-20">${cells20}</div></div>`;
      } else {
        const cells5 = [];
        for (let dy = 0; dy < 5; dy++) {
          for (let dx = 0; dx < 5; dx++) {
            const x = mapCamX + dx;
            const y = mapCamY + dy;
            const t = tiles[y * 20 + x];
            let cls = 't-empty', ico = '⬜', label = '空地';
            if (t.tile_type === 'resource') { cls = 't-resource'; ico = I().res(t.sub_type); label = `${t.level}级`; }
            else if (t.tile_type === 'town') { cls = 't-town'; ico = t.sub_type === 'famous' ? '👑' : '🏯'; label = t.name.slice(0, 3); }
            else if (t.tile_type === 'player_city') {
              cls = (myAcc && t.owner_account === myAcc) ? 't-mine' : 't-player';
              ico = cls === 't-mine' ? '🚩' : '🏰';
              label = t.owner_name.slice(0, 3);
            }
            cells5.push(`
              <div class="map-cell ${cls}" data-act="tap-tile" data-tid="${t.id}">
                <div style="font-size:15px;line-height:1">${ico}</div>
                <small><strong>${label}</strong></small>
                <small class="muted">${x},${y}</small>
              </div>
            `);
          }
        }
        gridHtml = `<div class="square-map-wrap"><div class="map-grid-5">${cells5.join('')}</div></div>`;
      }
    }

    return `
      <div class="stage-head">
        <h3>🗺️ 20×20正统方图（领地 ${myTilesCount}/400）</h3>
        <div style="display:flex;gap:4px">
          <button class="btn btn-gold btn-sm" data-act="toggle-map-mode">${mapMode === '20x20' ? '🔍5×5放大' : '🟦20×20全图'}</button>
          <button class="btn btn-primary btn-sm" data-act="refresh-map">🔄</button>
        </div>
      </div>
      <div class="muted" style="text-align:center;font-size:11px">🟨我方 🟦玩家 🟥村镇(50) 🟩木/灰铁/黄粮(300) ⬜空地(50) · 接壤出击+15%战力</div>
      ${gridHtml}
      ${mapMode === '5x5' ? `
        <div class="seg-row" style="margin:0">
          <button class="btn btn-sm" style="flex:1" data-act="map-move" data-dx="-5" data-dy="0">⬅西</button>
          <button class="btn btn-sm" style="flex:1" data-act="map-move" data-dx="0" data-dy="-5">⬆北</button>
          <button class="btn btn-sm" style="flex:1" data-act="map-move" data-dx="0" data-dy="5">⬇南</button>
          <button class="btn btn-sm" style="flex:1" data-act="map-move" data-dx="5" data-dy="0">➡东</button>
        </div>
      ` : '<div class="muted" style="text-align:center">点击正方形棋盘上任意一格即可查看详情、建城或发兵抢地！</div>'}
    `;
  }

  // --- 刷山寨 (单屏无损计算器 + 一键自动配兵) ---
  function viewBandits() {
    const st = S().get();
    const city = S().getActiveCity();
    const camp = D().getBanditCamp(selectedBanditLv);
    const idleGens = st.generals.filter(g => g.status === 'idle');
    const troopKeys = Object.keys(city.troops).filter(k => (city.troops[k] || 0) > 0);
    const startLv = banditRange * 10 + 1;

    return `
      <div class="seg-row" style="margin:0">
        ${[0, 1, 2, 3].map(r => `
          <button class="btn btn-sm ${r === banditRange ? 'btn-primary' : ''}" style="flex:1" data-act="bandit-range" data-r="${r}">
            ${r * 10 + 1}-${(r + 1) * 10}级
          </button>
        `).join('')}
      </div>
      <div class="bandit-pills">
        ${Array.from({ length: 10 }, (_, i) => startLv + i).map(lv => `
          <button class="btn btn-sm ${lv === selectedBanditLv ? 'btn-gold' : ''}" data-act="pick-bandit" data-lv="${lv}">${lv}级</button>
        `).join('')}
      </div>
      <div class="card highlight">
        <div class="card-row">
          <span class="card-title">🏔️ ${camp.name} <span class="tag">守军:${camp.enemyClass}</span></span>
          <span class="tag tag-danger">无损线 ${fmtNum(camp.losslessAtk)}</span>
        </div>
        <div class="muted">🌲${camp.loot.wood} ⛏️${camp.loot.iron} 🌾${camp.loot.food} · 🪙${camp.copper} · 声望+${camp.fame}</div>
      </div>
      <div class="card" style="flex:1;justify-content:space-between">
        <div>
          <div class="form-row" style="margin:0 0 6px">
            <select id="raid-gen" style="flex:1">
              ${idleGens.length ? idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars} 体${Math.floor(g.stamina)}%)</option>`).join('') : '<option value="">无空闲武将</option>'}
            </select>
            <button class="btn btn-gold btn-sm" data-act="auto-lossless">🧮自动无损</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">
            ${troopKeys.length === 0 ? '<span class="text-danger">城中无兵，请先去征兵！</span>' : troopKeys.slice(0, 4).map(uId => {
              const u = D().UNITS[uId];
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;background:#f7efe0;padding:3px 6px;border-radius:6px">
                  <span style="font-size:11px">${u.icon}${u.name}(${city.troops[uId]})</span>
                  <input type="number" class="raid-unit-input" data-uid="${uId}" min="0" max="${city.troops[uId]}" value="${city.troops[uId]}" style="width:58px;min-height:24px;padding:2px 4px;font-size:12px" />
                </div>
              `;
            }).join('')}
          </div>
          <div id="raid-calc-preview" class="calc-box" style="margin-top:6px"></div>
        </div>
        <button class="btn btn-primary" data-act="dispatch-bandit" ${idleGens.length === 0 || troopKeys.length === 0 ? 'disabled' : ''}>⚔️ 立即出征 ${camp.name}（队列 ${st.marches.length}/${S().getRank().maxMarches}）</button>
      </div>
    `;
  }

  // --- 名城天下 ---
  function viewWorld() {
    const st = S().get();
    const idleGens = st.generals.filter(g => g.status === 'idle');
    const pg = paginate(D().WORLD_CITIES, 3);
    return `
      <div class="stage-head">
        <h3>🗺️ 九州名城争夺</h3>
        ${st.stats.unified ? '<span class="tag tag-good">👑 已一统天下</span>' : '<span class="tag">攻占即收编为0-0-14神城</span>'}
      </div>
      <div class="card-stack">
        ${pg.items.map(wc => {
          const done = st.conqueredCities.includes(wc.id);
          const eff = Math.round(wc.power * (1 + wc.wallLv * 0.04));
          return `
            <div class="card ${wc.type === 'capital' ? 'highlight' : ''}">
              <div class="card-row">
                <span class="card-title">${wc.type === 'capital' ? '👑' : '🏯'} ${wc.name}（${wc.layout.wood}-${wc.layout.iron}-${wc.layout.food}）</span>
                <span class="tag ${done ? 'tag-good' : 'tag-danger'}">${done ? '已占领' : '守力 ' + fmtNum(eff)}</span>
              </div>
              <div class="muted">${wc.desc}</div>
              ${done ? '' : `<button class="btn btn-primary btn-sm" data-act="attack-world" data-wcid="${wc.id}" ${idleGens.length === 0 ? 'disabled' : ''}>⚔️ 全军攻城（建议配冲城/霹雳车）</button>`}
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 武将：麾下分页卡片 ---
  function viewRoster() {
    const st = S().get();
    const city = S().getActiveCity();
    const pg = paginate(st.generals, 3);
    return `
      <div class="stage-head">
        <h3>🎖️ 麾下武将（${st.generals.length}/${E().getMaxGenerals()}）</h3>
        <span class="tag">1星 = +1%部队攻击</span>
      </div>
      <div class="card-stack">
        ${pg.items.map(g => {
          const q = D().getGeneralQuality(g.stars);
          const isDef = city.defenderId === g.id;
          return `
            <div class="card" style="border-left:4px solid ${q.color}" data-act="tap-gen" data-gid="${g.id}">
              <div class="card-row">
                <span class="card-title">${g.gender === '女' ? '👩' : '🧔'} ${g.name} <span class="tag" style="background:${q.bg};color:${q.color}">${q.name}·★${g.stars}</span></span>
                <div>
                  <span class="tag">Lv.${g.level}</span>
                  ${isDef ? '<span class="tag tag-good">守将</span>' : ''}
                  ${g.status === 'marching' ? '<span class="tag tag-danger">出征</span>' : ''}
                </div>
              </div>
              <div class="muted">成长<strong>${g.growth}</strong> · 攻${g.atk} 防${g.def} 智${g.intel} · 体${Math.floor(g.stamina)}% · 忠${g.loyalty}%</div>
              <div class="muted">武:${g.equip.weapon ? g.equip.weapon.name : '无'} · 防:${g.equip.armor ? g.equip.armor.name : '无'} · 马:${g.equip.horse ? g.equip.horse.name : '无'}（点击管理）</div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  // --- 征战：过关斩将 1~100 层（0死兵策略爬塔 + 每日一键扫荡） ---
  function viewTower() {
    const st = S().get();
    const cur = st.towerFloor || 0;
    const next = X().getTowerFloor(cur + 1);
    const sweptToday = st.towerSweepDate === S().getTodayStr();
    const idleGens = st.generals.filter(g => g.status === 'idle');
    return `
      <div class="stage-head">
        <h3>🗼 过关斩将（已通 ${cur}/100 层）</h3>
        <button class="btn btn-gold btn-sm" data-act="sweep-tower" ${cur <= 0 || sweptToday ? 'disabled' : ''}>${sweptToday ? '今日已扫荡' : '⚡每日一键扫荡'}</button>
      </div>
      <div class="card highlight" style="flex:1;justify-content:space-between">
        <div>
          <div class="card-row">
            <span class="card-title">第 ${next.floor} 层守将：${next.bossName}</span>
            <span class="tag tag-danger">守力 ${fmtNum(next.power)}</span>
          </div>
          <div class="muted" style="margin:6px 0">守军兵系：<strong>${next.enemyClass}</strong>（善用五系克制与混编羁绊以弱胜强！<strong>本玩法 0 死兵！</strong>）</div>
          <div class="calc-box">
            首通奖励：🪙<strong>${next.copper}</strong> + 武将经验${120 + next.floor * 25}${next.isMilestone ? ' + <strong class="text-good">🔮炼化石×2 + 🎁神兵装备箱×1！</strong>' : ''}
          </div>
          <div class="form-row" style="margin-top:8px">
            <label>出战将：</label>
            <select id="tower-gen" style="flex:1">${idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars} · ${X().getGeneralSkill(g).name})</option>`).join('')}</select>
          </div>
        </div>
        <button class="btn btn-primary" data-act="go-tower" ${idleGens.length === 0 ? 'disabled' : ''}>🎬 开战！观看回合战棋演武（0死兵）</button>
      </div>
    `;
  }

  // --- 征战：Turso 全服世界 BOSS（全服共享血条 + 伤害排行） ---
  function viewBoss() {
    const st = S().get();
    const today = S().getTodayStr();
    const hitsUsed = st.bossHitsDate === today ? (st.bossHitsToday || 0) : 0;
    const left = Math.max(0, 3 - hitsUsed);
    const b = cachedBoss || { boss_name: X().getTodayBossTemplate().name, boss_class: X().getTodayBossTemplate().bossClass, max_hp: 500000, cur_hp: 500000, dmgMap: {} };
    const hpPct = Math.max(0, Math.min(100, Math.round((b.cur_hp / Math.max(1, b.max_hp)) * 100)));
    const topRank = Object.entries(b.dmgMap || {}).sort((a, c) => c[1].dmg - a[1].dmg).slice(0, 4);
    const idleGens = st.generals.filter(g => g.status === 'idle');
    return `
      <div class="stage-head">
        <h3>👹 全服世界 BOSS（余 ${left}/3 次）</h3>
        <button class="btn btn-sm" data-act="refresh-boss">🔄刷新</button>
      </div>
      <div class="card highlight">
        <div class="card-row">
          <span class="card-title">${b.boss_name} <span class="tag">${b.boss_class}</span></span>
          <span class="tag tag-danger">${hpPct}%</span>
        </div>
        <div class="hp-bar" style="margin:4px 0"><div class="hp-fill en" style="width:${hpPct}%"></div></div>
        <div class="muted">全服共享血量：${fmtNum(b.cur_hp)} / ${fmtNum(b.max_hp)}（每次出战必得 🪙 + 🔮炼化石×1）</div>
        <div class="form-row" style="margin-top:4px">
          <select id="boss-gen" style="flex:1">${idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars})</option>`).join('')}</select>
          <button class="btn btn-primary btn-sm" data-act="hit-boss" ${left <= 0 || idleGens.length === 0 ? 'disabled' : ''}>⚔️ 讨伐</button>
        </div>
      </div>
      <div class="card" style="flex:1">
        <div class="card-title" style="margin-bottom:4px">🏆 今日全服伤害榜（Turso 实时同步）</div>
        ${topRank.length === 0 ? '<div class="muted">今日尚无人出战，快来抢下首刀榜一！</div>' : topRank.map(([name, info], i) => `
          <div class="card-row" style="padding:3px 0;border-bottom:1px solid #efe3ce">
            <span><strong>#${i + 1}</strong> ${name}</span>
            <span class="text-danger">${fmtNum(info.dmg)} 伤害</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  // --- 武将：🎰 点将台抽卡（每日免费1抽 + 十连保底紫/橙绝世名将！） ---
  function viewTavern() {
    const st = S().get();
    const today = S().getTodayStr();
    const freeAvail = st.freeGachaDate !== today;
    const pityLeft = Math.max(1, 10 - (st.gachaPity || 0));
    return `
      <div class="stage-head">
        <h3>🎰 点将台（武将 ${st.generals.length}/${E().getMaxGenerals()}）</h3>
        <span class="tag tag-star">保底：再 ${pityLeft} 抽必出紫/橙！</span>
      </div>
      <div class="card highlight" style="text-align:center;gap:8px">
        <div style="font-size:28px">🏮 寻访三国绝世名将 🏮</div>
        <div class="muted">卡池包含 <strong>T0 霍去病、吕布、赵云、诸葛亮、白起、关羽、貂蝉、关银屏</strong>！每 10 抽必出紫/橙绝世名将！抽到绝世全服发喜报！</div>
        <div class="hp-bar"><div class="hp-fill my" style="width:${((st.gachaPity || 0) / 10) * 100}%"></div></div>
        <div class="seg-row" style="margin:2px 0">
          <button class="btn btn-good" style="flex:1" data-act="gacha" data-mode="free" ${!freeAvail ? 'disabled' : ''}>${freeAvail ? '🎁 今日免费1抽' : '今日免费已用'}</button>
          <button class="btn btn-gold" style="flex:1" data-act="gacha" data-mode="order">📜 招贤榜1抽(${st.items.recruit_ord || 0})</button>
        </div>
        <div class="seg-row" style="margin:0">
          <button class="btn" style="flex:1" data-act="gacha" data-mode="single">🪙300 单抽</button>
          <button class="btn btn-primary" style="flex:1" data-act="gacha" data-mode="ten">🔥 🪙2700 十连(必出紫/橙!)</button>
        </div>
      </div>
      <div class="card" style="flex:1">
        <div class="card-title">💡 抽将小贴士</div>
        <div class="muted">· 每天 00:00 赠送 1 次免费抽将，累积保底永不清空！<br>· 武将满员时抽到的将领将自动折现大量铜钱与炼化石。<br>· 也可继续培养一男一女武将 50/20 级去【💍配种】诞生 20+ 星绝代神将！</div>
      </div>
    `;
  }

  // --- 江湖：💃 铜雀台红颜后宫（古风轻成人浪漫养成：亲密私语 + 金钗赏赐 + 烛影留宿双修BUFF！） ---
  function viewBeauties() {
    const st = S().get();
    const bty = S().getBeautyBonuses();
    return `
      <div class="stage-head">
        <h3>💃 铜雀台 · 绝代红颜（总亲密 Lv.${bty.totalLv}）</h3>
        <span class="tag tag-refine">全军攻+${Math.round(bty.atk * 100)}% 税+${Math.round(bty.copper * 100)}%</span>
      </div>
      <div class="tile-grid-2">
        ${X().BEAUTIES.map(b => {
          const unlocked = (st.rankLv || 0) >= b.unlockRank;
          const bs = (st.beauties && st.beauties[b.id]) || { lv: 1, exp: 0 };
          return `
            <div class="tile beauty-tile ${unlocked ? '' : 'locked'}" data-act="tap-beauty" data-bid="${b.id}">
              <span class="tile-lv">${unlocked ? `亲密Lv.${bs.lv}` : `${D().RANKS[b.unlockRank].name}解锁`}</span>
              <div>${b.svg}</div>
              <span class="tile-name">${b.name} · <small>${b.tag}</small></span>
              <span class="tile-sub" style="color:#a61e4d">${unlocked ? X().getIntimacyTitle(bs.lv) : b.bonusDesc}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 霸业：📅 7日登基签到 + 每日活跃度宝箱 + 午/晚军营加餐 ---
  function viewDaily() {
    const st = S().get();
    const today = S().getTodayStr();
    const signedToday = st.lastSigninDate === today;
    const nextDay = Math.min(7, (st.signinDays || 0) + 1);
    const dayObj = X().SIGNIN_7DAY[nextDay - 1];
    const actPts = st.dailyDate === today ? (st.dailyActivity || 0) : 0;
    const claimed = st.dailyDate === today ? (st.claimedDailyChests || []) : [];

    return `
      <div class="seg-row" style="margin:0">
        <button class="btn btn-primary btn-sm" style="flex:1" data-act="open-gifts">🎁新手/官府礼</button>
        <button class="btn btn-gold btn-sm" style="flex:1" data-act="open-policies">📜国策(${st.policies.length}/${S().getMaxPolicySlots()})</button>
        <button class="btn btn-good btn-sm" style="flex:1" data-act="camp-meal">🍖午/晚宴回体</button>
      </div>
      <div class="card highlight">
        <div class="card-row">
          <span class="card-title">📅 7日登基签到（已签 ${st.signinDays}/7 天）</span>
          <button class="btn btn-primary btn-sm" data-act="do-signin" ${signedToday || st.signinDays >= 7 ? 'disabled' : ''}>${st.signinDays >= 7 ? '已领完' : signedToday ? '今日已签' : `签第${nextDay}天`}</button>
        </div>
        <div class="muted">${st.signinDays >= 7 ? '🎉 7日登基大礼已全额领取！' : `下一份大礼【${dayObj.title}】：${dayObj.desc}`}</div>
        <div class="muted" style="font-size:11px;color:#a63429">🔥 累签第2天送紫将【关银屏】，第7天送 T0 橙将【霍去病】！</div>
      </div>
      <div class="card" style="flex:1;justify-content:space-between">
        <div>
          <div class="card-row">
            <span class="card-title">⚡ 今日活跃度：${actPts} / 100</span>
            <span class="tag">00:00 刷新</span>
          </div>
          <div class="hp-bar" style="margin:6px 0"><div class="hp-fill my" style="width:${Math.min(100, actPts)}%"></div></div>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px">
            ${X().DAILY_CHESTS.map(ch => {
              const got = claimed.includes(ch.pts);
              const ready = actPts >= ch.pts && !got;
              return `<button class="btn btn-sm ${ready ? 'btn-primary' : ''}" data-act="daily-chest" data-pts="${ch.pts}" ${!ready ? 'disabled' : ''}>${got ? '✅' : '🎁'}<br>${ch.pts}</button>`;
            }).join('')}
          </div>
        </div>
        <button class="btn btn-sm" data-act="go-quests">🎯 查看全部君主发展基金</button>
      </div>
    `;
  }

  // --- 霸业：💬 Turso 全服公屏聊天 & 欧皇喜报 ---
  function viewChat() {
    const msgs = cachedChat || [];
    const pg = paginate(msgs, 5);
    return `
      <div class="stage-head">
        <h3>💬 全服公屏 & 欧皇喜报</h3>
        <button class="btn btn-sm" data-act="refresh-chat">🔄刷新</button>
      </div>
      <div class="card-stack">
        ${pg.items.length === 0 ? '<div class="card"><div class="muted">公屏暂无发言，发第一句话打个招呼吧！</div></div>' : pg.items.map(m => `
          <div class="card ${m.msg_type === 'announce' ? 'highlight' : ''}">
            <div class="card-row">
              <strong style="font-size:12px;color:${m.msg_type === 'announce' ? '#b03024' : '#542811'}">${m.msg_type === 'announce' ? '📢 全服喜报' : m.lord_name}</strong>
              <span class="muted" style="font-size:10px">${S().formatClock(m.created_at)}</span>
            </div>
            <div style="font-size:12px">${m.content}</div>
          </div>
        `).join('')}
      </div>
      <div class="form-row" style="margin:0">
        <input id="chat-input" type="text" placeholder="说点什么，或向全服约战..." maxlength="100" style="flex:1" />
        <button class="btn btn-primary btn-sm" data-act="send-chat">发送</button>
      </div>
    `;
  }

  // --- 武将：结婚配种 ---
  function viewMarry() {
    const idleGens = S().get().generals.filter(g => g.status === 'idle');
    return `
      <div class="card highlight" style="flex:1;justify-content:space-between">
        <div>
          <h3 style="color:#5b2610;margin-bottom:6px">💍 武将结婚配种（多代神将核心）</h3>
          <p class="muted" style="margin-bottom:10px">一男一女 · 主将 <strong>≥50级</strong> · 副将 <strong>≥20级</strong> · 满体力满忠诚。合体后双亲隐退（装备自动回包），诞下<strong>星级+2~3、成长暴涨</strong>的绝世神将！</p>
          <div class="form-row"><label style="width:52px">主将：</label><select id="marry-main" style="flex:1">${idleGens.map(g => `<option value="${g.id}">${g.name}(${g.gender} Lv.${g.level} ★${g.stars} 体${Math.floor(g.stamina)}%)</option>`).join('')}</select></div>
          <div class="form-row"><label style="width:52px">副将：</label><select id="marry-sub" style="flex:1">${idleGens.map((g, i) => `<option value="${g.id}" ${i === 1 ? 'selected' : ''}>${g.name}(${g.gender} Lv.${g.level} ★${g.stars} 体${Math.floor(g.stamina)}%)</option>`).join('')}</select></div>
          <div class="form-row"><label style="width:52px">偏重：</label><select id="marry-focus" style="flex:1"><option value="atk">攻击（刷山/出征）</option><option value="def">防御（守城）</option><option value="intel">智谋（综合）</option></select></div>
        </div>
        <button class="btn btn-primary" data-act="do-marry">💍 喜结连理 · 培育后代</button>
      </div>
    `;
  }

  // --- 江湖：6 位自动化 NPC 瓷砖网格 (2×3 一屏全显) ---
  function viewNpcs() {
    const st = S().get();
    return `
      <div class="stage-head">
        <h3>🤝 天下诸侯（自动成长 · 实时互动）</h3>
        <span class="tag">点击诸侯互动</span>
      </div>
      <div class="tile-grid-2">
        ${D().NPC_LORDS.map(npc => {
          const ns = st.npcState[npc.id] || { relation: npc.relationInit, power: npc.initPower };
          const relCls = ns.relation >= 60 ? 'text-good' : ns.relation < 0 ? 'text-danger' : 'muted';
          return `
            <div class="tile" data-act="tap-npc" data-npcid="${npc.id}">
              <span class="tile-lv">战力 ${fmtNum(ns.power)}</span>
              <span class="tile-ico">${npc.icon}</span>
              <span class="tile-name">${npc.name}</span>
              <span class="tile-sub ${relCls}">${npc.role} · 好感 ${ns.relation}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- 江湖：道具买卖（分 装备 / 药品 / 资源包 三大分类 + 小图标） ---
  function viewShop() {
    const st = S().get();
    const bmRem = Math.max(0, st.blackMarket.refreshAt - Date.now());
    let body = '';

    const catBar = (shopMode === 'store' || shopMode === 'bag') ? `
      <div class="seg-row" style="margin:0">
        ${D().ITEM_CATEGORIES.map(c => `
          <button class="btn btn-sm ${itemCat === c.id ? 'btn-gold' : ''}" style="flex:1" data-act="item-cat" data-cat="${c.id}">
            ${c.icon} ${c.name}
          </button>
        `).join('')}
      </div>
    ` : '';

    if (shopMode === 'store') {
      const list = Object.values(D().ITEMS).filter(it => it.cat === itemCat);
      const pg = paginate(list, 4);
      body = `
        <div class="tile-grid-2">
          ${pg.items.map(it => `
            <div class="card">
              <div class="card-row">
                <span class="card-title ico-title">${I().item(it.id)} ${it.name}</span>
                <span class="tag">包:${st.items[it.id] || 0}</span>
              </div>
              <div class="muted" style="font-size:11px">${it.desc.slice(0, 24)}</div>
              <button class="btn btn-primary btn-sm" data-act="buy-item" data-iid="${it.id}">🪙${it.buyCopper} 购买</button>
            </div>
          `).join('')}
        </div>
        ${pagerHtml(pg.page, pg.totalPages)}
      `;
    } else if (shopMode === 'black') {
      const pg = paginate(st.blackMarket.deals, 4);
      body = `
        <div class="muted" style="text-align:center">💃 甄氏限时黑市打折抢购（${fmtMs(bmRem)}后刷新）</div>
        <div class="tile-grid-2">
          ${pg.items.map(d => `
            <div class="card highlight">
              <div class="card-title ico-title">${d.itemId ? I().item(d.itemId) : I().item('equip_box')} ${d.label}</div>
              <div class="muted">剩余限购：${d.stock} 件</div>
              <button class="btn btn-gold btn-sm" data-act="buy-bm" data-did="${d.id}" ${d.stock <= 0 ? 'disabled' : ''}>🪙${d.price} 抢购</button>
            </div>
          `).join('')}
        </div>
        ${pagerHtml(pg.page, pg.totalPages)}
      `;
    } else if (shopMode === 'bag') {
      const ownedItems = Object.values(D().ITEMS)
        .filter(it => it.cat === itemCat && (st.items[it.id] || 0) > 0)
        .map(it => ({ kind: 'item', data: it }));
      const ownedEquips = itemCat === 'equip'
        ? st.equips.map(eq => ({ kind: 'equip', data: eq }))
        : [];
      const combined = [...ownedEquips, ...ownedItems];
      const pg = paginate(combined, 4);
      body = `
        <div class="card-stack">
          ${pg.items.length === 0 ? '<div class="card"><div class="muted">该分类背包暂无物品</div></div>' : pg.items.map(entry => {
            if (entry.kind === 'equip') {
              const eq = entry.data;
              return `
                <div class="card">
                  <div class="card-row">
                    <span class="card-title ico-title">${I().equip(eq.slot)} ${eq.refine > 0 ? `<span class="tag tag-refine">${eq.refine}炼</span>` : ''}${eq.name} <small class="muted">${eq.tier}阶</small></span>
                    <button class="btn btn-sm" data-act="sell-eq" data-eqid="${eq.id}">卖🪙${Math.round((eq.sellCopper || 200) * (1 + eq.refine * 0.45))}</button>
                  </div>
                </div>
              `;
            }
            const it = entry.data;
            const usable = it.id !== 'refine_stone' && it.id !== 'rank_seal';
            return `
              <div class="card">
                <div class="card-row">
                  <span class="card-title ico-title">${I().item(it.id)} ${it.name} ×${st.items[it.id]}</span>
                  <div style="display:flex;gap:4px">
                    ${usable ? `<button class="btn btn-primary btn-sm" data-act="use-item" data-iid="${it.id}">使用</button>` : ''}
                    <button class="btn btn-sm" data-act="sell-item" data-iid="${it.id}">卖🪙${it.sellCopper}</button>
                    <button class="btn btn-sm" data-act="sell-item-res" data-iid="${it.id}">换粮</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        ${pagerHtml(pg.page, pg.totalPages)}
      `;
    } else {
      const city = S().getActiveCity();
      const fee = Math.max(5, 18 - ((city.buildings.market || 1) - 1));
      body = `
        <div class="card highlight" style="flex:1;justify-content:center">
          <h3 style="margin-bottom:8px">⚖️ 木铁粮倒爷市场（税率 ${fee}%）</h3>
          <div class="muted" style="margin-bottom:8px">实时行情：🌲${st.marketRates.wood} · ⛏️${st.marketRates.iron} · 🌾${st.marketRates.food}</div>
          <div class="form-row">
            <select id="mkt-from" style="flex:1"><option value="wood">🌲木材</option><option value="iron">⛏️铁矿</option><option value="food">🌾粮食</option></select>
            <input id="mkt-amt" type="number" min="100" step="100" value="500" style="width:90px" />
          </div>
          <div class="form-row">
            <span>换取</span>
            <select id="mkt-to" style="flex:1"><option value="food">🌾粮食</option><option value="wood">🌲木材</option><option value="iron">⛏️铁矿</option></select>
            <button class="btn btn-primary" data-act="do-trade">立即兑换</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="seg-row" style="margin:0">
        <button class="btn btn-sm ${shopMode === 'store' ? 'btn-primary' : ''}" style="flex:1" data-act="shop-mode" data-m="store">军需店</button>
        <button class="btn btn-sm ${shopMode === 'bag' ? 'btn-primary' : ''}" style="flex:1" data-act="shop-mode" data-m="bag">我的背包</button>
        <button class="btn btn-sm ${shopMode === 'black' ? 'btn-primary' : ''}" style="flex:1" data-act="shop-mode" data-m="black">限时黑市</button>
        <button class="btn btn-sm ${shopMode === 'exchange' ? 'btn-primary' : ''}" style="flex:1" data-act="shop-mode" data-m="exchange">换资源</button>
      </div>
      ${catBar}
      ${body}
    `;
  }

  // --- 江湖：汉末爵位与每日现实俸禄 ---
  function viewRank() {
    const st = S().get();
    const cur = S().getRank();
    const next = D().RANKS[st.rankLv + 1];
    const claimedToday = st.lastDailySalaryDate === S().getTodayStr();
    return `
      <div class="card highlight">
        <div class="card-row">
          <span class="card-title">👑 当前爵位：【${cur.name}】</span>
          <span class="tag tag-star">第 ${cur.lv + 1} / 10 阶</span>
        </div>
        <div class="muted">特权：最多拥有 <strong>${cur.maxCities} 座城池</strong> · 同时出征 <strong>${cur.maxMarches} 队</strong></div>
        <div class="card-row" style="margin-top:6px">
          <span class="muted">今日俸禄：🪙${cur.dailyCopper} + 三资源各${cur.dailyRes}${cur.dailyStone ? ` + 🔮×${cur.dailyStone}` : ''}</span>
          <button class="btn btn-gold btn-sm" data-act="claim-salary" ${claimedToday ? 'disabled' : ''}>${claimedToday ? '今日已领' : '🎁领俸禄'}</button>
        </div>
      </div>

      ${next ? `
        <div class="card" style="flex:1;justify-content:space-between">
          <div>
            <h3 style="color:#5b2610;margin-bottom:6px">⬆️ 下一爵位：【${next.name}】</h3>
            <div class="muted" style="margin-bottom:6px">晋升特权：城池上限 <strong>${next.maxCities}</strong> · 出征上限 <strong>${next.maxMarches}</strong> · 解锁更高阶历史名将！</div>
            <div class="calc-box">
              <div>👥 总人口：<strong>${S().getTotalPop()}</strong> / ${next.reqPop}</div>
              <div>⭐ 主公声望：<strong>${st.fame}</strong> / ${next.reqFame}</div>
              <div>🎖️ 爵位印绶：<strong>${st.items.rank_seal || 0}</strong> / ${next.reqSeal}</div>
            </div>
          </div>
          <button class="btn btn-primary" data-act="promote-rank">👑 晋升为【${next.name}】</button>
        </div>
      ` : '<div class="card highlight"><div class="text-good">👑 您已登顶最高爵位【三国霸王】！</div></div>'}
    `;
  }

  // --- 霸业：新手/官府礼包 + 九万亩国策 + 发展基金 ---
  function viewQuests() {
    const st = S().get();
    const officeGifts = E().getClaimableOfficeGifts();
    const polSlots = S().getMaxPolicySlots();
    const pg = paginate(D().QUESTS, 3);
    return `
      <div class="seg-row" style="margin:0">
        <button class="btn btn-primary btn-sm" style="flex:1" data-act="open-gifts">🎁新手/官府礼包(${(!st.newbieGiftClaimed ? 1 : 0) + officeGifts.length})</button>
        <button class="btn btn-gold btn-sm" style="flex:1" data-act="open-policies">📜国策(${st.policies.length}/${polSlots})</button>
      </div>
      <div class="stage-head"><h3>🎯 君主发展基金</h3><span class="tag">达成即领</span></div>
      <div class="card-stack">
        ${pg.items.map(q => {
          const claimed = st.claimedQuests.includes(q.id);
          const done = q.check(st, S());
          return `
            <div class="card ${!claimed && done ? 'highlight' : ''}">
              <div class="card-row">
                <span class="card-title">🎯 ${q.title}</span>
                <button class="btn btn-sm ${!claimed && done ? 'btn-primary' : ''}" data-act="claim-quest" data-qid="${q.id}" ${claimed || !done ? 'disabled' : ''}>
                  ${claimed ? '已领' : done ? '领取' : '未达成'}
                </button>
              </div>
              <div class="muted">${q.desc}</div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  function viewLeaderboard() {
    const rows = cachedLeaderboard || [];
    const pg = paginate(rows, 5);
    return `
      <div class="stage-head">
        <h3>🏆 九州云端英雄榜</h3>
        <button class="btn btn-primary btn-sm" data-act="refresh-rank">🔄刷新</button>
      </div>
      <div class="card-stack">
        ${pg.items.length === 0 ? '<div class="card"><div class="muted">加载中...</div></div>' : pg.items.map((r, i) => {
          const rankNo = (pg.page - 1) * 5 + i + 1;
          const fac = D().FACTIONS[r.faction] || D().FACTIONS.wei;
          return `
            <div class="card">
              <div class="card-row">
                <span class="card-title">#${rankNo} ${r.lord_name} <span class="badge" style="background:${fac.color}">${fac.name}</span></span>
                <span class="tag">👥${r.total_pop} · 🏔️${r.max_bandit}级 · ${r.cities_count}城</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  function viewLogs() {
    const pg = paginate(S().get().logs, 5);
    return `
      <div class="stage-head"><h3>📜 实时军情战报</h3><span class="tag">现实时间戳</span></div>
      <div class="card-stack">
        ${pg.items.map(l => `
          <div class="card" style="border-left:4px solid ${l.type === 'good' ? '#237a40' : l.type === 'danger' ? '#c4291f' : '#b88446'}">
            <div class="muted">[${l.time}]</div>
            <div style="font-size:12px">${l.text}</div>
          </div>
        `).join('')}
      </div>
      ${pagerHtml(pg.page, pg.totalPages)}
    `;
  }

  function viewGmEntry() {
    return `
      <div class="card highlight" style="flex:1;justify-content:center;align-items:center;text-align:center;gap:12px">
        <div style="font-size:40px">🛠️</div>
        <h3>GM 管理员后台控制台</h3>
        <p class="muted">可直连 Turso 数据库或本地存档，调整任意玩家的资源、铜钱、爵位、道具、自定义高炼装备、武将属性及一键秒完队列（默认密码 admin888）。</p>
        <a href="admin.html" class="btn btn-primary" style="text-decoration:none;display:inline-block">🔐 打开 GM 管理页面</a>
      </div>
    `;
  }

  // ===== 底部操作弹窗（点击瓷砖后弹出，干净免滚！） =====

  function openMapTileSheet(tileId) {
    const tiles = C().getCachedMap();
    const t = tiles.find(x => x.id === tileId);
    if (!t) return;
    const st = S().get();
    const creds = C().getCreds();
    const isMine = creds && t.owner_account === creds.account;
    const idleGens = st.generals.filter(g => g.status === 'idle');

    let actionHtml = '';
    if (t.tile_type === 'empty') {
      actionHtml = `
        <p class="muted" style="margin:6px 0">空白建城地（需木1600/铁1400/粮1800，当前城池 ${st.cities.length}/${S().getRank().maxCities}）</p>
        <div class="form-row">
          <select id="mt-layout" style="flex:1">
            <option value="1-1-12">🌾 1-1-12 产粮分城</option>
            <option value="6-6-2">⛏️ 6-6-2 工矿兵城</option>
            <option value="4-4-6">⚖️ 4-4-6 均衡分城</option>
          </select>
          <button class="btn btn-primary" id="mt-build">🏗️ 在此建城</button>
        </div>
      `;
    } else if (isMine) {
      const yInfo = t.tile_type === 'resource' ? X().getWildTileHourlyBonus(t.level) : null;
      actionHtml = `
        <p class="text-good" style="margin:6px 0">🚩 这是您的领地！${yInfo ? `（每小时产出 +${yInfo.res}${yInfo.copper ? ` + 🪙${yInfo.copper}` : ''}）` : ''}</p>
        ${t.tile_type === 'resource' ? `<button class="btn btn-sm" style="color:#a82419;width:100%" id="mt-drop-wild">🏳️ 放弃此资源地（腾出领地名额去抢高级地）</button>` : ''}
      `;
    } else {
      actionHtml = `
        <div class="form-row">
          <label>出战将：</label>
          <select id="mt-gen" style="flex:1">${idleGens.map(g => `<option value="${g.id}">${g.name}(Lv.${g.level} 体${Math.floor(g.stamina)}%)</option>`).join('')}</select>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" style="flex:1" id="mt-atk" ${idleGens.length === 0 ? 'disabled' : ''}>⚔️ 率当前城池全军攻占（守力 ${fmtNum(t.defense)}）</button>
        </div>
      `;
    }

    openModal(`🗺️ (${t.x}, ${t.y}) ${t.name}`, `
      <div class="calc-box">
        类型：<strong>${t.tile_type === 'resource' ? '资源地' : t.tile_type === 'town' ? 'NPC村镇城' : t.tile_type === 'player_city' ? '玩家城池' : '空白建城地'}</strong> · Lv.${t.level}<br>
        归属：<strong>${t.owner_name || '无主'}</strong> · 格局：${t.layout} · 守备力：${fmtNum(t.defense)}
      </div>
      ${actionHtml}
      <div class="modal-actions">
        <button class="btn btn-sm" style="flex:1" id="mt-zoom">🔍 放大 5×5 视窗到此坐标</button>
      </div>
    `);

    $('mt-zoom').onclick = () => {
      mapCamX = Math.max(0, Math.min(15, t.x - 2));
      mapCamY = Math.max(0, Math.min(15, t.y - 2));
      mapMode = '5x5';
      closeModal();
      renderStage();
    };

    if ($('mt-drop-wild')) $('mt-drop-wild').onclick = async () => {
      const r = await E().abandonWildTile(t.id);
      act(r, true);
    };
    if ($('mt-build')) $('mt-build').onclick = async () => {
      const r = await E().interactMapTile(t, 'build_on_empty', null, $('mt-layout').value);
      act(r, true);
    };
    if ($('mt-atk')) $('mt-atk').onclick = async () => {
      const r = await E().interactMapTile(t, 'attack_tile', $('mt-gen').value);
      act(r, true);
    };
  }

  function speedButtonsHtml() {
    const it = S().get().items;
    return `
      <div class="seg-row">
        <button class="btn btn-gold btn-sm" style="flex:1" id="sh-sp15" ${(it.speed_15m || 0) <= 0 ? 'disabled' : ''}>⏩-15分(${it.speed_15m || 0})</button>
        <button class="btn btn-gold btn-sm" style="flex:1" id="sh-sp1h" ${(it.speed_1h || 0) <= 0 ? 'disabled' : ''}>⏱️-1时(${it.speed_1h || 0})</button>
        <button class="btn btn-primary btn-sm" style="flex:1" id="sh-spnow" ${(it.speed_instant || 0) <= 0 ? 'disabled' : ''}>⚡秒建(${it.speed_instant || 0})</button>
      </div>
    `;
  }

  function bindSpeedButtons() {
    if ($('sh-sp15')) $('sh-sp15').onclick = () => act(E().useItem('speed_15m'), true);
    if ($('sh-sp1h')) $('sh-sp1h').onclick = () => act(E().useItem('speed_1h'), true);
    if ($('sh-spnow')) $('sh-spnow').onclick = () => act(E().useItem('speed_instant'), true);
  }

  function openFieldSheet(idx) {
    const city = S().getActiveCity();
    const f = city.fields[idx];
    const tpl = D().RESOURCE_FIELDS[f.type];
    const curP = S().getFieldHourlyProd(f.type, f.level);
    const nextP = S().getFieldHourlyProd(f.type, f.level + 1);
    const cost = S().getFieldCost(f.type, f.level + 1);
    const sec = S().getBuildTime(tpl.baseTime, f.level + 1, city);
    const busy = city.buildQueue.find(q => q.targetType === 'field' && q.key === idx);
    openModal(`${tpl.name} #${idx + 1}（Lv.${f.level}）`, `
      <p class="muted">当前产量：<strong>${curP}/时</strong> → 下级 <strong>${nextP}/时</strong></p>
      <div class="calc-box" style="margin:8px 0">
        升级耗时：<strong>${fmtMs(sec * 1000)}</strong><br>
        所需资源：🌲${cost.wood} · ⛏️${cost.iron} · 🌾${cost.food}
      </div>
      ${busy ? speedButtonsHtml() : `<div class="modal-actions"><button class="btn btn-primary" style="flex:1" id="sh-up">🏗️ 升级至 Lv.${f.level + 1}</button></div>`}
    `);
    if ($('sh-up')) $('sh-up').onclick = () => act(E().upgradeField(city, idx), true);
    bindSpeedButtons();
  }

  function openBuildSheet(key) {
    const city = S().getActiveCity();
    const b = D().BUILDINGS[key];
    const lv = city.buildings[key] || 0;
    const cost = S().getBuildingCost(key, lv + 1);
    const sec = S().getBuildTime(b.baseTime, lv + 1, city);
    const busy = city.buildQueue.find(q => q.targetType === 'building' && q.key === key);
    openModal(`${b.icon} ${b.name}（Lv.${lv}/${city.maxBuildLv}）`, `
      <p class="muted">${b.desc}</p>
      <div class="calc-box" style="margin:8px 0">
        升级耗时：<strong>${fmtMs(sec * 1000)}</strong><br>
        所需资源：🌲${cost.wood} · ⛏️${cost.iron} · 🌾${cost.food}
      </div>
      ${busy ? speedButtonsHtml() : `<div class="modal-actions"><button class="btn btn-primary" style="flex:1" id="sh-up">🏗️ 升级至 Lv.${lv + 1}</button></div>`}
    `);
    if ($('sh-up')) $('sh-up').onclick = () => act(E().upgradeBuilding(city, key), true);
    bindSpeedButtons();
  }

  function openGeneralSheet(gid) {
    const st = S().get();
    const city = S().getActiveCity();
    const g = st.generals.find(x => x.id === gid);
    if (!g) return;
    openModal(`🎖️ ${g.name}（Lv.${g.level} · ★${g.stars}）`, `
      <div class="calc-box">
        成长 ${g.growth} · 攻 ${g.atk} / 防 ${g.def} / 智 ${g.intel}<br>
        体力 ${Math.floor(g.stamina)}% · 忠诚 ${g.loyalty}% · 经验 ${g.exp}/${S().getGenExpNeed(g.level)}
      </div>
      <div class="form-row" style="margin-top:8px">
        <button class="btn btn-primary btn-sm" style="flex:1" id="g-def">🏰 任命守城</button>
        <button class="btn btn-good btn-sm" style="flex:1" id="g-pill">💊 大还丹(${st.items.heal_pill || 0})</button>
        <button class="btn btn-sm" style="color:#a82419" id="g-dismiss">遣散</button>
      </div>
      <div style="margin-top:8px">
        <div class="muted" style="margin-bottom:4px">当前装备（点卸下）与背包可穿戴装备：</div>
        <div class="form-row">
          ${['weapon', 'armor', 'horse'].map(sl => g.equip[sl]
            ? `<button class="btn btn-sm" data-unq="${sl}">卸 ${g.equip[sl].name}</button>`
            : `<span class="tag">${sl === 'weapon' ? '无武器' : sl === 'armor' ? '无防具' : '无坐骑'}</span>`
          ).join('')}
        </div>
        ${st.equips.map(eq => `
          <div class="card-row" style="padding:5px 0;border-bottom:1px solid #eadbc0">
            <span>${eq.icon} ${eq.refine > 0 ? `[${eq.refine}炼]` : ''}${eq.name}</span>
            <button class="btn btn-primary btn-sm" data-eq="${eq.id}">穿戴</button>
          </div>
        `).join('')}
      </div>
    `);
    $('g-def').onclick = () => act(E().setDefender(city, gid), true);
    $('g-pill').onclick = () => act(E().useItem('heal_pill', gid), true);
    $('g-dismiss').onclick = () => { if (confirm(`确定遣散 ${g.name}？`)) act(E().dismissGeneral(gid), true); };
    $('modal-body').querySelectorAll('[data-unq]').forEach(b => { b.onclick = () => { act(E().unequipFromGeneral(gid, b.dataset.unq)); openGeneralSheet(gid); }; });
    $('modal-body').querySelectorAll('[data-eq]').forEach(b => { b.onclick = () => { act(E().equipToGeneral(gid, b.dataset.eq)); openGeneralSheet(gid); }; });
  }

  function openNpcSheet(npcId) {
    const st = S().get();
    const npc = D().NPC_LORDS.find(n => n.id === npcId);
    const ns = st.npcState[npcId] || { relation: npc.relationInit, power: npc.initPower };
    const idleGens = st.generals.filter(g => g.status === 'idle');
    const labels = {
      visit_exp: '🧙 请教武艺（粮180 → 海量经验）',
      gift: '🎁 送礼结好（🪙180 → 好感+15）',
      borrow_food: '🌾 盟友借粮（好感≥60 免费借粮）',
      duel: '👹 武将单挑擂台（不损兵！赢神驹）',
      raid_npc: `⚔️ 突袭劫粮（需总攻约 ${Math.round(ns.power * 0.85)}）`
    };
    openModal(`${npc.icon} ${npc.name}（好感 ${ns.relation}）`, `
      <p class="muted" style="margin-bottom:8px">「${npc.quote}」</p>
      <div class="form-row">
        <label>派遣武将：</label>
        <select id="npc-g" style="flex:1">${idleGens.map(g => `<option value="${g.id}">${g.name} (Lv.${g.level} ★${g.stars})</option>`).join('')}</select>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;margin-top:8px">
        ${npc.actions.map(a => {
          const cd = (st.npcCooldowns[`${npcId}_${a}`] || 0) - Date.now();
          return `<button class="btn btn-primary" data-na="${a}" ${cd > 0 ? 'disabled' : ''}>${cd > 0 ? `⏳ 冷却 ${fmtMs(cd)}` : labels[a]}</button>`;
        }).join('')}
      </div>
    `);
    $('modal-body').querySelectorAll('[data-na]').forEach(b => {
      b.onclick = () => act(E().interactNpc(npcId, b.dataset.na, $('npc-g') ? $('npc-g').value : null), true);
    });
  }

  function openQueuesSheet() {
    const st = S().get();
    const city = S().getActiveCity();
    const now = Date.now();
    const lines = [];
    city.buildQueue.forEach(q => lines.push(`🏗️ ${q.name} · 余 ${fmtMs(q.finishAt - now)}`));
    city.trainQueue.forEach(q => lines.push(`⛺ 征 ${q.name} ×${q.remaining}`));
    st.marches.forEach(m => lines.push(`${m.phase === 'going' ? '🚩出征' : '🏠返程'} ${m.targetName}(${m.generalName}) · 余 ${fmtMs(m.finishAt - now)}`));
    st.transports.forEach(t => lines.push(`🚚 运往 ${t.toName} · 余 ${fmtMs(t.finishAt - now)}`));

    openModal(`📌 当前全部队列（建造上限 ${E().getMaxBuildQueue()} 队）`, `
      ${lines.length ? lines.map(l => `<div class="card" style="margin-bottom:6px">${l}</div>`).join('') : '<p class="muted">当前没有任何排队中的任务。</p>'}
      ${speedButtonsHtml()}
      <div class="modal-actions">
        <button class="btn btn-good" style="flex:1" id="q-add-slot" ${(st.items.build_queue_card || 0) <= 0 ? 'disabled' : ''}>🏗️ 使用工匠队列令 (+1建造队列，剩${st.items.build_queue_card || 0})</button>
      </div>
    `);
    bindSpeedButtons();
    $('q-add-slot').onclick = () => act(E().useItem('build_queue_card'), true);
  }

  function openTransportModal() {
    const st = S().get();
    const cur = S().getActiveCity();
    const others = st.cities.filter(c => c.id !== cur.id);
    const troopKeys = Object.keys(cur.troops).filter(k => (cur.troops[k] || 0) > 0);
    openModal(`🚚 从【${cur.name}】运粮/调兵`, `
      <div class="form-row"><label>目标城：</label><select id="tr-to" style="flex:1">${others.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
      <div class="form-row">
        <input id="tr-w" type="number" min="0" value="0" placeholder="木" style="flex:1" />
        <input id="tr-i" type="number" min="0" value="0" placeholder="铁" style="flex:1" />
        <input id="tr-f" type="number" min="0" value="500" placeholder="粮" style="flex:1" />
      </div>
      ${troopKeys.map(k => `
        <div class="form-row"><span style="flex:1">${D().UNITS[k].icon}${D().UNITS[k].name}(${cur.troops[k]})</span><input class="tr-u" data-uid="${k}" type="number" min="0" max="${cur.troops[k]}" value="0" style="width:76px" /></div>
      `).join('')}
      <div class="modal-actions"><button class="btn btn-primary" style="flex:1" id="tr-go">🚚 立即发车</button></div>
    `);
    $('tr-go').onclick = () => {
      const troops = {};
      $('modal-body').querySelectorAll('.tr-u').forEach(i => { troops[i.dataset.uid] = Number(i.value) || 0; });
      act(E().transportBetweenCities(cur.id, $('tr-to').value, { wood: $('tr-w').value, iron: $('tr-i').value, food: $('tr-f').value }, troops), true);
    };
  }

  function openFoundModal() {
    const city = S().getActiveCity();
    openModal('🚩 开荒建立分城（木1600/铁1400/粮1800）', `
      <p class="muted" style="margin-bottom:10px">当前城池 ${S().get().cities.length} / ${S().getRank().maxCities}（提升爵位可扩充上限）</p>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button class="btn btn-primary" id="fc-1112">🌾 1-1-12 产粮分城（老玩家最推荐！）</button>
        <button class="btn btn-good" id="fc-662">⛏️ 6-6-2 工矿造兵城</button>
        <button class="btn" id="fc-446">⚖️ 4-4-6 均衡发展城</button>
      </div>
    `);
    $('fc-1112').onclick = () => act(E().foundSubCity(city, '1-1-12'), true);
    $('fc-662').onclick = () => act(E().foundSubCity(city, '6-6-2'), true);
    $('fc-446').onclick = () => act(E().foundSubCity(city, '4-4-6'), true);
  }

  function openTransferModal() {
    const st = S().get();
    const bagRef = st.equips.filter(e => e.refine > 0);
    const allEq = [];
    st.equips.forEach(e => allEq.push({ eq: e, owner: '背包' }));
    st.generals.forEach(g => ['weapon','armor','horse'].forEach(s => { if (g.equip[s]) allEq.push({ eq: g.equip[s], owner: g.name }); }));
    openModal('✨ 初炼/高炼属性转移（消耗🔮1）', `
      <div class="form-row"><label>高炼源：</label><select id="t-src" style="flex:1">${bagRef.length ? bagRef.map(e => `<option value="${e.id}">[${e.refine}炼]${e.name}(${e.slot})</option>`).join('') : '<option value="">背包无带炼化装备</option>'}</select></div>
      <div class="form-row"><label>目标装：</label><select id="t-tgt" style="flex:1">${allEq.map(x => `<option value="${x.eq.id}">[${x.eq.refine}炼]${x.eq.name}(${x.eq.slot}·${x.owner})</option>`).join('')}</select></div>
      <div class="modal-actions"><button class="btn btn-primary" style="flex:1" id="t-go">✨ 100% 转移炼化属性</button></div>
    `);
    $('t-go').onclick = () => act(E().transferRefine($('t-src').value, $('t-tgt').value), true);
  }

  function openRaidAlertModal() {
    const st = S().get();
    const r = st.incomingRaids[0];
    if (!r) return;
    openModal('🚨 敌对 NPC 来袭预警！', `
      <div class="calc-box">
        来犯敌军：<strong>${r.npcName}</strong>（战力 ${r.power}）<br>
        目标城池：<strong>${r.cityName}</strong><br>
        预计抵达：<strong>${fmtMs(r.arriveAt - Date.now())}</strong> 后
      </div>
      <p class="muted" style="margin:8px 0">可前往【城池】升级城墙/地窖、调兵回防，或立刻使用【免战牌】直接劝退敌军！</p>
      <div class="modal-actions">
        <button class="btn btn-primary" style="flex:1" id="ra-peace" ${(st.items.peace_card || 0) <= 0 ? 'disabled' : ''}>🕊️ 使用免战牌劝退（剩${st.items.peace_card || 0}）</button>
      </div>
    `);
    $('ra-peace').onclick = () => act(E().useItem('peace_card'), true);
  }

  function openEventModal() {
    const st = S().get();
    const ev = D().RANDOM_EVENTS.find(e => e.id === st.activeEvent);
    if (!ev) return;
    openModal(`✨ 奇遇 · ${ev.title}`, `
      <p style="margin-bottom:10px">${ev.desc}</p>
      <div style="display:flex;flex-direction:column;gap:8px">
        <button class="btn btn-primary" id="ev-a">${ev.choiceA.label}</button>
        <button class="btn btn-good" id="ev-b">${ev.choiceB.label}</button>
      </div>
    `);
    $('ev-a').onclick = () => act(E().resolveRandomEvent('A'), true);
    $('ev-b').onclick = () => act(E().resolveRandomEvent('B'), true);
  }

  function openSaveModal() {
    const creds = C().getCreds();
    const code = S().exportCode();
    openModal('☁️ Turso 云存档 & 离线备份', `
      ${creds ? `
        <p class="text-good" style="margin-bottom:8px">已绑定云端账号：${creds.account}（每 30 秒自动同步）</p>
        <div class="seg-row">
          <button class="btn btn-primary btn-sm" style="flex:1" id="c-push">☁️ 立即上传</button>
          <button class="btn btn-sm" id="c-unbind">切换账号</button>
        </div>
      ` : `
        <div class="form-row"><input id="b-acc" type="text" placeholder="账号" style="flex:1" /><input id="b-pin" type="password" placeholder="密码/PIN" style="flex:1" /></div>
        <div class="seg-row">
          <button class="btn btn-primary btn-sm" style="flex:1" id="c-bind">☁️ 注册上传</button>
          <button class="btn btn-good btn-sm" style="flex:1" id="c-pull">📥 云端登录</button>
        </div>
      `}
      <textarea id="s-code" rows="2" style="width:100%;margin:8px 0">${code}</textarea>
      <div class="seg-row">
        <button class="btn btn-sm" style="flex:1" id="s-copy">复制存档码</button>
        <button class="btn btn-sm" style="flex:1" id="s-imp">导入存档码</button>
        <button class="btn btn-sm" style="color:#a82419" id="s-reset">重开</button>
      </div>
    `);
    if (creds) {
      $('c-push').onclick = async () => { toast('同步中...'); const r = await C().uploadState(S().get()); toast(r.msg, !r.ok); updateTopbar(); };
      $('c-unbind').onclick = async () => {
        if (confirm('先上传保存当前进度并退出登录？')) {
          await C().uploadState(S().get());
          S().clearSave();
          C().clearCreds();
          closeModal();
          showSetup();
          toast('已安全退出登录');
        }
      };
    } else {
      $('c-bind').onclick = async () => { const r = await C().registerAndUpload($('b-acc').value, $('b-pin').value, S().get()); toast(r.msg, !r.ok); updateTopbar(); if (r.ok) openSaveModal(); };
      $('c-pull').onclick = async () => { const r = await C().loginAndDownload($('b-acc').value, $('b-pin').value); toast(r.msg, !r.ok); if (r.ok && r.state) { S().setState(r.state); E().tick(); closeModal(); enterGame(); } };
    }
    $('s-copy').onclick = () => { $('s-code').select(); document.execCommand('copy'); toast('已复制'); };
    $('s-imp').onclick = () => { try { S().importCode($('s-code').value); E().tick(); closeModal(); enterGame(); toast('导入成功'); } catch (e) { toast('无效存档码', true); } };
    $('s-reset').onclick = () => { if (confirm('确定清空本地存档重开？')) { S().clearSave(); C().clearCreds(); closeModal(); showSetup(); } };
  }

  // ===== 刷山寨实时计算器 =====
  // 💃 铜雀台红颜闺房互动弹窗（古风浪漫轻成人互动！）
  function openBeautySheet(beautyId, customQuote) {
    const st = S().get();
    const tpl = X().BEAUTIES.find(b => b.id === beautyId);
    if (!tpl) return;
    const unlocked = (st.rankLv || 0) >= tpl.unlockRank;
    const bs = (st.beauties && st.beauties[beautyId]) || { lv: 1, exp: 0, lastDateAt: 0 };
    const needExp = bs.lv * 100;
    const quote = customQuote || tpl.quotes[Math.floor(Math.random() * tpl.quotes.length)];
    const nightDone = st.beautyNightDate === S().getTodayStr();

    openModal(`💃 铜雀台 · ${tpl.name}（${X().getIntimacyTitle(bs.lv)}）`, `
      <div style="display:flex;gap:10px;align-items:center">
        <div>${tpl.svg}</div>
        <div style="flex:1">
          <div style="font-weight:800;color:#a61e4d">${tpl.name} · ${tpl.tag}（亲密 Lv.${bs.lv}/10）</div>
          <div class="muted">${tpl.bonusDesc}（当前 +${Math.round(bs.lv * tpl.bonusPerLv * 100)}%）</div>
          <div class="hp-bar" style="margin-top:4px"><div class="hp-fill en" style="width:${Math.min(100, (bs.exp / needExp) * 100)}%"></div></div>
        </div>
      </div>
      <div class="quote-box">${quote}</div>
      ${unlocked ? `
        <div style="display:flex;flex-direction:column;gap:7px">
          <button class="btn btn-rose" id="bt-date">💋 轻怜约会（免费 · 亲密+35 · 触发佳人私语）</button>
          <button class="btn btn-gold" id="bt-gift">🍷 赏赐金钗胭脂（🪙300 · 亲密+75）</button>
          <button class="btn btn-primary" id="bt-night" ${nightDone ? 'disabled' : ''}>${nightDone ? '🌙 今日已在铜雀台留宿（明晚再来）' : '🌙 铜雀留宿（每日1次 · 全军满能量 + 1小时攻+12% + 炼化石×1）'}</button>
        </div>
      ` : `<p class="text-danger">需爵位晋升至【${D().RANKS[tpl.unlockRank].name}】方可迎【${tpl.name}】入铜雀台！</p>`}
    `);

    if (unlocked) {
      $('bt-date').onclick = () => { const r = E().interactBeauty(beautyId, 'date'); act(r); if (r.ok) openBeautySheet(beautyId, r.quote); };
      $('bt-gift').onclick = () => { const r = E().interactBeauty(beautyId, 'gift'); act(r); if (r.ok) openBeautySheet(beautyId, r.quote); };
      $('bt-night').onclick = () => { const r = E().interactBeauty(beautyId, 'night'); act(r); if (r.ok) openBeautySheet(beautyId, r.quote); };
    }
  }

  // 🎬 可视化 5 回合动态战棋动画剧场
  let battleTimer = null;
  function playBattleTheater(battle, finalMsg) {
    if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
    const synTxt = battle.power.synergies.length ? battle.power.synergies.map(x => `【${x.name}】`).join('') : '无羁绊';
    openModal(`🎬 战棋演武 · ${battle.enemyName}`, `
      <div class="battle-stage">
        <div>
          <div class="card-row"><strong style="color:#ff8787">👹 ${battle.enemyName} [${battle.enemyClass}]</strong><span id="bt-enhp-txt">100%</span></div>
          <div class="hp-bar"><div id="bt-enhp" class="hp-fill en" style="width:100%"></div></div>
        </div>
        <div id="bt-flash" class="skill-flash">⚔️ 两军列阵！触发羁绊：${synTxt}</div>
        <div>
          <div class="card-row"><strong style="color:#8ce99a">🚩 我方大军（总攻 ${fmtNum(battle.power.totalAtk)}）</strong><span id="bt-myhp-txt">100%</span></div>
          <div class="hp-bar"><div id="bt-myhp" class="hp-fill my" style="width:100%"></div></div>
        </div>
        <div id="bt-log" style="font-size:11px;min-height:64px;background:rgba(0,0,0,0.35);padding:6px;border-radius:6px;line-height:1.45"></div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-gold" style="flex:1" id="bt-skip">⏩ 跳过动画看结算</button>
      </div>
    `);

    let step = 0;
    const renderStep = (r) => {
      const enPct = Math.round((r.enHp / r.enHpMax) * 100);
      const myPct = Math.round((r.myHp / r.myHpMax) * 100);
      if ($('bt-enhp')) $('bt-enhp').style.width = enPct + '%';
      if ($('bt-myhp')) $('bt-myhp').style.width = myPct + '%';
      if ($('bt-enhp-txt')) $('bt-enhp-txt').textContent = enPct + '%';
      if ($('bt-myhp-txt')) $('bt-myhp-txt').textContent = myPct + '%';
      if ($('bt-flash')) $('bt-flash').textContent = `第 ${r.round} 回合 · ${r.eventTxt}`;
      if ($('bt-log')) $('bt-log').innerHTML += `<div>[R${r.round}] 我军造成 <strong style="color:#ffd43b">${r.myDmg}</strong> 伤害${r.enDmg ? `，敌军反击 ${r.enDmg}` : ''}</div>`;
    };
    const finish = () => {
      if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
      if ($('bt-flash')) $('bt-flash').textContent = battle.win ? `🏆 凯旋大捷！${finalMsg}` : `🛡️ 战斗结束：${finalMsg}`;
      if ($('bt-skip')) { $('bt-skip').textContent = '✅ 确认关闭'; $('bt-skip').onclick = closeModal; }
    };

    $('bt-skip').onclick = () => {
      while (step < battle.rounds.length) { renderStep(battle.rounds[step]); step++; }
      finish();
    };

    battleTimer = setInterval(() => {
      if (step >= battle.rounds.length) return finish();
      renderStep(battle.rounds[step]);
      step++;
    }, 650);
  }

  function openGachaResultModal(pulled) {
    openModal('🎰 点将台寻访结果！', `
      <div style="display:flex;flex-direction:column;gap:6px">
        ${pulled.map(({ gen, kept }) => {
          const q = D().getGeneralQuality(gen.stars);
          return `
            <div class="card" style="border-left:4px solid ${q.color};background:${q.bg}">
              <div class="card-row">
                <strong style="color:${q.color}">${gen.gender === '女' ? '👩' : '🧔'} ${gen.name} [${q.name} · ★${gen.stars}]</strong>
                <span class="tag">${kept ? '已入麾下' : '满员折现🪙'}</span>
              </div>
              <div class="muted">成长 ${gen.growth} · 绝技【${X().getGeneralSkill(gen).name}】</div>
            </div>
          `;
        }).join('')}
      </div>
    `);
  }

  function openGiftsModal() {
    const st = S().get();
    const maxOffice = Math.max(...st.cities.map(c => c.buildings.office || 1));
    const claimable = E().getClaimableOfficeGifts();
    const nextOfficeGift = maxOffice < 21 ? D().getOfficeGift(maxOffice + 1) : null;

    openModal('🎁 开国新手礼 & 官府升级成长礼包', `
      <div class="card highlight" style="margin-bottom:8px">
        <div class="card-row">
          <span class="card-title">${D().NEWBIE_GIFT.title}</span>
          <button class="btn btn-primary btn-sm" id="gf-newbie" ${st.newbieGiftClaimed ? 'disabled' : ''}>${st.newbieGiftClaimed ? '已领取' : '立即领取'}</button>
        </div>
        <div class="muted">${D().NEWBIE_GIFT.desc}</div>
      </div>

      <h4 style="color:#5b2610;margin:8px 0 6px">🏛️ 官府升级礼包（当前最高官府 Lv.${maxOffice} · 每升1级必得礼包！）</h4>
      ${claimable.length === 0 ? '<p class="muted">当前所有已达标官府礼包均已领完！继续升级官府即可解锁下一份大礼。</p>' : claimable.map(g => `
        <div class="card highlight" style="margin-bottom:6px">
          <div class="card-row">
            <span class="card-title">${g.title}</span>
            <button class="btn btn-primary btn-sm" data-oglv="${g.level}">🎁领取</button>
          </div>
          <div class="muted">木铁粮+${g.res.wood} · 🪙+${g.copper} · 多项加速/炼石/招贤/印绶${g.unlockPolicy ? ' + 解锁新国策槽！' : ''}</div>
        </div>
      `).join('')}

      ${nextOfficeGift ? `
        <div class="card" style="margin-top:8px;opacity:0.85">
          <div class="card-title">🔒 下级预告：${nextOfficeGift.title}</div>
          <div class="muted">官府升至 Lv.${nextOfficeGift.level} 解锁：三资源+${nextOfficeGift.res.wood}、🪙+${nextOfficeGift.copper}${nextOfficeGift.unlockPolicy ? ' + 解锁新国策！' : ''}</div>
        </div>
      ` : ''}
    `);

    if ($('gf-newbie')) $('gf-newbie').onclick = () => { act(E().claimNewbieGift()); openGiftsModal(); };
    $('modal-body').querySelectorAll('[data-oglv]').forEach(b => {
      b.onclick = () => { act(E().claimOfficeGift(Number(b.dataset.oglv))); openGiftsModal(); };
    });
  }

  function openPolicyModal() {
    const st = S().get();
    const maxSlots = S().getMaxPolicySlots();
    const activeHtml = st.policies.length === 0
      ? '<p class="muted">尚未颁布国策，快来免费抽取第一条【九万亩】核心大国策！</p>'
      : st.policies.map(pid => {
          const p = D().POLICIES.find(x => x.id === pid);
          return p ? `<div class="card highlight" style="margin-bottom:6px"><div class="card-title">${p.icon} ${p.name}</div><div class="muted">${p.desc}</div></div>` : '';
        }).join('');

    let draftHtml = '';
    if (st.policies.length < maxSlots) {
      if (!st.policyChoices || st.policyChoices.length === 0) E().rollPolicyChoices();
      const picks = (st.policyChoices || []).map(id => D().POLICIES.find(x => x.id === id)).filter(Boolean);
      draftHtml = `
        <h4 style="color:#a63429;margin:10px 0 6px">🎲 国策三选一（可激活 ${st.policies.length}/${maxSlots}，每升3级官府+1槽）</h4>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${picks.map(p => `
            <button class="btn btn-gold" style="text-align:left;padding:8px 10px" data-pick-pol="${p.id}">
              <div><strong>${p.icon} ${p.name}</strong></div>
              <div style="font-size:11px;font-weight:400">${p.desc}</div>
            </button>
          `).join('')}
        </div>
      `;
    } else {
      draftHtml = `<p class="muted" style="margin-top:8px">当前国策槽已满（${st.policies.length}/${maxSlots}），继续升级官府解锁更多强力国策！</p>`;
    }

    openModal('📜 大国策系统（参考《九万亩》三选一）', activeHtml + draftHtml);
    $('modal-body').querySelectorAll('[data-pick-pol]').forEach(b => {
      b.onclick = () => { act(E().choosePolicy(b.dataset.pickPol), true); };
    });
  }

  function refreshRaidCalc() {
    const box = $('raid-calc-preview');
    if (!box) return;
    const st = S().get();
    const gen = st.generals.find(g => g.id === ($('raid-gen') ? $('raid-gen').value : ''));
    const troops = {};
    document.querySelectorAll('.raid-unit-input').forEach(i => { troops[i.dataset.uid] = Math.max(0, Math.floor(Number(i.value) || 0)); });
    const camp = D().getBanditCamp(selectedBanditLv);
    const p = S().calcArmyAttack(gen, troops, false, camp.enemyClass, false);
    const travelSec = Math.max(20, Math.min(240, Math.round((camp.dist / Math.max(5, p.finalSpeed)) * 70)));
    const ok = p.totalAtk >= camp.losslessAtk;
    const synLine = p.synergies.length
      ? `<div class="text-good" style="font-size:11px">✨ 羁绊：${p.synergies.map(x => x.name).join(' + ')}</div>`
      : `<div class="muted" style="font-size:11px">提示：混编[盾+枪]或[骑+弓]可激活强力羁绊！</div>`;
    box.innerHTML = `总攻 <strong>${fmtNum(p.totalAtk)}</strong> / 无损 ${fmtNum(camp.losslessAtk)} · 能量${Math.round(p.energyFactor * 100)}% · ${travelSec}秒 · ${ok ? '<span class="text-good">✅无损</span>' : p.totalAtk >= camp.losslessAtk * 0.55 ? '<span class="text-warn">⚠️小损</span>' : '<span class="text-danger">❌不足</span>'}${synLine}`;
  }

  function autoFillLossless() {
    const st = S().get();
    const city = S().getActiveCity();
    const camp = D().getBanditCamp(selectedBanditLv);
    const gen = st.generals.find(g => g.id === ($('raid-gen') ? $('raid-gen').value : ''));
    const base = S().calcArmyAttack(gen, {}, false);
    let rem = Math.max(0, (camp.losslessAtk - base.genAtk) / (1 + base.totalAtkPct));
    const inputs = Array.from(document.querySelectorAll('.raid-unit-input')).sort((a, b) => D().UNITS[b.dataset.uid].atk - D().UNITS[a.dataset.uid].atk);
    inputs.forEach(inp => {
      const u = D().UNITS[inp.dataset.uid];
      const avail = city.troops[u.id] || 0;
      const take = rem <= 0 ? 0 : Math.min(avail, Math.ceil(rem / u.atk));
      inp.value = take;
      rem -= take * u.atk;
    });
    refreshRaidCalc();
    toast('已按无损线自动配兵');
  }

  function bindStageEvents() {
    const st = S().get();
    const city = S().getActiveCity();
    $('main-stage').querySelectorAll('[data-act]').forEach(el => {
      el.onclick = () => {
        const a = el.dataset.act;
        if (a === 'page-prev') { pageIdx--; renderStage(); }
        else if (a === 'page-next') { pageIdx++; renderStage(); }
        else if (a === 'tap-field') openFieldSheet(Number(el.dataset.idx));
        else if (a === 'tap-build') openBuildSheet(el.dataset.key);
        else if (a === 'tap-gen') openGeneralSheet(el.dataset.gid);
        else if (a === 'tap-npc') openNpcSheet(el.dataset.npcid);
        else if (a === 'open-found-modal') openFoundModal();
        else if (a === 'open-trans-modal') openTransportModal();
        else if (a === 'open-transfer-modal') openTransferModal();
        else if (a === 'switch-city') { st.activeCityId = el.dataset.cid; updateTopbar(); renderStage(); }
        else if (a === 'abandon-city') {
          if (confirm('确定放弃该城？放弃后将自动变为大地图上的 NPC 城市并释放爵位名额！')) {
            E().abandonCity(el.dataset.cid).then(r => act(r));
          }
        }
        else if (a === 'tap-tile') openMapTileSheet(Number(el.dataset.tid));
        else if (a === 'map-move') {
          mapCamX = Math.max(0, Math.min(15, mapCamX + Number(el.dataset.dx)));
          mapCamY = Math.max(0, Math.min(15, mapCamY + Number(el.dataset.dy)));
          renderStage();
        }
        else if (a === 'refresh-map') loadWorldMap(true);
        else if (a === 'recruit') act(E().recruitUnit(city, el.dataset.uid, $(`rec-${el.dataset.uid}`).value));
        else if (a === 'recruit-max') {
          const u = D().UNITS[el.dataset.uid];
          const d = (st.faction === 'wu' && u.id === 'danyang') ? 0.85 : 1;
          const m = Math.min(Math.floor(city.res.wood / (u.cost.wood * d)), Math.floor(city.res.iron / (u.cost.iron * d)), Math.floor(city.res.food / (u.cost.food * d)));
          if (m <= 0) toast('资源不足', true); else act(E().recruitUnit(city, u.id, m));
        }
        else if (a === 'research') act(E().researchUnit(city, el.dataset.uid));
        else if (a === 'up-smith') act(E().upgradeSmithTech(city, el.dataset.key));
        else if (a === 'do-refine') act(E().refineEquip(el.dataset.eqid));
        else if (a === 'reroll-affix') act(E().rerollEquipAffix(el.dataset.eqid));
        else if (a === 'toggle-map-mode') { mapMode = mapMode === '20x20' ? '5x5' : '20x20'; renderStage(); }
        else if (a === 'open-gifts') openGiftsModal();
        else if (a === 'open-policies') openPolicyModal();
        else if (a === 'tap-beauty') openBeautySheet(el.dataset.bid);
        else if (a === 'gacha') {
          const r = E().gachaDraw(el.dataset.mode);
          act(r);
          if (r.ok && r.pulled) openGachaResultModal(r.pulled);
        }
        else if (a === 'go-tower') {
          const r = E().challengeTower($('tower-gen') ? $('tower-gen').value : null);
          act(r);
          if (r.battle) playBattleTheater(r.battle, r.msg);
        }
        else if (a === 'sweep-tower') act(E().sweepTower());
        else if (a === 'refresh-boss') loadWorldBoss(true);
        else if (a === 'hit-boss') {
          E().attackWorldBoss($('boss-gen') ? $('boss-gen').value : null).then(r => {
            if (r.boss) cachedBoss = r.boss;
            act(r);
            if (r.battle) playBattleTheater(r.battle, r.msg);
          });
        }
        else if (a === 'do-signin') act(E().claim7DaySignin());
        else if (a === 'daily-chest') act(E().claimDailyChest(Number(el.dataset.pts)));
        else if (a === 'camp-meal') act(E().claimCampMeal());
        else if (a === 'go-quests') { subTab = 'quests'; pageIdx = 0; renderStage(); }
        else if (a === 'refresh-chat') loadGlobalChat(true);
        else if (a === 'send-chat') {
          const txt = $('chat-input') ? $('chat-input').value : '';
          C().sendGlobalChat(st.lordName, st.faction, txt, 'chat').then(r => {
            toast(r.msg, !r.ok);
            if (r.ok) loadGlobalChat(false);
          });
        }
        else if (a === 'sell-eq') act(E().sellEquip(el.dataset.eqid));
        else if (a === 'bandit-range') { banditRange = Number(el.dataset.r); selectedBanditLv = banditRange * 10 + 1; renderStage(); }
        else if (a === 'pick-bandit') { selectedBanditLv = Number(el.dataset.lv); renderStage(); }
        else if (a === 'auto-lossless') autoFillLossless();
        else if (a === 'dispatch-bandit') {
          const troops = {};
          document.querySelectorAll('.raid-unit-input').forEach(i => { troops[i.dataset.uid] = Math.max(0, Math.floor(Number(i.value) || 0)); });
          act(E().dispatchMarch(city, 'bandit', selectedBanditLv, $('raid-gen').value, troops));
        }
        else if (a === 'attack-world') {
          const g = st.generals.find(x => x.status === 'idle');
          if (!g) return toast('无空闲武将', true);
          act(E().dispatchMarch(city, 'world_city', el.dataset.wcid, g.id, { ...city.troops }));
        }
        else if (a === 'tavern-order') act(E().refreshTavern(city, 'order'));
        else if (a === 'tavern-copper') act(E().refreshTavern(city, 'copper'));
        else if (a === 'hire-gen') act(E().hireGeneral(city, Number(el.dataset.idx)));
        else if (a === 'do-marry') act(E().marryGenerals($('marry-main').value, $('marry-sub').value, $('marry-focus').value));
        else if (a === 'shop-mode') { shopMode = el.dataset.m; pageIdx = 0; renderStage(); }
        else if (a === 'item-cat') { itemCat = el.dataset.cat; pageIdx = 0; renderStage(); }
        else if (a === 'buy-item') act(E().buyShopItem(el.dataset.iid));
        else if (a === 'buy-bm') act(E().buyBlackMarket(el.dataset.did));
        else if (a === 'use-item') act(E().useItem(el.dataset.iid));
        else if (a === 'sell-item') act(E().sellItem(el.dataset.iid, false));
        else if (a === 'sell-item-res') act(E().sellItem(el.dataset.iid, true));
        else if (a === 'do-trade') act(E().marketTrade(city, $('mkt-from').value, $('mkt-to').value, $('mkt-amt').value));
        else if (a === 'promote-rank') act(E().promoteRank());
        else if (a === 'claim-salary') act(E().claimDailySalary());
        else if (a === 'claim-quest') act(E().claimQuest(el.dataset.qid));
        else if (a === 'refresh-rank') loadLeaderboard(true);
      };
    });

    if (subTab === 'camps') {
      if ($('raid-gen')) $('raid-gen').onchange = refreshRaidCalc;
      document.querySelectorAll('.raid-unit-input').forEach(i => { i.oninput = refreshRaidCalc; });
      refreshRaidCalc();
    }
    if (subTab === 'ranklist' && !cachedLeaderboard) loadLeaderboard(false);
    if (subTab === 'worldmap' && C().getCachedMap().length === 0) loadWorldMap(false);
    if (subTab === 'boss' && !cachedBoss) loadWorldBoss(false);
    if (subTab === 'chat' && !cachedChat) loadGlobalChat(false);
  }

  async function loadWorldBoss(notify) {
    const res = await C().fetchWorldBoss();
    cachedBoss = res.boss;
    if (subTab === 'boss') renderStage();
    if (notify) toast(res.ok ? '全服世界 BOSS 状态已刷新' : '离线模式', !res.ok);
  }

  async function loadGlobalChat(notify) {
    const res = await C().fetchGlobalChat();
    cachedChat = res.messages;
    if (subTab === 'chat') renderStage();
    if (notify) toast(res.ok ? '公屏已刷新' : '离线模式', !res.ok);
  }

  async function loadWorldMap(notify) {
    const res = await C().fetchWorldMap(true);
    if (subTab === 'worldmap') renderStage();
    if (notify) toast(res.ok ? '20×20 九州地图已同步' : '地图拉取失败', !res.ok);
  }

  async function loadLeaderboard(notify) {
    const res = await C().fetchLeaderboard();
    cachedLeaderboard = res.rows;
    if (subTab === 'ranklist') renderStage();
    if (notify) toast(res.ok ? '榜单已刷新' : '离线模式：显示 NPC 霸主榜', !res.ok);
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.bnav-btn').forEach(b => { b.onclick = () => switchMainTab(b.dataset.tab); });
    $('city-select').onchange = (e) => { S().get().activeCityId = e.target.value; updateTopbar(); renderStage(); };
    $('btn-save-modal').onclick = openSaveModal;
    $('btn-quick-bag').onclick = () => {
      mainTab = 'jianghu';
      subTab = 'shop';
      shopMode = 'bag';
      pageIdx = 0;
      document.querySelectorAll('.bnav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === mainTab));
      renderSubnav();
      renderStage();
    };
    $('strip-queue').onclick = openQueuesSheet;
    $('btn-raid-alert').onclick = openRaidAlertModal;
    $('btn-open-event').onclick = openEventModal;
    $('btn-gift-pill').onclick = openGiftsModal;
    $('btn-policy-pill').onclick = openPolicyModal;
    $('btn-story-act').onclick = () => {
      const st = S().get();
      const step = X().MAIN_STORY[st.storyStep || 0];
      if (!step) return;
      if (step.check(st, S())) return act(E().claimStoryStep());
      const parts = step.go.split(':');
      if (parts[0] === 'modal') {
        if (parts[1] === 'gifts') openGiftsModal();
        else if (parts[1] === 'policy') openPolicyModal();
      } else if (parts[0] === 'tab') {
        mainTab = parts[1];
        subTab = parts[2];
        pageIdx = 0;
        document.querySelectorAll('.bnav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === mainTab));
        renderSubnav();
        renderStage();
      }
    };
    $('modal-close').onclick = closeModal;
    $('modal-overlay').onclick = (e) => { if (e.target === $('modal-overlay')) closeModal(); };

    $('tab-new-lord').onclick = () => {
      $('tab-new-lord').classList.add('btn-primary'); $('tab-cloud-login').classList.remove('btn-primary');
      $('panel-new-lord').classList.remove('hidden'); $('panel-cloud-login').classList.add('hidden');
    };
    $('tab-cloud-login').onclick = () => {
      $('tab-cloud-login').classList.add('btn-primary'); $('tab-new-lord').classList.remove('btn-primary');
      $('panel-cloud-login').classList.remove('hidden'); $('panel-new-lord').classList.add('hidden');
    };

    $('btn-start-game').onclick = async () => {
      const acc = ($('input-cloud-acc').value || '').trim();
      const pin = ($('input-cloud-pin').value || '').trim();
      const pin2 = ($('input-cloud-pin2').value || '').trim();
      const name = ($('input-lord-name').value || '').trim() || '泡面霸王';
      if (!acc || !pin) return toast('请填写注册账号与密码', true);
      if (pin !== pin2) return toast('两次输入的密码不一致！', true);

      toast('正在向 Turso 数据库注册账号并分配领地...');
      const st = S().createNewGame(name, selectedFaction);
      const tileRes = await C().claimStartingTile(acc.toLowerCase(), name, selectedFaction, st.cities[0].name);
      if (tileRes && tileRes.ok) st.cities[0].mapTileId = tileRes.tileId;
      const r = await C().registerAccount(acc, pin, st);
      if (!r.ok) {
        S().clearSave();
        return toast(r.msg, true);
      }
      enterGame();
      toast(r.msg);
    };

    $('btn-do-cloud-login').onclick = async () => {
      toast('连接 Turso 读档中...');
      const r = await C().loginAndDownload($('login-acc').value, $('login-pin').value);
      toast(r.msg, !r.ok);
      if (r.ok && r.state) { S().setState(r.state); E().tick(); enterGame(); }
    };

    $('btn-import-on-start').onclick = () => {
      openModal('📥 导入存档码', `
        <textarea id="si-txt" rows="3" style="width:100%" placeholder="粘贴存档码..."></textarea>
        <div class="modal-actions"><button class="btn btn-primary" style="flex:1" id="si-go">确认导入</button></div>
      `);
      $('si-go').onclick = () => {
        try { S().importCode($('si-txt').value); E().tick(); closeModal(); enterGame(); toast('导入成功'); }
        catch (e) { toast('无效存档码', true); }
      };
    };
  }

  return { bindGlobalEvents, showSetup, enterGame, updateTopbar, renderStage };
})();
