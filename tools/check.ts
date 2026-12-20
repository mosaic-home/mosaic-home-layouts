// Checks this repository: the schema uses only the keywords read here, the examples are valid, and
// every profile case is accepted or refused at the place it names. No dependencies.
// Usage: node tools/check.ts [profile.json ...]   (with files: checks those instead)
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Schema = { [key: string]: any };

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): any => JSON.parse(readFileSync(path, 'utf8'));
const schema: Schema = read(join(root, 'schema/profile.schema.json'));

/** Keywords that only describe, for editors and people. */
const NOTES = new Set(['$schema', '$id', 'title', 'description', 'default', 'examples', 'defaultSnippets', 'definitions', 'enumDescriptions', 'markdownDescription']);
const RULES = new Set(['$ref', 'type', 'const', 'enum', 'required', 'properties', 'additionalProperties', 'items', 'oneOf', 'minItems', 'minLength', 'minimum', 'maximum', 'uniqueItems']);

const resolve = (s: Schema): Schema => (s.$ref ? schema.definitions[s.$ref.replace('#/definitions/', '')] : s);
const isObject = (v: Json): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);

function hasType(v: Json, type: string): boolean {
  switch (type) {
    case 'object': return isObject(v);
    case 'array': return Array.isArray(v);
    case 'integer': return Number.isInteger(v);
    case 'null': return v === null;
    default: return typeof v === type;
  }
}

/** Where a key sits: `cards[1].size`, `settings["theme.id"]`. */
const at = (path: string, key: string): string => (key.includes('.') ? `${path}["${key}"]` : path ? `${path}.${key}` : key);

/** The places where a value breaks the schema. */
function errors(v: Json, raw: Schema, path = ''): string[] {
  const s = resolve(raw);
  const here = path || 'profile';
  if (s.type && !hasType(v, s.type)) return [here];
  if ('const' in s && v !== s.const) return [here];
  if (s.enum && !s.enum.includes(v)) return [here];
  if (typeof v === 'string' && v.length < (s.minLength ?? 0)) return [here];
  if (typeof v === 'number' && (v < (s.minimum ?? -Infinity) || v > (s.maximum ?? Infinity))) return [here];
  const found: string[] = [];
  if (Array.isArray(v)) {
    if (v.length < (s.minItems ?? 0)) found.push(here);
    if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) found.push(here);
    if (s.items) v.forEach((x, i) => found.push(...errors(x, s.items, `${path}[${i}]`)));
  } else if (isObject(v)) {
    for (const key of s.required ?? []) if (!(key in v)) found.push(at(path, key));
    for (const [key, x] of Object.entries(v)) {
      const known = s.properties?.[key];
      if (known) found.push(...errors(x, known, at(path, key)));
      else if (s.additionalProperties === false) found.push(s === schema.properties.settings ? at(path, key) : here);
    }
    if (s.oneOf && s.oneOf.filter((o: Schema) => errors(v, o).length === 0).length !== 1) found.push(here);
  }
  return found;
}

/** Rules a schema can't say: card ids are unique within one list. */
function repeatedIds(profile: any): string[] {
  const found: string[] = [];
  const list = (cards: any, path: string): void => {
    if (!Array.isArray(cards)) return;
    const seen = new Set<string>();
    cards.forEach((card, i) => {
      const id = card?.id ?? card?.type;
      if (seen.has(id)) found.push(`${path}[${i}].id`);
      seen.add(id);
    });
  };
  list(profile?.cards, 'cards');
  if (Array.isArray(profile?.pages)) profile.pages.forEach((page: any, i: number) => list(page?.cards, `pages[${i}].cards`));
  return found;
}

function unknownKeywords(raw: Schema, path = '#'): string[] {
  const found = Object.keys(raw).filter((k) => !NOTES.has(k) && !RULES.has(k)).map((k) => `${path}/${k}`);
  for (const group of ['properties', 'definitions']) for (const [k, s] of Object.entries<Schema>(raw[group] ?? {})) found.push(...unknownKeywords(s, `${path}/${group}/${k}`));
  if (raw.items) found.push(...unknownKeywords(raw.items, `${path}/items`));
  for (const s of raw.oneOf ?? []) found.push(...unknownKeywords(s, `${path}/oneOf`));
  return found;
}

let failed = 0;
let checked = 0;
const expect = (ok: boolean, what: string): void => {
  checked += 1;
  if (ok) return;
  failed += 1;
  console.error(`FAIL ${what}`);
};

const files = process.argv.slice(2);
if (files.length === 0) {
  const unknown = unknownKeywords(schema);
  expect(unknown.length === 0, `schema keywords this check does not read: ${unknown.join(', ')}`);

  for (const c of read(join(root, 'fixtures/profile-cases.json'))) {
    const bySchema = errors(c.profile, schema);
    const all = [...bySchema, ...repeatedIds(c.profile)];
    if (!c.error) expect(all.length === 0, `"${c.name}" is valid, but was refused at ${all.join(', ')}`);
    else {
      expect(all.includes(c.error), `"${c.name}" breaks at ${c.error}, found: ${all.join(', ') || 'nothing'}`);
      expect(bySchema.length > 0 === (c.schema !== false), `"${c.name}": the schema ${c.schema === false ? 'now catches this; drop "schema": false' : 'misses this'}`);
    }
  }

  const cases = readFileSync(join(root, 'fixtures/discovery/cases.txt'), 'utf8');
  const inventories = readdirSync(join(root, 'fixtures/discovery')).filter((f) => f.endsWith('.inv'));
  const used = [...cases.matchAll(/^=== (\S+) \|/gm)].map((m) => m[1]);
  expect(used.length > 0 && (cases.match(/^END$/gm) ?? []).length === used.length, 'discovery: every case ends with END');
  for (const f of new Set([...used, ...inventories])) expect(used.includes(f) && inventories.includes(f), `discovery: ${f} is both a file and used by a case`);
  // Layouts: every card is placed or hidden, inside the screen, and no two share space.
  const layouts = read(join(root, 'fixtures/layout-cases.json'));
  for (const c of layouts.cases) {
    const name = `layout ${c.screen}, ${c.preset}, ${c.cards}`;
    const screen = layouts.screens[c.screen];
    const cards: any[] = c.layout.cards;
    const ids = (list: string[]): string => [...list].sort().join();
    expect(ids(layouts.card_sets[c.cards].map((x: any) => x.id)) === ids([...cards.map((x) => x.id), ...c.layout.hidden]), `${name}: every card is placed or hidden`);
    expect(cards.every(({ rect: [x, y, w, h] }) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= screen.width && y + h <= screen.height), `${name}: inside the screen`);
    // Overlays cover other cards, and the card that fills a round screen lies under its chips.
    const flat = cards.filter((x) => x.role !== 'overlay' && !x.circular).map((x) => x.rect);
    expect(flat.every(([x, y, w, h], i) => flat.slice(i + 1).every(([p, q, r, s]) => x >= p + r || p >= x + w || y >= q + s || q >= y + h)), `${name}: no overlap`);
  }

  files.push(...readdirSync(join(root, 'examples')).map((f) => join(root, 'examples', f)));
}

for (const file of files) {
  const profile = read(file);
  const all = [...errors(profile, schema), ...repeatedIds(profile)];
  expect(all.length === 0, `${file}: ${all.join(', ')}`);
}

console.log(`${checked - failed} of ${checked} checks passed`);
process.exitCode = failed ? 1 : 0;
