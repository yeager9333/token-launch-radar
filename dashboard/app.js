// Token Launch Radar's page. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the board, the detail view, the filters and the
// already-trading set. No fetch, no network: everything on the page comes from
// that one script.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA || !DATA.rows) {
    document.getElementById('rows').innerHTML =
      '<tr><td colspan="9">No radar data loaded.</td></tr>';
    return;
  }

  var rows = DATA.rows;
  var watch = {};
  DATA.watchlist_slugs.forEach(function (s) { watch[s] = true; });
  var selected = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function pct(v) {
    if (v == null) return '<span>—</span>';
    var cls = v > 0 ? 'up' : v < 0 ? 'down' : '';
    var sign = v > 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + v.toFixed(1) + '%</span>';
  }
  function age(v) {
    if (v == null) return '—';
    if (v < 30) return v + 'd';
    if (v < 365) return (v / 30).toFixed(1) + 'mo';
    return (v / 365).toFixed(1) + 'y';
  }

  // Header, stats and footer.
  document.getElementById('meta').textContent =
    'Snapshot: DefiLlama public protocols endpoint, fetched ' + DATA.as_of +
    ' · Watchlist floor $' + DATA.floor_usd.toLocaleString('en-US') +
    ' TVL · ' + DATA.rows.length + ' protocols ranked';
  var stats = [
    [DATA.protocols_scanned, 'protocols scanned'],
    [DATA.watchlist_size, 'on the watchlist'],
    [DATA.early_size, 'early rows below the floor'],
    [DATA.live_size, 'already trading, shown apart'],
  ];
  document.getElementById('stats').innerHTML = stats.map(function (s) {
    return '<div class="stat"><b>' + s[0] + '</b><span>' + s[1] + '</span></div>';
  }).join('');
  document.getElementById('foot').textContent =
    'Implied values are this entry\u2019s own claim, worked out from the snapshot alone. ' +
    'A protocol on the board records no token; that is not a promise it has none, and not a ' +
    'prediction it will issue one. Farm plans are steps to follow, not financial advice.';

  // Filter controls.
  var cats = {};
  var chains = {};
  rows.forEach(function (r) {
    if (r.category) cats[r.category] = true;
    r.chains.forEach(function (c) { chains[c] = true; });
  });
  function fillSelect(id, values) {
    var el = document.getElementById(id);
    Object.keys(values).sort().forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = v;
      el.appendChild(o);
    });
  }
  fillSelect('cat', cats);
  fillSelect('chain', chains);

  var qEl = document.getElementById('q');
  var catEl = document.getElementById('cat');
  var chainEl = document.getElementById('chain');
  var watchEl = document.getElementById('watchonly');
  var sortEl = document.getElementById('sort');
  var rowsEl = document.getElementById('rows');
  var countEl = document.getElementById('count');

  function visible() {
    var q = qEl.value.trim().toLowerCase();
    var cat = catEl.value;
    var chain = chainEl.value;
    var wonly = watchEl.checked;
    var list = rows.filter(function (r) {
      if (wonly && !watch[r.slug]) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var sort = sortEl.value;
    var by = {
      rank: function (a, b) { return a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      growth: function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); },
      age: function (a, b) { return (b.age_days || 0) - (a.age_days || 0); },
      name: function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; },
    }[sort];
    return list.slice().sort(by);
  }

  function renderBoard() {
    var list = visible();
    countEl.textContent = 'Showing ' + list.length + ' of ' + rows.length + ' ranked protocols';
    rowsEl.innerHTML = list.map(function (r) {
      var badge = watch[r.slug]
        ? '<span class="badge watch">Watchlist</span>'
        : '<span class="badge">Early</span>';
      return '<tr data-slug="' + esc(r.slug) + '"' + (selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><strong>' + esc(r.name) + '</strong><br><span style="color:var(--muted);font-size:12px">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 3).join(', ') || '—') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td>' +
        '<td>' + badge + '</td></tr>';
    }).join('');
  }

  function showDetail(slug) {
    var panel = document.getElementById('detail');
    var r = null;
    rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { panel.hidden = true; selected = null; renderBoard(); return; }
    selected = slug;
    var m = r.model;
    var base = Math.round(r.tvl_usd * m.base_multiple);
    panel.hidden = false;
    panel.innerHTML =
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorised') + ' · ' +
      esc(r.chains.join(', ') || 'no chain listed') + ' · tracked since ' + esc(r.listed_at || 'unknown') +
      ' · records no token.</p>' +
      '<div class="kv">' +
      '<div><b>' + money(r.implied_value_usd) + '</b><span>Implied value</span></div>' +
      '<div><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div><b>' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</b><span>7-day TVL change</span></div>' +
      '<div><b>' + age(r.age_days) + '</b><span>Running with no token</span></div>' +
      '</div>' +
      '<h3>How the value is worked out</h3>' +
      '<div class="tablewrap"><table class="modeltable"><thead><tr><th>Step</th><th class="num">Figure</th></tr></thead><tbody>' +
      '<tr><td>TVL × ' + m.base_multiple.toFixed(3) + ' (' + esc(m.multiple_source) + ')</td><td class="num">' + money(base) + '</td></tr>' +
      '<tr><td>Growth: ' + (r.change_7d == null ? 'no 7-day change reported' : r.change_7d.toFixed(1) + '%') + ' → ×' + m.growth_multiplier.toFixed(4) + '</td><td class="num">×' + m.growth_multiplier.toFixed(4) + '</td></tr>' +
      '<tr><td>Maturity: ' + (m.age_days == null ? 'age unknown, counted as 365 days' : m.age_days + ' days') + ' → ×' + m.maturity_multiplier.toFixed(4) + '</td><td class="num">×' + m.maturity_multiplier.toFixed(4) + '</td></tr>' +
      '<tr><td>Chains: ' + r.chains.length + ' → ×' + m.chain_multiplier.toFixed(4) + '</td><td class="num">×' + m.chain_multiplier.toFixed(4) + '</td></tr>' +
      '<tr><td><strong>Implied value</strong></td><td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td></tr>' +
      '</tbody></table></div>' +
      '<h3>Farm plan — six steps</h3>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="hint">The plan is generated from this protocol\u2019s own record — its category, ' +
      'chains, TVL and age — and is the same plan board.json carries for this row.</p>';
    renderBoard();
    window.scrollTo(0, Math.max(0, panel.offsetTop - 12));
  }

  // Already trading view.
  document.getElementById('live-rows').innerHTML = DATA.live.map(function (p) {
    return '<tr>' +
      '<td><strong>' + esc(p.name) + '</strong></td>' +
      '<td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num">' + money(p.mcap_usd) + '</td>' +
      '<td class="num">' + (p.fdv_tvl == null ? '—' : p.fdv_tvl.toFixed(3)) + '</td>' +
      '<td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');

  // Multiples table.
  var multRows = Object.keys(DATA.category_multiples).sort(function (a, b) {
    return DATA.category_multiples[b].multiple - DATA.category_multiples[a].multiple;
  }).map(function (c) {
    var v = DATA.category_multiples[c];
    return '<tr><td>' + esc(c) + '</td><td class="num">' + v.multiple.toFixed(3) + '</td><td class="num">' + v.comps + '</td></tr>';
  }).join('');
  multRows += '<tr><td><strong>All traded protocols (fallback)</strong></td><td class="num"><strong>' +
    DATA.overall_multiple.toFixed(3) + '</strong></td><td class="num">—</td></tr>';
  document.getElementById('mult-rows').innerHTML = multRows;

  // Tabs.
  var tabs = document.querySelectorAll('.tabs button');
  function showTab(name) {
    tabs.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    ['board', 'live', 'method'].forEach(function (n) {
      document.getElementById('tab-' + n).hidden = n !== name;
    });
  }
  tabs.forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });

  // Events. The search box re-renders on keystrokes only: re-rendering on its
  // `change` event would rebuild the table when it loses focus, destroying the
  // row under the mouse in the middle of a click. Selects and the checkbox
  // re-render on `change`, which is the event their own interaction fires.
  qEl.addEventListener('input', renderBoard);
  [catEl, chainEl, watchEl, sortEl].forEach(function (el) {
    el.addEventListener('change', renderBoard);
  });
  rowsEl.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    var slug = tr.getAttribute('data-slug');
    if (window.history.replaceState) window.history.replaceState(null, '', '#detail=' + slug);
    showDetail(slug);
  });

  // Deep links: #detail=<slug>, #cat=<category>, #watchlist.
  function applyHash() {
    var hash = window.location.hash.replace(/^#/, '');
    var params = {};
    hash.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv.length === 2) params[kv[0]] = decodeURIComponent(kv[1]);
    });
    if (params.cat) {
      catEl.value = params.cat;
      if (catEl.value !== params.cat) catEl.value = '';
    }
    if (params.watchlist !== undefined) watchEl.checked = true;
    renderBoard();
    if (params.detail) {
      showDetail(params.detail);
    } else {
      // A hash without a detail view must not leave a stale detail open.
      selected = null;
      document.getElementById('detail').hidden = true;
      renderBoard();
      window.scrollTo(0, 0);
    }
  }
  window.addEventListener('hashchange', applyHash);
  applyHash();
  showTab('board');
})();
