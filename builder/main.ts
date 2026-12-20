import '@mosaic-home/design-system/style.css';
import '@mosaic-home/design-system/icons';
import './style.css';
import * as mdi from '@mdi/js';
import {
  applyTheme, createBadge, createButton, createCheckbox, createChipGroup, createIconButton, createReorderableList, createSegmentedControl, createSelect, createSwitch,
  createTabs, createText, createTextField, h, type Child,
} from '@mosaic-home/design-system/web';
import kitchen from '../examples/kitchen-tablet.json';
import mapped from '../examples/mapped-home.json';
import minimal from '../examples/minimal.json';
import { CARD_TYPES, cardType } from '../src/cards.ts';
import { PRESETS } from '../src/presets.ts';
import { cardId, layoutPage, pageCards, pageId, presetOf, type PageLayout, type Profile, type ProfileCard } from '../src/profile.ts';
import type { Placement } from '../src/solver.ts';
import { drawScreen, ICONS, thumbnail } from './preview.ts';
import { settingsPanel } from './settings.ts';
import {
  canRedo, canUndo, changed, currentCards, currentPage, currentScreen, edit, editCards, freeId, getProfile, link, load, onChange, otherCards, readProfile, redo,
  replaceProfile, SCREENS, situationOf, startOver, toJson, undo, view,
} from './state.ts';

const EXAMPLES: Record<string, { name: string; profile: unknown }> = {
  minimal: { name: 'Minimal', profile: minimal },
  kitchen: { name: 'Kitchen tablet', profile: kitchen },
  mapped: { name: 'Mapped home', profile: mapped },
};

const nameOf = (card: ProfileCard): string => {
  const kind = cardType(card.type)?.name ?? card.type;
  return card.id && card.id !== card.type ? `${kind} (${card.id})` : kind;
};
const section = (title: string, ...children: Child[]): HTMLElement =>
  h('section', { class: 'lb-section' }, createText(title, { variant: 'eyebrow', tone: 'muted', as: 'h2' }), ...children);
const field = (label: string, control: HTMLElement): HTMLElement => h('div', { class: 'lb-field' }, createText(label, { variant: 'label', as: 'span' }), control);
const note = (text: string): HTMLElement => createText(text, { variant: 'caption', tone: 'muted' });

// The layout on show --------------------------------------------------------------------------------------------

let page: PageLayout;
const allCards = (): readonly ProfileCard[] => (view.page < 0 ? [...currentCards(), ...otherCards()] : currentCards());
const typeOf = (id: string): string => allCards().find((c) => cardId(c) === id)?.type ?? id;
const hasType = (type: string): boolean => [...(getProfile().cards ?? []), ...otherCards()].some((c) => c.type === type && !c.hide);

function solve(preset = presetOf(getProfile())): PageLayout {
  const profile = getProfile();
  const cards = pageCards(profile, currentPage(), otherCards(), situationOf);
  return layoutPage(profile, cards, currentScreen(), { preset, titled: view.page >= 0, rooms: hasType('house'), assist: hasType('assist') });
}

// Top bar -------------------------------------------------------------------------------------------------------

const status = h('p', { class: 'lb-status', 'aria-live': 'polite' });
let statusTimer = 0;
function say(text: string): void {
  status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => (status.textContent = ''), 6000);
}

function copy(text: string, done: string): void {
  navigator.clipboard.writeText(text).then(
    () => say(done),
    () => say('The browser did not allow copying.'),
  );
}

function download(): void {
  const slug = (getProfile().name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'layout';
  const url = URL.createObjectURL(new Blob([toJson()], { type: 'application/json' }));
  const a = h('a', { href: url, download: `${slug}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say(`Saved ${slug}.json.`);
}

function openText(text: string, from: string): void {
  const read = readProfile(text);
  if ('profile' in read) {
    view.page = -1;
    replaceProfile(read.profile);
    say(`Opened ${from}.`);
  } else say(`${from} is not a layout: ${read.mistakes.slice(0, 2).map((m) => `${m.place}: ${m.message}`).join('; ')}`);
}

const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
file.addEventListener('change', () => {
  const picked = file.files?.[0];
  if (picked) void picked.text().then((text) => openText(text, picked.name));
  file.value = '';
});

const undoButton = createIconButton({ icon: mdi.mdiUndo, label: 'Undo', onClick: undo });
const redoButton = createIconButton({ icon: mdi.mdiRedo, label: 'Redo', onClick: redo });
const examples = createSelect({
  ariaLabel: 'Start from',
  size: 'small',
  value: '',
  options: [{ value: '', label: 'Start from…' }, { value: 'new', label: 'A new layout' }, ...Object.entries(EXAMPLES).map(([value, e]) => ({ value, label: e.name }))],
  onChange: (v) => {
    examples.select.value = '';
    view.page = -1;
    if (v === 'new') startOver();
    else if (EXAMPLES[v]) replaceProfile(EXAMPLES[v].profile as Profile);
  },
});

const topBar = h(
  'header',
  { class: 'lb-top' },
  h('div', { class: 'lb-brand' }, createText('Layout builder', { variant: 'title', as: 'h1' }), note('Choose the cards; each display places them.')),
  status,
  h(
    'div',
    { class: 'lb-actions' },
    undoButton.el,
    redoButton.el,
    examples.el,
    createButton({ label: 'Open', icon: mdi.mdiFolderOpenOutline, variant: 'text', size: 'small', onClick: () => file.click() }).el,
    createButton({ label: 'Share', icon: mdi.mdiLinkVariant, variant: 'text', size: 'small', onClick: () => copy(link(), 'Link copied. It holds the whole layout.') }).el,
    createButton({ label: 'Copy JSON', icon: mdi.mdiContentCopy, variant: 'secondary', size: 'small', onClick: () => copy(toJson(), 'JSON copied.') }).el,
    createButton({ label: 'Export', icon: mdi.mdiDownload, variant: 'primary', size: 'small', onClick: download }).el,
    file,
  ),
);

// Left: pages and cards -----------------------------------------------------------------------------------------

const nameField = createTextField({
  label: 'Name',
  size: 'small',
  placeholder: 'My display',
  onInput: (v) => edit((p) => void (p.name = v), { source: 'name', field: 'name' }),
});

const pageBar = h('div', { class: 'lb-pages' });
const pageEditor = h('div', { class: 'lb-stack' });
const cardList = h('div', { class: 'lb-stack' });
const cardEditor = h('div', { class: 'lb-stack' });
const others = h('div', { class: 'lb-stack' });

function goTo(index: number): void {
  view.page = index;
  view.card = null;
  changed();
}

function addPage(kind: 'cards' | 'room'): void {
  edit((p) => {
    p.pages = [...(p.pages ?? []), kind === 'cards' ? { name: 'New page', cards: [{ type: 'clock' }] } : { room: 'living_room' }];
  });
  goTo((getProfile().pages?.length ?? 0) - 1);
}

function renderPages(): void {
  const pages = getProfile().pages ?? [];
  const tab = (label: string, index: number): HTMLElement =>
    h('button', { type: 'button', class: 'lb-page', 'aria-pressed': String(view.page === index), onclick: () => goTo(index) }, label);
  pageBar.replaceChildren(
    tab('Home', -1),
    ...pages.map((p, i) => tab(p.name ?? pageId(p, i), i)),
    createButton({ label: 'Page', icon: mdi.mdiPlus, variant: 'text', size: 'small', onClick: () => addPage('cards') }).el,
    createButton({ label: 'Room', icon: mdi.mdiPlus, variant: 'text', size: 'small', onClick: () => addPage('room') }).el,
  );
}

function renderPageEditor(): void {
  const p = currentPage();
  if (!p) return pageEditor.replaceChildren();
  const set = (key: 'name' | 'id' | 'room') => (v: string) =>
    edit(
      (profile) => {
        const target = profile.pages![view.page]!;
        if (v.trim() || key === 'room') target[key] = v.trim() || 'room';
        else delete target[key];
      },
      { source: 'page', field: `page.${view.page}.${key}` },
    );
  const move = (by: number): void => {
    edit((profile) => {
      const [moved] = profile.pages!.splice(view.page, 1);
      profile.pages!.splice(view.page + by, 0, moved!);
    });
    goTo(view.page + by);
  };
  const count = getProfile().pages!.length;
  pageEditor.replaceChildren(
    h(
      'div',
      { class: 'lb-pair' },
      createTextField({ label: 'Title', size: 'small', value: p.name ?? '', placeholder: pageId(p, view.page), onInput: set('name') }).el,
      p.room === undefined
        ? createTextField({ label: 'Id', size: 'small', value: p.id ?? '', placeholder: `page${view.page + 1}`, onInput: set('id') }).el
        : createTextField({ label: 'Room', size: 'small', value: p.room, onInput: set('room') }).el,
    ),
    h(
      'div',
      { class: 'lb-row' },
      createIconButton({ icon: mdi.mdiArrowLeft, label: 'Move page earlier', size: 'small', disabled: view.page === 0, onClick: () => move(-1) }).el,
      createIconButton({ icon: mdi.mdiArrowRight, label: 'Move page later', size: 'small', disabled: view.page === count - 1, onClick: () => move(1) }).el,
      createButton({
        label: 'Remove page',
        icon: mdi.mdiDeleteOutline,
        variant: 'text',
        size: 'small',
        onClick: () => {
          edit((profile) => void profile.pages!.splice(view.page, 1));
          goTo(-1);
        },
      }).el,
    ),
  );
}

/** What became of a card, in a word. */
function outcome(card: ProfileCard): { label: string; tone: 'neutral' | 'accent' | 'warning' } {
  const id = cardId(card);
  if (card.hide) return { label: 'Hidden', tone: 'neutral' };
  if (!situationOf(id, card.type)) return { label: 'Nothing to show', tone: 'neutral' };
  const p: Placement | undefined = page.layout.cards.find((c) => c.id === id);
  if (!p) return page.layout.hidden.includes(id) ? { label: 'Doesn’t fit', tone: 'warning' } : { label: 'Hidden', tone: 'neutral' };
  const sizes = { glance: 'Chip', compact: 'Compact', normal: 'Normal', expanded: 'Large' };
  return { label: p.role === 'overlay' ? 'On top' : sizes[p.size], tone: p.role === 'hero' ? 'accent' : 'neutral' };
}

let listKey = '';
const outcomes = new Map<string, HTMLElement>();

function renderCards(source?: string): void {
  const p = currentPage();
  if (p?.room !== undefined) {
    listKey = '';
    return cardList.replaceChildren(note('A room’s page fills itself with what the room has.'));
  }
  const cards = currentCards();
  const key = JSON.stringify([view.page, cards.map((c) => [c.type, c.id]), view.card]);
  if (key !== listKey && source !== 'cards') {
    outcomes.clear();
    const list = createReorderableList({
      label: 'Cards, most wanted first',
      items: cards.map((card) => {
        const id = cardId(card);
        const state = h('span', {});
        outcomes.set(id, state);
        const open = createIconButton({
          icon: mdi.mdiPencilOutline,
          label: `Edit ${nameOf(card)}`,
          size: 'small',
          pressed: view.card === id,
          onClick: () => pick(view.card === id ? null : id),
        });
        return { id, label: nameOf(card), icon: ICONS[card.type], trailing: h('span', { class: 'lb-row' }, state, open.el) };
      }),
      onChange: (ids) => editCards((now) => ids.map((id) => now.find((c) => cardId(c) === id)!), { source: 'cards' }),
    });
    const add = createSelect({
      ariaLabel: 'Add a card',
      size: 'small',
      value: '',
      options: [{ value: '', label: 'Add a card…' }, ...CARD_TYPES.map((t) => ({ value: t.type, label: t.name }))],
      onChange: (type) => {
        if (!type) return;
        const id = freeId(type, currentCards());
        view.card = id ?? type;
        editCards((now) => [...now, id ? { type, id } : { type }]);
      },
    });
    cardList.replaceChildren(cards.length ? list.el : note('No cards yet.'), add.el);
  }
  listKey = key;
  for (const card of cards) {
    const { label, tone } = outcome(card);
    outcomes.get(cardId(card))?.replaceChildren(createBadge({ label, tone }).el);
  }
}

function pick(id: string | null): void {
  view.card = id;
  changed();
  if (id) cardEditor.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

let editing = '';
function renderCardEditor(source?: string): void {
  const index = currentCards().findIndex((c) => cardId(c) === view.card);
  const card = currentCards()[index];
  if (!card) {
    editing = '';
    return cardEditor.replaceChildren();
  }
  if (source === 'card' && editing === `${view.page}.${index}`) return;
  editing = `${view.page}.${index}`;
  const change = (fn: (c: ProfileCard) => void, name?: string): void =>
    editCards((cards) => void fn(cards[index]!), { source: 'card', field: name && `card.${view.page}.${index}.${name}` });
  const flag = (key: 'pin' | 'always' | 'hide', label: string, description: string): HTMLElement =>
    createSwitch({
      label,
      description,
      row: true,
      checked: card[key] ?? false,
      onChange: (on) =>
        change((c) => {
          if (on) c[key] = true;
          else delete c[key];
        }),
    }).el;
  const size = createSegmentedControl({
    label: 'Size',
    size: 'small',
    value: card.size ?? 'auto',
    options: [
      { value: 'auto', label: 'Auto' },
      { value: 'glance', label: 'Chip' },
      { value: 'small', label: 'Small' },
      { value: 'big', label: 'Big' },
    ],
    onChange: (v) =>
      change((c) => {
        if (v === 'auto') delete c.size;
        else c.size = v as ProfileCard['size'];
      }),
  });
  const situations = cardType(card.type)!.situations;
  const now = createSelect({
    label: 'In the preview',
    size: 'small',
    value: situationOf(cardId(card), card.type)?.id ?? 'none',
    options: [...situations.map((s) => ({ value: s.id, label: s.label })), { value: 'none', label: 'Nothing to show' }],
    onChange: (v) => {
      view.now[cardId(card)] = v;
      changed('card');
    },
  });
  const id = createTextField({
    label: 'Id',
    size: 'small',
    value: card.id ?? '',
    placeholder: card.type,
    // On leaving the field: a half-typed id may belong to another card.
    onChange: (v) => {
      const next = v.trim();
      if (currentCards().some((c, i) => i !== index && cardId(c) === (next || card.type))) {
        id.input.value = card.id ?? '';
        return say(`Another card here is called ${next || card.type}.`);
      }
      view.now[next || card.type] = view.now[cardId(card)] ?? situations[0].id;
      view.card = next || card.type;
      editCards((cards) => {
        if (next) cards[index]!.id = next;
        else delete cards[index]!.id;
      });
    },
  });
  const takesSource = card.type === 'climate' || card.type === 'media';
  const source_ = createTextField({
    label: 'Shows',
    size: 'small',
    value: (card.sources ?? (card.source ? [card.source] : [])).join(', '),
    placeholder: 'The display chooses',
    helper: card.type === 'climate' ? 'Thermostats from the entities part, separated by commas.' : 'Players from the entities part, separated by commas.',
    onInput: (v) =>
      change((c) => {
        const keys = v.split(',').map((x) => x.trim()).filter(Boolean);
        delete c.source;
        delete c.sources;
        if (keys.length === 1) c.source = keys[0];
        else if (keys.length) c.sources = keys;
      }, 'source'),
  });
  cardEditor.replaceChildren(
    h(
      'div',
      { class: 'lb-editor' },
      h('div', { class: 'lb-editor__head' }, createText(nameOf(card), { variant: 'label', as: 'h3' }), createIconButton({ icon: mdi.mdiClose, label: 'Close', size: 'small', onClick: () => pick(null) }).el),
      field('Size', size.el),
      flag('pin', 'Pin', 'First to get a place'),
      flag('always', 'Keep on screen', 'While it has something to show'),
      flag('hide', 'Hide', 'Never shown'),
      h('div', { class: 'lb-pair' }, now.el, id.el),
      takesSource ? source_.el : null,
      createButton({
        label: 'Remove card',
        icon: mdi.mdiDeleteOutline,
        variant: 'text',
        size: 'small',
        onClick: () => editCards((cards) => cards.filter((_, i) => i !== index)),
      }).el,
    ),
  );
}

let othersKey = '';
function renderOthers(source?: string): void {
  if (view.page >= 0) {
    othersKey = '';
    return others.replaceChildren();
  }
  const named = new Set(currentCards().map(cardId));
  const free = CARD_TYPES.filter((t) => !named.has(t.type));
  const key = JSON.stringify([free.map((t) => t.type), view.others]);
  if (key === othersKey || source === 'others') return void (othersKey = key);
  othersKey = key;
  const chips = createChipGroup({
    label: 'Other cards of the home',
    selection: 'multiple',
    values: view.others.filter((t) => !named.has(t)),
    chips: free.map((t) => ({ value: t.type, label: t.name, icon: ICONS[t.type] })),
    onChange: (values) => {
      view.others = [...view.others.filter((t) => named.has(t)), ...values];
      changed('others');
    },
  });
  others.replaceChildren(section('Not in the list', note('A display also shows what else its home has, after these cards. Try it in the preview; to keep one away, add it and hide it.'), chips.el));
}

// Middle: the preview -------------------------------------------------------------------------------------------

const customFields = h('div', { class: 'lb-row' });
const screenSelect = createSelect({
  ariaLabel: 'Screen',
  size: 'small',
  value: 'tablet',
  options: [...SCREENS.map((s) => ({ value: s.id, label: s.name })), { value: 'custom', label: 'Your own size…' }],
  onChange: (v) => {
    view.screen = v;
    changed('screen');
    renderCustom();
  },
});

function renderCustom(): void {
  customFields.hidden = view.screen !== 'custom';
  if (customFields.hidden) return;
  const number = (key: 'width' | 'height' | 'scale', label: string, min: number, max: number): HTMLElement =>
    createTextField({
      ariaLabel: label,
      prefix: label,
      type: 'number',
      size: 'small',
      value: String(view.custom[key]),
      onInput: (v) => {
        const n = Number(v);
        if (!(n >= min && n <= max)) return;
        view.custom[key] = key === 'scale' ? n : Math.round(n);
        changed('screen');
      },
    }).el;
  customFields.replaceChildren(
    number('width', 'Width', 120, 8000),
    number('height', 'Height', 120, 8000),
    number('scale', 'Pixels per dp', 0.5, 5),
    createCheckbox({
      label: 'Round',
      checked: view.custom.round,
      onChange: (on) => {
        view.custom.round = on;
        changed('screen');
      },
    }).el,
  );
}

/** Sets every card at once: the everyday situation, or the most urgent one. */
function everything(how: 'everyday' | 'busy' | 'quiet'): void {
  const ids = new Map([...(getProfile().cards ?? []), ...(getProfile().pages ?? []).flatMap((p) => p.cards ?? []), ...CARD_TYPES].map((c) => [cardId(c), c.type]));
  for (const [id, type] of ids) {
    const kind = cardType(type);
    if (!kind) continue;
    const comesAndGoes = ['media', 'timers', 'alerts', 'assist'].includes(type);
    const most = [...kind.situations].sort((a, b) => b.priority - a.priority)[0]!;
    if (how === 'quiet' && comesAndGoes) view.now[id] = 'none';
    else if (how === 'busy' && !kind.overlay) view.now[id] = most.id;
    else delete view.now[id];
  }
  changed();
}

const stage = h('div', { class: 'lb-stage' });
const presets = h('div', { class: 'lb-presets', role: 'group', 'aria-label': 'Layout preset' });
const summary = h('p', { class: 'lb-summary' });

function renderPreview(): void {
  const profile = getProfile();
  const p = currentPage();
  const settings = profile.settings ?? {};
  const chosen = String(settings['theme.id'] ?? 'auto');
  const screen = p?.room === undefined
    ? drawScreen({
        page,
        title: p ? (p.name ?? pageId(p, view.page)) : null,
        rooms: hasType('house'),
        theme: chosen === 'auto' ? 'midnight' : chosen,
        accent: String(settings['theme.accent'] ?? 'default'),
        selected: view.card,
        typeOf,
        now: (id) => situationOf(id, typeOf(id)),
        pick: (id) => {
          if (currentCards().some((c) => cardId(c) === id)) pick(view.card === id ? null : id);
          else say(`${cardType(typeOf(id))?.name} is not in the list: the home brings it.`);
        },
      })
    : h('div', { class: 'lb-empty' }, createText(p.name ?? p.room, { variant: 'title', as: 'h2' }), note('The display draws this page from what the room has.'));
  const holder = h('div', { class: 'lb-holder' }, screen);
  stage.replaceChildren(holder);
  fit();

  const { layout } = page;
  const shown = layout.cards.filter((c) => c.role !== 'strip').length;
  const chips = layout.cards.length - shown;
  const parts = [`${shown} ${shown === 1 ? 'card' : 'cards'}`, chips ? `${chips} ${chips === 1 ? 'chip' : 'chips'}` : ''];
  const missing = layout.hidden.map((id) => cardType(typeOf(id))?.name ?? id);
  summary.textContent = p?.room !== undefined ? '' : [...parts.filter(Boolean), missing.length ? `no room for ${missing.join(', ')}` : ''].filter(Boolean).join(' · ');
}

const scrolls = matchMedia('(max-width: 1180px)');
/** Scales the drawn screen to the room there is. */
function fit(): void {
  const screen = stage.querySelector<HTMLElement>('.lb-screen');
  const holder = screen?.parentElement;
  if (!screen || !holder) return;
  const width = Number.parseFloat(screen.style.width);
  const height = Number.parseFloat(screen.style.height);
  const room = stage.getBoundingClientRect();
  // Below the wide layout the page scrolls, so the stage is as tall as the screen drawn in it.
  const tall = scrolls.matches ? innerHeight * 0.6 : Math.max(320, room.height);
  const k = Math.min((room.width - 2) / width, (tall - 2) / height, 1.6);
  screen.style.transform = `scale(${k})`;
  holder.style.width = `${width * k}px`;
  holder.style.height = `${height * k}px`;
}
new ResizeObserver(fit).observe(stage);

function renderPresets(source?: string): void {
  presets.hidden = view.page >= 0;
  if (presets.hidden) return;
  const current = presetOf(getProfile()).id;
  const focused = source === 'presets' ? (document.activeElement as HTMLElement | null)?.dataset.preset : undefined;
  presets.replaceChildren(
    ...PRESETS.map((preset) => {
      const { layout } = solve(preset);
      return h(
        'button',
        {
          type: 'button',
          class: 'lb-preset',
          'data-preset': preset.id,
          'aria-pressed': String(preset.id === current),
          title: preset.description,
          onclick: () => edit((p) => void ((p.settings ??= {})['layout.preset'] = preset.id), { source: 'presets' }),
        },
        thumbnail(currentScreen(), layout),
        h('span', {}, preset.name),
      );
    }),
  );
  if (focused) presets.querySelector<HTMLElement>(`[data-preset="${focused}"]`)?.focus();
}

// Right: settings and JSON --------------------------------------------------------------------------------------

const settingsHolder = h('div', {});
const json = h('textarea', { class: 'lb-json', spellcheck: 'false', 'aria-label': 'The layout as JSON', 'aria-describedby': 'lb-mistakes' });
const mistakes = h('ul', { class: 'lb-mistakes', id: 'lb-mistakes', 'aria-live': 'polite' });
json.addEventListener('input', () => {
  const read = readProfile(json.value);
  json.toggleAttribute('aria-invalid', 'mistakes' in read);
  if ('mistakes' in read) mistakes.replaceChildren(...read.mistakes.slice(0, 8).map((m) => h('li', {}, h('code', {}, m.place), ` ${m.message}`)));
  else {
    mistakes.replaceChildren();
    replaceProfile(read.profile, 'json', 'json');
  }
});

const tabs = createTabs({
  label: 'Settings and JSON',
  fill: true,
  tabs: [
    { id: 'settings', label: 'Settings', panel: settingsHolder },
    { id: 'json', label: 'JSON', panel: h('div', { class: 'lb-stack' }, note('Edit it here too: every valid change shows at once.'), json, mistakes) },
  ],
});

// Rendering -----------------------------------------------------------------------------------------------------

onChange((source) => {
  page = solve();
  undoButton.el.disabled = !canUndo();
  redoButton.el.disabled = !canRedo();
  if (source !== 'name') nameField.setValue(getProfile().name ?? '');
  renderPages();
  if (source !== 'page') renderPageEditor();
  renderCards(source);
  renderCardEditor(source);
  renderOthers(source);
  renderPreview();
  renderPresets(source);
  if (source !== 'settings' && source !== 'card' && source !== 'cards' && source !== 'name') {
    const open = [...settingsHolder.querySelectorAll('details')].map((d) => d.open);
    settingsHolder.replaceChildren(settingsPanel());
    settingsHolder.querySelectorAll('details').forEach((d, i) => (d.open = open[i] ?? false));
  }
  if (source !== 'json') {
    json.value = toJson();
    json.removeAttribute('aria-invalid');
    mistakes.replaceChildren();
  }
});

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  // Text fields have an undo of their own.
  if ((e.target as HTMLElement).matches('textarea, input:not([type=checkbox], [type=radio], [type=range])')) return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  e.preventDefault();
  if (key === 'y' || e.shiftKey) redo();
  else undo();
});

const dark = matchMedia('(prefers-color-scheme: dark)');
const paint = (): void => void applyTheme(dark.matches ? 'midnight' : 'daylight', { deviceClass: 'phone' });
dark.addEventListener('change', paint);
paint();

document.body.append(
  h(
    'div',
    { class: 'lb-app' },
    topBar,
    h(
      'aside',
      { class: 'lb-panel lb-panel--cards', 'aria-label': 'Pages and cards' },
      section('Layout', nameField.el),
      section('Pages', pageBar, pageEditor),
      section('Cards', note('Most wanted first. Drag to reorder.'), cardList),
      others,
    ),
    h(
      'main',
      { class: 'lb-main', 'aria-label': 'Preview' },
      h(
        'div',
        { class: 'lb-bar' },
        screenSelect.el,
        customFields,
        h(
          'div',
          { class: 'lb-row', role: 'group', 'aria-label': 'What is going on' },
          ...(['quiet', 'everyday', 'busy'] as const).map(
            (how) => createButton({ label: { quiet: 'Quiet', everyday: 'Everyday', busy: 'Busy' }[how], variant: 'tonal', size: 'small', onClick: () => everything(how) }).el,
          ),
        ),
      ),
      presets,
      stage,
      summary,
    ),
    h(
      'aside',
      { class: 'lb-panel', 'aria-label': 'Card, settings and JSON' },
      cardEditor,
      tabs.el,
      h('p', { class: 'lb-foot' }, h('a', { href: 'https://github.com/mosaic-home/mosaic-home-layouts' }, 'About the format'), ` · ${__BUILD__}`),
    ),
  ),
);

load();
screenSelect.select.value = view.screen;
renderCustom();
changed();
