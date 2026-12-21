// The layout presets: how each changes the screen's parameters and what cards ask for.

import { SIZES, type Card, type Params, type Size } from './solver.ts';

/** What a preset changes about one card type. */
interface Tweak {
  bias?: number;
  /** Raises the priority to at least this. */
  floor?: number;
  max?: Size;
  growth?: number;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  regionCap?: number;
  regionDelta?: number;
  regionCostScale?: number;
  regionCostOffset?: number;
  stripCostScale?: number;
  areaWeight?: number;
  hiddenPenalty?: number;
  evenness?: number;
  allowStrip?: boolean;
  /** False: cards that should stay visible may be hidden all the same. */
  keepsVisible?: boolean;
  tweaks?: Readonly<Record<string, Tweak>>;
}

export const PRESETS: readonly Preset[] = [
  { id: 'adaptive', name: 'Adaptive', description: "Adapts to what's happening" },
  { id: 'focus', name: 'Focus', description: 'One big thing, the rest as chips', regionCap: 1, stripCostScale: 0.4 },
  {
    id: 'dashboard', name: 'Dashboard', description: 'Everything at once, in even tiles',
    regionDelta: 1, regionCostScale: 0, regionCostOffset: -2.5, areaWeight: 0.7, stripCostScale: 0.6, hiddenPenalty: 0.5, evenness: 0.6,
    tweaks: { clock: { max: 'normal', bias: -8 }, house: { bias: 12 } },
  },
  {
    id: 'split', name: 'Split', description: 'Two even halves',
    regionCap: 2, regionCostOffset: -2, areaWeight: 0.6, evenness: 1.2, stripCostScale: 0.4,
  },
  {
    id: 'ambient', name: 'Ambient', description: 'Just the clock, until it matters',
    regionCap: 1, allowStrip: false, keepsVisible: false,
    tweaks: { clock: { floor: 80 }, timers: { growth: 1 }, alerts: { growth: 1 } },
  },
  {
    id: 'media', name: 'Media', description: "Music first whenever it's on",
    areaWeight: 1.8, hiddenPenalty: 0.5,
    tweaks: { media: { floor: 88 } },
  },
  {
    id: 'slim_media', name: 'Slim music', description: 'Music in a narrow column',
    hiddenPenalty: 0.5,
    tweaks: { media: { bias: -30, max: 'normal', growth: 0.05 } },
  },
];

const f = Math.fround;

export function presetParams(base: Params, p: Preset): Params {
  let maxRegions = base.maxRegions > 1 ? base.maxRegions + (p.regionDelta ?? 0) : base.maxRegions;
  if (p.regionCap) maxRegions = Math.min(maxRegions, p.regionCap);
  return {
    ...base,
    maxRegions: Math.max(1, maxRegions),
    regionCost: f(f(base.regionCost * f(p.regionCostScale ?? 1)) + f(p.regionCostOffset ?? 0)),
    stripCostScale: f(base.stripCostScale * f(p.stripCostScale ?? 1)),
    areaWeight: f(p.areaWeight ?? 1.5),
    hiddenPenalty: f(base.hiddenPenalty + f(p.hiddenPenalty ?? 0)),
    evenness: f(base.evenness + f(p.evenness ?? 0)),
    allowStrip: base.allowStrip && (p.allowStrip ?? true),
  };
}

export function applyPreset(card: Card, p: Preset): Card {
  const t = p.tweaks?.[card.type] ?? {};
  return {
    ...card,
    priority: Math.max(card.priority + (t.bias ?? 0), t.floor ?? -Infinity),
    max: t.max && SIZES.indexOf(t.max) < SIZES.indexOf(card.max) ? t.max : card.max,
    growth: card.growth === 0 ? 0 : (t.growth ?? card.growth),
    keepVisible: (card.keepVisible ?? false) && (p.keepsVisible ?? true),
  };
}
