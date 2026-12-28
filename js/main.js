// 《方便面三国》启动入口、主循环与 Turso 云端自动同步
(function () {
  const S = window.FM.STATE;
  const E = window.FM.ENGINE;
  const UI = window.FM.UI;
  const C = window.FM.CLOUD;

  UI.bindGlobalEvents();

  const existing = S.load();
  if (existing) {
    UI.enterGame();
  } else {
    UI.showSetup();
  }

  // 主循环：0.5 秒流畅刷新；每 10 秒写 localStorage；每 30 秒自动同步 Turso 云端
  let lastNow = Date.now();
  let localSaveTimer = 0;
  let cloudSyncTimer = 0;

  setInterval(() => {
    const now = Date.now();
    const realDelta = Math.min(5, (now - lastNow) / 1000);
    lastNow = now;

    if (S.get()) {
      E.tick(realDelta);
      UI.updateTopbar();

      localSaveTimer += realDelta;
      if (localSaveTimer >= 10) {
        localSaveTimer = 0;
        S.save();
      }

      cloudSyncTimer += realDelta;
      if (cloudSyncTimer >= 30 && C.getCreds()) {
        cloudSyncTimer = 0;
        C.uploadState(S.get()).then(() => UI.updateTopbar());
      }
    }
  }, 500);
})();
