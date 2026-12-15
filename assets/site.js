/* Shared shell for every page: sidebar, mobile bars, theme, pay sheet.
   The sidebar lives here once instead of being copied into each page. */
(function () {
  'use strict';

  var LINKS = {
    venmo: 'https://venmo.com/Greg-Utz',
    paypal: 'https://paypal.me/gregutz',
    cashapp: 'https://cash.app/$GregUtz',
    text: 'sms:816-805-7406',
    email: 'mailto:gregutz+WaterWorksDG@gmail.com',
    facebook: 'https://www.facebook.com/WaterWorksLeague/',
    waiver: 'https://kcdiscgolf.org/waiver/',
    udiscLeague: 'https://udisc.com/leagues/kcdg-summer-weeklies-EI311G',
    map: 'https://www.google.com/maps/search/?api=1&query=Water+Works+Park+Disc+Golf+Kansas+City+MO'
  };

  var root = document.documentElement;
  var body = document.body;
  var page = body.getAttribute('data-page') || '';
  var assetBase = body.getAttribute('data-base') || '';
  var cache = {};

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="' + assetBase + 'assets/icons.svg#' + name + '"/></svg>';
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getJSON(path) {
    if (!cache[path]) {
      cache[path] = fetch(assetBase + path, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) { throw new Error(path + ' ' + r.status); }
        return r.json();
      });
    }
    return cache[path];
  }

  function parseDate(iso) {
    var p = String(iso).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function fmtDate(iso, opts) {
    return parseDate(iso).toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric' });
  }

  function today() {
    var d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  /* Where the league is right now, from the newest post. */
  function leagueStatus(posts, seasons) {
    var latest = posts[0];
    var days = latest ? Math.round((parseDate(latest.date) - today()) / 86400000) : -999;
    var currentYear = seasons && seasons.length ? seasons[0].year : today().getFullYear();
    if (latest && days >= 0) {
      return { live: true, title: days === 0 ? 'League tonight' : 'Next round ' + fmtDate(latest.date, { weekday: 'long', month: 'short', day: 'numeric' }), detail: 'Week ' + latest.week, href: assetBase + 'index.html#latest', post: latest };
    }
    if (latest && days > -7) {
      return { live: true, title: 'Week ' + latest.week + ' is in the books', detail: 'Scores from ' + fmtDate(latest.date), href: assetBase + 'leaderboard.html', post: latest };
    }
    return { live: false, title: 'Off-season', detail: currentYear + ' final standings', href: assetBase + 'leaderboard.html?year=' + currentYear, post: latest };
  }

  function payButtons() {
    return '' +
      '<a class="pay-btn pay-venmo" href="' + LINKS.venmo + '" target="_blank" rel="noopener"><span class="pay-chip">' + icon('venmo') + '</span><span>Venmo<small>@Greg-Utz</small></span>' + icon('external', 'pay-arrow') + '</a>' +
      '<a class="pay-btn pay-paypal" href="' + LINKS.paypal + '" target="_blank" rel="noopener"><span class="pay-chip">' + icon('paypal') + '</span><span>PayPal<small>paypal.me/gregutz</small></span>' + icon('external', 'pay-arrow') + '</a>' +
      '<a class="pay-btn pay-cashapp" href="' + LINKS.cashapp + '" target="_blank" rel="noopener"><span class="pay-chip">' + icon('cashapp') + '</span><span>Cash App<small>$GregUtz</small></span>' + icon('external', 'pay-arrow') + '</a>';
  }

  function contactLinks() {
    return '' +
      '<a href="' + LINKS.text + '">' + icon('chat') + '<span>Text</span></a>' +
      '<a href="' + LINKS.email + '">' + icon('mail') + '<span>Email</span></a>' +
      '<a href="' + LINKS.facebook + '" target="_blank" rel="noopener">' + icon('facebook') + '<span>Facebook</span></a>';
  }

  function currentYearParam() {
    var match = location.search.match(/[?&]year=(\d{4})/);
    return match ? Number(match[1]) : null;
  }

  function buildShell() {
    var cur = function (name) { return page === name ? ' aria-current="page"' : ''; };
    var sidebar = document.createElement('aside');
    sidebar.className = 'sidebar';
    sidebar.id = 'sidebar';
    sidebar.setAttribute('aria-label', 'Site menu');
    sidebar.innerHTML = '' +
      '<div class="sidebar-scroll">' +
        '<a class="brand" href="' + assetBase + 'index.html"><svg class="brand-mark" viewBox="0 0 143.47 125.88" aria-hidden="true"><use href="' + assetBase + 'assets/icons.svg#mark"/></svg>' +
          '<span class="brand-text"><span class="brand-name">WaterWorks Disc Golf</span><span class="brand-sub">Thursday league · Kansas City</span></span></a>' +
        '<a class="side-status" data-status href="' + assetBase + 'leaderboard.html"><strong>Thursday nights</strong><span>April through September</span></a>' +
        '<nav class="side-nav" aria-label="Main">' +
          '<a class="side-link" href="' + assetBase + 'index.html"' + cur('home') + '>' + icon('home') + '<span>Home</span></a>' +
          '<a class="side-link" href="' + assetBase + 'leaderboard.html"' + (page === 'leaderboard' && !currentYearParam() ? ' aria-current="page"' : '') + '>' + icon('trophy') + '<span>Leaderboard</span></a>' +
          '<button type="button" class="side-link" data-years-toggle aria-expanded="' + (page === 'leaderboard' && currentYearParam() ? 'true' : 'false') + '" aria-controls="side-years">' + icon('history') + '<span>Past seasons</span>' + icon('chevron-down', 'chev') + '</button>' +
          '<div class="year-grid" id="side-years"' + (page === 'leaderboard' && currentYearParam() ? '' : ' hidden') + '></div>' +
          '<a class="side-link" href="' + assetBase + 'play.html"' + cur('play') + '>' + icon('basket') + '<span>How to play</span></a>' +
        '</nav>' +
        '<section class="side-pay" aria-label="Pay league fees">' +
          '<div class="side-section-title">Pay in</div>' +
          '<p>League fees, ace fund and voucher buy-ins.</p>' +
          '<div class="pay-list">' + payButtons() + '</div>' +
        '</section>' +
        '<section aria-label="Contact">' +
          '<div class="side-section-title">Questions?</div>' +
          '<div class="side-contact">' + contactLinks() + '</div>' +
        '</section>' +
      '</div>' +
      '<div class="side-foot">' +
        '<span class="copyright">© <span data-copy-year></span> Utz Upside Ya Head</span>' +
        '<button type="button" class="icon-btn" data-theme-toggle aria-label="Switch theme"></button>' +
        '<button type="button" class="icon-btn" data-collapse aria-label="Collapse menu" aria-expanded="true">' + icon('collapse') + '</button>' +
      '</div>';

    var topbar = document.createElement('header');
    topbar.className = 'topbar';
    topbar.innerHTML = '' +
      '<a class="brand" href="' + assetBase + 'index.html"><svg class="brand-mark" viewBox="0 0 143.47 125.88" aria-hidden="true"><use href="' + assetBase + 'assets/icons.svg#mark"/></svg>' +
      '<span class="brand-text"><span class="brand-name">WaterWorks Disc Golf</span></span></a>' +
      '<button type="button" class="btn btn-accent btn-sm" data-pay>' + icon('wallet') + 'Pay</button>';

    var tabbar = document.createElement('nav');
    tabbar.className = 'tabbar';
    tabbar.setAttribute('aria-label', 'Quick');
    tabbar.innerHTML = '' +
      '<a href="' + assetBase + 'index.html"' + cur('home') + '>' + icon('home') + 'Home</a>' +
      '<a href="' + assetBase + 'leaderboard.html"' + cur('leaderboard') + '>' + icon('trophy') + 'Standings</a>' +
      '<button type="button" data-pay>' + icon('wallet') + 'Pay</button>' +
      '<button type="button" data-drawer aria-controls="sidebar" aria-expanded="false">' + icon('menu') + 'Menu</button>';

    var scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.setAttribute('data-drawer-close', '');

    var dialog = document.createElement('dialog');
    dialog.className = 'pay-dialog';
    dialog.setAttribute('aria-labelledby', 'pay-dialog-title');
    dialog.innerHTML = '' +
      '<div class="dialog-body">' +
        '<header><h2 id="pay-dialog-title">Pay in</h2><button type="button" class="icon-btn" data-pay-close aria-label="Close">' + icon('close') + '</button></header>' +
        '<p>Check in on UDisc first, then pay here or at the picnic tables.</p>' +
        '<table class="fee-table"><thead><tr><th>Division</th><th>Member</th><th>Non-member</th></tr></thead><tbody>' +
          '<tr><td>Cash</td><td>$7</td><td>$9</td></tr><tr><td>Voucher</td><td>$5</td><td>$7</td></tr><tr><td>Ace fund (optional)</td><td>$1</td><td>$1</td></tr>' +
        '</tbody></table>' +
        '<div class="pay-list">' + payButtons() + '</div>' +
      '</div>';

    body.insertBefore(sidebar, body.firstChild);
    body.insertBefore(topbar, sidebar.nextSibling);
    body.appendChild(tabbar);
    body.appendChild(scrim);
    body.appendChild(dialog);

    Array.prototype.forEach.call(document.querySelectorAll('[data-copy-year]'), function (el) { el.textContent = new Date().getFullYear(); });
    // Pages can drop these placeholders anywhere to get the same links.
    Array.prototype.forEach.call(document.querySelectorAll('[data-pay-list]'), function (el) { el.innerHTML = payButtons(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-contact]'), function (el) { el.innerHTML = contactLinks(); });
    return { sidebar: sidebar, dialog: dialog };
  }

  function setupTheme() {
    function paint() {
      var light = root.getAttribute('data-theme') === 'light';
      // Match the phone's browser bar to the menu color.
      var bar = document.querySelector('meta[name="theme-color"]');
      if (bar) { bar.setAttribute('content', light ? '#f3f5ee' : '#0a110e'); }
      Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (btn) {
        btn.innerHTML = icon(light ? 'moon' : 'sun');
        btn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
      });
    }
    document.addEventListener('click', function (event) {
      if (!event.target.closest('[data-theme-toggle]')) { return; }
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('ww-theme', next); } catch (e) { /* private mode */ }
      paint();
    });
    paint();
  }

  function setupDrawer(sidebar) {
    var toggles = document.querySelectorAll('[data-drawer]');
    function setOpen(open) {
      body.classList.toggle('drawer-open', open);
      Array.prototype.forEach.call(toggles, function (t) { t.setAttribute('aria-expanded', String(open)); });
      if (open) { sidebar.querySelector('a, button').focus(); }
    }
    document.addEventListener('click', function (event) {
      if (event.target.closest('[data-drawer]')) { setOpen(!body.classList.contains('drawer-open')); }
      else if (event.target.closest('[data-drawer-close]')) { setOpen(false); }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && body.classList.contains('drawer-open')) { setOpen(false); }
    });

    var collapse = sidebar.querySelector('[data-collapse]');
    function setCollapsed(collapsed) {
      root.classList.toggle('is-collapsed', collapsed);
      collapse.setAttribute('aria-expanded', String(!collapsed));
      collapse.setAttribute('aria-label', collapsed ? 'Expand menu' : 'Collapse menu');
    }
    var saved = false;
    try { saved = localStorage.getItem('ww-sidebar') === 'collapsed'; } catch (e) { /* ignore */ }
    setCollapsed(saved);
    collapse.addEventListener('click', function () {
      var next = !root.classList.contains('is-collapsed');
      setCollapsed(next);
      try { localStorage.setItem('ww-sidebar', next ? 'collapsed' : 'open'); } catch (e) { /* ignore */ }
    });

    var yearsToggle = sidebar.querySelector('[data-years-toggle]');
    var years = sidebar.querySelector('#side-years');
    yearsToggle.addEventListener('click', function () {
      if (root.classList.contains('is-collapsed')) {
        setCollapsed(false);
      }
      var open = yearsToggle.getAttribute('aria-expanded') !== 'true';
      yearsToggle.setAttribute('aria-expanded', String(open));
      years.hidden = !open;
    });
  }

  function setupPay(dialog) {
    document.addEventListener('click', function (event) {
      if (event.target.closest('[data-pay]')) {
        event.preventDefault();
        if (typeof dialog.showModal === 'function') { dialog.showModal(); }
        else { location.href = assetBase + 'play.html#pay'; }
      } else if (event.target.closest('[data-pay-close]') || event.target === dialog) {
        dialog.close();
      }
    });
  }

  function fillSidebarData(sidebar) {
    Promise.all([getJSON('data/posts.json'), getJSON('data/seasons/index.json')]).then(function (res) {
      var posts = res[0].posts.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var seasons = res[1].seasons;
      var status = leagueStatus(posts, seasons);
      var box = sidebar.querySelector('[data-status]');
      box.href = status.href;
      box.innerHTML = '<strong>' + esc(status.title) + '</strong><span>' + esc(status.detail) + ' →</span>';

      var selected = currentYearParam();
      sidebar.querySelector('#side-years').innerHTML = seasons.slice(1).map(function (s) {
        return '<a href="' + assetBase + 'leaderboard.html?year=' + s.year + '"' + (selected === s.year ? ' aria-current="page"' : '') + '>' + s.year + '</a>';
      }).join('');
    }).catch(function () { /* sidebar keeps its static text */ });
  }

  var shell = buildShell();
  setupTheme();
  setupDrawer(shell.sidebar);
  setupPay(shell.dialog);
  fillSidebarData(shell.sidebar);

  window.WW = {
    LINKS: LINKS,
    icon: icon,
    esc: esc,
    getJSON: getJSON,
    parseDate: parseDate,
    fmtDate: fmtDate,
    today: today,
    leagueStatus: leagueStatus,
    payButtons: payButtons,
    contactLinks: contactLinks,
    base: assetBase
  };
})();
