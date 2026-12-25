// The touchscreen in the car, drawn from what Home Assistant knows about the real car. The map is a fixed picture of one place: the position of the real car is never on it.
import * as THREE from 'three';
import place from './map.js';

const WIDE = 650, HIGH = 512, SHARP = 2, LEFT = 214, BAR = 456, MAP = 390; // the screen, the panel on the left, the bar at the bottom and the map
const WHITE = '#f1f2f4', GREY = '#8e9196', DIM = '#54575d', RED = '#ff4d43', GREEN = '#3ecf6a', BLUE = '#4a9bff';
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

function drawMap() { // once: the streets do not change
  const [canvas, g] = sheet((WIDE - LEFT) * SHARP, MAP * SHARP); g.scale(canvas.width / 1380, canvas.height / 1560);
  g.fillStyle = '#17191d'; g.fillRect(0, 0, 1380, 1560); g.lineJoin = g.lineCap = 'round';
  const line = (p) => { for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); };
  for (const [kind, color] of [['industry', '#1e2025'], ['green', '#1b2b22'], ['water', '#1c3a55']]) { g.fillStyle = color; g.beginPath(); for (const area of place.areas[kind] || []) area.forEach(line); g.fill('evenodd'); }
  for (const [kind, color, width] of [['rail', '#3b3f47', 3], ['small', '#33373e', 5], ['middle', '#4a4f58', 8], ['main', '#5f6570', 10], ['motorway', '#8b8066', 15]]) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath(); (place.roads[kind] || []).forEach(line); g.stroke();
  }
  return canvas;
}

// The same 3D car on the touchscreen: a second, small picture of the car, seen from above and behind.
const SPOT = { x: 47, y: 126, w: 120, h: 198 }, TALL = 6.3; // where it is on the screen, and how many metres of car fit in it from top to bottom
export function buildMirror(mesh, parent) { // mesh: the screen in the model
  const target = new THREE.WebGLRenderTarget(480, 792, { type: THREE.HalfFloatType, samples: 4 });
  const { position, uv } = mesh.geometry.attributes, at = (i) => parent.worldToLocal(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  const corner = (u, v) => { let best = 0, near = 9; for (let i = 0; i < uv.count; i++) { const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v); if (d < near) { near = d; best = i; } } return best; };
  const [a, b, c] = [corner(0, 0), corner(1, 0), corner(0, 1)], [A, B, C] = [a, b, c].map(at), [u1, v1, u2, v2] = [uv.getX(b) - uv.getX(a), uv.getY(b) - uv.getY(a), uv.getX(c) - uv.getX(a), uv.getY(c) - uv.getY(a)], det = u1 * v2 - u2 * v1;
  const right = B.clone().sub(A).multiplyScalar(v2 / det).addScaledVector(C.clone().sub(A), -v1 / det), down = C.clone().sub(A).multiplyScalar(u1 / det).addScaledVector(B.clone().sub(A), -u2 / det); // the width and the height of the screen
  const middle = A.clone().addScaledVector(right, (SPOT.x + SPOT.w / 2) / WIDE - uv.getX(a)).addScaledVector(down, (SPOT.y + SPOT.h / 2) / HIGH - uv.getY(a));
  const X = right.clone().normalize(), Y = down.clone().normalize().negate(), Z = X.clone().cross(Y);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(right.length() * SPOT.w / WIDE, down.length() * SPOT.h / HIGH), new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); // the edges of the picture are mixed with black already
  plane.material.color.setScalar(1.7); // a bit brighter than the car itself, which is black on a black screen
  plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); plane.position.copy(middle).addScaledVector(Z, 0.002); parent.add(plane);
  const camera = new THREE.PerspectiveCamera(18, SPOT.w / SPOT.h, 1, 60), far = TALL / 2 / Math.tan(THREE.MathUtils.degToRad(9)), tilt = 0.5;
  camera.position.set(0, 0.5 + far * Math.cos(tilt), -far * Math.sin(tilt)); camera.lookAt(0, 0.5, 0);
  return (renderer, scene, hide) => { // hide: what does not belong to the car
    const off = [plane, ...hide].filter((x) => x?.visible); for (const x of off) x.visible = false;
    const shadows = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = shadows; for (const x of off) x.visible = true;
  };
}

export function buildScreen(old) { // old: the picture on the screen in the model
  const map = drawMap(), [canvas, g] = sheet(WIDE * SHARP, HIGH * SHARP), texture = new THREE.CanvasTexture(canvas); let shown = '';
  Object.assign(texture, { flipY: old.flipY, colorSpace: old.colorSpace, wrapS: old.wrapS, wrapT: old.wrapT });
  g.scale(SHARP, SHARP); g.textBaseline = 'middle';
  const text = (words, x, y, size, color = WHITE, align = 'left', weight = 500, room = 0) => {
    g.font = `${weight} ${size}px system-ui, -apple-system, Roboto, sans-serif`; g.fillStyle = color; g.textAlign = align;
    if (room) while (words.length > 2 && g.measureText(words).width > room) words = `${words.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    g.fillText(words, x, y); return g.measureText(words).width;
  };
  const block = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const lock = (x, y, open, color) => { block(x - 5, y - 1, 10, 8, 1.5, color); g.strokeStyle = color; g.lineWidth = 1.8; g.beginPath(); g.arc(open ? x + 6 : x, y - 3, 3.3, Math.PI, 0); g.lineTo(open ? x + 9.3 : x + 3.3, y - 1); g.moveTo(open ? x + 2.7 : x - 3.3, y - 3); g.lineTo(open ? x + 2.7 : x - 3.3, y - 1); g.stroke(); };

  const draw = (s) => {
    const main = s.offline ? GREY : WHITE;
    g.fillStyle = '#101113'; g.fillRect(0, 0, WIDE, HIGH);
    // Left: gear, battery, what the car is doing, and the car itself.
    [...'PRND'].forEach((letter, i) => text(letter, 14 + i * 14, 17, 13, s.gear === letter.toLowerCase() ? main : DIM, 'left', 700));
    text(s.range, LEFT - 42, 17, 13, main, 'right', 600);
    g.strokeStyle = GREY; g.lineWidth = 1; g.beginPath(); g.roundRect(LEFT - 37, 11.5, 24, 11, 2.5); g.stroke(); block(LEFT - 35.5, 13, 21 * Math.min(1, s.level / 100), 8, 1.2, s.level < 20 ? RED : GREEN);
    text(s.percent, LEFT - 13, 33, 10, GREY, 'right');
    text(s.title, 14, 57, s.title.length > 13 ? 19 : 24, main, 'left', 600, LEFT - 26); text(s.detail, 14, 79, 11.5, GREY, 'left', 500, LEFT - 26);
    const label = (name, open, x, y, color = RED) => { text(open == null ? 'Unknown' : open ? 'Open' : 'Closed', x, y, 12, open && !s.offline ? color : main, 'center', 600); text(name, x, y + 13, 9.5, GREY, 'center'); };
    label('Frunk', s.known.frunk ? s.frunk : null, 107, 110); label('Trunk', s.known.trunk ? s.trunk : null, 107, 333); label('Charge port', s.known.port ? s.port : null, 38, 290, GREEN);
    for (const [corner, x, y] of [['front_left', 56, 176], ['front_right', 158, 176], ['rear_left', 56, 266], ['rear_right', 158, 266]]) text(s.tyres[corner], x, y, 10.5, s.low[corner] ? RED : GREY, x < 100 ? 'right' : 'left', 600);
    g.fillStyle = '#26282c'; g.fillRect(14, 368, LEFT - 28, 1);
    [['Inside', s.inside], ['Outside', s.outside], ['Odometer', s.odometer]].forEach(([name, value], i) => { text(name, 14, 386 + i * 19, 11.5, GREY); text(value, LEFT - 14, 386 + i * 19, 11.5, main, 'right', 600); });

    // Right: the map with the marker in the middle.
    g.drawImage(map, LEFT, 0, WIDE - LEFT, MAP);
    const shade = g.createLinearGradient(0, 0, 0, 40); shade.addColorStop(0, 'rgba(16,17,19,.85)'); shade.addColorStop(1, 'rgba(16,17,19,0)'); g.fillStyle = shade; g.fillRect(LEFT, 0, WIDE - LEFT, 40);
    const mx = LEFT + (WIDE - LEFT) / 2, my = MAP / 2;
    for (const [r, color] of [[15, 'rgba(255,77,67,.25)'], [7.5, WHITE], [5.5, RED]]) { g.fillStyle = color; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fill(); }
    g.font = '600 16px system-ui, -apple-system, Roboto, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#17191d'; g.strokeText(place.name, mx, my - 26); text(place.name, mx, my - 26, 16, '#d5d8dc', 'center', 600);
    if (s.locked != null) lock(LEFT + 18, 16, s.locked === false, s.locked === false && !s.offline ? RED : main);
    if (s.sentry) { g.fillStyle = RED; g.beginPath(); g.arc(LEFT + 42, 17, 5, 0, 7); g.fill(); text('Sentry', LEFT + 52, 17, 12, WHITE); }
    text(s.time, WIDE - 12, 17, 13, WHITE, 'right', 600); text(s.outside, WIDE - 58, 17, 13, main, 'right', 600);
    if (s.trip) { block(LEFT + 10, 34, 180, 38, 9, 'rgba(36,38,43,.95)'); text(s.trip[0], LEFT + 20, 46, 12, WHITE, 'left', 600, 160); text(s.trip[1], LEFT + 20, 61, 10.5, GREY, 'left', 500, 160); }
    text('© OpenStreetMap contributors', WIDE - 6, MAP - 7, 7.5, GREY, 'right');

    // Under the map: what is playing.
    g.fillStyle = '#1a1b1f'; g.fillRect(LEFT, MAP, WIDE - LEFT, BAR - MAP); block(LEFT + 10, MAP + 10, 46, 46, 5, '#2a2c31'); text('♪', LEFT + 33, MAP + 33, 24, GREY, 'center');
    text(s.song || (s.playing ? 'Playing' : 'Nothing playing'), LEFT + 68, MAP + (s.artist ? 25 : 33), 14, s.song ? main : GREY, 'left', 600, 280); if (s.artist) text(s.artist, LEFT + 68, MAP + 43, 11.5, GREY, 'left', 500, 280);
    g.fillStyle = s.song || s.playing ? main : DIM; g.beginPath(); if (s.playing) { g.rect(WIDE - 46, MAP + 23, 5, 20); g.rect(WIDE - 36, MAP + 23, 5, 20); } else { g.moveTo(WIDE - 46, MAP + 22); g.lineTo(WIDE - 29, MAP + 33); g.lineTo(WIDE - 46, MAP + 44); } g.fill();

    // The bar at the bottom: heating. The more waves are red, the warmer the seat.
    g.fillStyle = '#000'; g.fillRect(0, BAR, WIDE, HIGH - BAR);
    const y = BAR + 28, waves = (x, name, level) => { for (let i = 0; i < 3; i++) { g.strokeStyle = level * 4 - 1 > i ? RED : DIM; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x - 7 + i * 7, y - 13); g.bezierCurveTo(x - 3 + i * 7, y - 9, x - 11 + i * 7, y - 5, x - 7 + i * 7, y - 1); g.stroke(); } text(name, x, y + 11, 9.5, GREY, 'center'); };
    waves(48, 'Back left', s.heat.rearLeft); waves(122, 'Front left', s.heat.left); waves(196, 'Wheel', s.heat.wheel);
    text(s.target, WIDE / 2, y - 6, 23, s.climate ? WHITE : GREY, 'center', 600); text(s.climate ? 'Climate on' : 'Climate off', WIDE / 2, y + 13, 9.5, s.climate ? BLUE : GREY, 'center');
    waves(454, 'Front right', s.heat.right); waves(528, 'Back right', s.heat.rearRight);
    text(s.volume, 602, y - 6, 15, main, 'center', 600); text('Volume', 602, y + 13, 9.5, GREY, 'center');
    if (s.offline) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, WIDE, HIGH); }
    texture.needsUpdate = true;
  };
  return { texture, show: (state) => { const key = JSON.stringify(state); if (key !== shown) { shown = key; draw(state); } } };
}
