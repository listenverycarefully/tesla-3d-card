// The road under the car while it drives, with grass on both sides up to the horizon. It has three lanes and the car is in the middle one.
import * as THREE from 'three';

const TILE = 6, FAR = 240; // metres: after how much the pattern repeats, and how far the ground goes in total
const LANE = 3.5, EDGE = LANE * 1.5, VERGE = 0.35; // the width of a lane, the solid lines at the sides and the asphalt outside them
const canvas = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [c, c.getContext('2d')]; };

function asphalt() { // 12 metres wide, transparent outside the road
  const [face, f] = canvas(1024, 512), px = 1024 / 12, py = 512 / TILE, at = (x) => (x + 6) * px, from = at(-EDGE - VERGE), wide = 2 * (EDGE + VERGE) * px;
  f.fillStyle = '#2c2c2d'; f.fillRect(from, 0, wide, 512);
  for (let i = 0; i < 9000; i++) { // the grain
    f.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.16)';
    f.fillRect(from + Math.random() * (wide - 4), Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  f.fillStyle = '#7c7c7c';
  for (const x of [EDGE, -EDGE]) f.fillRect(at(x) - 0.06 * px, 0, 0.12 * px, 512);
  for (const x of [LANE / 2, -LANE / 2]) for (let y = 0; y < TILE; y += 3) f.fillRect(at(x) - 0.06 * px, y * py, 0.12 * px, 1.3 * py);
  return face;
}

const GREENS = ['#36452a', '#2c3a22', '#435232', '#222d1a', '#4f5c39', '#3b4929'];
function turf() { // blades seen from above; what sticks out on one side comes back on the other, so there are no seams
  const size = 1024, [face, f] = canvas(size, size);
  f.fillStyle = '#252f1c'; f.fillRect(0, 0, size, size);
  f.lineCap = 'round';
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * size, y = Math.random() * size, turn = Math.random() * Math.PI * 2, long = 6 + Math.random() * 14;
    f.strokeStyle = GREENS[i % GREENS.length]; f.lineWidth = 1 + Math.random() * 1.6; f.globalAlpha = 0.35 + Math.random() * 0.5;
    for (const dx of x < 22 ? [0, size] : x > size - 22 ? [0, -size] : [0]) for (const dy of y < 22 ? [0, size] : y > size - 22 ? [0, -size] : [0]) {
      f.beginPath(); f.moveTo(x + dx, y + dy); f.lineTo(x + dx + Math.cos(turn) * long, y + dy + Math.sin(turn) * long); f.stroke();
    }
  }
  return face;
}

export function buildRoad(anisotropy) {
  const g = new THREE.Group(), gone = { value: 0 }, maps = [], materials = []; // gone: metres driven
  g.visible = false;
  // Lighter around the car, darker further away and gone at the horizon.
  const distance = (material, patches) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.gone = gone;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace('#include <project_vertex>', '#include <project_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround; uniform float gone;').replace('#include <map_fragment>', `#include <map_fragment>
        float away = length(vGround.xz);
        ${patches ? `vec2 p = vec2(vGround.x, vGround.z + gone); // large lighter and darker patches, or you would see the pattern repeat
        diffuseColor.rgb *= 1.0 + (1.0 - smoothstep(12.0, 45.0, away)) * (0.16 * sin(p.x * 0.83 + 1.7 * sin(p.y * 0.31)) + 0.13 * sin(p.y * 0.57 + 1.3 * sin(p.x * 0.41)) + 0.1 * sin(p.x * 0.13 - p.y * 0.09));` : ''}
        diffuseColor.rgb *= mix(1.0, 0.4, smoothstep(3.0, 26.0, away));
        diffuseColor.a *= 1.0 - smoothstep(30.0, 112.0, away);`);
    };
    material.customProgramCacheKey = () => `tesla-ground-${patches}`;
    return material;
  };
  const ground = (face, width, tiles, y, order, patches) => {
    const map = new THREE.CanvasTexture(face); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(tiles, FAR / TILE); map.anisotropy = anisotropy;
    const material = distance(new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false }), patches);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, FAR), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order; g.add(m); maps.push(map); materials.push(material);
  };
  ground(turf(), FAR, FAR / TILE, 0.0005, -1.7, true);
  ground(asphalt(), 12, 1, 0.001, -1.5, false);

  // Near the car the grass has blades that stand up. They come back at the front when they have passed.
  const LONG = 30, blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.011, 0, 0, 0.011, 0, 0, -0.006, 0.55, 0.05, 0.006, 0.55, 0.05, 0, 1, 0.2], 3)); blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const leaf = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  leaf.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { gone, seen: leaf.userData.seen });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float gone; uniform float seen; varying float vHigh;')
      .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        float root = instanceMatrix[3].z, now = mod(root - gone + ${LONG / 2}.0, ${LONG}.0) - ${LONG / 2}.0;
        float far = max(abs(now), abs(instanceMatrix[3].x));
        mvPosition.y *= seen * (1.0 - smoothstep(9.0, 14.5, far)); mvPosition.z += now - root; vHigh = position.y;
        mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.45 + 0.75 * vHigh;');
  };
  leaf.userData.seen = { value: 0 };
  const count = 16000, blades = new THREE.InstancedMesh(blade, leaf, count), o = new THREE.Object3D(), color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const out = Math.random() ** 1.4 * 9.5, tuft = 0.05;
    o.position.set((i % 2 ? 1 : -1) * (EDGE + VERGE + 0.02 + out), 0, (Math.random() - 0.5) * LONG);
    o.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5); o.scale.set(1 + Math.random() * 0.8, tuft + Math.random() * 0.12, 0.2);
    o.updateMatrix(); blades.setMatrixAt(i, o.matrix); blades.setColorAt(i, color.set(GREENS[i % GREENS.length]).multiplyScalar(1.25));
  }
  blades.frustumCulled = false; g.add(blades);

  return {
    ground: g,
    drive: (metres) => { gone.value += metres; for (const m of maps) m.offset.y = -(gone.value / TILE) % 1; }, // backwards is negative
    show: (opacity) => { for (const m of materials) m.opacity = opacity; leaf.userData.seen.value = opacity; g.visible = opacity > 0; },
  };
}
