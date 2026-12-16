import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import * as THREE from 'three';
import { townPlots, decorateTown, batchTownGeometry, canStandAt, townGroundHeight, TOWN_RADIUS, LAKE, PARK } from '../js/winter-town.js';
import { GiftDelivery, giftVelocity, giftCrossesChimney, GIFT_GRAVITY } from '../js/gift-delivery.js';
import { TownPlayer } from '../js/town-player.js';
import { createHumanoid, THROW_RELEASE } from '../js/humanoid.js';
import { SleighCameraRig } from '../js/sleigh-camera.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function townFixture() {
  const homes = townPlots().map((plot, index) => {
    const house = new THREE.Group(); house.position.set(plot.x, 0, plot.z);
    house.lookAt(0, 0, 0); house.scale.setScalar(1.45); house.updateMatrixWorld(true);
    return { ...plot, house, width: 3.5, depth: 3, height: 2.3, scale: 1.45,
      chimney: house.localToWorld(new THREE.Vector3(.8, 3.6 + index % 3, -.5)) };
  });
  return { homes, obstacles: [], radius: TOWN_RADIUS, lake: LAKE, park: PARK };
}

test('at least 100 separated homes leave room for a lake and park and preserve earlier home IDs', () => {
  const plots = townPlots(); assert(plots.length >= 100);
  assert.equal(new Set(plots.map(plot => plot.id)).size, plots.length);
  assert(plots.some(plot => plot.id === 'town-0-0') && plots.some(plot => plot.id === 'town-1-17'));
  for (const [i, plot] of plots.entries()) {
    assert(Math.hypot(plot.x, plot.z) < TOWN_RADIUS - 6);
    assert(Math.hypot(plot.x - LAKE.x, plot.z - LAKE.z) > 16.5);
    assert(Math.hypot(plot.x - PARK.x, plot.z - PARK.z) > 14.5);
    for (const other of plots.slice(i + 1)) assert(Math.hypot(plot.x - other.x, plot.z - other.z) > 10);
  }
});

test('every house has a decorated front tree; remote lamp posts add no point lights', () => {
  const { homes } = townFixture(); const group = new THREE.Group();
  const town = decorateTown({ group, homes, createLamp: () => {
    const lamp = new THREE.Group(); lamp.add(new THREE.PointLight()); return lamp;
  } });
  assert(homes.every(home => home.miniTree?.isVector3 && Number.isFinite(home.miniTree.length())));
  const pineTransforms = group.getObjectByName('town-needle-pines');
  for (let i = 0; i < pineTransforms.count; i++) {
    const transform = new THREE.Matrix4();
    pineTransforms.getMatrixAt(i, transform);
    const { x, z } = new THREE.Vector3().setFromMatrixPosition(transform);
    const angle = Math.atan2(x, z), radius = Math.hypot(x, z);
    const street = Math.round(angle / (Math.PI / 4)) * Math.PI / 4;
    assert(radius * Math.abs(Math.sin(angle - street)) > 2.8, 'Pine over a radial street');
    assert([21, 50, 83, 132, 162].every(r => Math.abs(radius - r) > 2.85), 'Pine over a boulevard');
    for (const home of homes) {
      const p = home.house.worldToLocal(new THREE.Vector3(x, 0, z));
      assert(Math.abs(p.x) * home.scale > 1.9 || p.z < 0 || p.z * home.scale > 10.7, 'Pine over a driveway');
    }
  }
  const instances = group.children.filter(object => object.isInstancedMesh);
  const trees = group.getObjectByName('town-needle-pines');
  assert(trees.isInstancedMesh && trees.count >= homes.length);
  assert(trees.geometry.attributes.position.count > 1000 && trees.material.alphaTest > 0);
  assert(instances.length < 10);
  let lights = 0; group.traverse(object => { if (object.isPointLight) lights++; });
  assert.equal(lights, 2); assert(town.obstacles.length > homes.length);
  assert(group.getObjectByName('moon-lake') && group.getObjectByName('christmas-park'));
  assert(canStandAt(new THREE.Vector3(LAKE.x + LAKE.rx + 2, 0, LAKE.z), town));
  assert(canStandAt(new THREE.Vector3(PARK.x, 0, PARK.z + 7), town));
});

test('walking collision respects rotated/scaled houses, the central tree and the town edge', () => {
  const town = townFixture(); assert(canStandAt(new THREE.Vector3(0, 0, 9), town));
  assert(!canStandAt(new THREE.Vector3(0, 0, 1), town));
  assert(!canStandAt(new THREE.Vector3(TOWN_RADIUS, 0, 0), town));
  for (const home of town.homes) {
    assert(!canStandAt(home.house.localToWorld(new THREE.Vector3(0, 0, 0)), town));
    assert(!canStandAt(home.house.localToWorld(new THREE.Vector3(0, 0, home.depth / 2 + .4)), town));
    assert(canStandAt(home.house.localToWorld(new THREE.Vector3(0, 0, home.depth / 2 + 2.5)), town));
  }
});

test('assisted ballistic throws reach high chimneys from the ground and low chimneys from flight', () => {
  for (const origin of [new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0, 12, 0)]) {
    for (const target of [new THREE.Vector3(13, 8, 0), new THREE.Vector3(2, 4, -4)]) {
      const velocity = giftVelocity(origin, target); let current = origin.clone(); let crossed = false;
      for (let i = 0; i < 600; i++) {
        const previous = current.clone(), dt = 1 / 120;
        current.addScaledVector(velocity, dt); current.y -= GIFT_GRAVITY * dt * dt / 2;
        velocity.y -= GIFT_GRAVITY * dt;
        if (giftCrossesChimney(previous, current, target, .01)) { crossed = true; break; }
      }
      assert(crossed, `Throw from ${origin.toArray()} must enter ${target.toArray()} while descending`);
    }
  }
  assert(!giftCrossesChimney(new THREE.Vector3(0, 3, 0), new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, 4, 0)));
});

test('gift delivery counts a chimney once, enforces cooldown and cleans missed parcels', () => {
  const scene = new THREE.Scene(), home = { id: 'one', chimney: new THREE.Vector3(10, 6, 0) };
  let deliveries = 0;
  const delivery = new GiftDelivery({ scene, homes: [home], delivered: ['missing'],
    onDeliver: () => deliveries++, onNotice: () => {} });
  const origin = new THREE.Vector3(0, 1.4, 0), direction = new THREE.Vector3(1, 0, 0);
  assert.equal(delivery.aim(origin, direction, true), home);
  assert(delivery.throw(origin, direction)); assert(!delivery.throw(origin, direction));
  for (let i = 0; i < 7; i++) delivery.update(.12);
  delivery.aim(origin, direction, true); delivery.throw(origin, direction);
  for (let i = 0; i < 120; i++) delivery.update(.12);
  assert.equal(deliveries, 1); assert.equal(delivery.delivered.size, 1);
  assert.equal(delivery.received.children.length, 1);
  assert.equal(delivery.projectiles.length, 0); assert.equal(delivery.effects.length, 0);
  assert.equal(delivery.aim(origin, direction, true), null);
  assert.equal(delivery.aim(origin, direction.clone().negate(), true), null);
  delivery.throw(origin, direction); for (let i = 0; i < 120; i++) delivery.update(.12);
  assert.equal(delivery.projectiles.length, 0);
});

function playerFixture(saved = null) {
  const dom = new JSDOM(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { url: 'http://localhost:5500/' });
  const { window } = dom;
  Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, FormData: window.FormData });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  if (saved !== null) localStorage.setItem('noel-town-player-v1', saved);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const controls = { target: new THREE.Vector3(), minDistance: 2.6, maxDistance: 110,
    enabled: true, autoRotate: true, enablePan: true, update() { camera.lookAt(this.target); } };
  const state = { cameraMode: 'free', sleighYaw: 0 };
  const flightControls = { releaseInput() {}, setMode(mode) { state.cameraMode = mode; player.onFlightMode(mode); } };
  const santaEnsemble = new THREE.Group(); santaEnsemble.position.set(0, 6.2, -9.5);
  const player = new TownPlayer({ scene, camera, controls, state, flightControls, santaEnsemble, town: townFixture(),
    treeExperience: { setFlightMode() {}, isDialogOpen: () => false } });
  const el = id => window.document.getElementById(id);
  const submit = role => {
    player.openCharacter(); const form = el('character-form');
    form.elements.name.value = 'Người khám phá'; form.elements.outfit.value = 'coat';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    if (role === 'santa') { flightControls.setMode('third'); el('town-walk').click(); }
  };
  return { player, dom, state, el, submit };
}

test('arrival opens a wardrobe without roles, requires an outfit, and returning visitors use saved clothes at the square', () => {
  const first = playerFixture(); first.player.startOnboarding();
  assert(first.el('character-dialog').open);
  assert(!first.el('character-form').elements.role);
  assert(first.el('character-close').hidden);
  const cancelled = new first.dom.window.Event('cancel', { cancelable: true });
  first.el('character-dialog').dispatchEvent(cancelled); assert(cancelled.defaultPrevented);
  const form = first.el('character-form');
  form.elements.name.value = 'Linh'; form.elements.outfit.value = 'parka'; form.elements.color.value = 'berry';
  form.dispatchEvent(new first.dom.window.Event('submit', { cancelable: true }));
  assert(first.player.walking); assert(!first.player.santa);
  assert.equal(first.player.profile.outfit, 'parka');
  assert(first.player.position.distanceTo(new THREE.Vector3(0, 0, 9)) < 1e-8);
  first.player.position.set(12, 0, 9); first.player.save();
  const saved = localStorage.getItem('noel-town-player-v1'); first.dom.window.close();
  const second = playerFixture(saved); second.player.startOnboarding();
  assert(second.player.walking); assert(!second.el('character-dialog').open);
  assert.equal(second.player.profile.outfit, 'parka'); assert.equal(second.player.profile.color, 'berry');
  assert(second.player.position.distanceTo(new THREE.Vector3(0, 0, 9)) < 1e-8);
  assert(second.player.camera.getWorldDirection(new THREE.Vector3()).z < -.9, 'Arrival must face the central tree');
  second.player.onFlightMode('third'); assert(second.player.santa);
  assert.equal(second.player.profile.role, 'villager');
  second.player.openCharacter(); second.el('character-form').dispatchEvent(new second.dom.window.Event('submit', { cancelable: true }));
  assert(!second.player.santa); second.dom.window.close();
});

test('character creation, camera-relative walking, role restrictions and saved position survive reload', () => {
  const first = playerFixture(); first.submit('santa');
  assert(first.player.walking); assert.equal(first.el('throw-gift').hidden, false);
  const start = first.player.position.clone(); first.player.keys.add('KeyW');
  for (let i = 0; i < 20; i++) first.player.update(.05, i * .05);
  assert(first.player.position.distanceTo(start) > 2);
  assert(canStandAt(first.player.position, first.player.town));
  first.dom.window.dispatchEvent(new first.dom.window.Event('blur'));
  assert.equal(first.player.keys.size, 0);
  first.player.save(); const saved = localStorage.getItem('noel-town-player-v1');
  first.player.exit(); assert.equal(first.el('town-hud').hidden, true); first.dom.window.close();
  const second = playerFixture(saved);
  assert.equal(second.player.profile.name, 'Người khám phá');
  assert(second.player.position.distanceTo(start) > 2);
  second.submit('elf'); assert.equal(second.el('throw-gift').hidden, true);
  second.player.throwGift(); assert.equal(second.player.delivery.projectiles.length, 0);
  second.player.ride(); assert.equal(second.state.cameraMode, 'third');
  assert.equal(second.player.walking, false); assert.equal(second.el('throw-gift').hidden, false);
  second.el('town-walk').click(); assert(second.player.walking);
  assert.equal(second.el('throw-gift').hidden, false);
  second.submit('villager'); assert.equal(second.el('throw-gift').hidden, true);
  second.player.exit(); second.dom.window.close();
});

test('round joystick supports analog diagonals, clamps speed and releases on cancel, blur and dialogs', () => {
  const fixture = playerFixture(); fixture.submit('villager');
  const { player, el, dom } = fixture, joystick = el('walk-joystick');
  joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 112, height: 112 });
  let captured = null;
  joystick.setPointerCapture = id => { captured = id; };
  joystick.hasPointerCapture = id => captured === id;
  joystick.releasePointerCapture = () => { captured = null; };
  const pointer = (type, x, y, id = 1) => {
    const event = new dom.window.Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { pointerId: id, clientX: x, clientY: y, button: 0 }); joystick.dispatchEvent(event);
  };
  pointer('pointerdown', 57, 56); assert.equal(Math.hypot(player.stick.x, player.stick.y), 0);
  pointer('pointermove', 72, 40);
  assert(player.stick.x > 0 && player.stick.y < 0 && Math.hypot(player.stick.x, player.stick.y) < 1);
  const start = player.position.clone(); player.update(.1, .1);
  const partialDistance = player.position.distanceTo(start);
  assert(partialDistance > .05 && partialDistance < .34);
  pointer('pointermove', 300, -300); assert(Math.abs(Math.hypot(player.stick.x, player.stick.y) - 1) < 1e-9);
  pointer('pointerdown', 0, 112, 2); assert.equal(player.stick.pointerId, 1);
  const previous = player.position.clone(); player.update(.1, .2);
  assert(Math.abs(player.position.distanceTo(previous) - .34) < 1e-6);
  pointer('pointerup', 0, 0, 2); assert.equal(player.stick.pointerId, 1);
  for (const release of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'dialog']) {
    player.releaseInput(); pointer('pointerdown', 56, 0);
    assert(Math.hypot(player.stick.x, player.stick.y) > .99);
    if (release === 'blur') dom.window.dispatchEvent(new dom.window.Event('blur'));
    else if (release === 'dialog') player.openCharacter();
    else pointer(release, 56, 0);
    assert.equal(player.stick.pointerId, null); assert.equal(Math.hypot(player.stick.x, player.stick.y), 0);
    assert.equal(el('walk-stick-knob').style.transform, ''); assert.equal(captured, null);
    const stopped = player.position.clone(); player.update(.1, .3);
    assert(player.position.equals(stopped));
  }
  dom.window.close();
});

test('jump lands once, crouching lowers the body and boarding cancels ground movement', () => {
  const { player, dom, state } = playerFixture(JSON.stringify({ profile: { name: 'An', role: 'villager' } }));
  player.startOnboarding();
  const key = (code, type = 'keydown') => dom.window.dispatchEvent(new dom.window.KeyboardEvent(type, { code }));
  key('Space');
  for (let i = 0; i < 7; i++) player.update(.05, i * .05);
  assert(player.avatar.group.position.y > .8);
  key('Space');
  for (let i = 0; i < 9; i++) player.update(.05, .4 + i * .05);
  assert.equal(player.avatar.group.position.y, 0);
  key('KeyC');
  for (let i = 0; i < 8; i++) player.update(.05, 1 + i * .05);
  assert(player.avatar.hips.position.y < .65);
  for (const limb of player.avatar.limbs) assert(Math.abs(limb.foot.getWorldPosition(new THREE.Vector3()).y - .09) < .025);
  key('KeyC', 'keyup');
  key('KeyE'); assert.equal(state.cameraMode, 'third');
  key('Space'); assert.equal(player.jumpVelocity, 0);
  key('KeyE'); assert(player.walking && player.santa);
  dom.window.close();
});

test('invalid saved data falls back to a safe spawn and cannot fabricate delivered houses', () => {
  for (const saved of ['{', '5', '[]', JSON.stringify({ position: [999, 0, 999], profile: { role: '__proto__' }, delivered: ['fake'] })]) {
    const fixture = playerFixture(saved);
    assert.equal(fixture.player.profile, null);
    assert(canStandAt(fixture.player.position, fixture.player.town));
    assert.equal(fixture.player.delivery.delivered.size, 0); fixture.dom.window.close();
  }
});

test('walking camera stops before a house wall instead of entering it', () => {
  const fixture = playerFixture(); fixture.submit('santa');
  const { player } = fixture;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 5, .5), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1, 3); wall.updateMatrixWorld(true);
  const house = new THREE.Group(); house.add(wall); house.updateMatrixWorld(true);
  player.town.homes = [{ house }];
  player.controls.target.set(0, 1, 0); player.camera.position.set(0, 1, 6);
  player.resolveCamera();
  assert(player.camera.position.z < 2.75 && player.camera.position.z > 2);
  player.exit(); fixture.dom.window.close();
});

test('lake shore blocks walking onto water while the pier and park pavilion have raised floors', () => {
  const town = townFixture();
  assert(!canStandAt(new THREE.Vector3(LAKE.x, 0, LAKE.z), town));
  const pier = new THREE.Vector3(LAKE.x + LAKE.rx - 1, 0, LAKE.z);
  assert(canStandAt(pier, town)); assert.equal(townGroundHeight(pier, town), .225);
  assert.equal(townGroundHeight(new THREE.Vector3(PARK.x, 0, PARK.z), town), .2);
});

test('static batching reduces draw meshes while keeping original house geometry raycastable', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const originals = townPlots().map(plot => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 3), material); mesh.position.set(plot.x, 2, plot.z);
    group.add(mesh); return mesh;
  });
  const batches = batchTownGeometry(group);
  assert(batches.children.length < originals.length / 3);
  assert(originals.every(mesh => !mesh.visible));
  const first = originals[0];
  const ray = new THREE.Raycaster(first.position.clone().add(new THREE.Vector3(0, 0, 5)), new THREE.Vector3(0, 0, -1));
  assert(ray.intersectObject(first).length > 0);
  for (const mesh of batches.children) for (const key of ['position', 'normal', 'uv']) {
    assert(mesh.geometry.attributes[key].array.every(Number.isFinite));
  }
});

test('adult character has articulated elbows and knees, and the gift follows the throwing hand', () => {
  const rig = createHumanoid({ role: 'santa' });
  assert(rig.limbs.every(limb => limb.knee.parent === limb.leg && limb.elbow.parent === limb.shoulder && limb.hand.parent === limb.elbow));
  rig.group.updateMatrixWorld(true); const restingHand = rig.throwSocket.getWorldPosition(new THREE.Vector3());
  rig.animate({ throwTime: .2 }); rig.group.updateMatrixWorld(true);
  assert(rig.heldGift.visible);
  assert(rig.throwSocket.getWorldPosition(new THREE.Vector3()).distanceTo(restingHand) > .2);
  rig.animate({ throwTime: THROW_RELEASE }); assert(!rig.heldGift.visible);
  rig.animate({ moving: true, stride: Math.PI / 2 });
  assert(rig.limbs.some(limb => limb.knee.rotation.x > .2));
  let lathedTorso = false; rig.torso.traverse(object => { if (object.geometry?.type === 'LatheGeometry') lathedTorso = true; });
  assert(lathedTorso);
});

test('throw winds up before release and spawns at the animated hand; opening character dialog cancels it', () => {
  const fixture = playerFixture(); fixture.submit('santa'); const { player } = fixture;
  player.throwGift(); assert(player.throwAnimation); assert.equal(player.delivery.projectiles.length, 0);
  for (let i = 0; i < 4; i++) player.update(.1, i * .1);
  assert.equal(player.delivery.projectiles.length, 0);
  player.update(.03, .43); assert.equal(player.delivery.projectiles.length, 1);
  const hand = player.avatar.throwSocket.getWorldPosition(new THREE.Vector3());
  assert(player.delivery.projectiles[0].parcel.position.distanceTo(hand) < 1);
  player.openCharacter(); assert.equal(player.throwAnimation, null);
  clearTimeout(player.noticeTimer); fixture.dom.window.close();
});

test('third person can look upward without going below the ground or accumulating a camera shift', () => {
  const dom = new JSDOM('<canvas></canvas>'); const canvas = dom.window.document.querySelector('canvas');
  const camera = new THREE.PerspectiveCamera(54, 1, .1, 400); camera.position.set(0, 3, 8);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = false;
  const ensemble = new THREE.Group(), eyeAnchor = new THREE.Object3D(), santaHead = new THREE.Group(); ensemble.add(eyeAnchor, santaHead);
  const rig = new SleighCameraRig(camera, controls, { ensemble, eyeAnchor, santaHead }); rig.setMode('third');
  camera.position.copy(controls.target).add(new THREE.Vector3(3, -5, 0)); rig.update();
  assert(camera.position.y >= .24 - 1e-9); assert(camera.getWorldDirection(new THREE.Vector3()).y > .7);
  const position = camera.position.clone(), target = controls.target.clone();
  for (let i = 0; i < 10; i++) rig.update();
  assert(camera.position.distanceTo(position) < 1e-8); assert(controls.target.distanceTo(target) < 1e-8);
  rig.setMode('free'); assert.equal(rig.orbitGround.lift, 0); controls.dispose(); dom.window.close();
});

test('landmark travel keeps character identity and delivery progress and uses safe raised ground', () => {
  const fixture = playerFixture(); fixture.submit('santa'); const { player } = fixture;
  player.delivery.delivered.add(player.town.homes[0].id);
  player.travelTo('lake');
  assert.equal(player.position.x, LAKE.x + LAKE.rx + 2); assert.equal(player.position.y, .225);
  assert(canStandAt(player.position, player.town));
  player.travelTo('park'); assert.equal(player.position.x, PARK.x); assert.equal(player.position.z, PARK.z + 7);
  assert.equal(player.profile.name, 'Người khám phá'); assert.equal(player.delivery.delivered.size, 1);
  player.travelTo('square'); assert(player.position.distanceTo(new THREE.Vector3(0, 0, 9)) < 1e-8);
  player.exit(); fixture.dom.window.close();
});
