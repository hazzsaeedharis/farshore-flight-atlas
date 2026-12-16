# Farshore Flight Atlas

[Play Farshore](https://hazzsaeedharis.github.io/farshore-flight-atlas/) in a modern browser with WebGL 2. The opening flight follows 42nd Street from the Hudson through Midtown Manhattan at night, slowing down for Times Square. Leave it running to visit Vesper and Aurelia, then return to Earth. If your device prefers reduced motion, you start parked at Hudson Terminal. Use **?** to pause or restart the tour.

## Flying

- Hold **W** or drag up to fly. Release to hover. Tap the scene or steer to take over from a guided flight. Sound starts on interaction. **M** or the speaker toggles sound.
- Use **← →** or **A / D** to turn, **↓** to pull up and **↑** to descend, **Shift** to boost, **Q / E** for fine turns and **S** to back up slowly. Touch buttons keep their labeled climb and descend directions. The readout shows speed in km/h, including vertical motion, plus clearance in metres above the surface. During orbital travel the height uses the terminal as its reference.
- Hover and use a short drag or hold **Space + WASD** for small adjustments. Land when the green ring appears with **L**, **Land here** or by holding **↑**. Steer or press **L** again to cancel assisted landing. Take off with **Space**, **W** or **Take off**.
- Open **Worlds** to fly to a destination. Choose your current world to return to its terminal. **P** toggles automatic travel. Distances between planets are compressed.
- To travel manually, climb into **High atmosphere** (above 570 m). Face the planet you want and hold **W** or drag up. The ship completes the climb to orbit and starts its approach within 1,550 m of the destination. Turn toward another planet to change course or turn back to return. Release thrust to slow down and hold **↑** to land on clear ground.

## New York

Open **Worlds** while flying over New York or parked there and choose **Statue of Liberty**, **Brooklyn Bridge** or **Central Park**. The ship climbs above the skyline, flies to the selected viewpoint and hovers. You can steer at any time.

For a low pass under **Brooklyn Bridge**, wait for the hover 15 m above the East River, then hold **W** or drag up for about seven seconds. Stay between the towers and below 30 m above the water. You can land on the river and take off again under the span.

Fly east from Hudson Terminal along 42nd Street. Turn left for Central Park and Upper Manhattan or right for Lower Manhattan. Distance from a terminal never forces liftoff or prevents landing. Choose a clear street, park, river or flat roof with space for the wings and landing gear. A wall or roof edge can block a landing.

Watch the place name under the flight instruments. The route passes Times Square, Bryant Park and Grand Central Terminal. Fly close to the Chrysler Building, Empire State Building and One World Trade Center to see their names. Labels use approximate footprints and nearby streets.

The map uses local metre coordinates, rotated to follow 42nd Street. Manhattan has individual building outlines with simplified roofs and estimated setbacks. Other boroughs use lower-detail city blocks and selected taller buildings. Facades, lighting, the terminal and distant horizons are artistic interpretations. Street widths are approximate. The Brooklyn Bridge has a raised deck, stone towers, cables and moving traffic. The centre span is open underneath. The piers, cables and approach ramps block flight. Other crossings use flat geometry. The cars follow timed, simplified lanes near the ship and clear a landing space. Central Park has seven mapped water bodies, open lawns and groves of 3D trees. Most tree locations and heights are simulated. The trees block landings, while open water and lawns allow them. At low altitude, the river and lakes reflect a reduced view of nearby buildings, landmarks and shore lights, updated up to 24 times a second. The simulation uses no live traffic or map service.

The night scenery draws on [Times Square displays](https://www.timessquarenyc.org/business-community/advertisement-sponsorships), the [Central Park Conservancy map](https://assets.centralparknyc.org/media/documents/CPCWeb_Downloadablemaps_202407_General.pdf), [Bryant Park](https://bryantpark.org/the-park/hours-and-directions), [Grand Central](https://grandcentralterminal.com/), the [Chrysler crown](https://smarthistory.org/van-alen-the-chrysler-building/), [Empire State tower lights](https://www.esbnyc.com/about/tower-lights/calendar) and [One World Trade Center](https://www.som.com/projects/one-world-trade-center/). All billboard designs are original.

The Statue of Liberty uses the [Mint model](https://mint.gg/free-3d-models/statue-of-liberty) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The mesh was rescaled and compressed, with new lighting and a separate star-shaped base. Proportions and lighting draw on the [National Park Service](https://www.nps.gov/stli/learn/statue-of-liberty-facts.htm), [NYC DOT bridge dimensions](https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml) and [Brooklyn Bridge lighting](https://www.nyc.gov/html/dot/html/pr2024/brooklyn-bridge-glow-up.shtml).

The orbital transition blends the modelled landing zone into a separate globe view. Visual references include NASA imagery of [Earth’s atmospheric limb](https://eol.jsc.nasa.gov/Collections/EarthObservatory/articles/EarthsLimbwithaCrescentMoon.htm), [coral lagoons](https://science.nasa.gov/missions/landsat/landsat-takes-the-temperature-of-atoll-lagoons/) and [Io](https://science.nasa.gov/jupiter/jupiter-moons/io/facts/).

## Map sources and offline preparation

The bundled `src/nyc.bin` contains gzipped JSON. The browser builds the nearby city in 480 m tiles, using the same footprints for collisions and visible buildings. Source data comes from the City of New York via NYC Open Data. This independent project has no city affiliation.

To refresh the map, download the following GeoJSON exports into a temporary directory, keeping the listed filenames. With Python 3 and Shapely 2 installed, run `python scripts/city.py /path/to/exports` from the project root. Neither is required to build, deploy or play the game.

| Filename | Source | Export filters and fields |
| --- | --- | --- |
| buildings.json | [NYC building footprints](https://data.cityofnewyork.us/d/5zhs-2jue) | bin < 2000000, the_geom, height_roof, bin |
| outer.json | [NYC building footprints](https://data.cityofnewyork.us/d/5zhs-2jue) | bin >= 2000000 and height_roof > 145 ft, same fields |
| boroughs.json | [Borough boundaries](https://data.cityofnewyork.us/d/gthc-hcne) | Five shoreline-clipped boroughs, the_geom and borocode |
| roads.json | [Street centerline](https://data.cityofnewyork.us/d/inkn-q76z) | the_geom, rw_type, post_type |
| parks.json | [Parks properties](https://data.cityofnewyork.us/d/enfh-gkve) | multipolygon, signname |
| blocks.json | [2020 census blocks](https://data.cityofnewyork.us/d/wmsu-5muw) | the_geom, borocode |

To rebuild the two smaller scenery files, add NumPy to the Python environment and run `python scripts/scenery.py /path/to/exports` after preparing the city. Place these inputs in the same directory. The GeoJSON queries use the bounding box 40.804, -73.985, 40.759, -73.945 and a 50,000 row limit.

| Filename | Source | Export filters and fields |
| --- | --- | --- |
| hydro.json | [NYC hydrography](https://data.cityofnewyork.us/d/pjs3-c3z5) | within_box on the_geom, multipolygons |
| trees.json | [NYC Forestry Tree Points](https://data.cityofnewyork.us/d/hn5i-inap) | within_box on location, tpstructure = 'Full', location and dbh |
| libmint.glb | [Statue of Liberty](https://mint.gg/free-3d-models/statue-of-liberty) | GLB with 19,172 triangles |

`src/park.bin` contains gzipped JSON with the shorelines and tree positions and heights. `src/liberty.bin` contains a gzipped little-endian vertex count, signed XYZ positions in centimetres and unsigned triangle indices, all 16-bit. No external API or paid map service runs during play.

## Local development

Use Node.js 24 or newer. Run `npm ci`, then `npm run dev`. For a production preview, run `npm run build` and `npm run preview`. Run `npm test` for the flight-state tests. With the preview running, use `npx playwright install chromium` and `npm run test:browser` for desktop, phone, ultrawide and fallback checks. Pass a hosted URL after `--` to test a deployment.

## Assets

The spacecraft geometry, station geometry, procedural scenery, destination illustrations and material atlas were created for this project. The ship environment lighting uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest. The landing deck normal map comes from [Clean Asphalt](https://polyhaven.com/a/clean_asphalt). Both Poly Haven assets are CC0.

Earth’s daytime map and the drifting cloud layer are WebP conversions of the [NASA Blue Marble land, ocean, ice and cloud maps](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by NASA, Reto Stöckli and Robert Simmon. City lights use the 2016 [NASA Black Marble global map](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) from NASA Earth Observatory with Suomi NPP VIIRS data. Aurelia and Vesper use original procedural terrain with modified cloud lighting. The experience is an independent fictional project.

Flight audio is synthesized in the browser with Web Audio. All textures ship with the static site. Running the game requires no external map server, API key or audio service.
