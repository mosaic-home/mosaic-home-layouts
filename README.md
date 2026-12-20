# Mosaic Home layouts

What a Mosaic display shows is described by one JSON file, its **profile**: settings, cards, pages and, if
wanted, the Home Assistant entities behind them. This repository holds that format and the rules that go with
it, so a microcontroller screen, a wall tablet and a TV all read the same profile.

```json
{
  "$schema": "./schema/profile.schema.json",
  "mosaic_profile": 1,
  "settings": { "layout.preset": "dashboard" },
  "cards": [
    { "type": "clock", "pin": true },
    { "type": "climate", "size": "big" }
  ],
  "pages": [{ "room": "kitchen" }]
}
```

A profile says **what** to show and how much each card matters, never where it goes. Each display works out the
positions for its own screen and for what is happening at that moment.

| Here | What it is |
|---|---|
| [`schema/profile.schema.json`](schema/profile.schema.json) | The format, as a JSON Schema. Editors use it to complete keys and underline mistakes |
| [`docs/format.md`](docs/format.md) | The format in words |
| [`docs/layout.md`](docs/layout.md) | How a profile becomes a layout |
| [`docs/discovery.md`](docs/discovery.md) | What is shown when a profile names no entities |
| [`fixtures/`](fixtures/) | Test cases every implementation runs |
| [`examples/`](examples/) | Profiles to start from |
| [`src/`](src/) | The layout rules and discovery in TypeScript: solver, presets, card sizes, the profile's checks and what is picked from a home, tested with the cases |
| [`builder/`](builder/) | The layout builder's page |

The format, the rules and the checks need nothing installed; only working on the builder does.

## Make a profile

The **[layout builder](https://mosaic-home.github.io/mosaic-home-layouts/)** runs in the browser: choose cards, pages and
settings, see them on a tablet, TV, phone, round or small screen, and export the JSON. It opens existing profiles too.
Everything stays in the browser.

## Check a profile

Needs Node 22.18 or newer:

```sh
node tools/check.ts my-profile.json
```

## Use it in a display

Copy the schema and the test cases into your project, and commit the copy:

```sh
node tools/copy.ts ../my-display/layouts           # writes schema/, fixtures/ and VERSION
node tools/copy.ts ../my-display/layouts --check   # fails when the copy is out of date
```

A display written in TypeScript adds `--src` to both commands, and gets the rules themselves in `src/`.

`VERSION` names the commit the copy came from. Then run the test cases against your own parser and discovery:

- `fixtures/profile-cases.json`: profiles to accept, and profiles to refuse with the place of the mistake
  (`error`).
- `fixtures/layout-cases.json`: screens, sets of cards and presets, with the layout each must give.
- `fixtures/discovery/`: inventories of made-up homes and what must be picked from them.

## Licence

[Apache-2.0](LICENSE)
