// =====================================================================
// compare.js：两位球员对比（每轮得分图 + 总数据对比表）
// =====================================================================

let compareChart = null;

// 输入框里显示 "名字 (球队, 位置)"，用它反查球员
function playerLabel(p) {
  return `${p.name} (${p.team}, ${p.position})`;
}

function initCompareView() {
  // 自动补全的选项：按 4 轮得分排序，常用的球员排在前面
  const options = document.getElementById("player-options");
  const sorted = [...state.players].sort((a, b) => b.points - a.points);
  for (const p of sorted) {
    const option = el("option");
    option.value = playerLabel(p);
    options.appendChild(option);
  }

  // 默认对比 4 轮得分最高的两人
  const inputA = document.getElementById("cmp-a");
  const inputB = document.getElementById("cmp-b");
  inputA.value = playerLabel(sorted[0]);
  inputB.value = playerLabel(sorted[1]);

  compareChart = new Chart(document.getElementById("cmp-chart"), {
    type: "bar",
    data: { labels: state.fpl.gameweeks.map((g) => `GW ${g.id}`), datasets: [] },
    options: {
      ...chartBaseOptions(),
      plugins: {
        ...chartBaseOptions().plugins,
        // 两组数据，需要图例
        legend: { display: true, position: "top", align: "start", labels: { color: cssVar("--text-2"), boxWidth: 12, boxHeight: 12 } },
      },
      scales: {
        x: { ...axisStyle(), grid: { display: false } },
        y: { ...axisStyle("FPL points"), beginAtZero: true },
      },
    },
  });

  for (const input of [inputA, inputB]) {
    input.addEventListener("change", renderCompare);
  }
  renderCompare();
}

function findPlayer(label) {
  return state.players.find((p) => playerLabel(p) === label);
}

function renderCompare() {
  const a = findPlayer(document.getElementById("cmp-a").value);
  const b = findPlayer(document.getElementById("cmp-b").value);
  if (!a || !b) return;   // 名字还没输完整，先不更新

  // 两张球员卡片
  const cards = document.getElementById("cmp-cards");
  cards.replaceChildren(compareCard(a, "a"), compareCard(b, "b"));

  // 每轮得分：没上场的轮次算 0 分
  const gws = state.fpl.gameweeks.map((g) => g.id);
  compareChart.data.datasets = [
    { label: a.name, data: gws.map((id) => a.byGw[id] ?? 0), backgroundColor: cssVar("--series-1"), ...BAR_STYLE },
    { label: b.name, data: gws.map((id) => b.byGw[id] ?? 0), backgroundColor: cssVar("--series-2"), ...BAR_STYLE },
  ];
  compareChart.update();

  // 总数据对比：每行数值较好的一方加粗
  const rows = [
    ["FPL points", "points", 0],
    ["Points per £1m", "perMillion", 2],
    ["Minutes", "minutes", 0],
    ["Goals", "goals", 0],
    ["Assists", "assists", 0],
    ["Clean sheets", "cleanSheets", 0],
    ["Bonus", "bonus", 0],
    ["xG", "xg", 2],
    ["xA", "xa", 2],
    ["Owned by", "owned", 1, "%", false],   // 持有率没有好坏，不加粗
  ];
  const table = document.getElementById("cmp-table");
  table.replaceChildren();
  const head = el("tr");
  head.append(el("th"), headerWithKey(a.name, "--series-1"), headerWithKey(b.name, "--series-2"));
  table.appendChild(head);
  for (const [label, key, digits, suffix = "", compare = true] of rows) {
    const row = el("tr");
    const va = a[key];
    const vb = b[key];
    row.append(
      el("td", "", label),
      el("td", compare && va > vb ? "better" : "", va.toFixed(digits) + suffix),
      el("td", compare && vb > va ? "better" : "", vb.toFixed(digits) + suffix),
    );
    table.appendChild(row);
  }
}

// 表头：一小段颜色线 + 名字，颜色和图表对应
function headerWithKey(name, colorVar) {
  const th = el("th");
  const key = el("span", "key");
  key.style.background = cssVar(colorVar);
  th.append(key, document.createTextNode(name));
  return th;
}

function compareCard(p, side) {
  const card = el("article", `card cmp-card ${side}`);
  const info = el("div");
  const meta = el("div", "meta");
  meta.append(teamCrest(p.team), el("span", "", `${state.teams[p.team]?.name ?? p.team} · ${p.position} · £${p.price.toFixed(1)}m`));
  info.append(el("div", "name", p.name), meta);
  card.append(playerPhoto(p, "medium"), info);
  return card;
}
