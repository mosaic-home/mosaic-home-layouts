# Notes for agents

Read README.md first. This repository is the source of truth for the profile format, the layout rules and the
discovery rules of every Mosaic display.

## Rules

- **The format changes here first.** Displays copy `schema/` and `fixtures/` with `tools/copy.ts` and never edit
  their copy. A new setting or card type is added to the schema here, then picked up by each display.
- **No positions in a profile.** It says what to show and how much it matters; each display places it.
- **No assumptions about a home.** No card, default or rule may expect a home to have something, or treat one kind
  of device differently from another. A behaviour is a setting, it covers everything alike, and the person sets it.
- **Every rule has a case.** A change to the format adds a case to `fixtures/profile-cases.json`; a change to what
  is discovered changes `fixtures/discovery/`; a change to the solver changes
  `fixtures/layout-cases.json`. A case must fail before the change and pass after it.
- **Public and generic.** Made-up homes only: no real names, places, addresses, entity ids or tokens.
- **Written from scratch.** No code, data or wording from other projects.
- **No dependencies.** The tools run on Node alone.

## Checks

`npm run check` must pass. It refuses a schema keyword it doesn't know: teach `tools/check.ts` the keyword, or the
check would silently stop covering it.

## Compatibility

Additions keep `mosaic_profile: 1`. A change in what an existing profile means needs a new version number.
