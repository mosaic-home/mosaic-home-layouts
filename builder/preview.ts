// Draws a page's layout to scale. The cards show made-up content: what matters is their place and size.

import * as mdi from '@mdi/js';
import { applyTheme, createIcon, h, type Child } from '@mosaic-home/design-system/web';
import { cardType, type Situation } from '../src/cards.ts';
import type { PageLayout } from '../src/profile.ts';
import type { Layout, Placement, Screen } from '../src/solver.ts';

export const ICONS: Record<string, string> = {
  clock: mdi.mdiClockOutline,
  climate: mdi.mdiThermostat,
  media: mdi.mdiMusicNote,
  assist: mdi.mdiMicrophone,
  timers: mdi.mdiTimerOutline,
  lights: mdi.mdiLightbulbGroupOutline,
  alerts: mdi.mdiAlertOutline,
  house: mdi.mdiFloorPlan,
  air_quality: mdi.mdiWeatherWindy,
  calendar: mdi.mdiCalendarBlankOutline,
  covers: mdi.mdiBlindsHorizontal,
  door_lock: mdi.mdiDoorClosedLock,
  energy: mdi.mdiLightningBolt,
  camera: mdi.mdiCctv,
  cameras: mdi.mdiCctv,
};

interface Sample {
  /** The line a small card and a chip show. */
  value: string;
  big?: string;
  detail?: string;
  tone?: 'accent' | 'warning' | 'danger';
  body?: () => Child;
}

const rows = (...items: (readonly [string, string, boolean?])[]): Child =>
  h('ul', { class: 'lb-rows' }, ...items.map(([name, state, on]) => h('li', { class: on ? 'is-on' : '' }, h('span', {}, name), h('span', {}, state))));
const bars = (values: readonly number[]): Child => h('div', { class: 'lb-bars' }, ...values.map((v) => h('i', { style: `height:${v}%` })));
const buttons = (...icons: string[]): Child => h('div', { class: 'lb-buttons' }, ...icons.map((i, n) => h('span', { class: n === Math.floor(icons.length / 2) ? 'is-main' : '' }, createIcon(i))));
const scenes = (n: number): Child => h('div', { class: 'lb-scenes' }, ...Array.from({ length: n }, (_, i) => h('i', { style: `--turn:${i * 70}deg` })));
const rooms = (): Child => h('div', { class: 'lb-rooms' }, ...[1, 0, 0, 1, 0].map((on) => h('i', { class: on ? 'is-on' : '' })));

function sample(type: string, now: Situation): Sample {
  const s = now.id;
  switch (type) {
    case 'clock':
      return { value: '09:41', big: '09:41', detail: 'Tue 14 May · 16°' };
    case 'climate':
      return {
        value: '20.5°', big: '20.5°', detail: s === 'working' ? 'Heating to 21°' : 'Set to 21°', tone: s === 'working' ? 'accent' : undefined,
        body: () => buttons(mdi.mdiMinus, mdi.mdiPower, mdi.mdiPlus),
      };
    case 'media':
      return {
        value: 'Paper Boats', detail: s === 'playing' ? 'The Example Trio' : now.label, tone: s === 'playing' ? 'accent' : undefined,
        body: () => h('div', { class: 'lb-media' }, h('i', { class: 'lb-art' }), h('div', { class: 'lb-progress' }), buttons(mdi.mdiSkipPrevious, s === 'playing' ? mdi.mdiPause : mdi.mdiPlay, mdi.mdiSkipNext)),
      };
    case 'timers': {
      const left = { ending: '0:42', ringing: '0:00' }[s] ?? '12:30';
      return { value: left, big: left, detail: `Pasta · ${now.label.toLowerCase()}`, tone: s === 'ringing' ? 'danger' : s === 'paused' ? undefined : 'accent', body: () => h('div', { class: 'lb-progress' }) };
    }
    case 'lights':
      return { value: s === 'night' ? '3 on' : 'All off', body: () => rows(['Ceiling', s === 'night' ? '60 %' : 'Off', s === 'night'], ['Floor lamp', s === 'night' ? '35 %' : 'Off', s === 'night'], ['Shelf', 'Off']) };
    case 'alerts':
      return { value: s === 'critical' ? 'Water under the sink' : 'Window open', big: undefined, detail: s === 'critical' ? 'Since 09:38' : 'For 40 minutes', tone: s === 'critical' ? 'danger' : 'warning' };
    case 'house':
      return { value: '2 rooms lit', body: rooms };
    case 'air_quality': {
      const index = { poor: '68', very_poor: '94' }[s] ?? '21';
      return { value: `${index} · ${now.label}`, big: index, detail: now.label, tone: s === 'good' ? undefined : 'warning', body: () => bars([30, 42, 36, 58, 49, 64, 52]) };
    }
    case 'calendar':
      return {
        value: s === 'today' ? '16:00 Swimming' : s === 'soon' ? 'In 40 min' : 'Now: Swimming',
        tone: s === 'starting' ? 'accent' : undefined,
        body: () => rows(['Swimming', s === 'today' ? '16:00' : '10:00', s !== 'today'], ['Dinner', '18:30'], ['Bins out', '20:00']),
      };
    case 'covers':
      return { value: s === 'moving' ? 'Opening' : '1 open', tone: s === 'moving' ? 'accent' : undefined, body: () => rows(['Left blind', s === 'moving' ? 'Opening' : 'Open', true], ['Right blind', 'Closed'], ['Awning', 'Closed']) };
    case 'door_lock':
      return { value: s === 'open' ? '1 open' : 'All closed', tone: s === 'open' ? 'warning' : undefined, body: () => rows(['Front', s === 'open' ? 'Open' : 'Closed', s === 'open'], ['Back', 'Closed'], ['Side', 'Closed']) };
    case 'energy':
      return { value: '850 W', big: '850 W', detail: '6.2 kWh today', body: () => bars([22, 18, 35, 60, 44, 72, 51, 38, 46]) };
    case 'camera':
      return { value: 'Garden', body: () => scenes(1) };
    case 'cameras':
      return { value: '4 cameras', body: () => scenes(4) };
    default:
      return { value: 'Listening…', detail: '“Turn on the lamp”', tone: 'accent' };
  }
}

/** `k` enlarges the content where the screen is read from afar. */
function drawCard(p: Placement, type: string, now: Situation, dp: number, k: number, selected: boolean, pick: () => void): HTMLElement {
  const name = cardType(type)?.name ?? type;
  const s = sample(type, now);
  const w = p.rect.w / dp;
  const hgt = p.rect.h / dp;
  const icon = h('span', { class: 'lb-card__icon' }, createIcon(ICONS[type]!));
  let content: Child[];
  if (p.size === 'glance') content = [createIcon(ICONS[type]!), h('span', { class: 'lb-card__value' }, s.value)];
  else if (p.size === 'compact') {
    content = [icon, h('span', { class: 'lb-card__lines' }, h('span', { class: 'lb-card__name' }, name), h('span', { class: 'lb-card__value' }, s.value))];
  } else {
    const full = p.size === 'expanded';
    content = [
      h('span', { class: 'lb-card__head' }, icon, h('span', { class: 'lb-card__name' }, name)),
      s.big ? h('span', { class: 'lb-card__big' }, s.big) : h('span', { class: 'lb-card__title' }, s.value),
      s.detail ? h('span', { class: 'lb-card__detail' }, s.detail) : null,
      // A card without a big figure has room for its list at the normal size too.
      s.body && (full || !s.big) ? h('span', { class: 'lb-card__body' }, s.body()) : null,
    ];
  }
  const inner = h('span', { class: 'lb-card__inner', style: `width:${w / k}px;height:${(hgt - p.insetTop / dp) / k}px;transform:scale(${k});top:${p.insetTop / dp}px` }, ...content);
  return h(
    'button',
    {
      type: 'button',
      class: `lb-card lb-card--${p.size} lb-card--${p.role}${p.circular ? ' is-circular' : ''}${p.chromeless ? ' is-bare' : ''}`,
      'data-card': type,
      'data-tone': s.tone ?? null,
      'aria-pressed': String(selected),
      'aria-label': `${name}, ${p.role === 'strip' ? 'chip' : p.size}. Edit`,
      style: `left:${p.rect.x / dp}px;top:${p.rect.y / dp}px;width:${w}px;height:${hgt}px`,
      onclick: pick,
    },
    inner,
  );
}

export interface Drawing {
  page: PageLayout;
  title: string | null;
  rooms: boolean;
  theme: string;
  accent: string;
  selected: string | null;
  typeOf: (id: string) => string;
  now: (id: string) => Situation | null;
  pick: (id: string) => void;
}

/** The screen in dp, as an element of its natural size; the stage scales it to fit. */
export function drawScreen({ page, title, rooms: hasRooms, theme, accent, selected, typeOf, now, pick }: Drawing): HTMLElement {
  const { screen, params, layout } = page;
  const dp = screen.scale;
  const box = (r: Layout['header']): string => `left:${r.x / dp}px;top:${r.y / dp}px;width:${r.w / dp}px;height:${r.h / dp}px`;
  const el = h('div', {
    class: `lb-screen mh-canvas${screen.shape === 'round' ? ' is-round' : ''}`,
    style: `width:${screen.width / dp}px;height:${screen.height / dp}px`,
  });
  applyTheme(theme, { deviceClass: 'tablet', accent: accent as never }, el);
  if (layout.header.h > 0) {
    const k = params.sizeScale * params.headerScale;
    const header = h('div', { class: 'lb-header', style: `${box(layout.header)};--k:${k}` });
    if (title !== null) header.append(h('span', { class: 'lb-header__title' }, createIcon(mdi.mdiChevronLeft), title));
    else {
      if (hasRooms) header.append(h('span', { class: 'lb-header__rooms' }, createIcon(mdi.mdiFloorPlan), 'Rooms'));
      header.append(h('span', { class: 'lb-header__end' }, createIcon(mdi.mdiCogOutline)));
    }
    el.append(header);
  }
  for (const p of layout.cards) {
    const situation = now(p.id);
    if (situation) el.append(drawCard(p, typeOf(p.id), situation, dp, params.sizeScale, p.id === selected, () => pick(p.id)));
  }
  if (params.orbSize > 0) {
    const c = params.orbClearance;
    const k = layout.keepOut;
    el.append(h('span', { class: 'lb-orb', style: box({ x: k.x + c, y: k.y + c, w: k.w - 2 * c, h: k.h - 2 * c }) }, createIcon(mdi.mdiMicrophone)));
  }
  return el;
}

/** A small plan of a layout, for the preset buttons. */
export function thumbnail(screen: Screen, layout: Layout): HTMLElement {
  const width = screen.width >= screen.height ? 72 : (72 * screen.width) / screen.height;
  const k = width / screen.width;
  return h(
    'span',
    { class: `lb-thumb${screen.shape === 'round' ? ' is-round' : ''}`, style: `width:${width}px;height:${screen.height * k}px`, 'aria-hidden': 'true' },
    ...layout.cards
      .filter((p) => p.role !== 'overlay')
      .map((p) => h('i', { class: `is-${p.role}`, style: `left:${p.rect.x * k}px;top:${p.rect.y * k}px;width:${Math.max(2, p.rect.w * k)}px;height:${Math.max(2, p.rect.h * k)}px` })),
  );
}
