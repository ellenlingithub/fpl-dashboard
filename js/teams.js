// =====================================================================
// teams.js：球队状态（近 4 轮胜平负、进失球、FPL 总分、最佳球员）
// =====================================================================

const teamView = { sort: { key: "fplPoints", dir: "desc" } };

const TEAM_COLUMNS = [
  { key: null, label: "#" },
  { key: "name", label: "Team" },
  { key: null, label: "Form" },
  { key: "goalsFor", label: "GF" },
  { key: "goalsAgainst", label: "GA" },
  { key: "goalDiff", label: "GD" },
  { key: "fplPoints", label: "FPL pts" },
  { key: "bestPoints", label: "Top player" },
];

// 从比分和球员数据里算出每支球队的数据
function buildTeamStats() {
  const stats = {};
  for (const team of Object.values(state.teams)) {
    stats[team.short] = { ...team, form: [], goalsFor: 0, goalsAgainst: 0, fplPoints: 0, best: null, bestPoints: 0 };
  }

  for (const gw of state.fpl.gameweeks) {
    for (const f of gw.fixtures) {
      // 一场比赛对主队和客队各算一次
      for (const [side, scored, conceded] of [[f.home, f.home_score, f.away_score], [f.away, f.away_score, f.home_score]]) {
        const t = stats[side];
        t.goalsFor += scored;
        t.goalsAgainst += conceded;
        t.form.push({ gw: gw.id, result: scored > conceded ? "W" : scored < conceded ? "L" : "D", score: `${f.home} ${f.home_score}–${f.away_score} ${f.away}` });
      }
    }
  }

  for (const p of state.players) {
    const t = stats[p.team];
    t.fplPoints += p.points;
    if (p.points > t.bestPoints) {
      t.best = p;
      t.bestPoints = p.points;
    }
  }

  return Object.values(stats).map((t) => ({ ...t, goalDiff: t.goalsFor - t.goalsAgainst }));
}

function initTeamsView() {
  renderTeams();
}

function renderTeams() {
  const teams = sortBy(buildTeamStats(), teamView.sort.key, teamView.sort.dir);
  const table = document.getElementById("team-table");
  table.replaceChildren();
  sortableHeader(table, TEAM_COLUMNS, teamView.sort, (key, dir) => {
    teamView.sort = { key, dir };
    renderTeams();
  });

  const body = el("tbody");
  teams.forEach((t, i) => {
    const row = el("tr");

    const teamCell = el("td");
    const inner = el("div", "team-cell");
    inner.append(teamCrest(t.short, "large"), el("span", "", t.name));
    teamCell.appendChild(inner);

    // 胜平负小方块：字母 + 颜色；鼠标悬停显示比分
    const formCell = el("td");
    const form = el("span", "form");
    for (const match of t.form) {
      const chip = el("span", match.result, match.result);
      chip.title = `GW ${match.gw}: ${match.score}`;
      form.appendChild(chip);
    }
    formCell.appendChild(form);

    const bestCell = el("td");
    if (t.best) {
      const cell = playerCell(t.best, ` · ${t.bestPoints} pts`);
      cell.style.justifyContent = "flex-end";
      bestCell.appendChild(cell);
    }

    row.append(
      el("td", "", i + 1),
      teamCell,
      formCell,
      el("td", "", t.goalsFor),
      el("td", "", t.goalsAgainst),
      el("td", "", `${t.goalDiff > 0 ? "+" : ""}${t.goalDiff}`),
      el("td", "strong", t.fplPoints),
      bestCell,
    );
    body.appendChild(row);
  });
  table.appendChild(body);
}
