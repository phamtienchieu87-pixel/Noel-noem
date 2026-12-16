import * as THREE from 'three';

import { bindJoystick, rotateView } from './virtual-joystick.js?v=valley-1';

export function bindFlightControls({ state, cameraRig, camera, renderer,
  container, santaEnsemble, santaTrailSystem, onScenePick = () => false,
  onSceneHover = () => false, onModeChange = () => {}, isInterfaceOpen = () => false,
  isInputBlocked = () => false, beforeModeChange = () => {} }) {
  const cameraPanel = document.getElementById('camera-panel');
  const cameraToggle = document.getElementById('camera-picker-toggle');
  const controlsToggle = document.getElementById('flight-controls-toggle');
  const modeButtons = [...document.querySelectorAll('[data-camera-mode]')];
  const hud = document.getElementById('reindeer-hud');
  const canvas = renderer.domElement;
  const codes = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'boost',
  };
  const heldCodes = new Set();
  const stick = bindJoystick(document.getElementById('flight-joystick'), () =>
    !hud.hidden && state.cameraMode !== 'free' && !isInterfaceOpen() && !isInputBlocked());
  const boost = document.getElementById('ctrl-boost');
  const boosters = new Set();
  function axes() {
    const keys = state.keys;
    return {
      turn: THREE.MathUtils.clamp(Number(keys.left) - Number(keys.right) - stick.x, -1, 1),
      climb: THREE.MathUtils.clamp(Number(keys.up) - Number(keys.down) - stick.y, -1, 1),
    };
  }
  function look(dt) {
    if (state.cameraMode !== 'free' && !isInterfaceOpen()) {
      rotateView(camera, cameraRig.controls.target, heldCodes, dt, state.cameraMode === 'first' ? cameraRig : null);
    }
  }
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDown = null;
  let lookPointer = null;

  function syncKeys() {
    for (const key of Object.keys(state.keys)) {
      state.keys[key] = [...heldCodes].some((code) => codes[code] === key)
        || (key === 'boost' && boosters.size > 0);
    }
    boost.classList.toggle('is-pressed', Boolean(state.keys.boost));
  }
  function releaseInput() {
    heldCodes.clear();
    boosters.clear();
    stick.reset();
    lookPointer = null;
    pointerDown = null;
    syncKeys();
  }
  function updateUI() {
    const mode = state.cameraMode;
    for (const button of modeButtons) {
      const active = button.dataset.cameraMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    const hideFlightUI = mode === 'free';

    cameraToggle.hidden = hideFlightUI;
    controlsToggle.hidden = hideFlightUI;
    cameraToggle.textContent = mode === 'first' ? 'Góc nhìn 1' : 'Góc nhìn 3';
    closePopups();
  }
  function closePopups() {
    cameraPanel.hidden = true; hud.hidden = true;
    cameraToggle.setAttribute('aria-expanded', 'false');
    controlsToggle.setAttribute('aria-expanded', 'false');
    releaseInput();
  }
  for (const [button, panel] of [[cameraToggle, cameraPanel], [controlsToggle, hud]]) {
    button.addEventListener('click', () => {
      const open = panel.hidden; closePopups();
      if (state.cameraMode === 'free') return;
      panel.hidden = !open; button.setAttribute('aria-expanded', String(open));
    });
  }
  document.getElementById('town-help-button').addEventListener('click', closePopups);
  document.addEventListener('pointerdown', event => {
    if ((!cameraPanel.hidden || !hud.hidden)
      && !event.target.closest?.('#camera-panel, #reindeer-hud, #camera-picker-toggle, #flight-controls-toggle')) closePopups();
  });
  function setMode(mode) {
    if (!['free', 'first', 'third'].includes(mode) || mode === state.cameraMode) return;
    beforeModeChange(mode);
    if (state.cameraMode === 'free') {
      state.sleighPos.copy(santaEnsemble.position);
      state.sleighYaw = santaEnsemble.rotation.y;
      state.sleighPitch = santaEnsemble.rotation.z;
      state.sleighRoll = santaEnsemble.rotation.x;
    }
    if (mode === 'free') {
      state.autoReturnStart.copy(santaEnsemble.position);
      state.autoReturnT = 0;
    } else {
      state.santaEnabled = true;
      santaEnsemble.visible = true;
      santaTrailSystem.visible = true;
    }
    releaseInput();
    state.cameraMode = mode;
    cameraRig.setMode(mode);
    updateUI();
    onModeChange(mode);
  }

  for (const button of modeButtons) {
    button.addEventListener('click', () => { closePopups(); setMode(button.dataset.cameraMode); });
  }
  document.getElementById('ctrl-center-look').addEventListener('click', () => {
    cameraRig.resetLook();
    cameraRig.update();
    closePopups();
  });
  window.addEventListener('keydown', (event) => {
    if (isInterfaceOpen() || isInputBlocked() || state.cameraMode === 'free') return;
    if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (event.code === 'Escape' && (!cameraPanel.hidden || !hud.hidden)) {
      event.preventDefault(); closePopups(); return;
    }
    const shortcut = { Digit0: 'free', Digit1: 'first', Digit3: 'third', Escape: 'free' }[event.code];
    if (shortcut) {
      event.preventDefault();
      if (!event.repeat) setMode(shortcut);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!codes[event.code] && !['KeyI', 'KeyJ', 'KeyK', 'KeyL'].includes(event.code)) return;
    event.preventDefault();
    heldCodes.add(event.code);
    syncKeys();
  });
  window.addEventListener('keyup', (event) => {
    if (!heldCodes.delete(event.code)) return;
    event.preventDefault();
    syncKeys();
  });
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseInput();
  });

  boost.addEventListener('pointerdown', event => {
    if (hud.hidden || state.cameraMode === 'free' || event.button !== 0 || isInterfaceOpen()) return;
    event.preventDefault();
    boosters.add(event.pointerId);
    boost.setPointerCapture(event.pointerId);
    syncKeys();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) boost.addEventListener(type, event => {
    boosters.delete(event.pointerId);
    syncKeys();
  });

  function overSanta(x, y) {
    if (!state.santaEnabled) return false;
    const rect = canvas.getBoundingClientRect();
    pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(santaEnsemble.children, true).length > 0;
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (isInterfaceOpen()) return;
    if (event.isPrimary === false || event.button !== 0) return;
    pointerDown = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (state.cameraMode === 'first') {
      lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (lookPointer?.id === event.pointerId && state.cameraMode === 'first') {
      cameraRig.rotateFirst(event.clientX - lookPointer.x, event.clientY - lookPointer.y);
      lookPointer.x = event.clientX;
      lookPointer.y = event.clientY;
    }
    if (isInterfaceOpen()) return;
    container.style.cursor = lookPointer ? 'grabbing'
      : state.cameraMode === 'free' && (onSceneHover(event.clientX, event.clientY)
        || overSanta(event.clientX, event.clientY)) ? 'pointer' : 'grab';
  });
  const endLook = (event) => {
    const clicked = event.type === 'pointerup' && pointerDown?.id === event.pointerId
      && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) < 6;
    if (lookPointer?.id === event.pointerId) lookPointer = null;
    if (pointerDown?.id === event.pointerId) pointerDown = null;
    if (clicked && state.cameraMode === 'free' && !isInterfaceOpen()) {
      if (overSanta(event.clientX, event.clientY)) { setMode('third'); return; }
      onScenePick(event.clientX, event.clientY);
    }
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('lostpointercapture', endLook);
  updateUI();
  return { setMode, releaseInput, axes, look };
}
