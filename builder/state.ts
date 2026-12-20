// What the page edits: the profile, with undo, kept in the browser and in the link. The rest (the screen, what is
// going on in the pretend home) only drives the preview and is never exported.

import schema from '../schema/profile.schema.json';
import { CARD_TYPES, cardType, type Situation } from '../src/cards.ts';
import { cardId, type Profile, type ProfileCard, type ProfilePage } from '../src/profile.ts';
import { makeScreen, type Screen } from '../src/solver.ts';
import { profileMistakes, type Mistake } from '../src/validate.ts';

export const SCREENS: readonly { id: string; name: string; screen: Screen }[] = [
  { id: 'tablet', name: 'Tablet 1280 × 800', screen: makeScreen(1280, 800) },
  { id: 'tablet-upright', name: 'Tablet upright 800 × 1280', screen: makeScreen(800, 1280) },
  { id: 'tablet-small', name: 'Small tablet 1024 × 600', screen: makeScreen(1024, 600) },
  { id: 'tv', name: 'TV 1920 × 1080', screen: makeScreen(1920, 1080) },
  { id: 'phone', name: 'Phone 412 × 892', screen: makeScreen(412, 892) },
  { id: 'wide', name: 'Display 800 × 480', screen: makeScreen(800, 480) },
  { id: 'square', name: 'Square 480 × 480', screen: makeScreen(480, 480) },
  { id: 'round', name: 'Round 466 × 466', screen: makeScreen(466, 466, 'round', 1.94) },
  { id: 'small', name: 'Small 240 × 280', screen: makeScreen(240, 280) },
];

export interface View {
  screen: string;
  custom: { width: number; height: number; scale: number; round: boolean };
  /** -1 for home, else an index into `pages`. */
  page: number;
  /** The card being edited. */
  card: string | null;
  /** What each card has to say in the preview; 'none' for nothing. The everyday situation when left out. */
  now: Record<string, string>;
  /** Card types the pretend home has besides the listed ones. */
  others: string[];
}

const SCHEMA_URL = 'https://mosaic-home.github.io/mosaic-home-layouts/profile.schema.json';
const STORAGE_KEY = 'mh-layout-builder';

const fresh = (): Profile => ({
  $schema: SCHEMA_URL,
  mosaic_profile: 1,
  name: 'My display',
  cards: [{ type: 'clock' }, { type: 'climate' }, { type: 'lights' }, { type: 'calendar' }],
});

let profile: Profile = fresh();
export const view: View = { screen: 'tablet', custom: { width: 1280, height: 720, scale: 1, round: false }, page: -1, card: null, now: {}, others: [] };
const undoStack: string[] = [];
const redoStack: string[] = [];
/** Edits of the same field in a row are undone together. */
let lastEdit = '';

export const getProfile = (): Profile => profile;
export const canUndo = (): boolean => undoStack.length > 0;
export const canRedo = (): boolean => redoStack.length > 0;

type Listener = (source?: string) => void;
const listeners: Listener[] = [];
export const onChange = (fn: Listener): void => void listeners.push(fn);

/** `source` names the panel the change came from, which then keeps its controls (and the focus) as they are. */
export function changed(source?: string): void {
  if (view.page >= (profile.pages?.length ?? 0)) view.page = -1;
  if (!currentCards().some((c) => cardId(c) === view.card)) view.card = null;
  for (const fn of listeners) fn(source);
  save();
}

/** Keys in the format's order, and nothing that says nothing. */
function tidy(p: Profile): Profile {
  const { $schema, mosaic_profile, name, settings, cards, pages, entities, ...rest } = p;
  return {
    ...($schema && { $schema }),
    mosaic_profile,
    ...(name && { name }),
    ...(settings && Object.keys(settings).length > 0 && { settings }),
    ...(cards && { cards }),
    ...(pages && pages.length > 0 && { pages }),
    ...(entities && { entities }),
    ...rest,
  };
}

export function edit(change: (p: Profile) => void, options: { source?: string; field?: string } = {}): void {
  const before = JSON.stringify(profile);
  const next = structuredClone(profile);
  change(next);
  profile = tidy(next);
  if (JSON.stringify(profile) !== before) {
    if (!options.field || options.field !== lastEdit) undoStack.push(before);
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
    lastEdit = options.field ?? '';
  }
  changed(options.source);
}

export function replaceProfile(next: Profile, source?: string, field?: string): void {
  edit((p) => {
    for (const key of Object.keys(p)) delete (p as unknown as Record<string, unknown>)[key];
    Object.assign(p, structuredClone(next));
  }, { source, field });
}

export const startOver = (): void => replaceProfile(fresh());

function step(from: string[], to: string[]): void {
  const state = from.pop();
  if (!state) return;
  to.push(JSON.stringify(profile));
  profile = JSON.parse(state) as Profile;
  lastEdit = '';
  changed();
}
export const undo = (): void => step(undoStack, redoStack);
export const redo = (): void => step(redoStack, undoStack);

// The page on show ----------------------------------------------------------------------------------------------

export const currentPage = (): ProfilePage | undefined => (view.page < 0 ? undefined : profile.pages?.[view.page]);
export const currentCards = (): readonly ProfileCard[] => (view.page < 0 ? profile.cards : currentPage()?.cards) ?? [];

/** Changes the cards of the page on show. */
export function editCards(change: (cards: ProfileCard[]) => ProfileCard[] | void, options?: { source?: string; field?: string }): void {
  edit((p) => {
    const owner = view.page < 0 ? p : p.pages?.[view.page];
    if (owner) owner.cards = change(owner.cards ?? []) ?? owner.cards ?? [];
  }, options);
}

/** A new id for a second card of a type. */
export function freeId(type: string, cards: readonly ProfileCard[]): string | undefined {
  const used = new Set(cards.map(cardId));
  if (!used.has(type)) return undefined;
  let n = 2;
  while (used.has(`${type}_${n}`)) n++;
  return `${type}_${n}`;
}

/** The home's cards that home's list doesn't name. */
export const otherCards = (): ProfileCard[] => {
  const named = new Set((profile.cards ?? []).map(cardId));
  return view.others.filter((t) => !named.has(t)).map((type) => ({ type }));
};

export function situationOf(id: string, type: string): Situation | null {
  const kind = cardType(type);
  if (!kind) return null;
  const chosen = view.now[id];
  // An overlay covers the other cards, so it shows only when asked for.
  if (chosen === 'none' || (!chosen && kind.overlay)) return null;
  return kind.situations.find((s) => s.id === chosen) ?? kind.situations[0];
}

export function currentScreen(): Screen {
  const known = SCREENS.find((s) => s.id === view.screen);
  if (known) return known.screen;
  const { width, height, scale, round } = view.custom;
  const side = Math.min(width, height);
  return round ? makeScreen(side, side, 'round', scale) : makeScreen(width, height, 'rect', scale);
}

// Reading and writing --------------------------------------------------------------------------------------------

export const toJson = (): string => `${JSON.stringify(profile, null, 2)}\n`;

export type Read = { profile: Profile } | { mistakes: Mistake[] };

export function readProfile(text: string): Read {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { mistakes: [{ place: 'profile', message: `not valid JSON (${(e as Error).message})` }] };
  }
  const mistakes = profileMistakes(data, schema);
  return mistakes.length ? { mistakes } : { profile: data as Profile };
}

const toBase64 = (text: string): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromBase64 = (text: string): string =>
  new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));

/** The whole profile, in the part of the address that browsers don't send to the server. */
export const link = (): string => `${location.origin}${location.pathname}#layout=${toBase64(JSON.stringify(profile))}`;

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ profile, view: { ...view, card: null } }));
  } catch {
    // Not remembered between visits.
  }
}

function cleanView(v: unknown): void {
  if (typeof v !== 'object' || v === null) return;
  const saved = v as Partial<View>;
  if (saved.screen === 'custom' || SCREENS.some((s) => s.id === saved.screen)) view.screen = saved.screen!;
  const c = saved.custom;
  if (c && [c.width, c.height, c.scale].every((n) => Number.isFinite(n) && n > 0)) view.custom = { ...c, round: !!c.round };
  if (typeof saved.now === 'object' && saved.now) view.now = saved.now;
  if (Array.isArray(saved.others)) view.others = saved.others.filter((t) => CARD_TYPES.some((k) => k.type === t));
}

/** A shared link first, else what was here at the last visit. */
export function load(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { profile?: unknown; view?: unknown } | null;
    if (saved) {
      const read = readProfile(JSON.stringify(saved.profile));
      if ('profile' in read) profile = read.profile;
      cleanView(saved.view);
    }
  } catch {
    // Start fresh.
  }
  const shared = /#layout=([\w-]+)/.exec(location.hash)?.[1];
  if (!shared) return;
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  try {
    const read = readProfile(fromBase64(shared));
    // What was here before stays one undo away.
    if ('profile' in read) replaceProfile(read.profile);
  } catch {
    // A broken link changes nothing.
  }
}
