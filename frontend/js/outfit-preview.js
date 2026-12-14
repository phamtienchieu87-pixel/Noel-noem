import * as THREE from 'three';
import { createHumanoid } from './humanoid.js?v=arrival-2';

// Chỉ vẽ khi tủ đồ mở; dùng cùng mẫu người và trang phục với nhân vật trong thị trấn.
export class OutfitPreview {
  constructor(container) {
    this.container = container;
    if (!window.WebGLRenderingContext) return;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(280, 210);
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight(0xfff5df, 0x405349, 2.4));
      const light = new THREE.DirectionalLight(0xffe8c2, 2.2); light.position.set(3, 4, 5); this.scene.add(light);
      this.camera = new THREE.PerspectiveCamera(32, 280 / 210, .1, 20);
      this.camera.position.set(2, 1.65, 3.6); this.camera.lookAt(0, 1, 0);
      container.replaceChildren(this.renderer.domElement);
    } catch { container.textContent = '✦'; }
  }
  show(profile) {
    if (!this.renderer) return;
    this.stop();
    if (this.rig) {
      this.scene.remove(this.rig.group);
      const geometries = new Set(), materials = new Set();
      this.rig.group.traverse(object => { if (object.isMesh) { geometries.add(object.geometry); materials.add(object.material); } });
      geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
    }
    this.rig = createHumanoid(profile); this.scene.add(this.rig.group);
    const draw = time => {
      this.rig.group.rotation.y = Math.sin(time * .00035) * .3;
      this.rig.animate({ elapsed: time / 1000 });
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(draw);
    };
    this.frame = requestAnimationFrame(draw);
  }
  stop() { if (this.frame) cancelAnimationFrame(this.frame); this.frame = null; }
}
