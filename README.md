# Farshore Flight Atlas

Fly the Vesperwing, an original alien survey craft, between three illustrated worlds with interactive 3D landing stations. Aurelia is a green-sky ocean planet with a capsule outpost. Hudson Terminal faces a fictionalized New York Harbor. Ashfall Outpost sits on Vesper, a volcanic moon.

[Open the flight atlas](https://hazzsaeedharis.github.io/farshore-flight-atlas/)

Drag to orbit the docked spacecraft, or pinch and scroll to zoom. Launch to switch to a chase camera. Use the arrow keys or WASD to bank, climb and descend. The throttle adjusts speed. Choose **Enter orbit** for free flight against a starfield above the planet, then **Approach station** to transfer back to local airspace. Touch screens have on-screen flight controls. **Land at station** initiates an assisted return and touchdown. Selecting a destination transfers the craft directly to that pad. Local flight covers a 760 m radius around each site. Height is measured relative to the landing pad.

The **Landing site** menu works in fullscreen and during flight. Choosing another site takes you straight to its pad. Opening **Controls** pauses flight until you close it.

The craft, landing decks, terminals and nearby terrain are 3D geometry. The distant horizons use illustrated panoramas. New York is a scenic interpretation. A browser without WebGL 2 can still explore the three destination illustrations.

## Local development

Use Node.js 24 or newer. Run `npm ci`, then `npm run dev`. For a production preview, run `npm run build` and `npm run preview`. Run `npm test` for the flight-state tests. With the preview running, use `npx playwright install chromium` and `npm run test:browser` for desktop, phone, ultrawide and fallback checks. Pass a hosted URL after `--` to test a deployment.

## Assets

The spacecraft geometry, station geometry, procedural scenery, destination illustrations and material atlas were created for this project. The ship environment lighting uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest. The landing deck normal map comes from [Clean Asphalt](https://polyhaven.com/a/clean_asphalt). Both Poly Haven assets are CC0. The orbit view reuses the [Earth atmosphere texture in the Three.js example collection](https://github.com/mrdoob/three.js/blob/dev/examples/textures/planets/earth_atmos_2048.jpg), derived from [NASA Blue Marble imagery](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by NASA, Reto Stöckli and Robert Simmon, via the ISS project. Aurelia and Vesper use original procedural terrain maps. The experience is an independent fictional project.
