"""
第二步：读取第一步抓到的 FPL 数据，调用 Claude API 为每一轮生成
  - 一篇赛后简报
  - 3 位当轮高分球员的社交媒体文案（X / Instagram / LinkedIn）
结果存到 data/content.json。

运行方式（在 fpl-dashboard 目录下）：
    python scripts/generate_content.py            # 只生成还没有内容的轮次
    python scripts/generate_content.py --force    # 全部重新生成
    python scripts/generate_content.py --dry-run  # 不调用 API，只打印要发给 Claude 的内容

需要先配置 Claude API 凭证（二选一）：
    ant auth login                       # 浏览器登录 Claude Console（推荐）
    export ANTHROPIC_API_KEY=sk-ant-...  # 或者设置环境变量
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import anthropic
import pandas as pd
from pydantic import BaseModel

# ---------- 1. 基本设置 ----------
ROOT = Path(__file__).resolve().parent.parent
INPUT_FILE = ROOT / "data" / "fpl_data.json"
OUTPUT_FILE = ROOT / "data" / "content.json"

MODEL = "claude-opus-5-5"
LANGUAGE = "English"          # 想要中文文案就改成 "Simplified Chinese"
NUM_FEATURED = 3              # 每轮挑几位球员写文案


# ---------- 2. 用 Pydantic 定义"我们想要 Claude 返回的格式" ----------
# 这样 Claude 的回答一定是这个结构的 JSON，不用自己去解析一大段文字。
class PlayerPosts(BaseModel):
    player_name: str
    x_post: str               # X（推特）：短，带 1-2 个话题标签
    instagram_caption: str    # Instagram：轻松活泼，可以用 emoji 和更多话题标签
    linkedin_post: str        # LinkedIn：偏专业，从数据分析角度写


class GameweekContent(BaseModel):
    headline: str             # 简报标题
    summary: str              # 简报正文（2-3 段）
    key_takeaways: list[str]  # 3 条要点
    player_posts: list[PlayerPosts]


# 系统提示词：告诉 Claude 它的角色和必须遵守的规则
SYSTEM_PROMPT = f"""You are a football data writer for a personal, fan-made Fantasy Premier League \
analytics dashboard. Write in {LANGUAGE}.

Rules:
- Use only the statistics provided. Do not invent quotes, injuries, transfers, or any fact not in the data.
- This is an unofficial fan project: do not claim or imply any affiliation with the Premier League, \
FPL, or any club, and do not tag official accounts.
- "points" means FPL fantasy points, not league points.
- Keep X posts under 270 characters. Instagram captions: 2-4 short lines. \
LinkedIn posts: 3-5 sentences with a data-driven angle.
- The summary is 2-3 short paragraphs of plain text (no markdown)."""


# ---------- 3. 把一轮的数据整理成简短的文字，发给 Claude ----------
def build_prompt(gw):
    players = pd.DataFrame(gw["players"])

    # 按 FPL 得分排序，同分时比较 BPS（奖励分系统的原始分）
    top = players.sort_values(["total_points", "bps"], ascending=False)
    featured = top.head(NUM_FEATURED)
    top10 = top.head(10)

    cols = ["name", "team", "position", "total_points", "minutes", "goals_scored",
            "assists", "clean_sheets", "bonus", "expected_goals", "expected_assists",
            "selected_by_percent"]

    results = "\n".join(
        f"- {f['home']} {f['home_score']}-{f['away_score']} {f['away']}"
        for f in gw["fixtures"]
    )

    prompt = f"""Here is the data for {gw['name']}.

Average manager score: {gw['average_score']}. Highest manager score: {gw['highest_score']}.

Match results:
{results}

Top 10 players by FPL points (selected_by_percent = share of FPL managers who own the player):
{top10[cols].to_csv(index=False)}
Write:
1. A gameweek report: headline, summary, and 3 key takeaways.
2. Social posts (X, Instagram, LinkedIn) for exactly these {NUM_FEATURED} players, in this order: \
{", ".join(featured["name"])}."""

    return prompt, featured


# ---------- 4. 调用 Claude ----------
def ask_claude(client, prompt):
    response = client.beta.messages.parse(
        model=MODEL,
        max_tokens=16000,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": prompt}],
        output_format=GameweekContent,          # 要求按上面的 Pydantic 格式返回
        output_config={"effort": "medium"},     # 思考深度：写文案不需要太深
        # 如果 Claude 的安全检查拒绝了请求，由服务器自动换一个模型重试
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )

    # 先检查是不是被拒绝了，再读取内容
    if response.stop_reason == "refusal":
        raise RuntimeError(f"Claude 拒绝了这个请求：{response.stop_details}")
    if response.stop_reason == "max_tokens":
        raise RuntimeError("回答太长被截断了，可以调大 max_tokens")

    usage = response.usage
    print(f"    用量：输入 {usage.input_tokens} tokens，输出 {usage.output_tokens} tokens")
    return response.parsed_output


# ---------- 5. 主流程 ----------
def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="重新生成所有轮次")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词，不调用 API")
    args = parser.parse_args()

    with open(INPUT_FILE, encoding="utf-8") as f:
        fpl = json.load(f)

    # 读取已有结果：已经生成过的轮次默认跳过，省钱
    existing = {}
    if OUTPUT_FILE.exists() and not args.force:
        with open(OUTPUT_FILE, encoding="utf-8") as f:
            existing = {g["id"]: g for g in json.load(f)["gameweeks"]}

    client = None if args.dry_run else anthropic.Anthropic()
    results = []

    for gw in fpl["gameweeks"]:
        if gw["id"] in existing:
            print(f"第 {gw['id']} 轮已有内容，跳过")
            results.append(existing[gw["id"]])
            continue

        prompt, featured = build_prompt(gw)
        if args.dry_run:
            print(f"===== 第 {gw['id']} 轮的提示词 =====\n{prompt}\n")
            continue

        print(f"正在为第 {gw['id']} 轮生成内容…")
        content = ask_claude(client, prompt)

        # 把 Claude 写的文案和这位球员的真实数据放在一起，网页上方便展示
        players = []
        for post, (_, row) in zip(content.player_posts, featured.iterrows()):
            players.append({
                "id": int(row["id"]),
                "code": int(row["code"]),     # 网页用它显示球员照片
                "name": row["name"],
                "team": row["team"],
                "position": row["position"],
                "points": int(row["total_points"]),
                "x": post.x_post,
                "instagram": post.instagram_caption,
                "linkedin": post.linkedin_post,
            })

        results.append({
            "id": gw["id"],
            "name": gw["name"],
            "headline": content.headline,
            "summary": content.summary,
            "key_takeaways": content.key_takeaways,
            "featured_players": players,
        })

    if args.dry_run:
        return

    output = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "model": MODEL,
        "note": "AI-generated content based on FPL statistics. Unofficial fan project.",
        "gameweeks": results,
    }
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    print(f"完成！已保存到 {OUTPUT_FILE}")


if __name__ == "__main__":
    try:
        main()
    except anthropic.AuthenticationError:
        print("API 凭证无效：请先运行 ant auth login，或设置 ANTHROPIC_API_KEY")
    except anthropic.RateLimitError:
        print("请求太频繁，SDK 已自动重试仍失败，请稍后再运行")
    except anthropic.APIConnectionError:
        print("连不上 Claude API，请检查网络")
