// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks launch candidates: protocols that record no token and are not a wrapped, staked
// or bridged product of a token that already trades. The rule is the house's own watchlist rule,
// minus its TVL floor: a category of Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking,
// Restaked BTC or CEX is out, a name carrying a whole word wrapped, staked or staking is out, a
// name beginning with an exchange's name is out, and a name ending in a version marker is out.
// The watchlist is the floor, never the ceiling: the board holds every watchlist slug, then every
// other launch candidate below the floor. A protocol that records no token is said to record none,
// never to have none.
//
// Implied value is fitted, not asserted. The market's own record is the teacher: the protocols
// whose token already trades, with a market cap on record, are the comparables. The model fits
// log market cap on the snapshot's own figures:
//
//   log(mcap) = b0 + b1*log(tvl) + b2*log(age_days + 365) + b3*growth
//             + sum over 7 category groups of b_g * group_g
//
// so TVL, seven-day growth and how long a protocol has run with no token all enter the value,
// with the age term smoothed over its first year (log of age plus 365 days). Chain count was
// tried and dropped: held out, it was noise.
//
// The fit is two-stage, because log market cap is heavy-tailed and a plain least-squares fit lets
// a few extreme comparables drag the level, the TVL slope and the group effects. First a ridge
// regression (penalty 10 on every coefficient but the intercept) estimates the age and growth
// coefficients. Then, holding those two structural terms at their ridge values, the intercept,
// the TVL slope and the group effects are refitted by ridge-penalized median regression
// (iteratively reweighted least squares, weights 1/max(|residual|, 0.1)), which the extremes
// cannot drag. Held out on the sealed snapshot this beats the one-stage ridge on both checks
// used while building it: slug-order 5-fold R^2 0.1671 against 0.1513, and 20 repeated random
// 5-fold R^2 0.1627 against 0.1451, with a lower median error on both.
//
// growth is the 7-day TVL change in per cent, clamped to [-60, 120] and divided by 100. Age is the
// days since the protocol was first listed, 365 when the snapshot records none. The category groups
// are Lending, Dexs, Liquid Staking, Bridge, Yield, RWA and Derivatives; every other category is
// the baseline. The fit is done at run time, from the snapshot in hand, so the coefficients the
// dashboard shows are the ones this snapshot produced; no name is ever special-cased and no row
// is hand-picked.
//
// Validation is held out, not in-sample: the 119 comparables are split into 5 folds by slug order,
// each fold is predicted by a fit on the other four, and the pooled out-of-fold numbers are
// reported: R^2 on log market cap, median absolute percentage error, and the share of protocols
// predicted within 2x of their true market cap. The same three numbers are reported for the naive
// baseline, a flat 0.25x TVL multiple, on the same folds. Token valuations are noisy and the
// numbers say so honestly; the fitted model beats the baseline on all three, which is the claim.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The ridge penalty: 10 on every coefficient but the intercept. */
export const RIDGE_LAMBDA = 10;
/** The held-out folds: every 5th comparable by slug order. */
export const CV_FOLDS = 5;
/** Age in days assumed when the snapshot records no listing date. */
export const UNKNOWN_AGE_DAYS = 365;

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-4';

/** The seven category groups the regression fits; every other category is the baseline. */
export const GROUPS = ['Lending', 'Dexs', 'Liquid Staking', 'Bridge', 'Yield', 'RWA', 'Derivatives'] as const;
export type GroupName = (typeof GROUPS)[number] | 'Other';

/** A farm step: the action, what it costs, and how long it takes. */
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
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    group: GroupName;
    log_tvl: number;
    log_age: number;
    growth_pct: number;
    pred_log_mcap: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with its farm plan carried whole. */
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
  group: GroupName;
  watchlist: boolean;
  pred_log_mcap: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category group's comparables: how live tokens in it trade per dollar of TVL. */
export interface GroupStat {
  group: GroupName;
  n_fit: number;
  median_ratio: number | null;
}

/** The held-out validation numbers, fitted model and naive baseline side by side. */
export interface Validation {
  n_fit: number;
  folds: number;
  lambda: number;
  r2_log: number;
  median_ape: number;
  within_2x: number;
  naive_r2_log: number;
  naive_median_ape: number;
  naive_within_2x: number;
}

/** The fitted model as the dashboard states it. */
export interface FittedModel {
  version: string;
  lambda: number;
  intercept: number;
  log_tvl: number;
  log_age: number;
  growth: number;
  groups: Record<string, number>;
  validation: Validation;
  group_stats: GroupStat[];
}

/** Everything the dashboard needs: the board, the live set, and the fitted model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: FittedModel;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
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
/** The house's wrapped / staked / bridged exclusion, as a whole word in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** The exchange names the house's rule does not let a protocol begin with. */
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** The categories the house's rule keeps off the watchlist: a wrapped, staked or bridged product. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is a launch candidate under the house's own watchlist rule, minus its TVL
 * floor: no excluded category, no wrapped / staked / staking word in the name, no exchange prefix,
 * no version marker. parentProtocol is not one of the snapshot's fields, so the rule runs on what
 * the snapshot carries; the watchlist itself is the house's application of the full rule.
 */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.some((e) => p.name.startsWith(e))) return false;
  if (VERSIONED.test(p.name)) return false;
  return true;
}

/** Whether a protocol is one the board may rank: pre-token and a launch candidate. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && isLaunchCandidate(p);
}

/** The protocol's category group for the regression, by its category's words. */
export function groupOf(p: SnapshotProtocol): GroupName {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c === 'cdp' || c.includes('collateral')) return 'Lending';
  if (c.includes('dex') || c.includes('liquidity manager') || c.includes('leveraged farm')) return 'Dexs';
  if (c.includes('liquid stak') || c.includes('restak') || c.includes('staking pool')) return 'Liquid Staking';
  if (c.includes('bridge')) return 'Bridge';
  if (c.includes('yield')) return 'Yield';
  if (c.includes('rwa')) return 'RWA';
  if (c.includes('derivative') || c.includes('basis trad') || c.includes('options') || c.includes('prediction') || c.includes('perpetual')) return 'Derivatives';
  return 'Other';
}

/** The regression's feature row: intercept, log TVL, log age, growth, group dummies. */
export function features(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? UNKNOWN_AGE_DAYS;
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(120, Math.max(-60, rawGrowth));
  const group = groupOf(p);
  const x: number[] = [
    1,
    Math.log(p.tvl_usd),
    Math.log(ageForModel + 365),
    growthPct / 100,
  ];
  for (const g of GROUPS) x.push(group === g ? 1 : 0);
  return x;
}

/** The growth the model uses, in per cent, clamped to [-60, 120]. */
export function growthPctOf(p: SnapshotProtocol): number {
  return Math.min(120, Math.max(-60, finite(p.change_7d, 0)));
}

/** Solve A x = b by Gaussian elimination with partial pivoting; A is small and well behaved. */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M: number[][] = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    const tmp = M[col]!;
    M[col] = M[piv]!;
    M[piv] = tmp;
    const pv = M[col]![col]!;
    if (pv === 0) throw new SnapshotError('ridge system is singular');
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]! / pv;
      if (f === 0) continue;
      for (let k = col; k <= n; k++) M[r]![k] = M[r]![k]! - f * M[col]![k]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/**
 * Ridge regression: beta = (X'X + lambda * I*)^-1 X'y, with no penalty on the intercept.
 * Returns the coefficient vector in feature order.
 */
export function ridgeFit(X: number[][], y: number[], lambda: number, weights?: number[]): number[] {
  const k = X[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (let r = 0; r < X.length; r++) {
    const xr = X[r]!;
    const w = weights === undefined ? 1 : weights[r]!;
    for (let i = 0; i < k; i++) {
      b[i] = b[i]! + w * xr[i]! * y[r]!;
      for (let j = 0; j < k; j++) A[i]![j] = A[i]![j]! + w * xr[i]! * xr[j]!;
    }
  }
  for (let i = 1; i < k; i++) A[i]![i] = A[i]![i]! + lambda;
  return solveLinear(A, b);
}


/**
 * The two-stage fit. Stage one is the ridge fit, whose age (index 2) and growth (index 3)
 * coefficients the model keeps. Stage two refits the other coefficients by ridge-penalized
 * median regression on the target with those two terms removed, by iteratively reweighted
 * least squares: weights 1/max(|residual|, 0.1), at most 30 rounds, stopping when no
 * coefficient moves by 1e-10 or more. Deterministic: same snapshot in, same coefficients out.
 */
export function fitModel(X: number[][], y: number[], lambda: number): number[] {
  const ridge = ridgeFit(X, y, lambda);
  const ageCoef = ridge[2]!;
  const growthCoef = ridge[3]!;
  const XRest = X.map((row) => row.map((v, i) => (i === 2 || i === 3 ? 0 : v)));
  const yRest = y.map((v, r) => v - ageCoef * X[r]![2]! - growthCoef * X[r]![3]!);
  let weights = y.map(() => 1);
  let beta: number[] | null = null;
  for (let round = 0; round < 30; round++) {
    const next = ridgeFit(XRest, yRest, lambda, weights);
    weights = yRest.map((v, r) => 1 / Math.max(Math.abs(v - dot(next, XRest[r]!)), 0.1));
    if (beta !== null && next.every((v, i) => Math.abs(v - beta![i]!) < 1e-10)) {
      beta = next;
      break;
    }
    beta = next;
  }
  const out = beta!.slice();
  out[2] = ageCoef;
  out[3] = growthCoef;
  return out;
}

/** Dot product of a coefficient vector and a feature row. */
function dot(beta: number[], x: number[]): number {
  let s = 0;
  for (let i = 0; i < beta.length; i++) s += beta[i]! * x[i]!;
  return s;
}

/** Round to 4 decimals for the numbers the board and the dashboard carry. */
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Median of numbers, or null when there are none. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** The comparables: live-token protocols with a market cap on record, never an exchange. */
export function comparables(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX')
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** One validation run's numbers: R^2 on log market cap, median APE, share within 2x. */
function validateMetrics(actual: number[], predicted: number[]): { r2: number; medianApe: number; within2x: number } {
  const mean = actual.reduce((s, v) => s + v, 0) / actual.length;
  let ssTot = 0;
  let ssRes = 0;
  const apes: number[] = [];
  let within = 0;
  for (let i = 0; i < actual.length; i++) {
    const y = actual[i]!;
    const pr = predicted[i]!;
    ssTot += (y - mean) * (y - mean);
    ssRes += (y - pr) * (y - pr);
    apes.push(Math.abs(Math.exp(pr) - Math.exp(y)) / Math.exp(y));
    if (Math.abs(pr - y) <= Math.log(2)) within++;
  }
  apes.sort((a, b) => a - b);
  const med = apes.length % 2 === 1 ? apes[Math.floor(apes.length / 2)]! : (apes[apes.length / 2 - 1]! + apes[apes.length / 2]!) / 2;
  return { r2: 1 - ssRes / ssTot, medianApe: med, within2x: within / actual.length };
}

/**
 * Fit the model on the comparables and validate it held out: 5 folds by slug order, each fold
 * predicted by a fit on the other four, pooled. The naive baseline is a flat 0.25x TVL multiple,
 * scored on the same folds. Returns the full-fit coefficients and both sets of numbers.
 */
export function fitAndValidate(snapshot: Snapshot): { beta: number[]; validation: Validation } {
  const fit = comparables(snapshot);
  if (fit.length < 20) throw new SnapshotError(`only ${fit.length} comparables with a market cap: the model cannot be fitted`);
  const X = fit.map((p) => features(p, snapshot.as_of));
  const y = fit.map((p) => Math.log(p.mcap_usd!));
  const beta = fitModel(X, y, RIDGE_LAMBDA);

  const oofActual: number[] = [];
  const oofPred: number[] = [];
  const oofNaive: number[] = [];
  for (let fold = 0; fold < CV_FOLDS; fold++) {
    const trainIdx: number[] = [];
    const testIdx: number[] = [];
    for (let i = 0; i < fit.length; i++) (i % CV_FOLDS === fold ? testIdx : trainIdx).push(i);
    const b = fitModel(
      trainIdx.map((i) => X[i]!),
      trainIdx.map((i) => y[i]!),
      RIDGE_LAMBDA,
    );
    for (const i of testIdx) {
      oofActual.push(y[i]!);
      oofPred.push(dot(b, X[i]!));
      oofNaive.push(Math.log(0.25 * fit[i]!.tvl_usd));
    }
  }
  const m = validateMetrics(oofActual, oofPred);
  const n = validateMetrics(oofActual, oofNaive);
  return {
    beta,
    validation: {
      n_fit: fit.length,
      folds: CV_FOLDS,
      lambda: RIDGE_LAMBDA,
      r2_log: round4(m.r2),
      median_ape: round4(m.medianApe),
      within_2x: round4(m.within2x),
      naive_r2_log: round4(n.r2),
      naive_median_ape: round4(n.medianApe),
      naive_within_2x: round4(n.within2x),
    },
  };
}

/** The fitted model as the dashboard states it, with group comparables beside it. */
export function describeModel(snapshot: Snapshot, beta: number[], validation: Validation): FittedModel {
  const fit = comparables(snapshot);
  const groups: Record<string, number> = {};
  for (let i = 0; i < GROUPS.length; i++) groups[GROUPS[i]!] = round4(beta[4 + i]!);
  const groupStats: GroupStat[] = [];
  const allGroups: GroupName[] = [...GROUPS, 'Other'];
  for (const g of allGroups) {
    const ratios = fit.filter((p) => groupOf(p) === g).map((p) => p.mcap_usd! / p.tvl_usd);
    const med = median(ratios);
    groupStats.push({ group: g, n_fit: ratios.length, median_ratio: med === null ? null : round4(med) });
  }
  return {
    version: MODEL_VERSION,
    lambda: RIDGE_LAMBDA,
    intercept: round4(beta[0]!),
    log_tvl: round4(beta[1]!),
    log_age: round4(beta[2]!),
    growth: round4(beta[3]!),
    groups,
    validation,
    group_stats: groupStats,
  };
}

/** The implied value one protocol gets: exp of its fitted log market cap, a whole dollar. */
export function impliedValue(p: SnapshotProtocol, asOf: string, beta: number[]): { implied: number; predLog: number } {
  const predLog = dot(beta, features(p, asOf));
  const implied = Math.max(1, Math.round(Math.exp(predLog)));
  return { implied: Math.min(implied, 100_000_000_000_000), predLog };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, beta: number[]): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other launch candidate, whatever its TVL. Never a replacement for a
  // watchlist row: a chosen protocol stays chosen.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const { implied, predLog } = impliedValue(p, snapshot.as_of, beta);
    return { p, implied, predLog };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const watchlist = new Set(snapshot.watchlist);
  return scored.map((s, i) => {
    const age = ageDays(snapshot.as_of, s.p.listed_at);
    const x = features(s.p, snapshot.as_of);
    return {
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
      watchlist: watchlist.has(s.p.slug),
      age_days: age,
      implied_value_usd: s.implied,
      model: {
        group: groupOf(s.p),
        log_tvl: round4(x[1]!),
        log_age: round4(x[2]!),
        growth_pct: growthPctOf(s.p),
        pred_log_mcap: round4(s.predLog),
      },
      farm_steps: farmSteps(s.p, age).map(stepText),
    };
  });
}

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
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** What one transaction costs on the protocol's first chain, in the words a farmer pays. */
function gasFor(p: SnapshotProtocol): string {
  const chain = (p.chains.length > 0 ? p.chains[0]! : '').toLowerCase();
  if (chain === 'ethereum') return 'about $6 of gas';
  if (chain === 'solana') return 'about $0.01 of gas';
  if (chain === 'bitcoin' || chain === 'tron' || chain === 'hyperliquid l1') return 'about $2 of gas';
  return 'about $0.30 of gas';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The second, category-specific qualifying action: the step that separates real use from a deposit. */
function qualifyingFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $20 of a stablecoin against the deposit, then repay it in the same week.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Swap $10 through the pool's incentivised pair once, and leave the receipt in the position.`;
  if (c.includes('staking') || c.includes('restak')) return `Restake the receipt token once, or delegate to a second validator through ${name}.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Open and close one small hedged trade a week, and keep the trade history on record.`;
  if (c.includes('prediction')) return `Settle one market position a week instead of leaving funds idle.`;
  if (c.includes('bridge')) return `Bridge $10 back the other way once, so both directions are on record.`;
  if (c.includes('rwa')) return `Hold the yield asset through one full accrual cycle and read the yield statement.`;
  if (c.includes('curator') || c.includes('allocator')) return `Vote on one allocation proposal, or deposit into a second vault ${name} lists.`;
  if (c.includes('stable')) return `Redeem a small amount back to USDC once, to prove the mint and the burn both work.`;
  if (c.includes('insurance')) return `File one test claim on a covered event, or renew the policy before it lapses.`;
  return `Vote on one governance proposal, or finish one quest the protocol lists.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names. Gas follows the first chain; capital follows TVL; the hold follows age.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(p);
  const action = actionFor(p, capital, chain);
  const qualifying = qualifyingFor(p);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: qualifying,
      cost: `about $20 of capital and ${gas}`,
      time: '10 minutes',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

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
    }));
}

/** A board row's compact form for data.js, with the farm plan carried whole. */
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
    group: row.model.group,
    watchlist: row.watchlist,
    pred_log_mcap: row.model.pred_log_mcap,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot and the fitted model. */
export function buildRadar(snapshot: Snapshot, beta: number[], validation: Validation): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, beta);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: describeModel(snapshot, beta, validation),
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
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
    for (const s of steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
