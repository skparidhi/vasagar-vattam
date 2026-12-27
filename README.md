# வாசகர் வட்டம் — vasagar.in

Static site for [@vasagar_vattam](https://x.com/vasagar_vattam), hosted on GitHub Pages at https://vasagar.in.

- `index.html`, `assets/` — the site (no build step)
  - `scene.js` + `lettering.js` — the title with the open door, and the clock of 247 letters
  - `app.js` — next meeting, posters, recordings, archive; `booking.js` — Saturday booking
  - `voices.js` — how loud each recording is, in 240 steps (the rings); an episode without a line here still works
  - `posters/N.jpg` (720 px), `posters/lg/N.webp` (1200 px, optional), `fonts/` — Anek Tamil (OFL)
- `data/build_data.py` — merges `data/events.csv` (Google Sheet export), `data/x_posts.json` and `data/spotify_episodes.json` into `assets/data.js`

## Add a published episode

1. Save the final audio as `D:\vasagar vattam\Spotify\Space N.mp3` and the poster as `D:\vasagar vattam\Posters\N.png`.
2. Open `Add episode.bat`. Enter the number, Spotify link, X announcement link and story link.
3. Press Preview and check the page that opens. Nothing on the live site has changed yet.
4. Press Publish. The window says when the episode is live.

Needs Windows, Python 3.12 or newer with `numpy` and `pillow`, ffmpeg, and Git signed in to GitHub. The window is `tools/add_episode.py`; it uses `tools/add_meeting.py`, which also works alone. The rules for announcements, episodes and the site are in [AGENTS.md](AGENTS.md).

## Other changes

Update events: re-export the sheet to `data/events.csv`, add new rows to the JSON files, run `py data/build_data.py`, commit.

After changing anything in `assets/`, bump the `?v=` number on every asset link in `index.html` so browsers fetch the new files.
