// Turns cards into rectangles: the same screen, cards and preset always give the same layout.
// docs/layout.md describes the method; fixtures/layout-cases.json fixes the results.
//
// Displays written in other languages count in 32-bit floats. `f` does the same here, so that two candidates with
// nearly the same score never fall the other way.

const f = Math.fround;

export type Size = 'glance' | 'compact' | 'normal' | 'expanded';
export const SIZES: readonly Size[] = ['glance', 'compact', 'normal', 'expanded'];

export type DeviceClass = 'wearable' | 'phone' | 'tablet' | 'tv';
export type Role = 'hero' | 'secondary' | 'strip' | 'overlay';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Screen {
  width: number;
  height: number;
  shape: 'rect' | 'round';
  /** Pixels per dp. */
  scale: number;
  class: DeviceClass;
  /** Pixels lost at each edge: left, top, right, bottom. */
  safeArea: readonly [number, number, number, number];
}

/** One card asking for space. */
export interface Card {
  id: string;
  /** A card type of the profile format; only a preset's tweaks look at it. */
  type: string;
  priority: number;
  /** Smallest width and height in dp per size; 0 × 0 means the card has no such size. */
  sizes: readonly (readonly [number, number])[];
  /** How much the card gains from extra space. */
  growth: number;
  max: Size;
  min?: Size;
  pin?: boolean;
  keepVisible?: boolean;
  overlay?: boolean;
}

export interface Params {
  margin: number;
  gap: number;
  stripGap: number;
  maxRegions: number;
  allowStrip: boolean;
  regionCost: number;
  stability: number;
  areaWeight: number;
  stripCostScale: number;
  hiddenPenalty: number;
  evenness: number;
  headerHeight: number;
  headerReserveRight: number;
  headerReserveLeft: number;
  orbSize: number;
  orbClearance: number;
  sizeScale: number;
  headerScale: number;
  wideTemplates: boolean;
}

export interface Placement {
  id: string;
  rect: Rect;
  size: Size;
  role: Role;
  /** The card fills a round screen. */
  circular: boolean;
  /** Drawn without a card around it. */
  chromeless: boolean;
  /** Pixels at the top to keep clear, under the chips of a round screen. */
  insetTop: number;
}

export interface Layout {
  arrangement: string;
  score: number;
  content: Rect;
  header: Rect;
  keepOut: Rect;
  cards: Placement[];
  hidden: string[];
}

// Geometry ------------------------------------------------------------------------------------------------------

const NOWHERE: Rect = { x: 0, y: 0, w: 0, h: 0 };
const right = (r: Rect): number => r.x + r.w;
const bottom = (r: Rect): number => r.y + r.h;
const area = (r: Rect): number => r.w * r.h;
const isEmpty = (r: Rect): boolean => r.w <= 0 || r.h <= 0;
const aspect = (r: Rect): number => (r.h > 0 ? f(r.w / r.h) : 0);
const inset = (r: Rect, v: number): Rect => ({ x: r.x + v, y: r.y + v, w: Math.max(0, r.w - 2 * v), h: Math.max(0, r.h - 2 * v) });

function sharedArea(a: Rect, b: Rect): number {
  const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Shared area over joint area: 1 for the same place, 0 for no overlap. */
function overlap(a: Rect, b: Rect): number {
  const shared = sharedArea(a, b);
  const joint = area(a) + area(b) - shared;
  return joint > 0 ? f(shared / joint) : 0;
}

const round = (v: number): number => Math.sign(v) * Math.round(Math.abs(v));
const dp = (screen: Screen, v: number): number => round(f(f(v) * f(screen.scale)));

/** Wearable, phone, tablet or TV, from the short side in dp. */
export function classify(width: number, height: number, scale: number): DeviceClass {
  const short = Math.min(width, height) / (scale > 0 ? scale : 1);
  return short < 320 ? 'wearable' : short < 600 ? 'phone' : short < 1000 ? 'tablet' : 'tv';
}

export function makeScreen(width: number, height: number, shape: 'rect' | 'round' = 'rect', scale = 1): Screen {
  return { width, height, shape, scale, class: classify(width, height, scale), safeArea: [0, 0, 0, 0] };
}

function usable(screen: Screen): Rect {
  const [l, t, r, b] = screen.safeArea;
  return { x: l, y: t, w: Math.max(0, screen.width - l - r), h: Math.max(0, screen.height - t - b) };
}

// Parameters ----------------------------------------------------------------------------------------------------

/** Height of a chip, and of the header row that holds them, in dp. */
const CHIP_HEIGHT = 36;
const TABLET_HEADER_SCALE = f(1.15);
/** A TV is read from across the room, so its cards need this much more space. */
const TV_SCALE = f(1.4);

export function defaultParams(screen: Screen): Params {
  const px = (v: number): number => dp(screen, v);
  const base: Params = {
    margin: 0, gap: 0, stripGap: 0, maxRegions: 1, allowStrip: true, regionCost: 0, stability: f(0.2), areaWeight: 1.5,
    stripCostScale: 1, hiddenPenalty: 0, evenness: 0, headerHeight: 0, headerReserveRight: 0, headerReserveLeft: 0,
    orbSize: 0, orbClearance: 0, sizeScale: 1, headerScale: 1, wideTemplates: false,
  };
  switch (screen.class) {
    case 'wearable':
      return { ...base, margin: px(10), gap: px(6), stripGap: px(6) };
    case 'phone':
      return {
        ...base, margin: px(16), gap: px(12), stripGap: px(8), maxRegions: 3, regionCost: 1.5,
        headerHeight: px(CHIP_HEIGHT), headerReserveRight: px(84),
      };
    case 'tablet':
      return {
        ...base, margin: px(20), gap: px(16), stripGap: px(10), maxRegions: 5, regionCost: 0.5, headerScale: TABLET_HEADER_SCALE,
        headerHeight: px(f(CHIP_HEIGHT * TABLET_HEADER_SCALE)), headerReserveRight: px(f(96 * TABLET_HEADER_SCALE)),
      };
    case 'tv':
      return {
        ...base, margin: px(56), gap: px(28), stripGap: px(16), maxRegions: 8, regionCost: f(0.4), sizeScale: TV_SCALE, wideTemplates: true,
        headerHeight: px(f(f(CHIP_HEIGHT * TV_SCALE) + 4)), headerReserveRight: px(240),
      };
  }
}

/** Keeps space free for a round voice button at the bottom. Round screens and watches have none. */
export function reserveOrb(params: Params, screen: Screen): Params {
  if (screen.shape === 'round' || screen.class === 'wearable') return { ...params, orbSize: 0, orbClearance: 0 };
  const size = { phone: 64, tablet: 72, tv: 88 }[screen.class];
  return { ...params, orbSize: dp(screen, size), orbClearance: dp(screen, 10) };
}

export function orbRect(screen: Screen, params: Params): Rect {
  if (params.orbSize <= 0 || screen.shape === 'round') return NOWHERE;
  const bounds = usable(screen);
  // Half in the margin, so that it takes little height from the cards.
  const below = Math.max(dp(screen, 8), Math.trunc(params.margin / 2));
  return {
    x: bounds.x + Math.trunc((bounds.w - params.orbSize) / 2),
    y: bottom(bounds) - below - params.orbSize,
    w: params.orbSize,
    h: params.orbSize,
  };
}

// Templates -----------------------------------------------------------------------------------------------------

interface Arrangement {
  name: string;
  regions: Rect[];
  /** The regions before the voice button shortened some: they decide which is the hero. */
  shapes: Rect[];
  /** A round screen's only card: it fills the circle, and its content must fit in `fit`. */
  roundHero?: { insetTop: number; fit: Rect };
}

const arrangement = (name: string, regions: Rect[]): Arrangement => ({ name, regions, shapes: regions });

function split(r: Rect, share: number, gap: number, alongX: boolean): [Rect, Rect] {
  const first = round(f(((alongX ? r.w : r.h) - gap) * f(share)));
  return alongX
    ? [{ ...r, w: first }, { ...r, x: r.x + first + gap, w: r.w - first - gap }]
    : [{ ...r, h: first }, { ...r, y: r.y + first + gap, h: r.h - first - gap }];
}

function divide(r: Rect, n: number, gap: number, alongX: boolean): Rect[] {
  const total = (alongX ? r.w : r.h) - gap * (n - 1);
  let at = alongX ? r.x : r.y;
  return Array.from({ length: n }, (_, i) => {
    const length = Math.trunc(total / n) + (i < total % n ? 1 : 0);
    const part = alongX ? { ...r, x: at, w: length } : { ...r, y: at, h: length };
    at += length + gap;
    return part;
  });
}

const percent = (share: number): number => Math.round(share * 100);

function grid2x2(c: Rect, gap: number): Arrangement {
  return arrangement('grid2x2', split(c, 0.5, gap, false).flatMap((row) => divide(row, 2, gap, true)));
}

/** Templates with the hero at the left (`alongX`) or at the top. */
function templates(c: Rect, n: number, gap: number, alongX: boolean, even: boolean): Arrangement[] {
  const way = alongX ? 'h' : 'v';
  const shares = [0.5, 0.58, 0.66];
  const out: Arrangement[] = [];
  if (n === 2) {
    for (const s of shares) out.push(arrangement(`split-${way}${percent(s)}`, split(c, s, gap, alongX)));
  } else if (n === 3) {
    for (const s of shares) {
      const [hero, rest] = split(c, s, gap, alongX);
      out.push(arrangement(`hero-stack2-${way}${percent(s)}`, [hero, ...divide(rest, 2, gap, !alongX)]));
    }
    const long = alongX ? f(c.w / c.h) : f(c.h / c.w);
    if (long >= f(1.6)) out.push(arrangement(`columns3-${way}`, divide(c, 3, gap, alongX)));
  } else if (n === 4) {
    for (const s of shares) {
      const [hero, rest] = split(c, s, gap, alongX);
      out.push(arrangement(`hero-stack3-${way}${percent(s)}`, [hero, ...divide(rest, 3, gap, !alongX)]));
      const [near, far] = split(rest, 0.5, gap, !alongX);
      out.push(arrangement(`hero-tee-${way}${percent(s)}`, [hero, near, ...divide(far, 2, gap, alongX)]));
    }
    if (alongX) out.push(grid2x2(c, gap));
  } else if (n === 5) {
    for (const s of [0.5, 0.58]) {
      const [hero, rest] = split(c, s, gap, alongX);
      const bands = split(rest, 0.5, gap, !alongX).flatMap((band) => divide(band, 2, gap, alongX));
      out.push(arrangement(`hero-grid-${way}${percent(s)}`, [hero, ...bands]));
    }
    if (even) {
      const [first, second] = split(c, 0.5, gap, !alongX);
      out.push(arrangement(`grid3+2-${way}`, [...divide(first, 3, gap, alongX), ...divide(second, 2, gap, alongX)]));
    }
  } else if (n === 6 && even) {
    out.push(arrangement(`grid3x2-${way}`, split(c, 0.5, gap, !alongX).flatMap((band) => divide(band, 3, gap, alongX))));
  }
  return out;
}

/** More templates for a wide TV: even rows, a hero over a strip, a hero over a low band. */
function wideTemplates(c: Rect, n: number, gap: number): Arrangement[] {
  if (aspect(c) < 1.5) return [];
  const out: Arrangement[] = [];
  if (n >= 6 && n <= 8) {
    const [top, low] = split(c, 0.5, gap, false);
    const first = Math.trunc((n + 1) / 2);
    out.push(arrangement(`dash${first}+${n - first}`, [...divide(top, first, gap, true), ...divide(low, n - first, gap, true)]));
  }
  for (let side = 1; side <= 3; side++) {
    const strip = n - 1 - side;
    if (strip < 2 || strip > 4) continue;
    for (const share of [0.6, 0.68]) {
      const [upper, lower] = split(c, share, gap, false);
      const [hero, column] = split(upper, 0.66, gap, true);
      const rest = [...divide(column, side, gap, false), ...divide(lower, strip, gap, true)];
      out.push(arrangement(`hero-side${side}-strip${strip}-${percent(share)}`, [hero, ...rest]));
    }
  }
  if (n >= 3 && n <= 6) {
    const [hero, band] = split(c, 0.74, gap, false);
    out.push(arrangement(`ambient-band${n - 1}`, [hero, ...divide(band, n - 1, gap, true)]));
  }
  return out;
}

/** The same screens upright: two even columns. */
function tallTemplates(c: Rect, n: number, gap: number): Arrangement[] {
  if (aspect(c) > f(1 / f(1.3)) || n < 6 || n > 8) return [];
  const [left, rest] = split(c, 0.5, gap, true);
  const first = Math.trunc((n + 1) / 2);
  return [arrangement(`dash${first}+${n - first}-v`, [...divide(left, first, gap, false), ...divide(rest, n - first, gap, false)])];
}

function arrangements(c: Rect, n: number, params: Params): Arrangement[] {
  if (n === 0) return [arrangement('empty', [])];
  if (n === 1) return [arrangement('single', [c])];
  const even = params.evenness > 0;
  const shape = aspect(c);
  const portrait = shape <= f(0.83);
  const landscape = shape >= f(1.2);
  const out: Arrangement[] = [];
  if (!portrait) out.push(...templates(c, n, params.gap, true, even));
  if (!landscape) out.push(...templates(c, n, params.gap, false, even));
  if (portrait && n === 4) out.push(grid2x2(c, params.gap));
  if (params.wideTemplates) out.push(...wideTemplates(c, n, params.gap), ...tallTemplates(c, n, params.gap));
  return out;
}

// Solving -------------------------------------------------------------------------------------------------------

const SIZE_VALUE = [0.25, f(0.55), f(0.8), 1];
const STRIP_COST: Record<DeviceClass, number> = { wearable: 4.5, phone: 2, tablet: 1, tv: 1 };
/** Outweighs everything else: such a card is hidden only when no candidate shows it. */
const HIDES_KEPT = 1000;
/** With the wide templates, more regions than this are filled in priority order instead of in every order. */
const EVERY_ORDER_UP_TO = 5;
/** The score before anything fitted. */
const NONE = -1e9;

/** The largest size above glance, as an index into SIZES, that fits `r`; -1 when none does. */
function fitSize(card: Card, r: Rect, scale: number): number {
  const lowest = Math.max(1, card.min ? SIZES.indexOf(card.min) : 0);
  for (let i = SIZES.indexOf(card.max); i >= lowest; i--) {
    const [w, h] = card.sizes[i] ?? [0, 0];
    if (w > 0 && h > 0 && r.w + 0.5 >= f(w * scale) && r.h + 0.5 >= f(h * scale)) return i;
  }
  return -1;
}

function weightOf(card: Card): number {
  const w = f(f(Math.max(1, card.priority) ** f(1.35)) / 10);
  return card.pin ? f(w * 1.5) : w;
}

/** Every way to put `n` of the first `k` cards in order, smallest indices first. */
function* orders(k: number, n: number, taken: number[] = []): Generator<number[]> {
  if (taken.length === n) {
    yield taken;
    return;
  }
  for (let i = 0; i < k; i++) if (!taken.includes(i)) yield* orders(k, n, [...taken, i]);
}

/** For many near-equal tiles: any card as the hero, at most one left out, the others in order. */
function* heroOrders(k: number, n: number, heroAt: number, kept: (i: number) => boolean): Generator<number[]> {
  for (let hero = 0; hero < k; hero++) {
    for (let out = -1; out < k; out++) {
      if (out === hero) continue;
      const others = Array.from({ length: k }, (_, i) => i).filter((i) => i !== hero && i !== out);
      if (others.length < n - 1) continue;
      const ordered = [...others.filter(kept), ...others.filter((i) => !kept(i))];
      let next = 0;
      yield Array.from({ length: n }, (_, i) => (i === heroAt ? hero : ordered[next++]!));
    }
  }
}

interface Slot {
  card: number;
  rect: Rect;
  size: number;
  role: Role;
}

function placeOverlay(card: Card, screen: Screen, params: Params, bounds: Rect, fitScale: number): Placement {
  if (screen.class === 'wearable') {
    return { id: card.id, rect: bounds, size: 'normal', role: 'overlay', circular: screen.shape === 'round', chromeless: true, insetTop: 0 };
  }
  const c = inset(bounds, params.margin);
  const tv = screen.class === 'tv';
  const large = tv || screen.class === 'tablet';
  const share = tv ? 0.5 : large ? f(0.44) : aspect(c) > f(1.2) ? f(0.62) : f(0.56);
  const w = Math.min(c.w, dp(screen, tv ? 1000 : large ? 680 : 600));
  const h = Math.min(c.h, Math.max(dp(screen, tv ? 380 : large ? 250 : 210), Math.trunc(f(c.h * share))));
  const rect = { x: c.x + Math.trunc((c.w - w) / 2), y: bottom(c) - h, w, h };
  const size = fitSize(card, rect, fitScale);
  return { id: card.id, rect, size: size < 0 ? 'compact' : SIZES[size]!, role: 'overlay', circular: false, chromeless: false, insetTop: 0 };
}

/** `previous` is the layout on screen now: cards stay where they are unless moving them is worth it. */
export function solveLayout(screen: Screen, params: Params, cards: readonly Card[], previous?: Layout): Layout {
  const fitScale = f(f(screen.scale) * params.sizeScale);
  const bounds = usable(screen);
  const isRound = screen.shape === 'round';
  const wearable = screen.class === 'wearable';

  let content: Rect;
  let header = NOWHERE;
  if (isRound) {
    content = inset(bounds, round(f(Math.min(bounds.w, bounds.h) * f(0.12))));
  } else {
    content = inset(bounds, params.margin);
    if (params.headerHeight > 0) {
      header = { x: content.x, y: bounds.y + Math.trunc(params.margin / 2), w: content.w, h: params.headerHeight };
      const y = bottom(header) + Math.trunc(params.gap / 2);
      content = { ...content, y, h: content.h - (y - content.y) };
    }
  }
  const headerStrip = !isEmpty(header);
  let keepOut = NOWHERE;
  if (!isRound && params.orbSize > 0) {
    const orb = orbRect(screen, params);
    const by = params.orbClearance;
    keepOut = { x: orb.x - by, y: orb.y - by, w: orb.w + 2 * by, h: orb.h + 2 * by };
  }

  const sorted = [...cards].sort(
    (a, b) => Number(b.pin ?? false) - Number(a.pin ?? false) || b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const overlays = sorted.filter((c) => c.overlay);
  const regional = sorted.filter((c) => !c.overlay);
  const weights = regional.map(weightOf);
  const before = regional.map((c) => previous?.cards.find((p) => p.id === c.id));
  const kept = (i: number): boolean => regional[i]!.keepVisible ?? false;
  /** A pinned card comes first in the list, and takes the first region. */
  const pinned = regional[0]?.pin ?? false;
  /** Kept small (compact at most): it never fills the screen alone while another card could, and the first of it is a chip. */
  const small = (i: number): boolean => SIZES.indexOf(regional[i]!.max) < SIZES.indexOf('normal');
  /** Asked to be a full card at least: never a chip. */
  const big = (i: number): boolean => SIZES.indexOf(regional[i]!.min ?? 'glance') >= SIZES.indexOf('normal');

  const maxRegions = Math.min(params.maxRegions, regional.length);
  const chipScale = headerStrip ? params.headerScale : 1;
  const stripHeight = dp(screen, f(f(CHIP_HEIGHT * params.sizeScale) * chipScale));
  const stripCost = f(STRIP_COST[screen.class] * params.stripCostScale);

  interface Best {
    score: number;
    name: string;
    slots: Slot[];
    hidden: number[];
    hero?: Arrangement['roundHero'];
  }
  let best: Best = { score: NONE, name: '', slots: [], hidden: [] };

  /** Lays chips out from the left, centred on small and round screens. */
  function placeChips(queue: readonly number[], strip: Rect): Slot[] {
    const chips: Slot[] = [];
    let x = strip.x;
    for (const card of queue) {
      if (big(card)) continue;
      const [width, height] = regional[card]!.sizes[0] ?? [0, 0];
      if (width <= 0 || height <= 0) continue;
      const w = round(f(width * f(fitScale * chipScale)));
      if (x - strip.x + w > strip.w) break;
      chips.push({ card, rect: { x, y: strip.y, w, h: strip.h }, size: 0, role: 'strip' });
      x += w + params.stripGap;
    }
    const last = chips.at(-1);
    if (last && (isRound || wearable)) {
      const shift = Math.trunc((strip.w - (right(last.rect) - strip.x)) / 2);
      for (const chip of chips) chip.rect.x += shift;
    }
    return chips;
  }

  /** Scores one candidate: card `order[i]` in region `i`, the rest as chips (with a strip) or hidden. */
  function consider(option: Arrangement, order: readonly number[], heroAt: number, total: number, strip: Rect | null, first: boolean): void {
    const n = order.length;
    // One region, while the others could wait as chips: never a small card's. A small card that is first is then the first chip.
    const alone = n === 1 && regional.length > 1 && params.allowStrip;
    if (alone && small(order[0]!)) return;
    const firstChip = first && alone && small(0);
    if (firstChip ? strip === null : first && order[0] !== 0) return;
    let score = 0;
    const slots: Slot[] = [];
    for (let i = 0; i < n; i++) {
      const card = order[i]!;
      const r = option.regions[i]!;
      if (isEmpty(r) || (n > 1 && (aspect(r) > 4.5 || aspect(r) < f(0.22)))) return;
      const size = fitSize(regional[card]!, option.roundHero?.fit ?? r, fitScale);
      if (size < 0) return;
      const w = weights[card]!;
      const share = f(f(area(option.shapes[i]!)) / f(total));
      const space = f(f(f(regional[card]!.growth) * share) * params.areaWeight);
      score = f(score + f(w * f(SIZE_VALUE[size]! + space)));
      const was = before[card];
      if (was) score = f(score + f(f(f(w * params.stability) * 0.5) * overlap(was.rect, r)));
      slots.push({ card, rect: r, size, role: n === 1 || i === heroAt ? 'hero' : 'secondary' });
    }
    score = f(score - f(params.regionCost * Math.max(0, n - 1)));
    if (params.evenness > 0 && n > 1) {
      const areas = option.shapes.map(area);
      const placed = order.reduce((sum, card) => f(sum + weights[card]!), 0);
      const uneven = f(1 - f(f(Math.min(...areas)) / f(Math.max(1, ...areas))));
      score = f(score - f(f(f(params.evenness * placed) * uneven) * uneven));
    }

    const rest = regional.map((_, i) => i).filter((i) => !order.includes(i));
    const queue = [...rest.filter((i) => firstChip && i === 0), ...rest.filter((i) => kept(i) && !(firstChip && i === 0)), ...rest.filter((i) => !kept(i) && !(firstChip && i === 0))];
    if (strip) {
      const chips = placeChips(queue, strip);
      if (!chips.length) return;
      score = f(score - stripCost);
      for (const { card } of chips) {
        score = f(score + f(weights[card]! * SIZE_VALUE[0]!));
        if (before[card]?.role === 'strip') score = f(score + f(f(weights[card]! * params.stability) * 0.25));
      }
      slots.push(...chips);
    }
    const hidden = queue.filter((i) => !slots.some((s) => s.card === i));
    for (const i of hidden) {
      score = f(score - f(params.hiddenPenalty * weights[i]!));
      if (kept(i)) score = f(score - HIDES_KEPT);
    }
    if (score > f(best.score + f(1e-4))) best = { score, name: option.name + (strip ? '+strip' : ''), slots, hidden, hero: option.roundHero };
  }

  // Without and with a strip of chips; then, only when nothing fitted, both again with one region for any card.
  for (const [useStrip, anyCard] of [[false, false], [true, false], [false, true], [true, true]] as const) {
    if (anyCard && best.score > NONE) break;
    if (useStrip && !params.allowStrip) continue;
    let space = content;
    let strip: Rect | null = null;
    if (useStrip) {
      if (isRound) {
        const w = Math.trunc(f(bounds.w * f(0.62)));
        strip = { x: bounds.x + Math.trunc((bounds.w - w) / 2), y: bounds.y + Math.trunc(f(bounds.h * f(0.085))), w, h: stripHeight };
        const top = bottom(strip) + params.gap;
        const side = Math.trunc(f(bounds.w * f(0.09)));
        space = { x: bounds.x + side, y: top, w: bounds.w - 2 * side, h: Math.trunc(f(bottom(bounds) - f(bounds.h * f(0.1)))) - top };
      } else if (headerStrip) {
        const left = params.headerReserveLeft > 0 ? Math.min(params.headerReserveLeft, Math.trunc(header.w / 3)) + params.stripGap : 0;
        strip = {
          x: header.x + left,
          y: header.y + Math.trunc((header.h - stripHeight) / 2),
          w: header.w - params.headerReserveRight - left,
          h: stripHeight,
        };
      } else {
        strip = { ...content, h: stripHeight };
        space = { ...content, y: content.y + stripHeight + params.gap, h: content.h - stripHeight - params.gap };
      }
      if (isEmpty(space)) continue;
    }
    const total = Math.max(1, area(space));

    for (let n = anyCard ? Math.min(maxRegions, 1) : maxRegions; n >= (regional.length ? 1 : 0); n--) {
      let options = arrangements(space, n, params);
      if (isRound && n === 1) {
        // The card owns the whole circle; with chips, its content stays below them.
        const insetTop = strip ? bottom(strip) + params.gap - bounds.y : 0;
        const fit = strip ? { ...bounds, y: bounds.y + insetTop, h: bounds.h - insetTop - Math.trunc(bounds.h / 25) } : bounds;
        options = [{ ...arrangement('single-round', [bounds]), roundHero: { insetTop, fit } }];
      } else if (!isEmpty(keepOut)) {
        const clear = (r: Rect): Rect => {
          if (sharedArea(r, keepOut) === 0) return r;
          return keepOut.y > r.y ? { ...r, h: keepOut.y - r.y } : { ...r, w: 0, h: 0 };
        };
        options = options.map((o) => ({ ...o, regions: o.regions.map(clear) }));
      }
      // One more card than there are regions may compete, and every card that should stay visible.
      let k = anyCard ? regional.length : Math.min(regional.length, n + 1);
      for (let i = k; i < regional.length; i++) if (kept(i)) k = i + 1;

      const everyOrder = !params.wideTemplates || n <= EVERY_ORDER_UP_TO;
      for (const option of options) {
        let heroAt = 0;
        option.shapes.forEach((r, i) => {
          if (area(r) > area(option.shapes[heroAt]!)) heroAt = i;
        });
        for (const order of everyOrder ? orders(k, n) : heroOrders(k, n, heroAt, kept)) consider(option, order, heroAt, total, strip, pinned && !anyCard);
      }
    }
  }

  const { hero } = best;
  return {
    arrangement: best.name,
    score: best.score,
    content,
    header,
    keepOut,
    cards: [
      ...best.slots.map(
        ({ card, rect, size, role }): Placement => ({
          id: regional[card]!.id,
          rect,
          size: SIZES[size]!,
          role,
          circular: hero !== undefined && role !== 'strip',
          chromeless: wearable && role === 'hero',
          insetTop: role === 'strip' ? 0 : (hero?.insetTop ?? 0),
        }),
      ),
      ...overlays.map((card) => placeOverlay(card, screen, params, bounds, fitScale)),
    ],
    hidden: best.score > NONE ? best.hidden.map((i) => regional[i]!.id) : regional.map((c) => c.id),
  };
}
