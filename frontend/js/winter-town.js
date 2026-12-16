import * as THREE from 'three';

export const TOWN_RADIUS = 170;
export const LAKE = { x: -104, z: 43, rx: 10.5, rz: 7.5 };
export const PARK = { x: 104, z: -43, radius: 9.5 };
const RINGS = [32, 61, 94, 143];
const ROADS = RINGS.map(radius => radius - 11).concat(162);
const STREET_COUNT = 8;
const SECTOR = 2 * Math.PI / STREET_COUNT;
const streetDistance = (x, z) => {
  const angle = Math.atan2(x, z);
  return Math.hypot(x, z) * Math.abs(Math.sin(angle - Math.round(angle / SECTOR) * SECTOR));
};
function natureReserve(x, z, margin = 0) {
  return ((x - LAKE.x) / (LAKE.rx + margin)) ** 2 + ((z - LAKE.z) / (LAKE.rz + margin)) ** 2 < 1
    || Math.hypot(x - PARK.x, z - PARK.z) < PARK.radius + margin;
}

export function townPlots() {
  const colors = [0x694832, 0x744443, 0x4c594d, 0x5c4839];
  // Preserve delivery IDs, including the six gaps from the original lake and park.
  return RINGS.flatMap((radius, ring) => {
    const ids = Array.from({ length: [12, 18, 32, 50][ring] }, (_, i) => i)
      .filter(i => ring !== 2 || ![10, 11, 12, 26, 27, 28].includes(i));
    const plots = [];
    for (let sector = 0; sector < STREET_COUNT; sector++) {
      const block = ids.slice(Math.floor(sector * ids.length / STREET_COUNT), Math.floor((sector + 1) * ids.length / STREET_COUNT));
      block.forEach((index, lot) => {
        const angle = (sector + (lot + .5) / block.length) * SECTOR;
        plots.push({ id: `town-${ring}-${index}`, x: Math.sin(angle) * radius, z: Math.cos(angle) * radius,
          wall: colors[index % colors.length], roof: 0x303b3c, porch: ring === 0 && index % 4 === 0, ring });
      });
    }
    return plots;
  });
}

function pavingTextures() {
  if (typeof document === 'undefined') return {};
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const bumpCanvas = document.createElement('canvas'); bumpCanvas.width = bumpCanvas.height = 512;
  const ctx = canvas.getContext('2d'), bump = bumpCanvas.getContext('2d');
  if (!ctx || !bump) return {};
  ctx.fillStyle = '#626d72'; ctx.fillRect(0, 0, 512, 512);
  bump.fillStyle = '#4e4e4e'; bump.fillRect(0, 0, 512, 512);
  let seed = 711; const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < 16; row++) for (let col = -1; col < 9; col++) {
    const x = col * 64 + row % 2 * 32, y = row * 32;
    const shade = Math.floor(123 + random() * 33);
    ctx.fillStyle = `rgb(${shade + 8},${shade + 5},${shade})`; ctx.fillRect(x + 2, y + 2, 60, 28);
    ctx.fillStyle = '#d9e0dc55'; ctx.fillRect(x + 3, y + 3, 58, 1);
    bump.fillStyle = `rgb(${170 + shade % 35},${170 + shade % 35},${170 + shade % 35})`; bump.fillRect(x + 2, y + 2, 60, 28);
    for (let spot = 0; spot < 9; spot++) {
      ctx.fillStyle = random() > .5 ? '#ffffff12' : '#00000012';
      ctx.fillRect(x + random() * 60 + 2, y + random() * 26 + 2, 2, 1);
    }
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  for (const texture of [map, bumpMap]) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4; }
  return { map, bumpMap };
}

function mergeGeometry(chunks) {
  const geometry = new THREE.BufferGeometry();
  for (const attribute of ['position', 'normal', 'uv']) {
    const size = attribute === 'uv' ? 2 : 3;
    const length = chunks.reduce((sum, chunk) => sum + chunk.attributes[attribute].array.length, 0);
    const array = new Float32Array(length); let offset = 0;
    for (const chunk of chunks) { array.set(chunk.attributes[attribute].array, offset); offset += chunk.attributes[attribute].array.length; }
    geometry.setAttribute(attribute, new THREE.BufferAttribute(array, size));
  }
  geometry.computeBoundingSphere(); return geometry;
}

function smallPineGeometry() {
  const foliage = [], branches = [];
  const up = new THREE.Vector3(0, 1, 0);
  const trunk = new THREE.CylinderGeometry(.022, .065, 2.3, 7).toNonIndexed(); trunk.translate(0, 1.15, 0); branches.push(trunk);
  for (let tier = 0; tier < 14; tier++) {
    const t = tier / 14, y = .25 + t * 2.04;
    for (let arm = 0; arm < 9; arm++) {
      const angle = arm / 9 * Math.PI * 2 + tier * 2.4;
      const length = (.88 * Math.pow(1 - t, .85) + .06) * (1 + Math.sin(tier * 4 + arm * 3) * .12);
      const direction = new THREE.Vector3(Math.sin(angle), -.12 + t * .24, Math.cos(angle)).normalize();
      const root = new THREE.Vector3(0, y, 0), end = root.clone().addScaledVector(direction, length);
      const wood = new THREE.CylinderGeometry(.006, .014 * (1 - t) + .003, length, 4).toNonIndexed();
      wood.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction)); wood.translate(...root.clone().lerp(end, .5).toArray()); branches.push(wood);
      for (let layer = 0; layer < 3; layer++) {
        const card = new THREE.PlaneGeometry(length * .6, length * 1.1, 2, 4); card.translate(0, length * .52, 0);
        const pos = card.attributes.position;
        for (let vertex = 0; vertex < pos.count; vertex++) pos.setZ(vertex, -.13 * Math.pow(pos.getY(vertex) / length, 2) * length);
        card.rotateY(layer * Math.PI / 3 + tier * .2);
        card.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
        card.translate(...root.clone().addScaledVector(direction, .02).toArray()); card.computeVertexNormals();
        foliage.push(card.toNonIndexed()); card.dispose();
      }
    }
  }
  const leaves = mergeGeometry(foliage), wood = mergeGeometry(branches);
  [...foliage, ...branches].forEach(geometry => geometry.dispose());
  return { leaves, wood };
}

export function decorateTown({ group, homes, createLamp, needleMap = null, needleBump = null }) {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0xe0e2d7, ...pavingTextures(), bumpScale: .035, roughness: .98, envMapIntensity: .13 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa7b0ac, roughness: .96, envMapIntensity: .15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x61513d, roughness: .9, envMapIntensity: .2 });
  const obstacles = [];
  function paved(geometry, position, rotation) {
    const mesh = new THREE.Mesh(geometry, roadMat); mesh.position.copy(position); mesh.rotation.copy(rotation); mesh.updateMatrixWorld(true);
    const pos = geometry.attributes.position, uv = geometry.attributes.uv, point = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); uv.setXY(i, point.x / 2.4, point.z / 2.4); }
    mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  for (const radius of ROADS) {
    paved(new THREE.RingGeometry(radius - 1.6, radius + 1.6, 320),
      new THREE.Vector3(0, .018, 0), new THREE.Euler(-Math.PI / 2, 0, 0));
  }
  const flat = new THREE.Euler(-Math.PI / 2, 0, 0);
  paved(new THREE.RingGeometry(2.55, 7.25, 128), new THREE.Vector3(0, .019, 0), flat);
  for (const radius of [2.56, 2.84, 6.83, 7.18]) {
    const border = new THREE.Mesh(new THREE.RingGeometry(radius - .05, radius + .05, 128), stoneMat);
    border.rotation.copy(flat); border.position.y = .025; border.receiveShadow = true; group.add(border);
  }
  const length = ROADS.at(-1) - 6;
  for (let i = 0; i < STREET_COUNT; i++) {
    const angle = i * SECTOR;
    paved(new THREE.PlaneGeometry(3.1, length), new THREE.Vector3(Math.sin(angle) * (6 + length / 2), .02,
      Math.cos(angle) * (6 + length / 2)), new THREE.Euler(-Math.PI / 2, 0, angle));
  }
  const curbCount = Math.floor((ROADS.at(-1) - 7.25) / .85);
  const dummy = new THREE.Object3D();
  const curb = new THREE.InstancedMesh(new THREE.BoxGeometry(.19, .075, .83), stoneMat, 16 * curbCount);
  let curbIndex = 0;
  for (let street = 0; street < 8; street++) for (const side of [-1, 1]) for (let i = 0; i < curbCount; i++) {
    const angle = street * Math.PI / 4, radius = 7.6 + i * .85;
    dummy.position.set(Math.sin(angle) * radius + Math.cos(angle) * side * 1.68, .045,
      Math.cos(angle) * radius - Math.sin(angle) * side * 1.68);
    if (ROADS.some(r => Math.abs(r - radius) < 2)) continue;
    dummy.rotation.set(0, angle, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); curb.setMatrixAt(curbIndex++, dummy.matrix);
  }
  curb.count = curbIndex;
  group.add(curb);
  const treePositions = [];
  const streetOffset = (p, place) => Math.abs(p.x * place.z - p.z * place.x) / Math.hypot(place.x, place.z);
  homes.forEach(home => {
    // Pick the side of the porch furthest from a radial street, clear of its driveway.
    const candidates = [-1, 1].map(side => home.house.localToWorld(
      new THREE.Vector3(side * (home.width / 2 + .86), 0, home.depth / 2 + 1.2)));
    const origin = candidates.sort((a, b) => streetDistance(b.x, b.z) - streetDistance(a.x, a.z))[0];
    home.miniTree = origin.clone(); treePositions.push({ position: origin, scale: 1 });
    obstacles.push({ x: origin.x, z: origin.z, radius: .85 });
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(home.house.quaternion);
    const start = home.depth * home.scale / 2, end = RINGS[home.ring] - ROADS[home.ring] - 1.55;
    paved(new THREE.PlaneGeometry(1.25, end - start),
      home.house.position.clone().addScaledVector(forward, (start + end) / 2).setY(.022),
      new THREE.Euler(-Math.PI / 2, 0, Math.atan2(forward.x, forward.z)));
  });
  for (let i = 0; i < 12; i++) {
    const angle = (i + .5) / 12 * Math.PI * 2;
    const position = new THREE.Vector3(PARK.x + Math.cos(angle) * 8.2, 0, PARK.z + Math.sin(angle) * 8.2);
    if (Math.hypot(position.x, position.z) > Math.hypot(PARK.x, PARK.z) && streetOffset(position, PARK) < 2.3) continue;
    treePositions.push({ position, scale: .94 + i % 3 * .08 }); obstacles.push({ x: position.x, z: position.z, radius: 1 });
  }
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const position = new THREE.Vector3(LAKE.x + Math.cos(angle) * LAKE.rx * 1.55, 0, LAKE.z + Math.sin(angle) * LAKE.rz * 1.6);
    if (Math.abs(angle) < .5 || angle > Math.PI * 2 - .5) continue;
    if (Math.hypot(position.x, position.z) > Math.hypot(LAKE.x, LAKE.z) && streetOffset(position, LAKE) < 2.6) continue;
    if (ROADS.some(r => Math.abs(r - Math.hypot(position.x, position.z)) < 3.4)) continue;
    if (!canStandAt(position, { homes, obstacles, radius: TOWN_RADIUS })) continue;
    treePositions.push({ position, scale: .95 + i % 3 * .17 }); obstacles.push({ x: position.x, z: position.z, radius: 1 });
  }
  const pine = smallPineGeometry();
  const trees = new THREE.InstancedMesh(pine.leaves, new THREE.MeshStandardMaterial({ color: 0xffffff,
    map: needleMap, bumpMap: needleBump, bumpScale: .012, alphaTest: .36, side: THREE.DoubleSide,
    roughness: .87, envMapIntensity: .26 }), treePositions.length);
  trees.name = 'town-needle-pines'; trees.receiveShadow = true;
  const trunks = new THREE.InstancedMesh(pine.wood, woodMat, treePositions.length); trunks.castShadow = true;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.04, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd190 }), treePositions.length * 16 + homes.length * 8);
  let bulbIndex = 0;
  treePositions.forEach(({ position, scale }, index) => {
    dummy.position.copy(position); dummy.rotation.set(0, index * 2.4, 0); dummy.scale.setScalar(scale); dummy.updateMatrix();
    trees.setMatrixAt(index, dummy.matrix); trunks.setMatrixAt(index, dummy.matrix);
    trees.setColorAt(index, new THREE.Color(index % 3 === 0 ? 0xc4d8c5 : 0xe4e1c8));
    for (let light = 0; light < 16; light++) {
      const t = light / 16, angle = t * Math.PI * 7, radius = .82 * Math.pow(1 - t, .85);
      dummy.position.set(position.x + Math.cos(angle) * radius * scale, (.36 + t * 1.85) * scale, position.z + Math.sin(angle) * radius * scale);
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bulbs.setMatrixAt(bulbIndex++, dummy.matrix);
    }
  });
  homes.forEach(home => { for (let i = 0; i < 8; i++) {
    dummy.position.copy(home.house.localToWorld(new THREE.Vector3((i / 7 - .5) * home.width, home.height + .12, home.depth / 2 + .12)));
    dummy.updateMatrix(); bulbs.setMatrixAt(bulbIndex++, dummy.matrix);
  } });
  group.add(trees, trunks, bulbs);
  const lampTemplate = createLamp(); const lights = [];
  lampTemplate.traverse(object => { if (object.isPointLight) lights.push(object); }); lights.forEach(light => light.removeFromParent());
  const lamps = [];
  function lampAt(x, z) { lamps.push({ x, z }); const lamp = lampTemplate.clone(); lamp.position.set(x, 0, z); group.add(lamp); obstacles.push({ x, z, radius: .23 }); }
  for (const radius of ROADS.map(r => r - 2.4)) for (let i = 0; i < 12; i++) {
    const angle = (i + .2) / 12 * Math.PI * 2;
    const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
    if (streetDistance(x, z) > 2 && Math.hypot(x - LAKE.x, z - LAKE.z) > 14 && Math.hypot(x - PARK.x, z - PARK.z) > 11) lampAt(x, z);
  }
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x3b4036, roughness: .9 });
  const streetBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.065, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd69a }), STREET_COUNT * ROADS.length * 9);
  let streetIndex = 0;
  for (const radius of ROADS) for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, center = new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    if (natureReserve(center.x, center.z, 4)) continue;
    const tangent = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
    const points = Array.from({ length: 9 }, (_, n) => center.clone().addScaledVector(tangent, (n / 8 - .5) * 5).setY(3.9 - Math.sin(n / 8 * Math.PI) * .6));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, .015, 4, false), wireMat));
    points.forEach(point => { dummy.position.copy(point); dummy.scale.setScalar(1); dummy.updateMatrix(); streetBulbs.setMatrixAt(streetIndex++, dummy.matrix); });
    for (const side of [-1, 1]) {
      const point = center.clone().addScaledVector(tangent, side * 2.5).setY(2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, 4, 6), wireMat); pole.position.copy(point); group.add(pole);
      obstacles.push({ x: point.x, z: point.z, radius: .08 });
    }
  }
  streetBulbs.count = streetIndex;
  group.add(streetBulbs);
  addLandmarks({ group, paved, woodMat, stoneMat, obstacles, lampAt });
  // Connect both landmarks to the outer boulevard.
  for (const place of [LAKE, PARK]) {
    const angle = Math.atan2(place.x, place.z);
    const start = Math.hypot(place.x, place.z) + (place === LAKE ? 12.4 : 6.25);
    const end = ROADS[3] - 1.55;
    paved(new THREE.PlaneGeometry(1.8, end - start), new THREE.Vector3(Math.sin(angle) * (start + end) / 2,
      .044, Math.cos(angle) * (start + end) / 2), new THREE.Euler(-Math.PI / 2, 0, angle));
  }
  return { homes, obstacles, lamps, radius: TOWN_RADIUS, lake: LAKE, park: PARK };
}

function frostTexture(ice = false) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  ctx.fillStyle = ice ? '#527d89' : '#b4c2ba'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const x = ((i * 173) % 512), y = ((i * 257) % 512), radius = ice ? 65 : 22 + i % 70;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, ice ? '#c0dde329' : (i % 3 ? '#e1e9e17a' : '#5d7a624a'));
    glow.addColorStop(1, '#d0e0e000'); ctx.fillStyle = glow; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  if (ice) for (let i = 0; i < 36; i++) {
    ctx.strokeStyle = i % 3 ? '#dbebed18' : '#d4e9ed35'; ctx.lineWidth = i % 4 + .5;
    ctx.beginPath(); ctx.moveTo(0, i * 17); ctx.lineTo(512, i * 17 - 65); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function addLandmarks({ group, paved, woodMat, stoneMat, obstacles, lampAt }) {
  function mesh(geometry, material, x, y, z) {
    const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); object.castShadow = true; object.receiveShadow = true; group.add(object); return object;
  }
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xc4d8da, map: frostTexture(true), roughness: .22, metalness: .38, envMapIntensity: 1.1 });
  const ice = mesh(new THREE.CircleGeometry(1, 80), iceMat, LAKE.x, .028, LAKE.z); ice.rotation.x = -Math.PI / 2; ice.scale.set(LAKE.rx, LAKE.rz, 1); ice.name = 'moon-lake';
  const bank = mesh(new THREE.RingGeometry(1, 1.14, 80), new THREE.MeshStandardMaterial({ color: 0xd0dce0, roughness: .97 }), LAKE.x, .04, LAKE.z);
  bank.rotation.x = -Math.PI / 2; bank.scale.set(LAKE.rx, LAKE.rz, 1);
  const bankPositions = bank.geometry.attributes.position;
  for (let i = 0; i < bankPositions.count; i++) {
    const angle = Math.atan2(bankPositions.getY(i), bankPositions.getX(i));
    const wave = 1 + Math.sin(angle * 9) * .012 + Math.cos(angle * 17) * .008;
    bankPositions.setXY(i, bankPositions.getX(i) * wave, bankPositions.getY(i) * wave);
  }
  bank.geometry.computeVertexNormals();
  const promenade = new THREE.RingGeometry(1.17, 1.32, 80); promenade.scale(LAKE.rx, LAKE.rz, 1);
  paved(promenade, new THREE.Vector3(LAKE.x, .055, LAKE.z), new THREE.Euler(-Math.PI / 2, 0, 0));
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7b8b87, roughness: .98 });
  const frostMat = new THREE.MeshStandardMaterial({ color: 0xcbd8d9, roughness: .98, envMapIntensity: .15 });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 2; i < 22; i++) {
    const angle = i / 24 * Math.PI * 2;
    const x = LAKE.x + Math.cos(angle) * LAKE.rx * 1.11, z = LAKE.z + Math.sin(angle) * LAKE.rz * 1.11;
    const rock = mesh(rockGeo, rockMat, x, .1, z); rock.scale.set(.3 + i % 3 * .13, .16 + i % 2 * .12, .27 + i % 4 * .08); rock.rotation.y = i;
    const cap = mesh(new THREE.SphereGeometry(1, 8, 5), frostMat, x, .23 + i % 2 * .12, z); cap.scale.set(.31 + i % 3 * .1, .06, .3 + i % 4 * .055);
  }
  const lines = [];
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.4, radius = .12 + (i % 5) * .14;
    const x = LAKE.x + Math.cos(angle) * LAKE.rx * radius, z = LAKE.z + Math.sin(angle) * LAKE.rz * radius;
    lines.push(x, .041, z, x + Math.cos(angle + .6) * 1.8, .041, z + Math.sin(angle + .6));
  }
  const crackGeo = new THREE.BufferGeometry(); crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  group.add(new THREE.LineSegments(crackGeo, new THREE.LineBasicMaterial({ color: 0xb1d3d8, transparent: true, opacity: .45 })));
  for (let i = 0; i < 18; i++) mesh(new THREE.BoxGeometry(.33, .13, 2), woodMat, LAKE.x + LAKE.rx - 2 + i * .35, .16, LAKE.z);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(.07, .09, .8, 6), woodMat, LAKE.x + LAKE.rx - 1.8 + i * 1.7, .4, LAKE.z + side * 1.03);
  }
  lampAt(LAKE.x + LAKE.rx + 4, LAKE.z + 2); lampAt(LAKE.x + LAKE.rx + 4, LAKE.z - 2);
  const pierLight = new THREE.PointLight(0xffcf95, 2.3, 11, 1.7); pierLight.position.set(LAKE.x + LAKE.rx + 2, 2.6, LAKE.z); group.add(pierLight);
  const parkFloor = mesh(new THREE.CircleGeometry(PARK.radius, 64), new THREE.MeshStandardMaterial({ color: 0xb1c6e3, map: frostTexture(), roughness: 1 }), PARK.x, .024, PARK.z);
  parkFloor.rotation.x = -Math.PI / 2; parkFloor.name = 'christmas-park';
  paved(new THREE.RingGeometry(5.2, 6.4, 64), new THREE.Vector3(PARK.x, .038, PARK.z), new THREE.Euler(-Math.PI / 2, 0, 0));
  paved(new THREE.PlaneGeometry(1.8, 19), new THREE.Vector3(PARK.x, .04, PARK.z), new THREE.Euler(-Math.PI / 2, 0, 0));
  paved(new THREE.PlaneGeometry(19, 1.8), new THREE.Vector3(PARK.x, .042, PARK.z), new THREE.Euler(-Math.PI / 2, 0, 0));
  for (let i = 0; i < 4; i++) {
    const angle = (i + .5) * Math.PI / 2, x = PARK.x + Math.sin(angle) * 4.5, z = PARK.z + Math.cos(angle) * 4.5;
    const bench = new THREE.Group(); bench.position.set(x, 0, z); bench.rotation.y = angle + Math.PI; group.add(bench);
    for (let plank = 0; plank < 4; plank++) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, .065, .105), woodMat); seat.position.set(0, .49, -.18 + plank * .12); bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, .095, .055), woodMat); back.position.set(0, .68 + plank * .105, -.26); bench.add(back);
    }
    for (const side of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.08, .48, .5), stoneMat); leg.position.set(side * .63, .24, 0); bench.add(leg); }
    obstacles.push({ x, z, radius: .85 }); lampAt(PARK.x + Math.sin(angle) * 7, PARK.z + Math.cos(angle) * 7);
  }
  mesh(new THREE.CylinderGeometry(1.8, 1.85, .16, 6), woodMat, PARK.x, .12, PARK.z);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3, x = PARK.x + Math.sin(angle) * 1.62, z = PARK.z + Math.cos(angle) * 1.62;
    mesh(new THREE.CylinderGeometry(.065, .075, 2.3, 7), woodMat, x, 1.3, z); obstacles.push({ x, z, radius: .1 });
  }
  mesh(new THREE.ConeGeometry(2.3, .95, 6), woodMat, PARK.x, 2.85, PARK.z);
  mesh(new THREE.ConeGeometry(2.31, .96, 6), new THREE.MeshStandardMaterial({ color: 0xbbcccb, roughness: .99, envMapIntensity: .12 }), PARK.x, 2.92, PARK.z);
  mesh(new THREE.CylinderGeometry(2.04, 2.04, .13, 6, 1, true), woodMat, PARK.x, 2.38, PARK.z);
  mesh(new THREE.CylinderGeometry(1.72, 1.72, .06, 6), woodMat, PARK.x, 2.34, PARK.z);
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd49b).multiplyScalar(1.4), toneMapped: false });
  mesh(new THREE.CylinderGeometry(.1, .14, .22, 8), lanternMat, PARK.x, 2.08, PARK.z);
  const parkLight = new THREE.PointLight(0xffcb8b, 4.5, 14, 1.7); parkLight.position.set(PARK.x, 2.02, PARK.z); group.add(parkLight);
  const tinyBulb = new THREE.SphereGeometry(.035, 6, 5);
  for (let i = 0; i < 48; i++) {
    const angle = i / 48 * Math.PI * 2;
    mesh(tinyBulb, lanternMat, PARK.x + Math.sin(angle) * 1.88, 2.34 - Math.abs(Math.sin(angle * 3)) * .09, PARK.z + Math.cos(angle) * 1.88);
  }
}

// Các nhà vẫn giữ mesh gốc để raycast camera, nhưng phần vẽ được gộp theo vật liệu và khu phố.
export function batchTownGeometry(group) {
  group.updateMatrixWorld(true); const batches = new Map(); let originalCount = 0;
  group.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh || Array.isArray(object.material) || !object.visible) return;
    const center = object.getWorldPosition(new THREE.Vector3());
    const sector = Math.floor((Math.atan2(center.x, center.z) + Math.PI) / (Math.PI / 4));
    const key = `${sector}:${object.material.uuid}:${object.castShadow}:${object.receiveShadow}`;
    if (!batches.has(key)) batches.set(key, { material: object.material, cast: object.castShadow, receive: object.receiveShadow, chunks: [] });
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld); batches.get(key).chunks.push(geometry);
    object.visible = false; originalCount++;
  });
  const merged = new THREE.Group(); merged.name = 'town-static-batches';
  for (const batch of batches.values()) {
    const mesh = new THREE.Mesh(mergeGeometry(batch.chunks), batch.material);
    mesh.castShadow = batch.cast; mesh.receiveShadow = batch.receive; merged.add(mesh);
    batch.chunks.forEach(geometry => geometry.dispose());
  }
  group.add(merged); merged.userData.originalMeshes = originalCount;
  return merged;
}

export function canStandAt(position, town, radius = .3) {
  if (Math.hypot(position.x, position.z) > town.radius - 1 || Math.hypot(position.x, position.z) < 3) return false;
  if (town.lake) {
    const lake = town.lake, dx = position.x - lake.x, dz = position.z - lake.z;
    const onPier = dx > lake.rx - 2.2 && dx < lake.rx + 4.4 && Math.abs(dz) < .8;
    if (!onPier && (dx / (lake.rx + radius)) ** 2 + (dz / (lake.rz + radius)) ** 2 < 1.04) return false;
  }
  for (const obstacle of town.obstacles) if (Math.hypot(position.x - obstacle.x, position.z - obstacle.z) < obstacle.radius + radius) return false;
  for (const home of town.homes) {
    const local = home.house.worldToLocal(position.clone()), padding = radius / home.scale;
    if (Math.abs(local.x) < home.width / 2 + padding && local.z > -home.depth / 2 - padding && local.z < home.depth / 2 + .9 + padding) return false;
  }
  return true;
}

export function townGroundHeight(position, town) {
  if (town.lake && position.x - town.lake.x > town.lake.rx - 2.2 && position.x - town.lake.x < town.lake.rx + 4.4
    && Math.abs(position.z - town.lake.z) < 1) return .225;
  if (town.park && Math.hypot(position.x - town.park.x, position.z - town.park.z) < 1.8) return .2;
  return 0;
}
