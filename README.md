# Farshore Flight Atlas

Fly the Vesperwing, an original alien survey craft, between three illustrated worlds with interactive 3D landing stations. Aurelia is a green-sky ocean planet with a capsule outpost. Hudson Terminal faces a fictionalized New York Harbor. Ashfall Outpost sits on Vesper, a volcanic moon.

[Open the flight atlas](https://hazzsaeedharis.github.io/farshore-flight-atlas/)

## Flying between stations

Start on Aurelia with New York straight ahead. Choose a destination from the menu or cards to set a course. Changing course preserves your position, heading and momentum. Travel takes place in a shared, compressed flight area. The distances, speeds and atmospheric transitions are tuned for short flights.

- Press **Space** or choose **Take off** to lift off vertically. Use **W / S** for throttle and hold **Shift** for full power.
- Use **↑ / ↓** for pitch, **← / →** or **A / D** to bank and turn, and **Q / E** for fine rudder control. Release the controls to level off.
- Climb past 380 m into space, follow the course arrow and descend toward the station. The arrow shows horizontal bearing. The target readout measures horizontal distance to the pad.
- Reduce speed on approach. Press **Space** to brake into a hover. With level wings and less than 10 m of horizontal distance, hold **↓** to settle onto the deck. Near-zero throttle allows vertical movement. The ship maintains clearance away from the pad.
- Press **P** or choose **Autopilot** to fly a guided route, including takeoff and landing. Steer or change throttle to take over. Opening **Controls** pauses flight.
- On touchscreens use the arrows, throttle slider and **B** for braking. Drag to orbit and pinch to zoom while docked.

The craft, landing decks, terminals and nearby terrain are 3D geometry. The distant horizons use illustrated panoramas. New York is a scenic interpretation. A browser without WebGL 2 can still explore the three destination illustrations.

## Local development

Use Node.js 24 or newer. Run `npm ci`, then `npm run dev`. For a production preview, run `npm run build` and `npm run preview`. Run `npm test` for the flight-state tests. With the preview running, use `npx playwright install chromium` and `npm run test:browser` for desktop, phone, ultrawide and fallback checks. Pass a hosted URL after `--` to test a deployment.

## Assets

The spacecraft geometry, station geometry, procedural scenery, destination illustrations and material atlas were created for this project. The ship environment lighting uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest. The landing deck normal map comes from [Clean Asphalt](https://polyhaven.com/a/clean_asphalt). Both Poly Haven assets are CC0. The orbit view reuses the [Earth atmosphere texture in the Three.js example collection](https://github.com/mrdoob/three.js/blob/dev/examples/textures/planets/earth_atmos_2048.jpg), derived from [NASA Blue Marble imagery](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by NASA, Reto Stöckli and Robert Simmon, via the ISS project. Aurelia and Vesper use original procedural terrain maps. The experience is an independent fictional project.
