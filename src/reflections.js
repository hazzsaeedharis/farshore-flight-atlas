import * as T from "three";
import { street } from "./terrain.js";

// A reduced, slightly wider view leaves space at the edges for wave distortion.
// Only the skyline, landmarks and shore lights use layer 1.
export function reflections() {
  const target = new T.WebGLRenderTarget(640, 384);
  const mirror = new T.PerspectiveCamera();
  mirror.layers.set(1);
  const direction = new T.Vector3(),
    matrix = new T.Matrix4();
  const uniforms = {
    cityView: { value: target.texture },
    cityProjection: { value: matrix },
    strength: { value: 0 },
  };
  let last = -1;
  return {
    uniforms,
    update(renderer, scene, camera, f, time) {
      const lake = f.area === "Central Park";
      const strength = 1 - T.MathUtils.smoothstep(f.y, 145, 320);
      uniforms.strength.value = strength;
      if (!strength || time - last < 1 / 24) return;
      last = time;
      const portrait = camera.aspect < 0.82;
      target.setSize(portrait ? 384 : 640, portrait ? 640 : 384);
      const level = lake ? street + 0.21 : -f.local.height;
      mirror.position.copy(camera.position);
      mirror.position.y = 2 * level - camera.position.y;
      camera.getWorldDirection(direction);
      direction.y *= -1;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.x *= -1;
      mirror.up.z *= -1;
      mirror.lookAt(direction.add(mirror.position));
      mirror.fov = camera.fov + 10;
      mirror.aspect = camera.aspect;
      mirror.far = 3000;
      mirror.updateProjectionMatrix();
      mirror.updateMatrixWorld();
      matrix.multiplyMatrices(
        mirror.projectionMatrix,
        mirror.matrixWorldInverse,
      );
      const alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(alpha);
    },
    dispose() {
      target.dispose();
    },
  };
}

// Surface slopes break the reflected windows into vertical trails at grazing angles.
export const riverShader = `
  uniform sampler2D cityView;
  uniform mat4 cityProjection;
  uniform float strength;
  vec3 river(vec3 p, vec3 v, float dist, float chop,float fine) {
    vec2 q=p.xz;
    float swell=noise(q*.081+vec2(time*.23,-time*.12));
    float crossWave=noise(vec2(q.x*.62-q.y*.41,q.x*.34+q.y*.77)+time*vec2(.6,-.52));
    float small=1.-smoothstep(80.,390.,dist);
    float slope=(swell-.5)*.32+(chop-.5)*.67+(crossWave-.5)*.53+(fine-.5)*small*.32;
    slope*=1.-.7*smoothstep(220.,940.,dist);
    float graze=1.-clamp(v.y,0.,1.);
    float fresnel=.14+.74*pow(graze,3.);
    vec3 haze=mix(vec3(.047,.075,.187),vec3(.245,.085,.081),smoothstep(-.8,1.,-v.x));
    vec3 sky=mix(vec3(.012,.029,.082),haze,pow(graze,6.));
    vec3 reflected=sky;
    if(strength>0.){
      vec4 clip=cityProjection*vec4(p,1.);
      vec2 uv=clip.xy/max(clip.w,.001)*.5+.5;
      vec2 offset=vec2(.006*(swell+crossWave-1.),.152*slope)*(.32+graze);
      uv+=offset;
      vec2 edge=min(uv,1.-uv);
      float fade=strength*smoothstep(.0,.055,min(edge.x,edge.y))*step(.001,clip.w);
      vec4 sampleA=texture2D(cityView,uv);
      vec4 sampleB=texture2D(cityView,uv+vec2(.0015,.028*(fine-.5)));
      vec4 sampleC=texture2D(cityView,uv+vec2(-.0015,.072*(crossWave-.5)));
      vec4 lights=sampleA*.55+sampleB*.28+sampleC*.17;
      vec3 trails=lights.rgb*(1.05+smoothstep(.02,.26,max(lights.r,lights.b))*1.65);
      reflected=mix(sky,sky*(1.-lights.a)+trails,fade);
    }
    vec3 depth=vec3(.002,.011,.027)*(.53+.69*swell+.26*chop);
    vec3 c=mix(depth,reflected,clamp(fresnel+slope*.17,.08,.91));
    c+=vec3(.065,.125,.20)*smoothstep(.37,.63,slope)*small;
    return c;
  }`;
