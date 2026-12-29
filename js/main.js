// 《方便面三国》现实时间同步主循环与 Turso 云端自动同步
(function () {
  const S = window.FM.STATE;
  const E = window.FM.ENGINE;
  const UI = window.FM.UI;
  const C = window.FM.CLOUD;

  UI.bindGlobalEvents();

  const existing = S.load();
  if (existing) {
    // 立刻补算离线期间的所有资源、建造、征兵、行军、NPC自动化！
    E.tick();
    S.save();
    UI.enterGame();
  } else {
    UI.showSetup();
  }

  let localSaveTick = 0;
  let cloudSyncTick = 0;

  setInterval(() => {
    if (!S.get()) return;
    E.tick();
    UI.updateTopbar();

    localSaveTick++;
    if (localSaveTick >= 10) {
      localSaveTick = 0;
      S.save();
    }

    cloudSyncTick++;
    if (cloudSyncTick >= 30 && C.getCreds()) {
      cloudSyncTick = 0;
      C.uploadState(S.get()).then(() => UI.updateTopbar());
    }
  }, 1000);
})();
