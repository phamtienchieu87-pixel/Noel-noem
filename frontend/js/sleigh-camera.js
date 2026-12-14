import * as THREE from 'three';
import { undoGroundLift, applyGroundLift } from './camera-grounding.js?v=town-100';

export class SleighCameraRig {
  constructor(camera, controls, { ensemble, eyeAnchor, santaHead }) {
    this.camera = camera;
    this.controls = controls;
    this.ensemble = ensemble;
    this.eyeAnchor = eyeAnchor;
    this.santaHead = santaHead;
    this.mode = 'free';
    this.headYaw = 0;
    this.headPitch = -0.08;
    this.target = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.rotation = new THREE.Quaternion();
    this.freeView = null;
    this.orbitGround = { lift: 0 };
  }

  setMode(mode) {
    if (!['free', 'first', 'third'].includes(mode) || mode === this.mode) return;
    const { camera, controls } = this;
    undoGroundLift(camera, controls, this.orbitGround);
    if (this.mode === 'free') {
      this.freeView = {
        position: camera.position.clone(), target: controls.target.clone(),
        fov: camera.fov, near: camera.near,
        minDistance: controls.minDistance, maxDistance: controls.maxDistance,
        minPolarAngle: controls.minPolarAngle, maxPolarAngle: controls.maxPolarAngle,
        minAzimuthAngle: controls.minAzimuthAngle, maxAzimuthAngle: controls.maxAzimuthAngle,
        autoRotate: controls.autoRotate, enablePan: controls.enablePan,
      };
    }
    // Xóa quán tính kéo của góc cũ trước khi đặt camera vào góc mới.
    const damping = controls.enableDamping;
    const autoRotate = controls.autoRotate;
    controls.enableDamping = false;
    controls.autoRotate = false;
    controls.update();
    controls.enableDamping = damping;
    controls.autoRotate = autoRotate;
    this.mode = mode;
    this.santaHead.visible = mode !== 'first';
    camera.up.set(0, 1, 0);

    if (mode === 'free') {
      const saved = this.freeView;
      controls.enabled = true;
      if (saved) {
        camera.position.copy(saved.position);
        controls.target.copy(saved.target);
        camera.fov = saved.fov;
        camera.near = saved.near;
        for (const key of ['minDistance', 'maxDistance', 'minPolarAngle', 'maxPolarAngle',
          'minAzimuthAngle', 'maxAzimuthAngle', 'autoRotate', 'enablePan']) {
          controls[key] = saved[key];
        }
      }
    } else if (mode === 'first') {
      controls.enabled = false;
      controls.autoRotate = false;
      camera.fov = 68;
      camera.near = 0.025;
      this.resetLook();
    } else {
      controls.enabled = true;
      controls.enablePan = false;
      controls.autoRotate = false;
      controls.minDistance = 2.8;
      controls.maxDistance = 12;
      controls.minPolarAngle = 0.1;
      controls.maxPolarAngle = Math.PI * .88;
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
      camera.fov = 54;
      camera.near = 0.08;
      this.resetLook();
    }
    camera.updateProjectionMatrix();
    this.update();
  }

  getFollowTarget() {
    this.target.set(1.1, 0.7, 0);
    return this.ensemble.localToWorld(this.target);
  }

  resetLook() {
    this.headYaw = 0;
    this.headPitch = -0.08;
    if (this.mode === 'third') {
      const target = this.getFollowTarget();
      this.direction.set(-4.5, 2.3, 3.1)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.ensemble.rotation.y);
      this.camera.position.copy(target).add(this.direction);
      this.controls.target.copy(target);
    }
  }

  rotateFirst(dx, dy) {
    if (this.mode !== 'first') return;
    this.headYaw = THREE.MathUtils.clamp(this.headYaw - dx * 0.005,
      -Math.PI * 0.49, Math.PI * 0.49);
    this.headPitch = THREE.MathUtils.clamp(this.headPitch - dy * 0.004, -0.85, 0.7);
  }

  update(delta) {
    const { camera, controls } = this;
    undoGroundLift(camera, controls, this.orbitGround);
    if (this.mode === 'first') {
      // localToWorld/getWorldPosition tính cả tỉ lệ và độ nghiêng của xe.
      this.eyeAnchor.getWorldPosition(camera.position);
      this.ensemble.getWorldQuaternion(this.rotation);
      this.direction.set(
        Math.cos(this.headYaw) * Math.cos(this.headPitch),
        Math.sin(this.headPitch),
        -Math.sin(this.headYaw) * Math.cos(this.headPitch)
      ).applyQuaternion(this.rotation);
      this.target.copy(camera.position).add(this.direction);
      camera.lookAt(this.target);
      return;
    }
    if (this.mode === 'third') {
      const target = this.getFollowTarget();
      this.direction.subVectors(target, controls.target);
      camera.position.add(this.direction);
      controls.target.copy(target);
    }
    controls.update(delta);
    if (this.mode === 'third') applyGroundLift(camera, controls, this.orbitGround);
  }
}
