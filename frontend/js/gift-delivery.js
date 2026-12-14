import * as THREE from 'three';

export const GIFT_GRAVITY = 12;
export function giftVelocity(origin, target) {
  const horizontal = Math.hypot(target.x - origin.x, target.z - origin.z);
  const seconds = Math.max(.85 + horizontal / 11, Math.sqrt(Math.max(0, 2 * (target.y - origin.y)) / GIFT_GRAVITY) + .55);
  return new THREE.Vector3((target.x - origin.x) / seconds,
    (target.y - origin.y) / seconds + GIFT_GRAVITY * seconds / 2, (target.z - origin.z) / seconds);
}
export function giftCrossesChimney(previous, current, chimney, radius = .9) {
  if (current.y >= previous.y || previous.y < chimney.y || current.y > chimney.y) return false;
  const t = (previous.y - chimney.y) / (previous.y - current.y);
  return Math.hypot(previous.x + (current.x - previous.x) * t - chimney.x,
    previous.z + (current.z - previous.z) * t - chimney.z) <= radius;
}

export class GiftDelivery {
  constructor({ scene, homes, delivered = [], onDeliver, onNotice }) {
    Object.assign(this, { scene, homes, onDeliver, onNotice });
    this.delivered = new Set(delivered.filter(id => homes.some(home => home.id === id)));
    this.projectiles = []; this.effects = []; this.cooldown = 0;
    this.boxGeo = new THREE.BoxGeometry(.28, .28, .28);
    this.ribbonGeo = new THREE.BoxGeometry(.055, .3, .3);
    this.red = new THREE.MeshStandardMaterial({ color: 0xb53945, roughness: .7 });
    this.gold = new THREE.MeshStandardMaterial({ color: 0xe9c985, roughness: .55 });
    this.received = new THREE.Group(); scene.add(this.received);
    for (const home of homes) if (this.delivered.has(home.id)) this.markDelivered(home);
    this.marker = new THREE.Mesh(new THREE.TorusGeometry(.66, .035, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffcf74 }));
    this.marker.rotation.x = Math.PI / 2; this.marker.visible = false; scene.add(this.marker);
    this.sparkGeo = new THREE.SphereGeometry(.065, 6, 4);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffdc91 });
    this.target = null;
  }
  aim(origin, direction, enabled, flying = false) {
    let best = Infinity; this.target = null;
    if (enabled) for (const home of this.homes) {
      if (this.delivered.has(home.id)) continue;
      const offset = home.chimney.clone().sub(origin); const flat = Math.hypot(offset.x, offset.z);
      const reach = flying ? 23 : 17;
      const facing = flat > .1 ? (offset.x * direction.x + offset.z * direction.z) / flat : 1;
      if (flat > reach || facing < .4 || Math.abs(offset.y) > 15) continue;
      const score = flat + (1 - facing) * 6;
      if (score < best) { best = score; this.target = home; }
    }
    this.marker.visible = Boolean(this.target);
    if (this.target) this.marker.position.copy(this.target.chimney).add(new THREE.Vector3(0, .08, 0));
    return this.target;
  }
  throw(origin, direction) {
    if (this.cooldown > 0 || this.projectiles.length >= 10) return false;
    this.cooldown = .7;
    const parcel = new THREE.Group();
    const box = new THREE.Mesh(this.boxGeo, this.red); box.castShadow = true; parcel.add(box);
    for (let i = 0; i < 2; i++) { const ribbon = new THREE.Mesh(this.ribbonGeo, this.gold); ribbon.rotation.y = i * Math.PI / 2; parcel.add(ribbon); }
    parcel.position.copy(origin); this.scene.add(parcel);
    const target = this.target;
    const velocity = target ? giftVelocity(origin, target.chimney) : direction.clone().multiplyScalar(9).setY(7);
    this.projectiles.push({ parcel, velocity, target, age: 0 });
    this.onNotice(target ? `Đang ném đến nhà ${this.homes.indexOf(target) + 1}…` : 'Chưa có ống khói trong tầm. Đi gần nhà và quay về phía nhà nhé.');
    return true;
  }
  markDelivered(home) {
    const gift = new THREE.Group();
    gift.add(new THREE.Mesh(this.boxGeo, this.red));
    for (let i = 0; i < 2; i++) {
      const ribbon = new THREE.Mesh(this.ribbonGeo, this.gold); ribbon.rotation.y = i * Math.PI / 2; gift.add(ribbon);
    }
    gift.position.copy(home.miniTree || home.chimney).setY(.22); gift.position.x += .7;
    gift.scale.setScalar(1.5); this.received.add(gift);
  }
  burst(position) {
    const group = new THREE.Group(); group.position.copy(position); this.scene.add(group);
    const particles = Array.from({ length: 14 }, (_, index) => {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat); group.add(mesh);
      const angle = index / 14 * Math.PI * 2;
      return { mesh, velocity: new THREE.Vector3(Math.cos(angle) * 1.4, 1.1 + index % 3 * .3, Math.sin(angle) * 1.4) };
    });
    this.effects.push({ group, particles, age: 0 });
  }
  update(delta) {
    this.cooldown = Math.max(0, this.cooldown - delta);
    // Chia nhỏ bước mô phỏng để quà không xuyên qua vùng nhận khi khung hình chậm.
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const item = this.projectiles[i]; item.age += delta; let hit = false;
      const steps = Math.max(1, Math.ceil(delta / .012)); const dt = delta / steps;
      for (let step = 0; step < steps; step++) {
        const previous = item.parcel.position.clone();
        item.parcel.position.addScaledVector(item.velocity, dt);
        item.parcel.position.y -= .5 * GIFT_GRAVITY * dt * dt;
        item.velocity.y -= GIFT_GRAVITY * dt;
        if (item.target && giftCrossesChimney(previous, item.parcel.position, item.target.chimney)) { hit = true; break; }
      }
      item.parcel.rotation.x += delta * 2; item.parcel.rotation.z += delta * 1.5;
      if (hit) {
        if (!this.delivered.has(item.target.id)) {
          this.delivered.add(item.target.id); this.burst(item.target.chimney); this.markDelivered(item.target);
          this.onDeliver(item.target, [...this.delivered]);
        }
      }
      if (hit || item.age > 8 || item.parcel.position.y < .1) {
        this.scene.remove(item.parcel); this.projectiles.splice(i, 1);
      }
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i]; effect.age += delta;
      for (const particle of effect.particles) {
        particle.mesh.position.addScaledVector(particle.velocity, delta);
        particle.velocity.y -= 2 * delta;
        particle.mesh.scale.setScalar(Math.max(0, 1 - effect.age));
      }
      if (effect.age >= 1) { this.scene.remove(effect.group); this.effects.splice(i, 1); }
    }
  }
}
