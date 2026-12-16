# Farshore Flight Atlas

Fly the Vesperwing, an original alien survey craft, between three illustrated worlds with interactive 3D landing stations. Aurelia is a green-sky ocean planet with a capsule outpost. Hudson Terminal faces a fictionalized New York Harbor. Ashfall Outpost sits on Vesper, a volcanic moon.

[Open the flight atlas](https://hazzsaeedharis.github.io/farshore-flight-atlas/)

## Flying between stations

Start on Aurelia with New York straight ahead. Choose a destination from the menu or cards to set a course. Changing course preserves your position, heading and momentum. Travel takes place in a shared, compressed flight area. The distances, speeds and atmospheric transitions are tuned for short flights.

- Press **Space** or choose **Take off** to lift off vertically. Use **W / S** for throttle and hold **Shift** for full power.
- Use **↑ / ↓** for pitch, **← / →** or **A / D** to bank and turn, and **Q / E** for fine rudder control. Release the controls to level off.
- Climb past 380 m into space, follow the course arrow and descend toward the station. The arrow shows horizontal bearing. The target readout measures horizontal distance to the pad.
- Press **Space** to brake into a hover. The camera rises and a green ring marks clear ground. Hold **↓** with level wings for manual descent, or press **L** for **Land here**. Press it again or steer to cancel. A station pad centers the craft on contact. Elsewhere the ship keeps its landing position and heading, then lifts into a hover on takeoff.
- Press **P** or choose **Autopilot** to fly a guided route, including takeoff and landing. Steer or change throttle to take over. Opening **Controls** pauses flight.
- On touchscreens use the arrows, throttle slider and **B** for braking. Drag to orbit and pinch to zoom while docked.
- Sound starts with your first flight. Use **M** or the speaker button to mute or unmute. The browser remembers this setting. The engine responds to power, the wind fades in space and takeoff and touchdown have their own cues.

## Exploring New York

Press **P** at Caldera Station for a guided flight to Hudson Terminal. Once docked in New York, press **Space** and fly straight along the central avenue. Press **Space** again to stop at a cross street. Turn in place with **Q / E**. Hold **Space** and use **WASD**, or drag on the scene while hovering, to ease sideways or back up without changing heading. Climb above the towers to try a roof landing. Height measures the clearance beneath the ship during local flight.

The city has 60 towers on a compact waterfront grid. Every roof has room to touch down near the center. A clear street, open water, Vesper’s basalt plains and broad flat rock tops also support landings within 700 game metres of a station. Obstructions and roof edges need wing and landing gear clearance. The craft brakes at walls. Autopilot climbs out of the street and travels to a station.

The craft, landing decks, terminals and nearby terrain are 3D geometry. The distant horizons use illustrated panoramas. New York is a scenic interpretation. A browser without WebGL 2 can still explore the three destination illustrations.

## Local development

Use Node.js 24 or newer. Run `npm ci`, then `npm run dev`. For a production preview, run `npm run build` and `npm run preview`. Run `npm test` for the flight-state tests. With the preview running, use `npx playwright install chromium` and `npm run test:browser` for desktop, phone, ultrawide and fallback checks. Pass a hosted URL after `--` to test a deployment.

## Assets

The spacecraft geometry, station geometry, procedural scenery, destination illustrations and material atlas were created for this project. The ship environment lighting uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest. The landing deck normal map comes from [Clean Asphalt](https://polyhaven.com/a/clean_asphalt). Both Poly Haven assets are CC0.

Earth’s daytime map and the drifting cloud layer are WebP conversions of the [NASA Blue Marble land, ocean, ice and cloud maps](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by NASA, Reto Stöckli and Robert Simmon. City lights use the 2016 [NASA Black Marble global map](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) from NASA Earth Observatory with Suomi NPP VIIRS data. Aurelia and Vesper use original procedural terrain with modified cloud lighting. The experience is an independent fictional project.

Flight audio is synthesized in the browser with Web Audio. All textures ship with the static site. Running the game requires no external map server, API key or audio service.
