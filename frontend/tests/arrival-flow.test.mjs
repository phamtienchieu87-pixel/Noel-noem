import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import * as THREE from 'three';
import { mountTreeExperience } from '../js/tree-app.js';
import { WishOrnamentLayer } from '../js/wish-ornaments.js';
import { createTownTreePicker } from '../js/town-tree-pick.js';
import { bindFlightControls } from '../js/flight-input.js';
import { apiBaseURL } from '../js/tree-client.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const settle = async predicate => { for (let i = 0; i < 100 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 5)); assert(predicate()); };

test('online deployment uses its HTTPS origin while separate local servers retain port 8000', () => {
  for (const [url, expected] of [
    ['https://winter.example/?tree=abc', 'https://winter.example/api'],
    ['http://localhost:8080/', 'http://localhost:8080/api'],
    ['http://localhost:5500/', 'http://localhost:8000/api'],
    ['http://192.168.1.10:5500/', 'http://192.168.1.10:8000/api'],
  ]) {
    const dom = new JSDOM(html, { url }); Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    assert.equal(apiBaseURL(), expected); dom.window.close();
  }
});

test('root opens the shared square, tree compose sends selected decoration and immediately builds its 3D ornament', async () => {
  const dom = new JSDOM(html, { url: 'http://localhost:5500/' }); const { window } = dom;
  const originalFetch = globalThis.fetch;
  Object.assign(globalThis, { window, document: window.document, history: window.history, localStorage: window.localStorage, FormData: window.FormData });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  localStorage.setItem('noel-device-state-v1', JSON.stringify({ slug: 'old-private-tree' }));
  const tree = { slug: 'christmas-town-square', owner_name: 'Quảng trường', theme: 'starlight',
    unlock_at: '2020-01-01T00:00:00Z', server_time: new Date().toISOString(), is_public: true,
    is_owner: false, is_unlocked: true, wish_count: 0, max_wishes: 500, wishes: [] };
  let posted; const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push(String(url));
    if (options.method === 'POST') {
      posted = JSON.parse(options.body); tree.wishes.push({ ...posted, id: 'wish-one', slot: 0, created_at: new Date().toISOString() }); tree.wish_count++;
      return { ok: true, json: async () => ({ wish_id: 'wish-one' }) };
    }
    return { ok: true, json: async () => structuredClone(tree) };
  };
  const layer = new WishOrnamentLayer({ treeGroup: new THREE.Group(), treeHeight: 5.3, baseY: .25 });
  const app = mountTreeExperience({ onTreeChange: data => layer.setTree(data) });
  try {
    await settle(() => app.tree);
    assert(requests[0].endsWith('/square-tree')); assert.equal(app.slug, tree.slug);
    app.setFlightMode('walk'); assert(!app.root.hidden);
    app.setSenderProfile({ name: 'Linh' }); await app.composeFromTree();
    const form = document.getElementById('decorate-form'); assert(document.getElementById('decorate-dialog').open);
    assert.equal(form.elements.sender_name.value, 'Linh'); assert(document.getElementById('wish-privacy-note').textContent.includes('công khai'));
    form.elements.message.value = '<b>Giáng sinh an lành!</b>'; form.elements.ornament_type.value = 'heart';
    form.dispatchEvent(new window.Event('submit', { cancelable: true }));
    await settle(() => layer.items.size === 1);
    assert.equal(posted.ornament_type, 'heart'); assert.equal(posted.sender_name, 'Linh'); assert(posted.client_nonce);
    assert(!document.getElementById('decorate-dialog').open); assert.equal(layer.items.size, 1);
    app.openLetters(); app.openWish('wish-one');
    const read = document.getElementById('read-wish-message');
    assert.equal(read.textContent, '<b>Giáng sinh an lành!</b>'); assert.equal(read.querySelector('b'), null);
    app.openDialog('town-help-dialog'); app.navigate('old-private-tree');
    await settle(() => requests.some(url => url.endsWith('/trees/old-private-tree')) && !app.loading && app.pending.size === 0);
  } finally { clearInterval(app.timer); clearTimeout(app.noticeTimer); dom.window.close(); globalThis.fetch = originalFetch; }
});

test('flight accepts diagonal analog input plus boost, and keyboard with panel closed', () => {
  const dom = new JSDOM(html);
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const state = { cameraMode: 'third', keys: { left: false, right: false, up: false, down: false, boost: false } };
  const input = bindFlightControls({ state, renderer: { domElement: document.createElement('canvas') } });
  const stick = document.getElementById('flight-joystick'), boost = document.getElementById('ctrl-boost');
  stick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 112, height: 112 });
  stick.setPointerCapture = boost.setPointerCapture = () => {};
  stick.hasPointerCapture = () => false;
  const press = (element, pointerId) => element.dispatchEvent(Object.assign(new window.Event('pointerdown'),
    { pointerId, button: 0, clientX: 70, clientY: 42 }));
  document.getElementById('flight-controls-toggle').click();
  press(stick, 1); press(boost, 2);
  assert(input.axes().turn < 0 && input.axes().climb > 0 && input.axes().climb < .7);
  assert(state.keys.boost);
  document.getElementById('flight-controls-toggle').click();
  assert.deepEqual(input.axes(), { turn: 0, climb: 0 }); assert(!state.keys.boost);
  for (const code of ['KeyA','KeyW','Space']) window.dispatchEvent(new window.KeyboardEvent('keydown', { code }));
  assert.deepEqual(input.axes(), { turn: 1, climb: 1 }); assert(state.keys.boost);
  dom.window.close();
});

test('walking can click the tree but dragging does not compose, and Santa click enters third person', () => {
  const dom = new JSDOM(html); Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const canvas = document.createElement('canvas'); canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
  const treeGroup = new THREE.Group(), camera = new THREE.PerspectiveCamera(54, 800 / 600, .1, 100);
  camera.position.set(0, 2.5, 9); camera.lookAt(0, 2.5, 0); camera.updateMatrixWorld();
  const picker = createTownTreePicker({ treeGroup, camera, canvas, treeHeight: 5.3, baseY: .25 });
  assert(picker(400, 300)); assert(!picker(0, 0));
  let picked = 0, mode;
  const santa = new THREE.Group(); const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  santa.add(mesh); santa.position.set(4, 3, 0); santa.updateMatrixWorld(true);
  const state = { cameraMode: 'free', santaEnabled: true, keys: {}, sleighPos: new THREE.Vector3(), autoReturnStart: new THREE.Vector3() };
  bindFlightControls({ state, camera, cameraRig: { setMode(value) { mode = value; } }, renderer: { domElement: canvas },
    container: canvas, santaEnsemble: santa, santaTrailSystem: new THREE.Group(), isInputBlocked: () => true,
    onScenePick: (x, y) => { if (!picker(x, y)) return false; picked++; return true; } });
  const pointer = (type, x, y) => {
    const event = new dom.window.Event(type, { bubbles: true }); Object.assign(event, { pointerId: 1, button: 0, clientX: x, clientY: y }); canvas.dispatchEvent(event);
  };
  pointer('pointerdown', 400, 300); pointer('pointerup', 400, 300); assert.equal(picked, 1);
  pointer('pointerdown', 410, 300); pointer('pointerup', 400, 300); assert.equal(picked, 1);
  const screen = santa.position.clone().project(camera); const x = (screen.x + 1) * 400, y = (1 - screen.y) * 300;
  pointer('pointerdown', x, y); pointer('pointerup', x, y); assert.equal(mode, 'third');
  const cameraPanel = document.getElementById('camera-panel'), drivingPanel = document.getElementById('reindeer-hud');
  assert(cameraPanel.hidden && drivingPanel.hidden, 'Flight starts with both drawers closed');
  document.getElementById('camera-picker-toggle').click(); assert(!cameraPanel.hidden && drivingPanel.hidden);
  document.querySelector('[data-camera-mode="first"]').click();
  assert.equal(mode, 'first'); assert(cameraPanel.hidden);
  document.getElementById('flight-controls-toggle').click(); assert(!drivingPanel.hidden && cameraPanel.hidden);
  document.getElementById('town-help-button').click(); assert(drivingPanel.hidden);
  dom.window.close();
});
