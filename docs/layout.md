# From a profile to a layout

A display turns its cards into rectangles with a solver: a function of the screen, the cards that have something
to show, the profile's wishes and the layout that was there before. The same input always gives the same layout.

## Cards ask for space

A card with something to show makes a claim. Its priority depends on what it has to say at that moment: a ringing
timer outranks playing music, which outranks a clock. A card with nothing to show makes no claim.

The profile changes the claims:

| In the profile | Effect on the claim |
|---|---|
| Order of `cards` | Preference: earlier cards are kept when not everything fits |
| `size: "big"` | Regions smaller than a full card are not valid for it, it is never a chip, and it stays on screen while it has something to show |
| `size: "small"` | Compact is the largest it may be, more space adds nothing to it, and it never has the only region while the others could wait as chips |
| `size: "glance"` | A chip is the largest it may be, and more space adds nothing to it |
| `pin` | Takes the first region (top left, or the hero); kept small, with one region, it is the first chip. Its weight counts one and a half times |
| `always` | Hidden only when no layout can show it |
| `hide` | No claim |

When "big" and "small" meet on one card, "small" wins.

## Sizes of a card

| Variant | What it is |
|---|---|
| glance | A chip in the header row |
| compact | The essentials |
| normal | A full card |
| expanded | Everything the card has |

Each card type has a smallest size in dp for each variant. A region gets the largest variant that fits it.

## The solver

1. Take the screen without its safe area and margins.
2. Make candidates: templates of 1 to n regions, with and without a row of chips. The largest screens have up to 8, in
   two even rows, or in two even columns when upright.
3. For each candidate, try the claims in its regions.
4. Skip what is not valid: a region too small for its card, with sides beyond 4.5 : 1, or a pinned card anywhere but
   the first region.
5. Score the rest. The best score wins; on a tie, the earlier template.
6. When nothing is valid, try every card in a single region. A card that fits nowhere is hidden.

The score adds up what each region is worth, then takes off the cost of crowding:

```
weight = priority^1.35 / 10            (× 1.5 when pinned)
score += weight × (variant value + growth × share of the area × 1.5)
score += weight × stability × 0.5 × overlap with its previous place
```

The variant values are 0.25 for glance, 0.55 for compact, 0.8 for normal and 1 for expanded. `growth` says how much
a card gains from extra space. The overlap term keeps cards where they were unless moving them is worth it.

## Presets

`layout.preset` changes the weights, not the method. A card the person asked to see always, or large, stays on screen
whatever the preset:

| Preset | Result |
|---|---|
| `adaptive` | The default: balanced by priority |
| `focus` | One card; the others wait as chips |
| `dashboard` | As much as possible at once, in even tiles |
| `split` | Two even halves; the others as chips |
| `ambient` | The clock, until something is urgent |
| `media` | The player first while it plays or is paused |
| `slim_media` | The player in a narrow column, never the largest card |

## The test cases

`fixtures/layout-cases.json` fixes the numbers this page describes in words: for each case a screen, a set of cards
and a preset, then the parameters in force (`params`) and the layout (`layout`). Rectangles are `[x, y, width,
height]` in pixels; `sizes` are the smallest `[width, height]` in dp for glance, compact, normal and expanded.
Priorities, sizes and `growth` in a set are what the cards ask for before the preset changes them.

- `orb`: space is kept free for a round voice button at the bottom.
- `after`: that set was laid out first, on the same screen, and is the previous layout.

Rectangles, variants and roles must be equal. `score` is rounded to three decimals and is there to help find a
difference.

## Editing

Because a profile has no positions, an editor needs only a few actions: move a card earlier or later, change its
size, pin it, hide it, choose a preset. All of them work with a remote control as well as by touch.
