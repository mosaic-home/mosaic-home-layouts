# Discovery

A profile without `entities` shows what the home has. The display asks Home Assistant for its floors, areas and
entities (the **inventory**) and picks from them (the **plan**). With `entities` nothing is discovered: the display
uses exactly what the profile names.

The plan depends on what the home has, not on current states, so reconnecting to an unchanged home gives the same
plan. Nothing is required: a kind of entity the home doesn't have gives no card.

## The inventory

Lines of tab-separated fields, as used by the test cases. An implementation may read the registries in any way, as
long as it picks the same.

| Line | Fields |
|---|---|
| `MOSAIC-INV 1` | The version, first line |
| `H` | The display's own area id, empty when it has none |
| `F` | Floor id, name |
| `A` | Area id, floor id, name |
| `E` | Entity id, area id, flags, device class, name, device id, device name, unit |
| `G` | Light group, its members separated by commas |
| `END` | How many entities were left out for size |

A light is a group when it has a `G` line; the flag `g` is not read. An inventory is refused when its header is
missing, its version is newer, or the `END` line is missing. Unknown line kinds, and entity lines whose id has no dot,
are skipped.

An entity's area is its own, else its device's. Flags: `g` a light group, `m` a Music Assistant player, `r` an event
that reports a ring. Trailing empty fields are dropped. Hidden entities, and the display's own, are not in it.

## What is picked

"The area" is the one the display is in: the one asked for, by id or name, else the inventory's `H` line. Case,
spaces, underscores and dashes in a name don't matter, and only A to Z have a case. An area that isn't there counts as
none: everything is the home's. Ids compare as UTF-8 bytes, and each kind below is picked in entity id order unless it
says otherwise.

Never picked: entities the display is told to exclude, entities in an excluded area (the area is also left off the
house map), and lights that light a device, not a room: an id or name with `backlight`, `led ring`, `status led`,
`indicator led` or `indicator light` in it, spaces and case ignored.

| Kind | Rule |
|---|---|
| Weather | `weather.home`, else `weather.forecast_home`, else the first |
| Thermostats | All (at most 8), the area's first |
| Players | The area's, at most 6. Music Assistant players of other areas (not a browser's) stand by for when nothing plays in the area, at most 8; any other player of the home can be chosen by hand, at most 8. A Music Assistant player replaces the player it wraps: the one with the same name |
| Lights | The area's; without any, the whole home's, each with its room. At most 8. A group stands for lights it covers (through nested groups): the lights stay when they fit, and groups covering any of them go; with too many, the outermost groups stay |
| Energy | The area's power sensors, else the home's, at most 6; and the first energy sensor with "today" in its id or name |
| Air quality | The index of one source (a device), with its category, main pollutant and pollutants, else the area's own pollutant sensors. Of several indexes, one with a category first, a universal one last |
| Cameras | All, at most 16: the area's first, then by room name (none last) and name |
| Scenes | The area's, at most 6 (the home's when the display has no area) |
| Timers | All timer helpers |
| Calendars | The area's, else the home's, at most 6 |
| Covers, locks, door sensors | The area's, else the home's, at most 8 of each. Door sensors: device class door or garage door |
| Reminder list | The first to-do list, else text helper, with "reminder" in its id or name |
| Alerts | Sensors of class moisture, smoke, gas, carbon monoxide or safety; doors, garage doors and windows; covers of class garage, door or gate; batteries (a binary sensor, or a sensor in % ; at most 8); and an offline rule for each critical sensor. In that order, at most 16 |
| Doorbells | An event of class doorbell (or with ring events and an id ending `_ding`), or a binary sensor ending `_ding`, one per device, with the device's camera and motion sensor |
| When leaving | With people only: the home's persons; door sensors and covers that are a way out (named or placed at a front, back, side, garage or hall door; not a fridge, oven or the like); appliance state sensors with their finish time; TVs |
| House map | Every area by floor, at most 24 areas (the ones with most to show) and 80 entities. Per area: up to 6 lights, a player (Music Assistant first), a thermostat, else a temperature sensor, up to 2 presence sensors, 3 openings and 2 alerts. Over 80, lights are cut first down to one an area, then presence sensors. Floors keep the inventory's order, top first; areas on no floor go in "Other" (level -1) |

## The plan

| Line | Fields |
|---|---|
| `MOSAIC-PLAN 1` | The version, first line |
| `H` | The display's area: id, name |
| `W` | Weather |
| `C` | Thermostat, room |
| `M`, `S`, `P` | Player: the area's, standing by, only by hand |
| `L` | Light, room (empty: the display's own) |
| `EP`, `ET` | Power, today's energy |
| `Q`, `QP` | Air quality: index, category, main pollutant and name; a pollutant |
| `K` | Camera, room |
| `SC`, `TI`, `CA` | Scene, timer, calendar |
| `CV`, `LK`, `DR` | Cover, lock, door sensor |
| `RM` | Reminder list |
| `AR` | Suggested alert: kind (`b` sensor, `c` cover, `l` battery, `o` offline), entity, device class, name |
| `DB` | Doorbell: entity, name, camera, motion |
| `LP`, `LD`, `LA`, `LT` | When leaving: person, door, appliance, TV |
| `F` | House map floor: id (`-`: none), level, name |
| `A` | An area on it: id, name |
| `al`, `ap`, `am`, `ao`, `ac`, `at`, `aa` | In that area: light, presence, player, opening, thermostat, temperature, alert |
| `END` | Last line |

`fixtures/discovery/cases.txt` gives the exact plan for each inventory.
