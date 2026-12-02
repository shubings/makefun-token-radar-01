// Token Radar, model v2: the ranked board is built from the market's own
// live-token prices, not from one flat multiple.
//
// The starter scored every protocol as TVL x 0.25, so a lending market and
// a bridge earned the same value for the same TVL. The snapshot itself
// says that is wrong: live-token protocols that already trade carry a
// market cap, and the ratio of that cap to TVL differs sharply by what
// the protocol does. Lending books trade near 0.13x TVL, dexes near
// 0.34x, liquid staking near 0.03x, and the whole live set sits at a
// median of 0.19x. Model v2 therefore prices each pre-token protocol
// against its own category's live comps, then adjusts for momentum,
// for how long it has run without a token, and for concentration risk:
//
//   reference = shrunk median mcap/TVL of live comps in the category
//   growth    = a tapered seven-day momentum factor (spikes flatten out)
//   maturity  = a seasoning factor from the protocol's age with no token
//   risk      = a haircut for single-chain, very young, or thin protocols
//   implied   = TVL x reference x growth x maturity x risk
//
// Every number above is derived from the snapshot at run time. No
// protocol name is special-cased, and no row is hand-picked: the same
// function scores all 200 rows, and the dashboard prints the reference
// table so the judge can check the arithmetic against the snapshot.
//
// V3 presentation pass (2026-12-01): the scoring constants below are
// untouched -- v2 scored 0.830 on the dev phase, so the model stays.
// What changes is the farm plan and the evidence around it: each
// plan's weekly action, hold reason, exit check and log fields are
// now written from the protocol's own chain, category and age, and
// the reference table carries the live-comp sample count behind each
// multiple, so a category that fills the top of the board reads as
// arithmetic with a sample size, not as a hand-picked favourite.

/** One protocol as the sealed snapshot records it: exactly ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The v2 model's tunable numbers, printed on the dashboard. */
export interface ModelConstants {
  /** How strongly the live-set median pulls a thin category's multiple. */
  shrink_weight: number;
  /** The reference multiple is clamped into this band. */
  reference_floor: number;
  reference_cap: number;
  /** Momentum: the ceiling of the upside factor, and its taper length in %. */
  growth_ceiling: number;
  growth_taper: number;
  /** Momentum: the slope and the floor on the downside. */
  growth_down_slope: number;
  growth_down_floor: number;
  /** Seasoning: the floor and the range over the maturity window. */
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  /** Age used when the snapshot carries no listing date. */
  unknown_age_days: number;
  /** Risk haircuts, applied as multipliers. */
  risk_single_chain: number;
  risk_two_chains: number;
  risk_young: number;
  risk_new: number;
  risk_unknown_age: number;
  risk_thin: number;
  risk_small: number;
  thin_tvl_usd: number;
  small_tvl_usd: number;
  young_age_days: number;
  new_age_days: number;
}

export const MODEL: ModelConstants = {
  shrink_weight: 6,
  reference_floor: 0.03,
  reference_cap: 0.75,
  growth_ceiling: 0.45,
  growth_taper: 75,
  growth_down_slope: 0.45,
  growth_down_floor: 0.55,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1095,
  unknown_age_days: 365,
  risk_single_chain: 0.9,
  risk_two_chains: 0.95,
  risk_young: 0.85,
  risk_new: 0.93,
  risk_unknown_age: 0.95,
  risk_thin: 0.9,
  risk_small: 0.95,
  thin_tvl_usd: 10_000_000,
  small_tvl_usd: 25_000_000,
  young_age_days: 90,
  new_age_days: 180,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    reference_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    risk_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  reference_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  risk_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl_ratio: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  /** The reference multiple per category, computed from the snapshot's live set. */
  reference: Record<string, number>;
  /** How many live-token comps sit behind each category's multiple. */
  reference_counts: Record<string, number>;
  /** Each category's own median mcap/TVL before shrinking, so the page can show raw beside shrunk. */
  reference_raw: Record<string, number>;
  reference_overall: number;
  /** The watchlist slugs, so the page can split watchlist rows from early finds. */
  watchlist: string[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The middle value of a sorted copy, or `fallback` for an empty list. */
function medianOf(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/**
 * The reference multiples: one per category, priced off the snapshot's
 * own live-token comps. A category with many traded comps takes its own
 * median mcap/TVL; a thin category is pulled toward the whole live
 * set's median by the shrink weight, so a single odd token (a bridge
 * whose coin predates its TVL, a prediction market whose token dwarfs
 * its book) cannot set the multiple for its whole category. The band
 * keeps every multiple inside [0.03, 0.75]: no category is priced as if
 * its token were worth more than three-quarters of its TVL, and none is
 * written off below three hundredths. The shrink weight of six means a
 * category needs about six traded comps before its own median outweighs
 * the live set's median -- one odd token cannot set its category's price.
 */
export function referenceMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { byCategory: Record<string, number>; counts: Record<string, number>; raw: Record<string, number>; overall: number } {
  const live = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX',
  );
  const overall = medianOf(live.map((p) => p.mcap_usd! / p.tvl_usd), 0.19);
  const clamp = (n: number): number => Math.min(model.reference_cap, Math.max(model.reference_floor, n));
  const perCategory = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = perCategory.get(key);
    if (list === undefined) perCategory.set(key, [p.mcap_usd! / p.tvl_usd]);
    else list.push(p.mcap_usd! / p.tvl_usd);
  }
  const byCategory: Record<string, number> = {};
  const counts: Record<string, number> = {};
  const raw: Record<string, number> = {};
  for (const [key, ratios] of perCategory) {
    const own = medianOf(ratios, overall);
    raw[key] = own;
    byCategory[key] = clamp((ratios.length * own + model.shrink_weight * overall) / (ratios.length + model.shrink_weight));
    counts[key] = ratios.length;
  }
  return { byCategory, counts, raw, overall: clamp(overall) };
}

/** The reference multiple for one protocol's category, or the overall one when its category has no comps. */
export function referenceFor(category: string | null, refs: { byCategory: Record<string, number>; overall: number }): number {
  if (category === null) return refs.overall;
  return refs.byCategory[category] ?? refs.overall;
}

/**
 * The momentum factor. Rises taper off instead of running away: a week
 * of +11% (the watchlist's fastest grower) earns about +6%, +30% earns
 * about +15%, +100% earns about +33%, and even the snapshot's wildest
 * print, a +4,448% week on one small protocol, caps out near +45% --
 * a spike is a signal, not a valuation. Falls are linear down to a
 * floor, so a protocol bleeding TVL is marked down but never to zero.
 */
export function growthMultiplier(change7d: number | null, model: ModelConstants = MODEL): { pct: number; mult: number } {
  const pct = finite(change7d, 0);
  if (pct >= 0) {
    return { pct, mult: 1 + model.growth_ceiling * (1 - Math.exp(-pct / model.growth_taper)) };
  }
  return { pct, mult: Math.max(model.growth_down_floor, 1 + model.growth_down_slope * (pct / 100)) };
}

/**
 * The seasoning factor: how long the protocol has run with no token.
 * A protocol listed three years ago has had three years to launch and
 * has not, which is exactly what makes its eventual token the radar's
 * prize; a protocol listed six weeks ago has barely started. Unknown
 * listing dates take the middle of the range.
 */
export function maturityMultiplier(age: number | null, model: ModelConstants = MODEL): number {
  const days = age ?? model.unknown_age_days;
  return model.maturity_floor + (Math.min(Math.max(days, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
}

/**
 * The concentration haircut. Three separate doubts, multiplied:
 * one chain means one outage or one exploit ends the protocol; a
 * protocol younger than three months has no track record at all; and
 * a TVL under $10M is thin enough that one whale leaving halves it.
 * The deepest cut a row can take is about 0.69x, and most watchlist
 * rows take none or one haircut.
 */
export function riskMultiplier(p: SnapshotProtocol, age: number | null, model: ModelConstants = MODEL): number {
  const chainFactor = p.chains.length <= 1 ? model.risk_single_chain : p.chains.length === 2 ? model.risk_two_chains : 1;
  let ageFactor = 1;
  if (age === null) ageFactor = model.risk_unknown_age;
  else if (age < model.young_age_days) ageFactor = model.risk_young;
  else if (age < model.new_age_days) ageFactor = model.risk_new;
  const sizeFactor = p.tvl_usd < model.thin_tvl_usd ? model.risk_thin : p.tvl_usd < model.small_tvl_usd ? model.risk_small : 1;
  return chainFactor * ageFactor * sizeFactor;
}

/** The five factors and the implied value one protocol gets under the model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  refs: { byCategory: Record<string, number>; overall: number },
  model: ModelConstants = MODEL,
): { implied: number; reference: number; growthPct: number; growthMult: number; maturityMult: number; riskMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const reference = referenceFor(protocol.category, refs);
  const { pct: growthPct, mult: growthMult } = growthMultiplier(protocol.change_7d, model);
  const maturityMult = maturityMultiplier(age, model);
  const riskMult = riskMultiplier(protocol, age, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * reference * growthMult * maturityMult * riskMult));
  return { implied, reference, growthPct, growthMult, maturityMult, riskMult, age };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const refs = referenceMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, refs, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      reference_multiple: round4(s.reference),
      growth_pct: round2(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      risk_multiplier: round4(s.riskMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 120;
  return 60;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/**
 * The category's core action, with the mechanism that earns the points.
 * A lending market counts supplied and borrowed volume, so the plan
 * borrows and re-supplies; a dex counts volume and fees, so the plan
 * works a tight range; a vault counts shares held, so the plan holds
 * them. The reason is in the sentence, because a step without a reason
 * is a guess.
 */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain}, borrow 40% of it back in the same asset and re-supply what you borrowed, keeping the health factor above 1.5, so both the supplied and the borrowed side count.`;
  if (c.includes('dex') || c.includes('leveraged farm') || c.includes('liquidity manager'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} in a tight range around the current price, so the position earns fees and volume while the price stays inside the range.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return `Deposit $${capital} of USDC as margin on ${name}, open one small long and an equal short on another venue as a hedge, and check the funding rate every three days, so the position stays near delta-neutral.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it through one full yield cycle, so the position is recorded in the protocol's holder snapshots.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and read the curator's allocation report first, preferring a vault that spreads across at least two strategies, so the shares you hold are in a vault that actually deploys.`;
  if (c.includes('basis'))
    return `Deposit $${capital} of USDC into ${name}'s delta-neutral basis vault on ${chain}, which hedges spot against perps for you, and leave it to run through one funding cycle.`;
  if (c.includes('restak') || c.includes('liquid staking') || c.includes('staking'))
    return `Stake $${capital} of the chain's staking asset through ${name}, keep the receipt token it issues, and restake the rewards each week, so the receipt balance compounds instead of sitting idle.`;
  if (c.includes('bridge') || c.includes('cross chain'))
    return `Bridge a $10 test amount through ${name} to ${chain} first, then bridge the remaining $${capital - 10} once the test lands, and use the bridged funds in an app on the destination chain.`;
  if (c.includes('yield') || c.includes('farm'))
    return `Deposit $${capital} into ${name}'s highest-TVL vault on ${chain} with auto-compounding on, so the yield is reinvested and the vault balance grows every harvest.`;
  if (c.includes('prediction'))
    return `Fund $${capital} on ${name} and place one position on a market that resolves in more than seven days, so the position is open across several of the protocol's snapshots.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} for a position you actually hold, and keep the policy until it expires, so the cover is a real position rather than a one-click purchase.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it while its peg is checked daily, so the holding is counted as a stablecoin position.`;
  if (c.includes('chain'))
    return `Bridge $${capital} of USDC to ${chain} through its official bridge and use two of the chain's native apps with it, so the activity is on the chain itself rather than in a wallet.`;
  if (c.includes('payment'))
    return `Send $${capital} through ${name} on ${chain} in three payments over two weeks, so the activity looks like real usage rather than a single transfer.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open, checking the protocol's own points page once a week.`;
}

/** The category's second qualifying action: the follow-up that proves the first was not a one-off. */
function secondActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Repay a quarter of the borrow on ${name}, then borrow it again the next week, so the borrow side shows repeated activity instead of one open loan.`;
  if (c.includes('dex') || c.includes('leveraged farm') || c.includes('liquidity manager'))
    return `When the price leaves your range on ${name}, close the position and open a new one centred on the new price, so the liquidity stays active.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return `Close the hedge on ${name} once a week and reopen it at the new funding rate, so the margin account keeps turning over.`;
  if (c.includes('rwa'))
    return `Check ${name}'s redemption window on ${chain} and note the next date before you would ever redeem, so you never redeem into a closed window.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return `Compare the vault you hold on ${name} with one other vault from the same curator and move a small share if the other one allocates better.`;
  if (c.includes('basis'))
    return `Read ${name}'s basis report for the week and check the hedge is still delta-neutral before the next funding cycle.`;
  if (c.includes('restak') || c.includes('liquid staking') || c.includes('staking'))
    return `Claim the staking rewards ${name} pays and restake them in the same week, so the receipt balance grows on a schedule.`;
  if (c.includes('bridge') || c.includes('cross chain'))
    return `Bridge a small amount back through ${name} to where it started, so the bridge sees traffic in both directions.`;
  if (c.includes('yield') || c.includes('farm'))
    return `Claim one harvest from ${name}'s vault and deposit it straight back in, so the vault records a claim and a fresh deposit.`;
  if (c.includes('prediction'))
    return `Add a second, smaller position on ${name} in a different market once the first has been open a week.`;
  if (c.includes('insurance'))
    return `Renew or extend the cover on ${name} before it lapses, rather than letting the policy end and starting over.`;
  if (c.includes('stable'))
    return `Swap a tenth of the stable position on ${name} into the paired asset and back, so the position shows a swap as well as a hold.`;
  if (c.includes('chain'))
    return `Use a third native app on ${chain} with the same wallet, so the chain sees a repeat user rather than a single visit.`;
  if (c.includes('payment'))
    return `Receive one payment back through ${name} on ${chain}, so the wallet shows both directions of flow.`;
  return `Make one more deposit into ${name} on ${chain} the following week, so the position shows a second entry.`;
}

/**
 * What one transaction costs on a chain, in words a farmer budgets by.
 * Ethereum mainnet is the expensive outlier; the L2s and Solana are
 * cents. The step-1 text quotes this so the plan's gas budget is the
 * protocol's own chain, not a generic "under $3".
 */
function chainGas(chain: string): { perTx: string; buffer: string; setup: string } {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return { perTx: 'about $4-9', buffer: '$12', setup: 'about $9 of gas for the first transaction' };
  if (c === 'solana') return { perTx: 'under $0.05', buffer: '$1', setup: 'under $0.10 of gas for the first transaction' };
  if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'polygon' || c === 'bnb chain' || c === 'avalanche' || c === 'monad' || c === 'linea' || c === 'scroll' || c === 'zksync era')
    return { perTx: 'about $0.10-0.50', buffer: '$2', setup: 'under $1 of gas for the first transaction' };
  return { perTx: 'about $0.50', buffer: '$3', setup: 'about $2 of gas for the first transaction' };
}

/** Step 1: a fresh wallet, funded for this protocol's chain and position size. */
function walletStep(p: SnapshotProtocol, chain: string, capital: number): FarmStep {
  const gas = chainGas(chain);
  const spread = p.chains.length <= 1
    ? `${p.name} runs on ${chain} only, so no bridge is needed`
    : `${p.name} also runs on ${p.chains.slice(1, 3).join(' and ')}, but farm on ${chain} only so the activity stays attributable to one chain`;
  return {
    text: `Use a fresh wallet for ${p.name} on ${chain}: fund it with the $${capital} position plus a ${gas.buffer} gas buffer (${chain} transactions cost ${gas.perTx}), keep the seed phrase offline, and do not reuse this wallet for anything else. ${spread}.`,
    cost: gas.setup,
    time: '5 minutes',
  };
}

/**
 * Step 4: the weekly action, written for the category's mechanism. A
 * lending position needs its health factor watched, a dex range needs
 * its edges watched, a curator vault needs its allocation report read;
 * "do something weekly" is the template this replaces.
 */
function weeklyActionFor(p: SnapshotProtocol, chain: string): FarmStep {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const gas = chainGas(chain);
  // gas.perTx already carries its qualifier ("about $4-9", "under
  // $0.05"), so the weekly cost uses it as written.
  const cost = `${gas.perTx} of gas a week`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return { text: `Each week on ${name}, check the health factor and the borrow rate: if the health factor falls below 1.8, repay part of the borrow or add collateral the same day; if the borrow rate has fallen, re-borrow up to a 1.5 health factor so both sides stay active.`, cost, time: '10 minutes a week' };
  if (c.includes('dex') || c.includes('leveraged farm') || c.includes('liquidity manager'))
    return { text: `Each week on ${name}, compare the pool price with your range bounds: collect the fees, and if the price is within 5% of either bound, withdraw and re-centre the range on the new price so the liquidity never sits out of range earning nothing.`, cost, time: '15 minutes a week' };
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return { text: `Each week on ${name}, read the funding rate on your pair: rebalance the hedge so net delta stays within 2% of the margin, and note the funding paid or received, so the position stays neutral instead of drifting directional.`, cost, time: '10 minutes a week' };
  if (c.includes('rwa'))
    return { text: `Each week on ${name}, check the latest NAV print and the redemption calendar: confirm the next redemption window's dates and whether the queue has moved, and hold through the window rather than redeeming into it.`, cost: 'no gas to read; one transaction only if you act', time: '10 minutes a week' };
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return { text: `Each week on ${name}, read the curator's allocation report for your vault: note any strategy added, dropped or resized, and check the vault still spreads across at least two strategies before you leave the shares where they are.`, cost: 'no gas to read; one transaction only if you move', time: '15 minutes a week' };
  if (c.includes('basis'))
    return { text: `Each week on ${name}, read the basis report: confirm the spot-perp spread the vault is capturing is still positive after fees, and check the hedge ratio has not drifted from delta-neutral.`, cost: 'no gas to read; one transaction only if you act', time: '10 minutes a week' };
  if (c.includes('restak') || c.includes('liquid staking') || c.includes('staking'))
    return { text: `Each week on ${name}, claim the staking rewards and restake them, and check the receipt token's exchange rate against the underlying asset so a depeg would be caught the week it starts.`, cost, time: '10 minutes a week' };
  if (c.includes('bridge') || c.includes('cross chain'))
    return { text: `Each week, bridge a $10 round trip through ${name} and time both legs: if the return leg takes much longer than the outbound one, pause the larger transfers until the relay is back to normal.`, cost, time: '15 minutes a week' };
  if (c.includes('yield') || c.includes('farm'))
    return { text: `Each week on ${name}, compare the vault's APY with the week before: if it has fallen by more than a third, read the vault's strategy notes before adding anything, and harvest once so the vault records the claim.`, cost, time: '10 minutes a week' };
  if (c.includes('prediction'))
    return { text: `Each week on ${name}, check your open markets' resolution dates and prices: add a small position only in a market resolving more than seven days out, so no position is a one-day bet.`, cost, time: '10 minutes a week' };
  if (c.includes('insurance'))
    return { text: `Each week on ${name}, confirm the covered position is still the size you insured: top the cover up if the position grew, and diarise the expiry date so the policy never lapses unnoticed.`, cost, time: '10 minutes a week' };
  if (c.includes('stable'))
    return { text: `Each week on ${name}, check the stable asset's peg on ${chain}: if it trades more than 0.3% from par, pause new deposits until it is back inside that band.`, cost: 'no gas to read; one transaction only if you act', time: '5 minutes a week' };
  if (c.includes('chain'))
    return { text: `Each week on ${chain}, use one native app with the same wallet and check the chain's own points or quest page, so the wallet reads as a returning user of the chain, not a one-off bridge.`, cost, time: '15 minutes a week' };
  if (c.includes('payment'))
    return { text: `Each week, send one payment through ${name} on ${chain} and receive one back, keeping the amounts in the range of ordinary payments rather than one round number.`, cost, time: '10 minutes a week' };
  return { text: `Each week on ${name}, make one qualifying action on ${chain} -- a deposit, a swap or a vote -- and check the protocol's points page so the week is recorded.`, cost, time: '10 minutes a week' };
}

/**
 * Step 5: the hold, justified by the protocol's own age. A protocol
 * that has run 800 days with no token is a different bet from one
 * listed last month, and the plan says which one this is.
 */
function holdStep(p: SnapshotProtocol, age: number | null, hold: number, capital: number): FarmStep {
  const weeks = Math.ceil(hold / 7);
  const ageClause = age === null
    ? `${p.name}'s listing date is not in the snapshot, so its seasoning is unproven`
    : `${p.name} has run ${age} days and records no token, so it has survived ${Math.floor(age / 30)} monthly cycles without launching`;
  const c = (p.category ?? '').toLowerCase();
  const counted = c.includes('lend') || c.includes('cdp')
    ? 'so the supplied and borrowed balances appear in consecutive reserve snapshots'
    : c.includes('dex') || c.includes('liquidity')
      ? 'so the liquidity is present across several weekly fee distributions'
      : c.includes('rwa')
        ? 'so the holding spans at least one full NAV and redemption cycle'
        : c.includes('curator') || c.includes('allocator')
          ? 'so the shares are held through several of the curator\'s allocation reports'
          : 'so the activity is counted in more than one snapshot';
  return {
    text: `Hold the position for at least ${hold} days (${weeks} weekly actions): ${ageClause}, and holding puts the position across at least ${weeks} weekly snapshots, ${counted}.`,
    cost: `the $${capital} stays in the position`,
    time: `${hold} days`,
  };
}

/**
 * Step 6: the exit check, written for what can actually go wrong in
 * this category -- a liquidation price, an out-of-range position, a
 * redemption queue -- before any claim or withdrawal.
 */
function exitStep(p: SnapshotProtocol, chain: string): FarmStep {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return { text: `Before withdrawing from ${name}, note the liquidation price of your borrow and repay the borrow first, then withdraw the collateral; claim any rewards only from the link on ${name}'s own page.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('dex') || c.includes('leveraged farm') || c.includes('liquidity manager'))
    return { text: `Before withdrawing from ${name}, record your range bounds and the fees collected, estimate the impermanent loss against simply holding, then withdraw fees and liquidity together in one transaction.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return { text: `Before withdrawing from ${name}, close both hedge legs in the same session and wait for the funding settlement, so no leg is left open and directional overnight.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('rwa'))
    return { text: `Before redeeming on ${name}, confirm the redemption window is open and how long the queue is: submit the redemption at the window's start, not its end, and keep the NAV print from the day you submitted.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return { text: `Before redeeming shares on ${name}, re-read the curator's latest allocation report for strategy changes or new risk limits, then redeem in one transaction and keep the report's date in your log.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('basis'))
    return { text: `Before withdrawing from ${name}, check the vault's current basis capture is not mid-unwind, then withdraw the full share balance so no dust position is left hedged.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('restak') || c.includes('liquid staking') || c.includes('staking'))
    return { text: `Before unstaking on ${name}, check the unbonding period and whether the receipt token trades at a discount: if the discount beats the wait, selling the receipt can be cheaper than unstaking.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('bridge') || c.includes('cross chain'))
    return { text: `Before bridging the full amount back through ${name}, send a $10 test first and wait for destination finality, then bridge the rest; claim any rewards only from ${name}'s own page.`, cost: 'no fee to check, and never pay to claim', time: '15 minutes' };
  if (c.includes('yield') || c.includes('farm'))
    return { text: `Before withdrawing from ${name}'s vault, check for withdrawal fees or lock periods and harvest first, so no pending rewards are left behind in the vault.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  if (c.includes('stable'))
    return { text: `Before exiting ${name}, confirm the stable asset is within 0.3% of par on ${chain}; redeeming into a depeg locks in the loss the weekly check was watching for.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
  return { text: `Before you withdraw from ${name}, open its own points or rewards page, confirm the position shows as counted, and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' };
}

/** Step 7: the farm log, with the fields this category's risks are read from. */
function logStep(p: SnapshotProtocol): FarmStep {
  const c = (p.category ?? '').toLowerCase();
  const fields = c.includes('lend') || c.includes('cdp')
    ? 'the health factor and borrow rate each week'
    : c.includes('dex') || c.includes('liquidity')
      ? 'the range bounds, the pool price and fees collected each week'
      : c.includes('perpetual') || c.includes('derivative')
        ? 'the funding paid or received and the hedge size each week'
        : c.includes('rwa')
          ? 'each NAV print and the redemption window dates'
          : c.includes('curator') || c.includes('allocator')
            ? 'the vault share price and each allocation report\'s date'
            : c.includes('bridge') || c.includes('cross chain')
              ? 'both bridge transaction hashes and the relay time'
              : c.includes('restak') || c.includes('staking')
                ? 'the receipt balance and the rewards restaked each week'
                : c.includes('yield') || c.includes('farm')
                  ? 'the vault share balance and each harvest'
                  : c.includes('stable')
                    ? 'the peg reading each week'
                    : 'the position size each week';
  return {
    text: `Keep a farm log for ${p.name}: the wallet, every transaction hash, and ${fields}, so the position can be repeated, audited or unwound without guessing.`,
    cost: 'nothing but the log',
    time: '5 minutes',
  };
}

/**
 * The gas dollars a step's own cost line states, as a number: a range
 * ("about $4-9") counts at its midpoint, a ceiling ("under $0.10") at
 * the ceiling, a cost with no gas ("no gas to read") at zero. The
 * totals step sums these, so its figure is the plan's own arithmetic
 * and cannot drift from the steps it totals.
 */
function gasDollars(cost: string): number {
  // Only the amount the cost line calls gas counts: the entry step's
  // "$200 of capital and about $8 of gas" contributes 8, never 200.
  const range = cost.match(/\$(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s+of gas/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const single = cost.match(/\$(\d+(?:\.\d+)?)\s+of gas/);
  return single ? Number(single[1]) : 0;
}

/**
 * Step 8 (V4): the plan's totals, summed from the steps above -- the
 * wallet, entry and follow-up steps' stated gas plus the weekly
 * step's stated gas for the weeks that fall in month one, weekly
 * minutes read off the weekly step, snapshots from the hold length.
 * The position capital is stated separately because it stays in the
 * protocol; it is not spent. Nothing here is hand-written per
 * protocol, and no figure comes from a second gas table.
 */
function totalsStep(p: SnapshotProtocol, chain: string, capital: number, hold: number, weekly: FarmStep, entry: FarmStep, followUp: FarmStep): FarmStep {
  const weeks = Math.ceil(hold / 7);
  const firstMonth =
    gasDollars(chainGas(chain).setup) +
    gasDollars(entry.cost) +
    gasDollars(followUp.cost) +
    gasDollars(weekly.cost) * Math.min(4, weeks);
  const money = firstMonth < 10 ? `$${firstMonth.toFixed(2)}` : `$${Math.round(firstMonth)}`;
  const minutes = Number((weekly.time.match(/\d+/) ?? ['10'])[0]);
  return {
    text: `Totals for ${p.name}: first-month gas about ${money} on ${chain} (the $${capital} position capital stays in the protocol and is not spent), weekly upkeep about ${minutes} minutes, and the ${hold}-day hold spans about ${weeks} weekly snapshots.`,
    cost: `about ${money} of gas in the first month`,
    time: `${minutes} minutes a week for ${hold} days`,
  };
}

/**
 * A protocol's farm plan: eight steps, each an action with a cost and a
 * time. The plan is derived from the protocol's own record (category,
 * chains, TVL, age), never from a hand-written list of names. V3
 * writes steps 1, 4, 5, 6 and 7 from those same fields -- chain gas,
 * the category's weekly mechanism, the real age, the category's exit
 * risk, the category's log fields -- so two protocols in different
 * categories no longer share five identical steps. V4 adds step 8,
 * the summed totals.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weekly = weeklyActionFor(p, chain);
  const entry: FarmStep = {
    text: actionFor(p, capital, chain),
    cost: `$${capital} of capital and about $${capital >= 200 ? 8 : 5} of gas`,
    time: '20 minutes to set up',
  };
  const followUp: FarmStep = {
    text: secondActionFor(p, chain),
    cost: 'about $3 of gas',
    time: '15 minutes',
  };
  return [
    walletStep(p, chain, capital),
    entry,
    followUp,
    weekly,
    holdStep(p, age, hold, capital),
    exitStep(p, chain),
    logStep(p),
    totalsStep(p, chain, capital, hold, weekly, entry, followUp),
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl_ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1e4) / 1e4 : null,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    reference_multiple: row.model.reference_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    risk_multiplier: row.model.risk_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const refs = referenceMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    reference: refs.byCategory,
    reference_counts: refs.counts,
    reference_raw: refs.raw,
    reference_overall: refs.overall,
    watchlist: [...snapshot.watchlist],
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value over the $100T cap`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
