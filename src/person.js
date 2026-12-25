// The person in the driver's seat while someone is in the car. A simple figure, no photo: files on Home Assistant can be opened without a login.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const SEAT = 0.421; // the middle of the driver's seat, left of the middle of the car
const FROM = new THREE.Vector3(3.4, 0, -2.9), WAIT = new THREE.Vector3(1.45, 0, -0.65), BESIDE = new THREE.Vector3(1.08, 0, 0);
// The steering wheel: the middle of its rim, how far the middle of the rim is from there, and the directions up along the wheel and towards the driver.
const WHEEL = new THREE.Vector3(SEAT, 0.834, 0.4155), RIM = 0.176, ALONG = new THREE.Vector3(0, 0.887, 0.462), BACK = new THREE.Vector3(0, 0.462, -0.887), GRIP = 0.3; // the hands are just above the middle
const STRIDE = 0.28; // how far a foot goes in front of the body
// Seconds: at the door, the door opens, a step forward, beside the seat, seated, the door closes, done.
export const TIMES = { walked: 2.3, open: 2.4, step: 3.1, beside: 3.75, seated: 6.2, close: 6.2, end: 7.2 };
// Getting out is getting in backwards until the driver stands at the closed door; then they turn around and walk away.
const OUT = { turn: TIMES.end - TIMES.walked, walk: TIMES.end - TIMES.walked + 0.5 };
export const LEAVE = { open: 0.1, close: TIMES.end - 3.3, end: OUT.walk + 2.4 };
const ease = (x, from, to, soft = 1) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))), e = t * t * (3 - 2 * t); return t + (e - t) * soft; };

export function person() {
  const g = new THREE.Group();
  // A little light of their own, or they would disappear behind the dark glass.
  const cloth = (color, glow, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness });
  const skin = cloth('#d3a48c', 0.42, 0.7), hair = cloth('#8b8782', 0.35), polo = cloth('#1d1d1f', 0.7), collar = cloth('#343437', 0.8);
  const jeans = cloth('#2c3a52', 0.4), shoe = cloth('#1c1c1e', 0.3), white = cloth('#e8e8e6', 0.2, 0.3), dark = cloth('#2a211d', 0.1, 0.4);
  const add = (geometry, material, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m);
    return m;
  };
  const ball = (r, material, x, y, z, [sx, sy, sz] = [1, 1, 1], parent = g) => { const m = add(new THREE.SphereGeometry(r, 32, 24), material, x, y, z, parent); m.scale.set(sx, sy, sz); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
  const limb = (r0, r1, material) => { // a tapered tube with round ends; call it with both ends to put it there
    const m = add(new THREE.CylinderGeometry(r1, r0, 1, 20), material, 0, 0, 0), a = ball(r0, material, 0, 0, 0), b = ball(r1, material, 0, 0, 0);
    return (from, to) => {
      const way = to.clone().sub(from), length = way.length();
      m.position.copy(from).add(to).multiplyScalar(0.5); m.scale.y = length; m.quaternion.setFromUnitVectors(up, way.divideScalar(length || 1));
      a.position.copy(from); b.position.copy(to);
    };
  };
  // Two bones from a to b that bend towards the pole; b comes closer when it is out of reach.
  const bend = (a, b, l1, l2, pole) => {
    const way = b.clone().sub(a), d = Math.min(way.length(), (l1 + l2) * 0.999); way.normalize();
    const along = (d * d + l1 * l1 - l2 * l2) / (2 * d), out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    return [a.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along))), a.clone().addScaledVector(way, d)];
  };

  // Everything above the hips is one part, drawn as it sits.
  const PELVIS = V(0, 0.57, 0.01), LEAN = -0.2;
  const torso = add(new RoundedBoxGeometry(0.37, 0.5, 0.23, 8, 0.1), polo, 0, 0.76, -0.045); torso.rotation.x = LEAN;
  limb(0.06, 0.056, skin)(V(0, 0.97, -0.095), V(0, 1.08, -0.075));
  const neck = add(new THREE.TorusGeometry(0.07, 0.02, 12, 28), collar, 0, 1.012, -0.08); neck.rotation.x = Math.PI / 2 - 0.3;

  const head = new THREE.Group(); head.position.set(0, 1.165, -0.05); g.add(head);
  ball(0.1, skin, 0, 0.012, 0, [0.84, 1.18, 0.98], head);
  ball(0.075, skin, 0, -0.058, 0.02, [0.88, 0.82, 0.95], head); // jaw
  const crop = add(new THREE.SphereGeometry(0.1025, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.016, -0.004, head); // very short hair, high at the front
  crop.scale.set(0.85, 1.18, 0.98); crop.rotation.x = -0.5;
  ball(0.014, skin, 0, -0.014, 0.096, [0.9, 1.4, 0.95], head);
  for (const side of [1, -1]) {
    ball(0.02, skin, 0.086 * side, -0.004, -0.005, [0.45, 1.25, 0.9], head);
    ball(0.0115, white, 0.033 * side, 0.012, 0.083, [1.15, 0.55, 0.7], head);
    ball(0.0135, skin, 0.033 * side, 0.0185, 0.082, [1.15, 0.6, 0.75], head); // eyelid
    ball(0.0058, dark, 0.033 * side, 0.011, 0.0895, [1, 0.95, 0.7], head);
    const brow = add(new THREE.CapsuleGeometry(0.0035, 0.022, 4, 8), hair, 0.034 * side, 0.034, 0.09, head); brow.rotation.z = Math.PI / 2 - 0.12 * side;
  }
  const mouth = add(new THREE.TorusGeometry(0.05, 0.003, 8, 20, 0.9), cloth('#a8705e', 0.3), 0, -0.007, 0.088, head); mouth.rotation.z = -Math.PI / 2 - 0.45; // a slight smile
  const upper = new THREE.Group(); upper.position.copy(PELVIS); upper.rotation.x = LEAN; upper.updateMatrixWorld(true);
  g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  for (const m of [...g.children]) upper.attach(m);
  g.add(upper);
  const fist = (side) => { // a closed hand around a bar along y; z points to the wrist
    const hand = new THREE.Group(); g.add(hand);
    ball(0.036, skin, -0.006 * side, 0, 0.016, [0.85, 1.12, 0.7], hand);
    for (let i = 0; i < 4; i++) { // the fingers go round the outside and the front; their tips end on the inside, next to the thumb
      const y = 0.028 - i * 0.0185, finger = add(new THREE.TorusGeometry(0.0215, 0.0102, 12, 24, Math.PI * 1.5), skin, 0, y, 0, hand); finger.rotation.set(Math.PI / 2, 0, side > 0 ? Math.PI / 2 : Math.PI);
      ball(0.0102, skin, 0.0215 * side, y, 0, undefined, hand);
    }
    const thumb = add(new THREE.CapsuleGeometry(0.0108, 0.026, 6, 12), skin, 0.02 * side, 0.024, 0.02, hand); thumb.rotation.z = -0.2 * side;
    return hand;
  };
  const hips = ball(0.13, jeans, 0, 0, 0, [1.3, 0.75, 1]);
  const sides = [1, -1].map((side) => ({ side, // 1 is left
    thigh: limb(0.08, 0.06, jeans), shin: limb(0.058, 0.045, jeans), shoe: ball(0.05, shoe, 0, 0, 0, [0.9, 0.75, 1.7]),
    sleeve: limb(0.068, 0.058, polo), arm: limb(0.045, 0.042, skin), fore: limb(0.042, 0.028, skin), hand: fist(side),
    shoulder: V(0.175 * side, 0.94, -0.085).sub(PELVIS).applyAxisAngle(V(1, 0, 0), -LEAN) }));

  // pelvis, lean, sit (0 standing, 1 sitting) and per side a foot and a hand, all seen from the figure itself
  const pose = ({ pelvis, lean, roll = 0, sit, bent = [sit, sit], feet, hands, held = [1, 1] }) => { // held: how much each hand is around the rim; bent: per leg, 0 as long as standing, 1 as short as sitting
    upper.position.copy(pelvis); upper.rotation.set(lean, 0, roll); head.rotation.set(-lean, 0, -roll * 0.5);
    hips.position.copy(pelvis);
    sides.forEach((p, i) => {
      const leg = 0.45 + (0.345 - 0.45) * bent[i], hip = V(0.095 * p.side, 0.01, 0.02 * sit).add(pelvis), [knee, ankle] = bend(hip, feet[i], leg, leg, V(0.04 * p.side, 0.5 * sit, 1));
      p.thigh(hip, knee); p.shin(knee, ankle); p.shoe.position.set(ankle.x, ankle.y - 0.03, ankle.z + 0.05);
      const shoulder = p.shoulder.clone().applyEuler(upper.rotation).add(pelvis), [elbow, hand] = bend(shoulder, hands[i], 0.28, 0.33, V(0.35 * p.side, -1, -0.35));
      p.arm(shoulder, elbow); p.sleeve(shoulder, shoulder.clone().lerp(elbow, 0.62)); 
      const back = elbow.clone().sub(hand).normalize(); p.fore(elbow, hand.clone().addScaledVector(back, 0.03));
      p.hand.position.copy(hand); p.hand.quaternion.setFromUnitVectors(V(0, 0, 1), back).slerp(p.around, held[i]);
    });
  };
  const wheel = sides.map((p) => { // where each hand holds the rim, and turned along with it
    const out = V(p.side * Math.cos(GRIP), 0, 0).addScaledVector(ALONG, Math.sin(GRIP)), bar = V(-p.side * Math.sin(GRIP), 0, 0).addScaledVector(ALONG, Math.cos(GRIP));
    p.around = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bar.clone().cross(BACK), bar, BACK));
    return WHEEL.clone().sub(V(SEAT, 0, 0)).addScaledVector(out, RIM);
  });
  const mix = (a, b, t) => a.clone().lerp(b, t);
  const seatFeet = [1, -1].map((side) => V(0.12 * side, 0.41, 0.66));
  const sit = () => { g.position.set(SEAT, 0, 0); g.rotation.y = 0; opacity(1); pose({ pelvis: PELVIS, lean: LEAN, sit: 1, feet: seatFeet, hands: wheel }); };

  const all = [skin, hair, polo, collar, jeans, shoe, white, dark]; g.traverse((m) => { if (m.isMesh && !all.includes(m.material)) all.push(m.material); });
  const opacity = (o) => { for (const m of all) { if (m.transparent !== o < 1) { m.transparent = o < 1; m.needsUpdate = true; } m.opacity = o; } };

  // Getting in: t is in seconds, handle is where the handle of the door is now.
  const leave = (t, handle) => enter(Math.max(TIMES.walked, TIMES.end - t), handle, t);
  const enter = (t, handle, out = null) => { // out: seconds since the start of getting out
    if (out === null && t >= TIMES.end) { sit(); return; }
    opacity(out === null ? ease(t, 0, 0.5) : 1 - ease(out, LEAVE.end - 0.5, LEAVE.end));
    const turned = out === null ? 0 : ease(out, OUT.turn, OUT.turn + 0.8), away = out === null ? 0 : ease(out, OUT.walk, LEAVE.end, 0.3);
    const first = ease(t, 0, TIMES.walked, 0.5), second = ease(t, TIMES.step, TIMES.beside), k = Math.min(1, Math.max(0, (t - TIMES.beside) / (TIMES.seated - TIMES.beside)));
    const at = mix(mix(mix(FROM, WAIT, first), BESIDE, second), FROM, away), down = ease(k, 0.2, 0.56), over = ease(k, 0.26, 0.64); // the bottom goes in after the right foot
    g.position.set(at.x + (SEAT - at.x) * over, 0, at.z + (0 - at.z) * over);
    g.rotation.y = -0.71 + 0.45 * ease(t, TIMES.walked - 0.35, TIMES.walked + 0.1) + 0.26 * ease(t, TIMES.step + 0.2, TIMES.beside) + 2.75 * turned;
    // The feet stand still on the ground while the body passes over them.
    const gone = FROM.distanceTo(WAIT) * first + WAIT.distanceTo(BESIDE) * second + 0.35 * turned + WAIT.distanceTo(FROM) * away, walking = (out === null ? 0 : ease(out, OUT.turn, OUT.walk + 0.2)) + ease(t, 0, 0.3) * (1 - ease(t, TIMES.walked - 0.3, TIMES.walked)) + ease(t, TIMES.step, TIMES.step + 0.15) * (1 - ease(t, TIMES.beside - 0.2, TIMES.beside));
    const walk = [0, 0.5].map((shift) => {
      const c = (gone / (4 * STRIDE) + shift) % 1, swing = c < 0.5 ? 0 : (c - 0.5) * 2;
      return { z: STRIDE * walking * (c < 0.5 ? 1 - 4 * c : -Math.cos(swing * Math.PI)), y: 0.11 * walking * Math.sin(swing * Math.PI) };
    });
    const pelvis = mix(V(0, 0.93 - 0.02 * walking * (1 - Math.cos(gone / STRIDE * Math.PI)) / 2, 0), PELVIS, down);
    g.updateMatrixWorld(true);
    const grip = g.worldToLocal(handle.clone()), pull = ease(t, TIMES.walked - 0.15, TIMES.open) * (1 - ease(t, TIMES.open + 0.55, TIMES.open + 0.9)) * (out === null ? 1 : 1 - ease(out, OUT.turn, OUT.turn + 0.3)), shut = ease(t, TIMES.seated - 0.25, TIMES.close) * (1 - ease(t, TIMES.close + 0.65, TIMES.end));
    // First the right foot, over the sill and then on to the pedals; the left one stays outside until the driver sits.
    const right = ease(k, 0, 0.26), pedals = ease(k, 0.34, 0.66), left = ease(k, 0.66, 1), inside = V(0.56, 0.41, 0.3);
    const feet = [1, -1].map((side, i) => {
      const f = V(0.09 * side, 0.07 + walk[i].y, walk[i].z);
      if (k === 0) return f;
      const end = V(SEAT, 0, 0).add(seatFeet[i]), ground = f.add(BESIDE), m = side < 0 ? right : left;
      const foot = side < 0 ? mix(mix(ground, inside, m), end, pedals) : mix(ground, end, m);
      foot.y += 0.17 * Math.sin(Math.min(1, m * 1.15) * Math.PI); // lifted over the sill
      return foot.sub(g.position);
    });
    const held = [ease(k, 0.72, 1), ease(k, 0.3, 0.62)], door = [shut, pull];
    const hands = [1, -1].map((side, i) => mix(V(0.23 * side, pelvis.y - 0.14, 0.05 - walk[i].z * 0.75), wheel[i], held[i]).lerp(grip, door[i]));
    // The head stays outside while the bottom goes in, and follows together with the left leg.
    const tilt = ease(k, 0.16, 0.5) * (1 - ease(k, 0.62, 0.92));
    pose({ pelvis, lean: LEAN * ease(k, 0.62, 0.95) + 0.22 * tilt, roll: -0.66 * tilt, sit: down, bent: [left, Math.min(down, pedals)], feet, hands, held: held.map((h, i) => h * (1 - door[i])) });
  };
  sit();
  g.visible = false;
  return { figure: g, sit, enter, leave };
}

// A puff of smoke around the driver's seat, in which the person appears or disappears.
export const PUFF = { swap: 0.3, end: 1.7 };
export function smoke() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = canvas.getContext('2d');
  for (const [x, y, r, a] of [[64, 64, 62, 0.55], [46, 54, 36, 0.4], [82, 58, 34, 0.4], [62, 82, 36, 0.35], [66, 42, 30, 0.35]]) { // a few soft blobs make one cloud
    const soft = c.createRadialGradient(x, y, 0, x, y, r);
    soft.addColorStop(0, `rgba(255,255,255,${a})`); soft.addColorStop(0.5, `rgba(255,255,255,${a * 0.5})`); soft.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = soft; c.fillRect(0, 0, 128, 128);
  }
  const map = new THREE.CanvasTexture(canvas), g = new THREE.Group(); g.position.set(SEAT, 0.95, 0); g.visible = false;
  const clouds = Array.from({ length: 26 }, (_, i) => {
    const turn = i * 2.4, high = 1 - (2 * (i + 0.5)) / 26, wide = Math.sqrt(1 - high * high); // evenly spread over a ball
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color().setScalar(0.5 + 0.25 * ((i * 7) % 5) / 4), transparent: true, depthWrite: false, depthTest: false, rotation: turn }));
    sprite.renderOrder = 5; g.add(sprite);
    return { sprite, way: new THREE.Vector3(Math.cos(turn) * wide, high * 0.8, Math.sin(turn) * wide), late: ((i * 5) % 7) * 0.02, spin: (i % 2 ? 1 : -1) * 0.5 };
  });
  const at = (t) => { // seconds since the start, or null for no smoke
    g.visible = t !== null && t < PUFF.end;
    if (!g.visible) return;
    for (const { sprite, way, late, spin } of clouds) {
      const x = Math.max(0, (t - late) / (PUFF.end - late)), out = 1 - (1 - x) ** 3;
      sprite.position.copy(way).multiplyScalar(0.12 + 0.5 * out); sprite.position.y += 0.35 * x;
      sprite.scale.setScalar(0.25 + 0.75 * out);
      sprite.material.rotation += spin * 0.01; sprite.material.opacity = 0.75 * ease(x, 0, 0.1) * (1 - ease(x, 0.25, 1));
    }
  };
  return { cloud: g, at };
}
