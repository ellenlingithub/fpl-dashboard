// =====================================================================
// gameweek.js：单轮视图（选一个比赛周，看这一轮的所有数据）
// =====================================================================

let avgChart = null;

function initGameweekView() {
  const picker = document.getElementById("gw-picker");
  for (const gw of state.fpl.gameweeks) {
    const button = el("button", "", `GW ${gw.id}`);
    button.dataset.gw = gw.id;
    button.addEventListener("click", () => selectGameweek(gw.id));
    picker.appendChild(button);
  }
  createAvgChart();
  const latest = state.fpl.gameweeks[state.fpl.gameweeks.length - 1];
  selectGameweek(latest.id);
}

// 点了某一轮之后，刷新所有跟这一轮有关的区块
function selectGameweek(gwId) {
  const gw = state.fpl.gameweeks.find((g) => g.id === gwId);
  for (const button of document.querySelectorAll("#gw-picker button")) {
    button.setAttribute("aria-pressed", Number(button.dataset.gw) === gwId);
  }
  renderStar(gw);
  renderTiles(gw);
  renderTopList(gw);
  renderResults(gw);
  updateAvgChart(gwId);
  renderContent(gw);
}

// ---------- 本轮最佳球员大卡片 ----------
function renderStar(gw) {
  const best = gw.players[0];   // 第一步已经按得分从高到低排好了
  const card = document.getElementById("star-card");
  card.replaceChildren();

  const info = el("div");
  const team = el("div", "star-team");
  team.append(teamCrest(best.team, "large"), el("span", "", `${state.teams[best.team]?.name ?? best.team} · ${best.position}`));

  const points = el("div", "star-points", best.total_points);
  points.appendChild(el("small", "", " pts"));

  const stats = el("div", "star-stats");
  const items = [["Goals", best.goals_scored], ["Assists", best.assists], ["Bonus", best.bonus], ["Minutes", best.minutes]];
  for (const [label, value] of items) {
    const s = el("span", "", `${label} `);
    s.appendChild(el("b", "", value));
    stats.appendChild(s);
  }

  info.append(el("div", "star-label", `Player of ${gw.name}`), el("div", "star-name", best.name), team, points, stats);
  card.append(playerPhoto(best, "large"), info);
}

// ---------- 数字卡片 ----------
function renderTiles(gw) {
  const tiles = document.getElementById("tiles");
  tiles.replaceChildren();

  const index = state.fpl.gameweeks.findIndex((g) => g.id === gw.id);
  const previous = state.fpl.gameweeks[index - 1];
  let avgNote = "First gameweek shown";
  if (previous) {
    const diff = gw.average_score - previous.average_score;
    avgNote = `${diff > 0 ? "+" : ""}${diff} vs GW ${previous.id}`;
  }

  const goals = gw.fixtures.reduce((sum, f) => sum + f.home_score + f.away_score, 0);
  const hauls = gw.players.filter((p) => p.total_points >= 10).length;

  const items = [
    ["Average score", gw.average_score, avgNote],
    ["Highest score", gw.highest_score, "Best single team"],
    ["Goals scored", goals, `${gw.fixtures.length} matches`],
    ["Double-digit hauls", hauls, "Players on 10+ pts"],
  ];
  for (const [label, value, note] of items) {
    const tile = el("div", "tile");
    tile.append(el("div", "tile-label", label), el("div", "tile-value", value), el("div", "tile-note", note));
    tiles.appendChild(tile);
  }
}

// ---------- 前 10 名：照片 + 横条 ----------
function renderTopList(gw) {
  document.getElementById("top-title").textContent = `Top 10 players, GW ${gw.id}`;
  const list = document.getElementById("top-list");
  list.replaceChildren();
  const top10 = gw.players.slice(0, 10);
  const max = top10[0].total_points;

  top10.forEach((p, i) => {
    const row = el("li");
    row.title = `Goals ${p.goals_scored} · Assists ${p.assists} · Bonus ${p.bonus} · ${p.minutes} min`;
    const track = el("div", "bar-track");
    const bar = el("div", "bar");
    bar.style.width = `${(p.total_points / max) * 100}%`;   // 横条长度按分数比例
    track.appendChild(bar);
    row.append(el("span", "rank", i + 1), playerCell(p), track, el("span", "pts", p.total_points));
    list.appendChild(row);
  });
}

// ---------- 比分（带队徽） ----------
function renderResults(gw) {
  document.getElementById("results-title").textContent = `Match results, GW ${gw.id}`;
  const list = document.getElementById("results");
  list.replaceChildren();
  for (const f of gw.fixtures) {
    const home = el("span", "side home");
    home.append(el("span", "", f.home), teamCrest(f.home));
    const away = el("span", "side away");
    away.append(teamCrest(f.away), el("span", "", f.away));
    const row = el("li");
    row.append(home, el("span", "score", `${f.home_score} – ${f.away_score}`), away);
    list.appendChild(row);
  }
}

// ---------- 每轮平均分柱状图 ----------
function createAvgChart() {
  avgChart = new Chart(document.getElementById("avg-chart"), {
    type: "bar",
    data: {
      labels: state.fpl.gameweeks.map((g) => `GW ${g.id}`),
      datasets: [{ label: "Average manager score", data: state.fpl.gameweeks.map((g) => g.average_score), ...BAR_STYLE }],
    },
    options: {
      ...chartBaseOptions(),
      scales: {
        x: { ...axisStyle(), grid: { display: false } },
        y: { ...axisStyle("Points"), beginAtZero: true },
      },
      onClick: (event, elements) => {
        if (elements.length) selectGameweek(state.fpl.gameweeks[elements[0].index].id);
      },
    },
  });
}

function updateAvgChart(gwId) {
  avgChart.data.datasets[0].backgroundColor = state.fpl.gameweeks.map((g) =>
    g.id === gwId ? cssVar("--series-1") : cssVar("--muted"),
  );
  avgChart.update();
}

// ---------- AI 简报和文案 ----------
function renderContent(gw) {
  const recap = document.getElementById("recap");
  const posts = document.getElementById("posts");
  recap.replaceChildren();
  posts.replaceChildren();

  const content = state.content?.gameweeks.find((g) => g.id === gw.id);
  if (!content) {
    recap.appendChild(el("p", "placeholder", "The recap for this gameweek hasn't been generated yet."));
    return;
  }

  recap.appendChild(el("p", "recap-headline", content.headline));
  const summary = el("div", "recap-summary");
  content.summary.split(/\n\s*\n/).forEach((para) => summary.appendChild(el("p", "", para)));
  const list = el("ul", "takeaways");
  content.key_takeaways.forEach((t) => list.appendChild(el("li", "", t)));
  recap.append(summary, list);

  for (const featured of content.featured_players) {
    // 旧版文案文件里没有 code，就去这一轮的数据里按名字找
    const stats = gw.players.find((p) => p.id === featured.id)
      ?? gw.players.find((p) => p.name === featured.name && p.team === featured.team);
    posts.appendChild(postCard({ ...featured, code: featured.code ?? stats?.code }));
  }
}

// 一张球员文案卡片：照片 + 三个平台的标签页 + 复制按钮
function postCard(player) {
  const card = el("section", "card post-card");
  const head = el("div", "post-head");
  head.appendChild(playerPhoto(player, "medium"));
  const who = el("div");
  const meta = el("div", "player-cell");
  meta.append(teamCrest(player.team), el("span", "card-sub", `${player.team} · ${player.position} · ${player.points} pts`));
  meta.lastChild.style.margin = "0";
  who.append(el("h2", "", player.name), meta);
  head.appendChild(who);
  card.appendChild(head);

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

  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(text.textContent);
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  });

  card.append(tabs, text, copy);
  return card;
}
