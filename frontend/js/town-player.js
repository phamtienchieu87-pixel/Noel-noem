import * as THREE from 'three';
import { canStandAt, townGroundHeight } from './winter-town.js?v=valley-1';
import { GiftDelivery } from './gift-delivery.js?v=town-100';
import { createHumanoid, THROW_RELEASE, THROW_DURATION } from './humanoid.js?v=valley-1';
import { OutfitPreview } from './outfit-preview.js?v=valley-1';
import { undoGroundLift, applyGroundLift } from './camera-grounding.js?v=town-100';

import { bindJoystick, rotateView } from './virtual-joystick.js?v=valley-1';

const SAVE_KEY = 'noel-town-player-v1';
const ROLES = { santa: 'Ông già Noel', elf: 'Yêu tinh', villager: 'Cư dân' };
const COATS = { berry: 0x9e3345, forest: 0x385a47, blue: 0x455d7c };
const OUTFITS = ['coat', 'sweater', 'parka'];

export function createTownAvatar(profile) {
  const avatar = createHumanoid(profile);
  avatar.group.name = 'town-player';
  return avatar;
}

export class TownPlayer {
  constructor({ scene, camera, controls, state, flightControls, santaEnsemble, santaRig, town, treeExperience }) {
    Object.assign(this, { scene, camera, controls, state, flightControls, santaEnsemble, santaRig, town, treeExperience });
    this.walking = false; this.profile = null; this.avatar = null;
    this.position = new THREE.Vector3(0, 0, 9);
    this.cameraRay = new THREE.Raycaster();
    this.orbitGround = { lift: 0 }; this.throwAnimation = null;
    this.keys = new Set(); this.jumpHeight = 0; this.jumpVelocity = 0; this.crouch = 0; this.crouchId = null; this.lastSave = 0; this.stride = 0;
    this.saved = {}; this.view = null; this.targetName = '';
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.saved = saved;
    } catch { /* Vẫn chơi được khi trình duyệt không cho lưu dữ liệu. */ }
    if (this.saved.profile && Object.hasOwn(ROLES, this.saved.profile.role)) {
      this.profile = { name: String(this.saved.profile.name || 'Bạn ghé chơi').slice(0, 24), role: 'villager',
        outfit: OUTFITS.includes(this.saved.profile.outfit) ? this.saved.profile.outfit : 'coat',
        color: Object.hasOwn(COATS, this.saved.profile.color) ? this.saved.profile.color : 'forest' };
    }
    if (Array.isArray(this.saved.position) && this.saved.position.length === 3 && this.saved.position.every(Number.isFinite)) {
      const point = new THREE.Vector3(...this.saved.position); point.y = 0;
      if (canStandAt(point, town)) this.position.copy(point);
    }
    this.delivery = new GiftDelivery({ scene, homes: town.homes,
      delivered: Array.isArray(this.saved.delivered) ? this.saved.delivered : [],
      onDeliver: (home, delivered) => {
        this.saved.delivered = delivered; this.save(); this.updateScore();
        this.notice(`Đã giao quà nhà ${town.homes.indexOf(home) + 1}! ${delivered.length}/${town.homes.length} nhà.`);
      }, onNotice: message => this.notice(message) });
    this.bindUI(); this.updateScore();
  }
  el(id) { return document.getElementById(id); }
  get active() { return this.walking || this.state.cameraMode !== 'free'; }
  get santa() { return this.state.cameraMode !== 'free' || this.santaForm === true; }
  startOnboarding() {
    this.position.set(0, 0, 9);
    this.treeExperience.enableTownFlow?.();
    this.el('town-help-button').hidden = false;
    if (this.profile) { this.treeExperience.setSenderProfile?.(this.profile); this.enterWalk(); }
    else this.openCharacter();
  }
  isDialogOpen() { return this.el('character-dialog').open; }
  save() {
    this.saved = { profile: this.profile, position: this.position.toArray(), delivered: [...this.delivery.delivered] };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.saved)); } catch { /* Giữ tiến độ trong phiên hiện tại. */ }
  }
  notice(message) {
    this.el('town-feedback').textContent = message;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => { this.el('town-feedback').textContent = ''; }, 5000);
  }
  updateScore() {
    const score = `${this.delivery.delivered.size}/${this.town.homes.length}`;
    this.el('gift-score').textContent = score; this.el('flight-gift-score').textContent = score;
  }
  releaseInput() {
    this.keys.clear();
    this.stick.reset();
    this.crouchId = null;
    this.el('walk-crouch').classList.remove('is-pressed');
  }
  get crouching() { return this.keys.has('KeyC') || this.crouchId !== null; }
  jump() {
    if (this.walking && !this.isDialogOpen() && !this.treeExperience.isDialogOpen()
      && !this.jumpHeight && !this.jumpVelocity && !this.crouching) this.jumpVelocity = 5.2;
  }
  bindUI() {
    this.el('town-play-button').addEventListener('click', () => {
      if (!this.profile) return this.openCharacter();
      this.position.set(0, 0, 9); this.enterWalk();
    });
    this.el('town-edit-character').addEventListener('click', () => this.openCharacter());
    this.el('character-close').addEventListener('click', () => {
      if (this.profile) this.el('character-dialog').close();
    });
    this.el('character-dialog').addEventListener('cancel', event => { if (!this.profile) event.preventDefault(); });
    this.el('character-dialog').addEventListener('close', () => this.outfitPreview?.stop());
    this.el('character-form').addEventListener('input', () => this.updateOutfitPreview());
    this.el('town-help-button').addEventListener('click', () => {
      this.releaseInput(); this.flightControls.releaseInput(); this.el('town-help-dialog').showModal();
    });
    this.el('character-form').addEventListener('submit', event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      this.profile = { name: String(values.get('name')).trim().slice(0, 24) || 'Bạn ghé chơi',
        role: 'villager', outfit: OUTFITS.includes(values.get('outfit')) ? values.get('outfit') : 'coat',
        color: Object.hasOwn(COATS, values.get('color')) ? values.get('color') : 'forest' };
      this.santaForm = false;
      this.el('character-dialog').close(); this.outfitPreview?.stop();
      if (!this.walking && this.state.cameraMode === 'free') this.position.set(0, 0, 9);
      this.treeExperience.setSenderProfile?.(this.profile);
      this.createAvatar(); this.enterWalk(); this.save();
    });
    this.el('town-exit').addEventListener('click', () => this.exit());
    for (const [id, destination] of Object.entries({ 'visit-square': 'square', 'visit-lake': 'lake', 'visit-park': 'park' })) {
      this.el(id).addEventListener('click', () => this.travelTo(destination));
    }
    this.el('town-ride').addEventListener('click', () => this.ride());
    this.el('town-walk').addEventListener('click', () => {
      if (!this.profile) return this.openCharacter();
      this.enterWalk();
    });
    this.el('throw-gift').addEventListener('click', () => this.throwGift());
    const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyI', 'KeyJ', 'KeyK', 'KeyL'];
    window.addEventListener('keydown', event => {
      if (!this.active || this.isDialogOpen() || this.treeExperience.isDialogOpen()
        || event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'KeyE' && this.profile) {
        event.preventDefault();
        if (!event.repeat) {
          if (!this.walking) this.enterWalk();
          else if (this.santa) this.ride();
          else this.flightControls.setMode('third');
        }
      } else if (this.walking && event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) this.jump();
      } else if (event.code === 'KeyF' && this.santa) {
        event.preventDefault(); if (!event.repeat) this.throwGift();
      } else if (this.walking && event.code === 'Escape') {
        event.preventDefault(); this.exit();
      } else if (this.walking && movement.includes(event.code)) {
        event.preventDefault(); this.keys.add(event.code);
      }
    });
    window.addEventListener('keyup', event => { this.keys.delete(event.code); });
    window.addEventListener('blur', () => { this.releaseInput(); this.save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.releaseInput(); this.save(); } });
    const canMove = () => this.walking && !this.isDialogOpen() && !this.treeExperience.isDialogOpen();
    this.stick = bindJoystick(this.el('walk-joystick'), canMove);
    this.el('walk-jump').addEventListener('click', () => this.jump());
    const crouch = this.el('walk-crouch');
    crouch.addEventListener('pointerdown', event => {
      if (!canMove() || event.button !== 0 || this.crouchId !== null) return;
      event.preventDefault();
      this.crouchId = event.pointerId;
      crouch.setPointerCapture(event.pointerId);
      crouch.classList.add('is-pressed');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) crouch.addEventListener(type, event => {
      if (this.crouchId !== event.pointerId) return;
      this.crouchId = null;
      crouch.classList.remove('is-pressed');
    });
  }
  openCharacter() {
    this.throwAnimation = null;
    this.releaseInput(); this.flightControls.releaseInput();
    for (const dialog of document.querySelectorAll('.tree-dialog[open]')) dialog.close();
    const form = this.el('character-form');
    form.elements.name.value = this.profile?.name || '';
    form.elements.outfit.value = this.profile?.outfit || 'coat';
    form.elements.color.value = this.profile?.color || 'forest';
    this.el('character-close').hidden = !this.profile;
    this.el('character-dialog').showModal();
    this.updateOutfitPreview();
  }
  updateOutfitPreview() {
    const form = this.el('character-form');
    this.outfitPreview ||= new OutfitPreview(this.el('outfit-preview'));
    this.outfitPreview.show({ role: 'villager', outfit: form.elements.outfit.value, color: form.elements.color.value });
  }
  createAvatar() {
    if (this.avatar) {
      this.scene.remove(this.avatar.group);
      const geometries = new Set(), materials = new Set();
      this.avatar.group.traverse(object => { if (object.isMesh) { geometries.add(object.geometry); materials.add(object.material); } });
      geometries.forEach(geometry => geometry.dispose()); materials.forEach(material => material.dispose());
    }
    this.avatar = createTownAvatar(this.santaForm ? { ...this.profile, role: 'santa' } : this.profile); this.avatar.group.position.copy(this.position);
    this.scene.add(this.avatar.group);
  }
  enterWalk() {
    if (this.state.cameraMode !== 'free') {
      const landing = this.santaEnsemble.position.clone().setY(0);
      for (let i = 0; i < 24; i++) {
        const candidate = landing.clone().add(new THREE.Vector3(Math.sin(i * 2.4) * i * .4, 0, Math.cos(i * 2.4) * i * .4));
        if (canStandAt(candidate, this.town)) { this.position.copy(candidate); break; }
      }
      this.flightControls.setMode('free');
    }
    if (!this.walking) {
      this.view = { position: this.camera.position.clone(), target: this.controls.target.clone(),
        minDistance: this.controls.minDistance, maxDistance: this.controls.maxDistance,
        autoRotate: this.controls.autoRotate, enablePan: this.controls.enablePan,
        minPolarAngle: this.controls.minPolarAngle, maxPolarAngle: this.controls.maxPolarAngle };
    }
    if (!this.avatar) this.createAvatar();
    this.jumpHeight = this.jumpVelocity = this.crouch = 0;
    this.walking = true; this.avatar.group.visible = true; this.releaseInput();
    this.position.y = townGroundHeight(this.position, this.town);
    this.avatar.group.position.copy(this.position);
    const { controls, camera } = this;
    // Xóa quán tính của góc cũ trước khi đặt camera theo nhân vật.
    const damping = controls.enableDamping; controls.enableDamping = false; controls.autoRotate = false; controls.update(); controls.enableDamping = damping;
    controls.enabled = true; controls.enablePan = false; controls.minDistance = 2.3; controls.maxDistance = 14;
    controls.minPolarAngle = .1; controls.maxPolarAngle = Math.PI * .88;
    this.orbitGround.lift = 0;
    controls.target.copy(this.position).add(new THREE.Vector3(0, 1.65, 0));
    const behind = this.position.clone().setY(0).normalize();
    if (!behind.lengthSq()) behind.set(0, 0, 1);
    camera.position.copy(this.position).addScaledVector(behind, 7.6).add(new THREE.Vector3(0, 2.6, 0));
    this.avatar.group.rotation.y = Math.atan2(-behind.x, -behind.z);
    controls.update(); applyGroundLift(camera, controls, this.orbitGround); this.resolveCamera();
    this.treeExperience.setFlightMode('walk'); this.syncUI(); this.save();
  }
  leaveWalk() {
    if (!this.walking) return;
    this.throwAnimation = null;
    undoGroundLift(this.camera, this.controls, this.orbitGround);
    this.walking = false; this.releaseInput(); this.avatar.group.visible = false;
    if (this.view) {
      this.camera.position.copy(this.view.position); this.controls.target.copy(this.view.target);
      for (const key of ['minDistance', 'maxDistance', 'autoRotate', 'enablePan', 'minPolarAngle', 'maxPolarAngle']) this.controls[key] = this.view[key];
      this.controls.update();
    }
    this.save();
  }
  exit() {
    this.leaveWalk(); this.flightControls.setMode('free'); this.treeExperience.setFlightMode('free'); this.syncUI();
  }
  ride() {
    this.leaveWalk();
    // Cất cánh ngay tại vị trí đang đi bộ.
    this.santaEnsemble.position.copy(this.position).setY(10);
    this.santaEnsemble.rotation.set(0, -Math.PI / 2, 0);
    this.flightControls.setMode('third'); this.syncUI();
  }
  onFlightMode(mode) {
    if (mode !== 'free') {
      this.leaveWalk(); this.santaForm = true;
      if (this.profile) { this.createAvatar(); this.avatar.group.visible = false; }
    }
    this.syncUI();
  }
  travelTo(destination) {
    if (!this.walking || this.isDialogOpen()) return;
    const lake = this.town.lake, park = this.town.park;
    const spots = { square: { point: new THREE.Vector3(0, 0, 9), look: new THREE.Vector3(0, 0, 0) },
      lake: { point: new THREE.Vector3(lake.x + lake.rx + 2, 0, lake.z), look: new THREE.Vector3(lake.x, 0, lake.z) },
      park: { point: new THREE.Vector3(park.x, 0, park.z + 7), look: new THREE.Vector3(park.x, 0, park.z) } };
    const spot = spots[destination];
    if (!spot || !canStandAt(spot.point, this.town)) return;
    this.throwAnimation = null; this.releaseInput(); this.position.copy(spot.point); this.enterWalk();
    const behind = spot.point.clone().sub(spot.look).normalize();
    this.camera.position.copy(this.position).addScaledVector(behind, 7.6).add(new THREE.Vector3(0, 2.6, 0));
    this.avatar.group.rotation.y = Math.atan2(-behind.x, -behind.z);
    this.controls.update(); this.resolveCamera(); this.save();
  }
  syncUI() {
    this.el('town-hud').hidden = !this.active;
    this.el('town-destinations').hidden = !this.walking;
    this.el('town-hud').dataset.flight = String(!this.walking);
    this.el('walk-pad').hidden = !this.walking;
    this.el('town-ride').hidden = !this.walking || !this.santa;
    this.el('town-walk').hidden = this.walking;
    this.el('town-edit-character').hidden = false;
    this.el('throw-gift').hidden = !this.santa;
    this.el('town-exit').hidden = !this.walking;
    this.el('town-player-label').textContent = this.walking ? `${this.profile?.name || 'Bạn ghé chơi'}${this.santa ? ' · Ông già Noel' : ''}` : 'Ông già Noel · Đang bay';
    this.el('town-controls-hint').textContent = '';
    this.el('town-hud').dataset.santa = String(this.santa);
  }
  throwGift() {
    if (!this.active || !this.santa || this.isDialogOpen() || this.treeExperience.isDialogOpen()) return;
    if (this.throwAnimation || this.delivery.cooldown > 0) return;
    const { origin, direction } = this.throwFrame();
    this.delivery.aim(origin, direction, true, !this.walking);
    this.throwAnimation = { time: 0, target: this.delivery.target, direction: direction.clone(),
      walking: this.walking, released: false };
    if (this.walking) {
      const facing = this.delivery.target ? this.delivery.target.chimney.clone().sub(this.position) : direction;
      this.avatar.group.rotation.y = Math.atan2(facing.x, facing.z);
    }
  }
  throwFrame() {
    const direction = new THREE.Vector3();
    let origin;
    if (this.walking) {
      this.camera.getWorldDirection(direction); direction.y = 0; direction.normalize();
      origin = this.avatar?.throwSocket.getWorldPosition(new THREE.Vector3())
        || this.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    } else {
      direction.set(Math.cos(this.state.sleighYaw), 0, -Math.sin(this.state.sleighYaw));
      origin = this.santaRig?.throwSocket.getWorldPosition(new THREE.Vector3())
        || this.santaEnsemble.localToWorld(new THREE.Vector3(.3, 1.3, .45));
    }
    return { origin, direction };
  }
  resolveCamera() {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    this.cameraRay.set(this.controls.target, offset.normalize());
    this.cameraRay.far = distance;
    const hit = this.cameraRay.intersectObjects(this.town.homes.map(home => home.house), true)[0];
    if (hit) this.camera.position.copy(this.controls.target).addScaledVector(offset, Math.max(.35, hit.distance - .25));
    this.avatar.group.visible = this.camera.position.distanceTo(this.controls.target) > 1.05;
  }
  update(delta, elapsed) {
    const paused = this.isDialogOpen() || this.treeExperience.isDialogOpen();
    if (paused) this.releaseInput();
    if (this.throwAnimation && (!this.active || this.throwAnimation.walking !== this.walking)) this.throwAnimation = null;
    if (this.throwAnimation && !paused) this.throwAnimation.time += delta;
    if (this.walking) {
      undoGroundLift(this.camera, this.controls, this.orbitGround);
      rotateView(this.camera, this.controls.target, this.keys, delta);
      const held = code => this.keys.has(code);
      const dt = paused ? 0 : delta;
      if (this.jumpVelocity || this.jumpHeight) {
        this.jumpHeight = Math.max(0, this.jumpHeight + (this.jumpVelocity - 7 * dt) * dt);
        this.jumpVelocity = this.jumpHeight ? this.jumpVelocity - 14 * dt : 0;
      }
      const low = this.crouching && !this.jumpHeight;
      this.crouch = THREE.MathUtils.damp(this.crouch, low ? 1 : 0, 14, dt);
      const forwardInput = Number(held('KeyW') || held('ArrowUp')) - Number(held('KeyS') || held('ArrowDown')) - this.stick.y;
      const sideInput = Number(held('KeyD') || held('ArrowRight')) - Number(held('KeyA') || held('ArrowLeft')) + this.stick.x;
      const forward = new THREE.Vector3(); this.camera.getWorldDirection(forward); forward.y = 0; forward.normalize();
      const right = forward.clone().cross(new THREE.Vector3(0, 1, 0));
      const direction = forward.multiplyScalar(forwardInput).addScaledVector(right, sideInput);
      const running = !low && (held('ShiftLeft') || held('ShiftRight'));
      const speed = (low ? 1.45 : running ? 6 : 3.4) * (this.throwAnimation ? .22 : 1);
      direction.clampLength(0, 1);
      const previous = this.position.clone();
      for (const axis of ['x', 'z']) {
        const next = this.position.clone(); next[axis] += direction[axis] * speed * delta;
        if (canStandAt(next, this.town)) this.position.copy(next);
      }
      const moving = this.position.distanceToSquared(previous) > 1e-8;
      this.position.y = townGroundHeight(this.position, this.town);
      if (moving) {
        if (!this.throwAnimation) {
          const facing = this.avatar.group.rotation;
          const turn = Math.atan2(direction.x, direction.z) - facing.y;
          facing.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-16 * delta));
        }
        this.stride += this.position.distanceTo(previous) * (running ? 2.5 : low ? 5 : 3.6);
      }
      this.avatar.group.position.copy(this.position);
      this.avatar.group.position.y += this.jumpHeight;
      this.avatar.animate({ stride: this.stride, moving, running, elapsed,
        crouch: this.crouch, air: Math.min(1, this.jumpHeight * 1.5),
        throwTime: this.throwAnimation?.walking ? this.throwAnimation.time : null });
      const target = this.position.clone().add(new THREE.Vector3(0, 1.65 + this.jumpHeight * .35 - this.crouch * .27, 0));
      this.camera.position.add(target.clone().sub(this.controls.target));
      this.controls.target.copy(target); this.controls.update(delta);
      applyGroundLift(this.camera, this.controls, this.orbitGround);
      this.resolveCamera();
      if (elapsed - this.lastSave > 2) { this.save(); this.lastSave = elapsed; }
    }
    this.santaRig?.animate({ elapsed, throwTime: this.throwAnimation && !this.throwAnimation.walking ? this.throwAnimation.time : null });
    if (this.throwAnimation && !this.throwAnimation.released && this.throwAnimation.time >= THROW_RELEASE) {
      const animation = this.throwAnimation;
      const frame = this.throwFrame();
      this.delivery.target = animation.target && !this.delivery.delivered.has(animation.target.id) ? animation.target : null;
      this.delivery.throw(frame.origin, animation.direction); animation.released = true;
    }
    if (this.throwAnimation?.time >= THROW_DURATION) this.throwAnimation = null;
    this.delivery.update(delta);
    const frame = this.throwFrame();
    const target = this.delivery.aim(frame.origin, frame.direction, this.active && this.santa && !paused, !this.walking);
    const text = !this.santa ? '' : target
      ? `Nhà ${this.town.homes.indexOf(target) + 1} · Trong tầm`
      : this.delivery.delivered.size === this.town.homes.length ? 'Cả thị trấn đã nhận quà!' : '';
    if (text !== this.targetName) { this.el('gift-target').textContent = text; this.targetName = text; }
    this.el('throw-gift').disabled = this.delivery.cooldown > 0 || Boolean(this.throwAnimation);
  }
}
