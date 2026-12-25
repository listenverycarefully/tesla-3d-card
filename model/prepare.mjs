// Turns model/original.glb into a small model the card can move: node model/prepare.mjs
// Model: "Tesla 2018 Model 3" by uchiha.321abc / Ameer Studio, CC BY 4.0,
// https://sketchfab.com/3d-models/tesla-2018-model-3-5ef9b845aaf44203b6d04e2c677e444f
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, meshopt, prune, simplifyPrimitive, textureCompress, transformPrimitive, unpartition, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const at = (f) => new URL(f, import.meta.url).pathname;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(at('original.glb')), root = doc.getRoot(), scene = root.listScenes()[0];

// The part each hinge node belongs to.
const PARTS = { door_lf_dummy: 'driver_front_door', door_rf_dummy: 'passenger_front_door', door_lr_dummy: 'driver_rear_door', door_rr_dummy: 'passenger_rear_door',
  boot_dummy: 'trunk', bonnet_dummy: 'frunk' };
const SKIP = /^(platnomor|chassis_chassis|light_turn_|turn_indicat)/;
const parents = new Map();
const walk = (n) => n.listChildren().forEach((c) => { parents.set(c, n); walk(c); });
walk(scene);
const base = [...parents.keys()].find((n) => n.getName() === 'Tesla Model 3');

// Model: x right, y forward, z up, wheelbase 3.204. Card: x left, y up, z forward, in metres.
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const local = (n) => { let m = n.getMatrix(); for (let p = parents.get(n); p && p !== base; p = parents.get(p)) m = mul(p.getMatrix(), m); return m; };
const k = 2.875 / 3.204;
const toCard = [-k, 0, 0, 0, 0, 0, k, 0, 0, k, 0, 0, 0, 0.742 * k, -0.155 * k, 1];
const groups = new Map();
let before = 0, after = 0;
for (const node of [...parents.keys()]) {
  if (!node.getMesh()) continue;
  const names = []; for (let p = node; p && p !== scene; p = parents.get(p)) names.push(p.getName());
  if (names.some((n) => SKIP.test(n))) continue;
  const hingeName = names.find((n) => PARTS[n]);
  let part = hingeName ? PARTS[hingeName] : 'body', hinge = [0, 0, 0];
  if (hingeName) { const h = mul(toCard, local([...parents.keys()].find((n) => n.getName() === hingeName))); hinge = [h[12], h[13], h[14]]; }
  // Both wheels of an axle are one mesh; they turn together around the axle.
  if (names.includes('wheels')) { part = 'wheels_front'; hinge = [0, 0.37 * k, 1.602 * k]; }
  if (names.includes('wheels.001')) { part = 'wheels_rear'; hinge = [0, 0.37 * k, -1.602 * k]; }
  const matrix = mul([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -hinge[0], -hinge[1], -hinge[2], 1], mul(toCard, local(node)));
  for (const prim of node.getMesh().listPrimitives()) {
    const name = prim.getMaterial().getName(), key = part.endsWith('_door') && name === 'glass.0' ? part.replace('_door', '_window') : part;
    for (const a of ['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2', 'COLOR_0']) prim.setAttribute(a, null);
    const p = prim.clone(); for (const s of p.listSemantics()) p.setAttribute(s, p.getAttribute(s).clone()); p.setIndices(p.getIndices().clone());
    transformPrimitive(p, matrix);
    weldPrimitive(p, {});
    before += p.getIndices().getCount() / 3;
    // Visible panels and glass stay (almost) as they are: simplifying them tears the gaps between panels.
    const shape = /^glass/.test(name) ? null : /^primary/.test(name) ? { ratio: 0.6, error: 0.0003, lockBorder: true }
      : /light|chrome|tembus|front_black|JUST_BLACK|^movsteer_1.0.1/.test(name) ? { ratio: 0.4, error: 0.001, lockBorder: true } : { ratio: 0.15, error: 0.008 };
    if (shape) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ...shape });
    after += p.getIndices().getCount() / 3;
    if (!groups.has(key)) groups.set(key, { hinge, prims: new Map() });
    const list = groups.get(key).prims; if (!list.has(prim.getMaterial())) list.set(prim.getMaterial(), []);
    list.get(prim.getMaterial()).push(p);
  }
}
scene.listChildren().forEach((c) => c.dispose());
for (const [name, { hinge, prims }] of groups) {
  const mesh = doc.createMesh(name);
  for (const list of prims.values()) mesh.addPrimitive(list.length > 1 ? joinPrimitives(list) : list[0]);
  scene.addChild(doc.createNode(name).setMesh(mesh).setTranslation(hinge).setExtras({ hinge }));
}
console.log('triangles', before, '->', Math.round(after), [...groups].map(([n, g]) => `${n} ${g.hinge.map((v) => v.toFixed(2))}`));
doc.setLogger(new Logger(Logger.Verbosity.ERROR));
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }), unpartition(),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(at('model-3.glb'), doc);
writeFileSync(at('../dist/tesla-model-3.txt'), readFileSync(at('model-3.glb')).toString('base64'));
console.log('MB', statSync(at('model-3.glb')).size / 1e6);
