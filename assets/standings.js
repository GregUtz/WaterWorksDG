/* Standings: one renderer for every season, current or past.
   Ranking rule (same for every year): players who played at least 2/3 of
   the completed weeks rank by average score; everyone else follows by weeks. */
(function () {
  'use strict';

  var WW = window.WW;
  var icon = WW.icon;
  var esc = WW.esc;

  function isPlayed(score) { return score !== null && score !== undefined; }
  function isNumber(score) { return typeof score === 'number' && isFinite(score); }
  function mean(values) { return values.reduce(function (s, v) { return s + v; }, 0) / values.length; }

  function compute(season) {
    var played = [];
    season.dates.forEach(function (_, i) {
      if (season.players.some(function (p) { return isPlayed(p.scores[i]); })) { played.push(i); }
    });
    var cutoff = Math.ceil(played.length * 2 / 3);
    var players = season.players.map(function (p) {
      var numbers = p.scores.filter(isNumber);
      var weeks = p.scores.filter(isPlayed).length;
      var best = numbers.length ? Math.min.apply(null, numbers) : null;
      var form = null;
      if (numbers.length >= 4) {
        var delta = mean(numbers.slice(-2)) - mean(numbers.slice(-4, -2));
        form = delta <= -0.5 ? { cls: 'improving', label: '↓ ' + Math.abs(delta).toFixed(1), title: 'Last 2 rounds lower' }
          : delta >= 0.5 ? { cls: 'cooling', label: '↑ ' + delta.toFixed(1), title: 'Last 2 rounds higher' }
          : { cls: 'steady', label: 'Steady', title: 'Last 2 rounds about the same' };
      }
      return {
        name: p.name,
        scores: p.scores,
        weeks: weeks,
        average: numbers.length ? mean(numbers) : null,
        best: best,
        form: form,
        qualified: weeks >= cutoff && numbers.length > 0
      };
    });
    var attendance = played.map(function (i) {
      return { index: i, date: season.dates[i], count: season.players.filter(function (p) { return isPlayed(p.scores[i]); }).length };
    });
    return { season: season, played: played, cutoff: cutoff, players: players, attendance: attendance };
  }

  function byAverage(a, b) {
    return (a.average == null ? Infinity : a.average) - (b.average == null ? Infinity : b.average) || b.weeks - a.weeks || a.name.localeCompare(b.name);
  }

  function sortPlayers(players, key) {
    var list = players.slice();
    if (key === 'ranking') {
      list.sort(function (a, b) {
        if (a.qualified !== b.qualified) { return a.qualified ? -1 : 1; }
        return a.qualified ? byAverage(a, b) : (b.weeks - a.weeks || byAverage(a, b));
      });
    } else if (key === 'average') {
      list = list.filter(function (p) { return p.average != null; }).sort(byAverage);
    } else if (key === 'best') {
      list = list.filter(function (p) { return p.best != null; }).sort(function (a, b) { return a.best - b.best || byAverage(a, b); });
    } else if (key === 'weeks') {
      list.sort(function (a, b) { return b.weeks - a.weeks || byAverage(a, b); });
    } else {
      list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    list.forEach(function (p, i) { p.position = i + 1; });
    return list;
  }

  function fmtAvg(value) { return value == null ? '—' : value.toFixed(1); }

  /* ------------------------------------------------------------ page state */

  var rootEl = document.querySelector('[data-standings]');
  if (!rootEl) {
    WW.standings = { compute: compute, sortPlayers: sortPlayers, fmtAvg: fmtAvg };
    return;
  }

  var el = {
    title: rootEl.querySelector('[data-title]'),
    meta: rootEl.querySelector('[data-meta]'),
    strip: rootEl.querySelector('[data-strip]'),
    prev: rootEl.querySelector('[data-prev]'),
    next: rootEl.querySelector('[data-next]'),
    stats: rootEl.querySelector('[data-stats]'),
    attendance: rootEl.querySelector('[data-attendance]'),
    boardWrap: rootEl.querySelector('[data-board-wrap]'),
    board: rootEl.querySelector('[data-board]'),
    note: rootEl.querySelector('[data-results-note]'),
    search: rootEl.querySelector('[data-search]'),
    sort: rootEl.querySelector('[data-sort]'),
    qualified: rootEl.querySelector('[data-qualified]'),
    weeks: rootEl.querySelector('[data-weeks]'),
    source: rootEl.querySelector('[data-source]'),
    tiles: rootEl.querySelector('[data-tiles]'),
    missing: rootEl.querySelector('[data-missing]')
  };

  var state = { seasons: [], year: null, model: null, sort: 'ranking', query: '', qualifiedOnly: false };

  function yearFromUrl() {
    var match = location.search.match(/[?&]year=(\d{4})/);
    return match ? Number(match[1]) : null;
  }

  function renderStrip() {
    var asc = state.seasons.slice().sort(function (a, b) { return a.year - b.year; });
    var html = '';
    var lastEra = null;
    asc.forEach(function (s) {
      if (s.era !== lastEra) {
        html += '<span class="era" aria-hidden="true">' + (s.era === 'udisc' ? 'UDisc era' : 'Scorecards') + '</span>';
        lastEra = s.era;
      }
      html += '<button type="button" role="tab" class="season-chip' + (s.hasStandings ? '' : ' no-data') + '" data-year="' + s.year + '" aria-selected="false" tabindex="-1"' +
        (s.hasStandings ? '' : ' title="Weekly links only"') + '>' + s.year + '</button>';
    });
    el.strip.innerHTML = html;
  }

  function markStrip(instant) {
    var chips = el.strip.querySelectorAll('.season-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      var on = Number(chip.getAttribute('data-year')) === state.year;
      chip.setAttribute('aria-selected', String(on));
      chip.tabIndex = on ? 0 : -1;
      if (on) {
        var left = chip.offsetLeft - (el.strip.clientWidth - chip.offsetWidth) / 2;
        el.strip.scrollTo({ left: left, behavior: instant ? 'auto' : 'smooth' });
      }
    });
    var years = state.seasons.map(function (s) { return s.year; }).sort();
    el.prev.disabled = state.year === years[0];
    el.next.disabled = state.year === years[years.length - 1];
    Array.prototype.forEach.call(el.tiles.querySelectorAll('[data-year]'), function (tile) {
      tile.setAttribute('aria-current', String(Number(tile.getAttribute('data-year')) === state.year));
    });
  }

  function renderTiles() {
    el.tiles.innerHTML = state.seasons.map(function (s) {
      var lead = s.leader ? esc(s.leader.name) + ' · ' + s.leader.average.toFixed(1) : 'Weekly links only';
      return '<button type="button" class="season-tile" data-year="' + s.year + '"><b>' + s.year + '</b><span>' + lead + '</span>' +
        '<small>' + (s.hasStandings ? s.players + ' players · ' : '') + s.weeks + ' weeks</small></button>';
    }).join('');
  }

  function renderStats(model) {
    var season = model.season;
    var rounds = 0;
    var low = null;
    model.players.forEach(function (p) {
      rounds += p.weeks;
      if (p.best != null && (!low || p.best < low.score)) { low = { score: p.best, name: p.name }; }
    });
    var avgAttendance = model.attendance.length ? Math.round(mean(model.attendance.map(function (a) { return a.count; }))) : null;
    var weeks = model.played.length || season.weeks.length;
    var tiles = [
      { label: 'Weeks', value: weeks },
      { label: 'Players', value: season.players.length || '—' },
      { label: 'Rounds', value: rounds || '—' },
      { label: 'Low round', value: low ? low.score : '—', small: low ? low.name : '' },
      { label: 'Per week', value: avgAttendance || '—', small: avgAttendance ? 'average turnout' : '' }
    ];
    el.stats.innerHTML = tiles.map(function (t) {
      return '<div class="stat"><span>' + t.label + '</span><b>' + t.value + '</b>' + (t.small ? '<small>' + esc(t.small) + '</small>' : '') + '</div>';
    }).join('');
  }

  function weekUrl(date) {
    var match = state.model.season.weeks.filter(function (w) { return w.date === date; })[0];
    return match && match.url ? match.url : '';
  }

  function renderAttendance(model) {
    if (!model.attendance.length) { el.attendance.hidden = true; return; }
    el.attendance.hidden = false;
    var max = Math.max.apply(null, model.attendance.map(function (a) { return a.count; }));
    var bars = model.attendance.map(function (a) {
      var h = Math.max(6, Math.round(a.count / max * 100));
      var tip = WW.fmtDate(a.date) + ' · ' + a.count + ' players';
      var url = weekUrl(a.date);
      return url
        ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" style="height:' + h + '%" data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '"></a>'
        : '<span style="height:' + h + '%" title="' + esc(tip) + '"></span>';
    }).join('');
    var first = model.attendance[0].date;
    var last = model.attendance[model.attendance.length - 1].date;
    el.attendance.querySelector('[data-bars]').innerHTML = bars;
    el.attendance.querySelector('[data-axis]').innerHTML = '<span>' + WW.fmtDate(first) + '</span><span>Players each week</span><span>' + WW.fmtDate(last) + '</span>';
  }

  function rowHtml(p, i, showRanks) {
    var cls = 'row' + (state.sort === 'ranking' && p.qualified && p.position <= 3 ? ' top-' + p.position : '') + (state.sort === 'ranking' && !p.qualified ? ' below-line' : '');
    var sub = p.weeks + (p.weeks === 1 ? ' wk' : ' wks') + (p.best != null ? ' · best ' + p.best : '');
    return '<li class="' + cls + '" data-player="' + esc(p.name) + '">' +
      '<button type="button" class="row-main" aria-expanded="false">' +
        '<span class="rank">' + (showRanks ? p.position : '') + '</span>' +
        '<span class="pname">' + esc(p.name) + '<small>' + sub + '</small></span>' +
        '<span class="cell cell-weeks">' + p.weeks + '</span>' +
        '<span class="cell cell-avg">' + fmtAvg(p.average) + '</span>' +
        '<span class="cell cell-best">' + (p.best == null ? '—' : p.best) + '</span>' +
        (p.form ? '<span class="form ' + p.form.cls + '" title="' + p.form.title + '">' + p.form.label + '</span>' : '<span class="form">' + (p.average == null ? 'DNF' : 'New') + '</span>') +
        icon('chevron-down', 'chev') +
      '</button>' +
      '<div class="row-detail" hidden></div>' +
    '</li>';
  }

  function renderBoard() {
    var model = state.model;
    if (!model.players.length) {
      el.boardWrap.hidden = true;
      return;
    }
    el.boardWrap.hidden = false;
    var sorted = sortPlayers(model.players, state.sort);
    var query = state.query.trim().toLowerCase();
    var visible = sorted.filter(function (p) {
      return (!query || p.name.toLowerCase().indexOf(query) !== -1) && (!state.qualifiedOnly || p.qualified);
    });
    var qualifiedCount = model.players.filter(function (p) { return p.qualified; }).length;
    el.note.textContent = visible.length === sorted.length
      ? sorted.length + ' players · ' + qualifiedCount + ' qualified (' + model.cutoff + ' of ' + model.played.length + ' weeks)'
      : 'Showing ' + visible.length + ' of ' + sorted.length + ' players';

    var html = '';
    var lineShown = false;
    visible.forEach(function (p, i) {
      if (state.sort === 'ranking' && !p.qualified && !lineShown && !query) {
        html += '<li class="cut-line" role="presentation"><b>Qualifying line</b><span>Ranked players played at least ' + model.cutoff + ' of ' + model.played.length + ' weeks (⅔). Below, by weeks played.</span></li>';
        lineShown = true;
      }
      html += rowHtml(p, i, state.sort !== 'name');
    });
    el.board.innerHTML = html || '<li class="empty">No players match “' + esc(state.query) + '”.</li>';
  }

  function sparkline(p, model, width) {
    var points = [];
    model.played.forEach(function (idx, n) {
      var s = p.scores[idx];
      if (isNumber(s)) { points.push({ n: n, score: s, date: model.season.dates[idx] }); }
    });
    if (points.length < 2) { return ''; }
    var w = Math.max(Math.round(width || 600), 200), h = 72, padL = 26, padR = 8, padT = 8, padB = 8;
    var lo = Math.min.apply(null, points.map(function (pt) { return pt.score; }));
    var hi = Math.max.apply(null, points.map(function (pt) { return pt.score; }));
    if (hi === lo) { hi += 1; lo -= 1; }
    var span = Math.max(model.played.length - 1, 1);
    var x = function (n) { return padL + (w - padL - padR) * n / span; };
    // Lower scores are better, so they sit higher on the chart.
    var y = function (s) { return padT + (h - padT - padB) * (s - lo) / (hi - lo); };
    var path = points.map(function (pt, i) { return (i ? 'L' : 'M') + x(pt.n).toFixed(1) + ' ' + y(pt.score).toFixed(1); }).join(' ');
    var avgY = y(p.average).toFixed(1);
    var dots = points.map(function (pt) {
      return '<circle class="dot' + (pt.score === p.best ? ' best' : '') + '" cx="' + x(pt.n).toFixed(1) + '" cy="' + y(pt.score).toFixed(1) + '" r="4"><title>' + WW.fmtDate(pt.date) + ': ' + pt.score + '</title></circle>';
    }).join('');
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Scores by week for ' + esc(p.name) + ', lower is better">' +
      '<line class="avg" x1="' + padL + '" x2="' + (w - padR) + '" y1="' + avgY + '" y2="' + avgY + '"/>' +
      '<text x="0" y="' + (padT + 4) + '">' + lo + '</text><text x="0" y="' + (h - padB + 3) + '">' + hi + '</text>' +
      '<path class="line" d="' + path + '"/>' + dots + '</svg>';
  }

  function detailHtml(p, width) {
    var model = state.model;
    var chips = model.played.map(function (idx) {
      var s = p.scores[idx];
      var date = model.season.dates[idx];
      var url = weekUrl(date);
      var cls = 'chip' + (!isPlayed(s) ? ' miss' : '') + (isNumber(s) && s === p.best ? ' best' : isNumber(s) && s < p.average ? ' under' : '');
      var inner = '<small>' + WW.fmtDate(date) + '</small><b>' + (isPlayed(s) ? s : '–') + '</b>';
      return url && isPlayed(s)
        ? '<a class="' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener" title="Open this week\'s results">' + inner + '</a>'
        : '<span class="' + cls + '">' + inner + '</span>';
    }).join('');
    return '<div class="detail-meta"><span>Played <b>' + p.weeks + '</b> of ' + model.played.length + ' weeks</span>' +
      '<span>Average <b>' + fmtAvg(p.average) + '</b></span><span>Best <b>' + (p.best == null ? '—' : p.best) + '</b></span>' +
      (p.qualified ? '<span><b>Qualified</b></span>' : '<span>' + Math.max(model.cutoff - p.weeks, 0) + ' more weeks to qualify</span>') + '</div>' +
      sparkline(p, model, width) + '<div class="chips">' + chips + '</div>';
  }

  function toggleRow(row) {
    var detail = row.querySelector('.row-detail');
    var button = row.querySelector('.row-main');
    var open = detail.hidden;
    detail.hidden = !open;
    if (open && !detail.innerHTML) {
      var p = state.model.players.filter(function (x) { return x.name === row.getAttribute('data-player'); })[0];
      var style = getComputedStyle(detail);
      detail.innerHTML = detailHtml(p, detail.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    }
    row.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
  }

  function renderWeeks(season) {
    el.weeks.innerHTML = season.weeks.map(function (w, i) {
      var label = '<span>' + WW.fmtDate(w.date) + '</span>';
      if (!w.url) { return '<span class="week-link">' + label + '<small>—</small></span>'; }
      var kind = /udisc\.com/.test(w.url) ? 'UDisc' : /docs\.google\.com/.test(w.url) ? 'Sheet' : 'Link';
      return '<a class="week-link" href="' + esc(w.url) + '" target="_blank" rel="noopener">' + label + '<small>' + kind + '</small></a>';
    }).join('') || '<p class="results-note">No weekly links yet.</p>';
  }

  function renderSource(season) {
    var parts = [];
    if (season.source) { parts.push('Standings from ' + esc(season.source)); }
    if (season.masterUrl) { parts.push('<a href="' + esc(season.masterUrl) + '" target="_blank" rel="noopener">Master sheet</a>'); }
    if (season.folderUrl) { parts.push('<a href="' + esc(season.folderUrl) + '" target="_blank" rel="noopener">Season folder</a>'); }
    parts.push('Updated ' + WW.fmtDate(season.builtAt, { month: 'short', day: 'numeric', year: 'numeric' }));
    el.source.innerHTML = parts.join(' · ');
  }

  function showSeason(year, push, instant) {
    var meta = state.seasons.filter(function (s) { return s.year === year; })[0] || state.seasons[0];
    state.year = meta.year;
    markStrip(instant);
    el.title.textContent = meta.year + ' Season';
    document.title = meta.year + ' Standings · WaterWorks Disc Golf';
    if (push) {
      var url = meta.year === state.seasons[0].year ? location.pathname : location.pathname + '?year=' + meta.year;
      history.pushState({ year: meta.year }, '', url);
    }
    el.board.innerHTML = '<li class="empty">Loading ' + meta.year + '…</li>';
    WW.getJSON('data/seasons/' + meta.year + '.json').then(function (season) {
      if (season.year !== state.year) { return; }
      state.model = compute(season);
      var isCurrent = meta.year === state.seasons[0].year;
      el.meta.textContent = (isCurrent ? 'Current season' : season.era === 'udisc' ? 'Scored on UDisc' : 'Scorecard era') +
        ' · ' + (state.model.played.length || season.weeks.length) + ' weeks' + (season.players.length ? ' · ' + season.players.length + ' players' : '');
      el.missing.hidden = !!season.players.length;
      renderStats(state.model);
      renderAttendance(state.model);
      renderBoard();
      renderWeeks(season);
      renderSource(season);
    }).catch(function () {
      el.board.innerHTML = '<li class="empty">Could not load ' + meta.year + '. Try again in a moment.</li>';
    });
  }

  function step(dir) {
    var years = state.seasons.map(function (s) { return s.year; }).sort();
    var i = years.indexOf(state.year) + dir;
    if (i >= 0 && i < years.length) { showSeason(years[i], true); }
  }

  /* ------------------------------------------------------------ events */

  el.strip.addEventListener('click', function (e) {
    var chip = e.target.closest('[data-year]');
    if (chip) { showSeason(Number(chip.getAttribute('data-year')), true); }
  });
  el.strip.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
      var chip = el.strip.querySelector('[aria-selected="true"]');
      if (chip) { chip.focus(); }
    }
  });
  el.prev.addEventListener('click', function () { step(-1); });
  el.next.addEventListener('click', function () { step(1); });
  el.tiles.addEventListener('click', function (e) {
    var tile = e.target.closest('[data-year]');
    if (!tile) { return; }
    showSeason(Number(tile.getAttribute('data-year')), true);
    rootEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  window.addEventListener('popstate', function () { showSeason(yearFromUrl() || state.seasons[0].year, false); });

  el.board.addEventListener('click', function (e) {
    var button = e.target.closest('.row-main');
    if (button) { toggleRow(button.parentNode); }
  });
  el.search.addEventListener('input', function () { state.query = el.search.value; renderBoard(); });
  el.qualified.addEventListener('change', function () { state.qualifiedOnly = el.qualified.checked; renderBoard(); });
  el.sort.addEventListener('click', function (e) {
    var b = e.target.closest('[data-key]');
    if (!b) { return; }
    state.sort = b.getAttribute('data-key');
    Array.prototype.forEach.call(el.sort.querySelectorAll('[data-key]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    renderBoard();
  });

  WW.getJSON('data/seasons/index.json').then(function (index) {
    state.seasons = index.seasons;
    renderStrip();
    renderTiles();
    showSeason(yearFromUrl() || state.seasons[0].year, false, true);
  });

  WW.standings = { compute: compute, sortPlayers: sortPlayers, fmtAvg: fmtAvg };
})();
