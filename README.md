# WaterWorksDG
Small website for WaterWorks Disc Golf

## TODO

- Audit remaining UDisc-era schedule gaps after direct UDisc import. Known
  pending weeks remain where no Thursday Water Works event was found in UDisc,
  especially the delayed 2020 season and skipped weeks in 2021-2023.

## Deploying to the live bucket

The live site appears to be served from the Google Cloud Storage bucket
`gs://www.waterworksdg.com`, with Cloudflare in front of it for DNS/proxying.

Install the Google Cloud CLI and sign in once:

```powershell
gcloud auth login
```

Preview what would be uploaded:

```powershell
.\tools\deploy-gcs.ps1
```

Deploy the current site files:

```powershell
.\tools\deploy-gcs.ps1 -Deploy
```

Deploy and remove bucket objects that no longer exist locally:

```powershell
.\tools\deploy-gcs.ps1 -Deploy -Delete
```

The deploy script excludes repo/dev files such as `.git`, `tools`, server logs,
`README.md`, `.gitignore`, `CLAUDE.md`, `.claude/`, `tmp/`, `names.txt`, and the
old `test.html`/`test1.html` pages.

After deploying, the script sets the pages, `assets/`, `data/`, `week/`,
`feed.xml`, `robots.txt` and `sitemap.xml` to `Cache-Control: no-cache,
max-age=0, must-revalidate`. If Cloudflare still shows stale content at
`https://www.waterworksdg.com/`, purge Cloudflare's cache for both:

```text
https://www.waterworksdg.com/
https://www.waterworksdg.com/index.html
```

## How the site works

The site was redesigned for 2027 (built on branch `claude/site-rewrite`). Pages:
`index.html` (home), `leaderboard.html` (every season, `?year=2019`) and
`play.html` (how to play, fees, payment, contact). The sidebar, phone bars, pay
sheet and contact links are written once, in `assets/site.js`.

The old page addresses (`2012.html` to `2025.html`, `2026-leaderboard`,
`how-can-i-play.html`) and the preview address `/next/` now only forward to
the new pages, so existing links and bookmarks keep working.

Data lives in `data/` and is built by `tools/build_site.py` (Python standard
library, nothing to install):

- `posts.json`: the weekly posts, newest first. Written by hand.
- `seasons/<year>.json`: standings for every season in one format, read from
  each year's Google master sheet (2012-2019, 2025, 2026) or the local UDisc
  workbooks (2020-2022). 2023 and 2024 have weekly links only until a master
  sheet in the standings layout exists.
- `feed.xml` and `week/<date>.html`: generated from `posts.json`.

Weekly update:

1. Add the week's post at the top of `data/posts.json`:
   `{"week": 1, "date": "2027-04-01", "body": ["Text from Greg"], "link": "<UDisc event URL>", "linkLabel": "Check in on UDisc"}`
2. After scores are in the master sheet, run `python tools/build_site.py --season 2027`.
   (Once per season: add the new sheet to `SOURCES` in `tools/build_site.py`.)
   Without `--season` it rebuilds only the feed, share pages and season index.
3. Preview with `.\tools\deploy-gcs.ps1`, then publish with `.\tools\deploy-gcs.ps1 -Deploy`.

### Posting each week to Facebook automatically

A static site can't post to Facebook by itself, so each new post becomes an
item in `https://www.waterworksdg.com/feed.xml`, and an RSS automation posts
it to the WaterWorks Facebook Page. Set it up once in a service such as
Zapier, IFTTT or Make: trigger "new item in RSS feed" on that URL, action
"create a post on a Facebook Page" with the item's title, description and
link. Facebook only allows this for Pages, not personal profiles. Each link
opens the week's share page, which carries the post text and a preview image
for Facebook's link card. After that, deploying a new post is all it takes.
