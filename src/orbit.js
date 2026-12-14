import * as T from "three";

// Keep the planetary sky centered on the pilot while nearby orbital debris has parallax.
export function orbitalSky() {
  const sky = new T.Group();
  const positions = [],
    colors = [];
  let seed = 9031;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 4200; i++) {
    const a = rand() * Math.PI * 2,
      y = rand() * 2 - 1,
      r = Math.sqrt(1 - y * y) * 1280;
    positions.push(r * Math.sin(a), y * 1280, r * Math.cos(a));
    const intensity = 0.28 + rand() ** 3 * 0.72;
    colors.push(intensity * 0.91, intensity * 0.94, intensity);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  sky.add(
    new T.Points(
      geo,
      new T.PointsMaterial({
        vertexColors: true,
        size: 1.55,
        sizeAttenuation: false,
        toneMapped: false,
      }),
    ),
  );
  const maps = new Map();
  const planet = new T.Mesh(
    new T.SphereGeometry(224, 80, 40),
    new T.MeshStandardMaterial({ roughness: 1, emissive: 0x555555 }),
  );
  planet.position.set(134, -138, -535);
  planet.rotation.y = -0.74;
  planet.rotation.x = 0.28;
  planet.rotation.z = 0.13;
  sky.add(planet);
  const air = new T.Mesh(
    new T.SphereGeometry(228, 80, 40),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color(0x82cfff) } },
      vertexShader:
        "varying vec3 n;varying vec3 eye;void main(){vec4 v=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);eye=-v.xyz;gl_Position=projectionMatrix*v;}",
      fragmentShader:
        "varying vec3 n;varying vec3 eye;uniform vec3 tint;void main(){float glow=pow(1.-max(0.,dot(normalize(n),normalize(eye))),4.8);gl_FragColor=vec4(tint,glow*.84);}",
    }),
  );
  air.position.copy(planet.position);
  sky.add(air);
  const rocks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({
      color: 0x736b65,
      roughness: 0.92,
      flatShading: true,
    }),
    70,
  );
  const obj = new T.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const a = rand() * Math.PI * 2,
      r = 155 + rand() * 490;
    obj.position.set(r * Math.cos(a), (rand() - 0.6) * 155, r * Math.sin(a));
    obj.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    const s = 1 + rand() * 3;
    obj.scale.set(s * 0.8, s * 0.53, s * 1.3);
    obj.updateMatrix();
    rocks.setMatrixAt(i, obj.matrix);
  }
  const root = new T.Group();
  root.add(sky, rocks);
  root.visible = false;
  return {
    root,
    select(site) {
      if (!maps.has(site.id)) {
        const name = site.id === "new-york" ? "planet" : site.id + "-orbit";
        const map = new T.TextureLoader().load(
          import.meta.env.BASE_URL + "assets/" + name + ".webp",
        );
        map.colorSpace = T.SRGBColorSpace;
        maps.set(site.id, map);
      }
      planet.material.map = planet.material.emissiveMap = maps.get(site.id);
      air.material.uniforms.tint.value.set(site.color);
    },
    update(camera, dt) {
      sky.position.copy(camera.position);
      planet.rotation.y += dt * 0.0018;
    },
  };
}
