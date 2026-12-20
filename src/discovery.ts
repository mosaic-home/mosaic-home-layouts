// Discovery: what a home has (the inventory) and what a display shows of it (the plan), see docs/discovery.md.
// Pure, no dependencies. Strings compare in UTF-8 byte order and fold ASCII case only, so that every
// implementation picks the same entities.

export interface InvFloor {
  id: string;
  name: string;
}

export interface InvArea {
  id: string;
  /** Empty: on no floor. */
  floor: string;
  name: string;
}

export interface InvEntity {
  id: string;
  /** The entity's own area, else its device's; empty for none. */
  area: string;
  deviceClass: string;
  name: string;
  /** Empty: no device. Air quality takes the sensors of one device. */
  device: string;
  deviceName: string;
  /** The unit of measurement, where a rule needs it. */
  unit: string;
  /** A Music Assistant player. */
  musicAssistant: boolean;
  /** An event that reports a ring. */
  press: boolean;
}

export interface InvGroup {
  id: string;
  members: string[];
}

export interface Inventory {
  /** The display's own area id; empty for none. */
  here: string;
  floors: InvFloor[];
  areas: InvArea[];
  entities: InvEntity[];
  /** Every light group, in an area or not, so that nested groups can be followed. */
  groups: InvGroup[];
  /** Entities left out of the inventory for size. */
  truncated: number;
}

export interface Options {
  /** The display's area, by id or name; empty: the inventory's own. */
  area: string;
  /** Never picked: entity ids, and area ids or names (everything in them, and the area on the house map). */
  exclude: readonly string[];
  maxLights: number;
  maxPlayers: number;
  /** Stand-ins: Music Assistant players of other areas. */
  maxStandIns: number;
  /** Players that can only be chosen by hand. */
  maxSwitchable: number;
  maxClimate: number;
  maxPower: number;
  maxCameras: number;
  maxScenes: number;
  maxCalendars: number;
  maxCovers: number;
  maxLocks: number;
  maxDoors: number;
  /** Suggested alerts in all. */
  maxAlerts: number;
  /** Of which low batteries. */
  maxBatteries: number;
}

export const DEFAULT_OPTIONS: Options = {
  area: '',
  exclude: [],
  maxLights: 8,
  maxPlayers: 6,
  maxStandIns: 8,
  maxSwitchable: 8,
  maxClimate: 8,
  maxPower: 6,
  maxCameras: 16,
  maxScenes: 6,
  maxCalendars: 6,
  maxCovers: 8,
  maxLocks: 8,
  maxDoors: 8,
  maxAlerts: 16,
  maxBatteries: 8,
};

/** What one area shows on the house map at most, and the map in all. */
export const HOUSE_CAPS = { lights: 6, presence: 2, openings: 3, alerts: 2, areas: 24, entities: 80 } as const;

/** An entity and the name of its room; empty: the display's own room. */
export interface Ref {
  entity: string;
  area: string;
}

export interface Named {
  entity: string;
  name: string;
}

export interface Classed extends Named {
  deviceClass: string;
}

export interface HouseArea {
  id: string;
  name: string;
  lights: Named[];
  presence: string[];
  player: Named | null;
  openings: Classed[];
  climate: string | null;
  temperature: string | null;
  alerts: Classed[];
}

export interface HouseFloor {
  /** Null: the areas on no floor, or the only floor of a home without floors. */
  id: string | null;
  name: string;
  level: number;
  areas: HouseArea[];
}

/** What a suggested alert watches: a sensor, a cover left open, a low battery, a sensor gone offline. */
export type AlertKind = 'b' | 'c' | 'l' | 'o';

export interface AlertSuggestion extends Classed {
  kind: AlertKind;
}

export interface Doorbell {
  entity: string;
  name: string;
  camera: string | null;
  motion: string | null;
}

export interface Appliance {
  entity: string;
  name: string;
  /** A timestamp sensor for when it finishes. */
  finish: string | null;
  icon: 'dishwasher' | 'washing-machine' | null;
}

/** The section for leaving the home. Without people it stays empty. */
export interface Leaving {
  people: string[];
  doors: Named[];
  appliances: Appliance[];
  tvs: Ref[];
}

export interface AirIndex {
  aqi: string;
  category: string | null;
  dominant: string | null;
  /** The words the source's entities share. */
  name: string;
}

export interface Plan {
  /** The display's area. */
  area: { id: string; name: string } | null;
  weather: string | null;
  climate: Ref[];
  /** Players of the area: a card each. */
  media: string[];
  /** Music Assistant players of other areas, for when nothing plays in the area. */
  standIns: string[];
  /** Players chosen by hand only. */
  players: string[];
  lights: Ref[];
  power: string[];
  energyToday: string | null;
  air: AirIndex | null;
  airPollutants: string[];
  cameras: Ref[];
  scenes: string[];
  timers: string[];
  calendars: string[];
  covers: string[];
  locks: string[];
  doors: string[];
  reminder: string | null;
  alerts: AlertSuggestion[];
  doorbells: Doorbell[];
  leaving: Leaving;
  /** Empty: no house map. */
  house: HouseFloor[];
}

export class DiscoveryError extends Error {}

export const invEntity = (id: string, rest: Partial<Omit<InvEntity, 'id'>> = {}): InvEntity => ({
  id, area: '', deviceClass: '', name: '', device: '', deviceName: '', unit: '', musicAssistant: false, press: false, ...rest,
});

export const emptyPlan = (): Plan => ({
  area: null, weather: null, climate: [], media: [], standIns: [], players: [], lights: [], power: [], energyToday: null,
  air: null, airPollutants: [], cameras: [], scenes: [], timers: [], calendars: [], covers: [], locks: [], doors: [],
  reminder: null, alerts: [], doorbells: [], leaving: { people: [], doors: [], appliances: [], tvs: [] }, house: [],
});

export const isEmpty = (p: Plan): boolean =>
  [p.weather, p.energyToday, p.air, p.reminder].every((v) => v === null) && [
    p.climate, p.media, p.standIns, p.players, p.lights, p.power, p.airPollutants, p.cameras, p.scenes, p.timers, p.calendars,
    p.covers, p.locks, p.doors, p.alerts, p.doorbells, p.leaving.people, p.house,
  ].every((v) => v.length === 0);

// ---- Strings ----

/** UTF-8 byte order, which is code point order. */
export function compareBytes(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const x = a.codePointAt(i)!;
    const y = b.codePointAt(j)!;
    if (x !== y) return x < y ? -1 : 1;
    i += x > 0xffff ? 2 : 1;
    j += y > 0xffff ? 2 : 1;
  }
  return Number(i < a.length) - Number(j < b.length);
}

const byId = (a: { id: string }, b: { id: string }): number => compareBytes(a.id, b.id);

/** Lower case for A to Z only. */
const lower = (s: string): string => s.replace(/[A-Z]+/g, (m) => m.toLowerCase());

/** Case, spaces, underscores, dashes and tabs ignored. */
const norm = (s: string): string => lower(s.replace(/[ _\-\t]/g, ''));

const domainOf = (id: string): string => {
  const dot = id.indexOf('.');
  return dot < 0 ? id : id.slice(0, dot);
};
const objectId = (id: string): string => id.slice(id.indexOf('.') + 1);

const trim = (s: string): string => s.replace(/^[ \t]+|[ \t]+$/g, '');
const mentions = (text: string, words: readonly string[]): boolean => words.some((w) => lower(text).includes(w));
const atoi = (s: string): number => Number(/^[ \t\n\v\f\r]*([+-]?[0-9]+)/.exec(s)?.[1] ?? 0);
const cap = <T>(list: T[], max: number): T[] => (list.length > max ? list.slice(0, max) : list);
const orNull = (s: string | undefined): string | null => s || null;

const isWordChar = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9_]/.test(c);

/** One of the words as a whole word (letters, digits and underscores), case ignored. */
function hasWholeWord(text: string, words: readonly string[]): boolean {
  const t = lower(text);
  return words.some((word) => {
    for (let at = t.indexOf(word); at >= 0; at = t.indexOf(word, at + 1)) {
      if (!isWordChar(t[at - 1]) && !isWordChar(t[at + word.length])) return true;
    }
    return false;
  });
}

/** Drops the first of the words that ends a name as words of its own ("Gate Ring", not "Spring"), with the spaces before it. */
function stripSuffixWords(name: string, words: readonly string[]): string {
  const t = trim(name);
  const l = lower(t);
  const word = words.find((w) => l === w || l.endsWith(` ${w}`));
  return word === undefined ? t : trim(t.slice(0, t.length - word.length));
}

// ---- The inventory ----

const INVENTORY_VERSION = 1;

/** Reads the text form. Throws a DiscoveryError when the header is missing, the version is newer or the END line is missing. */
export function parseInventory(text: string): Inventory {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  let i = 0;
  while (i < lines.length && lines[i] === '') i += 1;
  const header = lines[i];
  if (header === undefined || !header.startsWith('MOSAIC-INV ')) throw new DiscoveryError('not a Mosaic inventory (no MOSAIC-INV header)');
  const version = atoi(header.slice(11));
  if (version > INVENTORY_VERSION) throw new DiscoveryError(`inventory version ${version} is newer than this reader knows`);
  if (version < 1) throw new DiscoveryError('inventory version is missing or invalid');
  const inv: Inventory = { here: '', floors: [], areas: [], entities: [], groups: [], truncated: 0 };
  for (i += 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (line === '') continue;
    const f = line.split('\t');
    const at = (n: number): string => f[n] ?? '';
    switch (f[0]) {
      case 'H':
        inv.here = at(1);
        break;
      case 'F':
        if (at(1)) inv.floors.push({ id: at(1), name: at(2) });
        break;
      case 'A':
        if (at(1)) inv.areas.push({ id: at(1), floor: at(2), name: at(3) });
        break;
      case 'E':
        if (at(1).includes('.')) {
          inv.entities.push({
            id: at(1), area: at(2), musicAssistant: at(3).includes('m'), press: at(3).includes('r'), deviceClass: at(4),
            name: at(5), device: at(6), deviceName: at(7), unit: at(8),
          });
        }
        break;
      case 'G':
        if (at(1)) inv.groups.push({ id: at(1), members: at(2).split(',').filter(Boolean) });
        break;
      case 'END':
        inv.truncated = atoi(at(1));
        return inv;
    }
  }
  throw new DiscoveryError('inventory cut short (no END line)');
}

// ---- Picking ----

/** Lights that light the display or a device, not the room: a panel's backlight, an LED ring. */
export function isIndicatorLight(id: string, name: string): boolean {
  if (!id.startsWith('light.')) return false;
  const hay = `${norm(objectId(id))}|${norm(name)}`;
  return ['backlight', 'ledring', 'statusled', 'indicatorled', 'indicatorlight'].some((w) => hay.includes(w));
}

/** Every light a group covers, through nested groups. */
function covered(id: string, groups: ReadonlyMap<string, readonly string[]>): Set<string> {
  const out = new Set<string>();
  const seen = new Set<string>();
  const stack = [id];
  for (let cur = stack.pop(); cur !== undefined; cur = stack.pop()) {
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const m of groups.get(cur) ?? []) {
      out.add(m);
      stack.push(m);
    }
  }
  out.delete(id);
  return out;
}

/**
 * A group shows the lights it covers. When the single lights fit in `max`, they stay and the groups covering
 * any of them go; otherwise the outermost groups stay and the singles they cover go. Of groups covering each
 * other, the bigger stays, then the lower id.
 */
export function dedupeGroups(lights: readonly string[], max: number, groupList: readonly InvGroup[]): string[] {
  const groups = new Map<string, readonly string[]>();
  for (const g of groupList) if (!groups.has(g.id)) groups.set(g.id, g.members);
  const grouped = lights.filter((l) => groups.has(l));
  const singles = lights.filter((l) => !groups.has(l));
  if (grouped.length === 0) return [...lights];
  const covers = new Map(grouped.map((g) => [g, covered(g, groups)]));
  if (singles.length <= max) return [...singles, ...grouped.filter((g) => !singles.some((s) => covers.get(g)!.has(s)))];
  const inner = (g: string): boolean =>
    grouped.some((o) => {
      if (o === g || !covers.get(o)!.has(g)) return false;
      if (!covers.get(g)!.has(o)) return true;
      const so = covers.get(o)!.size;
      const sg = covers.get(g)!.size;
      return so > sg || (so === sg && compareBytes(o, g) < 0);
    });
  const outer = grouped.filter((g) => !inner(g));
  const all = new Set(outer.flatMap((g) => [...covers.get(g)!]));
  return [...outer, ...singles.filter((s) => !all.has(s))];
}

interface Picker {
  options: Options;
  inventory: Inventory;
  /** The display's area; null: none, so everything counts as its own. */
  area: InvArea | null;
  excludedAreas: Set<string>;
  /** Entities that may be picked, by id. */
  usable: InvEntity[];
  byDomain(domain: string): InvEntity[];
  inArea(e: InvEntity): boolean;
  /** The name of the entity's room; empty for none. */
  areaName(e: InvEntity): string;
  /** The area's own, or all of them when it has none (`fallback`). */
  scoped(all: InvEntity[]): { list: InvEntity[]; fallback: boolean };
}

function makePicker(inventory: Inventory, options: Options): Picker {
  const excludedAreas = new Set<string>();
  for (const a of inventory.areas) {
    if (options.exclude.some((x) => x !== '' && (norm(x) === norm(a.id) || norm(x) === norm(a.name)))) excludedAreas.add(a.id);
  }
  const usable = inventory.entities
    .filter((e) => !options.exclude.includes(e.id) && !isIndicatorLight(e.id, e.name) && !excludedAreas.has(e.area))
    .sort(byId);
  const wanted = norm(options.area || inventory.here);
  const area = (wanted && inventory.areas.find((a) => norm(a.id) === wanted || norm(a.name) === wanted)) || null;
  const names = new Map<string, string>();
  for (const a of inventory.areas) if (!names.has(a.id)) names.set(a.id, a.name);
  const picker: Picker = {
    options, inventory, area, excludedAreas, usable,
    byDomain: (domain) => usable.filter((e) => domainOf(e.id) === domain),
    inArea: (e) => area === null || e.area === area.id,
    areaName: (e) => (e.area ? names.get(e.area) ?? '' : ''),
    scoped: (all) => {
      const list = all.filter(picker.inArea);
      return list.length > 0 || area === null || all.length === 0 ? { list, fallback: false } : { list: all, fallback: true };
    },
  };
  return picker;
}

const ids = (list: readonly InvEntity[]): string[] => list.map((e) => e.id);
const label = (e: InvEntity): string => norm(e.name || objectId(e.id));
const friendly = (e: InvEntity): string => e.name || e.id;

/** Music Assistant players first, then by id. */
const massFirst = (a: InvEntity, b: InvEntity): number =>
  a.musicAssistant !== b.musicAssistant ? Number(b.musicAssistant) - Number(a.musicAssistant) : compareBytes(a.id, b.id);

/** A browser's own player, which is not a speaker to stand in. */
function isBrowser(e: InvEntity): boolean {
  const oid = lower(objectId(e.id));
  return (oid.startsWith('web') && oid.length > 3 && ' _('.includes(oid[3]!)) || lower(e.name).startsWith('web (');
}

function pickMedia(p: Picker, plan: Plan): void {
  const o = p.options;
  const all = p.byDomain('media_player');
  const { list: scope, fallback } = p.scoped(all);
  // A Music Assistant player replaces the player it wraps: the same name.
  const wrapped = new Set(scope.filter((e) => e.musicAssistant).map(label));
  const media = cap(scope.filter((e) => e.musicAssistant || !wrapped.has(label(e))).sort(massFirst), o.maxPlayers);
  plan.media = ids(media);
  if (p.area === null || fallback) return;
  const taken = new Set(media.map((e) => objectId(e.id)));
  plan.standIns = cap(all.filter((e) => e.musicAssistant && !isBrowser(e) && !p.inArea(e) && !taken.has(objectId(e.id))).map((e) => e.id), o.maxStandIns);
  for (const id of plan.standIns) taken.add(objectId(id));
  const house = new Set(all.filter((e) => e.musicAssistant).map(label));
  plan.players = cap(
    all.filter((e) => !p.inArea(e) && !taken.has(objectId(e.id)) && (e.musicAssistant || !house.has(label(e)))).map((e) => e.id),
    o.maxSwitchable,
  );
}

function pickLights(p: Picker, plan: Plan): void {
  const { list: scope, fallback } = p.scoped(p.byDomain('light'));
  const max = p.options.maxLights;
  const picked = cap(dedupeGroups(ids(scope), max, p.inventory.groups).sort(compareBytes), max);
  const spansAreas = p.area === null || fallback;
  plan.lights = picked.map((id) => ({ entity: id, area: spansAreas ? p.areaName(scope.find((e) => e.id === id)!) : '' }));
}

function pickCameras(p: Picker, plan: Plan): void {
  // The display's room first, then by room name (none last) and name.
  const keyed = p.byDomain('camera').map((e) => {
    const room = p.areaName(e);
    return { e, other: Number(p.area !== null && !p.inArea(e)), noRoom: Number(room === ''), room: lower(room), name: lower(friendly(e)) };
  });
  keyed.sort((a, b) => a.other - b.other || a.noRoom - b.noRoom || compareBytes(a.room, b.room) || compareBytes(a.name, b.name));
  plan.cameras = cap(keyed, p.options.maxCameras).map(({ e }) => ({ entity: e.id, area: p.areaName(e) }));
}

// ---- Air quality ----

/** Pollutants, most useful first. */
const POLLUTANTS = [
  'pm25', 'pm10', 'nitrogen_dioxide', 'ozone', 'pm1', 'sulphur_dioxide', 'carbon_monoxide', 'carbon_dioxide',
  'volatile_organic_compounds', 'volatile_organic_compounds_parts', 'nitrogen_monoxide', 'nitrous_oxide',
];
const GENERIC_WORDS = new Set(['aqi', 'air', 'quality', 'index', 'category', 'dominant', 'pollutant', 'level', 'the', 'of']);
const pollutantRank = (deviceClass: string): number => POLLUTANTS.indexOf(deviceClass);

/** Sensors of one device belong together; one without a device stands alone. */
const sourceOf = (e: InvEntity): string => e.device || `entity:${e.id}`;

/** The leading words every name shares, never a name's last word. */
function commonPrefix(names: readonly string[]): string {
  if (names.length < 2) return '';
  const split = names.map((n) => n.split(/[ \t\n]+/).filter(Boolean));
  const out: string[] = [];
  for (const w of split[0]!) {
    const at = out.length;
    if (!split.every((s) => s.length > at + 1 && s[at] === w)) break;
    out.push(w);
  }
  return out.join(' ');
}

/** The distinctive words of a name beyond the prefix, and their initials. */
function tokens(name: string, prefix: string): Set<string> {
  const rest = prefix !== '' && lower(name).startsWith(`${lower(prefix)} `) ? name.slice(prefix.length) : name;
  const words = lower(rest).match(/[a-z0-9]+/g) ?? [];
  const out = new Set(words.filter((w) => !GENERIC_WORDS.has(w)));
  if (words.length > 1) out.add(words.map((w) => w.charAt(0)).join(''));
  return out;
}

/** The main index of one source with its pollutants; without an index, the area's own pollutant sensors. */
function pickAirQuality(p: Picker, plan: Plan): void {
  const sensors = p.byDomain('sensor');
  const sources = new Set(p.scoped(sensors.filter((e) => e.deviceClass === 'aqi')).list.map(sourceOf));
  const inScope = sensors.filter((e) => sources.has(sourceOf(e)));
  const first = inScope.find((e) => e.deviceClass === 'aqi');
  if (!first) {
    if (p.area !== null) plan.airPollutants = ids(sensors.filter((e) => p.inArea(e) && pollutantRank(e.deviceClass) >= 0));
    return;
  }
  const members = inScope.filter((e) => sourceOf(e) === sourceOf(first));
  const prefix = commonPrefix(members.map(friendly));
  const aqis = members.filter((e) => e.deviceClass === 'aqi');
  const enums = members.filter((e) => e.deviceClass === 'enum');
  const dominants = enums.filter((e) => mentions(friendly(e), ['pollutant']));
  const categories = enums.filter((e) => !dominants.includes(e) && mentions(friendly(e), ['categor', 'level', 'band', 'index']));
  const match = (aqi: InvEntity, list: InvEntity[]): InvEntity | null => {
    if (list.length === 1 && aqis.length === 1) return list[0]!;
    const own = tokens(friendly(aqi), prefix);
    return list.find((s) => [...tokens(friendly(s), prefix)].some((w) => own.has(w))) ?? null;
  };
  const universal = (e: InvEntity): boolean => mentions(friendly(e), ['universal', 'uaqi']);
  // The main index: one with a category, a regional one before a universal one.
  const indexes = aqis.map((aqi) => ({ aqi, category: match(aqi, categories), dominant: match(aqi, dominants) }));
  indexes.sort((a, b) =>
    Number(b.category !== null) - Number(a.category !== null) || Number(universal(a.aqi)) - Number(universal(b.aqi)) || byId(a.aqi, b.aqi));
  const main = indexes[0]!;
  plan.air = { aqi: main.aqi.id, category: main.category?.id ?? null, dominant: main.dominant?.id ?? null, name: prefix };
  const pollutants = members.filter((e) => pollutantRank(e.deviceClass) >= 0);
  pollutants.sort((a, b) => pollutantRank(a.deviceClass) - pollutantRank(b.deviceClass) || byId(a, b));
  plan.airPollutants = ids(pollutants);
}

// ---- Lists ----

const PRESENCE = ['occupancy', 'motion', 'presence'];
const OPENING = ['door', 'window', 'garage_door', 'opening'];
const ALERTING = ['moisture', 'smoke', 'gas', 'carbon_monoxide', 'safety', 'problem'];
const CRITICAL = ['moisture', 'smoke', 'gas', 'carbon_monoxide', 'safety'];
const OPENING_COVER = ['garage', 'door', 'gate'];

function pickLists(p: Picker, plan: Plan): void {
  const o = p.options;
  const scopedIds = (list: InvEntity[], max: number): string[] => cap(ids(p.scoped(list).list), max);
  plan.scenes = cap(ids(p.byDomain('scene').filter(p.inArea)), o.maxScenes);
  // Timers are for the whole home: one in the kitchen rings for everyone.
  plan.timers = ids(p.byDomain('timer'));
  plan.covers = scopedIds(p.byDomain('cover'), o.maxCovers);
  plan.locks = scopedIds(p.byDomain('lock'), o.maxLocks);
  plan.doors = scopedIds(p.byDomain('binary_sensor').filter((e) => e.deviceClass === 'door' || e.deviceClass === 'garage_door'), o.maxDoors);
  plan.calendars = scopedIds(p.byDomain('calendar'), o.maxCalendars);
  // The reminder list: a to-do list, else a text helper, with "reminder" in its id or name.
  const reminders = ['todo', 'input_text', 'text'].flatMap((d) => p.byDomain(d)).filter((e) => mentions(`${objectId(e.id)} ${e.name}`, ['reminder']));
  plan.reminder = reminders[0]?.id ?? null;
}

function pickEnergy(p: Picker, plan: Plan): void {
  const sensors = p.byDomain('sensor');
  // A lifetime total would be a guess: only a sensor that says it is today's.
  plan.energyToday = sensors.find((e) => e.deviceClass === 'energy' && mentions(`${e.id} ${e.name}`, ['today']))?.id ?? null;
  plan.power = cap(ids(p.scoped(sensors.filter((e) => e.deviceClass === 'power')).list), p.options.maxPower);
}

function pickAlerts(p: Picker, plan: Plan): void {
  const critical: AlertSuggestion[] = [];
  const offline: AlertSuggestion[] = [];
  const openings: AlertSuggestion[] = [];
  const batteries: AlertSuggestion[] = [];
  for (const e of p.usable) {
    const dc = e.deviceClass;
    const suggestion = (kind: AlertKind): AlertSuggestion => ({ kind, entity: e.id, deviceClass: dc, name: e.name });
    const domain = domainOf(e.id);
    if (domain === 'binary_sensor') {
      if (CRITICAL.includes(dc)) {
        critical.push(suggestion('b'));
        offline.push(suggestion('o'));
      } else if (dc === 'door' || dc === 'garage_door' || dc === 'window') openings.push(suggestion('b'));
      else if (dc === 'battery') batteries.push(suggestion('l'));
    } else if (domain === 'cover' && OPENING_COVER.includes(dc)) openings.push(suggestion('c'));
    else if (domain === 'sensor' && dc === 'battery' && e.unit === '%') batteries.push(suggestion('l'));
  }
  plan.alerts = cap([...critical, ...openings, ...cap(batteries, p.options.maxBatteries), ...offline], p.options.maxAlerts);
}

// ---- Doorbells ----

function doorbellStem(id: string): string {
  const s = objectId(id);
  const suffix = ['_ding', '_motion', '_live_view', '_last_recording'].find((x) => s.endsWith(x));
  return suffix === undefined ? s : s.slice(0, s.length - suffix.length);
}

const isPress = (e: InvEntity): boolean => {
  const domain = domainOf(e.id);
  if (domain === 'event') return e.deviceClass === 'doorbell' || (e.id.endsWith('_ding') && e.press);
  return domain === 'binary_sensor' && e.id.endsWith('_ding');
};

/** Of one device; without devices, of the same name before the suffix. */
const sameDevice = (a: InvEntity, b: InvEntity): boolean => (a.device && b.device ? a.device === b.device : doorbellStem(a.id) === doorbellStem(b.id));

function pickDoorbells(p: Picker, plan: Plan): void {
  const taken = new Set<string>();
  for (const domain of ['event', 'binary_sensor']) {
    for (const press of p.usable) {
      if (domainOf(press.id) !== domain || !isPress(press)) continue;
      const key = press.device || doorbellStem(press.id);
      if (taken.has(key)) continue;
      taken.add(key);
      // The device's own camera before a live view, a live view before a recording.
      const cameraRank = (e: InvEntity): number => (e.id.endsWith('_last_recording') ? 2 : e.id.endsWith('_live_view') ? 1 : 0);
      const cameras = p.usable.filter((c) => domainOf(c.id) === 'camera' && sameDevice(c, press));
      const camera = cameras.reduce<InvEntity | null>((best, c) => (best === null || cameraRank(c) < cameraRank(best) ? c : best), null);
      // Motion at the door: a binary sensor before an event.
      const isMotion = (m: InvEntity): boolean => sameDevice(m, press) && (m.deviceClass === 'motion' || m.id.endsWith('_motion'));
      const motion = ['binary_sensor', 'event'].map((d) => p.usable.find((m) => domainOf(m.id) === d && isMotion(m))).find(Boolean);
      const name = press.deviceName || stripSuffixWords(friendly(press), ['doorbell press', 'button press', 'pressed', 'ding', 'ring']);
      plan.doorbells.push({ entity: press.id, name: name || friendly(press), camera: camera?.id ?? null, motion: motion?.id ?? null });
    }
  }
}

// ---- Leaving ----

/** Things with a door that is no way out of the home. */
const NOT_EXITS = ['dishwasher', 'washer', 'washing', 'dryer', 'oven', 'fridge', 'freezer', 'microwave', 'car', 'cabinet', 'cupboard', 'mailbox', 'letterbox'];
const EXIT_NAMES = ['front', 'entrance', 'entry', 'main', 'garage', 'porch', 'back', 'side', 'patio', 'garden', 'hall', 'hallway'];
const EXIT_AREAS = ['entrance', 'entry', 'hall', 'hallway', 'porch', 'garage', 'lobby', 'foyer'];
const STATE_SUFFIXES = ['_operation_state', '_machine_state', '_job_state', '_run_state', '_program_state'];
const FINISH_WORDS = ['remaining_program_time', 'finish_time', 'completion_time', 'end_time', 'finishes_at'];

const isApplianceState = (id: string): boolean => id.startsWith('sensor.') && STATE_SUFFIXES.some((s) => id.replace(/_[0-9]+$/, '').endsWith(s));

function pickLeaving(p: Picker, plan: Plan): void {
  const people = p.byDomain('person').map((e) => e.id);
  if (people.length === 0) return;
  const doors: Named[] = [];
  for (const e of p.usable) {
    const domain = domainOf(e.id);
    const dc = e.deviceClass;
    const sensor = domain === 'binary_sensor' && (dc === 'door' || dc === 'garage_door');
    const cover = domain === 'cover' && OPENING_COVER.includes(dc);
    // A garage door made from a template often has no device class: the name says it.
    const named = domain === 'cover' && dc === '' && mentions(`${e.id} ${e.name}`, ['garage', 'gate']);
    if (!sensor && !cover && !named) continue;
    const name = friendly(e);
    if (hasWholeWord(name, NOT_EXITS) || hasWholeWord(e.id.replaceAll('_', ' '), NOT_EXITS)) continue;
    if (!hasWholeWord(name, EXIT_NAMES) && !hasWholeWord(p.areaName(e), EXIT_AREAS) && !cover && !named) continue;
    doors.push({ entity: e.id, name });
  }
  // One appliance per device: its state sensor, and a finish time of the same device.
  const states = new Map<string, InvEntity>();
  for (const e of p.usable) {
    const device = e.device || e.id;
    if (isApplianceState(e.id) && !states.has(device)) states.set(device, e);
  }
  const appliances = [...states].map(([device, state]): Appliance => {
    const finish = p.usable.find((x) => x.id.startsWith('sensor.') && FINISH_WORDS.some((w) => x.id.includes(w)) && x.deviceClass === 'timestamp' && x.device === device);
    const name = stripSuffixWords(friendly(state), ['operation state', 'machine state', 'job state', 'run state', 'programme state', 'program state']);
    const hay = lower(`${state.id} ${name}`);
    const icon = hay.includes('dish') ? 'dishwasher' : ['wash', 'dryer', 'laundry'].some((w) => hay.includes(w)) ? 'washing-machine' : null;
    return { entity: state.id, name, finish: finish?.id ?? null, icon };
  });
  const tvs = p.byDomain('media_player').filter((e) => e.deviceClass === 'tv').map((e) => ({ entity: e.id, area: p.areaName(e) }));
  plan.leaving = { people, doors, appliances, tvs };
}

// ---- The house map ----

const entityCount = (a: HouseArea): number =>
  a.lights.length + a.presence.length + a.openings.length + a.alerts.length + Number(a.player !== null) + Number(a.climate !== null) + Number(a.temperature !== null);

function houseArea(p: Picker, area: InvArea): HouseArea {
  const here = p.usable.filter((e) => e.area === area.id);
  const of = (domain: string): InvEntity[] => here.filter((e) => domainOf(e.id) === domain);
  const binary = (classes: readonly string[]): InvEntity[] => of('binary_sensor').filter((e) => classes.includes(e.deviceClass));
  const classed = (e: InvEntity): Classed => ({ entity: e.id, name: e.name, deviceClass: e.deviceClass });
  const lights = of('light');
  const picked = cap(dedupeGroups(ids(lights), HOUSE_CAPS.lights, p.inventory.groups), HOUSE_CAPS.lights);
  // A Music Assistant player wraps the native ones.
  const player = of('media_player').sort(massFirst)[0];
  const climate = of('climate')[0];
  const temperature = climate ? undefined : of('sensor').find((e) => e.deviceClass === 'temperature');
  return {
    id: area.id,
    name: area.name,
    lights: picked.map((id) => ({ entity: id, name: lights.find((e) => e.id === id)?.name ?? '' })),
    presence: binary(PRESENCE).slice(0, HOUSE_CAPS.presence).map((e) => e.id),
    player: player ? { entity: player.id, name: player.name } : null,
    openings: binary(OPENING).slice(0, HOUSE_CAPS.openings).map(classed),
    climate: climate?.id ?? null,
    temperature: temperature?.id ?? null,
    alerts: binary(ALERTING).slice(0, HOUSE_CAPS.alerts).map(classed),
  };
}

function pickHouse(p: Picker): HouseFloor[] {
  const { floors, areas } = p.inventory;
  if (areas.length === 0) return [];
  let entries = areas.filter((a) => !p.excludedAreas.has(a.id)).map((a) => ({ floor: a.floor, area: houseArea(p, a) }));
  if (entries.length > HOUSE_CAPS.areas) {
    // The areas with the most to show, in their own order.
    const keep = new Set(
      entries.map((x, i) => ({ i, n: entityCount(x.area), id: x.area.id })).sort((a, b) => b.n - a.n || compareBytes(a.id, b.id)).slice(0, HOUSE_CAPS.areas).map((x) => x.i),
    );
    entries = entries.filter((_, i) => keep.has(i));
  }
  // Over the cap: lights go first, down to one an area, then presence sensors.
  const total = (): number => entries.reduce((n, x) => n + entityCount(x.area), 0);
  for (let max = HOUSE_CAPS.lights - 1; max >= 1 && total() > HOUSE_CAPS.entities; max -= 1) {
    for (const { area } of entries) area.lights = area.lights.slice(0, max);
  }
  for (let max = HOUSE_CAPS.presence - 1; max >= 1 && total() > HOUSE_CAPS.entities; max -= 1) {
    for (const { area } of entries) area.presence = area.presence.slice(0, max);
  }
  if (floors.length === 0) return [{ id: null, name: '', level: 0, areas: entries.map((x) => x.area) }];
  // The inventory has no levels: Home Assistant's order, top floor first, is kept by counting down.
  const out = floors
    .map((f, i): HouseFloor => ({ id: f.id, name: f.name, level: floors.length - 1 - i, areas: entries.filter((x) => x.floor === f.id).map((x) => x.area) }))
    .filter((f) => f.areas.length > 0);
  const other = entries.filter((x) => !floors.some((f) => f.id === x.floor)).map((x) => x.area);
  if (other.length > 0) out.push({ id: null, name: 'Other', level: -1, areas: other });
  return out;
}

// ---- Discovery ----

/** Picks what to show from the inventory. The same home gives the same plan. */
export function discover(inventory: Inventory, options: Partial<Options> = {}): Plan {
  const p = makePicker(inventory, { ...DEFAULT_OPTIONS, ...options });
  const plan = emptyPlan();
  if (p.area !== null) plan.area = { id: p.area.id, name: p.area.name };

  // The default integration's names first.
  const weather = p.byDomain('weather');
  plan.weather = ['weather.home', 'weather.forecast_home'].find((id) => weather.some((e) => e.id === id)) ?? weather[0]?.id ?? null;

  // Every thermostat, the area's own first.
  const all = p.byDomain('climate');
  const local = p.scoped(all);
  const climate = p.area !== null && !local.fallback ? [...local.list, ...all.filter((e) => !local.list.includes(e))] : all;
  plan.climate = cap(climate, p.options.maxClimate).map((e) => ({ entity: e.id, area: p.areaName(e) }));

  pickMedia(p, plan);
  pickLights(p, plan);
  pickEnergy(p, plan);
  pickAirQuality(p, plan);
  pickCameras(p, plan);
  plan.house = pickHouse(p);
  pickLists(p, plan);
  pickAlerts(p, plan);
  pickDoorbells(p, plan);
  pickLeaving(p, plan);
  return plan;
}

/** "a, b ,c" as a list: an exclude list written as one line. */
export const parseList = (text: string): string[] => text.split(',').map((s) => s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')).filter(Boolean);

// ---- The plan's text ----

const PLAN_HEADER = 'MOSAIC-PLAN 1';
const clean = (s: string): string => s.replace(/[\t\n\r]/g, ' ');

/** One line per item, in the order of docs/discovery.md. */
export function planText(plan: Plan): string {
  const out = [PLAN_HEADER];
  const line = (...fields: (string | null)[]): void => void out.push(fields.map((f) => clean(f ?? '')).join('\t'));
  if (plan.area) line('H', plan.area.id, plan.area.name);
  if (plan.weather) line('W', plan.weather);
  for (const r of plan.climate) line('C', r.entity, r.area);
  for (const e of plan.media) line('M', e);
  for (const e of plan.standIns) line('S', e);
  for (const e of plan.players) line('P', e);
  for (const r of plan.lights) line('L', r.entity, r.area);
  for (const e of plan.power) line('EP', e);
  if (plan.energyToday) line('ET', plan.energyToday);
  if (plan.air) line('Q', plan.air.aqi, plan.air.category, plan.air.dominant, plan.air.name);
  for (const e of plan.airPollutants) line('QP', e);
  for (const r of plan.cameras) line('K', r.entity, r.area);
  for (const e of plan.scenes) line('SC', e);
  for (const e of plan.timers) line('TI', e);
  for (const e of plan.calendars) line('CA', e);
  for (const e of plan.covers) line('CV', e);
  for (const e of plan.locks) line('LK', e);
  for (const e of plan.doors) line('DR', e);
  if (plan.reminder) line('RM', plan.reminder);
  for (const a of plan.alerts) line('AR', a.kind, a.entity, a.deviceClass, a.name);
  for (const d of plan.doorbells) line('DB', d.entity, d.name, d.camera, d.motion);
  for (const e of plan.leaving.people) line('LP', e);
  for (const d of plan.leaving.doors) line('LD', d.entity, d.name);
  for (const a of plan.leaving.appliances) line('LA', a.entity, a.name, a.finish, a.icon);
  for (const t of plan.leaving.tvs) line('LT', t.entity, t.area);
  for (const f of plan.house) {
    line('F', f.id ?? '-', String(f.level), f.name);
    for (const a of f.areas) {
      line('A', a.id, a.name);
      for (const l of a.lights) line('al', l.entity, l.name);
      for (const e of a.presence) line('ap', e);
      if (a.player) line('am', a.player.entity, a.player.name);
      for (const o of a.openings) line('ao', o.entity, o.deviceClass, o.name);
      if (a.climate) line('ac', a.climate);
      if (a.temperature) line('at', a.temperature);
      for (const x of a.alerts) line('aa', x.entity, x.deviceClass, x.name);
    }
  }
  out.push('END');
  return `${out.join('\n')}\n`;
}

const icon = (s: string): Appliance['icon'] => (s === 'dishwasher' || s === 'washing-machine' ? s : null);

/** Reads the text form. Throws a DiscoveryError when the header is wrong or the END line is missing. */
export function parsePlan(text: string): Plan {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  if (lines[0] !== PLAN_HEADER) throw new DiscoveryError('not a Mosaic plan (no MOSAIC-PLAN header)');
  const plan = emptyPlan();
  for (const line of lines.slice(1)) {
    const f = line.split('\t');
    const kind = f[0]!;
    const at = (n: number): string => f[n] ?? '';
    const a = at(1);
    if (kind === 'END') return plan;
    if (kind === '' || a === '') continue;
    const floor = plan.house.at(-1);
    const area = floor?.areas.at(-1);
    switch (kind) {
      case 'H': plan.area = { id: a, name: at(2) }; break;
      case 'W': plan.weather = a; break;
      case 'C': plan.climate.push({ entity: a, area: at(2) }); break;
      case 'M': plan.media.push(a); break;
      case 'S': plan.standIns.push(a); break;
      case 'P': plan.players.push(a); break;
      case 'L': plan.lights.push({ entity: a, area: at(2) }); break;
      case 'EP': plan.power.push(a); break;
      case 'ET': plan.energyToday = a; break;
      case 'Q': plan.air = { aqi: a, category: orNull(at(2)), dominant: orNull(at(3)), name: at(4) }; break;
      case 'QP': plan.airPollutants.push(a); break;
      case 'K': plan.cameras.push({ entity: a, area: at(2) }); break;
      case 'SC': plan.scenes.push(a); break;
      case 'TI': plan.timers.push(a); break;
      case 'CA': plan.calendars.push(a); break;
      case 'CV': plan.covers.push(a); break;
      case 'LK': plan.locks.push(a); break;
      case 'DR': plan.doors.push(a); break;
      case 'RM': plan.reminder = a; break;
      case 'AR':
        if (/^[bclo]/.test(a) && at(2)) plan.alerts.push({ kind: a[0] as AlertKind, entity: at(2), deviceClass: at(3), name: at(4) });
        break;
      case 'DB': plan.doorbells.push({ entity: a, name: at(2), camera: orNull(at(3)), motion: orNull(at(4)) }); break;
      case 'LP': plan.leaving.people.push(a); break;
      case 'LD': plan.leaving.doors.push({ entity: a, name: at(2) }); break;
      case 'LA': plan.leaving.appliances.push({ entity: a, name: at(2), finish: orNull(at(3)), icon: icon(at(4)) }); break;
      case 'LT': plan.leaving.tvs.push({ entity: a, area: at(2) }); break;
      case 'F': plan.house.push({ id: a === '-' ? null : a, level: atoi(at(2)), name: at(3), areas: [] }); break;
      case 'A': {
        const next: HouseArea = { id: a, name: at(2), lights: [], presence: [], player: null, openings: [], climate: null, temperature: null, alerts: [] };
        if (floor) floor.areas.push(next);
        else plan.house.push({ id: null, name: '', level: 0, areas: [next] });
        break;
      }
      // Anything below belongs to an area; before the first one there is nothing to put it in.
      case 'al': area?.lights.push({ entity: a, name: at(2) }); break;
      case 'ap': area?.presence.push(a); break;
      case 'am': if (area) area.player = { entity: a, name: at(2) }; break;
      case 'ao': area?.openings.push({ entity: a, deviceClass: at(2), name: at(3) }); break;
      case 'ac': if (area) area.climate = a; break;
      case 'at': if (area) area.temperature = a; break;
      case 'aa': area?.alerts.push({ entity: a, deviceClass: at(2), name: at(3) }); break;
    }
  }
  throw new DiscoveryError('plan cut short (no END line)');
}
