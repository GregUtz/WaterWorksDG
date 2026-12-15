/* Home page: league status, this week's post, earlier posts, season leaders. */
(function () {
  'use strict';

  var WW = window.WW;
  var icon = WW.icon;
  var esc = WW.esc;
  var EARLY_COUNT = 6;

  function postTitle(post) {
    return WW.fmtDate(post.date, { weekday: 'long', month: 'long', day: 'numeric' });
  }

  function shareUrl(post) {
    return new URL(WW.base + 'week/' + post.date + '.html', location.href).href;
  }

  function actions(post, isLatest) {
    var html = '';
    if (post.link) {
      html += '<a class="btn ' + (isLatest ? 'btn-accent' : 'btn-sm') + '" href="' + esc(post.link) + '" target="_blank" rel="noopener">' +
        icon(post.linkLabel && /score/i.test(post.linkLabel) ? 'trophy' : 'external') + esc(post.linkLabel || 'Open in UDisc') + '</a>';
    }
    if (isLatest) {
      html += '<button type="button" class="btn btn-ghost" data-share="' + esc(post.date) + '">' + icon('share') + 'Share</button>';
    }
    return html ? '<div class="post-actions">' + html + '</div>' : '';
  }

  function renderLatest(post, status) {
    var box = document.querySelector('[data-latest]');
    if (!post) { box.hidden = true; return; }
    var d = WW.parseDate(post.date);
    var kicker = status.live ? 'This week' : 'Latest post';
    box.innerHTML = '<span id="week-' + post.date + '"></span>' +
      '<div class="post-head">' +
        '<div class="post-date" aria-hidden="true"><b>' + d.toLocaleDateString('en-US', { month: 'short' }) + '</b><span>' + d.getDate() + '</span></div>' +
        '<div><span class="eyebrow">' + kicker + ' · Week ' + post.week + '</span><h2>' + postTitle(post) + '</h2></div>' +
      '</div>' +
      '<div class="post-body">' + (post.body && post.body.length ? post.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') : '<p>Final scores are in.</p>') + '</div>' +
      actions(post, true);
  }

  function renderList(posts) {
    var list = document.querySelector('[data-posts]');
    var more = document.querySelector('[data-more]');
    function item(post, i) {
      var first = post.body && post.body[0] ? post.body[0].replace(/<[^>]+>/g, '') : (post.link ? 'Final scores' : '');
      return '<details' + (i >= EARLY_COUNT ? ' data-extra hidden' : '') + ' id="week-' + post.date + '">' +
        '<summary><span class="wk">Week ' + post.week + '</span><span class="txt"><b>' + WW.fmtDate(post.date) + '</b>' + esc(first) + '</span>' + icon('chevron-down', 'chev') + '</summary>' +
        '<div class="post-more">' + (post.body || []).map(function (p) { return '<p>' + p + '</p>'; }).join('') + actions(post, false) + '</div>' +
      '</details>';
    }
    list.innerHTML = posts.map(item).join('');
    if (posts.length > EARLY_COUNT) {
      more.hidden = false;
      more.textContent = 'Show all ' + posts.length + ' weeks';
      more.addEventListener('click', function () {
        Array.prototype.forEach.call(list.querySelectorAll('[data-extra]'), function (d) { d.hidden = false; });
        more.hidden = true;
      });
    }
  }

  function renderStatus(status) {
    var pill = document.querySelector('[data-hero-status]');
    pill.classList.toggle('is-live', status.live);
    pill.innerHTML = '<span class="dot"></span><span><b>' + esc(status.title) + '</b> · ' + esc(status.detail) + '</span>';
    pill.hidden = false;
  }

  function renderLeaders(meta) {
    var box = document.querySelector('[data-leaders]');
    WW.getJSON('data/seasons/' + meta.year + '.json').then(function (season) {
      var model = WW.standings.compute(season);
      var top = WW.standings.sortPlayers(model.players, 'ranking').filter(function (p) { return p.qualified; }).slice(0, 5);
      document.querySelector('[data-leaders-title]').textContent = meta.year + ' leaders';
      box.innerHTML = top.map(function (p, i) {
        return '<li><span class="rk">' + (i + 1) + '</span><span class="nm">' + esc(p.name) + '<br><small>' + p.weeks + ' weeks · best ' + p.best + '</small></span><span class="av">' + WW.standings.fmtAvg(p.average) + '</span></li>';
      }).join('') || '<li>No qualified players yet.</li>';
    });
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-share]');
    if (!button) { return; }
    var url = new URL(WW.base + 'week/' + button.getAttribute('data-share') + '.html', location.href).href;
    if (navigator.share) {
      navigator.share({ title: 'WaterWorks Thursdays', url: url }).catch(function () {});
    } else {
      window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url), '_blank', 'noopener');
    }
  });

  Promise.all([WW.getJSON('data/posts.json'), WW.getJSON('data/seasons/index.json')]).then(function (res) {
    var posts = res[0].posts.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var seasons = res[1].seasons;
    var status = WW.leagueStatus(posts, seasons);
    renderStatus(status);
    renderLatest(posts[0], status);
    renderList(posts.slice(1));
    var current = seasons.filter(function (s) { return s.hasStandings; })[0];
    if (current) { renderLeaders(current); }
  });

  // exposed for the share page and tests
  WW.shareUrl = shareUrl;
})();
