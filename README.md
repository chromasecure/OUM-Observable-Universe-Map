# Solar System Lab

A real gravity simulation of the Solar System that runs in your browser. It starts from NASA's measured positions, so as long as you change nothing it *is* the real Solar System. Then you can change it and see what physics does.

No install, no build step, no server. Open one file and it runs.

![The simulator](screenshots/simulator.jpg)

## What is in it

| Page | What it does |
|---|---|
| **Simulator** | The Sun, eight planets, the Moon and Pluto, moving under gravity. Explore, draw patterns, measure, change things, and send planets at each other. |
| **Wave map** | Every orbit drawn as a wave around the Sun's path through the Milky Way. You can also listen to the waves. |
| **Sand patterns** | Sand on a vibrating plate (Chladni figures), worked out from the real equations of a vibrating plate, with a playable tone. |

## What you can do

- **Explore** the real Solar System on any date from 1750 to 2250, at true scale, from any angle.
- **See the Sun's journey** through the Milky Way at 249 km/s, with the planets drawing corkscrews behind it.
- **Draw patterns**: a line between planets every few days. Earth and Venus draw a five-petal rose in 8 years.
- **Measure** any distance or angle over time, with the smallest and largest value, a chart, and CSV export.
- **Change things**: make a planet heavier, move it, remove it, drag it by hand, or add a new body. Ghost markers show where everything would have been.
- **Send one planet towards another** at a speed and distance you choose. A live report shows the pull, the push, the new orbit, the year length, sunlight, temperature, tides and what happens to the Moon.
- **Compare fast and slow** fly-bys side by side.
- **Play ready-made scenarios**, such as Jupiter falling past Earth and into the Sun.
- **Hear the planets**: each orbit turned into a tone, or all of them played as music.
- **Make sand patterns** by sweeping a tone across a round or square plate.

## Screenshots

| | |
|---|---|
| ![Earth–Venus rose](screenshots/patterns-rose.jpg) **Patterns** — Earth and Venus joined every 4 days for 8 years | ![Encounter](screenshots/encounter.jpg) **Encounter** — Jupiter passing Earth, with the live report |
| ![Milky Way motion](screenshots/milky-way.jpg) **Milky Way view** — the Solar System travelling through the galaxy | ![Wave map](screenshots/wave-map.jpg) **Wave map** — every orbit as a wave around the Sun's curved path |
| ![Sand patterns](screenshots/sand-patterns.jpg) **Sand patterns** — sand collecting on the still lines of a vibrating plate | ![Entry screen](screenshots/entry-screen.jpg) **Entry screen** — shown once, when the owner has switched it on |

## How accurate it is

Every body pulls on every other body (Newton's gravity), plus Einstein's correction for the Sun. The starting positions, velocities and masses come from NASA JPL (DE441 / DE440).

To test it, the simulator runs 5 years and is then compared with NASA's own answer. Worst case over all 80 five-year spans between 1800 and 2200:

| Body | Largest position error after 5 years |
|---|---|
| Mercury | 21 km |
| Venus, Earth, Mars, Jupiter | 13–17 km |
| Saturn, Uranus, Neptune, Sun | under 5 km |
| Pluto | 20 km |
| Moon | 137 km |

Other checks:

- **Fly-bys** match the exact textbook solution (a hyperbola) to better than 0.01%.
- **Round plate** resonances match the published table (Leissa, NASA SP-160) within 0.1%, which is that table's own rounding.
- **Square plate** resonances match the values quoted in the plate-vibration literature to 5 digits.

You can repeat every check yourself (needs [Node.js](https://nodejs.org)):

```
node tools/validate.js
node tools/validate_encounter.js
node tools/validate_plate.js
```

## Run it

1. Press the green **Code** button on GitHub and choose **Download ZIP**.
2. Unzip it.
3. Double-click `index.html`.

It works in any modern browser (Chrome, Edge, Firefox, Safari). `GUIDE.md` explains every screen and gives seven guided tests.

## Entry screen and privacy

The owner can switch on an entry screen. When it is on, the lab asks once per browser for:

- your name,
- your city and country,
- your location, which must be switched on (your exact position is read once).

**Why location is required:** only so the owner can know where Solar System Lab is being used. It is not used for anything else.

**What is sent, once:** your name, the place you typed, your exact position, the date and time, and which page you opened. It goes to a Google Form owned by the owner of this project. Your position is not followed afterwards, and nothing else on your device is read.

If you refuse location, the lab does not open. The settings are in `js/access-config.js`; while the address there is empty, the entry screen is off and nothing is asked or sent.

## What it does not model

- Bodies are points with mass: no spin, no flattened shapes, and no tides acting on them. This is why the Moon is the least accurate body.
- No asteroids, comets, or moons other than Earth's. Jupiter to Pluto include the mass of their own moons.
- No solar wind, radiation pressure or atmospheres.
- Temperature is a simple sunlight balance with no greenhouse effect.
- A planet breaking apart, and tides changing a planet's spin, are reported as warnings but not simulated.

## Where the data comes from

- Positions, velocities and masses: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/), DE441 ephemeris and DE440 constants. `tools/fetch_horizons.mjs` downloads them again.
- The Sun's motion through the Milky Way: 248.9 km/s, 26,670 light-years from the galactic centre.
- Plate vibration reference values: A. W. Leissa, *Vibration of Plates*, NASA SP-160.

## Files

| File | Purpose |
|---|---|
| `index.html`, `js/app.js` | the simulator |
| `waves.html`, `js/waves.js` | the wave map |
| `sand.html`, `js/sand.js`, `js/plate.js` | the sand pattern lab and its plate engine |
| `js/physics.js` | the gravity engine |
| `js/encounter.js`, `js/scenarios.js` | aiming, measuring and reporting fly-bys; ready-made scenarios |
| `js/data.js` | NASA JPL data |
| `js/access.js`, `js/access-config.js` | the entry screen and its settings |
| `css/theme.css` | the shared look of all three pages |
| `tools/` | accuracy checks and data scripts |
| `GUIDE.md` | the full user guide |

## Licence

Copyright © 2026 ChromaSecure. **All rights reserved.**

You may view this code and run an unchanged copy for your own personal, non-commercial use. You may not copy it into other projects, change it, remove the entry screen, redistribute it, host your own copy, or sell it without written permission. See [LICENSE](LICENSE) for the full terms.

The NASA JPL data in `js/data.js` is public data from NASA and is not covered by this restriction.
