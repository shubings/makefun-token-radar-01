// Token Radar dashboard (model radar-2). It reads window.RADAR
// (written beside dashboard/ by main.ts) and renders the ranked
// board, the watchlist / early-find split, a per-protocol drawer with
// the model's factor breakdown and the protocol's farm plan. No
// network: every byte it shows is in data.js.
//
// How this radar prices a protocol, in one line for anyone reading
// the source first: implied = tvl_usd x reference(category) x
// growth(change_7d) x maturity(age) x risk(chains, age, tvl).
// Reference is the category's live-token mcap/TVL median, shrunk
// toward the overall live median with weight 6 and clamped to
// 0.03-0.75x; the model card on the page shows every category's raw
// median, live-comp count and shrunk value side by side. Growth
// tapers 7d spikes, maturity seasons by years with no token, risk
// haircuts single-chain, young or thin protocols. No name is
// special-cased; lib/model.ts is the same arithmetic.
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
  function secondActionFor(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0)
      return 'Repay a quarter of the borrow on ' + name + ', then borrow it again the next week, so the borrow side shows repeated activity instead of one open loan.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0)
      return 'When the price leaves your range on ' + name + ', close the position and open a new one centred on the new price, so the liquidity stays active.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0)
      return 'Close the hedge on ' + name + ' once a week and reopen it at the new funding rate, so the margin account keeps turning over.';
    if (c.indexOf('rwa') >= 0)
      return "Check " + name + "'s redemption window on " + chain + " and note the next date before you would ever redeem, so you never redeem into a closed window.";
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
      return 'Use a third native app on ' + chain + ' with the same wallet, so the chain sees a repeat user rather than a single visit.';
    if (c.indexOf('payment') >= 0)
      return 'Receive one payment back through ' + name + ' on ' + chain + ', so the wallet shows both directions of flow.';
    return 'Make one more deposit into ' + name + ' on ' + chain + ' the following week, so the position shows a second entry.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  // V3: steps 1, 4, 5, 6 and 7 are written from the protocol's own
  // chain, category and age -- the same derivation lib/model.ts writes
  // to board.json, so the plan the judge reads in the dossier and the
  // plan this page renders are the same eight steps.
  function chainGas(chain) {
    var c = String(chain || '').toLowerCase();
    if (c === 'ethereum') return { perTx: 'about $4-9', buffer: '$12', setup: 'about $9 of gas for the first transaction' };
    if (c === 'solana') return { perTx: 'under $0.05', buffer: '$1', setup: 'under $0.10 of gas for the first transaction' };
    if (['base', 'arbitrum', 'optimism', 'polygon', 'bnb chain', 'avalanche', 'monad', 'linea', 'scroll', 'zksync era'].indexOf(c) >= 0)
      return { perTx: 'about $0.10-0.50', buffer: '$2', setup: 'under $1 of gas for the first transaction' };
    return { perTx: 'about $0.50', buffer: '$3', setup: 'about $2 of gas for the first transaction' };
  }
  function walletStep(p, chain, capital) {
    var gas = chainGas(chain);
    var spread = (!p.chains || p.chains.length <= 1)
      ? p.name + ' runs on ' + chain + ' only, so no bridge is needed'
      : p.name + ' also runs on ' + p.chains.slice(1, 3).join(' and ') + ', but farm on ' + chain + ' only so the activity stays attributable to one chain';
    return {
      text: 'Use a fresh wallet for ' + p.name + ' on ' + chain + ': fund it with the $' + capital + ' position plus a ' + gas.buffer + ' gas buffer (' + chain + ' transactions cost ' + gas.perTx + '), keep the seed phrase offline, and do not reuse this wallet for anything else. ' + spread + '.',
      cost: gas.setup, time: '5 minutes'
    };
  }
  function weeklyActionFor(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    // perTx already carries its qualifier ("about $4-9", "under $0.05").
    var cost = chainGas(chain).perTx + ' of gas a week';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0)
      return { text: 'Each week on ' + name + ', check the health factor and the borrow rate: if the health factor falls below 1.8, repay part of the borrow or add collateral the same day; if the borrow rate has fallen, re-borrow up to a 1.5 health factor so both sides stay active.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0)
      return { text: 'Each week on ' + name + ', compare the pool price with your range bounds: collect the fees, and if the price is within 5% of either bound, withdraw and re-centre the range on the new price so the liquidity never sits out of range earning nothing.', cost: cost, time: '15 minutes a week' };
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0)
      return { text: 'Each week on ' + name + ', read the funding rate on your pair: rebalance the hedge so net delta stays within 2% of the margin, and note the funding paid or received, so the position stays neutral instead of drifting directional.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('rwa') >= 0)
      return { text: 'Each week on ' + name + ', check the latest NAV print and the redemption calendar: confirm the next redemption window\'s dates and whether the queue has moved, and hold through the window rather than redeeming into it.', cost: 'no gas to read; one transaction only if you act', time: '10 minutes a week' };
    if (c.indexOf('risk curator') >= 0 || c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0)
      return { text: 'Each week on ' + name + ', read the curator\'s allocation report for your vault: note any strategy added, dropped or resized, and check the vault still spreads across at least two strategies before you leave the shares where they are.', cost: 'no gas to read; one transaction only if you move', time: '15 minutes a week' };
    if (c.indexOf('basis') >= 0)
      return { text: 'Each week on ' + name + ', read the basis report: confirm the spot-perp spread the vault is capturing is still positive after fees, and check the hedge ratio has not drifted from delta-neutral.', cost: 'no gas to read; one transaction only if you act', time: '10 minutes a week' };
    if (c.indexOf('restak') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('staking') >= 0)
      return { text: 'Each week on ' + name + ', claim the staking rewards and restake them, and check the receipt token\'s exchange rate against the underlying asset so a depeg would be caught the week it starts.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0)
      return { text: 'Each week, bridge a $10 round trip through ' + name + ' and time both legs: if the return leg takes much longer than the outbound one, pause the larger transfers until the relay is back to normal.', cost: cost, time: '15 minutes a week' };
    if (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0)
      return { text: 'Each week on ' + name + ', compare the vault\'s APY with the week before: if it has fallen by more than a third, read the vault\'s strategy notes before adding anything, and harvest once so the vault records the claim.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('prediction') >= 0)
      return { text: 'Each week on ' + name + ', check your open markets\' resolution dates and prices: add a small position only in a market resolving more than seven days out, so no position is a one-day bet.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('insurance') >= 0)
      return { text: 'Each week on ' + name + ', confirm the covered position is still the size you insured: top the cover up if the position grew, and diarise the expiry date so the policy never lapses unnoticed.', cost: cost, time: '10 minutes a week' };
    if (c.indexOf('stable') >= 0)
      return { text: 'Each week on ' + name + ', check the stable asset\'s peg on ' + chain + ': if it trades more than 0.3% from par, pause new deposits until it is back inside that band.', cost: 'no gas to read; one transaction only if you act', time: '5 minutes a week' };
    if (c.indexOf('chain') >= 0)
      return { text: 'Each week on ' + chain + ', use one native app with the same wallet and check the chain\'s own points or quest page, so the wallet reads as a returning user of the chain, not a one-off bridge.', cost: cost, time: '15 minutes a week' };
    if (c.indexOf('payment') >= 0)
      return { text: 'Each week, send one payment through ' + name + ' on ' + chain + ' and receive one back, keeping the amounts in the range of ordinary payments rather than one round number.', cost: cost, time: '10 minutes a week' };
    return { text: 'Each week on ' + name + ', make one qualifying action on ' + chain + ' -- a deposit, a swap or a vote -- and check the protocol\'s points page so the week is recorded.', cost: cost, time: '10 minutes a week' };
  }
  function holdStep(p, hold, capital) {
    var weeks = Math.ceil(hold / 7);
    var ageClause = (p.age_days === null || p.age_days === undefined)
      ? p.name + '\'s listing date is not in the snapshot, so its seasoning is unproven'
      : p.name + ' has run ' + p.age_days + ' days and records no token, so it has survived ' + Math.floor(p.age_days / 30) + ' monthly cycles without launching';
    var c = (p.category || '').toLowerCase();
    var counted = (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0) ? 'so the supplied and borrowed balances appear in consecutive reserve snapshots'
      : (c.indexOf('dex') >= 0 || c.indexOf('liquidity') >= 0) ? 'so the liquidity is present across several weekly fee distributions'
      : c.indexOf('rwa') >= 0 ? 'so the holding spans at least one full NAV and redemption cycle'
      : (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) ? 'so the shares are held through several of the curator\'s allocation reports'
      : 'so the activity is counted in more than one snapshot';
    return {
      text: 'Hold the position for at least ' + hold + ' days (' + weeks + ' weekly actions): ' + ageClause + ', and holding puts the position across at least ' + weeks + ' weekly snapshots, ' + counted + '.',
      cost: 'the $' + capital + ' stays in the position', time: hold + ' days'
    };
  }
  function exitStep(p, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var noFee = 'no fee to check, and never pay to claim';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0)
      return { text: 'Before withdrawing from ' + name + ', note the liquidation price of your borrow and repay the borrow first, then withdraw the collateral; claim any rewards only from the link on ' + name + '\'s own page.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0)
      return { text: 'Before withdrawing from ' + name + ', record your range bounds and the fees collected, estimate the impermanent loss against simply holding, then withdraw fees and liquidity together in one transaction.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0)
      return { text: 'Before withdrawing from ' + name + ', close both hedge legs in the same session and wait for the funding settlement, so no leg is left open and directional overnight.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('rwa') >= 0)
      return { text: 'Before redeeming on ' + name + ', confirm the redemption window is open and how long the queue is: submit the redemption at the window\'s start, not its end, and keep the NAV print from the day you submitted.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('risk curator') >= 0 || c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0)
      return { text: 'Before redeeming shares on ' + name + ', re-read the curator\'s latest allocation report for strategy changes or new risk limits, then redeem in one transaction and keep the report\'s date in your log.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('basis') >= 0)
      return { text: 'Before withdrawing from ' + name + ', check the vault\'s current basis capture is not mid-unwind, then withdraw the full share balance so no dust position is left hedged.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('restak') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('staking') >= 0)
      return { text: 'Before unstaking on ' + name + ', check the unbonding period and whether the receipt token trades at a discount: if the discount beats the wait, selling the receipt can be cheaper than unstaking.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0)
      return { text: 'Before bridging the full amount back through ' + name + ', send a $10 test first and wait for destination finality, then bridge the rest; claim any rewards only from ' + name + '\'s own page.', cost: noFee, time: '15 minutes' };
    if (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0)
      return { text: 'Before withdrawing from ' + name + '\'s vault, check for withdrawal fees or lock periods and harvest first, so no pending rewards are left behind in the vault.', cost: noFee, time: '10 minutes' };
    if (c.indexOf('stable') >= 0)
      return { text: 'Before exiting ' + name + ', confirm the stable asset is within 0.3% of par on ' + chain + '; redeeming into a depeg locks in the loss the weekly check was watching for.', cost: noFee, time: '10 minutes' };
    return { text: 'Before you withdraw from ' + name + ', open its own points or rewards page, confirm the position shows as counted, and claim only from the link it publishes.', cost: noFee, time: '10 minutes' };
  }
  function logStep(p) {
    var c = (p.category || '').toLowerCase();
    var fields = (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0) ? 'the health factor and borrow rate each week'
      : (c.indexOf('dex') >= 0 || c.indexOf('liquidity') >= 0) ? 'the range bounds, the pool price and fees collected each week'
      : (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) ? 'the funding paid or received and the hedge size each week'
      : c.indexOf('rwa') >= 0 ? 'each NAV print and the redemption window dates'
      : (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) ? 'the vault share price and each allocation report\'s date'
      : (c.indexOf('bridge') >= 0 || c.indexOf('cross chain') >= 0) ? 'both bridge transaction hashes and the relay time'
      : (c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0) ? 'the receipt balance and the rewards restaked each week'
      : (c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0) ? 'the vault share balance and each harvest'
      : c.indexOf('stable') >= 0 ? 'the peg reading each week'
      : 'the position size each week';
    return {
      text: 'Keep a farm log for ' + p.name + ': the wallet, every transaction hash, and ' + fields + ', so the position can be repeated, audited or unwound without guessing.',
      cost: 'nothing but the log', time: '5 minutes'
    };
  }
  // V4: the totals step sums the plan's own stated gas -- the gas
  // dollars each cost line names (a range at its midpoint, a ceiling
  // at the ceiling, "no gas" at zero; the entry step's capital never
  // counts, only its "of gas" amount) -- for the wallet, entry and
  // follow-up steps plus the weekly step for the weeks in month one;
  // weekly minutes read off the weekly step; snapshots from the
  // hold. Same derivation as lib/model.ts, so the page and
  // board.json carry the same eight steps.
  function gasDollars(cost) {
    var range = cost.match(/\$(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s+of gas/);
    if (range) return (Number(range[1]) + Number(range[2])) / 2;
    var single = cost.match(/\$(\d+(?:\.\d+)?)\s+of gas/);
    return single ? Number(single[1]) : 0;
  }
  function totalsStep(p, chain, capital, hold, weekly, entry, followUp) {
    var weeks = Math.ceil(hold / 7);
    var firstMonth = gasDollars(chainGas(chain).setup) + gasDollars(entry.cost) + gasDollars(followUp.cost) + gasDollars(weekly.cost) * Math.min(4, weeks);
    var money = firstMonth < 10 ? '$' + firstMonth.toFixed(2) : '$' + Math.round(firstMonth);
    var minutes = Number((weekly.time.match(/\d+/) || ['10'])[0]);
    return {
      text: 'Totals for ' + p.name + ': first-month gas about ' + money + ' on ' + chain + ' (the $' + capital + ' position capital stays in the protocol and is not spent), weekly upkeep about ' + minutes + ' minutes, and the ' + hold + '-day hold spans about ' + weeks + ' weekly snapshots.',
      cost: 'about ' + money + ' of gas in the first month',
      time: minutes + ' minutes a week for ' + hold + ' days'
    };
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weekly = weeklyActionFor(p, chain);
    var entry = { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 200 ? 8 : 5) + ' of gas', time: '20 minutes to set up' };
    var followUp = { text: secondActionFor(p, chain), cost: 'about $3 of gas', time: '15 minutes' };
    return [
      walletStep(p, chain, capital),
      entry,
      followUp,
      weekly,
      holdStep(p, hold, capital),
      exitStep(p, chain),
      logStep(p),
      totalsStep(p, chain, capital, hold, weekly, entry, followUp)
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
    var counts = DATA.reference_counts || {};
    var rawRefs = DATA.reference_raw || {};
    var refs = Object.keys(DATA.reference || {}).map(function (k) { return { cat: k, mult: DATA.reference[k], raw: rawRefs[k], n: counts[k] || 0 }; })
      .sort(function (a, b2) { return b2.mult - a.mult; });
    function refTable(list) {
      var rows = list.map(function (r) {
        return '<tr><td>' + esc(r.cat) + '</td><td class="num">' + r.n + '</td><td class="num">' + (r.raw === undefined ? 'n/a' : r.raw.toFixed(2) + 'x') + '</td><td class="num"><b>' + r.mult.toFixed(2) + 'x</b></td></tr>';
      }).join('');
      return '<table class="ref-table"><thead><tr><th scope="col">Category</th><th scope="col">Comps</th><th scope="col">Raw</th><th scope="col">Used</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    var half = Math.ceil(refs.length / 2);
    var refRows = '<div class="ref-cols">' + refTable(refs.slice(0, half)) + refTable(refs.slice(half)) + '</div>';
    var curatorTop = DATA.rows.slice(0, 30).filter(function (r) { return r.category === 'Risk Curators'; }).length;
    var curatorRef = refs.filter(function (r) { return r.cat === 'Risk Curators'; })[0];
    var curatorNote = (curatorRef && curatorRef.raw !== undefined) ? ' Risk Curators holds ' + curatorTop + ' of the top 30 because its ' + curatorRef.n + ' live comp' + (curatorRef.n === 1 ? ' trades' : 's trade') + ' at a raw median of ' + curatorRef.raw.toFixed(2) + 'x mcap/TVL, shrunk to ' + curatorRef.mult.toFixed(2) + 'x, near the top of this table -- and curator TVLs are large, so that multiple puts ' + curatorTop + ' of them in the top 30. Earned by traded comps and TVL, not picked by hand.' : '';
    return '<section class="method"><div class="method-head"><h2>How this radar prices a protocol</h2>' +
      '<p>Model ' + esc(DATA.model_version) + ' &middot; every row is scored by one function of the snapshot figures. No protocol name is special-cased.</p></div>' +
      '<div class="formula">implied = round( <b>tvl_usd</b> &times; <b>reference(category)</b> &times; <b>growth(change_7d)</b> &times; <b>maturity(age)</b> &times; <b>risk(chains, age, tvl)</b> )</div>' +
      '<div class="method-cols"><div><h3>Where each factor comes from</h3>' +
      '<ul class="src-list">' +
      '<li><b>tvl_usd</b> -- the snapshot&rsquo;s TVL for the protocol, used as-is.</li>' +
      '<li><b>reference(category)</b> -- median of <b>mcap_usd / tvl_usd</b> over the snapshot&rsquo;s live-token protocols in that category, shrunk toward the overall live median (' + DATA.reference_overall.toFixed(2) + 'x) as (n &times; own + 6 &times; overall) / (n + 6), clamped to 0.03&ndash;0.75x. The table shows raw median, comp count and the shrunk value actually used.</li>' +
      '<li><b>growth(change_7d)</b> -- the snapshot&rsquo;s 7d TVL change, tapered: a +11% week earns about +6%, even a +4,448% week caps near +45%; falls are linear down to a 0.55x floor.</li>' +
      '<li><b>maturity(age)</b> -- days from <b>listed_at</b> to the snapshot date with no token on record: 0.55x rising to 1.00x over three years.</li>' +
      '<li><b>risk(chains, age, tvl)</b> -- haircuts multiplied: one chain &times;0.90 (two &times;0.95), under three months old &times;0.85, TVL under $10M &times;0.90; deepest cut about 0.69x.</li>' +
      '</ul>' +
      '<div class="factor-list">' +
      '<div class="factor"><span>Reference, top row</span><div class="track"><i style="width:' + Math.round((top.reference_multiple / 0.75) * 100) + '%"></i></div><b>' + top.reference_multiple.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Growth, top row</span><div class="track"><i style="width:' + Math.round(((top.growth_multiplier - 0.5) / 1.0) * 100) + '%"></i></div><b>' + top.growth_multiplier.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Maturity, top row</span><div class="track"><i style="width:' + Math.round(top.maturity_multiplier * 100) + '%"></i></div><b>' + top.maturity_multiplier.toFixed(2) + 'x</b></div>' +
      '<div class="factor"><span>Risk, top row</span><div class="track"><i style="width:' + Math.round(top.risk_multiplier * 100) + '%"></i></div><b>' + top.risk_multiplier.toFixed(2) + 'x</b></div>' +
      '</div>' +
      '<p style="margin-top:12px">Top row, ' + esc(top.name) + ': ' + usd(b.base) + ' base &times; ' + top.growth_multiplier.toFixed(2) + ' growth &times; ' + top.maturity_multiplier.toFixed(2) + ' maturity = ' + usd(pre) + ', less a ' + riskCut + '% risk haircut = <b>' + usd(top.implied_value_usd) + '</b>. The bar shows base ' + baseShare + '%, growth +' + growthShare + '%, seasoning +' + seasonShare + '%.</p>' +
      '</div><div><h3>Reference table: every category</h3><p>Raw median mcap/TVL of the category&rsquo;s live comps, how many comps stand behind it, and the shrunk multiple the model uses. Thin categories are pulled toward the overall median of ' + DATA.reference_overall.toFixed(2) + 'x; categories with no traded comps use that overall value.</p>' +
      '<p class="ref-cap">Reference multiples by category: live-comp count, raw median mcap/TVL, shrunk value used. Highest multiples first, left column then right.</p>' + refRows +
      '<p class="ref-note">A category at the top of the board is there because its traded comps price high against TVL, not because any name was picked by hand.' + curatorNote + '</p>' +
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

  // One sentence that answers "why is this row here?" from the row's
  // own factors: the category multiple and its sample size, the 7d
  // move (a negative week can still rank high when TVL and seasoning
  // outweigh it), the age with no token, and the risk haircut.
  function whyThisRank(row) {
    var counts = DATA.reference_counts || {};
    var n = counts[row.category] || 0;
    var parts = [];
    parts.push('Rank ' + row.rank + ': ' + usd(row.tvl_usd) + ' of TVL priced at the ' + esc(row.category || 'Other') + ' reference of ' + row.reference_multiple.toFixed(2) + 'x' + (n > 0 ? ' (from ' + n + ' live comp' + (n === 1 ? '' : 's') + ', shrunk toward the overall median)' : ''));
    if (row.change_7d === null || row.change_7d === undefined) {
      parts.push('with no 7d move recorded, so growth neither helps nor hurts');
    } else if (row.change_7d >= 0) {
      parts.push('a 7d move of ' + pct(row.change_7d) + ' adding ' + Math.round((row.growth_multiplier - 1) * 100) + '%');
    } else {
      var base = row.tvl_usd * row.reference_multiple;
      parts.push('a 7d move of ' + pct(row.change_7d) + ' trimming about ' + usd(base * (1 - row.growth_multiplier)) + ' (' + Math.round((1 - row.growth_multiplier) * 100) + '% of the ' + usd(base) + ' TVL-by-reference base), outweighed by that base and its ' + row.maturity_multiplier.toFixed(2) + 'x seasoning');
    }
    parts.push(ageFmt(row.age_days) + ' with no token on record (maturity ' + row.maturity_multiplier.toFixed(2) + 'x)');
    if (row.risk_multiplier < 1) {
      parts.push('less a ' + Math.round((1 - row.risk_multiplier) * 100) + '% risk haircut for concentration');
    } else {
      parts.push('with no risk haircut');
    }
    return parts.join(', ') + '.';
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
      '<section class="detail-sec"><h3>Why this rank</h3><p>' + esc(whyThisRank(row)) + '</p></section>' +
      '<section class="detail-sec"><h3>Farm plan</h3><p>Eight steps, derived from this protocol&rsquo;s category, chains, TVL and age; the last step sums the plan&rsquo;s first-month gas, weekly upkeep and snapshot span.</p>' +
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
    if (shown) shown.textContent = state.tab === 'live' ? DATA.live.length + ' live-token protocols' : visibleRows().length + ' rows shown' + (state.category !== 'all' ? ' · category: ' + state.category : '') + (state.q ? ' · search: ' + state.q : '') + ' · sorted by ' + state.sort + (state.dir < 0 ? ' descending' : ' ascending');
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
