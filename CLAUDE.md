# WaterWorks Disc Golf website

Static site for the WaterWorks Thursday night disc golf league (Kansas City):
https://www.waterworksdg.com/. Plain HTML, CSS and JavaScript with jQuery.
There is no build step, package manager or test suite.

## Where things are

- `index.html`: homepage, including the weekly league cards
- `2026-leaderboard`: leaderboard page. It is HTML with no file extension; keep it that way, because that is its live URL.
- `scripts/leaderboard-2026-data.js`: generated from the Google master sheet. Never edit by hand.
- `scripts/leaderboard-2026.js`: leaderboard behavior, plus `eventUrlsByDate` (UDisc links by date)
- `2012.html` to `2025.html`: thin season pages. Their content comes from `scripts/archive-data.js` and `scripts/archive.js`.
- `styles/modern.css`: current site-wide design. `styles/leaderboard.css`: leaderboard only. `style.css` and `framework.css` are the older base theme.
- `php/contact.php`: leftover. A storage bucket cannot run PHP.
- `tmp/`, `test.html`, `test1.html`, `names.txt`: scratch files, not deployed
- `next/`: experimental rewrite (branch `claude/site-rewrite`), published separately to
  `/next/` with `tools/deploy-next.ps1`. Its data is built by `tools/build_next.py`; never
  hand-edit `next/data/seasons/`, `next/feed.xml` or `next/week/*.html`. See `README.md`.

The header, sidebar and navigation are copied into each page, so a change to
one usually has to be repeated in the others.

## Preview locally

```powershell
python tools/preview-server.py --port 8080
```

Open http://127.0.0.1:8080/. Use this rather than `python -m http.server`,
which does not serve `2026-leaderboard` as HTML. Check layout changes at both
desktop and phone width, and in both the dark and light themes.

## Weekly update during the season

Homepage, usually before Thursday's round:

1. In `index.html`, put the new week in the `upcoming-week-card`.
2. Move the previous week into the `previous-week-card`, and the one before that into the earlier-weeks dropdown. Update its "Weeks 1-N" label.
3. Get the announcement text and UDisc link from Greg. Do not invent either.

Leaderboard, after scores are in the master sheet:

1. Run `node tools/sync-2026-leaderboard.mjs YYYY-MM-DD` with today's date.
2. Add the round's UDisc link to `eventUrlsByDate` in `scripts/leaderboard-2026.js`.
3. Change the `?v=` value on both leaderboard scripts in `2026-leaderboard`.
4. Check that the new date and scores appear in the local preview.

The sheet ID, tab name, filenames and links are specific to 2026, so a new
season needs its own pass through them.

## Caching

After changing a CSS or JS file that is loaded with `?v=`, change that value in
every page that loads it. If the live site still looks stale after a deploy,
Cloudflare's cache may need purging; see `README.md`.

## Git and deploying

- Commit messages are short and imperative, e.g. `Update 2026 leaderboard for week 24`.
- Pushing to GitHub does not publish the site. Deploying is a separate step.
- Preview a deploy with `.\tools\deploy-gcs.ps1`. It uploads nothing without `-Deploy`.
- `-Deploy` changes the live site. Show Greg the preview and get his go-ahead first.
- `-Delete` also removes live files that are missing locally. Use it only when Greg asks for it.
- Before deploying, confirm the preview does not list `CLAUDE.md` or `.claude/`. If it does, stop: they need adding to `$excludePattern` in the deploy script.
