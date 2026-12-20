# The profile format

One JSON object, at most 48 KiB. Every part but the version is optional, and a part left out changes nothing.

| Key | Meaning |
|---|---|
| `mosaic_profile` | The format's version: the number `1`. Required. A display refuses a higher number |
| `name` | A label for people |
| `settings` | Setting ids and their values |
| `cards` | The home page's cards, most wanted first |
| `pages` | The pages after home |
| `entities` | Which Home Assistant entities feed the cards. Left out: they are [discovered](discovery.md) |
| `$schema` | A path or URL to the schema, for editors. Displays ignore it and keep it |

Each display has its own profile and keeps it itself.

## Settings

A setting is named by its id, `section.key`. The value is `true` or `false` for a switch, a number for a slider, a
text for a choice and a list of texts for several choices. The schema lists every id with its meaning, range and
default.

- Settings are set once, when the display takes the profile in. What is changed on the display afterwards stays
  changed.
- A known setting that a display has no use for is skipped.
- A number outside its range is moved to the nearest end. The schema marks it as a mistake all the same.

## Cards

The home's own cards are the starting point. In the list:

- a card with the id of one of them changes that card;
- a card with a new id is added, if the home has something for that type to show;
- cards not named stay, after the named ones.

| Key | Meaning |
|---|---|
| `type` | What the card shows. Required; the schema lists the types |
| `id` | Which card. The type when left out, so `{ "type": "clock" }` is the home's clock. Unique in its list |
| `source` | The thermostat or player it shows: a key of `entities` |
| `sources` | Several of them, in one card |
| `size` | `auto`; `small`: never larger than compact; `big`: never smaller than a full card; `glance`: a chip at most |
| `pin` | Always first |
| `always` | On screen for as long as it has something to show |
| `hide` | Never shown |

A display that can't draw a card type leaves the card out. That is not a mistake in the profile.

## Pages

A page has exactly one of:

- `room`: the page of that room;
- `cards`: a page with its own cards, with the same keys as above.

`id` is the room, or `page<n>` for the nth page, when left out. `name` is the page's title. A card whose id is one
of the home's is that same card. A page's cards stay on it, in the listed order, while they have something to show.

## Mistakes

Reading is strict: an unknown key, card type, size or setting, or a value of the wrong kind, refuses the whole
profile. The message starts with the place, then says what is wrong:

```
cards[2].size: "huge" is not a size (auto, small, big, glance)
settings["theme.id"]: "pink" is not one of auto, midnight, daylight, nightstand, contrast
```

An unknown key is reported at the object it is in (`cards[0]`, or `profile` at the top), an unknown setting at
the setting itself. `fixtures/profile-cases.json` has a case for each kind. Cases marked `"schema": false` break a
rule a JSON Schema can't express.

## Changing the format

Adding a setting, a card type or an optional key keeps the version. Anything that makes an existing profile mean
something else needs a new version number.
