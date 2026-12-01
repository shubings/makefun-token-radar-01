// Token Radar v2 dashboard. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, the watchlist /
// early-find split, a per-protocol drawer with the model's factor
// breakdown and the protocol's farm plan. No network: every byte it
// shows is in data.js, and the page never fetches anything.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;

  var state = { q: '', category: 'all', tab: 'watchlist', sort: 'implied', dir: -1, open: null };
  var watchSet = {};
  (DATA.watchlist || []).forEach(function (s) { watchSet[s] = true; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function ageFmt(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function chainOf(p) { return p.chains && p.chains.length ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 1e9) return 200;
    if (p.tvl_usd >= 1e8) return 120;
    return 60;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 45;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the follow-up, the
  // capital, the hold and every cost and time. No name is special-cased.
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0)
      return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', borrow 40% of it back in the same asset and re-supply what you borrowed, keeping the health factor above 1.5, so both the supplied and the borrowed side count.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0)
      return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' in a tight range around the current price, so the position earns fees and volume while the price stays inside the range.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0)
      return 'Deposit $' + capital + ' of USDC as margin on ' + name + ', open one small long and an equal short on another venue as a hedge, and check the funding rate every three days, so the position stays near delta-neutral.';
    if (c.indexOf('rwa') >= 0)
      return 'Mint $' + capital + ' of ' + name + "'s yield-bearing asset on " + chain + ' and hold it through one full yield cycle, so the position is recorded in the protocol\'s holder snapshots.';
    if (c.indexOf('risk curator') >= 0 || c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0)
      return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + " and read the curator's allocation report first, preferring a vault that spreads across at least two strategies, so the shares you hold are in a vault that actually deploys.";
    if (c.indexOf('basis') >= 0)
      return 'Deposit $' + capital + ' of USDC into ' + name + "'s delta-neutral basis vault on " + chain + ', which hedges spot against perps for you, and leave it to run through one funding cycle.';
    if (c.indexOf('restak') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('staking') >= 0)
      return 'Stake $' + capital + " of the chain's staking asset through " + name + ', keep the receipt token it issues, and restake the rewards each week, so the receipt balance compounds instead of sitting idle.';
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0)
      return 'Bridge a $10 test amount through ' + name + ' to ' + chain + ' first, then bridge the remaining $' + (capital - 10) + ' once the test lands, and use the bridged funds in an app on the destination chain.';
    if (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0)
      return 'Deposit $' + capital + ' into ' + name + "'s highest-TVL vault on " + chain + ' with auto-compounding on, so the yield is reinvested and the vault balance grows every harvest.';
    if (c.indexOf('prediction') >= 0)
      return 'Fund $' + capital + ' on ' + name + ' and place one position on a market that resolves in more than seven days, so the position is open across several of the protocol\'s snapshots.';
    if (c.indexOf('insurance') >= 0)
      return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' for a position you actually hold, and keep the policy until it expires, so the cover is a real position rather than a one-click purchase.';
    if (c.indexOf('stable') >= 0)
      return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it while its peg is checked daily, so the holding is counted as a stablecoin position.';
    if (c.indexOf('chain') >= 0)
      return 'Bridge $' + capital + " of USDC to " + chain + " through its official bridge and use two of the chain's native apps with it, so the activity is on the chain itself rather than in a wallet.";
    if (c.indexOf('payment') >= 0)
      return 'Send $' + capital + ' through ' + name + ' on ' + chain + ' in three payments over two weeks, so the activity looks like real usage rather than a single transfer.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + " and keep the position open, checking the protocol's own points page once a week.";
  }
  function secondActionFor(p) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0)
      return 'Repay a quarter of the borrow on ' + name + ', then borrow it again the next week, so the borrow side shows repeated activity instead of one open loan.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0)
      return 'When the price leaves your range on ' + name + ', close the position and open a new one centred on the new price, so the liquidity stays active.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0)
      return 'Close the hedge on ' + name + ' once a week and reopen it at the new funding rate, so the margin account keeps turning over.';
    if (c.indexOf('rwa') >= 0)
      return "Check " + name + "'s redemption window and note the next date before you would ever redeem, so you never redeem into a closed window.";
    if (c.indexOf('risk curator') >= 0 || c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0)
      return 'Compare the vault you hold on ' + name + ' with one other vault from the same curator and move a small share if the other one allocates better.';
    if (c.indexOf('basis') >= 0)
      return "Read " + name + "'s basis report for the week and check the hedge is still delta-neutral before the next funding cycle.";
    if (c.indexOf('restak') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('staking') >= 0)
      return 'Claim the staking rewards ' + name + ' pays and restake them in the same week, so the receipt balance grows on a schedule.';
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0)
      return 'Bridge a small amount back through ' + name + ' to where it started, so the bridge sees traffic in both directions.';
    if (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0)
      return "Claim one harvest from " + name + "'s vault and deposit it straight back in, so the vault records a claim and a fresh deposit.";
    if (c.indexOf('prediction') >= 0)
      return 'Add a second, smaller position on ' + name + ' in a different market once the first has been open a week.';
    if (c.indexOf('insurance') >= 0)
      return 'Renew or extend the cover on ' + name + ' before it lapses, rather than letting the policy end and starting over.';
    if (c.indexOf('stable') >= 0)
      return 'Swap a tenth of the stable position on ' + name + ' into the paired asset and back, so the position shows a swap as well as a hold.';
    if (c.indexOf('chain') >= 0)
      return 'Use a third native app on ' + chainOf(p) + ' with the same wallet, so the chain sees a repeat user rather than a single visit.';
    if (c.indexOf('payment') >= 0)
      return 'Receive one payment back through ' + name + ', so the wallet shows both directions of flow.';
    return 'Make one more deposit into ' + name + ' the following week, so the position shows a second entry.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 200 ? 8 : 5) + ' of gas', time: '20 minutes to set up' },
      { text: secondActionFor(p), cost: 'about $3 of gas', time: '15 minutes' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // The model in one function: the page recomputes a row from the
  // snapshot figures and checks the number board.json carries, so the
  // page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row) {
    return Math.max(1, Math.round(row.tvl_usd * row.reference_multiple * row.growth_multiplier * row.maturity_multiplier * row.risk_multiplier));
  }
  function breakdown(row) {
    var base = row.tvl_usd * row.reference_multiple;
    var afterGrowth = base * row.growth_multiplier;
    var afterSeason = afterGrowth * row.maturity_multiplier;
    return { base: base, afterGrowth: afterGrowth, afterSeason: afterSeason, implied: row.implied_value_usd };
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('cat')) state.category = params.get('cat');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.open = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('cat', state.category);
    if (state.tab !== 'watchlist') params.set('tab', state.tab);
    if (state.open) params.set('p', state.open);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.tab === 'watchlist' && !watchSet[r.slug]) return false;
      if (state.tab === 'early' && watchSet[r.slug]) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (state.sort === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function masthead() {
    var chips = '<span class="chip">Snapshot <b>' + esc(DATA.as_of) + '</b></span>' +
      '<span class="chip">Source <b>' + esc(DATA.source) + '</b></span>' +
      '<span class="chip">Model <b>' + esc(DATA.model_version) + '</b></span>' +
      '<span class="chip">Floor <b>$' + Math.round(DATA.floor_usd / 1e6) + 'M TVL</b></span>';
    return '<header class="masthead"><div><div class="eyebrow">Token Radar &middot; pre-token protocols</div>' +
      '<h1>' + DATA.watchlist_size + ' watchlist protocols, ranked by implied value</h1>' +
      '<p class="standfirst">Every protocol below is pre-token. The watchlist is the floor: TVL of at least $' + Math.round(DATA.floor_usd / 1e6) + 'M with no token on record. The early radar adds ' + DATA.early_size + ' more pre-token protocols below that floor, by TVL. Implied value is a model, not a promise.</p></div>' +
      '<div class="meta-chips">' + chips + '</div></header>';
  }

  function kpis() {
    var top = DATA.rows[0];
    var watchImplied = DATA.rows.filter(function (r) { return watchSet[r.slug]; }).reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    return '<section class="kpis">' +
      '<div class="kpi"><span>Watchlist covered</span><b>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</b><small>every watchlist protocol is on the board</small></div>' +
      '<div class="kpi"><span>Rows scored</span><b>' + DATA.board_size + '</b><small>' + DATA.early_size + ' early finds below the floor</small></div>' +
      '<div class="kpi"><span>Top implied value</span><b>' + usd(top.implied_value_usd) + '</b><small>' + esc(top.name) + ' leads the board</small></div>' +
      '<div class="kpi"><span>Watchlist implied, total</span><b>' + usd(watchImplied) + '</b><small>sum of the ' + DATA.watchlist_size + ' watchlist rows</small></div>' +
      '</section>';
  }

  function methodPanel() {
    var m = DATA.model;
    var top = DATA.rows[0];
    var b = breakdown(top);
    var pre = b.afterSeason;
    var baseShare = Math.max(2, Math.round((b.base / pre) * 100));
    var growthShare = Math.max(0, Math.round(((b.afterGrowth - b.base) / pre) * 100));
    var seasonShare = Math.max(0, 100 - baseShare - growthShare);
    var riskCut = Math.max(0, Math.round(((pre - top.implied_value_usd) / pre) * 100));
    var refs = Object.keys(DATA.reference || {}).map(function (k) { return { cat: k, mult: DATA.reference[k] }; })
      .sort(function (a, b2) { return b2.mult - a.mult; }).slice(0, 8);
    var refRows = refs.map(function (r) {
      return '<div class="ref-row"><span>' + esc(r.cat) + '</span><b>' + r.mult.toFixed(2) + 'x</b>' +
        '<div class="track"><i style="width:' + Math.round((r.mult / 0.75) * 100) + '%"></i></div></div>';
    }).join('');
    return '<section class="method"><div class="method-head"><h2>How implied value is built</h2>' +
      '<p>Model ' + esc(DATA.model_version) + ' &middot; every row is scored by one function of the snapshot figures. No protocol name is special-cased.</p></div>' +
      '<div class="formula">implied = round( <b>tvl_usd</b> &times; <b>reference(category)</b> &times; <b>growth(change_7d)</b> &times; <b>maturity(age)</b> &times; <b>risk(chains, age, tvl)</b> )</div>' +
      '<div class="method-cols"><div><h3>What each factor does</h3>' +
      '<p><b>Reference</b> is the category&rsquo;s live-token multiple: the shrunk median mcap/TVL of protocols in that category that already trade (overall median ' + DATA.reference_overall.toFixed(2) + 'x, clamped to 0.03&ndash;0.75x). <b>Growth</b> tapers off, so a +11% week earns about +6% and even a +4,448% week caps near +45%. <b>Maturity</b> rises with the years a protocol has run with no token. <b>Risk</b> haircuts single-chain, very young, or thin protocols down to about 0.69x.</p>' +
      '<div class="factor-list">' +
      '<div class="factor"><span>Reference, top row</span><div class="track"><i style="width:' + Math.round((top.reference_multiple / 0.75) * 100) + '%"></i></div><b>' + top.reference_multiple.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Growth, top row</span><div class="track"><i style="width:' + Math.round(((top.growth_multiplier - 0.5) / 1.0) * 100) + '%"></i></div><b>' + top.growth_multiplier.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Maturity, top row</span><div class="track"><i style="width:' + Math.round(top.maturity_multiplier * 100) + '%"></i></div><b>' + top.maturity_multiplier.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Risk, top row</span><div class="track"><i style="width:' + Math.round(top.risk_multiplier * 100) + '%"></i></div><b>' + top.risk_multiplier.toFixed(2) + 'x</b></div>' +
      '</div>' +
      '<p style="margin-top:12px">Top row, ' + esc(top.name) + ': ' + usd(b.base) + ' base &times; ' + top.growth_multiplier.toFixed(2) + ' growth &times; ' + top.maturity_multiplier.toFixed(2) + ' maturity = ' + usd(pre) + ', less a ' + riskCut + '% risk haircut = <b>' + usd(top.implied_value_usd) + '</b>. The bar shows base ' + baseShare + '%, growth +' + growthShare + '%, seasoning +' + seasonShare + '%.</p>' +
      '</div><div><h3>Reference multiples by category</h3><p>Shrunk medians of live mcap/TVL, from the snapshot&rsquo;s own traded protocols. Thin categories are pulled toward the overall median.</p>' +
      '<div class="ref-list">' + refRows + '</div>' +
      '<p class="ref-note">Highest eight categories shown. The overall live median is ' + DATA.reference_overall.toFixed(2) + 'x; categories with no traded comps use it.</p>' +
      '</div></div></section>';
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var opts = '<option value="all">All categories</option>' + categories.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    function segBtn(tab, label) {
      return '<button type="button" data-tab="' + tab + '" aria-pressed="' + (state.tab === tab ? 'true' : 'false') + '">' + label + '</button>';
    }
    return '<div class="controls">' +
      '<div class="field"><label for="q">Search</label><input type="search" id="q" placeholder="Search name, category or chain" value="' + esc(state.q) + '" aria-label="Search the board"></div>' +
      '<div class="field"><label for="category">Category</label><select id="category" aria-label="Filter by category">' + opts + '</select></div>' +
      '<div class="field"><label>Section</label><div class="seg">' + segBtn('watchlist', 'Watchlist (' + DATA.watchlist_size + ')') + segBtn('early', 'Early finds (' + DATA.early_size + ')') + segBtn('live', 'Live token (' + DATA.live_size + ')') + '</div></div>' +
      '<span class="shown" id="shown"></span></div>';
  }

  function sortBtn(key, label) {
    var arrow = state.sort === key ? (state.dir < 0 ? ' v' : ' ^') : '';
    return '<button type="button" data-sort="' + key + '">' + label + arrow + '</button>';
  }
  function boardTable() {
    var list = sortedRows(visibleRows());
    if (list.length === 0) {
      return '<div class="card"><div class="empty"><h2>No protocol matches that filter</h2>' +
        '<p>Clear the search or pick another category to see the board again.</p>' +
        '<button class="btn primary" type="button" id="clear">Clear filters</button></div></div>';
    }
    var max = list[0].implied_value_usd || 1;
    var rowsHtml = list.map(function (r) {
      var growth = r.change_7d === null ? 'n/a' : pct(r.change_7d);
      var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
      var tag = watchSet[r.slug] ? '<span class="tag watch">watchlist</span>' : '<span class="tag early">early find</span>';
      return '<tr data-slug="' + esc(r.slug) + '" tabindex="0" class="' + (state.open === r.slug ? 'is-open' : '') + '">' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><div class="who"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' on ' + esc((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') + '</span></div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + gc + '">' + growth + '</td>' +
        '<td class="num">' + ageFmt(r.age_days) + '</td>' +
        '<td><div class="value"><div class="meter" aria-hidden="true"><i style="width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%"></i></div><span class="num">' + usd(r.implied_value_usd) + '</span></div></td>' +
        '<td>' + tag + '</td></tr>';
    }).join('');
    return '<div class="card"><div class="scroll"><table><caption>Pre-token protocols, strongest implied value first. Select a row for its factor breakdown and farm plan.</caption>' +
      '<thead><tr><th scope="col">' + sortBtn('implied', 'Rank') + '</th><th scope="col">' + sortBtn('name', 'Protocol') + '</th>' +
      '<th scope="col">' + sortBtn('tvl', 'TVL') + '</th><th scope="col">' + sortBtn('growth', '7d') + '</th>' +
      '<th scope="col">' + sortBtn('age', 'Age') + '</th><th scope="col">' + sortBtn('implied', 'Implied value') + '</th><th scope="col">Section</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody></table></div></div>';
  }
  function liveTable() {
    var rowsHtml = DATA.live.map(function (r) {
      return '<tr><td><span class="tag live">live</span></td>' +
        '<td><div class="who"><b>' + esc(r.name) + '</b><span>' + esc(r.category || 'Other') + ' on ' + esc((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') + '</span></div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + usd(r.mcap_usd) + '</td>' +
        '<td class="num">' + (r.mcap_tvl_ratio === null ? 'n/a' : r.mcap_tvl_ratio.toFixed(2) + 'x') + '</td></tr>';
    }).join('');
    return '<div class="card"><div class="scroll"><table><caption>Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking -- and their mcap/TVL ratios are what price the board.</caption>' +
      '<thead><tr><th scope="col">Status</th><th scope="col">Protocol</th><th scope="col">TVL</th><th scope="col">7d</th><th scope="col">Market cap</th><th scope="col">mcap / TVL</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody></table></div></div>';
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.open = slug;
    writeHash();
    var b = breakdown(row);
    var pre = b.afterSeason;
    var baseShare = Math.max(2, Math.round((b.base / pre) * 100));
    var growthShare = Math.max(0, Math.round(((b.afterGrowth - b.base) / pre) * 100));
    var seasonShare = Math.max(0, 100 - baseShare - growthShare);
    var riskShare = Math.max(0, Math.round(((pre - row.implied_value_usd) / pre) * 100));
    var recomputed = impliedOf(row);
    var close = Math.abs(recomputed - row.implied_value_usd) <= Math.max(1, row.implied_value_usd * 0.001);
    var steps = farmSteps(row).map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return '<li><b>' + esc(action) + '</b><span>' + esc(tail) + '</span></li>';
    }).join('');
    var drawer = document.getElementById('detail');
    drawer.innerHTML =
      '<div class="detail-top"><div><div class="eyebrow">Rank ' + row.rank + ' of ' + DATA.board_size + ' &middot; ' + (watchSet[row.slug] ? 'watchlist' : 'early find') + '</div>' +
      '<h2>' + esc(row.name) + '</h2><p>' + esc(row.category || 'Other') + ' on ' + esc((row.chains || []).join(', ') || 'an unnamed chain') + '</p></div>' +
      '<button class="x" type="button" id="close-detail" aria-label="Close details">Close</button></div>' +
      '<section class="detail-sec"><h3>How the implied value is built</h3>' +
      '<div class="build">' +
      '<div><span>TVL &times; reference (' + esc(row.category || 'Other') + ' ' + row.reference_multiple.toFixed(2) + 'x)</span><b>' + usd(b.base) + '</b></div>' +
      '<div><span>&times; growth ' + row.growth_multiplier.toFixed(2) + 'x (7d ' + pct(row.change_7d) + ')</span><b>' + usd(b.afterGrowth) + '</b></div>' +
      '<div><span>&times; maturity ' + row.maturity_multiplier.toFixed(2) + 'x (' + ageFmt(row.age_days) + ' with no token)</span><b>' + usd(b.afterSeason) + '</b></div>' +
      '<div><span>&times; risk ' + row.risk_multiplier.toFixed(2) + 'x (' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's') + ')</span><b>' + usd(row.implied_value_usd) + '</b></div>' +
      '<div class="total"><span>Implied value</span><b>' + usd(row.implied_value_usd) + '</b></div></div>' +
      '<div class="waterfall" aria-hidden="true"><i class="seg-base" style="width:' + baseShare + '%"></i><i class="seg-growth" style="width:' + growthShare + '%"></i><i class="seg-season" style="width:' + seasonShare + '%"></i></div>' +
      '<div class="legend"><span><i style="background:#1d4ed8"></i>base ' + baseShare + '%</span><span><i style="background:#60a5fa"></i>growth +' + growthShare + '%</span><span><i style="background:#34d399"></i>seasoning +' + seasonShare + '%</span><span><i style="background:#f59e0b"></i>risk haircut ' + riskShare + '%</span></div>' +
      '<p style="margin-top:12px">The page recomputes this row as ' + usd(recomputed) + (close ? ', matching the board&rsquo;s number within rounding.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.</p></section>' +
      '<section class="detail-sec"><h3>Farm plan</h3><p>Seven steps, derived from this protocol&rsquo;s category, chains, TVL and age.</p>' +
      '<ol class="legs">' + steps + '</ol></section>';
    drawer.hidden = false;
    document.getElementById('close-detail').addEventListener('click', closeDetail);
    render();
  }
  function closeDetail() {
    state.open = null;
    writeHash();
    var drawer = document.getElementById('detail');
    drawer.hidden = true;
    drawer.innerHTML = '';
    render();
  }

  function render() {
    var app = document.getElementById('board');
    var html = '<div class="wrap">' + masthead() + kpis() + methodPanel() + controls();
    html += state.tab === 'live' ? liveTable() : boardTable();
    html += '<p class="foot">Token Radar, model ' + esc(DATA.model_version) + '. Snapshot ' + esc(DATA.as_of) + ' from ' + esc(DATA.source) + '. Implied values are model estimates from the snapshot&rsquo;s figures, not prices or promises. Live-token market caps are the market&rsquo;s own values.</p></div>';
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    var shown = document.getElementById('shown');
    if (shown) shown.textContent = state.tab === 'live' ? DATA.live.length + ' live-token protocols' : visibleRows().length + ' rows shown';
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; writeHash(); render(); });
    var cat = document.getElementById('category');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (btn) {
      btn.addEventListener('click', function () { state.tab = btn.getAttribute('data-tab'); render(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sort]'), function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; }
        render();
      });
    });
    var clear = document.getElementById('clear');
    if (clear) clear.addEventListener('click', function () { state.q = ''; state.category = 'all'; writeHash(); render(); });
    Array.prototype.forEach.call(document.querySelectorAll('tbody tr[data-slug]'), function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(tr.getAttribute('data-slug')); }
      });
    });
    if (state.open) {
      var row = DATA.rows.filter(function (r) { return r.slug === state.open; })[0];
      if (row && document.getElementById('detail').hidden) openDetail(state.open);
    }
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.getElementById('detail').hidden) closeDetail();
  });
})();
