// A profile and what is going on in the home, turned into the layout of one page.

import { cardType, type Situation } from './cards.ts';
import { applyPreset, presetParams, PRESETS, type Preset } from './presets.ts';
import { defaultParams, reserveOrb, SIZES, solveLayout, type Card, type Layout, type Params, type Screen, type Size } from './solver.ts';

export interface ProfileCard {
  type: string;
  id?: string;
  source?: string;
  sources?: string[];
  size?: 'auto' | 'small' | 'big' | 'glance';
  pin?: boolean;
  always?: boolean;
  hide?: boolean;
}

export interface ProfilePage {
  id?: string;
  name?: string;
  room?: string;
  cards?: ProfileCard[];
}

export type SettingValue = boolean | number | string | string[];

export interface Profile {
  $schema?: string;
  mosaic_profile: 1;
  name?: string;
  settings?: Record<string, SettingValue>;
  cards?: ProfileCard[];
  pages?: ProfilePage[];
  entities?: Record<string, unknown>;
}

/** What a card has to say now; null when it has nothing to show. */
export type Now = (id: string, type: string) => Situation | null;

export const cardId = (card: ProfileCard): string => card.id ?? card.type;
export const pageId = (page: ProfilePage, index: number): string => page.id ?? page.room ?? `page${index + 1}`;

/** How far "show earlier" and "show later" move a card, and the most its place in the list does. */
const ORDER_STEP = 20;

/** An earlier place in the list adds a little: 20 for the first card, down to 2 for the last. */
function orderBias(index: number, count: number): number {
  return count <= 1 ? ORDER_STEP : ORDER_STEP - Math.round((18 * index) / (count - 1));
}

const smaller = (a: Size, b: Size): Size => (SIZES.indexOf(a) <= SIZES.indexOf(b) ? a : b);

function toCard(card: ProfileCard, bias: number, now: Situation, settings: Profile['settings'] = {}): Card | null {
  const kind = cardType(card.type);
  if (!kind) return null;
  const id = cardId(card);
  const listed = (setting: string): boolean => {
    const ids = settings[`layout.${setting}`];
    return Array.isArray(ids) && ids.includes(id);
  };
  if (card.hide || listed('hidden')) return null;

  const small = listed('hint_small');
  let max: Size = kind.max ?? 'expanded';
  let min: Size = 'glance';
  if (card.size === 'small' || small) max = smaller(max, 'compact');
  if (card.size === 'glance') max = 'glance';
  if (card.size === 'big' || (listed('hint_big') && !small)) min = 'normal';

  let order = bias;
  if (listed('order_earlier')) order = Math.min(100, order + ORDER_STEP);
  if (listed('order_later')) order = Math.max(-100, order - ORDER_STEP);

  return {
    id,
    type: card.type,
    priority: now.priority + order,
    sizes: kind.sizes,
    // A card kept small gains nothing from more space, so it never takes a large region.
    growth: SIZES.indexOf(max) < SIZES.indexOf('normal') ? 0 : kind.growth,
    max,
    min: smaller(min, max),
    pin: (card.pin ?? false) || settings['layout.pinned'] === id,
    // A card asked to be large is a full card while it shows, never a chip: so it is kept on screen too.
    keepVisible: (now.keep ?? false) || (card.always ?? false) || listed('hint_always') || SIZES.indexOf(smaller(min, max)) >= SIZES.indexOf('normal'),
    overlay: kind.overlay ?? false,
  };
}

const listOf = (settings: Profile['settings'], setting: string): string[] => {
  const ids = settings?.[`layout.${setting}`];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
};

const present = <T>(v: T | null): v is T => v !== null;

/**
 * The cards that compete for a page: home when `page` is undefined. `others` are cards the home has that the
 * profile doesn't name; they follow the named ones.
 */
export function pageCards(profile: Profile, page: ProfilePage | undefined, others: readonly ProfileCard[], now: Now): Card[] {
  const named = profile.cards ?? [];
  const bias = (id: string): number => {
    const i = named.findIndex((c) => cardId(c) === id);
    return i < 0 ? 0 : orderBias(i, named.length);
  };
  const make = (card: ProfileCard): Card | null => {
    const situation = now(cardId(card), card.type);
    return situation && toCard(card, bias(cardId(card)), situation, profile.settings);
  };
  if (!page) return [...named, ...others.filter((o) => !named.some((c) => cardId(c) === cardId(o)))].map(make).filter(present);
  return (page.cards ?? [])
    .filter((card) => !card.hide)
    .map((card) => {
      // One of home's cards is that same card, with the page's wishes on top.
      const home = named.find((c) => cardId(c) === cardId(card) && c.type === card.type);
      return make({ ...home, ...card, always: true, hide: false });
    })
    .filter(present);
}

const TEXT_SCALE: Record<string, number> = { large: 1.25, larger: 1.5 };

export const presetOf = (profile: Profile): Preset => PRESETS.find((p) => p.id === profile.settings?.['layout.preset']) ?? PRESETS[0]!;

/** Width in dp of the button at the header's left end that opens the rooms. */
const ROOMS_BUTTON = 112;

export interface LayoutOptions {
  /** A page with its own cards: a title bar takes the header row, and there are no chips. The profile's preset is for home only. */
  titled?: boolean;
  /** The home has a Rooms button in the header. */
  rooms?: boolean;
  /** The home has Assist, so the voice button may take its place. */
  assist?: boolean;
  /** Instead of the profile's. */
  preset?: Preset;
  previous?: Layout;
}

export interface PageLayout {
  /** The screen with the text size applied. */
  screen: Screen;
  params: Params;
  layout: Layout;
}

export function layoutPage(profile: Profile, cards: readonly Card[], on: Screen, options: LayoutOptions = {}): PageLayout {
  const settings = profile.settings ?? {};
  const preset = options.preset ?? (options.titled ? PRESETS[0]! : presetOf(profile));
  let text = TEXT_SCALE[String(settings['display.text_size'])] ?? 1;
  if (on.class === 'wearable') text = 1 + (text - 1) * 0.4; // its one card is large already
  const screen = { ...on, scale: on.scale * text };

  let params = presetParams(defaultParams(screen), preset);
  const most = Number(settings['layout.max_widgets'] ?? 0);
  if (most > 0) params = { ...params, maxRegions: Math.min(params.maxRegions, most) };
  const orb = (settings['display.voice_button'] ?? 'orb') === 'orb' && (settings['assist.enabled'] ?? true) === true;
  if (options.titled && params.headerHeight > 0) {
    const bar = Math.round((screen.class === 'phone' ? 48 : 56) * screen.scale);
    params = { ...params, headerHeight: Math.trunc(params.margin / 2) + bar, headerReserveRight: 0, allowStrip: false };
  }
  if (options.assist && orb && !options.titled) params = reserveOrb(params, screen);
  if (options.rooms && !options.titled && params.headerHeight > 0) {
    params = { ...params, headerReserveLeft: Math.round(ROOMS_BUTTON * params.sizeScale * params.headerScale * screen.scale) };
  }

  // A preset may let cards that should stay visible go, but not one the person asked to see always, or large.
  const small = listOf(settings, 'hint_small');
  const wished = (profile.cards ?? []).filter((c) => !c.hide && (c.always || (c.size === 'big' && !small.includes(cardId(c)))));
  const always = new Set([...wished.map(cardId), ...listOf(settings, 'hint_always'), ...listOf(settings, 'hint_big').filter((id) => !small.includes(id))]);
  const claims = cards.map((c) => applyPreset(c, preset)).map((c) => (always.has(c.id) ? { ...c, keepVisible: true } : c));
  const layout = solveLayout(screen, params, claims, options.previous);
  if (settings['layout.music_left'] === false && screen.width > screen.height && screen.shape !== 'round') {
    // The hero on the right: regions are mirrored, chips stay put.
    const { x, w } = layout.content;
    for (const p of layout.cards) if (p.role === 'hero' || p.role === 'secondary') p.rect = { ...p.rect, x: 2 * x + w - p.rect.x - p.rect.w };
  }
  return { screen, params, layout };
}
