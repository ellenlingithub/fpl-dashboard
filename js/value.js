// =====================================================================
// value.js：性价比视图（身价 vs 得分 散点图 + 每百万得分排行）
// =====================================================================

let valueChart = null;

function initValueView() {
  const filter = document.getElementById("value-filter");
  const options = [["", "All"], ["GK", "GK"], ["DEF", "DEF"], ["MID", "MID"], ["FWD", "FWD"]];
  for (const [value, label] of options) {
    const button = el("button", "", label);
    button.dataset.position = value;
    button.addEventListener("click", () => renderValue(value));
    filter.appendChild(button);
  }

  valueChart = new Chart(document.getElementById("value-chart"), {
    type: "scatter",
    data: { datasets: [{ label: "Players", data: [] }] },
    options: {
      ...chartBaseOptions(),
      scales: {
        x: { ...axisStyle("Current price (£m)"), ticks: { color: cssVar("--text-2"), callback: (v) => `£${v}m` } },
        y: { ...axisStyle("FPL points, last 4 gameweeks"), beginAtZero: true },
      },
    },
  });

  renderValue("");
}

function renderValue(position) {
  for (const button of document.querySelectorAll("#value-filter button")) {
    button.setAttribute("aria-pressed", button.dataset.position === position);
  }

  // 至少踢了 90 分钟的球员，避免只上场几分钟的人干扰
  const players = state.players.filter((p) => p.minutes >= 90 && (!position || p.position === position));

  const dataset = valueChart.data.datasets[0];
  // 横轴从最便宜的球员价格附近开始，不浪费左边的空间
  valueChart.options.scales.x.min = Math.floor(Math.min(...players.map((p) => p.price)) - 0.5);
  dataset.data = players.map((p) => ({ x: p.price, y: p.points, player: p }));
  dataset.backgroundColor = cssVar("--series-1");
  dataset.borderColor = cssVar("--surface");     // 点外面一圈背景色，重叠时也看得清
  dataset.borderWidth = 2;
  dataset.pointRadius = 5;
  dataset.pointHoverRadius = 8;
  valueChart.options.plugins.tooltip.callbacks = {
    title: (items) => items[0].raw.player.name,
    label: (item) => {
      const p = item.raw.player;
      return [`${p.team} · ${p.position} · £${p.price.toFixed(1)}m`, `${p.points} pts · ${p.perMillion.toFixed(2)} pts per £1m`];
    },
  };
  valueChart.update();

  // 右侧排行：每百万身价得分最高的 10 人（至少 180 分钟）
  const list = document.getElementById("value-list");
  list.replaceChildren();
  const best = players.filter((p) => p.minutes >= 180).sort((a, b) => b.perMillion - a.perMillion).slice(0, 10);
  best.forEach((p, i) => {
    const row = el("li");
    const num = el("div", "value-num", p.perMillion.toFixed(2));
    num.appendChild(el("small", "", `${p.points} pts · £${p.price.toFixed(1)}m`));
    row.append(el("span", "rank", i + 1), playerCell(p), num);
    list.appendChild(row);
  });
}
