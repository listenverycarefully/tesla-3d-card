/*! Car: "Tesla 2018 Model 3" by uchiha.321abc / Ameer Studio, CC BY 4.0, simplified and recoloured.
   https://sketchfab.com/3d-models/tesla-2018-model-3-5ef9b845aaf44203b6d04e2c677e444f */
// The model is made smaller by model/prepare.mjs. Metres, x = left side of the car, y = up, z = front.
import { buildMirror, buildScreen } from './screen.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LEAVE, person, PUFF, smoke, TIMES } from './person.js';
import { buildRoad } from './road.js';
import { buildCameras, buildLamps } from './lamps.js';

export const AXLES = { front: 1.4375, rear: -1.4375 };

// How far each part opens, turning around its own hinge.
const TURNS = {
  driver_front_door: ['y', -1.08], passenger_front_door: ['y', 1.08], driver_rear_door: ['y', -1.05], passenger_rear_door: ['y', 1.05],
  frunk: ['x', -0.9], trunk: ['x', 1.15],
};
// Home Assistant only knows open or closed, not how far; an open window is drawn halfway down.
// Turns per second of the wheels in D and R. Home Assistant does not know the speed at every moment, so it is always the same.
const FASTEST_WHEEL = 5.5; // metres per second: any faster and the spokes seem to stand still or turn backwards on a 60 Hz screen
const WINDOW_DROP = 0.21;
// The model has no separate charge port, so the shader cuts it out of the body: z from, z to, y from, y to.
const PORT = [-1.9, -1.765, 0.715, 0.845];

// Colours of the car; everything not listed keeps the look of the model.
const PAINT = { color: '#0b0c0e', roughness: 0.42, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 };
const MIRROR = [0.93, 0.89, 0.64], MIRROR_TURN = 0.95; // the hinge of the left wing mirror and how far it folds in
const DARK_INTERIOR = ['Seat_Leather_white.0', 'Putih.0'];

function station() { // a charging post; its front looks along +z
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: '#7d828b', roughness: 0.4, clearcoat: 0.6 });
  const face = new THREE.MeshPhysicalMaterial({ color: '#0c0d10', roughness: 0.15, clearcoat: 1 });
  const light = new THREE.MeshStandardMaterial({ color: '#35b558', emissive: '#35ff70', emissiveIntensity: 1.6 });
  const box = (w, h, d, x, y, z, material, radius) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, radius), material);
    m.position.set(x, y, z); g.add(m);
  };
  box(0.44, 0.06, 0.34, 0, 0.03, 0, face, 0.02);
  box(0.34, 1.38, 0.2, 0, 0.72, 0, shell, 0.05);
  box(0.27, 0.62, 0.02, 0, 1.03, 0.1, face, 0.009);
  box(0.2, 0.018, 0.012, 0, 0.78, 0.112, light, 0.005);
  box(0.36, 0.022, 0.215, 0, 1.36, 0, light, 0.01);
  const bolt = new THREE.Shape();
  [[0.02, 0.09], [-0.045, -0.012], [-0.006, -0.012], [-0.02, -0.09], [0.045, 0.014], [0.006, 0.014]].forEach(([x, y], k) => (k ? bolt.lineTo(x, y) : bolt.moveTo(x, y)));
  g.userData.light = light;
  const sign = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.006, bevelEnabled: false }), light);
  sign.position.set(0, 1.1, 0.11); g.add(sign);
  return g;
}

function socket() { // what is behind the flap: a European charge port, AC on top and DC below
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.8 });
  const black = new THREE.MeshStandardMaterial({ color: '#020203', roughness: 1 });
  const metal = new THREE.MeshStandardMaterial({ color: '#b9bec6', roughness: 0.3, metalness: 0.9 });
  const disc = (radius, y, z, depth, material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.012, 28), material);
    m.rotation.z = Math.PI / 2; m.position.set(depth, y, z); g.add(m);
  };
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.19), dark);
  back.position.x = -0.022; g.add(back);
  disc(0.038, 0.02, 0, -0.008, metal); disc(0.034, 0.02, 0, -0.004, black);
  for (let k = 0; k < 7; k++) {
    const turn = (k / 6) * Math.PI * 2;
    disc(0.0055, 0.02 + (k < 6 ? Math.sin(turn) * 0.02 : 0), k < 6 ? Math.cos(turn) * 0.02 : 0, 0.001, metal);
  }
  for (const z of [0.02, -0.02]) { disc(0.017, -0.036, z, -0.008, metal); disc(0.014, -0.036, z, -0.004, black); }
  return g;
}

export function buildCar(url, anisotropy, ready, failed, color) {
  const car = new THREE.Group(), parts = [], cover = { value: 0 };
  const axles = [], glasses = [];
  // How red they are, from 0 to 1. Heat: the left seat, the right seat and the steering wheel. Bench: the back seats, left, center and right. Soft: the tyres, front left, front right, rear left and rear right.
  const heat = { value: new THREE.Vector3() }, bench = { value: new THREE.Vector3() }, soft = { front: { value: new THREE.Vector2() }, rear: { value: new THREE.Vector2() } }, HOT = 'vec3(0.72, 0.012, 0.012)';
  let last = {}, rolling = 0, speed = 0, screen = null, mirror = null, mirrored = '', mirroredAt = 0;
  const own = (from, material, extra) => { material.name = from.name; Object.assign(material, extra); return material; };

  // only 0: the body, without the charge port while that is open. only 1: just the charge port cover.
  const cut = (material, rest, only, warm = 0) => { // warm: 1 for the parts with the seats and the steering wheel in them
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { heat, bench, warm: { value: warm }, rest: { value: rest }, cover, only: { value: only }, port: { value: new THREE.Vector4(...PORT) } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; uniform mat4 rest; attribute float seat; varying float vSeat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = (rest * vec4(position, 1.0)).xyz; vSeat = seat;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar; varying float vSeat; uniform vec4 port; uniform float only; uniform float cover; uniform vec3 heat; uniform vec3 bench; uniform float warm;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec2 mid = vec2(port.x + port.y, port.z + port.w) * 0.5, size = vec2(port.y - port.x, port.w - port.z) * 0.5;
          vec2 q = abs(vCar.zy - mid) - size + 0.02;
          float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.02; // rounded corners
          bool inside = vCar.x > 0.6 && edge < 0.0;
          if (only > 0.5 ? !inside : (inside && cover > 0.5)) discard;`)
        .replace('#include <map_fragment>', `#include <map_fragment>\nif (vCar.x > 0.6 && abs(edge) < 0.003) diffuseColor.rgb *= 0.15;
          float side = abs(vCar.x), hot = 0.0;
          if (vSeat > 2.5) hot = heat.z;
          else if (vSeat > 1.5) hot = side < 0.17 ? bench.y : vCar.x > 0.0 ? bench.x : bench.z;
          else if (vSeat > 0.5) hot = vCar.x > 0.0 ? heat.x : heat.y;
          hot *= warm;
          diffuseColor.rgb = mix(diffuseColor.rgb, ${HOT}, hot * 0.85);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${HOT} * hot * 0.16;`);
    };
    material.customProgramCacheKey = () => 'tesla-port';
    return material;
  };

  // Some parts are loose pieces inside a bigger mesh: find each piece by the triangles that touch. Gives the box around every piece and, for a corner, its piece.
  const pieces = (mesh, digits = 3) => { // corners that are the same in this many digits touch
    const { position } = mesh.geometry.attributes, index = mesh.geometry.index, v = new THREE.Vector3();
    const points = [], ids = new Map(), of = [];
    for (let i = 0; i < position.count; i++) {
      const p = v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(), key = p.map((x) => x.toFixed(digits)).join();
      if (!ids.has(key)) { ids.set(key, points.length); points.push(p); }
      of.push(ids.get(key));
    }
    const up = points.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let t = 0; t < index.count; t += 3) { const a = top(of[index.getX(t)]); up[top(of[index.getX(t + 1)])] = a; up[top(of[index.getX(t + 2)])] = a; }
    const boxes = new Map();
    points.forEach((p, i) => { const k = top(i); if (!boxes.has(k)) boxes.set(k, new THREE.Box3()); boxes.get(k).expandByPoint(v.fromArray(p)); });
    return { boxes, piece: (i) => top(of[i]) };
  };

  // Which parts are heated, by size and place of the piece: 1 a seat in front, 2 a seat in the back, 3 the steering wheel.
  const markHeated = (mesh) => {
    if (!mesh.geometry.index) return;
    const { boxes, piece } = pieces(mesh);
    const kind = ({ min, max }) => {
      if (min.x > 0.22 && max.x < 0.62 && min.y > 0.64 && max.y < 1 && min.z > 0.35 && max.z < 0.545) return 3;
      if (max.x - min.x < 0.25 || /^dvorright/.test(mesh.material.name)) return 0;
      const near = min.x * max.x > 0 ? Math.min(Math.abs(min.x), Math.abs(max.x)) : 0, far = Math.max(-min.x, max.x);
      if (near > 0.12 && far < 0.715 && min.z > -0.4 && max.z < 0.45 && max.y > 0.45 && max.y < 1.2) return 1;
      return far < 0.68 && min.z > -1.3 && max.z < -0.5 && max.y > 0.55 && max.y < 1.27 ? 2 : 0;
    };
    const kinds = new Map([...boxes].map(([k, box]) => [k, kind(box)]));
    mesh.geometry.setAttribute('seat', new THREE.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count).map((_, i) => kinds.get(piece(i))), 1));
  };

  // Cuts a wing mirror loose from its door, on side 1 (left) or -1, and gives it a hinge on its foot. The black underside and the foot are one
  // piece: that one stays in the door and bends. Gives a function that folds the mirror in, from 0 to 1.
  const mirrorOf = (door, side) => {
    const hinge = new THREE.Group(), found = [], bends = [], v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(MIRROR[0] * side, MIRROR[1], MIRROR[2]);
    hinge.position.copy(at); hinge.updateMatrixWorld(true); car.add(hinge);
    door.traverse((m) => { if (m.isMesh && m.geometry.index) found.push(m); });
    for (const m of found) {
      const { boxes, piece } = pieces(m, 4), index = m.geometry.index, { position, normal } = m.geometry.attributes, stays = [], turns = [];
      const loose = new Set([...boxes].filter(([, b]) => Math.max(b.max.x * side, b.min.x * side) > 1.03).map(([k]) => k)); // the door itself does not reach this far
      if (!loose.size) continue;
      const foot = [...loose].some((k) => Math.min(boxes.get(k).max.x * side, boxes.get(k).min.x * side) < 0.85);
      m.geometry = m.geometry.clone();
      if (foot) { // in the space of the door: every corner with how far it turns along
        const list = [], out = m.matrixWorld.clone().invert(), turned = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), back = turned.clone().invert();
        for (let i = 0; i < position.count; i++) if (loose.has(piece(i))) {
          const p = v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld).clone().sub(at), along = Math.min(1, Math.max(0, (0.7 * (p.x * side - p.z) + 0.06) / 0.06));
          if (along) list.push([i, p, new THREE.Vector3().fromBufferAttribute(normal, i).applyMatrix3(turned), along * along * (3 - 2 * along)]);
        }
        bends.push((angle) => {
          const { position: to, normal: facing } = m.geometry.attributes;
          for (const [i, p, n, part] of list) {
            v.copy(p).applyAxisAngle(up, angle * part).add(at).applyMatrix4(out); to.setXYZ(i, v.x, v.y, v.z);
            v.copy(n).applyAxisAngle(up, angle * part).applyMatrix3(back).normalize(); facing.setXYZ(i, v.x, v.y, v.z);
          }
          to.needsUpdate = facing.needsUpdate = true;
        });
        continue;
      }
      for (let t = 0; t < index.count; t += 3) (loose.has(piece(index.getX(t))) ? turns : stays).push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
      const mirror = m.clone(); mirror.geometry = m.geometry.clone(); mirror.geometry.setIndex(turns); m.geometry.setIndex(stays);
      m.parent.add(mirror); mirror.updateMatrixWorld(true); hinge.attach(mirror);
    }
    door.attach(hinge);
    return (e) => { const angle = MIRROR_TURN * e * side; hinge.rotation.y = angle; for (const bend of bends) bend(angle); };
  };

  const place = (gltf) => {
    const paint = new THREE.MeshPhysicalMaterial({ ...PAINT, ...(color && { color }) }), seen = new Map(), pivots = {};
    const look = (m) => {
      if (seen.has(m)) return seen.get(m);
      let out = m;
      if (/^primary/.test(m.name)) out = own(m, paint.clone(), {});
      else if (m.name === 'glass.0' || m.name === 'glass.1') out = own(m, new THREE.MeshPhysicalMaterial({ color: '#07090b', roughness: 0.08, transparent: true, opacity: m.name === 'glass.1' ? 0.88 : 0.72 }), {});
      else {
        if (DARK_INTERIOR.includes(m.name)) m.color.set('#3a3b3f');
        if (m.name === 'wheels.6') m.color.set('#6f7378');
        m.emissive?.set('#000000'); // Home Assistant does not know when the lights are on
        if (m.name === 'LCDs.0' && m.map) { screen = buildScreen(m.map); m.map = m.emissiveMap = screen.texture; if (last.screen) screen.show(last.screen); m.emissive.set('#ffffff'); m.emissiveIntensity = 1; } // a screen gives light itself
        if (m.map) m.map.anisotropy = anisotropy;
      }
      if (/^glass\.[01]$/.test(m.name)) glasses.push([out, out.opacity]);
      seen.set(m, out);
      return out;
    };
    const nodes = [...gltf.scene.children];
    for (const node of nodes) { // every part gets a group at its hinge
      const pivot = new THREE.Group(); pivot.position.set(...node.userData.hinge); pivot.updateMatrixWorld(true);
      pivots[node.name] = pivot; car.add(pivot); pivot.attach(node);
      node.traverse((m) => { if (m.isMesh) { m.material = look(m.material); m.castShadow = !/^glass/.test(m.material.name); m.receiveShadow = true; } });
    }
    // The lids of the frunk and trunk are only an outside in the model, so you would look through them when open: line them with dark grey.
    const lining = new THREE.MeshStandardMaterial({ color: '#3c3e42', emissive: '#1b1c1e', roughness: 0.85, side: THREE.BackSide }), lid = [];
    for (const name of ['frunk', 'trunk']) pivots[name].traverse((m) => { if (m.isMesh && !/^glass/.test(m.material.name)) lid.push(m); });
    for (const m of lid) { const inside = m.clone(); inside.material = lining; m.parent.add(inside); }
    car.updateMatrixWorld(true);
    handle = new THREE.Object3D(); handle.position.set(0.97, 0.82, -0.22); car.add(handle); pivots.driver_front_door.attach(handle);
    axles.push(pivots.wheels_front, pivots.wheels_rear);
    car.updateMatrixWorld(true);
    for (const [name, [axis, angle]] of Object.entries(TURNS)) parts.push({ name, now: 0, goal: 0, move: (e) => { pivots[name].rotation[axis] = angle * e; } });
    for (const name of Object.keys(pivots).filter((n) => n.endsWith('_window'))) { // the glass is part of the door
      const glass = pivots[name], door = pivots[name.replace('_window', '_door')];
      door.attach(glass);
      const home = glass.position.y;
      parts.push({ name, now: 0, goal: 0, move: (e) => { glass.position.y = home - WINDOW_DROP * e; } });
    }

    const mirrors = [mirrorOf(pivots.driver_front_door, 1), mirrorOf(pivots.passenger_front_door, -1)];
    parts.push({ name: 'mirrors_in', now: 0, goal: 0, move: (e) => { for (const fold of mirrors) fold(e); } });

    // The charge port: find the body panel there, cut the cover loose and put the socket behind it.
    const panels = [];
    pivots.body.traverse((m) => { if (m.isMesh && (/^primary/.test(m.material.name))) panels.push(m); });
    const ray = new THREE.Raycaster(), [z0, z1, y0, y1] = PORT, middle = (z0 + z1) / 2;
    const surface = (y, z) => { ray.set(new THREE.Vector3(3, y, z), new THREE.Vector3(-1, 0, 0)); return ray.intersectObjects(panels, false)[0]?.point.x ?? 0.85; };
    const low = surface(y0, middle), high = surface(y1, middle), front = surface((y0 + y1) / 2, z1), back = surface((y0 + y1) / 2, z0);
    const flap = new THREE.Group(); flap.position.set(high, y1, middle); flap.updateMatrixWorld(true); car.add(flap);
    for (const m of panels) {
      const copy = m.clone(); copy.material = cut(m.material.clone(), m.matrixWorld.clone(), 1); copy.material.side = THREE.DoubleSide; copy.castShadow = false; // the shadow would be that of the whole panel
      copy.matrixWorld.copy(m.matrixWorld); m.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale); car.add(copy); flap.attach(copy);
      m.material = cut(m.material.clone(), m.matrixWorld.clone(), 0);
    }
    pivots.body.traverse((m) => { // also through the layers behind the panel
      if (m.isMesh && /^(Putih|movsteer_1\.0\.0|dvorright)/.test(m.material.name)) markHeated(m);
      if (m.isMesh && !panels.includes(m) && !/^glass/.test(m.material.name)) m.material = cut(m.material.clone(), m.matrixWorld.clone(), 0, /^(Putih|movsteer_1\.0\.0|dvorright)/.test(m.material.name) ? 1 : 0);
    });
    // The cameras: behind the windscreen, in the door pillars, on the front wings and above the number plate.
    const shell = []; car.traverse((m) => { if (m.isMesh && /^(primary|dvorright|movsteer|glass)/.test(m.material.name)) shell.push(m); });
    const hit = (from, way) => { ray.set(new THREE.Vector3(...from), new THREE.Vector3(...way)); return ray.intersectObjects(shell, false).find((h) => h.object.visible)?.point; };
    const spots = [[[0, 1.24, 3], [0, 0, -1], [0, 0.5, 0.87]], [[0, 0.79, -4], [0, 0, 1], [0, 0, -1]]]; // from where to look for the surface, which way, and where the camera looks
    for (const s of [1, -1]) spots.push([[2 * s, 1.13, -0.352], [-s, 0, 0], [s, 0, 0]], [[2 * s, 0.703, 0.985], [-s, 0, 0], [s, 0, 0]]); // the middle of the pillar and the back of the small housing on the wing
    cameras = buildCameras(spots.map(([from, way, look]) => { const at = hit(from, way); return at && [at.addScaledVector(new THREE.Vector3(...way), -0.02), new THREE.Vector3(...look)]; }).filter(Boolean)); car.add(cameras.lights);
    // The tyres: one mesh has both sides, so the colour goes by left and right.
    for (const end of ['front', 'rear']) pivots[`wheels_${end}`].traverse((m) => {
      if (!m.isMesh || !/^wheels\.[23]$/.test(m.material.name)) return;
      const rest = { value: m.matrixWorld.clone() };
      m.material = m.material.clone();
      m.material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { rest, low: soft[end] });
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSide; uniform mat4 rest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = (rest * vec4(position, 1.0)).x;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; uniform vec2 low;')
          .replace('#include <map_fragment>', `#include <map_fragment>\nfloat hot = vSide > 0.0 ? low.x : low.y; diffuseColor.rgb = mix(diffuseColor.rgb, ${HOT}, hot * 0.85);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${HOT} * hot * 0.16;`);
      };
      m.material.customProgramCacheKey = () => 'tesla-tyre';
    });
    // The lamps themselves; they stay off until the car drives.
    const middleOf = new THREE.Box3(), shapes = [];
    const SHAPES = { body_13: 'tail', trunk_5: 'tail', trunk_6: 'tail', body_17: 'head', body_18: 'head', body_19: 'head', trunk_7: 'back' }; // parts of the model
    car.updateMatrixWorld(true);
    for (const pivot of Object.values(pivots)) pivot.traverse((m) => {
      if (m.isMesh && SHAPES[m.name]) shapes.push(m);
      if (m.isMesh && /^(body_20|trunk_8)$/.test(m.name)) { m.material = Object.assign(m.material.clone(), { depthWrite: false }); m.renderOrder = 2; } // the glass of the lamps: the light behind it stays visible
      if (!m.isMesh || !/^(breaklight_l|right_rear_light|light_pantulan)/.test(m.material.name)) return;
      const front = middleOf.setFromObject(m).min.z > 0, own = m.material;
      m.material = own.clone(); m.material.onBeforeCompile = own.onBeforeCompile; m.material.customProgramCacheKey = own.customProgramCacheKey;
      m.material.emissive = new THREE.Color(front ? '#e4ecff' : '#ff1c0e'); m.material.emissiveMap = own.map; m.material.emissiveIntensity = 0;
      bulbs.push([m.material, front ? 2.2 : 2.6]);
    });
    // The lamps have their real shape in the model, but the glass in front takes nearly all their light: draw the shape once more over the glass.
    for (const m of shapes) { const lit = new THREE.Mesh(m.geometry, lights.shapes[SHAPES[m.name]]); lit.position.copy(m.position); lit.quaternion.copy(m.quaternion); lit.scale.copy(m.scale); lit.renderOrder = 3; m.parent.add(lit); }
    flap.visible = false;
    const hole = socket();
    hole.position.set((low + high) / 2 - 0.035, (y0 + y1) / 2, middle);
    hole.rotation.set(0, Math.atan2(front - back, z1 - z0) * -1, Math.atan2(low - high, y1 - y0));
    hole.visible = false; car.add(hole);
    parts.push({ name: 'port', now: 0, goal: 0, move: (e) => { flap.rotation.z = 1.75 * e; flap.visible = hole.visible = e > 0; cover.value = e > 0 ? 1 : 0; } });
    cables(new THREE.Vector3((low + high) / 2, (y0 + y1) / 2, middle));
  };

  // The charging station and its cable are there while the cable is in the car; without charging the cable is dark and the station's lamps are white.
  const idle = new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.55 });
  // While charging, pulses of light run through the cable, from the station to the car.
  const pulse = Object.assign(document.createElement('canvas'), { width: 128, height: 4 }), pc = pulse.getContext('2d'), beam = pc.createLinearGradient(0, 0, 128, 0);
  beam.addColorStop(0, '#04140a'); beam.addColorStop(0.4, '#04140a'); beam.addColorStop(0.58, '#ffffff'); beam.addColorStop(0.66, '#ffffff'); beam.addColorStop(0.84, '#04140a'); beam.addColorStop(1, '#04140a');
  pc.fillStyle = beam; pc.fillRect(0, 0, 128, 4);
  const flow = new THREE.CanvasTexture(pulse); flow.colorSpace = THREE.SRGBColorSpace; flow.wrapS = THREE.RepeatWrapping; flow.repeat.x = 2.5;
  const live = new THREE.MeshStandardMaterial({ color: '#0d3f1d', emissive: '#4dff86', emissiveMap: flow, emissiveIntensity: 1.7, roughness: 0.5 });
  const post = station();
  post.position.set(1.68, 0, -2.08); post.rotation.y = 0.35; post.visible = false; car.add(post);
  let stationCable;
  const cables = ({ x, y, z }) => {
    const along = (pts) => {
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 80, 0.022, 10), idle);
      m.visible = false; m.castShadow = true; car.add(m);
      return m;
    };
    const plug = [[x - 0.03, y, z], [x + 0.12, y, z - 0.01]];
    stationCable = along([...plug, [1.16, 0.5, -1.91], [1.28, 0.24, -1.96], [1.42, 0.35, -2.0], [1.5, 0.74, -2.03], [1.58, 0.84, -2.06]]);
  };

  // lit ground that fades out around the car, and the shadow on it
  const sc = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), sx = sc.getContext('2d');
  const grad = sx.createRadialGradient(256, 256, 60, 256, 256, 256);
  grad.addColorStop(0, 'rgba(134,134,134,.27)'); grad.addColorStop(0.45, 'rgba(128,128,128,.17)'); grad.addColorStop(0.75, 'rgba(114,114,114,.05)'); grad.addColorStop(1, 'rgba(105,105,105,0)');
  sx.fillStyle = grad; sx.fillRect(0, 0, 512, 512);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 10), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = -2; car.add(floor);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 10), new THREE.ShadowMaterial({ opacity: 0.85, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.y = 0.002; shade.receiveShadow = true; shade.renderOrder = -1; car.add(shade);
  post.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });

  const street = buildRoad(anisotropy); car.add(street.ground);
  const lights = buildLamps(1), bulbs = []; car.add(lights.lamps);
  let cameras = null, blink = 0, backing = 0, onRoad = 0, shining = 0, testing = 0; // 0 no road, 1 fully visible
  const driver = person(); car.add(driver.figure);
  const puff = smoke(); car.add(puff.cloud);
  let entering = null, leaving = null, puffing = null, clear = 0, handle = null; // seconds since the driver started getting in, getting out and since the smoke started, or null

  let drawn = '';
  const setState = (state) => {
    // In the demo the driver walks to the car and gets in. With the real car they appear and disappear in a puff of smoke, but not when the page has just opened.
    if (axles.length && state.enter && !last.enter) { entering = 0; puffing = null; }
    else if (!state.enter && state.demo !== last.demo) puffing = null;
    else if (axles.length && !state.demo && last.person !== undefined && !!state.person !== last.person) puffing = 0;
    if (!state.person || !state.demo || state.leave) entering = null;
    if (!state.leave) leaving = null; else if (axles.length && !last.leave) leaving = 0;
    last = state; rolling = state.rolling || 0; if (state.screen) screen?.show(state.screen);
    if (puffing === null) { driver.figure.visible = !!state.person && axles.length > 0 && !(leaving >= LEAVE.end); puff.at(null); }
    if (entering === null && leaving === null) driver.sit();
    for (const p of parts) p.goal = state[p.name] ? 1 : 0;
    post.visible = !!state.station;
    const lamp = post.userData.light; lamp.color.set(state.charging ? '#35b558' : '#c9ced6'); lamp.emissive.set(state.charging ? '#35ff70' : '#dfe6f2'); lamp.emissiveIntensity = state.charging ? 1.6 : 0.45;
    if (stationCable) { stationCable.visible = !!state.station; stationCable.material = state.charging ? live : idle; }
  };
  const step = (seconds) => { // moves the parts; says whether they are still moving
    const aim = last.test ? 1.6 : rolling * (last.speed || 0) / 3.6; // the speed of the car, in metres per second; in the test the wheels turn without a road
    let busy = (aim !== 0 || speed !== 0) && axles.length > 0;
    const change = seconds * (speed * aim < 0 || !aim ? 48 : 13); // speeds up gradually and brakes faster
    speed = aim > speed ? Math.min(aim, speed + change) : Math.max(aim, speed - change);
    const redder = (vector, axis, goal = 0) => { // fades to the colour that is wanted
      if (vector[axis] === goal) return;
      vector[axis] = goal > vector[axis] ? Math.min(goal, vector[axis] + seconds / 0.6) : Math.max(goal, vector[axis] - seconds / 0.6); busy = true;
    };
    redder(heat.value, 'x', last.heat?.left); redder(heat.value, 'y', last.heat?.right); redder(heat.value, 'z', last.heat?.wheel);
    redder(bench.value, 'x', last.heat?.rearLeft); redder(bench.value, 'y', last.heat?.rearCenter); redder(bench.value, 'z', last.heat?.rearRight);
    for (const end of ['front', 'rear']) { redder(soft[end].value, 'x', last.low?.[`${end}_left`]); redder(soft[end].value, 'y', last.low?.[`${end}_right`]); }
    if (cameras && (last.sentry || cameras.lights.visible)) { // on and off once a second, with soft edges
      blink = last.sentry ? (blink + seconds) % 1 : 0;
      cameras.shine(last.sentry ? Math.max(0.001, Math.min(1, Math.min(blink, 0.5 - blink) / 0.08)) : 0); busy = true;
    }
    if (last.charging) flow.offset.x = (flow.offset.x + seconds * 0.9) % 1;
    const turn = axles.length ? Math.max(-FASTEST_WHEEL, Math.min(FASTEST_WHEEL, speed)) * seconds / axles[0].position.y : 0;
    for (const a of axles) a.rotation.x = (a.rotation.x + turn) % (Math.PI * 2);
    // The road passes as fast as the wheels roll over it, and fades in and out.
    const seen = rolling !== 0 && axles.length > 0 ? 1 : 0;
    if (axles.length) street.drive(speed * seconds);
    const back = (rolling < 0 || last.test) && axles.length > 0 ? 1 : 0; // the reversing lights
    if (backing !== back) { backing = back > backing ? Math.min(1, backing + seconds / 0.2) : Math.max(0, backing - seconds / 0.2); lights.reverse(backing); busy = true; }
    if (onRoad !== seen) {
      onRoad = seen > onRoad ? Math.min(1, onRoad + seconds / 0.6) : Math.max(0, onRoad - seconds / 0.6);
      street.show(onRoad); busy = true;
    }
    const lit = (rolling !== 0 || last.test) && axles.length > 0 ? 1 : 0; // driving with the lights on; Home Assistant does not know the real ones
    if (shining !== lit) {
      shining = lit > shining ? Math.min(1, shining + seconds / 0.6) : Math.max(0, shining - seconds / 0.6);
      lights.show(shining); busy = true;
      for (const [bulb, bright] of bulbs) bulb.emissiveIntensity = bright * shining;
    }
    if (last.test) { // the wing mirrors keep folding in and out
      testing += seconds; const wing = parts.find((p) => p.name === 'mirrors_in');
      if (wing) wing.goal = testing % 5 > 2.5 ? 1 : 0;
    } else testing = 0;
    if (entering !== null) {
      entering += seconds; busy = true;
      handle.updateWorldMatrix(true, false);
      driver.enter(entering, car.worldToLocal(handle.getWorldPosition(new THREE.Vector3())));
      if (entering >= TIMES.end) entering = null;
    }
    if (leaving !== null && leaving < LEAVE.end) {
      leaving += seconds; busy = true;
      handle.updateWorldMatrix(true, false);
      driver.leave(Math.min(leaving, LEAVE.end), car.worldToLocal(handle.getWorldPosition(new THREE.Vector3())));
      driver.figure.visible = leaving < LEAVE.end;
    }
    if (puffing !== null) {
      puffing += seconds; busy = true;
      if (puffing >= PUFF.swap) driver.figure.visible = !!last.person;
      puff.at(puffing);
      if (puffing >= PUFF.end) puffing = null;
    }
    const door = parts.find((p) => p.name === 'driver_front_door');
    if (door) door.goal = last.driver_front_door || (entering > TIMES.open && entering < TIMES.close) || (leaving > LEAVE.open && leaving < LEAVE.close) ? 1 : 0;
    // Clearer glass while someone is in the car, or you would hardly see them.
    const wanted = last.person && !(leaving >= LEAVE.end) && axles.length ? 1 : 0;
    if (clear !== wanted) {
      clear = wanted > clear ? Math.min(1, clear + seconds / 0.6) : Math.max(0, clear - seconds / 0.6); busy = true;
      for (const [glass, dark] of glasses) glass.opacity = dark * (1 - 0.5 * clear);
    }
    const closing = last.demo && !last.test && parts.some((p) => p.now > p.goal); // in the demo the next part waits until the previous one is closed
    for (const p of parts) {
      if (p.now === p.goal) continue;
      if (closing && p.now < p.goal) { busy = true; continue; }
      p.now = p.goal > p.now ? Math.min(p.goal, p.now + seconds / 0.9) : Math.max(p.goal, p.now - seconds / 0.9);
      busy = busy || p.now !== p.goal;
      p.move(p.now * p.now * (3 - 2 * p.now));
    }
    return busy;
  };

  // The small car on the touchscreen. It is only drawn again when something on it changed, and at most twelve times a second. Says whether it is behind.
  const reflect = (renderer, scene) => {
    if (!mirror) return false;
    const key = JSON.stringify([parts.map((p) => p.now), heat.value, bench.value, soft.front.value, soft.rear.value, clear, driver.figure.visible, entering, leaving, onRoad, shining, backing]);
    if (key === mirrored) return false;
    if (performance.now() - mirroredAt < 80) return true;
    mirrored = key; mirroredAt = performance.now();
    mirror(renderer, scene, [post, stationCable, floor, shade, street.ground, lights.lamps, puff.cloud, cameras?.lights]);
    return false;
  };

  fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.text(); })
    .then((text) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer, ''))
    .then((gltf) => { place(gltf); car.updateMatrixWorld(true); car.traverse((m) => { if (m.isMesh && m.material.name === 'LCDs.0') mirror = m; }); mirror &&= buildMirror(mirror, car); setState(last); ready(); })
    .catch((e) => { console.error('tesla-3d-card: the car did not load', e); failed(); });
  return { car, parts, setState, step, reflect, flowing: () => !!(last.charging && stationCable) };
}
