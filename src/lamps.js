// The lights of the cars while driving: a glow at every lamp, the beam on the road in front and a red shine behind.
import * as THREE from 'three';

const picture = (w, h, paint) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); paint(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return map;
};
const radial = (c, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([at, color]) => g.addColorStop(at, color)); return g; };

const LAMPS = [[0.69, 0.665, 1.93, 0], [-0.69, 0.665, 1.93, 0], [0.74, 0.87, -2.2, 1], [-0.74, 0.87, -2.2, 1]]; // x, y, z on the glass of the lamp and 1 for red
const BEAM = 17; // metres

// A glow at a lamp that shines in the direction `look`: from behind it is not visible.
function glowing(settings, look) {
  const material = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...settings }), way = { value: look.clone().normalize() };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.way = way;
    // The bodywork around the light curves towards you and would cut the glow: count it as 20 cm closer.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 way; varying float vSeen;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 closer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + 0.2, 1.0);
        gl_Position.z = closer.z / closer.w * gl_Position.w;
        vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeen = smoothstep(-0.15, 0.2, dot(normalize((viewMatrix * vec4(way, 0.0)).xyz), normalize(-middle.xyz)));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSeen;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vSeen;');
  };
  material.customProgramCacheKey = () => 'tesla-glow';
  return material;
}

export function buildCameras(points) { // the red lights at the cameras while Sentry is on; points: where, and the direction the camera looks
  const g = new THREE.Group(); g.visible = false;
  const map = picture(64, 64, (c) => { c.fillStyle = radial(c, 32, 32, 32, [[0, '#ffffff'], [0.14, '#ff8a80'], [0.24, 'rgba(255,25,15,.95)'], [0.45, 'rgba(255,20,10,.35)'], [1, 'rgba(255,20,10,0)']]); c.fillRect(0, 0, 64, 64); });
  for (const [at, look] of points) { const s = new THREE.Sprite(glowing({ map }, look)); s.position.copy(at); s.scale.set(0.24, 0.24, 1); s.renderOrder = 6; g.add(s); }
  return { lights: g, shine: (level) => { g.visible = level > 0; for (const s of g.children) s.material.opacity = level; } };
}

export function buildLamps(count) { // for this many cars; put(i, x, z) places them, show(0 to 1) turns them on
  const g = new THREE.Group(); g.visible = false;
  const glow = picture(128, 128, (c) => { c.fillStyle = radial(c, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.1, 'rgba(255,255,255,.9)'], [0.25, 'rgba(255,255,255,.28)'], [0.55, 'rgba(255,255,255,.06)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(0, 0, 128, 128); });
  const light = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const shape = (color) => { // for the lamps in the model that light up in their own shape
    const m = new THREE.MeshBasicMaterial({ color, opacity: 0, transparent: true, depthWrite: false, toneMapped: false }); m.visible = false;
    m.onBeforeCompile = (shader) => { // counts as 1 cm closer, so it is in front of the lamp itself
      shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 closer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + 0.01, 1.0); gl_Position.z = closer.z / closer.w * gl_Position.w;');
    };
    return m;
  };
  const shapes = { tail: shape('#ff2418'), head: shape('#f3f7ff'), back: shape('#ffffff') };
  const lit = (m, level) => { m.visible = level > 0; m.opacity = level; };
  // The lamps go round the corner of the car, so they also shine to their own side.
  const looks = LAMPS.map(([x, , , red]) => glowing({ map: glow, color: red ? '#ff1a0c' : '#e9f0ff' }, new THREE.Vector3(0.55 * Math.sign(x), 0.1, red ? -1 : 1)));
  const cars = Array.from({ length: count }, () => {
    const car = new THREE.Group(); g.add(car);
    for (const [i, [x, y, z, red]] of LAMPS.entries()) { const s = new THREE.Sprite(looks[i]); s.position.set(x, y, z); s.scale.set(red ? 0.9 : 0.8, red ? 0.6 : 0.62, 1); s.renderOrder = 4; car.add(s); }
    return car;
  });
  const beam = picture(256, 512, (c, w, h) => { // two cones that widen and fade out
    c.filter = 'blur(9px)';
    for (const x of [-0.69, 0.69]) {
      const at = w / 2 + (x / 7) * w, fade = c.createLinearGradient(0, h, 0, 0);
      fade.addColorStop(0, 'rgba(225,235,255,.0)'); fade.addColorStop(0.07, 'rgba(225,235,255,.55)'); fade.addColorStop(0.4, 'rgba(225,235,255,.26)'); fade.addColorStop(1, 'rgba(225,235,255,0)');
      c.fillStyle = fade; c.beginPath(); c.moveTo(at - 9, h); c.lineTo(at + 9, h); c.lineTo(at + 78, 0); c.lineTo(at - 78, 0); c.fill();
    }
  });
  const red = picture(128, 128, (c) => { c.fillStyle = radial(c, 64, 64, 64, [[0, 'rgba(255,30,15,.6)'], [0.5, 'rgba(255,30,15,.18)'], [1, 'rgba(255,30,15,0)']]); c.fillRect(0, 0, 128, 128); });
  const pools = [[beam, 7, BEAM, 2.1 + BEAM / 2, 0.8], [red, 2.8, 2.4, -3.0, 0.45]].map(([map, wide, long, z, most]) => {
    const flat = new THREE.PlaneGeometry(wide, long); flat.rotateX(-Math.PI / 2); flat.rotateY(Math.PI); flat.translate(0, 0.004, z);
    const m = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map, ...light }), count); m.frustumCulled = false; m.renderOrder = -1.2; m.material.userData.most = most; g.add(m);
    return m;
  });
  const matrix = new THREE.Matrix4();
  const put = (i, x, z) => { cars[i].position.set(x, 0, z); for (const p of pools) { p.setMatrixAt(i, matrix.makeTranslation(x, 0, z)); p.instanceMatrix.needsUpdate = true; } };
  for (let i = 0; i < count; i++) put(i, 0, 0);
  const show = (level) => { g.visible = level > 0; lit(shapes.tail, level); lit(shapes.head, level); looks.forEach((m, i) => { m.opacity = level * (LAMPS[i][3] ? 0.35 : 0.5); }); for (const p of pools) p.material.opacity = level * p.material.userData.most; };
  // The white reversing lights, in the lamps on the trunk lid.
  const backs = [0.5, -0.5].map((x) => glowing({ map: glow, color: '#f4f6ff', opacity: 0 }, new THREE.Vector3(0.5 * x, 0.1, -1))), behind = new THREE.PlaneGeometry(4.4, 5);
  const white = picture(128, 128, (c) => { c.fillStyle = radial(c, 64, 64, 64, [[0, 'rgba(235,240,255,.75)'], [0.45, 'rgba(235,240,255,.28)'], [1, 'rgba(235,240,255,0)']]); c.fillRect(0, 0, 128, 128); });
  behind.rotateX(-Math.PI / 2); behind.translate(0, 0.005, -4.1);
  const shine = new THREE.Mesh(behind, new THREE.MeshBasicMaterial({ map: white, opacity: 0, ...light })), reversing = new THREE.Group();
  shine.renderOrder = -1.1; reversing.add(shine); reversing.visible = false; g.add(reversing);
  for (const [i, x] of [0.5, -0.5].entries()) { const s = new THREE.Sprite(backs[i]); s.position.set(x, 0.87, -2.33); s.scale.set(0.6, 0.4, 1); s.renderOrder = 5; reversing.add(s); }
  const reverse = (level) => { reversing.visible = level > 0; lit(shapes.back, level); for (const b of backs) b.opacity = level * 0.4; shine.material.opacity = level * 0.7; };
  return { lamps: g, shapes, put, show, reverse };
}
