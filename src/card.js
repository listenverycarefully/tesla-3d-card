// custom:tesla-3d-card: the car in 3D, with its buttons and status attached to it.
import * as THREE from 'three';
import { AXLES, buildCar } from './car.js';

// The model lies next to this file; the build adds the version, so a new one is never taken from the cache.
const MODEL = new URL(`tesla-model-3.txt?v=${MODEL_VERSION}`, import.meta.url).href;
const fromAbove = (polar) => Math.max(0, 1 - Math.sin(polar) / 0.7); // 1 straight above the car, 0 from the side
// The view it opens with and resets to. On a phone or tablet from above with the front at the top, on a computer from the front left.
const DESKTOP = '(min-width: 768px) and (pointer: fine)';
const HOMES = { phone: { azimuth: Math.PI, polar: 0.02 }, desktop: { azimuth: 0.5, polar: 1.37 } };
const smooth = (x, from, to) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
// What the demo shows, one after the other: a caption and the states that differ from a parked, locked car.
const PARKED = { 'binary_sensor.status': 'on', 'sensor.shift_state': 'p', 'sensor.speed': '0', 'sensor.power': '0', 'switch.sentry_mode': 'off', 'select.steering_wheel_heater': 'off',
  ...Object.fromEntries(['front_left', 'front_right', 'rear_left', 'rear_center', 'rear_right'].map((seat) => [`select.seat_heater_${seat}`, 'off'])),
  ...Object.fromEntries(['front_left', 'front_right', 'rear_left', 'rear_right'].map((corner) => [`binary_sensor.tire_pressure_warning_${corner}`, 'off'])), 'lock.lock': 'locked', 'cover.windows': 'closed', 'cover.frunk': 'closed',
  'cover.trunk': 'closed', 'cover.charge_port_door': 'closed', 'binary_sensor.charge_cable': 'off', 'sensor.charging': 'disconnected', 'binary_sensor.user_present': 'on',
  ...Object.fromEntries(['driver', 'passenger'].flatMap((side) => ['front', 'rear'].flatMap((end) => ['door', 'window'].map((part) => [`binary_sensor.${end}_${side}_${part}`, 'off'])))) };
const every = (part) => Object.fromEntries(Object.keys(PARKED).filter((k) => k.endsWith(`_${part}`) && k.startsWith('binary_sensor.')).map((k) => [k, 'on']));
const OPEN = { 'lock.lock': 'unlocked' }, PLUGGED = { 'cover.charge_port_door': 'open', 'binary_sensor.charge_cable': 'on' }, EMPTY = { 'binary_sensor.user_present': 'off' };
const all = (start, state) => Object.fromEntries(Object.keys(PARKED).filter((k) => k.startsWith(start)).map((k) => [k, state]));
const HEATED = { ...all('select.', 'high'), 'select.seat_heater_rear_center': 'off' };
// Teslemetry and Tessie use other names for a few entities than Tesla Fleet.
const OTHER_NAMES = { 'cover.windows': 'cover.vent_windows', 'select.seat_heater_front_left': 'select.seat_heater_left', 'select.seat_heater_front_right': 'select.seat_heater_right',
  'select.steering_wheel_heater': 'switch.steering_wheel_heater' };
const DEMO = [ // one trip: from the car asleep to locked again
  ['Offline', { ...EMPTY, 'binary_sensor.status': 'off' }],
  ['Parked and locked', EMPTY],
  ['Sentry mode on', { ...EMPTY, 'switch.sentry_mode': 'on' }, 4],
  ['Low tire pressure', { ...EMPTY, ...all('binary_sensor.tire_pressure_warning_', 'on'), 'sensor.tire_pressure_front_left': '2.1', 'sensor.tire_pressure_front_right': '2.2', 'sensor.tire_pressure_rear_left': '2.0', 'sensor.tire_pressure_rear_right': '2.1' }, 4],
  ['Unlocked', OPEN, 7.8], // the driver walks to the car and gets in
  ['Heated seats and wheel', { ...OPEN, ...HEATED }, 5],
  ['Driving', { 'sensor.shift_state': 'd', 'sensor.speed': '100', 'sensor.power': '17' }, 8],
  ['Reversing', { 'sensor.shift_state': 'r', 'sensor.speed': '8', 'sensor.power': '3' }, 4],
  ['Charge port open', { 'cover.charge_port_door': 'open' }],
  ['Plugged in, not charging', { ...PLUGGED, 'sensor.charging': 'stopped' }],
  ['Charging', { ...PLUGGED, 'sensor.charging': 'charging' }, 5],
  ['Windows open', { ...every('window'), 'cover.windows': 'open' }, 7],
  ['Doors, frunk and trunk open', { ...OPEN, ...every('door'), 'cover.trunk': 'open', 'cover.frunk': 'open' }, 10],
  ['Getting out', OPEN, 8.6],
  ['Parked and locked', EMPTY],
];
// The test button: everything the picture can show at once, until the next press.
const TEST = DEMO.length;
const SHOWN = [...DEMO, ['Everything on', { ...DEMO.find(([name]) => name === 'Low tire pressure')[1], ...OPEN, ...HEATED, ...PLUGGED, ...every('door'), ...every('window'), 'cover.windows': 'open', 'cover.trunk': 'open', 'cover.frunk': 'open',
  'switch.sentry_mode': 'on', 'sensor.charging': 'charging', 'binary_sensor.user_present': 'on' }]];
// The lamp: one white light, high on the front left of the car.
const LAMP = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 42), 0.95);
const LIGHT = 0.5; // all the light on the car, 1 is full
const HIDE_KEY = 'tesla-3d-card-hide-buttons';
const DEMO_SECONDS = 3;
const WAKING = { busy: ['Wake', 'Waking the car…'], awake: ['Wake', 'The car is awake'], asleep: ['Wake', 'The car did not wake up'], failed: ['Wake', 'The command was not sent'] };
const [ENTER, WINDOWS, LEAVING] = ['Unlocked', 'Windows open', 'Getting out'].map((title) => DEMO.findIndex(([name]) => name === title));
const GLASS = new THREE.Vector3(-0.75, 1.0, -0.22); // the camera comes closer to the windows on the passenger's side
const seconds = (step) => DEMO[step][2] ?? DEMO_SECONDS;
// During the demo the camera makes one circle and a quarter. This is where it is at the start of every step and at the end: from the front (0.2)
// to the driver's side to get in (1.6), driving, reversing and charging from the left behind (2.2 to 3), the windows from the right side (4.7),
// everything open past the front (5 to 7.3) and getting out on the driver's side again (7.9).
const CIRCLE = [0.2, 0.45, 0.75, 1.1, 1.6, 1.95, 2.2, 2.5, 2.6, 2.68, 2.8, 3.6, 5.0, 7.3, 8.1, 8.2];
const HEIGHT = [1.25, 1.25, 1.25, 1.3, 1.2, 1.05, 1.1, 1.36, 1.3, 1.2, 1.2, 1.2, 1.25, 1.15, 1.2, 1.2];
const circle = (POINTS, step, part) => { // a smooth line through those points
  const length = (i) => seconds(Math.min(DEMO.length - 1, Math.max(0, i))), slope = (i) => (i === 0 ? (POINTS[1] - POINTS[0]) / length(0)
    : i === DEMO.length ? (POINTS[i] - POINTS[i - 1]) / length(i - 1) : (POINTS[i + 1] - POINTS[i - 1]) / (length(i) + length(i - 1)));
  const t = Math.min(1, part), d = length(step), a = POINTS[step], b = POINTS[step + 1];
  return a * (1 + 2 * t) * (1 - t) ** 2 + slope(step) * d * t * (1 - t) ** 2 + b * t * t * (3 - 2 * t) + slope(step + 1) * d * t * t * (t - 1);
};
const nearest = (angle, to) => to + ((((angle - to + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI; // the same direction, the short way round
const CSS = `
:host { display: block; }
ha-card { display: block; position: relative; overflow: hidden; background: #000; border: none; border-radius: 18px; box-shadow: none; color: #f4f4f5;
  width: 100%; box-sizing: border-box; aspect-ratio: 400 / 470; max-height: 620px; user-select: none; -webkit-user-select: none; font-family: "Helvetica Neue", Helvetica, Roboto, Arial, sans-serif; }
@media ${DESKTOP} { ha-card { aspect-ratio: 400 / 313; max-height: none; } }
canvas { position: absolute; inset: 0; width: 100% !important; height: 100% !important; cursor: grab; touch-action: none; }
canvas:active { cursor: grabbing; }
.bar { position: absolute; left: 10px; right: 14px; top: 8px; display: flex; align-items: center; z-index: 3; pointer-events: none; }
.bar button { position: relative; transform: none; background: none; pointer-events: auto; }
.gear { font-size: 18px; font-weight: 600; color: #54575c; letter-spacing: 7px; margin-left: 4px; }
.gear .on { color: #f4f4f5; }
.speed { font-size: 18px; font-weight: 600; margin-left: 8px; white-space: nowrap; line-height: 1.15; }
.speed small { font-size: 13px; font-weight: 400; color: #8e9196; }
.speed .power { display: block; }
.speed .back { color: #35b558; }
.low { color: #ef5350 !important; }
.range { margin-left: auto; font-size: 19px; font-weight: 600; text-align: right; line-height: 1.15; }
.range small { display: block; font-size: 13px; font-weight: 400; color: #8e9196; }
.battery { width: 22px; height: 10px; border: 1.5px solid #8e9196; border-radius: 3px; margin: 0 0 14px 8px; padding: 1px; }
.battery i { display: block; height: 100%; border-radius: 1px; background: #35b558; }
.spot, .spot * { touch-action: none; }
.spot { position: absolute; left: 0; top: 0; z-index: 2; will-change: transform; }
button { position: absolute; border: none; margin: 0; padding: 0; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center;
  background: rgba(22,24,27,.8); color: #f4f4f5; cursor: pointer; --mdc-icon-size: 20px; transform: translate(-50%, -50%); font: inherit;
  -webkit-tap-highlight-color: transparent; }
button.big { width: 46px; height: 46px; --mdc-icon-size: 26px; }
button.label, .label { width: auto; height: auto; min-width: 60px; background: none; display: block; text-align: center; font-size: 16px; font-weight: 600;
  line-height: 1.2; white-space: nowrap; text-shadow: 0 0 6px #000, 0 0 3px #000; }
div.label, .tyre { position: absolute; transform: translate(-50%, -50%); pointer-events: none; }
.label small { display: block; font-size: 13px; font-weight: 400; color: #8e9196; }
.tyre { font-size: 14px; font-weight: 500; white-space: nowrap; text-shadow: 0 0 6px #000, 0 0 3px #000; }
div.label.off { color: #4a4d52; }
button:disabled { color: #4a4d52; cursor: default; pointer-events: none; }
button:focus-visible { outline: 2px solid #3e6ae1; }
.red { color: #ef5350 !important; } .green { color: #35b558 !important; } .blue { color: #7f9ff0 !important; }
.demo { left: auto; right: 10px; bottom: 10px; top: auto; transform: none; background: none; color: #8e9196; z-index: 3; }
.demo.on { color: #f4f4f5; }
.reset { left: 10px; bottom: 10px; top: auto; transform: none; background: none; color: #8e9196; z-index: 3; }
.test { left: auto; right: 86px; bottom: 10px; top: auto; transform: none; background: none; color: #8e9196; z-index: 3; }
.test.on { color: #f4f4f5; }
.eye { left: auto; right: 48px; bottom: 10px; top: auto; transform: none; background: none; color: #8e9196; z-index: 3; }
.caption { position: absolute; left: 0; right: 0; top: 50px; text-align: center; font-size: 15px; line-height: 1.2; color: #8e9196; text-shadow: 0 0 8px #000, 0 0 3px #000; pointer-events: none; z-index: 3; animation: pulse 2s ease-in-out infinite; }
.caption b { display: block; font-size: 24px; color: #f4f4f5; font-weight: 600; }
@media ${DESKTOP} { .caption { font-size: 18px; } .caption b { font-size: 30px; } }
@keyframes pulse { 50% { opacity: .45; transform: scale(.97); } }
.caption.steady { animation: none; }
.wake.busy { color: #7f9ff0; }
.wake.busy::after { content: ''; position: absolute; inset: 3px; border-radius: 50%; border: 2px solid rgba(127,159,240,.25); border-top-color: #7f9ff0; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .caption { animation: none; } .wake.busy::after { animation-duration: 4s; } }
.none { position: absolute; inset: 0; display: grid; place-items: center; color: #8e9196; }
`;

// Points on the outside of the car: from the nose over the roof to the tail, and along the bottom, on both sides.
const OUTLINE = [[0.75, 0.6, 2.3], [0.9, 0.85, 1.8], [0.93, 1.0, 1.0], [0.6, 1.43, 0.1], [0.58, 1.43, -0.7], [0.8, 1.15, -1.9], [0.8, 1.0, -2.33],
  [0.75, 0.2, 2.25], [0.93, 0, 1.7], [0.93, 0, -1.7], [0.8, 0.25, -2.33]].flatMap(([x, y, z]) => [new THREE.Vector3(x, y, z), new THREE.Vector3(-x, y, z)]);
const STATION = { x: [1.48, 1.88], y: [0.05, 1.38], z: [-2.22, -1.94] }; // the space the charging station takes

function outline(points) { // the edges around all points on the screen, each as x, y and the direction that points outwards
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (list) => { const c = []; for (const p of list) { while (c.length > 1 && cross(c[c.length - 2], c[c.length - 1], p) <= 0) c.pop(); c.push(p); } c.pop(); return c; };
  const hull = [...chain(sorted), ...chain(sorted.reverse())];
  return hull.map((a, i) => { const b = hull[(i + 1) % hull.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0], a[1], (b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
}

function surroundings() { // what the paint and the glass reflect: neutral grey, lighter near the horizon and around the lamp, and dark ground
  const zenith = new THREE.Color('#8a8a8a'), horizon = new THREE.Color('#ededed'), ground = new THREE.Color('#0d0d0d'), glow = new THREE.Color('#e6e6e6');
  const ball = new THREE.SphereGeometry(20, 96, 64), at = ball.attributes.position, colors = [], v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).normalize();
    c.copy(horizon).lerp(zenith, Math.pow(Math.max(0, v.y), 0.45)).lerp(ground, smooth(-v.y, -0.02, 0.06));
    const near = Math.max(0, v.dot(LAMP));
    if (v.y > 0) c.add(glow.clone().multiplyScalar(1.6 * Math.pow(near, 6) + 8 * Math.pow(near, 120)));
    colors.push(c.r, c.g, c.b);
  }
  ball.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  return scene;
}

class Tesla3dCard extends HTMLElement {
  setConfig(config) {
    if (!config.prefix) throw new Error('Set prefix: the first part of the entity names of your car, such as model_3 for sensor.model_3_battery_level');
    this._config = config;
  }

  static getStubConfig(hass) { // the card picker fills in the first Tesla it finds
    const found = Object.keys(hass.states).map((id) => /^binary_sensor\.(.+)_charge_cable$/.exec(id)).find(Boolean);
    return { prefix: found ? found[1] : 'my_tesla' };
  }

  getCardSize() { return 9; }
  getGridOptions() { return { columns: 12, min_columns: 6 }; }

  set hass(hass) {
    this._hass = hass;
    if (!this._root) this._build();
    this._follow();
    this._update();
  }

  connectedCallback() { if (this._root) this._start(); }

  disconnectedCallback() { this._stop(); clearTimeout(this._wakeTimer); this._wake = null; if (this._root) this._demo(null); }

  _id(domain, name) { // the entity of the car; the options come first, then the usual name and then what the other integrations call it
    const key = `${domain}.${name}`, usual = `${domain}.${this._config.prefix}_${name}`, own = this._config.entities?.[key];
    if (own || this._hass.states[usual] || !OTHER_NAMES[key]) return own || usual;
    const other = OTHER_NAMES[key].replace('.', `.${this._config.prefix}_`);
    return this._hass.states[other] ? other : usual;
  }
  _entity(domain, name) { // during the demo: made-up states instead of those of the car
    const real = this._hass.states[this._id(domain, name)], key = `${domain}.${name}`;
    if (this._step == null) {
      // After a restart, as long as the car sleeps, Home Assistant calls the frunk and the trunk open without knowing it. The lock is unknown then.
      const guess = domain === 'cover' && ['frunk', 'trunk'].includes(name) && real?.state === 'open' && !['locked', 'unlocked', 'locking', 'unlocking'].includes(this._hass.states[this._id('lock', 'lock')]?.state);
      return guess ? { ...real, state: 'unknown' } : real;
    }
    const state = SHOWN[this._step][1][key] ?? PARKED[key];
    return state === undefined ? real : { entity_id: this._id(domain, name), attributes: {}, ...real, state };
  }
  _state(domain, name) { return this._entity(domain, name)?.state; }
  _text(domain, name) {
    const s = this._entity(domain, name);
    return !s || ['unknown', 'unavailable'].includes(s.state) ? '' : this._hass.formatEntityState(s);
  }

  _send(command, domain, name, ask) { // Home Assistant shows the confirmation and does the action
    const entity = this._id(domain, name);
    // The script (examples/scripts.yaml) first refreshes the status, so a car that has just fallen asleep is woken. Without it the command goes straight to the car.
    const tap = this._hass.states['script.tesla_command'] ? { action: 'perform-action', perform_action: 'script.tesla_command', data: { command, entity } }
      : { action: 'perform-action', perform_action: command, target: { entity_id: entity } };
    if (ask) tap.confirmation = { text: ask };
    this._act(tap);
  }

  _icons(hide) { // hides or shows everything on the car: buttons, labels and tyre pressures. Remembered per device.
    this._hideIcons = hide;
    const eye = this._root.querySelector('.eye');
    eye.title = hide ? 'Show buttons and labels' : 'Hide buttons and labels';
    eye.firstElementChild.setAttribute('icon', hide ? 'mdi:eye-off-outline' : 'mdi:eye-outline');
    try { localStorage.setItem(HIDE_KEY, hide ? '1' : '0'); } catch (e) { /* not remembered then */ }
    this._draw();
  }

  _home() { return HOMES[this._desktop ? 'desktop' : 'phone']; }

  _toggle() { // the reset button: first to the view it opens with, and from there to the other one and back
    if (!this._view) return;
    const home = this._home(), other = home === HOMES.desktop ? HOMES.phone : HOMES.desktop, now = this._back?.to || this._view;
    this._reset(now.azimuth === home.azimuth && now.polar === home.polar && (this._back || this._zoom === 1) ? other : home);
  }

  _reset(HOME = this._home()) { // turns the car to a fixed view, the short way round
    if (!this._view) return;
    const { azimuth, polar } = this._view;
    this._speed = 0; this._tour = null; this._near = false; this._hold = this._step != null && this._step < TEST ? { room: 0, close: 0 } : null;
    this._back = { from: { azimuth: nearest(azimuth, HOME.azimuth), polar }, start: performance.now(), to: HOME, zoom: this._zoom, pan: this._pan };
    this._draw();
  }

  _demo(step) { // null: back to the real car
    clearTimeout(this._timer);
    this._step = step == null || step >= SHOWN.length ? null : step;
    const on = this._step != null && this._step < TEST, button = this._root.querySelector('.demo'), test = this._root.querySelector('.test');
    test.classList.toggle('on', this._step === TEST); test.title = this._step === TEST ? 'Stop test' : 'Test everything at once';
    button.classList.toggle('on', on); button.title = on ? 'Stop demo' : 'Demo';
    button.firstElementChild.setAttribute('icon', on ? 'mdi:stop-circle-outline' : 'mdi:play-circle-outline');
    this._opened = false;
    this._caption();
    if (on) this._timer = setTimeout(() => this._demo(this._step + 1 < DEMO.length ? this._step + 1 : null), seconds(this._step) * 1000);
    // The camera goes round from the first step on, until the car is turned by hand; afterwards it goes back to where it was.
    if (step === 0 && this._view) { this._tour = { from: { ...(this._back?.to || this._view) }, begin: performance.now(), zoom: this._zoom, pan: this._pan }; this._back = null; this._speed = 0; this._hold = null; }
    if (this._tour) { if (on) this._tour.start = performance.now(); else this._reset(this._tour.from); }
    this._seen = null; this._update();
  }

  _caption() { // above the car: the step of the demo, or how waking the car is going
    const [small, big] = this._step != null ? [this._step === TEST ? 'Test' : 'Demo', SHOWN[this._step][0]] : WAKING[this._wake] || [], text = big ? `${small} <b>${big}</b>` : '';
    const el = this._root.querySelector('.caption'), button = this._root.querySelector('.wake');
    this._captioned = !!big;
    if (el.innerHTML !== text) el.innerHTML = text;
    el.classList.toggle('steady', this._step === TEST || (this._step == null && this._wake !== 'busy'));
    button.classList.toggle('busy', this._wake === 'busy'); button.classList.toggle('green', this._wake === 'awake'); button.classList.toggle('red', ['asleep', 'failed'].includes(this._wake));
    this._draw();
  }

  _wakeUp() { // the car takes up to a minute; Home Assistant's script checks whether it is online
    if (this._step != null || this._wake === 'busy') return;
    this._wake = 'busy'; this._ran = this._hass.states['script.tesla_wake']?.state === 'on';
    clearTimeout(this._wakeTimer);
    if (!this._hass.states['script.tesla_wake']) { // without the script: press the button and wait for the car
      this._ran = null; this._wakeTimer = setTimeout(() => this._woken('asleep'), 75000); this._caption();
      this._act({ action: 'perform-action', perform_action: 'button.press', target: { entity_id: this._id('button', 'wake') } });
      return;
    }
    this._wakeTimer = setTimeout(() => this._woken(this._ran ? 'asleep' : 'failed'), this._ran ? 75000 : 8000);
    this._caption();
    this._act({ action: 'perform-action', perform_action: 'script.tesla_wake' });
  }

  _woken(result) {
    clearTimeout(this._wakeTimer); this._wake = result; this._caption();
    this._wakeTimer = setTimeout(() => { this._wake = null; this._caption(); }, result === 'awake' ? 4000 : 7000);
  }

  _follow() { // the script runs until the car is online or a minute has passed
    if (this._wake !== 'busy') return;
    const running = this._hass.states['script.tesla_wake']?.state === 'on', online = this._hass.states[this._id('binary_sensor', 'status')]?.state === 'on';
    if (this._ran === null) { if (online) this._woken('awake'); return; }
    if (running && !this._ran) { this._ran = true; clearTimeout(this._wakeTimer); this._wakeTimer = setTimeout(() => this._woken('asleep'), 75000); }
    else if (!running && this._ran) this._woken(online ? 'awake' : 'asleep');
  }

  _act(tap_action) {
    if (this._step != null) return; // the demo never sends anything to the car
    this.dispatchEvent(new CustomEvent('hass-action', { bubbles: true, composed: true, detail: { config: { tap_action }, action: 'tap' } }));
  }

  _build() {
    this._root = this.attachShadow({ mode: 'open' });
    this._root.innerHTML = `<style>${CSS}</style><ha-card>
      <div class="bar"><button class="wake" title="Wake"><ha-icon icon="mdi:power"></ha-icon></button>
      <span class="gear">${[...'PRND'].map((g) => `<span data-g="${g.toLowerCase()}">${g}</span>`).join('')}</span>
      <span class="speed"></span><span class="range"></span><span class="battery"><i></i></span></div>
      <div class="caption"></div><button class="demo" title="Demo"><ha-icon icon="mdi:play-circle-outline"></ha-icon></button></ha-card>`;
    this._root.querySelector('.demo').insertAdjacentHTML('beforebegin', '<button class="test" title="Test everything at once"><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon></button><button class="reset" title="Reset or switch the view"><ha-icon icon="mdi:restore"></ha-icon></button><button class="eye"><ha-icon></ha-icon></button>');
    this._root.querySelector('.reset').onclick = () => this._toggle();
    this._root.querySelector('.eye').onclick = () => this._icons(!this._hideIcons);
    this._root.querySelector('.demo').onclick = () => this._demo(this._step == null || this._step === TEST ? 0 : null);
    this._root.querySelector('.test').onclick = () => { const next = this._step === TEST ? null : TEST; this._demo(null); if (next) this._demo(next); };
    this._card = this._root.querySelector('ha-card');
    this._root.querySelector('.wake').onclick = () => this._wakeUp();
    this._spots = [];
    const spot = (at, size, el, beside = false) => {
      const holder = document.createElement('div');
      holder.className = 'spot'; holder.append(el); this._card.append(holder);
      this._spots.push({ at: new THREE.Vector3(...at), size, holder, beside });
      return el;
    };
    const button = (at, icon, title, click, big) => {
      const b = document.createElement('button');
      b.title = title; b.className = big ? 'big' : ''; b.innerHTML = `<ha-icon icon="${icon}"></ha-icon>`; b.onclick = click;
      return spot(at, big ? 25 : 21, b);
    };
    const text = (at, tag, cls, size, click) => {
      const e = document.createElement(tag);
      e.className = cls; if (click) e.onclick = click;
      return spot(at, size, e, true);
    };
    const s = (...a) => this._state(...a);
    this._buttons = {
      flash: button([0, 0.82, 1.85], 'mdi:car-light-high', 'Flash lights', () => this._send('button.press', 'button', 'flash_lights')),
      start: button([0, 1.12, 0.8], 'mdi:key-wireless', 'Start', () => this._send('button.press', 'button', 'keyless_driving', 'Allow driving without a key for two minutes?')),
      honk: button([0.42, 1.27, 0.45], 'mdi:bullhorn', 'Honk', () => this._send('button.press', 'button', 'honk_horn', 'Honk the horn?')),
      windows: button([-0.42, 1.27, 0.45], 'mdi:car-door', 'Windows', () => (s('cover', 'windows') === 'open'
        ? this._send('cover.close_cover', 'cover', 'windows', 'Close the windows?')
        : this._send('cover.open_cover', 'cover', 'windows', 'Vent the windows?'))),
      lock: button([0, 1.45, -0.3], 'mdi:lock', 'Lock', () => (s('lock', 'lock') === 'locked'
        ? this._send('lock.unlock', 'lock', 'lock', 'Unlock the car?')
        : this._send('lock.lock', 'lock', 'lock', 'Lock the car?')), true),
      fart: button([0, 1.12, -1.95], 'mdi:weather-windy', 'Fart', () => this._send('button.press', 'button', 'play_fart', 'Play a fart through the outside speaker?')),
      trunk: text([0, 0.45, -2.85], 'button', 'label', 28, () => (s('cover', 'trunk') === 'open'
        ? this._send('cover.close_cover', 'cover', 'trunk', 'Close the trunk?')
        : this._send('cover.open_cover', 'cover', 'trunk', 'Open the trunk?'))),
      port: text([1.5, 0.75, -2.0], 'button', 'label', 30, () => this._send('cover.open_cover', 'cover', 'charge_port_door', 'Open the charge port?')),
    };
    // Display only, on purpose: it must not be possible to open the frunk from the dashboard.
    this._frunk = text([0, 0.35, 2.85], 'div', 'label', 28);
    this._tyres = {};
    for (const [end, z] of Object.entries(AXLES)) for (const [side, x] of [['left', 1.4], ['right', -1.4]]) {
      this._tyres[`${end}_${side}`] = text([x, 0.3, z], 'div', 'tyre', 24);
    }
    let hide = false;
    try { hide = localStorage.getItem(HIDE_KEY) === '1'; } catch (e) { /* no storage: start with the icons */ }
    this._icons(!!hide);
    this._scene();
    this._start();
  }

  _scene() {
    this._desktop = matchMedia(DESKTOP).matches;
    this._view = { ...this._home() };
    this._zoom = 1; this._pan = [0, 0]; // with the mouse wheel; how far the middle has moved, as a part of the height
    this._speed = 0;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      const none = document.createElement('div');
      none.className = 'none'; none.textContent = 'This browser cannot show 3D'; this._card.prepend(none);
      return;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    this._renderer = renderer;
    this._card.prepend(renderer.domElement);
    const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(surroundings(), 0.01).texture;
    scene.environmentIntensity = 1.9 * LIGHT;
    const lamp = new THREE.DirectionalLight('#ffffff', 9 * LIGHT);
    lamp.position.copy(LAMP).multiplyScalar(10); lamp.castShadow = true;
    Object.assign(lamp.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 2, far: 18 });
    lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.normalBias = 0.02; lamp.shadow.bias = -0.0004; lamp.shadow.radius = 3;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // only when a part of the car moves, see _draw
    scene.add(lamp);
    this._model = buildCar(MODEL, renderer.capabilities.getMaxAnisotropy(), () => { this._shade = true; this._draw(); }, () => {
      this._root.querySelector('.caption').textContent = 'The 3D car could not be loaded';
    }, this._config.color);
    scene.add(this._model.car);
    this._world = scene;
    this._camera = new THREE.PerspectiveCamera(26, 1, 0.5, 250);

    // Dragging turns and tilts the car, also when it starts on one of the buttons. A press that moves less than 6 pixels is a tap.
    const canvas = renderer.domElement, card = this._card;
    let last = null, finger = null, dragging = false;
    card.addEventListener('pointerdown', (e) => {
      if (finger === null) dragging = false; // a swipe on a phone does not end with a click, so the next tap is a real one
      if (finger !== null || !(e.target === canvas || e.target.closest?.('.spot'))) return;
      finger = e.pointerId; last = [e.clientX, e.clientY]; dragging = false; this._speed = 0; this._back = null;
    });
    card.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      if (!dragging) {
        if (Math.hypot(dx, dy) < 6) return;
        dragging = true; this._mine(); card.setPointerCapture(finger);
      }
      last = [e.clientX, e.clientY];
      this._speed = -dx * 0.0085;
      this._view.azimuth += this._speed;
      this._view.polar = Math.min(1.42, Math.max(0.02, this._view.polar - dy * 0.007));
      this._draw();
    });
    const up = (e) => { if (e.pointerId === finger) { finger = last = null; this._draw(); } };
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', (e) => { if (e.pointerId === finger) this._speed = 0; up(e); });
    card.addEventListener('click', (e) => { if (dragging) { e.stopPropagation(); e.preventDefault(); dragging = false; } }, true); // the end of a drag is not a tap
    card.addEventListener('wheel', (e) => { // zooms towards the pointer
      e.preventDefault();
      const box = card.getBoundingClientRect(), turned = e.deltaY * (e.deltaMode === 1 ? 16 : 1), zoom = Math.min(8, Math.max(0.6, this._zoom * Math.exp(-Math.max(-150, Math.min(150, turned)) * (e.ctrlKey ? 0.01 : 0.0018))));
      const at = [(e.clientX - box.left - box.width / 2) / box.height, (e.clientY - box.top) / box.height - 0.5 - 0.06 * smooth(this._low, 0, 1)], room = [box.width / box.height, 1];
      this._pan = this._pan.map((x, i) => { const far = Math.max(0, zoom - 1) * room[i] / 2; return Math.min(far, Math.max(-far, at[i] - (at[i] - x) * zoom / this._zoom)); });
      this._zoom = zoom; this._mine(); this._back = null;
      this._draw();
    }, { passive: false });
    canvas.addEventListener('dblclick', () => this._reset());
    this._held = () => !!last;
  }

  _start() {
    if (!this._renderer || this._observer) return;
    this._observer = new ResizeObserver(() => { this._size(); this._draw(); });
    this._observer.observe(this._card);
    // While driving it draws all the time, but not when the card is scrolled out of view.
    this._sight = new IntersectionObserver(([e]) => { this._away = !e.isIntersecting; if (!this._away) this._draw(); });
    this._sight.observe(this._card);
  }

  _stop() {
    this._observer?.disconnect(); this._observer = null;
    this._sight?.disconnect(); this._sight = null; this._away = false;
    cancelAnimationFrame(this._frame); this._frame = null; clearTimeout(this._pulse);
  }

  _size() {
    const w = this._card.clientWidth, h = this._card.clientHeight;
    if (!w || !h) return;
    this._w = w; this._h = h;
    const desktop = matchMedia(DESKTOP).matches;
    if (desktop !== this._desktop) { // the window became narrow or wide: go along, unless the car was turned by hand
      const old = this._home(), still = this._view.azimuth === old.azimuth && this._view.polar === old.polar;
      this._desktop = desktop; this._back = null;
      if (still) this._view = { ...this._home() };
    }
    this._renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this._renderer.setSize(w, h, false);
    this._camera.aspect = w / h;
    this._camera.updateProjectionMatrix();
  }

  // Whoever turns or zooms the car during the demo keeps that view: no going round any more, and no coming closer or moving back either.
  _mine() { if (this._tour) this._hold = { room: this._room ?? 0, close: this._close ?? 0 }; this._tour = null; }
  _unzoom({ zoom, pan }, part) { this._zoom = 1 + (zoom - 1) * (1 - part); this._pan = pan.map((x) => x * (1 - part)); } // back to the normal distance

  _draw() { // only draws when something changed, so it uses no power while standing still
    if (this._frame || !this._renderer || this._away) return;
    this._frame = requestAnimationFrame(() => {
      this._frame = null;
      if (!this._w) return;
      if (!this._held() && Math.abs(this._speed) > 0.0006) {
        this._view.azimuth += this._speed; this._speed *= 0.94;
        this._draw();
      }
      if (this._back) {
        const t = Math.min(1, (performance.now() - this._back.start) / 600), e = t * t * (3 - 2 * t), { from, to: HOME } = this._back;
        this._view = t === 1 ? { ...HOME } : { azimuth: from.azimuth + (HOME.azimuth - from.azimuth) * e, polar: from.polar + (HOME.polar - from.polar) * e };
        this._unzoom(this._back, e);
        if (t === 1) this._back = null;
        this._draw();
      }
      if (this._tour) {
        const { from, begin, start } = this._tour, e = smooth(performance.now(), begin, begin + 1800);
        this._unzoom(this._tour, e);
        const part = (performance.now() - start) / 1000 / seconds(this._step), azimuth = circle(CIRCLE, this._step, part);
        this._view = { azimuth: azimuth + (nearest(from.azimuth, CIRCLE[0]) - CIRCLE[0]) * (1 - e), polar: from.polar + (circle(HEIGHT, this._step, part) - from.polar) * e };
        this._draw();
      }
      const now = performance.now(), passed = Math.min(0.05, (now - (this._last || now)) / 1000);
      this._last = now;
      const aim = this._hold?.room ?? (this._station ? 1 : 0), room = this._room ?? aim; // zoom out to fit the charging station
      this._room = aim > room ? Math.min(aim, room + passed / 0.9) : Math.max(aim, room - passed / 0.9);
      if (this._step !== WINDOWS) this._near = false; else if (this._tour && Math.abs(Math.sin(this._view.azimuth)) > 0.8) this._near = true; // stays close when the view is dragged, until the next step
      const goal = this._hold?.close ?? (this._near ? 1 : 0), close = this._close ?? 0;
      this._close = goal > close ? Math.min(1, close + passed / 1.3) : Math.max(0, close - passed / 1.3);
      if (this._step === WINDOWS && !this._opened && (this._close === 1 || !this._tour)) { this._opened = true; this._seen = null; this._update(); }
      const down = this._captioned ? 1 : 0, low = this._low ?? down; // with a caption the car stands a little lower, under the caption
      this._low = down > low ? Math.min(1, low + passed / 0.6) : Math.max(0, low - passed / 0.6);
      const moving = this._model.step(passed); // doors that are opening or closing
      if (moving || this._moving || this._shade) this._renderer.shadowMap.needsUpdate = true;
      this._moving = moving; this._shade = false;
      clearTimeout(this._pulse);
      if (moving || this._room !== aim || this._close !== goal || this._low !== down) this._draw();
      else if (this._model.flowing()) this._pulse = setTimeout(() => this._draw(), 25); // charging takes hours: about 30 pictures a second will do
      else this._last = null;
      const { azimuth, polar } = this._view, wide = this._room * this._room * (3 - 2 * this._room), closer = smooth(this._close, 0, 1), r = (1 - 0.5 * closer) * (12.6 + 1.8 * (1 - Math.sin(polar)) + 2.4 * fromAbove(polar)) * (1 + 0.16 * wide), target = new THREE.Vector3(0.42 * wide, 0.55, -0.3 * wide).lerp(GLASS, closer);
      this._camera.position.set(target.x + r * Math.sin(polar) * Math.sin(azimuth), target.y + r * Math.cos(polar), target.z + r * Math.sin(polar) * Math.cos(azimuth));
      this._camera.lookAt(target);
      // The wide card on a computer has room to come closer, but not from above or straight from the side: the car is too long for that.
      const zoom = this._zoom * (this._desktop ? 1 + 0.5 * smooth(polar, 0.4, 1.2) * (1 - 0.75 * smooth(Math.abs(Math.sin(azimuth)), 0.5, 1)) * (1 - 0.6 * wide) * (1 - 0.13 * smooth(this._low, 0, 1)) : 1 - 0.1 * smooth(this._low, 0, 1));
      if (zoom !== this._camera.zoom) { this._camera.zoom = zoom; this._camera.updateProjectionMatrix(); }
      if (this._low > 0 || this._zoom !== 1) this._camera.setViewOffset(this._w, this._h, -this._pan[0] * this._h, -(0.06 * smooth(this._low, 0, 1) + this._pan[1]) * this._h, this._w, this._h); else if (this._camera.view) this._camera.clearViewOffset();
      if (this._model.reflect(this._renderer, this._world)) this._draw();
      this._renderer.render(this._world, this._camera);
      this._place();
    });
  }

  _place() { // put the buttons on their spot on the car and keep them from covering each other
    const v = new THREE.Vector3(), { _w: w, _h: h } = this;
    const at = this._spots.map((s) => {
      v.copy(s.at);
      if (this._station && s === this._port) { // keep it below the station on the screen, also from above
        const down = 0.75 * fromAbove(this._view.polar);
        v.x += Math.sin(this._view.azimuth) * down; v.z += Math.cos(this._view.azimuth) * down;
      }
      v.project(this._camera);
      return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h];
    });
    const from = at.map((p) => [...p]), hidden = at.map(([x, y]) => this._hideIcons || (this._zoom > 1.1 && (x < 0 || y < 0 || x > w || y > h))); // zoomed in: only what is in view
    const side = (s) => (s.holder.firstChild.classList.contains('low') ? 22 : 8); // a tyre with a warning sign is wider
    const limit = (s, [x, y]) => [Math.min(w - s.size - side(s), Math.max(s.size + side(s), x)), Math.min(h - s.size + 4, Math.max((s.beside ? 20 : s.size) + (this._captioned ? 104 : 44), y))];
    // The round buttons lie on the car and push each other aside.
    const round = this._spots.map((s, i) => i).filter((i) => !this._spots[i].beside);
    for (let k = 0; k < 24; k++) {
      let moved = false;
      for (const i of round) for (const j of round) {
        if (j <= i) continue;
        let dx = at[j][0] - at[i][0], dy = at[j][1] - at[i][1];
        const need = this._spots[i].size + this._spots[j].size, d = Math.hypot(dx, dy) || 0.01;
        if (d >= need) continue;
        if (d < 1) { dx = 0; dy = 1; } else { dx /= d; dy /= d; }
        const push = (need - d) / 2;
        at[i][0] -= dx * push; at[i][1] -= dy * push; at[j][0] += dx * push; at[j][1] += dy * push;
        moved = true;
      }
      for (const i of round) at[i] = limit(this._spots[i], at[i]);
      if (!moved) break;
    }
    // The labels lie next to the car: one behind it moves up, one in front of it down and one beside it sideways, until it is
    // outside the outline. From there each takes the nearest place that is free of the car, the buttons and the other labels.
    const { azimuth } = this._view, edges = outline(OUTLINE.map((p) => { v.copy(p).project(this._camera); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h]; }));
    const taken = round.map((i) => [...at[i], this._spots[i].size - 1, this._spots[i].size - 1]);
    for (const x of [29, w - 105, w - 67, w - 29]) taken.push([x, h - 29, 17, 17]); // the buttons at the bottom of the card
    if (this._station) { // the station also stays free of labels
      const xs = [], ys = [];
      for (const x of STATION.x) for (const y of STATION.y) for (const z of STATION.z) { v.set(x, y, z).project(this._camera); xs.push((v.x * 0.5 + 0.5) * w); ys.push((0.5 - v.y * 0.5) * h); }
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      taken.push([(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]);
    }
    const labels = this._spots.map((s, i) => i).filter((i) => this._spots[i].beside).sort((a, b) => this._spots[a].size - this._spots[b].size); // tyres first, close to their wheel
    labels.forEach((i) => {
      const s = this._spots[i];
      const loose = this._station && s === this._port, far = Math.hypot(s.at.x, s.at.z), half = s.size < 28 ? [29, 9] : [36, 20];
      const gap = (p, [x, y, nx, ny]) => (p[0] - x) * nx + (p[1] - y) * ny - half[0] * Math.abs(nx) - half[1] * Math.abs(ny);
      const way = [(s.at.x * Math.cos(azimuth) - s.at.z * Math.sin(azimuth)) / far, (s.at.x * Math.sin(azimuth) + s.at.z * Math.cos(azimuth)) / far];
      if (!loose && edges.every((e) => gap(at[i], e) < 0)) {
        const go = Math.min(...edges.map((e) => { const speed = way[0] * e[2] + way[1] * e[3]; return speed > 0.01 ? -gap(at[i], e) / speed : Infinity; }));
        if (go < Infinity) at[i] = [at[i][0] + way[0] * go, at[i][1] + way[1] * go];
      }
      const start = limit(s, at[i]);
      const free = (p) => (loose || edges.some((e) => gap(p, e) >= -0.5))
        && taken.every((t) => Math.abs(t[0] - p[0]) >= t[2] + half[0] || Math.abs(t[1] - p[1]) >= t[3] + half[1]);
      let place = free(start) ? start : null;
      for (let far = 5; !place && far < 260; far += 5) for (let k = 0; !place && k < 16; k++) {
        const p = [start[0] + Math.cos(k * Math.PI / 8) * far, start[1] + Math.sin(k * Math.PI / 8) * far], q = limit(s, p);
        if (p[0] === q[0] && p[1] === q[1] && free(p)) place = p;
      }
      at[i] = place || start;
      taken.push([...at[i], ...half]);
    });
    let gliding = false; // to a new place next to the car, while the car itself is followed at once
    this._spots.forEach((s, i) => {
      s.goal = at[i];
      const goal = [at[i][0] - from[i][0], at[i][1] - from[i][1]], off = s.off && this._placed === w ? s.off : goal, dx = goal[0] - off[0], dy = goal[1] - off[1];
      s.off = Math.hypot(dx, dy) < 0.5 ? goal : [off[0] + dx * 0.22, off[1] + dy * 0.22];
      if (s.off !== goal) gliding = true;
      at[i] = [from[i][0] + s.off[0], from[i][1] + s.off[1]];
    });
    this._placed = w;
    if (gliding) this._draw();
    const close = this._hold && this._step !== WINDOWS ? 0 : this._close;
    this._spots.forEach((s, i) => { s.holder.style.transform = `translate(${at[i][0].toFixed(1)}px, ${at[i][1].toFixed(1)}px)`; s.holder.style.visibility = hidden[i] || close > 0.6 ? 'hidden' : ''; s.holder.style.opacity = close > 0 ? Math.max(0, 1 - close / 0.6) : ''; }); // nothing in front of the windows
  }

  _screen(state, offline, time) { // everything on the touchscreen in the car
    const s = (...a) => this._state(...a), known = (x) => x != null && !['unknown', 'unavailable', ''].includes(x), t = (...a) => (known(s(...a)) ? this._text(...a) : '–');
    const { rolling, charging, frunk, trunk, port, sentry, low, heat, cable } = state, locked = known(s('lock', 'lock')) ? s('lock', 'lock') === 'locked' : null;
    const climate = this._entity('climate', 'climate'), media = this._entity('media_player', 'media_player'), unit = (name, or) => this._entity('sensor', name)?.attributes?.unit_of_measurement || or, whole = (name) => (known(s('sensor', name)) ? `${Math.round(parseFloat(s('sensor', name))).toLocaleString('en-GB')} ${unit(name, 'km')}` : '–');
    const power = parseFloat(s('sensor', 'charger_power')), kw = Math.round(parseFloat(s('sensor', 'power'))), target = climate?.attributes.temperature, volume = media?.attributes.volume_level;
    const plugged = { complete: 'Charging complete', stopped: 'Not charging', no_power: 'No power' }[s('sensor', 'charging')];
    const [title, detail] = offline ? ['Offline', 'Last known status'] : rolling ? [`${Math.round(Math.abs(parseFloat(s('sensor', 'speed'))) || 0)} ${this._step == null ? unit('speed', 'km/h') : 'km/h'}`, Number.isFinite(kw) ? `${kw} kW` : ''] : charging ? ['Charging', power > 0 ? `${power} kW` : '']
      : cable && plugged ? [plugged, 'Plugged in'] : [locked == null ? 'Unknown' : locked ? 'Locked' : 'Unlocked', sentry ? 'Sentry mode on' : s('sensor', 'shift_state') === 'p' ? 'Parked' : ''];
    const doors = Object.fromEntries(Object.entries(state).filter(([k]) => /_(door|window)$/.test(k)));
    return { ...doors, offline, time, title, detail, charging, frunk, trunk, port, locked, sentry, low, heat, gear: s('sensor', 'shift_state'), known: { frunk: known(s('cover', 'frunk')), trunk: known(s('cover', 'trunk')), port: known(s('cover', 'charge_port_door')) },
      level: Number(s('sensor', 'battery_level')) || 0, range: whole('battery_range'), percent: t('sensor', 'battery_level'),
      tyres: Object.fromEntries(Object.keys(this._tyres).map((corner) => [corner, t('sensor', `tire_pressure_${corner}`)])), inside: t('sensor', 'inside_temperature'), outside: t('sensor', 'outside_temperature'), odometer: whole('odometer'),
      climate: !offline && known(climate?.state) && climate.state !== 'off', target: target != null ? `${Number(target).toFixed(1)}°` : '–', volume: volume != null ? `${Math.round(volume * 100)}%` : '–', playing: !offline && media?.state === 'playing', song: media?.attributes.media_title || '', artist: media?.attributes.media_artist || '',
      trip: known(s('sensor', 'destination')) ? [s('sensor', 'destination'), t('sensor', 'distance_to_arrival')] : null };
  }

  _update() {
    const s = (...a) => this._state(...a), offline = s('binary_sensor', 'status') === 'off', b = this._buttons;
    const watch = [...Object.keys(this._hass.states).filter((e) => e.includes(`.${this._config.prefix}_`)), ...Object.values(this._config.entities || {})].map((e) => this._hass.states[e]);
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); // the clock on the touchscreen
    if (this._seen && time === this._time && watch.length === this._seen.length && watch.every((x, i) => x === this._seen[i])) return;
    this._seen = watch; this._time = time;

    this._root.querySelectorAll('[data-g]').forEach((g) => g.classList.toggle('on', g.dataset.g === s('sensor', 'shift_state')));
    const level = Number(s('sensor', 'battery_level')) || 0;
    this._root.querySelector('.range').innerHTML = `${this._text('sensor', 'battery_range')}<small>${this._text('sensor', 'battery_level')}</small>`;
    const bar = this._root.querySelector('.battery i');
    bar.style.width = `${level}%`; bar.style.background = level < 20 ? '#ef5350' : '#35b558';

    Object.values(b).forEach((x) => { x.disabled = offline; });
    const locked = s('lock', 'lock') === 'locked', unlocked = s('lock', 'lock') === 'unlocked', windows = s('cover', 'windows') === 'open';
    b.lock.firstElementChild.setAttribute('icon', locked ? 'mdi:lock' : unlocked ? 'mdi:lock-open-variant' : 'mdi:lock-question');
    b.lock.classList.toggle('red', unlocked && !offline);
    b.windows.classList.toggle('blue', windows && !offline);
    b.windows.title = windows ? 'Close windows' : 'Vent windows';
    const label = (el, name, state, color) => {
      const open = state === 'open', known = ['open', 'closed'].includes(state);
      el.innerHTML = `${known ? (open ? 'Open' : 'Closed') : 'Unknown'}<small>${name}</small>`;
      el.classList.toggle(color, open);
    };
    label(this._frunk, 'Frunk', s('cover', 'frunk'), 'red');
    this._frunk.classList.toggle('off', offline); // not a button, so it does not grey out by itself
    label(b.trunk, 'Trunk', s('cover', 'trunk'), 'red');
    label(b.port, 'Charge port', s('cover', 'charge_port_door'), 'green');
    if (s('cover', 'charge_port_door') !== 'closed') b.port.disabled = true;
    if (!['open', 'closed'].includes(s('cover', 'windows'))) b.windows.disabled = true;
    if (!['open', 'closed'].includes(s('cover', 'trunk'))) b.trunk.disabled = true;
    if (!['locked', 'unlocked'].includes(s('lock', 'lock'))) b.lock.disabled = true;
    for (const [corner, el] of Object.entries(this._tyres)) {
      const low = s('binary_sensor', `tire_pressure_warning_${corner}`) === 'on' && !offline; // the warning of the car itself
      el.textContent = `${low ? '⚠\uFE0E ' : ''}${this._text('sensor', `tire_pressure_${corner}`)}`; el.classList.toggle('low', low);
    }

    const on = (name) => s('binary_sensor', name) === 'on', state = { cable: on('charge_cable'), charging: ['charging', 'starting'].includes(s('sensor', 'charging')) };
    state.station = state.cable || state.charging;
    for (const side of ['driver', 'passenger']) for (const end of ['front', 'rear']) for (const part of ['door', 'window']) {
      state[`${side}_${end}_${part}`] = on(`${end}_${side}_${part}`);
    }
    state.frunk = s('cover', 'frunk') === 'open'; state.trunk = s('cover', 'trunk') === 'open'; state.port = s('cover', 'charge_port_door') === 'open';
    state.rolling = offline ? 0 : { d: 1, r: -1 }[s('sensor', 'shift_state')] || 0; // the wheels turn, backwards in reverse
    // The last speed Home Assistant got from the car. Without one the car stands still on the road and there is no number.
    const measured = parseFloat(s('sensor', 'speed')), unit = (this._step == null && this._entity('sensor', 'speed')?.attributes.unit_of_measurement) || 'km/h';
    state.speed = Number.isFinite(measured) ? Math.abs(measured) * ({ mph: 1.609344, 'm/s': 3.6 }[unit] || 1) : 0; // km/h
    const kw = Math.round(parseFloat(s('sensor', 'power'))); // below zero the battery charges by braking
    const power = Number.isFinite(kw) ? `<small class="power${kw < 0 ? ' back' : ''}">${kw} kW</small>` : '';
    this._root.querySelector('.speed').innerHTML = state.rolling && Number.isFinite(measured) ? `${Math.round(Math.abs(measured))} <small>${unit}</small>${power}` : '';
    state.person = on('user_present') && !offline;
    state.mirrors_in = s('lock', 'lock') === 'locked' && !['d', 'r', 'n'].includes(s('sensor', 'shift_state')) && !state.person; // parked and locked, with nobody in the car
    const warmth = (name) => (offline ? 0 : { low: 0.5, medium: 0.75, high: 1, on: 1 }[s('select', name)] || 0); // the warmer, the redder
    state.heat = { left: warmth('seat_heater_front_left'), right: warmth('seat_heater_front_right'), wheel: warmth('steering_wheel_heater'),
      rearLeft: warmth('seat_heater_rear_left'), rearCenter: warmth('seat_heater_rear_center'), rearRight: warmth('seat_heater_rear_right') };
    state.low = Object.fromEntries(Object.keys(this._tyres).map((corner) => [corner, !offline && on(`tire_pressure_warning_${corner}`) ? 1 : 0]));
    state.sentry = !offline && s('switch', 'sentry_mode') === 'on';
    state.demo = this._step != null; state.test = this._step === TEST; state.enter = this._step === ENTER; state.leave = this._step === LEAVING;
    if (this._step === WINDOWS && !this._opened) for (const k of Object.keys(state)) if (k.endsWith('_window')) state[k] = false; // they open when the camera is close
    if (this._step == null) { if (this._plugged !== undefined && this._plugged !== state.station) this._hold = null; this._plugged = state.station; } // the cable goes in or out of the real car: make room for the station again
    this._station = state.station;
    // With the charging station there, the label goes under the station, or it would cover it.
    this._port = this._spots.find((x) => x.holder.contains(b.port));
    this._port.at.set(...(state.station ? [1.68, -0.32, -2.0] : [1.5, 0.75, -2.0]));
    state.screen = this._screen(state, offline, time);
    this._shade = true; this._model?.setState(state);
    this._draw();
  }
}

if (!customElements.get('tesla-3d-card')) {
  customElements.define('tesla-3d-card', Tesla3dCard);
  (window.customCards = window.customCards || []).push({ type: 'tesla-3d-card', name: 'Tesla 3D card', description: 'Your Tesla in 3D, with its live status and controls', preview: false });
}
