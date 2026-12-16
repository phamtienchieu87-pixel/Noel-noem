import * as THREE from 'three';

export function rotateView(camera, target, keys, dt, firstPerson = null) {
  const dx = Number(keys.has('KeyL')) - Number(keys.has('KeyJ'));
  const dy = Number(keys.has('KeyK')) - Number(keys.has('KeyI'));
  if (!dx && !dy) return;
  if (firstPerson) return firstPerson.rotateFirst(dx * dt * 320, dy * dt * 310);
  const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
  offset.theta -= dx * dt * 1.6;
  offset.phi = THREE.MathUtils.clamp(offset.phi - dy * dt * 1.24, .1, Math.PI * .88);
  camera.position.setFromSpherical(offset).add(target);
  camera.lookAt(target);
}

// Hai chế độ dùng chung vùng chết, biên độ và cách trả cần về giữa.
export function bindJoystick(element, enabled) {
  const knob = element.querySelector('.walk-stick__knob');
  const stick = { x: 0, y: 0, pointerId: null, reset };
  function reset() {
    if (stick.pointerId === null) return;
    const id = stick.pointerId;
    stick.pointerId = null;
    stick.x = stick.y = 0;
    element.classList.remove('is-dragging');
    knob.style.transform = '';
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
  }
  function move(event) {
    if (event.pointerId !== stick.pointerId) return;
    const rect = element.getBoundingClientRect(), radius = Math.min(rect.width, rect.height) * .3;
    if (!radius) return;
    const x = event.clientX - rect.left - rect.width / 2, y = event.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(x, y), clamped = Math.min(distance, radius);
    const strength = Math.max(0, (clamped / radius - .12) / .88);
    const nx = distance ? x / distance : 0, ny = distance ? y / distance : 0;
    knob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
    stick.x = nx * strength;
    stick.y = ny * strength;
  }
  element.addEventListener('pointerdown', event => {
    if (!enabled() || stick.pointerId !== null || event.button !== 0) return;
    event.preventDefault();
    stick.pointerId = event.pointerId;
    element.setPointerCapture(event.pointerId);
    element.classList.add('is-dragging');
    move(event);
  });
  element.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, event => {
    if (event.pointerId === stick.pointerId) reset();
  });
  return stick;
}
