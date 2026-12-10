// =====================================================================
// leaderboard.js：球员排行榜（4 轮总和，可搜索、筛选、排序）
// =====================================================================

const lb = {
  sort: { key: "points", dir: "desc" },
  shown: 25,            // 当前显示多少行，点 "Show more" 再加 25
};

const LB_COLUMNS = [
  { key: null, label: "#" },
  { key: "name", label: "Player" },
  { key: "price", label: "Price" },
  { key: "points", label: "Pts" },
  { key: "perMillion", label: "Pts/£m" },
  { key: "minutes", label: "Min" },
  { key: "goals", label: "G" },
  { key: "assists", label: "A" },
  { key: "bonus", label: "Bonus" },
  { key: "xg", label: "xG" },
  { key: "owned", label: "Owned %" },
];

function initLeaderboard() {
  // 下拉菜单的选项
  fillSelect("lb-position", [["", "All positions"], ["GK", "Goalkeepers"], ["DEF", "Defenders"], ["MID", "Midfielders"], ["FWD", "Forwards"]]);
  const teams = Object.values(state.teams).sort((a, b) => a.name.localeCompare(b.name));
  fillSelect("lb-team", [["", "All teams"], ...teams.map((t) => [t.short, t.name])]);
  fillSelect("lb-price", [["", "Any price"], ["5", "Up to £5.0m"], ["6", "Up to £6.0m"], ["7.5", "Up to £7.5m"], ["10", "Up to £10.0m"]]);

  // 任何筛选条件变化，都从第一页重新显示
  for (const id of ["lb-search", "lb-position", "lb-team", "lb-price"]) {
    document.getElementById(id).addEventListener("input", () => {
      lb.shown = 25;
      renderLeaderboard();
    });
  }
  document.getElementById("lb-more").addEventListener("click", () => {
    lb.shown += 25;
    renderLeaderboard();
  });
  renderLeaderboard();
}

function fillSelect(id, options) {
  const select = document.getElementById(id);
  for (const [value, label] of options) {
    const option = el("option", "", label);
    option.value = value;
    select.appendChild(option);
  }
}

// 按当前筛选条件过滤球员（相当于 Pandas 的 df[条件]）
function filteredPlayers() {
  const search = document.getElementById("lb-search").value.trim().toLowerCase();
  const position = document.getElementById("lb-position").value;
  const team = document.getElementById("lb-team").value;
  const maxPrice = Number(document.getElementById("lb-price").value) || Infinity;

  return state.players.filter((p) =>
    (!search || p.name.toLowerCase().includes(search) || p.fullName.toLowerCase().includes(search)) &&
    (!position || p.position === position) &&
    (!team || p.team === team) &&
    p.price <= maxPrice,
  );
}

function renderLeaderboard() {
  const players = sortBy(filteredPlayers(), lb.sort.key, lb.sort.dir);
  const table = document.getElementById("lb-table");
  table.replaceChildren();

  sortableHeader(table, LB_COLUMNS, lb.sort, (key, dir) => {
    lb.sort = { key, dir };
    renderLeaderboard();
  });

  const body = el("tbody");
  players.slice(0, lb.shown).forEach((p, i) => {
    const row = el("tr");
    const nameCell = el("td");
    nameCell.appendChild(playerCell(p));
    row.append(
      el("td", "", i + 1),
      nameCell,
      el("td", "", `£${p.price.toFixed(1)}m`),
      el("td", "strong", p.points),
      el("td", "", p.perMillion.toFixed(2)),
      el("td", "", p.minutes),
      el("td", "", p.goals),
      el("td", "", p.assists),
      el("td", "", p.bonus),
      el("td", "", p.xg.toFixed(2)),
      el("td", "", `${p.owned.toFixed(1)}%`),
    );
    body.appendChild(row);
  });
  table.appendChild(body);

  document.getElementById("lb-count").textContent = `${players.length} players`;
  document.getElementById("lb-more").hidden = lb.shown >= players.length;
}
