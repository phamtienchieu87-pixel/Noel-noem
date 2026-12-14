import * as THREE from 'three';

// Mỗi lời chúc có một món trang trí và vị trí ổn định theo slot do server cấp.
export class WishOrnamentLayer {
  constructor({ treeGroup, camera, renderer, treeHeight, baseY, onPick }) {
    Object.assign(this, { treeGroup, camera, renderer, treeHeight, baseY, onPick });
    this.group = new THREE.Group();
    this.group.name = 'wish-ornaments';
    treeGroup.add(this.group);
    this.items = new Map();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.sphere = new THREE.SphereGeometry(1, 20, 16);
    this.cap = new THREE.CylinderGeometry(0.22, 0.27, 0.22, 10);
    this.ring = new THREE.TorusGeometry(0.14, 0.032, 6, 14);
    this.thread = new THREE.CylinderGeometry(0.018, 0.018, 0.7, 5);
    this.gold = new THREE.MeshStandardMaterial({ color: 0xb99a60, metalness: 0.7, roughness: 0.4, envMapIntensity: 0.6 });
    this.materials = new Map(Object.entries({ bauble_red: 0xb8323c, bauble_gold: 0xd5b468,
      bauble_green: 0x2c7862, star: 0xe4c175, heart: 0xc34a63, bell: 0xc6a35e }).map(([type, color]) => [type,
      new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.25,
        clearcoat: 0.8, envMapIntensity: 0.7 })]));
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 ? 0.45 : 1;
      const angle = i * Math.PI / 5 + Math.PI / 2;
      if (i === 0) star.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else star.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    star.closePath();
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.9);
    heart.bezierCurveTo(-1.5, 0, -1, 1.25, 0, 0.55);
    heart.bezierCurveTo(1, 1.25, 1.5, 0, 0, -0.9);
    const extrude = { depth: 0.24, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 2, steps: 1 };
    this.star = new THREE.ExtrudeGeometry(star, extrude); this.star.center();
    this.heart = new THREE.ExtrudeGeometry(heart, extrude); this.heart.center();
    this.bell = new THREE.LatheGeometry([
      [0.12, 1], [0.4, 0.85], [0.5, 0.25], [0.65, -0.3], [0.96, -0.65], [1, -0.83], [0.1, -0.83],
    ].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  }

  setTree(tree) {
    const wishes = tree?.wishes || [];
    if (this.slug !== tree?.slug) {
      this.group.clear(); this.items.clear(); this.slug = tree?.slug;
    }
    const ids = new Set(wishes.map((wish) => wish.id));
    for (const [id, item] of this.items) {
      if (!ids.has(id)) { this.group.remove(item); this.items.delete(id); }
    }
    for (const wish of wishes) {
      if (this.items.has(wish.id)) continue;
      const holder = new THREE.Group();
      holder.userData.wishId = wish.id;
      const t = 0.07 + ((wish.slot * 0.61803398875) % 1) * 0.8;
      const angle = wish.slot * 2.39996 + Math.sin(wish.slot) * 0.17;
      const outer = 2.08 * Math.pow(1 - t, 0.84) + 0.2;
      holder.position.set(Math.cos(angle) * outer, this.baseY + 0.46 + t * (this.treeHeight - 0.72), Math.sin(angle) * outer);
      holder.rotation.y = Math.PI / 2 - angle;
      holder.scale.setScalar(0.115 + (1 - t) * 0.04);
      const geometry = wish.ornament_type === 'star' ? this.star
        : wish.ornament_type === 'heart' ? this.heart
          : wish.ornament_type === 'bell' ? this.bell : this.sphere;
      const ornament = new THREE.Mesh(geometry, this.materials.get(wish.ornament_type) || this.materials.get('bauble_red'));
      ornament.castShadow = true; ornament.receiveShadow = true;
      holder.add(ornament);
      const cap = new THREE.Mesh(this.cap, this.gold); cap.position.y = 1.02; holder.add(cap);
      const ring = new THREE.Mesh(this.ring, this.gold); ring.position.y = 1.23; holder.add(ring);
      const thread = new THREE.Mesh(this.thread, this.gold); thread.position.y = 1.65; holder.add(thread);
      if (wish.ornament_type === 'bell') {
        const clapper = new THREE.Mesh(this.sphere, this.gold);
        clapper.scale.setScalar(0.16); clapper.position.y = -0.91; holder.add(clapper);
      }
      this.items.set(wish.id, holder); this.group.add(holder);
    }
  }

  hit(x, y) {
    if (!this.items.size) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1);
    this.camera.updateMatrixWorld();
    this.group.updateWorldMatrix(true, true);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    if (!hits.length) return null;
    let object = hits[0].object;
    while (object && !object.userData.wishId) object = object.parent;
    return object?.userData.wishId || null;
  }

  pick(x, y) {
    const id = this.hit(x, y);
    if (!id) return false;
    this.onPick(id); return true;
  }

  update(elapsed) {
    let index = 0;
    for (const holder of this.items.values()) holder.rotation.z = Math.sin(elapsed * 1.2 + index++ * 0.8) * 0.035;
  }
}
