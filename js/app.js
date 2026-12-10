// =====================================================================
// FPL 看板的全部交互逻辑
// 流程：读取两个 JSON 文件 → 生成比赛周按钮 → 点按钮时刷新所有区块
// =====================================================================

// 全局状态：放在这里，所有函数都能读到
let fplData = null;       // data/fpl_data.json（第一步生成）
let contentData = null;   // data/content.json（第二步生成，可能还不存在）
let avgChart = null;      // "平均分"柱状图
let topChart = null;      // "前 10 名球员"横向柱状图

// 从 CSS 里读颜色，这样深色模式切换时图表颜色也跟着变
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// 小工具：创建一个 HTML 元素并填入文字。
// 用 textContent 而不是 innerHTML，文字里即使有 < > 也只会当成普通字符显示，更安全。
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------------------------------------------------------------------
// 1. 读取数据
// ---------------------------------------------------------------------
async function loadData() {
  const fplResponse = await fetch("data/fpl_data.json");
  fplData = await fplResponse.json();

  // 文案文件是可选的：还没生成时页面也能正常显示
  try {
    const contentResponse = await fetch("data/content.json");
    if (contentResponse.ok) contentData = await contentResponse.json();
  } catch (error) {
    contentData = null;
  }
}

// ---------------------------------------------------------------------
// 2. 比赛周按钮
// ---------------------------------------------------------------------
function renderPicker() {
  const picker = document.getElementById("gw-picker");
  for (const gw of fplData.gameweeks) {
    const button = el("button", "", `GW ${gw.id}`);
    button.dataset.gw = gw.id;
    button.addEventListener("click", () => selectGameweek(gw.id));
    picker.appendChild(button);
  }
}

// 点了某一轮之后，刷新页面上所有跟这一轮有关的区块
function selectGameweek(gwId) {
  const gw = fplData.gameweeks.find((g) => g.id === gwId);

  // 高亮当前按钮
  for (const button of document.querySelectorAll("#gw-picker button")) {
    button.setAttribute("aria-pressed", Number(button.dataset.gw) === gwId);
  }

  renderTiles(gw);
  renderResults(gw);
  updateAvgChart(gwId);
  renderTopPlayers(gw);
  renderContent(gwId);
}

// ---------------------------------------------------------------------
// 3. 数字卡片
// ---------------------------------------------------------------------
function renderTiles(gw) {
  const tiles = document.getElementById("tiles");
  tiles.replaceChildren();   // 先清空旧内容

  // 和上一轮比，平均分涨了还是跌了
  const index = fplData.gameweeks.findIndex((g) => g.id === gw.id);
  const previous = fplData.gameweeks[index - 1];
  let avgNote = "First gameweek in this view";
  if (previous) {
    const diff = gw.average_score - previous.average_score;
    const sign = diff > 0 ? "+" : "";
    avgNote = `${sign}${diff} vs GW ${previous.id}`;
  }

  const goals = gw.fixtures.reduce((sum, f) => sum + f.home_score + f.away_score, 0);
  const best = gw.players[0];   // 第一步已经按得分从高到低排好了

  const items = [
    ["Average manager score", gw.average_score, avgNote],
    ["Highest manager score", gw.highest_score, "Best single team this week"],
    ["Goals scored", goals, `Across ${gw.fixtures.length} matches`],
    ["Top player", `${best.total_points} pts`, `${best.name} (${best.team}, ${best.position})`],
  ];

  for (const [label, value, note] of items) {
    const tile = el("div", "tile");
    tile.append(el("div", "tile-label", label), el("div", "tile-value", value), el("div", "tile-note", note));
    tiles.appendChild(tile);
  }
}

// ---------------------------------------------------------------------
// 4. 比分列表
// ---------------------------------------------------------------------
function renderResults(gw) {
  document.getElementById("results-title").textContent = `Match results, GW ${gw.id}`;
  const list = document.getElementById("results");
  list.replaceChildren();
  for (const f of gw.fixtures) {
    const row = el("li");
    row.append(
      el("span", "home", f.home),
      el("span", "score", `${f.home_score} – ${f.away_score}`),
      el("span", "away", f.away),
    );
    list.appendChild(row);
  }
}

// ---------------------------------------------------------------------
// 5. 图表：两张图共用的样式
// ---------------------------------------------------------------------
function baseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,   // 高度由外面的 .chart-box 决定
    plugins: {
      legend: { display: false }, // 只有一组数据，不需要图例，标题已经说明了
      tooltip: {
        backgroundColor: cssVar("--surface"),
        titleColor: cssVar("--text"),
        bodyColor: cssVar("--text"),
        borderColor: cssVar("--axis"),
        borderWidth: 1,
        padding: 10,
        displayColors: false,
      },
    },
  };
}

function axisStyle() {
  return {
    grid: { color: cssVar("--grid") },
    border: { color: cssVar("--axis") },
    ticks: { color: cssVar("--text-2") },
  };
}

// 柱子的统一外观：最粗 24px，只有末端圆角
const BAR_STYLE = { maxBarThickness: 24, borderRadius: 4, borderSkipped: "start" };

// ---------------------------------------------------------------------
// 6. 图表一：每轮平均分（竖向柱状图）
// ---------------------------------------------------------------------
function createAvgChart() {
  const ctx = document.getElementById("avg-chart");
  avgChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: fplData.gameweeks.map((g) => `GW ${g.id}`),
      datasets: [{
        label: "Average manager score",
        data: fplData.gameweeks.map((g) => g.average_score),
        ...BAR_STYLE,
      }],
    },
    options: {
      ...baseOptions(),
      scales: {
        x: { ...axisStyle(), grid: { display: false } },
        y: { ...axisStyle(), beginAtZero: true, title: { display: true, text: "Points", color: cssVar("--text-2") } },
      },
      // 点柱子也能切换比赛周
      onClick: (event, elements) => {
        if (elements.length) selectGameweek(fplData.gameweeks[elements[0].index].id);
      },
    },
  });
}

// 选中的那一轮用深蓝，其余用浅蓝
function updateAvgChart(gwId) {
  avgChart.data.datasets[0].backgroundColor = fplData.gameweeks.map((g) =>
    g.id === gwId ? cssVar("--accent") : cssVar("--muted"),
  );
  avgChart.update();
}

// ---------------------------------------------------------------------
// 7. 图表二：前 10 名球员（横向柱状图）+ 表格视图
// ---------------------------------------------------------------------
function renderTopPlayers(gw) {
  document.getElementById("top-title").textContent = `Top 10 players by FPL points, GW ${gw.id}`;
  const top10 = gw.players.slice(0, 10);
  const labels = top10.map((p) => `${p.name} (${p.team})`);
  const points = top10.map((p) => p.total_points);

  if (!topChart) {
    topChart = new Chart(document.getElementById("top-chart"), {
      type: "bar",
      data: { labels, datasets: [{ label: "FPL points", data: points, backgroundColor: cssVar("--accent"), ...BAR_STYLE }] },
      options: {
        ...baseOptions(),
        indexAxis: "y",   // 把柱子横过来，球员名字更好读
        scales: {
          x: { ...axisStyle(), beginAtZero: true, title: { display: true, text: "FPL points", color: cssVar("--text-2") } },
          y: { ...axisStyle(), grid: { display: false } },
        },
      },
    });
  } else {
    topChart.data.labels = labels;
    topChart.data.datasets[0].data = points;
  }

  // 鼠标悬停时显示更多数据
  topChart.options.plugins.tooltip.callbacks = {
    label: (item) => {
      const p = top10[item.dataIndex];
      return [
        `${p.total_points} pts · ${p.position} · ${p.minutes} min`,
        `Goals ${p.goals_scored} · Assists ${p.assists} · Bonus ${p.bonus}`,
        `Owned by ${p.selected_by_percent}% of managers`,
      ];
    },
  };
  topChart.update();

  // 同样的数据再画成表格
  const table = document.getElementById("top-table");
  table.replaceChildren();
  const headers = ["Player", "Team", "Pos", "Pts", "Min", "G", "A", "Bonus", "xG", "Owned %"];
  const headRow = el("tr");
  headers.forEach((h) => headRow.appendChild(el("th", "", h)));
  table.appendChild(headRow);
  for (const p of top10) {
    const row = el("tr");
    [p.name, p.team, p.position, p.total_points, p.minutes, p.goals_scored, p.assists,
      p.bonus, p.expected_goals.toFixed(2), p.selected_by_percent].forEach((v) => row.appendChild(el("td", "", v)));
    table.appendChild(row);
  }
}

// ---------------------------------------------------------------------
// 8. AI 简报和社交文案
// ---------------------------------------------------------------------
function renderContent(gwId) {
  const recap = document.getElementById("recap");
  const posts = document.getElementById("posts");
  recap.replaceChildren();
  posts.replaceChildren();

  const content = contentData?.gameweeks.find((g) => g.id === gwId);
  if (!content) {
    recap.appendChild(el("p", "placeholder", "The recap for this gameweek hasn't been generated yet."));
    return;
  }

  recap.appendChild(el("p", "recap-headline", content.headline));
  const summary = el("div", "recap-summary");
  // 按空行把正文分成段落
  content.summary.split(/\n\s*\n/).forEach((para) => summary.appendChild(el("p", "", para)));
  recap.appendChild(summary);

  const list = el("ul", "takeaways");
  content.key_takeaways.forEach((t) => list.appendChild(el("li", "", t)));
  recap.appendChild(list);

  for (const player of content.featured_players) {
    posts.appendChild(postCard(player));
  }
}

// 一张球员文案卡片：三个标签页切换 X / Instagram / LinkedIn
function postCard(player) {
  const card = el("section", "card post-card");
  card.appendChild(el("h2", "", player.name));
  card.appendChild(el("div", "post-player", `${player.team} · ${player.position} · ${player.points} pts`));

  const platforms = [["x", "X"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"]];
  const tabs = el("div", "tabs");
  tabs.setAttribute("role", "tablist");
  const text = el("p", "post-text", player.x);
  const copy = el("button", "copy-btn", "Copy");

  platforms.forEach(([key, label], i) => {
    const tab = el("button", "", label);
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", i === 0);
    tab.addEventListener("click", () => {
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b === tab));
      text.textContent = player[key];
    });
    tabs.appendChild(tab);
  });

  // 一键复制文案到剪贴板
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(text.textContent);
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  });

  card.append(tabs, text, copy);
  return card;
}

// ---------------------------------------------------------------------
// 9. 启动
// ---------------------------------------------------------------------
async function main() {
  try {
    await loadData();
  } catch (error) {
    document.querySelector("main").replaceChildren(
      el("p", "placeholder", "Could not load data. If you opened this file directly, run a local server instead (see README)."),
    );
    return;
  }

  // 全局字体，和页面一致
  Chart.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  renderPicker();
  createAvgChart();

  const latest = fplData.gameweeks[fplData.gameweeks.length - 1];
  selectGameweek(latest.id);   // 默认显示最新一轮

  const updated = new Date(fplData.generated_at).toLocaleString();
  document.getElementById("updated").textContent = `Data updated ${updated}.`;
}

main();
