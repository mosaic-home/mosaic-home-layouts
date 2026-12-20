// The settings panel, made from the schema: a setting added there shows up here. A setting left alone stays out of
// the profile, so the display keeps its own value.

import schema from '../schema/profile.schema.json';
import { mdiClose } from '@mdi/js';
import { createIconButton, createSelect, createSlider, createSwitch, createText, createTextField, h } from '@mosaic-home/design-system/web';
import type { SettingValue } from '../src/profile.ts';
import type { Schema } from '../src/validate.ts';
import { edit, getProfile } from './state.ts';

const SETTINGS = schema.properties.settings.properties as Record<string, Schema>;
/** Chosen elsewhere on the page: with the preset buttons, and per card. */
const ELSEWHERE = new Set(['layout.preset', 'layout.hidden', 'layout.pinned', 'layout.hint_big', 'layout.hint_small', 'layout.hint_always', 'layout.order_earlier', 'layout.order_later']);

interface Described {
  id: string;
  group: string;
  label: string;
  detail: string;
  percent: boolean;
  rule: Schema;
}

/** "Display: Night starts. Detail" in the schema's descriptions. */
function describe(id: string, rule: Schema): Described {
  const text = String(rule.description ?? id);
  const colon = text.indexOf(': ');
  const percent = text.includes('0.4 is 40 %');
  const rest = text.slice(colon + 2).replace(/ ?\(0 to 1: 0\.4 is 40 %\)/, '').replace(/ ?Takes ids from the home \([a-z_]+\)\.?/, '');
  const dot = rest.indexOf('. ');
  return { id, group: text.slice(0, colon), label: dot < 0 ? rest.replace(/\.$/, '') : rest.slice(0, dot), detail: dot < 0 ? '' : rest.slice(dot + 2), percent, rule };
}

const ALL = Object.entries(SETTINGS).filter(([id]) => !ELSEWHERE.has(id)).map(([id, rule]) => describe(id, rule));
const words = (v: string): string => (/^[a-z]/.test(v) && !/^\d/.test(v) ? v[0]!.toUpperCase() + v.slice(1).replaceAll('_', ' ') : v);

function row(s: Described, recount: () => void): HTMLElement {
  const stored = (): SettingValue | undefined => getProfile().settings?.[s.id];
  const value = stored() ?? (s.rule.default as SettingValue);
  const el = h('div', { class: 'lb-setting' });
  const clear = createIconButton({
    icon: mdiClose,
    label: `Leave ${s.label} to the display`,
    size: 'small',
    onClick: () => {
      edit((p) => void delete p.settings?.[s.id], { source: 'settings' });
      el.replaceWith(row(s, recount));
      recount();
    },
  });
  const mark = (): void => {
    const set = stored() !== undefined;
    el.classList.toggle('is-set', set);
    clear.el.hidden = !set;
  };
  const set = (v: SettingValue): void => {
    edit((p) => void ((p.settings ??= {})[s.id] = v), { source: 'settings', field: s.id });
    mark();
    recount();
  };
  const { rule } = s;
  let control: HTMLElement;
  if (rule.type === 'boolean') {
    control = createSwitch({ label: s.label, description: s.detail || undefined, row: true, checked: value === true, onChange: set }).el;
  } else if (rule.enum) {
    const options = (rule.enum as string[]).map((v) => ({ value: v, label: words(v) }));
    control = createSelect({ label: s.label, helper: s.detail || undefined, size: 'small', options, value: String(value), onChange: set }).el;
  } else if (rule.type === 'number') {
    const step = rule.maximum - rule.minimum <= 1 ? 0.01 : 1;
    control = createSlider({
      label: s.label,
      min: rule.minimum,
      max: rule.maximum,
      step,
      value: Number(value),
      showValue: true,
      format: (v) => (s.percent ? `${Math.round(v * 100)} %` : String(v)),
      onInput: (v) => set(Number(v.toFixed(2))),
    }).el;
    if (s.detail) control = h('div', {}, control, createText(s.detail, { variant: 'caption', tone: 'muted' }));
  } else {
    const list = rule.type === 'array';
    control = createTextField({
      label: s.label,
      helper: [s.detail, list ? 'Ids, separated by commas.' : 'An id.'].filter(Boolean).join(' '),
      size: 'small',
      value: Array.isArray(value) ? value.join(', ') : String(value),
      onInput: (text) => {
        const ids = [...new Set(text.split(',').map((x) => x.trim()).filter(Boolean))];
        set(list ? ids : text.trim() || String(rule.default));
      },
    }).el;
  }
  el.append(control, clear.el);
  mark();
  return el;
}

export function settingsPanel(): HTMLElement {
  const groups = [...new Set(ALL.map((s) => s.group))].map((name) => {
    const own = ALL.filter((s) => s.group === name);
    const count = h('span', { class: 'lb-group__count' });
    const recount = (): void => {
      const n = own.filter((s) => getProfile().settings?.[s.id] !== undefined).length;
      count.textContent = n ? `${n} set` : '';
    };
    recount();
    const details = h('details', { class: 'lb-group' }, h('summary', {}, createText(name, { variant: 'label', as: 'span' }), count), ...own.map((s) => row(s, recount)));
    return { own, details };
  });
  const search = createTextField({
    ariaLabel: 'Find a setting',
    placeholder: 'Find a setting',
    size: 'small',
    onInput: (text) => {
      const want = text.trim().toLowerCase();
      for (const { own, details } of groups) {
        const list = [...details.querySelectorAll<HTMLElement>('.lb-setting')];
        own.forEach((s, i) => (list[i]!.hidden = !`${s.group} ${s.label} ${s.detail} ${s.id}`.toLowerCase().includes(want)));
        details.hidden = list.every((x) => x.hidden);
        details.open = want !== '' && !details.hidden;
      }
    },
  });
  return h(
    'div',
    { class: 'lb-settings' },
    createText('Only what you set here goes into the layout. Everything else stays as it is on the display.', { variant: 'caption', tone: 'muted' }),
    search.el,
    ...groups.map((g) => g.details),
  );
}
