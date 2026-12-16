import * as T from "three";
import { sites } from "./flight.js";
import { sharedGlow } from "./world.js";

// Local landing sites sit at the north pole of each miniature world.
export function orbitalSky() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x02060e);
  let seed = 9031;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const positions = [],
    colors = [];
  for (let i = 0; i < 6500; i++) {
    const a = rand() * Math.PI * 2,
      y = rand() * 2 - 1,
      r = Math.sqrt(1 - y * y) * 16500;
    positions.push(r * Math.sin(a), y * 16500, r * Math.cos(a));
    const intensity = 0.12 + rand() ** 5 * 0.87;
    colors.push(intensity * 0.9, intensity * 0.94, intensity);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const stars = new T.Points(
    geo,
    new T.PointsMaterial({
      vertexColors: true,
      size: 1.55,
      sizeAttenuation: false,
      toneMapped: false,
    }),
  );
  scene.add(stars);
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: sharedGlow,
      color: 0xffe6be,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.setScalar(2500);
  stars.add(glow);
  glow.position.set(-5300, 1900, -11600);
  const sun = new T.Mesh(
    new T.SphereGeometry(160, 28, 16),
    new T.MeshBasicMaterial({ color: 0xfff9ec, toneMapped: false }),
  );
  sun.position.copy(glow.position);
  stars.add(sun);
  const globe = new T.SphereGeometry(680, 112, 72);
  const loader = new T.TextureLoader();
  for (const site of sites) {
    const name = site.id === "new-york" ? "planet" : site.id + "-orbit";
    const map = loader.load(
      import.meta.env.BASE_URL + "assets/" + name + ".webp",
    );
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const tint = new T.Color(site.color);
    const planet = new T.Mesh(
      globe,
      new T.ShaderMaterial({
        uniforms: { albedo: { value: map }, tint: { value: tint } },
        vertexShader: `varying vec3 n,eye; varying vec2 coord;
        void main(){coord=uv;n=mat3(modelMatrix)*normal;
          vec4 p=modelMatrix*vec4(position,1.);eye=cameraPosition-p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;}`,
        fragmentShader: `uniform sampler2D albedo;uniform vec3 tint; varying vec3 n,eye; varying vec2 coord;
        void main(){
          vec3 N=normalize(n),V=normalize(eye),L=normalize(vec3(-.84,.85,.27));
          float d=dot(N,L),rim=1.-max(0.,dot(N,V));
          vec3 land=texture2D(albedo,coord).rgb;
          vec3 c=land*(.046+max(0.,d)*1.24);
          c+=pow(rim,3.)*tint*(.08+.68*smoothstep(-.4,.74,d));
          c+=vec3(.11,.18,.27)*pow(rim,1.8)*max(d,0.);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
      }),
    );
    planet.position.set(site.x, -680, site.z);
    planet.rotation.set(0.38, -0.74, 0.19);
    scene.add(planet);
    const air = new T.Mesh(
      globe,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { tint: { value: tint } },
        vertexShader: `varying vec3 n,eye;void main(){vec4 v=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;eye=-v.xyz;gl_Position=projectionMatrix*v;}`,
        fragmentShader: `varying vec3 n,eye;uniform vec3 tint;void main(){
        float rim=1.-max(0.,dot(normalize(n),normalize(eye)));
        gl_FragColor=vec4(tint,pow(rim,5.)*.52);}`,
      }),
    );
    air.scale.setScalar(1.012);
    planet.add(air);
    if (site.id === "vesper") {
      for (const [inner, outer, opacity] of [
        [807, 893, 0.17],
        [904, 1050, 0.36],
        [1062, 1092, 0.25],
        [1120, 1192, 0.12],
      ]) {
        const ring = new T.Mesh(
          new T.RingGeometry(inner, outer, 144),
          new T.MeshBasicMaterial({
            color: 0xe6a376,
            transparent: true,
            opacity,
            side: T.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        planet.add(ring);
      }
    }
  }
  const particles = new Float32Array(400 * 3);
  for (let i = 0; i < particles.length; i++) particles[i] = rand() * 400 - 200;
  const specks = new T.BufferGeometry();
  specks.setAttribute("position", new T.BufferAttribute(particles, 3));
  const dust = new T.Points(
    specks,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying float strength; void main(){
      vec3 delta=mod(position-cameraPosition+200.,400.)-200.;
      strength=.64*(1.-smoothstep(80.,200.,length(delta)));
      vec4 v=viewMatrix*vec4(cameraPosition+delta,1.);
      gl_Position=projectionMatrix*v;gl_PointSize=clamp(115./-v.z,1.,3.);}`,
      fragmentShader:
        "varying float strength;void main(){gl_FragColor=vec4(.76,.87,1.,strength);}",
    }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
  return { scene, stars };
}
