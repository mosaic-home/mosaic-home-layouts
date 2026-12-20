// Checks a profile against the schema, plus the one rule a schema can't say (ids are unique in their list), and
// names the place of every mistake the way displays do.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Schema = { [key: string]: any };

export interface Mistake {
  /** `cards[1].size`, `settings["theme.id"]`, or `profile` for the whole. */
  place: string;
  message: string;
}

export const isObject = (v: unknown): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);

function hasType(v: unknown, type: string): boolean {
  switch (type) {
    case 'object': return isObject(v);
    case 'array': return Array.isArray(v);
    case 'integer': return Number.isInteger(v);
    case 'null': return v === null;
    default: return typeof v === type;
  }
}

const KIND: Record<string, string> = { object: 'an object', array: 'a list', string: 'a text', number: 'a number', integer: 'a whole number', boolean: 'true or false' };

/** Where a key sits: `cards[1].size`, `settings["theme.id"]`. */
const at = (path: string, key: string): string => (key.includes('.') ? `${path}["${key}"]` : path ? `${path}.${key}` : key);

export function schemaMistakes(v: unknown, raw: Schema, root: Schema = raw, path = ''): Mistake[] {
  const s: Schema = raw.$ref ? root.definitions[raw.$ref.replace('#/definitions/', '')] : raw;
  const place = path || 'profile';
  const wrong = (message: string): Mistake[] => [{ place, message }];
  if (s.type && !hasType(v, s.type)) return wrong(`expected ${KIND[s.type] ?? s.type}`);
  if ('const' in s && v !== s.const) return wrong(`expected ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) return wrong(`${JSON.stringify(v)} is not one of ${s.enum.join(', ')}`);
  if (typeof v === 'string' && v.length < (s.minLength ?? 0)) return wrong('must not be empty');
  if (typeof v === 'number' && (v < (s.minimum ?? -Infinity) || v > (s.maximum ?? Infinity))) return wrong(`${v} is outside ${s.minimum} to ${s.maximum}`);
  const found: Mistake[] = [];
  if (Array.isArray(v)) {
    if (v.length < (s.minItems ?? 0)) found.push({ place, message: 'needs at least one entry' });
    if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) found.push({ place, message: 'has the same entry twice' });
    if (s.items) v.forEach((x, i) => found.push(...schemaMistakes(x, s.items, root, `${path}[${i}]`)));
  } else if (isObject(v)) {
    for (const key of s.required ?? []) if (!(key in v)) found.push({ place: at(path, key), message: 'is missing' });
    for (const [key, x] of Object.entries(v)) {
      const known = s.properties?.[key];
      if (known) found.push(...schemaMistakes(x, known, root, at(path, key)));
      else if (s.additionalProperties === false) {
        found.push(s === root.properties?.settings ? { place: at(path, key), message: 'is not a setting' } : { place, message: `"${key}" is not known here` });
      }
    }
    if (s.oneOf && s.oneOf.filter((o: Schema) => schemaMistakes(v, o, root).length === 0).length !== 1) {
      const keys = s.oneOf.flatMap((o: Schema) => o.required ?? []);
      found.push({ place, message: `needs exactly one of ${keys.join(', ')}` });
    }
  }
  return found;
}

export function repeatedIds(profile: unknown): Mistake[] {
  const found: Mistake[] = [];
  const list = (cards: unknown, path: string): void => {
    if (!Array.isArray(cards)) return;
    const seen = new Set<unknown>();
    cards.forEach((card, i) => {
      const id = card?.id ?? card?.type;
      if (seen.has(id)) found.push({ place: `${path}[${i}].id`, message: `"${id}" is used twice` });
      seen.add(id);
    });
  };
  if (!isObject(profile)) return found;
  list(profile.cards, 'cards');
  if (Array.isArray(profile.pages)) profile.pages.forEach((page, i) => list(isObject(page) ? page.cards : null, `pages[${i}].cards`));
  return found;
}

export const profileMistakes = (profile: unknown, schema: Schema): Mistake[] => [...schemaMistakes(profile, schema), ...repeatedIds(profile)];
