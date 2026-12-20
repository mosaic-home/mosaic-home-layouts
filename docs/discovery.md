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

An entity's area is its own, else its device's. Flags: `g` a light group, `m` a Music Assistant player, `r` an event
that reports a ring. Trailing empty fields are dropped. Hidden entities, and the display's own, are not in it.

## What is picked

"The area" is the one the display is in.

| Kind | Rule |
|---|---|
| Weather | `weather.home`, else `weather.forecast_home`, else the first |
| Thermostats | All, the area's first |
| Players | The area's. Others in the home stand by for when nothing plays in the area, or can be chosen by hand. A Music Assistant player replaces the player it wraps |
| Lights | The area's; without any, the whole home's by room. A group replaces its members when there are too many |
| Energy | The area's power sensors, else the home's (at most 6), and one sensor of today's energy |
| Air quality | One source's main index with its pollutants, else the area's own pollutant sensors |
| Cameras | All, at most 16 |
| Scenes | The area's, at most 6 |
| Timers | All timer helpers |
| Calendars | The area's, else the home's, at most 6 |
| Covers, locks, door sensors | The area's, else the home's, at most 8 of each |
| House map | Every area by floor, at most 24 areas and 80 entities |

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
