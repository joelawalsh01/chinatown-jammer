# Chinatown Jammer

A cel-shaded street-skating game set in Los Angeles Chinatown. You play a roller derby jammer on quad skates. Grind rails, launch off ramps, ride the elevated Metro, and collect skate tools, cash and Chinese-food power-ups.

## Play

Open `index.html` in a browser. Opening it straight from disk works. A local server also works: `python3 -m http.server`, then visit http://localhost:8000.

| Key | Action |
| --- | --- |
| W / S | Push / brake |
| A / D | Steer |
| Space | Jump (also hops off a rail) |
| Shift (hold) | Grind any rail, ledge edge, handrail or awning you're near |
| ← / → (hold, in air) | Spin |
| ↑ / ↓ (hold, in air) | Front flip / backflip |
| R | Return to the start point |
| Esc or P | Pause |
| M | Sound on/off |

Tricks chain into a combo. The multiplier is the number of tricks in the chain, and the combo banks about 1.5 s after you land without starting another trick. Spins must land within about 75° of straight or backwards. Flips must land within about 65° of upright, or you bail.

**Power-ups**

| Food | Effect |
| --- | --- |
| Dim Sum | Top speed ×1.45 for 10 s |
| Dumpling | Super jump for 10 s |
| Boba Tea | Magnet pulls in loot for 12 s |
| Char Siu Bao | Shield: your next bail is forgiven |
| Egg Tart | Double combo points for 12 s |
| Fortune Cookie | A fortune and +$50 |

**Goal.** Find every skate tool in the level. Tools glow with a light beam.

## Files

```
index.html                         page, HUD and menus; lists the level scripts
css/style.css
js/core.js                         namespace, registries, cel-shading helpers, mesh batching, level kit
js/items.js                        pickups: money, tools, food power-ups
js/models.js                       the derby skater (jointed rig: knees, elbows, braid, spinning wheels)
js/city.js                         city detail: facades, storefronts, rooftops, curbs, crosswalks,
                                   traffic signals, street furniture, parked cars, traffic, pedestrians
js/audio.js                        procedural music and sound effects
js/engine.js                       world builder, physics, tricks, grinding, train, HUD
js/main.js                         boot
levels/01-chinatown-golden-hour.js
levels/02-night-market.js
```

## Adding a level

1. Copy `levels/02-night-market.js` to `levels/03-your-level.js`. Give it a new `id` and `name`.
2. Add `<script src="levels/03-your-level.js"></script>` to `index.html`, after the other level scripts. The menu lists levels in script order.

A level is one object passed to `CS.registerLevel({...})`. Every field is optional except `id`, `name` and `spawn`. Coordinates are in meters. The ground is y = 0, x is east–west and z is north–south. `rot` is a rotation around the vertical axis in radians.

| Field | What it is |
| --- | --- |
| `name`, `blurb`, `intro` | Menu title, menu description, and the toast shown at start |
| `timeLimit` | Seconds on the clock; `0` means free skate |
| `bounds` | Half-size of the playable square (default 120) |
| `spawn` | `{ x, z, heading }`. A heading of 0 faces +z and π faces −z |
| `menuCam` | `{ x, z, r, y }`: orbit center, radius and height for the title screen |
| `palette` | Colors and lighting, e.g. `skyTop`, `skyBottom`, `fog`, `fogNear`, `fogFar`, `ground`, `street`, `sunDir`, `night: true` (lit windows and glowing lanterns) |
| `skater` | Kit colors, e.g. `{ jersey, number, socks, wheels, helmet, star }` |
| `streets` | `{ x1, z1, x2, z2, w, name, cars, props, carChance }` asphalt strips with lane markings. Each street is dressed automatically: curbs, crosswalks and signals where streets cross, lamps and furniture on the sidewalks, and parked cars along the curbs. `name` goes on the street signs, `cars: false` closes it to traffic (no cars or signals, and people walk in the road), `props: false` leaves its sidewalks bare |
| `buildings` | `{ x, z, w, d, h, color, trim, roof: 'pagoda' \| 'flat', face: '+x' \| '-x' \| '+z' \| '-z', sign, awning, style }`. `style` 0–5 picks the window design (sash, arched, paired, ribbon, modern grid, shuttered); leave it out for a random one. Storefronts, fire escapes, AC units and rooftop clutter come from the building's `seed`. Use `CS.kit.buildingRow(...)` to generate a whole block |
| `kiosks` | Market stalls `{ x, z, w, d, rot, color, trim, sign }`. Their roof edges are grindable |
| `boxes` | Ledges, planters, benches `{ x, z, w, d, h, y, rot, color, grind: 'long' \| 'all' }` |
| `rails` | Free-standing rails `{ a: [x, y, z], b: [x, y, z] }`. Sloped rails are fine |
| `ramps` | `{ x, z, w, l, h, rot, color }` wedges. The high end faces local +z. `{ type: 'funbox', x, z, rot }` makes a double-sided box |
| `randomRamps` | `{ count, seed, area: [x1, z1, x2, z2], funboxChance }` scatters ramps on open ground |
| `gates` | Chinatown gates `{ x, z, rot, w, h, text }`. The beam under the sign is a rail |
| `dragonGates` | Dragon arches `{ x, z, rot, w, h }` |
| `fountains` | `{ x, z, r }`. The rim is a circular grind |
| `palms` | `[x, z, height]` |
| `lanterns` | Strings `{ a, b, n, sag }`, or `CS.kit.lanternStrings({ axis, at, half, y, from, to, every })` |
| `metro` | Elevated line `{ from: [x, z], to: [x, z], deckY, deckWidth, cars, trainSpeed, color, station: { at: 0–1, side: ±1, length, width, name, ramps: [-1, 1] } }`. Both deck edges and the station handrails are rails. You can ride on the train roof |
| `pickups` | `{ type, x, z, y? }`. Leave out `y` to place the pickup just above whatever surface is there |
| `randomPickups` | `{ seed, coin, cash, hongbao, food }`: counts to scatter |
| `railCoins` | `false` turns off the automatic coin lines along rails |
| `traffic` | How many cars and buses drive the streets (default 14; `0` for none). They loop each street, U-turning at the ends, queue, stop at red lights and brake for you. You can ride on their roofs; if one hits you, you bail. Streets with `cars: false` get no traffic |
| `pedestrians` | How many people walk the sidewalks (default 24): shoppers, tourists, teens, kids and elders with canes. They hop out of the way if you skate past fast |
| `dressing` | `false` turns off all the automatic street dressing and pedestrians |

Every `tool` pickup in a level is a goal. Place as many as you like.

## Adding a pickup or power-up

Register it in `js/items.js` (or any script loaded before the levels):

```js
CS.registerItem('mooncake', {
  kind: 'food', name: 'Mooncake', color: '#d9a55a',
  effect: { type: 'speed', dur: 8 },          // speed | jump | magnet | mult | shield | cash
  msg: 'Mooncake — zoom!',
  make() { return CS.group(CS.mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 16), '#d9a55a')); },
});
```

Add its id to `CS.FOODS` if you want it to show up in `randomPickups.food`.
