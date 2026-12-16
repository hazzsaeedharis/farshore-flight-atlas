# Farshore Flight Atlas

[Play Farshore](https://hazzsaeedharis.github.io/farshore-flight-atlas/) in a modern browser with WebGL 2. The opening flight follows 42nd Street from the Hudson through Midtown Manhattan. Leave it running to visit Vesper and Aurelia, then return to Earth. If your device prefers reduced motion, you start parked at Hudson Terminal. Use **?** to pause or restart the tour.

## Flying

- Hold **W** or drag up to fly. Release to hover. Tap the scene or steer to take over from a guided flight. Sound starts on interaction. **M** or the speaker toggles sound.
- Use **← →** or **A / D** to turn, **↑ ↓** to climb or descend, **Shift** to boost, **Q / E** for fine turns and **S** to back up slowly. Touch controls for height appear when you take over.
- Hover and use a short drag or hold **Space + WASD** for small adjustments. Land when the green ring appears with **L**, **Land here** or by holding **↓**. Steer or press **L** again to cancel assisted landing. Take off with **Space**, **W** or **Take off**.
- Open **Worlds** to fly to a destination. Choose your current world to return to its terminal. **P** toggles automatic travel. Distances between planets are compressed. Climb above 850 m for manual spaceflight, follow the bearing and descend over the destination.

## New York

Fly east from Hudson Terminal along 42nd Street. Turn left for Central Park and Upper Manhattan or right for Lower Manhattan. Distance from a terminal never forces liftoff or prevents landing. Choose a clear street, park, river or flat roof with space for the wings and landing gear. A wall or roof edge can block a landing.

The map uses local metre coordinates, rotated to follow 42nd Street. Manhattan has individual building outlines with simplified roofs and estimated setbacks. Other boroughs use lower-detail city blocks and selected taller buildings. Facades, lighting, the terminal and distant horizons are artistic interpretations. Street widths are approximate. Roads and bridges use flat geometry. This is a flight game, with no live map service.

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

## Local development

Use Node.js 24 or newer. Run `npm ci`, then `npm run dev`. For a production preview, run `npm run build` and `npm run preview`. Run `npm test` for the flight-state tests. With the preview running, use `npx playwright install chromium` and `npm run test:browser` for desktop, phone, ultrawide and fallback checks. Pass a hosted URL after `--` to test a deployment.

## Assets

The spacecraft geometry, station geometry, procedural scenery, destination illustrations and material atlas were created for this project. The ship environment lighting uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest. The landing deck normal map comes from [Clean Asphalt](https://polyhaven.com/a/clean_asphalt). Both Poly Haven assets are CC0.

Earth’s daytime map and the drifting cloud layer are WebP conversions of the [NASA Blue Marble land, ocean, ice and cloud maps](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by NASA, Reto Stöckli and Robert Simmon. City lights use the 2016 [NASA Black Marble global map](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) from NASA Earth Observatory with Suomi NPP VIIRS data. Aurelia and Vesper use original procedural terrain with modified cloud lighting. The experience is an independent fictional project.

Flight audio is synthesized in the browser with Web Audio. All textures ship with the static site. Running the game requires no external map server, API key or audio service.
