"""Build the site's generated files: season standings, feed and share pages.

Usage:
  python tools/build_site.py                 # posts feed + share pages, then season index
  python tools/build_site.py --season 2027   # also re-read that season's master sheet
  python tools/build_site.py --all-seasons   # re-read every season that has a source

What it writes (never edit these by hand):
  data/seasons/<year>.json   standings for one season, one format for every year
  data/seasons/index.json    list of seasons for the year selector
  feed.xml                   RSS of the weekly posts (for auto-posting to Facebook)
  week/<date>.html           one share page per post, with Open Graph tags

Weekly posts are written by hand in data/posts.json (newest first).
Standard library only: no packages to install.
"""

import argparse
import csv
import html
import io
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, datetime
from email.utils import format_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT
SEASON_DIR = SITE / "data" / "seasons"
BASE_URL = "https://www.waterworksdg.com/"

# Where each season's master standings come from. Add the new season here
# once its Google master sheet exists, e.g. 2027: {"sheet_id": "...", "tab": "WW2027"}.
# "xlsx" sources are one-time imports from local downloads; if the file is
# missing, the season's existing JSON is kept as it is.
SOURCES = {
    2012: {"sheet_id": "1bb8k-nQALcBiNPAe6uYCYCt16BquahrryPLvKM88dX0"},
    2013: {"sheet_id": "1_Qqn9IkyqjF8FLIe-mUWp3LKRnWtHr2xfA5elEMqvgM"},
    2014: {"from_archive": True},
    2015: {"from_archive": True},
    2016: {"from_archive": True},
    2017: {"from_archive": True},
    2018: {"from_archive": True},
    2019: {"from_archive": True},
    2020: {"xlsx": r"C:\waterworks\udisc-weekly-downloads\2020\WaterWorks 2020 Master.xlsx"},
    2021: {"xlsx": r"C:\waterworks\udisc-weekly-downloads\2021\WaterWorks 2021 Master.xlsx"},
    2022: {"xlsx": r"C:\waterworks\udisc-weekly-downloads\2022\WaterWorks 2022 Master.xlsx"},
    2023: {},  # master sheet is a raw UDisc export, not the standings layout
    2024: {},  # no master sheet found yet
    2025: {"from_archive": True},
    2026: {"sheet_id": "1oCMTdCbgs93lBp6-4-KCucyrlVXxTCQIg5Da-u1cg9s", "tab": "WW2026"},
}

UDISC_ERA_START = 2020
SUMMARY_ROWS = {"", "player", "players", "totals", "total", "attendance", "throws"}


# ---------------------------------------------------------------- helpers

def iso_date(value, year=None):
    value = (value or "").strip()
    for fmt in ("%m/%d/%Y", "%Y-%m-%d", "%m/%d/%y"):
        try:
            return datetime.strptime(value, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    if re.fullmatch(r"\d{5}(\.0+)?", value):  # Excel serial date
        return date.fromordinal(date(1899, 12, 30).toordinal() + int(float(value))).isoformat()
    return None


def clean_name(raw):
    words = re.sub(r"\s+", " ", (raw or "").strip()).split(" ")
    fixed = []
    for word in words:
        letters = re.sub(r"[^A-Za-z]", "", word)
        if re.fullmatch(r"(?i)(ii|iii|iv)", word):
            word = word.upper()
        elif re.fullmatch(r"(?i)(jr|sr)\.?", word):
            word = word.capitalize()
        elif letters and (word.islower() or (word.isupper() and len(letters) > 2)):
            word = re.sub(r"[A-Za-z]+", lambda m: m.group(0).capitalize(), word.lower())
        fixed.append(word)
    return " ".join(fixed)


def parse_score(raw):
    value = (raw or "").strip()
    if not value or value == "*":
        return None
    if value.upper() == "DNF":
        return "DNF"
    try:
        number = float(value)
    except ValueError:
        return None
    if number <= 0:
        return None
    return int(number) if number.is_integer() else round(number, 1)


def standings_from_rows(rows):
    """Rows in the master layout: name, weeks, average, then one column per date."""
    header = rows[0]
    columns = [(index, iso_date(cell)) for index, cell in enumerate(header) if index >= 3]
    columns = [(index, value) for index, value in columns if value]
    players = {}
    for row in rows[1:]:
        name = clean_name(row[0] if row else "")
        if name.lower() in SUMMARY_ROWS:
            if players:
                break
            continue
        scores = [parse_score(row[index] if index < len(row) else "") for index, _ in columns]
        if name in players:  # same player twice: merge
            scores = [a if a is not None else b for a, b in zip(players[name], scores)]
        players[name] = scores

    # Drop weeks nobody played (rain-outs, cancelled rounds) and players with no rounds.
    keep = [i for i in range(len(columns)) if any(s[i] is not None for s in players.values())]
    dates = [columns[i][1] for i in keep]
    result = []
    for name, scores in players.items():
        scores = [scores[i] for i in keep]
        if any(score is not None for score in scores):
            result.append({"name": name, "scores": scores})
    return dates, result


def fetch_sheet(sheet_id, tab=None):
    url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/gviz/tq?tqx=out:csv"
    if tab:
        url += "&sheet=" + urllib.request.quote(tab)
    with urllib.request.urlopen(url, timeout=60) as response:
        text = response.read().decode("utf-8")
    return list(csv.reader(io.StringIO(text)))


def read_xlsx(path):
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    book = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in book.namelist():
        for item in ET.fromstring(book.read("xl/sharedStrings.xml")).findall("m:si", ns):
            shared.append("".join(t.text or "" for t in item.iter("{%s}t" % ns["m"])))
    rows = []
    for row in ET.fromstring(book.read("xl/worksheets/sheet1.xml")).iter("{%s}row" % ns["m"]):
        cells = {}
        for cell in row.findall("m:c", ns):
            letters = re.match(r"[A-Z]+", cell.get("r")).group()
            column = 0
            for letter in letters:
                column = column * 26 + ord(letter) - 64
            value = cell.find("m:v", ns)
            kind = cell.get("t")
            if kind == "s" and value is not None:
                text = shared[int(value.text)]
            elif kind == "inlineStr":
                text = "".join(t.text or "" for t in cell.iter("{%s}t" % ns["m"]))
            else:
                text = value.text if value is not None else ""
            cells[column - 1] = text
        rows.append([cells.get(i, "") for i in range(max(cells) + 1)] if cells else [])
    return rows


def archive_links():
    """Weekly result links already collected for the old season pages."""
    links = {}
    archive = (ROOT / "scripts" / "archive-data.js").read_text(encoding="utf-8")
    for year, body in re.findall(r'"(\d{4})":\s*\{(.*?)\n\t\t\}', archive, re.S):
        master = re.search(r'"masterUrl":\s*"([^"]*)"', body)
        folder = re.search(r'"folderUrl":\s*"([^"]*)"', body)
        links[int(year)] = {
            "master": master.group(1) if master else "",
            "folder": folder.group(1) if folder else "",
            "weeks": {d: u for d, u in re.findall(r'"date":\s*"([^"]+)",\s*"url":\s*"([^"]+)"', body)},
        }
    current = (ROOT / "scripts" / "leaderboard-2026.js").read_text(encoding="utf-8")
    weeks = {iso_date(d): u for d, u in re.findall(r"'(\d+/\d+/\d{4})':\s*'([^']+)'", current)}
    links.setdefault(2026, {"master": "", "weeks": {}})["weeks"].update(weeks)
    return links


def load_posts():
    return json.loads((SITE / "data" / "posts.json").read_text(encoding="utf-8"))["posts"]


# ---------------------------------------------------------------- seasons

def build_season(year, links, posts):
    source = SOURCES.get(year, {})
    path = SEASON_DIR / f"{year}.json"
    existing = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    year_links = links.get(year, {"master": "", "weeks": {}})
    master_url = year_links["master"]

    dates, players, origin = existing.get("dates", []), existing.get("players", []), existing.get("source", "")
    sheet_id = source.get("sheet_id")
    if source.get("from_archive"):
        match = re.search(r"/d/([^/]+)", master_url)
        sheet_id = match.group(1) if match else None
    if sheet_id:
        dates, players = standings_from_rows(fetch_sheet(sheet_id, source.get("tab")))
        origin = "Google Sheets master"
        master_url = master_url or f"https://docs.google.com/spreadsheets/d/{sheet_id}/edit"
    elif source.get("xlsx"):
        if Path(source["xlsx"]).exists():
            dates, players = standings_from_rows(read_xlsx(source["xlsx"]))
            origin = "UDisc exports (local master workbook)"
        else:
            print(f"  {year}: {source['xlsx']} not found, keeping existing standings")

    week_links = dict(year_links["weeks"])
    for post in posts:
        if post["date"].startswith(str(year)) and post.get("link"):
            week_links[post["date"]] = post["link"]
    all_dates = sorted(set(dates) | set(week_links))

    season = {
        "year": year,
        "era": "udisc" if year >= UDISC_ERA_START else "scorecards",
        "source": origin,
        "masterUrl": master_url,
        "folderUrl": year_links.get("folder") or existing.get("folderUrl", ""),
        "builtAt": date.today().isoformat(),
        "dates": dates,
        "players": sorted(players, key=lambda p: p["name"].lower()),
        "weeks": [{"date": d, "url": week_links.get(d, "")} for d in all_dates],
    }
    path.write_text(json.dumps(season, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"  {year}: {len(players)} players, {len(dates)} scored weeks, {len(all_dates)} week links")


def leader(season):
    dates, players = season["dates"], season["players"]
    if not players:
        return None
    played = [i for i in range(len(dates)) if any(p["scores"][i] is not None for p in players)]
    cutoff = -(-len(played) * 2 // 3)
    best = None
    for player in players:
        attended = sum(1 for s in player["scores"] if s is not None)
        numbers = [s for s in player["scores"] if isinstance(s, (int, float))]
        if attended >= cutoff and numbers:
            average = sum(numbers) / len(numbers)
            if best is None or average < best[1]:
                best = (player["name"], average)
    return {"name": best[0], "average": round(best[1], 1)} if best else None


def write_index():
    seasons = []
    for path in sorted(SEASON_DIR.glob("[0-9][0-9][0-9][0-9].json"), reverse=True):
        season = json.loads(path.read_text(encoding="utf-8"))
        rounds = sum(1 for p in season["players"] for s in p["scores"] if s is not None)
        seasons.append({
            "year": season["year"],
            "era": season["era"],
            "hasStandings": bool(season["players"]),
            "players": len(season["players"]),
            "weeks": len(season["dates"]) or len(season["weeks"]),
            "rounds": rounds,
            "leader": leader(season),
            "builtAt": season["builtAt"],
        })
    (SEASON_DIR / "index.json").write_text(json.dumps({"seasons": seasons}, indent=1) + "\n", encoding="utf-8")
    print(f"  index: {len(seasons)} seasons")


# ---------------------------------------------------------------- posts

def plain(text):
    return html.unescape(re.sub(r"<[^>]+>", "", text)).strip()


def post_title(post):
    when = datetime.strptime(post["date"], "%Y-%m-%d")
    return f"Week {post['week']} \u00b7 Thursday, {when:%B} {when.day}"


def post_summary(post):
    text = " ".join(plain(p) for p in post.get("body", []))
    if not text:
        text = "Final scores are in." if post.get("link") else "WaterWorks Thursdays at Water Works Park."
    return text


def write_feed(posts):
    items = []
    for post in posts[:30]:
        when = datetime.strptime(post["date"] + " 12:00", "%Y-%m-%d %H:%M")
        url = f"{BASE_URL}week/{post['date']}.html"
        items.append(
            "  <item>\n"
            f"    <title>{html.escape(post_title(post))}</title>\n"
            f"    <link>{url}</link>\n"
            f"    <guid isPermaLink=\"true\">{url}</guid>\n"
            f"    <pubDate>{format_datetime(when.astimezone())}</pubDate>\n"
            f"    <description>{html.escape(post_summary(post))}</description>\n"
            "  </item>"
        )
    feed = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0">\n<channel>\n'
        "  <title>WaterWorks Disc Golf</title>\n"
        f"  <link>{BASE_URL}</link>\n"
        "  <description>Weekly posts from the WaterWorks Thursday night league, Kansas City.</description>\n"
        "  <language>en-us</language>\n"
        + "\n".join(items)
        + "\n</channel>\n</rss>\n"
    )
    (SITE / "feed.xml").write_text(feed, encoding="utf-8")


def write_share_pages(posts):
    template_path = ROOT / "tools" / "week-template.html"
    if not template_path.exists():
        print("  share page template missing, skipping share pages")
        return
    template = template_path.read_text(encoding="utf-8")
    for post in posts:
        body = "\n".join(f"<p>{p}</p>" for p in post.get("body", [])) or "<p>Final scores are in.</p>"
        body = body.replace('href="leaderboard.html', 'href="../leaderboard.html')
        link = ""
        if post.get("link"):
            label = html.escape(post.get("linkLabel") or "Open in UDisc")
            link = (f'<a class="btn btn-accent" href="{html.escape(post["link"])}" target="_blank" rel="noopener">'
                    f'{label}<svg class="icon" aria-hidden="true"><use href="../assets/icons.svg#external"/></svg></a>')
        page = (template
                .replace("{{title}}", html.escape(post_title(post)))
                .replace("{{summary}}", html.escape(post_summary(post)[:280]))
                .replace("{{url}}", f"{BASE_URL}week/{post['date']}.html")
                .replace("{{image}}", f"{BASE_URL}assets/img/og-card.jpg")
                .replace("{{week}}", str(post["week"]))
                .replace("{{date}}", post["date"])
                .replace("{{body}}", body)
                .replace("{{link}}", link))
        (SITE / "week" / f"{post['date']}.html").write_text(page, encoding="utf-8")


# ---------------------------------------------------------------- main

def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--season", type=int, action="append", default=[], help="re-read this season's standings")
    parser.add_argument("--all-seasons", action="store_true", help="re-read every season")
    args = parser.parse_args()

    posts = sorted(load_posts(), key=lambda p: p["date"], reverse=True)
    SEASON_DIR.mkdir(parents=True, exist_ok=True)
    years = sorted(SOURCES) if args.all_seasons else args.season
    if years:
        print("Seasons:")
        links = archive_links()
        for year in years:
            build_season(year, links, posts)
    write_index()
    write_feed(posts)
    write_share_pages(posts)
    print(f"Posts: {len(posts)} share pages and feed.xml")


if __name__ == "__main__":
    sys.exit(main())
