"""
第一步：从 FPL 官方公开 API 抓取最近 4 个已结束比赛周的数据，存成 JSON。

运行方式（在 fpl-dashboard 目录下）：
    python scripts/fetch_fpl.py

输出：data/fpl_data.json
"""

import json
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests

# ---------- 1. 基本设置 ----------
BASE_URL = "https://fantasy.premierleague.com/api"
NUM_GAMEWEEKS = 4                      # 要抓最近几轮
OUTPUT_FILE = Path(__file__).resolve().parent.parent / "data" / "fpl_data.json"

# 带一个普通的 User-Agent，有些网站会拒绝没有 User-Agent 的请求
HEADERS = {"User-Agent": "Mozilla/5.0 (fpl-dashboard portfolio project)"}

# FPL 用数字 1-4 表示位置，这里换成可读的缩写
POSITIONS = {1: "GK", 2: "DEF", 3: "MID", 4: "FWD"}


def get_json(path):
    """请求一个 API 地址，返回解析好的 Python 字典/列表。"""
    url = f"{BASE_URL}/{path}"
    print(f"  请求 {url}")
    response = requests.get(url, headers=HEADERS, timeout=30)
    response.raise_for_status()        # 如果返回 404/500 之类的错误，直接报错停止
    time.sleep(1)                      # 礼貌地等 1 秒，别给对方服务器太大压力
    return response.json()


# ---------- 2. 抓"总览"数据：球队、球员、比赛周 ----------
def load_bootstrap():
    data = get_json("bootstrap-static/")

    # 球队表：id -> 名字
    # code 是球队的"图片编号"，网页用它拼出队徽地址
    teams = pd.DataFrame(data["teams"])[["id", "name", "short_name", "code"]]

    # 球员表：只留我们需要的列
    players = pd.DataFrame(data["elements"])[
        ["id", "code", "web_name", "first_name", "second_name", "team",
         "element_type", "now_cost", "selected_by_percent"]
    ]
    players["full_name"] = players["first_name"] + " " + players["second_name"]
    players["position"] = players["element_type"].map(POSITIONS)
    players["price"] = players["now_cost"] / 10          # API 里 55 代表 £5.5m
    players["selected_by_percent"] = players["selected_by_percent"].astype(float)
    # 把球队 id 换成球队缩写（类似 Excel 的 VLOOKUP）
    players = players.merge(
        teams.rename(columns={"id": "team", "short_name": "team_short"})[["team", "team_short"]],
        on="team",
    )

    # 比赛周表：只要已经结束的，取最后 N 个
    events = pd.DataFrame(data["events"])
    finished = events[events["finished"]].tail(NUM_GAMEWEEKS)

    return teams, players, finished


# ---------- 3. 抓某一轮的球员表现 ----------
def load_gameweek_players(gw_id, players):
    data = get_json(f"event/{gw_id}/live/")

    # 每个元素长这样：{"id": 球员id, "stats": {...很多统计...}}
    # pd.json_normalize 会把嵌套的 stats 摊平成一列一列
    live = pd.json_normalize(data["elements"])
    live.columns = [c.replace("stats.", "") for c in live.columns]

    keep = ["id", "minutes", "goals_scored", "assists", "clean_sheets", "saves",
            "bonus", "bps", "total_points", "expected_goals", "expected_assists"]
    live = live[keep]

    # 有些数字在 API 里是字符串（比如 "0.45"），转成小数
    live["expected_goals"] = live["expected_goals"].astype(float)
    live["expected_assists"] = live["expected_assists"].astype(float)

    # 只保留这一轮上过场的球员，文件会小很多
    live = live[live["minutes"] > 0]

    # 和球员基本信息合并
    merged = live.merge(
        players[["id", "code", "web_name", "full_name", "team_short", "position", "price",
                 "selected_by_percent"]],
        on="id",
    )
    merged = merged.rename(columns={"web_name": "name", "team_short": "team"})
    return merged.sort_values("total_points", ascending=False)


# ---------- 4. 抓某一轮的比赛比分 ----------
def load_gameweek_fixtures(gw_id, teams):
    data = get_json(f"fixtures/?event={gw_id}")
    team_name = dict(zip(teams["id"], teams["short_name"]))

    fixtures = []
    for f in data:
        fixtures.append({
            "id": f["id"],
            "kickoff": f["kickoff_time"],
            "home": team_name[f["team_h"]],
            "away": team_name[f["team_a"]],
            "home_score": f["team_h_score"],
            "away_score": f["team_a_score"],
        })
    return fixtures


# ---------- 5. 主流程：把所有东西拼起来存成 JSON ----------
def main():
    print("1/3 读取总览数据…")
    teams, players, finished = load_bootstrap()
    print(f"    找到已结束的比赛周：{finished['id'].tolist()}")

    gameweeks = []
    for _, ev in finished.iterrows():
        gw_id = int(ev["id"])
        print(f"2/3 处理第 {gw_id} 轮…")
        gw_players = load_gameweek_players(gw_id, players)
        gw_fixtures = load_gameweek_fixtures(gw_id, teams)

        gameweeks.append({
            "id": gw_id,
            "name": ev["name"],                         # 例如 "Gameweek 14"
            "deadline": ev["deadline_time"],
            "average_score": int(ev["average_entry_score"]),
            "highest_score": int(ev["highest_score"]),
            "fixtures": gw_fixtures,
            # DataFrame -> 列表[字典]，这是写 JSON 最方便的格式
            "players": gw_players.to_dict(orient="records"),
        })

    output = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "fantasy.premierleague.com/api",
        # 球队列表：网页用 code 显示队徽
        "teams": teams.rename(columns={"short_name": "short"}).to_dict(orient="records"),
        "gameweeks": gameweeks,
    }

    print("3/3 写入文件…")
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    print(f"完成！已保存到 {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
