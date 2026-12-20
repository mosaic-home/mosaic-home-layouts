// The solver gives the layout of every case in fixtures/layout-cases.json. Run by tools/check.ts.

import { cardType } from '../src/cards.ts';
import { applyPreset, presetParams, PRESETS } from '../src/presets.ts';
import { defaultParams, reserveOrb, solveLayout, type Card, type Layout, type Params, type Rect, type Screen } from '../src/solver.ts';

const r3 = (v: number): number => (Math.sign(v) * Math.round(Math.abs(v) * 1000)) / 1000;
const list = (r: Rect): number[] => [r.x, r.y, r.w, r.h];

const cardOf = (c: any): Card => ({ ...c, keepVisible: c.keep_visible });

const paramsOut = (p: Params): object => ({
  margin: p.margin, gap: p.gap, strip_gap: p.stripGap, max_regions: p.maxRegions, allow_strip: p.allowStrip, region_cost: r3(p.regionCost),
  stability: r3(p.stability), area_weight: r3(p.areaWeight), strip_cost_scale: r3(p.stripCostScale), hidden_penalty: r3(p.hiddenPenalty),
  evenness: r3(p.evenness), header_h: p.headerHeight, header_reserve_right: p.headerReserveRight, header_reserve_left: p.headerReserveLeft,
  orb_d: p.orbSize, orb_clearance: p.orbClearance, size_scale: r3(p.sizeScale), header_scale: r3(p.headerScale), wide_templates: p.wideTemplates,
});

const layoutOut = (l: Layout): object => ({
  arrangement: l.arrangement, content: list(l.content), header: list(l.header), keep_out: list(l.keepOut),
  cards: l.cards.map((c) => ({
    id: c.id, rect: list(c.rect), variant: c.size, role: c.role,
    ...(c.circular && { circular: true }), ...(c.chromeless && { chromeless: true }), ...(c.insetTop && { inset_top: c.insetTop }),
  })),
  hidden: l.hidden,
});

export function checkSolver(cases: any, expect: (ok: boolean, what: string) => void): void {
  for (const card of Object.values<any[]>(cases.card_sets).flat()) {
    const t = cardType(card.type);
    const same = t && JSON.stringify([t.sizes, t.growth]) === JSON.stringify([card.sizes, card.growth]);
    expect(same === true, `card type ${card.type}: sizes and growth are those of the cases`);
  }
  for (const c of cases.cases) {
    const s = cases.screens[c.screen];
    const screen: Screen = { ...s, safeArea: s.safe_area };
    const preset = PRESETS.find((p) => p.id === c.preset)!;
    const base = defaultParams(screen);
    const params = presetParams(c.orb ? reserveOrb(base, screen) : base, preset);
    const solve = (set: string, before?: Layout): Layout =>
      solveLayout(screen, params, cases.card_sets[set].map((x: any) => applyPreset(cardOf(x), preset)), before);
    const got = solve(c.cards, c.after && solve(c.after));
    const { score, ...want } = c.layout;
    const name = `solver ${c.screen}, ${c.preset}, ${c.cards}${c.orb ? ', orb' : ''}${c.after ? `, after ${c.after}` : ''}`;
    expect(JSON.stringify(paramsOut(params)) === JSON.stringify(c.params), `${name}: parameters ${JSON.stringify(paramsOut(params))}`);
    expect(JSON.stringify(layoutOut(got)) === JSON.stringify(want), `${name}: layout ${JSON.stringify(layoutOut(got))}`);
    expect(Math.abs(got.score - score) < 0.002, `${name}: score ${got.score}, not ${score}`);
  }
}
