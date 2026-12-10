// =====================================================================
// common.js：所有页面都要用的数据和小工具
// =====================================================================

// 全局状态：其他 js 文件都从这里读数据
const state = {
  fpl: null,        // data/fpl_data.json
  content: null,    // data/content.json（可能还不存在）
  teams: {},        // 球队缩写 -> {name, short, code}，例如 state.teams.ARS
  players: [],      // 每位球员 4 轮的汇总数据（见 buildPlayerTotals）
  playersById: {},  // 球员 id -> 汇总数据
};

// ---------------------------------------------------------------------
// 图片地址：英超官方图片服务器
// 队徽和照片都用 FPL 数据里的 code 拼出来
// ---------------------------------------------------------------------
const IMAGE_BASE = "https://resources.premierleague.com/premierleague25";

function crestUrl(teamShort) {
  const team = state.teams[teamShort];
  return team ? `${IMAGE_BASE}/badges/${team.code}.svg` : "";
}

function photoUrl(playerCode) {
  return `${IMAGE_BASE}/photos/players/110x140/${playerCode}.png`;
}

// ---------------------------------------------------------------------
// 创建元素的小工具
// ---------------------------------------------------------------------

// 创建一个元素并填入文字。用 textContent 插入文字，不会被当成 HTML 执行，更安全
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

// 球员照片：如果加载失败（有些新球员没有照片），换成首字母头像
function playerPhoto(player, size = "") {
  const img = el("img", `photo ${size}`);
  img.src = photoUrl(player.code);
  img.alt = "";              // 名字旁边已经有文字，图片是装饰性的
  img.loading = "lazy";      // 滚动到附近才加载，页面打开更快
  img.addEventListener("error", () => img.replaceWith(initialsAvatar(player.name, size)));
  return img;
}

function initialsAvatar(name, size = "") {
  const initials = name.split(/[\s.-]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2);
  return el("span", `photo initials ${size}`, initials.toUpperCase());
}

function teamCrest(teamShort, size = "") {
  const img = el("img", `crest ${size}`);
  img.src = crestUrl(teamShort);
  img.alt = "";
  img.loading = "lazy";
  img.addEventListener("error", () => (img.style.visibility = "hidden"));
  return img;
}

// 球员单元格：照片 + 名字 + 队徽 + 球队/位置
function playerCell(player, extraMeta = "") {
  const cell = el("div", "player-cell");
  const who = el("div", "who");
  const meta = el("div", "meta");
  meta.append(teamCrest(player.team), el("span", "", `${player.team} · ${player.position}${extraMeta}`));
  who.append(el("div", "name", player.name), meta);
  cell.append(playerPhoto(player), who);
  return cell;
}

// 从 CSS 读颜色，深色模式时图表颜色也跟着变
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ---------------------------------------------------------------------
// 图表的统一样式
// ---------------------------------------------------------------------
function chartBaseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: cssVar("--surface"),
        titleColor: cssVar("--text"),
        bodyColor: cssVar("--text"),
        borderColor: cssVar("--axis"),
        borderWidth: 1,
        padding: 10,
      },
    },
  };
}

function axisStyle(title) {
  const axis = {
    grid: { color: cssVar("--grid") },
    border: { color: cssVar("--axis") },
    ticks: { color: cssVar("--text-2") },
  };
  if (title) axis.title = { display: true, text: title, color: cssVar("--text-2") };
  return axis;
}

const BAR_STYLE = { maxBarThickness: 24, borderRadius: 4, borderSkipped: "start" };

// ---------------------------------------------------------------------
// 读取数据并做 4 轮汇总
// ---------------------------------------------------------------------
async function loadData() {
  const response = await fetch("data/fpl_data.json");
  state.fpl = await response.json();

  try {
    const contentResponse = await fetch("data/content.json");
    if (contentResponse.ok) state.content = await contentResponse.json();
  } catch (error) {
    state.content = null;
  }

  for (const team of state.fpl.teams) state.teams[team.short] = team;
  buildPlayerTotals();
}

// 把每轮的球员数据加起来，得到每位球员 4 轮的总和
// 相当于 Pandas 里的 df.groupby("id").sum()
function buildPlayerTotals() {
  const totals = {};
  for (const gw of state.fpl.gameweeks) {
    for (const p of gw.players) {
      if (!totals[p.id]) {
        totals[p.id] = {
          id: p.id, code: p.code, name: p.name, fullName: p.full_name,
          team: p.team, position: p.position, price: p.price, owned: p.selected_by_percent,
          points: 0, minutes: 0, goals: 0, assists: 0, cleanSheets: 0, bonus: 0,
          xg: 0, xa: 0, apps: 0, byGw: {},
        };
      }
      const t = totals[p.id];
      t.points += p.total_points;
      t.minutes += p.minutes;
      t.goals += p.goals_scored;
      t.assists += p.assists;
      t.cleanSheets += p.clean_sheets;
      t.bonus += p.bonus;
      t.xg += p.expected_goals;
      t.xa += p.expected_assists;
      t.apps += 1;
      t.byGw[gw.id] = p.total_points;
    }
  }
  state.players = Object.values(totals);
  for (const p of state.players) {
    p.perMillion = p.points / p.price;   // 每 100 万英镑身价拿多少分
    state.playersById[p.id] = p;
  }
}

// 让表格的列头可以点击排序（排行榜和球队表格共用）
// columns: [{key, label}]；onSort(key, direction) 由调用方重新渲染
function sortableHeader(table, columns, sort, onSort) {
  const thead = el("thead");
  const row = el("tr");
  for (const col of columns) {
    const th = el("th", "", col.label);
    th.scope = "col";
    if (col.key === sort.key) th.setAttribute("aria-sort", sort.dir === "desc" ? "descending" : "ascending");
    if (col.key) {
      th.addEventListener("click", () => {
        const dir = sort.key === col.key && sort.dir === "desc" ? "asc" : "desc";
        onSort(col.key, dir);
      });
    }
    row.appendChild(th);
  }
  thead.appendChild(row);
  table.appendChild(thead);
}

function sortBy(list, key, dir) {
  const factor = dir === "desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (typeof x === "string") return factor * x.localeCompare(y);
    return factor * (x - y);
  });
}
