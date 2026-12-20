# Notes for agents

Read README.md first. This repository is the source of truth for the profile format, the layout rules and the
discovery rules of every Mosaic display.

## Rules

- **The format changes here first.** Displays copy `schema/`, `fixtures/` (and `src/`, with `--src`) with `tools/copy.ts` and never edit
  their copy. A new setting or card type is added to the schema here, then picked up by each display.
- **No positions in a profile.** It says what to show and how much it matters; each display places it.
- **No assumptions about a home.** No card, default or rule may expect a home to have something, or treat one kind
  of device differently from another. A behaviour is a setting, it covers everything alike, and the person sets it.
- **Every rule has a case.** A change to the format adds a case to `fixtures/profile-cases.json`; a change to what
  is discovered changes `fixtures/discovery/`; a change to the solver changes
  `fixtures/layout-cases.json`. A case must fail before the change and pass after it.
- **Public and generic.** Made-up homes only: no real names, places, addresses, entity ids or tokens.
- **Written from scratch.** No code, data or wording from other projects.
- **No dependencies in `src/` and `tools/`.** They run on Node alone. Only `builder/` uses packages: the published design
  system, icons and the bundler, pinned to exact versions.

## Checks

`npm run check` must pass. It refuses a schema keyword it doesn't know: teach `tools/check.ts` the keyword, or the
check would silently stop covering it.

## The builder

`npm install`, then `npm run builder` serves it; `npm run typecheck` and `npm run build` must pass. A push to `main`
publishes it (`.github/workflows/pages.yml`); nothing built is committed.

- The settings panel is made from the schema's descriptions (`Section: Label. Detail`), so a new setting needs no
  code. A new card type needs its sizes and situations in `src/cards.ts` and a sample in `builder/preview.ts`.
- The preview must show what a display would: it only goes through `src/profile.ts`, with no layout rules of its own.
- The pretend home and the screen are for the preview only and never reach the exported profile.
- Look at it on a tablet, round and small screen, and at phone width, in light and dark, after a change.

## Compatibility

Additions keep `mosaic_profile: 1`. A change in what an existing profile means needs a new version number.
