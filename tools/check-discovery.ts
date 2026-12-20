// Discovery gives the plan of every case in fixtures/discovery/cases.txt, the plan's text reads back, and the
// rules the cases don't reach hold. Run by tools/check.ts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  compareBytes, dedupeGroups, discover, HOUSE_CAPS, invEntity, isEmpty, isIndicatorLight, parseInventory, parseList, parsePlan, planText,
  type Inventory, type InvEntity, type InvGroup,
} from '../src/discovery.ts';

interface Case {
  inventory: string;
  area: string;
  expected: string;
}

function readCases(text: string): Case[] {
  const cases: Case[] = [];
  for (const line of text.split(/\r?\n/)) {
    const header = /^=== (.*?) \|(.*)$/.exec(line);
    if (header) cases.push({ inventory: header[1]!.trim(), area: header[2]!.trim(), expected: '' });
    else if (cases.length > 0 && line !== '' && !line.startsWith('#')) cases[cases.length - 1]!.expected += `${line}\n`;
  }
  return cases;
}

/** The first line that differs, for a message. */
function firstDifference(got: string, want: string): string {
  const a = got.split('\n');
  const b = want.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) return `line ${i + 1}: got ${JSON.stringify(a[i] ?? '(nothing)')}, want ${JSON.stringify(b[i] ?? '(nothing)')}`;
  }
  return 'none';
}

const throws = (run: () => unknown): string | null => {
  try {
    run();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
};

/** An inventory built from objects, without going through text. */
const home = (parts: Partial<Inventory>): Inventory => ({ here: '', floors: [], areas: [], entities: [], groups: [], truncated: 0, ...parts });
const area = (id: string, floor = '', name = id): { id: string; floor: string; name: string } => ({ id, floor, name });

export function checkDiscovery(dir: string, expect: (ok: boolean, what: string) => void): void {
  const cases = readCases(readFileSync(join(dir, 'cases.txt'), 'utf8'));
  expect(cases.length >= 4, `discovery: ${cases.length} cases, expected at least 4`);

  for (const c of cases) {
    const name = `discovery ${c.inventory} | ${c.area || '(its own area)'}`;
    const plan = discover(parseInventory(readFileSync(join(dir, c.inventory), 'utf8')), { area: c.area });
    const got = planText(plan);
    expect(got === c.expected, `${name}: ${firstDifference(got, c.expected)}`);
    expect(isDeepStrictEqual(parsePlan(got), plan), `${name}: the plan text does not read back to the plan`);
    expect(planText(parsePlan(c.expected)) === c.expected, `${name}: the expected text does not survive reading and writing`);
  }

  // Plan text.
  expect(throws(() => parsePlan('MOSAIC-PLAN 1\nW\tweather.home\n')) !== null, 'discovery: a plan without END is refused');
  expect(throws(() => parsePlan('something else\nEND\n')) !== null, 'discovery: a plan without its header is refused');

  // Reading an inventory.
  expect(throws(() => parseInventory('')) !== null, 'discovery: an empty inventory is refused');
  expect(throws(() => parseInventory('<html>Error</html>'))?.includes('header') === true, 'discovery: an inventory without its header is refused');
  expect(throws(() => parseInventory('MOSAIC-INV 9\nEND\t0\n'))?.includes('newer') === true, 'discovery: a newer inventory is refused');
  expect(throws(() => parseInventory('MOSAIC-INV 1\nE\tlight.a\t\t\t\tA\n'))?.includes('END') === true, 'discovery: an inventory without END is refused');
  // Unknown kinds (a newer writer), lines without an entity id and CRLF are fine.
  const read = parseInventory(
    'MOSAIC-INV 1\r\nH\tcellar\r\nX\twhatever\r\nE\tnodot\r\nE\tlight.a\tcellar\tm\t\tA\r\nG\tlight.a\tlight.b,light.c\r\nEND\t3\r\n',
  );
  expect(read.here === 'cellar' && read.truncated === 3 && read.entities.length === 1, 'discovery: unknown kinds and malformed lines are skipped');
  expect(read.entities[0]?.musicAssistant === true && read.entities[0].press === false, 'discovery: the flags are read');
  expect(isDeepStrictEqual(read.groups, [{ id: 'light.a', members: ['light.b', 'light.c'] }]), 'discovery: a group has its members');

  // An empty home picks nothing; exclusions win; an area that isn't there is the whole home.
  const empty = discover(home({}));
  expect(isEmpty(empty) && empty.house.length === 0, 'discovery: an empty home picks nothing');
  const forecasts = home({
    here: 'attic',
    areas: [area('attic'), area('porch')],
    entities: [
      invEntity('weather.alpha', { name: 'Alpha' }), invEntity('weather.beta', { name: 'Beta' }),
      invEntity('light.one', { area: 'attic' }), invEntity('light.two', { area: 'attic' }), invEntity('light.three', { area: 'porch' }),
    ],
  });
  expect(discover(forecasts).weather === 'weather.alpha', 'discovery: the first weather entity');
  const excluded = discover(forecasts, { exclude: ['weather.alpha', 'light.two'] });
  expect(excluded.weather === 'weather.beta' && excluded.lights.map((l) => l.entity).join() === 'light.one', 'discovery: an excluded entity is never picked');
  const nowhere = discover(forecasts, { area: 'no such area' });
  expect(nowhere.area === null && nowhere.standIns.length === 0 && nowhere.lights.length === 3, 'discovery: an area that is not there gives the whole home');
  expect(discover(forecasts, { area: 'ATTIC' }).area?.id === 'attic', 'discovery: the area is found by name, case ignored');

  // Order and case follow bytes, and only ASCII folds.
  expect(compareBytes('\uff5e', '\u{10000}') < 0 && '\uff5e' > '\u{10000}', 'discovery: strings compare by code point, not by UTF-16 unit');
  const bytes = discover(home({ entities: [invEntity('light.\u{10000}'), invEntity('light.\uff5e'), invEntity('light.b'), invEntity('light.B')] }));
  expect(bytes.lights.map((l) => l.entity).join() === ['light.B', 'light.b', 'light.\uff5e', 'light.\u{10000}'].join(), 'discovery: lights are in byte order');
  const accents = home({ areas: [area('cellar', '', '\u00c9cole')], entities: [invEntity('light.a', { area: 'cellar' })] });
  expect(discover(accents, { area: '\u00e9cole' }).area === null && discover(accents, { area: 'ecole' }).area === null, 'discovery: only A to Z fold');
  expect(discover(accents, { area: '\u00c9COLE' }).area?.id === 'cellar', 'discovery: A to Z fold, the other letters match as they are');

  // Indicator lights are not room lights.
  expect(isIndicatorLight('light.panel_backlight', 'Panel Backlight') && isIndicatorLight('light.ring_led_ring', 'Satellite LED Ring'), 'discovery: backlights and LED rings are indicators');
  expect(isIndicatorLight('light.plug', 'Plug Status LED') && isIndicatorLight('light.x', 'Indicator light'), 'discovery: status LEDs are indicators');
  expect(!isIndicatorLight('light.hall', 'Hall') && !isIndicatorLight('switch.backlight', 'Backlight'), 'discovery: other lights, and anything not a light, are not indicators');
  const indicators = discover(home({ entities: [invEntity('light.hall', { name: 'Hall' }), invEntity('light.panel_backlight', { name: 'Panel Backlight' })] }));
  expect(indicators.lights.map((l) => l.entity).join() === 'light.hall', 'discovery: indicator lights are left out of the plan');

  // Light groups.
  const groups: InvGroup[] = [
    { id: 'light.all', members: ['light.up', 'light.down'] },
    { id: 'light.up', members: ['light.a', 'light.b'] },
    { id: 'light.down', members: ['light.c'] },
    { id: 'light.x', members: ['light.y'] },
    { id: 'light.y', members: ['light.x'] },
  ];
  const dedupe = (lights: string[], max: number): string => dedupeGroups(lights, max, groups).join();
  expect(dedupe(['light.a', 'light.b', 'light.up'], 8) === 'light.a,light.b', 'discovery: singles that fit stay and the group covering them goes');
  expect(dedupe(['light.a', 'light.b', 'light.c', 'light.up', 'light.all'], 2) === 'light.all', 'discovery: too many singles: the outermost group covers the rest');
  expect(dedupe(['light.x', 'light.y', 'light.q', 'light.r'], 1) === 'light.x,light.q,light.r', 'discovery: of groups covering each other, one stays');
  expect(dedupe(['light.x', 'light.q'], 8) === 'light.q,light.x', 'discovery: a group covering none of the singles stays');
  expect(dedupe(['light.a', 'light.b'], 1) === 'light.a,light.b', 'discovery: without groups the lights are as they came');
  const grouped = home({
    areas: [area('den')],
    entities: ['one', 'two', 'three', 'lamps'].map((n) => invEntity(`light.${n}`, { area: 'den' })),
    groups: [{ id: 'light.lamps', members: ['light.one', 'light.two', 'light.three'] }],
  });
  expect(discover(grouped, { maxLights: 2 }).lights.map((l) => l.entity).join() === 'light.lamps', 'discovery: a group replaces its members when there are too many');
  expect(discover(grouped).lights.map((l) => l.entity).join() === 'light.one,light.three,light.two', 'discovery: members stay when they fit');

  // The house map's caps: 30 areas of 4 lights and 2 motion sensors, the first 6 of 2 lights.
  const rooms: string[] = [];
  const entities: InvEntity[] = [];
  for (let a = 0; a < 30; a += 1) {
    const id = `room${String(a).padStart(2, '0')}`;
    rooms.push(id);
    for (let i = 0; i < (a < 6 ? 2 : 4); i += 1) entities.push(invEntity(`light.${id}_${i}`, { area: id }));
    for (let i = 0; i < 2; i += 1) entities.push(invEntity(`binary_sensor.${id}_m${i}`, { area: id, deviceClass: 'motion' }));
  }
  const big = discover(home({ areas: rooms.map((r) => area(r)), entities })).house;
  const bigAreas = big.flatMap((f) => f.areas);
  const mapped = bigAreas.reduce((n, a) => n + a.lights.length + a.presence.length, 0);
  expect(big.length === 1 && bigAreas.length === HOUSE_CAPS.areas, `discovery: the house map has ${HOUSE_CAPS.areas} areas, not ${bigAreas.length}`);
  expect(bigAreas[0]?.id === 'room06', 'discovery: the six areas with least to show are dropped');
  expect(mapped <= HOUSE_CAPS.entities && bigAreas[0]?.lights.length === 1 && bigAreas[0].presence.length === 2, 'discovery: lights go first, down to one an area, to fit the entities');

  // Areas in the exclude list, by id or name, and a list as one line.
  expect(isDeepStrictEqual(parseList(' light.a, Kitchen ,,light.b '), ['light.a', 'Kitchen', 'light.b']) && parseList('').length === 0, 'discovery: an exclude list is read');
  const house = parseInventory(readFileSync(join(dir, 'house.inv'), 'utf8'));
  const without = discover(house, { exclude: parseList('kitchen, Kids room, timer.laundry') });
  const mappedIds = without.house.flatMap((f) => f.areas.map((a) => a.id));
  expect(!mappedIds.includes('kitchen') && !mappedIds.includes('kids_room') && mappedIds.includes('study'), 'discovery: excluded areas leave the house map');
  expect(without.timers.length === 0, 'discovery: an excluded area takes its entities, an excluded id its entity');
  expect(!without.lights.some((l) => l.entity.includes('kitchen')) && !without.alerts.some((a) => a.entity === 'binary_sensor.kitchen_smoke'), 'discovery: an excluded area is out of every list');
  expect(!without.climate.some((c) => c.entity === 'climate.kids_room'), 'discovery: an excluded area has no thermostat');
  const own = discover(house, { area: 'study', exclude: ['study'] });
  expect(own.area?.name === 'Study' && own.media.length > 0 && own.lights.every((l) => l.entity !== 'light.desk_lamp'), 'discovery: the display\'s own area, excluded, still names the room');
  const noAreas = discover(home({ areas: [area('a')], entities: [invEntity('light.a', { area: 'a' })] }), { exclude: ['a'] });
  expect(noAreas.house.every((f) => f.areas.length === 0), 'discovery: an excluded area is not on the map');

  // Doorbells, leaving and alert rules for a home without devices or areas.
  const bare = discover(
    home({
      entities: [
        invEntity('binary_sensor.porch_ding', { name: 'Porch Ding' }),
        invEntity('binary_sensor.porch_motion', { deviceClass: 'motion', name: 'Porch Motion' }),
        invEntity('camera.porch_last_recording', { name: 'Porch Last recording' }),
        invEntity('camera.porch', { name: 'Porch' }),
        invEntity('event.side_gate_ding', { name: 'Side gate Ding' }),
        invEntity('person.robin', { name: 'Robin' }),
        invEntity('cover.drive', { name: 'Drive gate' }),
        invEntity('binary_sensor.fridge_door', { deviceClass: 'door', name: 'Fridge door' }),
        invEntity('sensor.washer_job_state_2', { deviceClass: 'enum', name: 'Washer Job state', device: 'dev_w' }),
        invEntity('sensor.washer_finish_time', { deviceClass: 'timestamp', name: 'Washer finish', device: 'dev_w' }),
        invEntity('sensor.phone_battery', { deviceClass: 'battery', name: 'Phone battery', unit: '%' }),
        invEntity('sensor.remote_battery', { deviceClass: 'battery', name: 'Remote battery' }),
      ],
    }),
  );
  expect(bare.doorbells.length === 1 && isDeepStrictEqual(bare.doorbells[0], {
    entity: 'binary_sensor.porch_ding', name: 'Porch', camera: 'camera.porch', motion: 'binary_sensor.porch_motion',
  }), `discovery: one doorbell, of one name, with its camera and motion: ${JSON.stringify(bare.doorbells)}`);
  expect(bare.leaving.people.join() === 'person.robin', 'discovery: people');
  expect(bare.leaving.doors.map((d) => d.entity).join() === 'cover.drive', 'discovery: a gate by its name is a way out, a fridge is not');
  expect(isDeepStrictEqual(bare.leaving.appliances, [{ entity: 'sensor.washer_job_state_2', name: 'Washer', finish: 'sensor.washer_finish_time', icon: 'washing-machine' }]), 'discovery: an appliance with its finish time');
  expect(bare.alerts.map((a) => `${a.kind} ${a.entity}`).join() === 'b binary_sensor.fridge_door,l sensor.phone_battery', 'discovery: a door rule and a battery rule, but none for a battery without a unit');
  expect(isDeepStrictEqual(parsePlan(planText(bare)), bare), 'discovery: the plan with doorbells, leaving and rules reads back');
  const nobody = discover(home({ entities: [invEntity('cover.drive', { name: 'Drive gate' }), invEntity('media_player.tv', { deviceClass: 'tv' })] }));
  expect(nobody.leaving.people.length === 0 && nobody.leaving.doors.length === 0 && nobody.leaving.tvs.length === 0, 'discovery: nobody lives here: nothing to do when leaving');

  // Caps of the alert rules.
  const many: InvEntity[] = [];
  for (let i = 0; i < 12; i += 1) many.push(invEntity(`sensor.cell${String(i).padStart(2, '0')}`, { deviceClass: 'battery', unit: '%' }));
  for (let i = 0; i < 12; i += 1) many.push(invEntity(`binary_sensor.leak${String(i).padStart(2, '0')}`, { deviceClass: 'moisture' }));
  const alerts = discover(home({ entities: many })).alerts;
  expect(alerts.length === 16 && alerts.filter((a) => a.kind === 'b').length === 12 && alerts.filter((a) => a.kind === 'l').length === 4 && alerts.every((a) => a.kind !== 'o'),
    `discovery: alerts are capped at 16 with at most 8 batteries, offline rules last: ${alerts.map((a) => a.kind).join('')}`);
}
