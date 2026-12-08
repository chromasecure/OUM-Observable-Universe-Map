# Solar System Lab — guide

## Start it

Double-click `index.html`. It opens in your browser and runs fully offline — no install, no server, no internet.

The simulator opens on today's date with the real Solar System and starts running.

## What is real in it

| Thing | Source |
|---|---|
| Starting positions and velocities of the Sun, 8 planets, Moon, Pluto | NASA JPL Horizons, DE441 ephemeris, one snapshot every 5 years from 1800 to 2200 |
| Masses | JPL DE440 constants. Jupiter, Saturn, Uranus, Neptune, Pluto include the mass of their moons |
| Motion | Computed, not animated. Every body pulls on every other body (Newton), plus Einstein's general-relativity correction for the Sun |
| Distances | True scale everywhere. Planets are drawn as dots until you zoom in far enough to see their true size |
| Sun's motion through the Milky Way | 249 km/s towards Cygnus; 26,670 light-years from the centre; one lap ≈ 213 million years |

When you pick a date, the simulator loads the nearest NASA snapshot (never more than 2.5 years away) and computes forward or backward to your date.

### Measured accuracy

Simulate 5 years, then compare with NASA's answer. Worst case over all 80 five-year spans between 1800 and 2200:

| Body | Worst position error after 5 years |
|---|---|
| Mercury | 21 km |
| Venus, Earth, Mars, Jupiter | 13–17 km |
| Saturn, Uranus, Neptune, Sun | under 5 km |
| Pluto | 20 km |
| Moon | 137 km (about 1 arc-minute as seen from Earth) |

Over a 100-year run without reloading: planets stay within about 230 km, the Moon within about 1,700 km.

You can repeat this check yourself — see Test 1.

### What it does not model

- Bodies are points with mass. No tides, no spin, no flattened shapes. This is why the Moon is the least accurate body.
- No asteroids, comets, or individual moons other than Earth's.
- No solar wind, radiation pressure, or atmospheres.
- "Temperature" is a simple sunlight balance with no greenhouse effect. Earth shows about −17 °C, which is the correct no-greenhouse value.
- The Sun's path through the galaxy is a straight line. Over a few thousand years that is correct to far better than the eye can see; the galactic orbit only curves over millions of years.
- The galactic speed is known to about ±5 km/s.
- When you change the Sun's mass, its brightness is not changed.

## The screen

| Where | What it is for |
|---|---|
| Top left | switch between the **Simulator**, the **Universe** map, **Planet waves** (highlighted in gold) and **Sand patterns**; **Guide** opens the help; **Tools** shows or hides the panel |
| Bottom bar | the date, **Play / Pause**, **Reverse**, single steps, and **Speed**. Click the date to jump to another date |
| Right panel | six tabs, one open at a time: **Explore**, **Patterns**, **Measure**, **Change**, **Encounter**, **Accuracy** |

Less-used settings are folded away behind a blue line starting with **+** (for example "+ More view options").

## Controls

| Action | How |
|---|---|
| Rotate | drag |
| Zoom | mouse wheel |
| Pan | right-drag, or Shift + drag |
| Select a body | click it, or click its row in **Explore → Planets** |
| Follow a body | double-click it |
| Play / pause | Space, or the Play button |
| Run backwards | **Reverse** |
| One step | **+** / **−** (size set in the "step" box) |
| Go to a date | click the date in the bottom bar, pick a date, press **Go** (years 1750–2250). **Today** jumps to now |

**Speed** runs from real time (1 second = 1 second) to 20 years per second. If the computer cannot keep up, the status line at the bottom left says "speed limited by CPU"; the physics stays exact, it just runs slower.

## Tests

### Test 1 — Is it accurate?

1. Open the **Accuracy** tab.
2. Press **Run the NASA accuracy test**.
3. Read the table: each body's error in km after 5 simulated years.

For a second, independent check: jump to **Today**, select a planet, and compare "Distance to Sun" with NASA's *Eyes on the Solar System* or any planetarium app.

### Test 2 — Trace a pattern with lines

1. Open the **Patterns** tab.
2. Press the quick start **Earth–Venus rose**.
3. Let it run 8 years. A five-petal flower appears, because Venus goes round the Sun 13 times while Earth goes round 8 times.

Make your own:

1. Click the bodies to connect, in order. Two bodies give one line each time; three or more give a chain. Tick **close shape** to join the last back to the first.
2. Set "every N days".
3. Press **Add pattern**.

Each pattern has **Pause**, **Clear lines**, **CSV** (date and length of every line) and **Delete**. You can run several patterns at once with different colours and intervals.

### Test 3 — Trace paths

Trails follow each body's own path. Tick or untick **trail** per body in **Explore → Planets**.

The pattern depends on where you watch from:

- **Centre on → Earth**: the sky as seen from Earth. Planets make loops (retrograde motion). The preset **Venus seen from Earth** shows Venus drawing five loops in 8 years.
- **More view options → Turn the view with → Jupiter**: the view turns with Jupiter, so Jupiter stays still. Useful for seeing resonances.

Set **Trail length** to long or very long for slow outer planets.

### Test 4 — Motion through the Milky Way

1. **Centre on → Milky Way (galactic motion)**.
2. Press **Tilted**, then zoom out.
3. Green arrow = direction the Sun is travelling. Orange arrow = direction of the galactic centre.
4. Tick **Milky Way map** for a small map of where the Sun is in the galaxy.

The planets draw corkscrews behind the Sun. At true speed they are very stretched, because the Sun covers 52 AU per year while Earth's orbit is only 2 AU wide. Lower **Galactic speed shown** to squeeze them and see the shape; the label then says it is not true scale.

### Test 5 — Measure

1. Open the **Measure** tab.
2. Pick two bodies → **Add**.
3. You get the distance now (AU, km, light-time), the smallest and largest value with their dates, and a chart.
4. **CSV** exports every logged value.

"Angle seen from…" gives the angle between two bodies in the sky of a third. 0° means lined up on the same side (conjunction); 180° means on opposite sides (opposition). The minimum with its date tells you when an alignment happened.

"Log a value every N days" sets how often a value is stored.

Selecting a body shows its orbit (average distance, eccentricity, tilt, period, closest and farthest point), sunlight, temperature, and which bodies pull on it most.

- **gravity** = the pull itself.
- **tide** = the difference in pull between the near and far side of the body. This is what raises tides.

### Test 6 — Test a hypothesis

Change one thing at a time, so you know what caused the result.

1. Jump to **Today** or to a date. Pause.
2. Add the measurements you care about.
3. Click a planet, open the **Change** tab, and make one change:
   - **Mass ×** — for example 10 makes it ten times heavier.
   - **Orbit distance ×** — 0.8 moves it 20% closer. Its moons move with it and the orbit keeps its shape.
   - **Orbit speed ×** — above 1.414 on a circular orbit means it escapes.
   - **More ways to change it → Remove it**.
   - **Add a new body** — any mass, distance, direction and speed.
   - **Accuracy → Einstein's correction** off, to see what it does.
4. Press Play.
5. Hollow circles (**ghosts**) show where each body would be without your change. The table in the **Change** tab gives the shift in km.
6. Export CSV if you want to keep the numbers.
7. **Back to the real Solar System** returns to reality at the current date. Repeat with a different change.

The date line at the top left shows **MODIFIED** in orange whenever the system is not the real one.

Things to try:

| Question | How |
|---|---|
| What if Jupiter were a small star? | Jupiter → Mass × 80 |
| What if the Moon were closer? | Moon → Orbit distance × 0.5, then **Earth–Moon** zoom |
| What if Earth were at Mars's distance? | Earth → Orbit distance × 1.52, read sunlight and temperature |
| Does a planet between Mars and Jupiter survive? | Add a body at 2.8 AU, run 1,000 years, watch its eccentricity |
| What does a passing star do? | Add a body: 0.5 solar masses, 200 AU, speed 300% |
| Do planets lining up change the pull on Earth? | Select Earth, watch the tide column, add "angle seen from Earth" measurements |

If two bodies touch, they merge and the event is written to the event log. Untick **Merge on collision** to let them pass through each other instead.

### Test 7 — Send one planet towards another (Encounter tab)

Use this to answer questions like "what happens to Earth if Jupiter comes past, fast or slow?"

1. Open the **Encounter** tab.
2. Choose which planet to **send** and which one it goes **towards**.
3. Set the **speed** in km/s. This is the average over the trip (distance ÷ time).
4. Set the **closest pass** in million km. 0 means a direct hit. For scale, the Moon is 0.384 million km from Earth.
5. If you want, open **Where it starts and which side it passes**: start from where the planet is now or place it near the target first, and choose the passing side.
6. Press **Send it and play**.

The planet gets one starting push. After that it, and everything else, moves by gravity alone. Nothing is scripted.

The panel then reports, live:

| Line | Meaning |
|---|---|
| Apart now, closing at | distance and speed between the two |
| Pull on the target now | how hard the moving planet pulls, in m/s² and as a share of the Sun's pull |
| Closest pass, speed at the closest pass | what actually happened at the nearest point |
| Strongest pull, and how long it stayed above half | how quickly, and for how long, the target's motion was being changed |
| Push given | total change in the target's velocity caused by the pass, and how much of it was along its path (sped up or slowed down) |
| Orbit before → now | year length, distance, shape, speed, sunlight and temperature |
| Bullet points | what became of the target, its moon and the planet you sent |

**Compare fast and slow** runs the same pass at six speeds (¼× to 8× your speed), each on its own copy of the Solar System, and shows the results side by side. You can save the table as CSV.

What the physics says, and what the table shows:

- At the same closest distance, the **strongest pull is the same**, fast or slow. Gravity depends on distance, not on speed.
- A fast pass is over sooner, so the **total push is smaller**. A slow pass lasts longer and changes the orbit more.
- A planet that is **slowed drops closer to the Sun**, where its year is shorter and its average speed is higher. A planet that is sped up climbs farther out.
- Passing **behind** a planet pulls it backwards; passing **in front** pulls it forwards.

**Ready-made: Jupiter falls past Earth at its own speed.** At the top of the Encounter tab:

1. Choose the **closest pass** (120,000 km to 5 million km, centre to centre).
2. Choose what Jupiter does next: **falls into the Sun** or **just misses the Sun** (it passes 0.05 AU from the Sun's centre and comes back).
3. Press **Load and play**.

Jupiter keeps the speed it has (12.7 km/s). Only its direction is turned, on the one day when the line-up works (21 January 2027 for the fall into the Sun, 3 February 2027 for the near miss). It then falls for about 385 days, gaining speed all the way, and passes behind Earth in February 2028. Use the **Watch** buttons to see the whole path, Earth up close, or the Sun up close.

For these runs the panel also reports:

| Section | Meaning |
|---|---|
| Would Earth survive? | the touching distance, the break-up distance (closer than this Earth would be pulled apart), the tide raised on Earth, and how much lighter things get on the side facing Jupiter |
| Jupiter in Earth's sky | how wide it looks, how bright its light is compared with sunlight, how much of the night side it lights, and for how long |
| Length of the day | the day from noon to noon, before and after |
| Every pass of Jupiter by Earth | each later return, with date and distance |
| Jupiter's closest points to the Sun | date, distance and speed each time |
| The Sun | how fast the Sun itself is made to move, and its gain in mass if it swallows Jupiter |
| Other planets | the length of each planet's lap of the Sun, before and now |

Two things the simulator does not model, and says so: a planet being pulled apart inside the break-up distance, and tides changing a planet's spin. Jupiter's light is counted only while it stands more than 30° from the Sun in the sky.

`node tools/jupiter_scenarios.js` finds the launch for every case again; `node tools/jupiter_report.js` prints all the measurements, and `node tools/jupiter_report.js long 1000000 60` follows one case for 60 years.

Other tools for moving things:

- **Move by hand** (in **Change → More ways to change it**): switch it on, then drag any body to a new place. It keeps its velocity. Time pauses while you drag.
- **Make orbit circular**: gives the selected body exactly the speed for a circular orbit where it is.
- **Stop it dead**: removes its speed around the body it circles, so it falls straight in.

Limits:

- A trip may take at most 800 days. For a slow approach, start the planet nearer.
- If the side you choose lies along the direction of approach, the program picks a side that works and tells you.
- If the only path found runs into another body (for example the Sun), it says so instead of running it.
- Check: `node tools/validate_encounter.js` compares fly-bys with the exact textbook solution (agreement better than 0.01%) and confirms that the planet arrives at the distance you asked for.

### Trusting a result

- **Energy drift** in the **Accuracy** tab should stay tiny (around 1e-9). If it grows in one of your experiments, lower **Time step** and run again. If the answer changes, the first run was not accurate enough.
- Close encounters shorten the time step automatically.
- Two runs with the same start and the same changes give the same answer.

## Planet waves and frequencies (separate page)

This page is the project's own idea, designed by ChromaSecure: the planets shown as waves, each with a frequency you can hear. The top of the page has one card per planet with its frequency (orbits per Earth year) and wavelength (how far the Sun travels in one orbit). Click a card to hear that planet.

Open `waves.html`, or press **Planet waves** at the top left of any page.

It turns every orbit into a wave around the Sun's path, like a textbook wave diagram:

| Wave word | Meaning here |
|---|---|
| Centre line | the Sun |
| Amplitude | how far the planet swings from the Sun (AU) — the size of its orbit |
| Wavelength | how far the Sun travels through the Milky Way during one orbit (52.5 AU per year × period) |
| Frequency | orbits per year |

The page has:

1. **Curved chart** — the centre line bends with the Sun's path around the galaxy. The true bend is tiny (0.00002° in 12 years), so the **Bend** slider magnifies it and the label says by how much. Slide fully left for true scale.
2. **Straight chart** — the same waves on a straight Sun line. Move the pointer over it to read every planet's position; click a planet in the table to mark its amplitude and wavelength.
3. **Frequency scale** — all planets placed by orbits per year.
4. **Table** — distance in AU, million km and million miles; period; frequency; speed; wavelength.
5. **Neighbour ratios** — for example Venus : Earth = 13 : 8, Jupiter : Saturn = 5 : 2.

1 AU = 149,597,870.7 km = 92,955,807.3 miles.

Controls: **Start** date, **Time shown** (1 to 250 years), **Layout** (one lane per planet, or all on one true AU scale), **true path shape** (adds the planet's forward-and-back motion), Zoom + / −.

### Listen to the waves

Space is silent, and a planet's wave repeats only once per orbit — far too slow to hear. The page speeds each wave up into the range of hearing. The colour of each tone comes from the real shape of that planet's wave (Mercury's oval orbit gives it a slightly richer tone than Venus's near-circle).

| Do this | You hear |
|---|---|
| Click a planet under **Listen to the waves** | that planet's steady tone; click again to stop |
| **Hold all tones** | all planets shown in the charts together, as a chord |
| **Play the waves as music** | a yellow line crosses the charts; each planet sounds a note every time its wave reaches a crest, so the rhythm is the real rhythm of the orbits |
| **Silence** | everything stops |

- **Tempo** sets how many Earth years pass per second. At 1 year per second Earth sounds once a second and Mercury about four times.
- Click on chart 2 while the music plays to move the yellow line. The music loops over the time on screen, so zoom in to loop a shorter stretch.
- Planets with no crest in the time shown (Neptune in 12 years) stay silent in the music. Choose a longer time to hear them.

**Pitch** has two settings:

- **Octave-shifted** (default): each planet's real frequency is doubled a whole number of times until it can be heard. Doubling keeps the musical note and only changes the octave. Earth's year becomes 272.2 Hz, Venus 221.2 Hz, Jupiter 183.6 Hz.
- **True ratios**: every planet is sped up by the same amount, so the pitch steps between them are the real frequency ratios. Mercury is then very high and Neptune and Pluto fall below hearing; the **Speed-up** slider moves everything up or down together.

The waves come from the same gravity simulation as the simulator. Values marked * could not be measured over full waves in the chosen time; pick a longer time to measure them.

## Sand pattern lab (separate page)

Open `sand.html`, or press **Sand patterns** at the top left of any page.

Sand lies on a thin plate. A speaker shakes the plate with one steady tone. The sand bounces away from the parts that shake and collects on the lines that stay still. Every frequency gives a different picture (Chladni figures).

| Do this | What happens |
|---|---|
| Move the **frequency** slider, or type a number in Hz | the picture changes; the note name is shown next to it |
| **Lower / Higher resonance** | jumps to the next frequency at which the plate rings strongly — the clearest pictures |
| **Sweep upward** | slides the frequency slowly up (one octave every 20 seconds) |
| **Sound on** | you hear the tone that is shaking the plate |
| Click or drag on the plate | moves the speaker (yellow ring) |
| **Pictures to try** | ready-made pictures; **Planet tones** plays the planet tones from the Planet waves page |
| Click the chart or a table row | plays that frequency |

Settings:

- **Shape** round or square, **Material**, **size** and **thickness**. A bigger or thinner plate gives the same pictures at lower frequencies.
- **Strength**: how hard the plate is shaken. Stronger gives thinner, sharper lines.
- **Level**: *Auto* always forms a picture. *Fixed push* behaves like a real plate: the sand is lively near a resonance and slow or still between resonances.
- **Damping**: low damping gives sharp resonances and clean pictures.
- **colour the shaking**: blue shows where the plate moves most.

Where the speaker stands matters. From the centre of a round plate you only get rings. From the edge you also get straight lines through the centre.

### Which frequency makes the Earth–Jupiter star?

None exactly. On a round plate the sand lines at a resonance are always rings and straight lines through the centre, and each line through the centre gives two rays. So the number of rays is always even, and an 11-point star cannot form. The closest pictures, on the default plate (aluminium, 24 cm across, 1 mm thick):

| Picture | Frequency |
|---|---|
| 10 rays | 564.9 Hz |
| 12 rays | 799.8 Hz |
| 22 rays | 2,527.7 Hz |

These numbers belong to that plate only. Change the plate and the frequencies change, but the pictures stay the same.

### How accurate it is

- The plate's natural shapes and frequencies come from the standard theory of thin plates. Run `node tools/validate_plate.js` to check them: the round plate matches the published table (Leissa, NASA SP-160) within its printed rounding of 0.1%, and the square plate matches published values to 5 digits.
- The plate is ideal: perfectly even, flat, and free at the edges. A real plate held by a screw or a speaker rod rings a few percent off.
- The sand is a simple bounce model. It shows where the sand ends up, not the true path of each grain.

## Universe map (separate page)

Open it with the **Universe** link at the top left, or double-click `universe.html`. It is a map of real objects, each in its measured place: 119,625 stars, 6,476 planets round other stars, 48,083 galaxies, 3,008 nebulae and star clusters, and 44 landmarks.

### Moving around

| Do this | To |
|---|---|
| Drag | turn the view (on the flat Map: slide it) |
| Scroll, or **+** and **−** | zoom in and out (on the flat Map: towards the mouse) |
| Click an object | it moves to the middle of the screen and its facts open in the **Object** tab. The zoom stays as it is. |
| Double-click an object | fly in close to it |
| The scale buttons in the bottom bar | jump to **Solar System**, **Near stars**, **Star field**, **Milky Way**, **Local Group**, **Clusters**, **Cosmic web** or **Universe** |
| **Space**, **Sky** and **Map** in the bottom bar | change how you look (see below) |

The line above the bottom bar says how wide the screen is, for example "Screen is about 175,100 light-years wide".

### Three ways to look

- **Space** — you fly outside and see where things really are, in three dimensions. Far things behind the scene are kept quiet so each scale stays readable.
- **Sky** — you stand in one place and look around. It starts on Earth and shows tonight's sky: stars, the Milky Way band, and the Sun and planets where they are today. Objects with no measured distance appear here and on the Map only.
- **Map** — the whole sky laid flat on one oval, like a flat map of the whole Earth. The Milky Way runs along the middle and its centre is in the middle of the map. Every galaxy is a dot coloured by its distance: pale yellow is near, red is far (the key is in the **Explore** tab). **Show the whole map** zooms back out.

### The four tabs

| Tab | What it does |
|---|---|
| **Explore** | **Find** anything by name (Sirius, M 31, NGC 253, HIP 70890, Kepler-452 b, alpha cen). **Famous places** are one-click trips. **Show** switches each kind of object on or off; the slider shows fewer or more faint stars. |
| **Object** | Facts about what you clicked: distance, real size, brightness, colour and temperature, when the light you see left it, and how the distance is known. |
| **Measure** | The real distance between two things. |
| **Accuracy** | What is on the map, how far each part can be trusted, what is missing, and the sources. |

### Buttons on an object

| Button | What it does |
|---|---|
| **Fly there** | moves the view to the object at a fitting zoom |
| **See it from Earth** | switches to the Sky view and points at it |
| **Stand here** | puts you at that star or galaxy and shows the sky from there. The constellations change shape, and the Sun becomes one faint star. **Back to Earth** in the bottom bar returns. |
| **Measure from here** | makes it point A; the next thing you click is point B |
| **Real photo ↗** | opens a real sky photograph of that spot in a new tab (needs internet) |

### Test A — How far is Sirius from Procyon?

1. **Explore** tab, type `sirius`, press Enter. The view flies to Sirius.
2. Press **Measure from here**.
3. Type `procyon` in **Find** and press Enter (or click Procyon on the map).
4. Read the result: about **5.26 light-years** apart in space, and **25.7°** apart in Earth's sky. Light needs 5.26 years; Voyager 1 would need about 93,000 years.
5. **Keep this line** leaves it drawn on the map.

### Test B — Visit another planet system

1. Click **TRAPPIST-1** under **Famous places**.
2. The view flies in until you see seven orbits. The green ring is the zone where water could be liquid; planets e and f sit inside it.
3. Click a planet, on the map or in the table, for its size, year, temperature and whether water could be liquid.
4. **Planets move** sets how fast they go round.

Orbit sizes and year lengths are measured. Where each planet is on its orbit today, and how the orbits are tilted in space, are not known and are drawn as a guess.

### Test D — The whole universe on one map

1. Bottom bar: **Map**. You see the whole sky at once.
2. The grey band along the middle is the Milky Way. The strip with no galaxies along it is not empty space: our own galaxy's dust hides what lies behind.
3. The dots are 48,000 galaxies. They are not spread evenly. They bunch into clusters and long chains with empty gaps between them. This is the "cosmic web".
4. Scroll over the top of the map to zoom in on the **Virgo Cluster** and the **Coma Cluster**. Pale dots are near (Virgo, 54 million light-years), orange ones farther (Coma, about 310 million).
5. Click any dot. It moves to the middle and the **Object** tab gives its distance, size and position.
6. Bottom bar: **Space**, then **Cosmic web**. Now you see the same galaxies from outside, in three dimensions, with us in the middle.

### Test C — From Earth to the edge

1. Bottom bar: **Solar System**. Zoom in to see the inner planets, at today's real positions. The Sun's card has **Planets move** to set them going and **Back to today**.
2. **Near stars**: the catalogued stars within about 30 light-years, with names.
3. **Milky Way**: our galaxy from outside, with the Sun marked. Star clusters and nebulae are in their real places. The arms are the standard four-arm model, because nobody has seen our galaxy from outside.
4. **Local Group**: the Milky Way, Andromeda (M 31), Triangulum (M 33) and their dwarf galaxies.
5. **Clusters**: the nearest galaxy clusters. Galaxies gather in them and leave empty voids.
6. **Cosmic web**: 34,000 galaxies out to 2 billion light-years. The pattern points at us only because this survey thins out with distance: far away it sees just the brightest galaxies.
7. **Universe**: the orange circle is the edge of the observable universe, 46 billion light-years away. Click a far galaxy such as **JADES-GS-z14-0**: its light travelled for 13.5 billion years.

### The pictures

Galaxies, nebulae and clusters are drawn by the program, not photographed. The drawing follows the catalogue: a galaxy's class decides how tightly its arms are wound and whether it has a bar; its measured size, flattening and angle set how it sits in the sky. About 35 famous objects have their known features drawn by hand in code (the Sombrero's dust lane, the Ring Nebula's ring, the three dark lanes of the Trifid, the Crab's threads). Use **Real photo** to compare.

### How accurate it is

Run `node tools/validate_universe.js`. It makes 70 checks against published values and prints each one:

- Star positions within 0.002°, near-star distances within 0.6%.
- Nearby galaxies and well known clusters and nebulae within 1–2% of published distances.
- Far galaxy distances come from redshift. Tested on 154 galaxies whose distance was measured directly, the typical error is 23%. The Object tab says "worked out from its redshift" for these. This covers the 36,632 galaxies added from the 2MASS Redshift Survey (the survey has 44,599; the other 7,967 were already on the map from OpenNGC).
- The flat Map uses the Hammer projection, which keeps areas true. Like any flat map of a globe it stretches shapes near the edges.
- Galaxies in the Virgo and Fornax clusters are all put at their cluster's distance, because their own motion inside the cluster spoils the redshift method. The Object tab says so.
- The Sun's planets agree with NASA JPL Horizons within 0.15° between 2000 and 2050.
- The universe's age (13.79 billion years) and edge (46.1 billion light-years) follow from the Planck 2018 measurements.

What is missing: stars fainter than the catalogues (the Gaia satellite lists 1.8 billion; this map has the 119,625 brightest and best measured), most of the universe's estimated 2 trillion galaxies (the map has the 48,083 brightest catalogued ones, reaching about 2 billion light-years), and distances for about 900 nebulae and clusters, which therefore appear in the Sky view only.

## Entry screen (name and location)

When the owner has switched it on, the lab asks once per browser for your name, your city and country, and your location. Location must be switched on; if it is refused, the lab does not open.

- **Why:** only so the owner can know where Solar System Lab is being used. It is not used for anything else.
- **What is sent, once:** your name, the place you typed, your exact position, the date and time, and which page you opened. Your position is not followed afterwards.
- **Settings** are in `js/access-config.js`. While the address there is empty, the entry screen is off and nothing is asked or sent.

## Notes

- **Go**, **Today** and **Back to the real Solar System** return to the real Solar System. They clear trails, pattern lines and measurement logs. Export CSV first if you need the data.
- Dates are in TDB, the time scale astronomers use for orbits. It differs from clock time (UTC) by about 69 seconds.
- Before 1800 and after 2200 the simulator computes from the nearest edge, so far dates take a few seconds to load.

## Files

| File | Purpose |
|---|---|
| `index.html` | the simulator |
| `css/theme.css` | the shared look of all four pages |
| `universe.html`, `js/universe.js` | the Universe map page |
| `js/uni-shapes.js` | draws galaxies, nebulae and clusters from their catalogue class |
| `js/uni-landmarks.js` | hand-entered landmarks: galaxy clusters, quasars, far galaxies, the Voyagers |
| `js/cosmo.js` | sky directions, the Milky Way frame, universe distances, the Sun's planets |
| `js/uni-stars.js`, `js/uni-deep.js`, `js/uni-galaxies.js`, `js/uni-planets.js` | the catalogues, built by `node tools/build_universe.js <folder>` |
| `tools/validate_universe.js` | accuracy check for the Universe map: `node tools/validate_universe.js` |
| `waves.html`, `js/waves.js` | the Planet waves page |
| `sand.html`, `js/sand.js` | the sand pattern lab |
| `js/plate.js` | plate vibration engine |
| `tools/validate_plate.js` | accuracy check for the plate engine: `node tools/validate_plate.js` |
| `js/physics.js` | gravity engine |
| `js/encounter.js` | Encounter lab: aiming, measuring and reporting a fly-by |
| `tools/validate_encounter.js` | accuracy check for the Encounter lab: `node tools/validate_encounter.js` |
| `tools/jupiter_scenarios.js`, `js/scenarios.js` | finds and stores the launch for the ready-made Jupiter scenarios |
| `tools/jupiter_report.js` | prints every measurement for those scenarios |
| `js/app.js` | view and tools |
| `js/data.js` | NASA JPL data |
| `tools/fetch_horizons.mjs` | downloads fresh data from NASA: `node tools/fetch_horizons.mjs` |
| `tools/validate.js` | accuracy check from the command line: `node tools/validate.js` (add `--all` for every span 1800–2200) |
