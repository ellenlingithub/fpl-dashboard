# FPL Gameweek Dashboard

An unofficial, fan-made Fantasy Premier League dashboard. It shows stats for the last four
finished gameweeks, plus AI-written gameweek recaps and social posts generated with the Claude API.

## How it works

1. `scripts/fetch_fpl.py`: downloads player and match data from the public FPL API into `data/fpl_data.json`.
2. `scripts/generate_content.py`: asks Claude for a recap of each gameweek and X / Instagram / LinkedIn
   posts for its top three players, saved to `data/content.json`.
3. `index.html`: a static page (Chart.js, no build step) that reads both JSON files.

## Features

- **Gameweek**: player of the week, key numbers, top 10, results, average score trend, AI recap and social posts.
- **Leaderboard**: four-gameweek totals with search, position/team/price filters and sortable columns.
- **Value**: price vs points scatter chart and the best points per £1m.
- **Teams**: W/D/L form, goals for and against, and each club's FPL output and top player.
- **Compare**: two players side by side, gameweek by gameweek.

## Run it locally

```bash
pip install -r requirements.txt
python scripts/fetch_fpl.py
ant auth login   # or set ANTHROPIC_API_KEY
python scripts/generate_content.py
python -m http.server 8000
```

Then open http://localhost:8000. The page must be served over HTTP; opening `index.html`
directly from disk blocks the JSON requests.

## Notes

- Player prices are current prices, not the price at the time of each gameweek.
- Recaps and posts are AI-generated from the stats shown and may contain mistakes.
- Not affiliated with the Premier League or Fantasy Premier League. Non-commercial fan project.
- Club crests and player photos are hot-linked from the Premier League's image server and remain the property of their owners.
