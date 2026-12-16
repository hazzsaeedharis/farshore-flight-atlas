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
  glow.position.set(-10400, 7400, 4500);
  const sun = new T.Mesh(
    new T.SphereGeometry(160, 28, 16),
    new T.MeshBasicMaterial({ color: 0xfff9ec, toneMapped: false }),
  );
  sun.position.copy(glow.position);
  stars.add(sun);
  const globe = new T.SphereGeometry(680, 112, 72);
  const loader = new T.TextureLoader();
  const texture = (name, color = false) => {
    const t = loader.load(
      import.meta.env.BASE_URL + "assets/" + name + ".webp",
    );
    t.wrapS = T.RepeatWrapping;
    t.anisotropy = 4;
    if (color) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const clouds = texture("clouds"),
    cities = texture("night");
  const wind = { value: 0 };
  const vertexShader = `varying vec3 n,eye; varying vec2 coord;
    void main(){
      coord=uv;
      n=mat3(modelMatrix)*normal;
      vec4 p=modelMatrix*vec4(position,1.);
      eye=cameraPosition-p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`;
  for (const site of sites) {
    const earth = site.id === "new-york",
      lava = site.id === "vesper";
    const map = texture(earth ? "planet" : site.id + "-orbit", true);
    const uniforms = {
      albedo: { value: map },
      clouds: { value: clouds },
      cities: { value: cities },
      wind,
      tint: {
        value: new T.Color(earth ? 0x418cff : lava ? 0xff773f : 0x42ebdb),
      },
      sun: { value: glow.position.clone().normalize() },
    };
    const planet = new T.Mesh(
      globe,
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        defines: { EARTH: earth, VOLCANIC: lava },
        fragmentShader: `
      uniform sampler2D albedo,clouds,cities;
      uniform vec3 tint,sun;
      uniform float wind;
      varying vec3 n,eye;
      varying vec2 coord;
      void main(){
        vec3 N=normalize(n),V=normalize(eye);
        float mu=max(0.,dot(N,V)),d=dot(N,sun);
        float day=smoothstep(-.13,.14,d);
        float light=pow(max(0.,d),.63);
        vec3 base=texture2D(albedo,coord).rgb;
        vec2 uv=coord+vec2(wind,0.);
        #ifdef EARTH
          float ocean=smoothstep(.02,.13,base.b-base.r);
          base=mix(base,vec3(.006,.039,.125)+base*.32,ocean*.8);
          float lamp=texture2D(cities,coord).r;
          vec3 night=vec3(1.,.51,.19)*pow(smoothstep(.14,.95,lamp),1.6)*1.45;
        #elif defined(VOLCANIC)
          uv=vec2(uv.x+.33,1.-uv.y);
          float ocean=0.;
          vec3 night=vec3(1.,.125,.009)*smoothstep(.26,.65,base.r-base.g);
          base*=.81;
        #else
          uv.x+=.53;
          float ocean=smoothstep(.02,.24,base.b-base.r);
          vec3 night=vec3(0.);
          base=mix(base,base*vec3(.12,.37,.45),ocean);
        #endif
        // A separate wind layer offsets the cloud shadows along the light.
        float coverage=texture2D(clouds,uv).r;
        float shadow=texture2D(clouds,uv+vec2(-.0018,.0026)).r;
        #ifdef VOLCANIC
          coverage*=.24;
          shadow*=.24;
        #endif
        float glint=pow(max(0.,dot(reflect(-sun,N),V)),66.)*ocean;
        vec3 color=base*(.022+1.24*light)*(1.-shadow*.56);
        color+=vec3(1.,.84,.63)*glint*day*.8;
        color+=night*(1.-day);
        vec3 cloudLight=vec3(.92,.97,1.)*(.018+light*1.1+.14*day);
        cloudLight*=1.-.25*max(shadow-coverage,0.);
        color=mix(color,cloudLight,smoothstep(.02,.98,coverage));
        float rim=1.-clamp(mu,0.,1.);
        float scatter=.54*pow(rim,2.4)+.48*pow(rim,9.);
        color+=tint*(scatter+.035)*(light+.23)*smoothstep(-.36,.1,d);
        color+=vec3(.54,.18,.052)*pow(1.-smoothstep(0.,.17,abs(d)),3.)*(coverage+.12);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
      }),
    );
    planet.position.set(site.x, -680, site.z);
    if (earth) planet.rotation.set(-0.86, -0.28, 0);
    else if (lava) planet.rotation.set(-0.15, -0.31, 0.46);
    else planet.rotation.set(0.38, -0.74, 0.19);
    scene.add(planet);
    // The back faces lie behind the globe, so depth testing confines the
    // exponential falloff to the narrow band outside the horizon.
    const air = new T.Mesh(
      globe,
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        fragmentShader: `varying vec3 n,eye;uniform vec3 tint,sun;
      void main(){
        vec3 N=normalize(n),V=normalize(eye);
        float ray=dot(N,V);
        float height=max(0.,1.-ray*ray-.932);
        float light=smoothstep(-.4,.74,dot(normalize(N-ray*V),sun));
        gl_FragColor=vec4(tint,light*.68*exp(-height*66.)*(1.-smoothstep(.045,.068,height)));
        #include <colorspace_fragment>
      }`,
      }),
    );
    air.scale.setScalar(1.036);
    planet.add(air);
    if (site.id === "vesper") {
      const rings = new T.Mesh(
        new T.RingGeometry(790, 1210, 192),
        new T.ShaderMaterial({
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
          uniforms,
          vertexShader: `
            varying vec3 delta;
            void main(){
              delta=mat3(modelMatrix)*position;
              gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
          fragmentShader: `
            varying vec3 delta;
            uniform vec3 sun;
            float band(float r,float a,float b,float fade){
              return smoothstep(a,a+fade,r)*(1.-smoothstep(b-fade,b,r));
            }
            void main(){
              float r=length(delta);
              float density=.36*band(r,790.,895.,38.)+.8*band(r,908.,1050.,12.)
                +.55*band(r,1063.,1094.,7.)+.31*band(r,1104.,1210.,49.);
              float fine=.5+.5*sin(r*1.83+sin(r*.86)*1.3);
              float bands=.69+.12*sin(r*.224)+.09*sin(r*.58)
                +.2*mix(fine,.5,smoothstep(.35,3.,fwidth(r)));
              vec3 closest=delta+sun*max(0.,-dot(delta,sun));
              float light=.055+.945*smoothstep(656.,708.,length(closest));
              vec3 c=mix(vec3(.32,.147,.08),vec3(.99,.83,.62),bands)*light;
              gl_FragColor=vec4(c,density*bands);
              #include <colorspace_fragment>
            }`,
        }),
      );
      rings.rotation.x = Math.PI / 2;
      planet.add(rings);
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
  return { scene, stars, wind };
}
