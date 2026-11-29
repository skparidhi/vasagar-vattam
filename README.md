# வாசகர் வட்டம் — vasagar.in

Static site for [@vasagar_vattam](https://x.com/vasagar_vattam), hosted on GitHub Pages at https://vasagar.in.

- `index.html`, `assets/` — the site (no build step)
- `data/build_data.py` — merges `data/events.csv` (Google Sheet export), `data/x_posts.json` and `data/spotify_episodes.json` into `assets/data.js`

Update events: re-export the sheet to `data/events.csv`, add new rows to the JSON files, run `py data/build_data.py`, commit.
