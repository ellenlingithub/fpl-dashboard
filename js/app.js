// =====================================================================
// app.js：启动页面，处理顶部标签切换
// 地址栏的 #后面部分 决定显示哪个视图，例如 .../#leaderboard
// 这样每个视图都有自己的链接，可以直接分享
// =====================================================================

// 每个视图第一次打开时才初始化（图表在隐藏状态下创建会尺寸不对）
const VIEWS = {
  gameweek: initGameweekView,
  leaderboard: initLeaderboard,
  value: initValueView,
  teams: initTeamsView,
  compare: initCompareView,
};
const initialized = new Set();

function showView() {
  let name = location.hash.slice(1);
  if (!VIEWS[name]) name = "gameweek";

  for (const view of Object.keys(VIEWS)) {
    document.getElementById(`view-${view}`).hidden = view !== name;
  }
  for (const link of document.querySelectorAll(".tabs-nav a")) {
    if (link.dataset.view === name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  if (!initialized.has(name)) {
    VIEWS[name]();
    initialized.add(name);
  }
}

async function main() {
  try {
    await loadData();
  } catch (error) {
    document.querySelector("main").replaceChildren(
      el("p", "placeholder", "Could not load data. If you opened this file directly, run a local server instead (see README)."),
    );
    return;
  }

  Chart.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  const gws = state.fpl.gameweeks;
  document.getElementById("hero-sub").textContent =
    `Stats, rankings and AI-written recaps for gameweeks ${gws[0].id}–${gws[gws.length - 1].id}.`;
  document.getElementById("updated").textContent =
    `Data updated ${new Date(state.fpl.generated_at).toLocaleString()}.`;

  window.addEventListener("hashchange", showView);
  showView();
}

main();
