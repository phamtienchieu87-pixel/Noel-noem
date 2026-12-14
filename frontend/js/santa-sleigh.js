import * as THREE from 'three';
import { createHumanoid } from './humanoid.js?v=town-final106';

// Mọi mô hình cùng hướng về +X; điểm mắt cũng nằm trong hệ tọa độ này.
export function createSantaSleighEnsemble() {
  const ensemble = new THREE.Group();
  ensemble.name = 'santa-sleigh';
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({
    color, roughness: 0.85, metalness: 0, envMapIntensity: 0.32, ...options,
  });
  const coat = material(0xa82336);
  const velvet = material(0x7e1f2e);
  const gold = material(0xb38b4e, { metalness: 0.65, roughness: 0.4 });
  const fur = material(0xe8e1d2, { roughness: 0.98 });
  const skin = material(0xe3af89);
  const blush = material(0xca8574);
  const leather = material(0x292323);
  const brown = material(0x68432d);
  const chest = material(0xa18462);
  const antler = material(0xbaab8d);
  const rope = material(0x6a5037);
  const black = new THREE.MeshBasicMaterial({ color: 0x182023 });
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const up = new THREE.Vector3(0, 1, 0);

  function add(parent, geometry, mat, position, scale = [1, 1, 1]) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const ball = (parent, mat, position, scale) => add(parent, sphere, mat, position, scale);
  function rod(parent, start, end, radius, mat) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const mesh = add(parent,
      new THREE.CylinderGeometry(radius * 0.8, radius, direction.length(), 8),
      mat, a.clone().add(b).multiplyScalar(0.5).toArray());
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
    return mesh;
  }
  function tube(parent, points, radius, mat) {
    return add(parent, new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))),
      24, radius, 6, false
    ), mat, [0, 0, 0]);
  }

  const sleigh = new THREE.Group();
  ensemble.add(sleigh);
  add(sleigh, new THREE.BoxGeometry(1.4, 0.12, 0.84), velvet, [0, 0.34, 0]);
  add(sleigh, new THREE.BoxGeometry(0.85, 0.12, 0.68), leather, [-0.12, 0.54, 0]);
  add(sleigh, new THREE.BoxGeometry(0.16, 0.62, 0.84), velvet, [-0.63, 0.66, 0]);
  for (const side of [-1, 1]) {
    const z = side * 0.43;
    add(sleigh, new THREE.BoxGeometry(1.35, 0.29, 0.065), coat, [0, 0.49, z]);
    tube(sleigh, [[-0.67, 0.94, z], [-0.4, 0.7, z], [0.38, 0.66, z], [0.73, 0.8, z]], 0.023, gold);
    tube(sleigh, [[-0.88, 0.08, z], [-0.25, 0.065, z], [0.65, 0.09, z], [0.98, 0.23, z], [0.94, 0.38, z]], 0.025, gold);
    rod(sleigh, [-0.42, 0.09, z], [-0.42, 0.33, z], 0.019, gold);
    rod(sleigh, [0.4, 0.09, z], [0.4, 0.33, z], 0.019, gold);
    ball(sleigh, gold, [0.43, 0.5, z * 1.09], [0.055, 0.055, 0.018]);
  }
  const sack = material(0x4d5b3a);
  ball(sleigh, sack, [-0.43, 0.86, -0.04], [0.27, 0.32, 0.29]);
  ball(sleigh, sack, [-0.43, 1.12, -0.04], [0.1, 0.12, 0.1]);
  tube(sleigh, [[-0.52, 1.06, -0.04], [-0.43, 1.04, 0.05], [-0.34, 1.06, -0.04]], 0.012, rope);

  const santaRig = createHumanoid({ role: 'santa', color: 'berry' }, { seated: true });
  const santa = santaRig.group;
  santa.position.set(-0.12, 0.2, 0);
  santa.rotation.y = Math.PI / 2;
  santa.scale.setScalar(.74);
  sleigh.add(santa);
  const santaHead = santaRig.head;
  const eyeAnchor = santaRig.eyeAnchor;
  santaHead.name = 'santa-head';
  eyeAnchor.name = 'santa-eye-anchor';

  const reindeerList = [];
  const deerOffsets = [
    { x: 1.65, z: -0.46 }, { x: 1.65, z: 0.46 },
    { x: 3.05, z: -0.46, rudolph: true }, { x: 3.05, z: 0.46 },
  ];
  deerOffsets.forEach((config, index) => {
    const deer = new THREE.Group();
    deer.position.set(config.x, 0.44, config.z);
    ensemble.add(deer);
    const body = add(deer, new THREE.CapsuleGeometry(0.135, 0.38, 8, 14), brown, [0, 0.09, 0]);
    body.rotation.z = Math.PI / 2;
    ball(deer, chest, [0.2, 0.15, 0], [0.1, 0.16, 0.115]);
    rod(deer, [0.17, 0.13, 0], [0.31, 0.4, 0], 0.085, brown);
    ball(deer, brown, [0.37, 0.44, 0], [0.13, 0.105, 0.09]);
    ball(deer, chest, [0.49, 0.4, 0], [0.1, 0.06, 0.073]);
    ball(deer, config.rudolph ? material(0xb62e33, { emissive: 0x6b1018, emissiveIntensity: 0.45 }) : leather,
      [0.575, 0.415, 0], [0.035, 0.03, 0.04]);
    for (const side of [-1, 1]) {
      ball(deer, black, [0.405, 0.475, side * 0.08], [0.017, 0.019, 0.01]);
      const ear = ball(deer, brown, [0.29, 0.54, side * 0.1], [0.046, 0.092, 0.032]);
      ear.rotation.x = side * 0.45;
      tube(deer, [[0.3, 0.53, side * 0.065], [0.29, 0.7, side * 0.11], [0.2, 0.83, side * 0.18]], 0.012, antler);
      rod(deer, [0.29, 0.68, side * 0.1], [0.39, 0.79, side * 0.16], 0.009, antler);
      rod(deer, [0.25, 0.77, side * 0.15], [0.28, 0.91, side * 0.2], 0.008, antler);
      rod(deer, [0.22, 0.8, side * 0.17], [0.12, 0.85, side * 0.25], 0.007, antler);
    }
    ball(deer, chest, [-0.31, 0.16, 0], [0.085, 0.04, 0.045]);
    const harness = add(deer, new THREE.TorusGeometry(0.145, 0.015, 8, 20), velvet, [0.08, 0.1, 0]);
    harness.rotation.y = Math.PI / 2;
    ball(deer, gold, [0.22, 0.21, 0.1], [0.024, 0.024, 0.024]);
    const legs = [
      [0.17, -0.015, -0.09], [0.17, -0.015, 0.09],
      [-0.18, -0.015, -0.09], [-0.18, -0.015, 0.09],
    ].map((position) => {
      const leg = new THREE.Group();
      leg.position.set(...position);
      rod(leg, [0, 0, 0], [0.035, -0.14, 0], 0.025, brown);
      rod(leg, [0.035, -0.14, 0], [0, -0.29, 0], 0.017, brown);
      ball(leg, leather, [0.015, -0.3, 0], [0.044, 0.03, 0.035]);
      deer.add(leg);
      return leg;
    });
    reindeerList.push({ group: deer, legs, phase: index * 0.9, baseY: 0.44 });
  });
  for (const side of [-1, 1]) {
    tube(ensemble, [[0.34, 0.86, side * 0.21], [1.05, 0.64, side * 0.43], [3.35, 0.64, side * 0.46]], 0.006, rope);
  }
  const lantern = new THREE.PointLight(0xffd3a0, 0.7, 5, 2);
  lantern.position.set(0.65, 1.25, 0);
  ensemble.add(lantern);
  ensemble.scale.setScalar(0.82);
  return { ensemble, reindeerList, eyeAnchor, santaHead, santaRig };
}
