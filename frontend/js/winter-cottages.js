import * as THREE from 'three';

// Texture tự tạo tại máy: không tải mô hình hoặc ảnh từ website khác.
function surfaceTextures(kind, anisotropy) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const heightCanvas = document.createElement('canvas'); heightCanvas.width = heightCanvas.height = 512;
  const ctx = canvas.getContext('2d');
  const bump = heightCanvas.getContext('2d');
  let seed = [...kind].reduce((value, letter) => value + letter.charCodeAt(0), 123);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = kind === 'snow' ? '#d8dfe1' : '#bdb6a5'; ctx.fillRect(0, 0, 512, 512);
  bump.fillStyle = '#999999'; bump.fillRect(0, 0, 512, 512);
  if (kind === 'wood') {
    for (let row = 0; row < 16; row++) {
      const y = row * 32;
      const lightness = 66 + random() * 13;
      ctx.fillStyle = `hsl(35, 13%, ${lightness}%)`; ctx.fillRect(0, y, 512, 31);
      ctx.fillStyle = '#706a5a'; ctx.fillRect(0, y, 512, 1.5);
      bump.fillStyle = '#505050'; bump.fillRect(0, y, 512, 2);
      for (let grain = 0; grain < 9; grain++) {
        const lineY = y + 3 + random() * 25;
        ctx.strokeStyle = `rgba(73, 65, 48, ${0.08 + random() * 0.12})`;
        bump.strokeStyle = '#858585';
        for (const target of [ctx, bump]) {
          target.lineWidth = 0.6; target.beginPath(); target.moveTo(0, lineY);
          for (let x = 16; x <= 512; x += 16) target.lineTo(x, lineY + Math.sin(x * 0.025 + grain) * 1.5);
          target.stroke();
        }
      }
      ctx.fillStyle = '#625b4c'; ctx.fillRect(12, y + 15, 2, 2); ctx.fillRect(498, y + 15, 2, 2);
    }
  } else if (['stone', 'brick', 'slate'].includes(kind)) {
    const rowHeight = kind === 'stone' ? 64 : kind === 'brick' ? 48 : 42;
    const tileWidth = kind === 'stone' ? 112 : kind === 'brick' ? 96 : 64;
    ctx.fillStyle = kind === 'slate' ? '#696b66' : '#969383'; ctx.fillRect(0, 0, 512, 512);
    bump.fillStyle = '#444444'; bump.fillRect(0, 0, 512, 512);
    for (let row = 0; row < Math.ceil(512 / rowHeight); row++) {
      for (let column = -1; column <= Math.ceil(512 / tileWidth); column++) {
        const x = column * tileWidth + (row % 2) * tileWidth / 2;
        const y = row * rowHeight;
        const lightness = (kind === 'slate' ? 52 : 65) + random() * 15;
        ctx.fillStyle = `hsl(37, ${kind === 'brick' ? 17 : 7}%, ${lightness}%)`;
        ctx.fillRect(x + 2, y + 2, tileWidth - 4, rowHeight - 4);
        const height = Math.floor(150 + random() * 55);
        bump.fillStyle = `rgb(${height},${height},${height})`;
        bump.fillRect(x + 2, y + 2, tileWidth - 4, rowHeight - 4);
        ctx.fillStyle = '#ffffff12'; ctx.fillRect(x + 3, y + 3, tileWidth - 6, 2);
      }
    }
  }
  // Hạt nhỏ giúp vật liệu bắt sáng không đều, thay cho màu phẳng.
  for (let i = 0; i < 4200; i++) {
    const x = random() * 512, y = random() * 512;
    const value = random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${value},${value},${value},${kind === 'snow' ? 0.025 : 0.045})`;
    ctx.fillRect(x, y, 1 + random() * 2, 1);
    bump.fillStyle = random() > 0.5 ? '#ababab' : '#888888'; bump.fillRect(x, y, 1.5, 1.5);
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = anisotropy;
  }
  return { map, bumpMap };
}

// Gom mesh tĩnh theo vật liệu: mỗi nhà chỉ còn một số ít lệnh vẽ.
function batchHouse(house) {
  house.updateMatrixWorld(true);
  const batches = new Map();
  const sourceGeometries = new Set();
  house.traverse((object) => {
    if (!object.isMesh) return;
    const key = `${object.material.uuid}:${object.castShadow}:${object.receiveShadow}`;
    if (!batches.has(key)) batches.set(key, { material: object.material,
      castShadow: object.castShadow, receiveShadow: object.receiveShadow, chunks: [] });
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    batches.get(key).chunks.push(geometry);
    sourceGeometries.add(object.geometry);
  });
  const lights = house.children.filter((child) => child.isLight);
  house.clear();
  for (const batch of batches.values()) {
    const merged = new THREE.BufferGeometry();
    for (const attribute of ['position', 'normal', 'uv']) {
      const size = attribute === 'uv' ? 2 : 3;
      const total = batch.chunks.reduce((sum, geometry) => sum + geometry.attributes[attribute].array.length, 0);
      const array = new Float32Array(total);
      let offset = 0;
      for (const geometry of batch.chunks) {
        array.set(geometry.attributes[attribute].array, offset);
        offset += geometry.attributes[attribute].array.length;
      }
      merged.setAttribute(attribute, new THREE.BufferAttribute(array, size));
    }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, batch.material);
    mesh.castShadow = batch.castShadow; mesh.receiveShadow = batch.receiveShadow;
    house.add(mesh);
    batch.chunks.forEach((geometry) => geometry.dispose());
  }
  if (lights.length) house.add(...lights);
  sourceGeometries.forEach((geometry) => geometry.dispose());
}

export function createCottageBuilder(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 1);
  const textures = new Map();
  const materials = new Map();
  const surface = (kind, color, bumpScale = 0.025) => {
    const key = `${kind}:${color}`;
    if (!materials.has(key)) {
      if (!textures.has(kind)) textures.set(kind, surfaceTextures(kind, anisotropy));
      materials.set(key, new THREE.MeshStandardMaterial({ color,
        ...textures.get(kind), bumpScale, roughness: 0.94, metalness: 0, envMapIntensity: 0.2 }));
    }
    return materials.get(key);
  };
  const timber = surface('wood', 0x6e5940);
  const darkWood = surface('wood', 0x494235);
  const foundationMat = surface('stone', 0xaaa592, 0.045);
  const chimneyMat = surface('brick', 0x8c6b59, 0.035);
  const snowMat = surface('snow', 0xe1e8e7, 0.025);
  snowMat.roughness = 0.99; snowMat.envMapIntensity = 0.14;
  const brass = new THREE.MeshStandardMaterial({ color: 0xa78a53, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.25 });
  const interiorMat = new THREE.MeshBasicMaterial({ color: 0xc7a777 });
  const darkInterior = new THREE.MeshBasicMaterial({ color: 0x242c28 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xb8ac91, roughness: 1, envMapIntensity: 0.18 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9bacb1, transparent: true,
    opacity: 0.18, roughness: 0.2, metalness: 0.15, envMapIntensity: 0.4, depthWrite: false });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xc5d5d9, roughness: 0.3,
    transparent: true, opacity: 0.7, envMapIntensity: 0.2, depthWrite: false });
  const wreathMat = new THREE.MeshStandardMaterial({ color: 0x3e5540, roughness: 0.95, envMapIntensity: 0.15 });
  const berryMat = new THREE.MeshStandardMaterial({ color: 0x7b3940, roughness: 0.8, envMapIntensity: 0.2 });
  const unitSphere = new THREE.SphereGeometry(1, 8, 6);

  return function createCozyCottage({ width = 3.2, height = 2.1, depth = 2.6,
    wallColor = 0x6b5843, roofColor = 0x343a38, doorColor = 0x49382f,
    roofRatio = 0.65, hasAtticWindow = true, hasPorchLight = true,
    architecture = 'timber', variant = 0, chimneyScale = 1 } = {}) {
    const house = new THREE.Group();
    house.name = `winter-cottage-${architecture}`;
    house.userData.architecture = architecture;
    const floor = 0.22;
    const top = floor + height;
    const roofH = height * roofRatio;
    const doorW = 0.66, doorH = Math.min(1.4, height * 0.77);
    const windowY = Math.max(0.93, height * 0.48);
    const mutedWall = new THREE.Color(wallColor).lerp(new THREE.Color(0x8b8470), 0.42).getHex();
    const wallMat = architecture === 'stone' ? surface('stone', 0xb0a995, 0.035)
      : architecture === 'plaster' ? surface('plaster', 0xc4bea6, 0.02) : surface('wood', mutedWall, 0.025);
    const roofMat = surface('slate', new THREE.Color(roofColor).lerp(new THREE.Color(0x555a53), 0.5).getHex(), 0.02);
    const doorMat = surface('wood', new THREE.Color(doorColor).lerp(new THREE.Color(0x6d6148), 0.25).getHex());

    function mesh(parent, geometry, material, x, y, z, castShadow = true) {
      const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z);
      object.castShadow = castShadow; object.receiveShadow = true; parent.add(object); return object;
    }
    const box = (parent, w, h, d, mat, x, y, z, cast = true) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, cast);
    function beam(parent, start, end, thickness, material = darkWood) {
      const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
      const direction = b.clone().sub(a);
      const object = box(parent, thickness, direction.length(), thickness, material,
        (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    }
    box(house, width + 0.12, floor, depth + 0.12, foundationMat, 0, floor / 2, 0);

    function window(parent, x, y, w = 0.58, h = 0.7, shutters = true) {
      mesh(parent, new THREE.PlaneGeometry(w, h), interiorMat, x, y, -0.11, false);
      // Rèm phía sau lớp kính, khung có chiều sâu và bệ đá hứng tuyết.
      for (const side of [-1, 1]) {
        box(parent, w * 0.19, h * 0.94, 0.025, curtainMat, x + side * w * 0.36, y, -0.07, false);
        box(parent, 0.065, h + 0.13, 0.14, darkWood, x + side * (w / 2 + 0.025), y, 0.035);
        box(parent, w + 0.17, 0.065, 0.14, darkWood, x, y + side * (h / 2 + 0.025), 0.035);
      }
      mesh(parent, new THREE.PlaneGeometry(w, h), glassMat, x, y, -0.015, false);
      box(parent, 0.025, h, 0.06, timber, x, y, 0.04);
      box(parent, w, 0.025, 0.06, timber, x, y - h * 0.03, 0.04);
      box(parent, w + 0.2, 0.065, 0.23, foundationMat, x, y - h / 2 - 0.07, 0.07);
      box(parent, w + 0.22, 0.045, 0.25, snowMat, x, y - h / 2 - 0.015, 0.07);
      if (shutters) for (const side of [-1, 1]) {
        const shutter = new THREE.Group(); shutter.position.set(x + side * (w / 2 + 0.15), y, 0.025);
        shutter.rotation.y = side * 0.12; parent.add(shutter);
        box(shutter, 0.21, h + 0.08, 0.035, timber, 0, 0, 0);
        for (let slat = 0; slat < 6; slat++) box(shutter, 0.19, 0.025, 0.035, darkWood, 0, -h / 2 + 0.06 + slat * h / 6, 0.025);
      }
    }

    function wall(w, position, rotation, openings, door = false) {
      const group = new THREE.Group(); group.position.set(...position); group.rotation.y = rotation; house.add(group);
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, 0);
      if (door) { shape.lineTo(-doorW / 2, 0); shape.lineTo(-doorW / 2, doorH); shape.lineTo(doorW / 2, doorH); shape.lineTo(doorW / 2, 0); }
      shape.lineTo(w / 2, 0); shape.lineTo(w / 2, height); shape.lineTo(-w / 2, height); shape.closePath();
      for (const opening of openings) {
        const { x, y, w: windowW = 0.58, h: windowH = 0.7 } = opening;
        const hole = new THREE.Path();
        hole.moveTo(x - windowW / 2, y - windowH / 2);
        hole.lineTo(x - windowW / 2, y + windowH / 2);
        hole.lineTo(x + windowW / 2, y + windowH / 2);
        hole.lineTo(x + windowW / 2, y - windowH / 2); hole.closePath(); shape.holes.push(hole);
        window(group, x, y, windowW, windowH, architecture === 'timber');
      }
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
      geometry.translate(0, 0, -0.07); mesh(group, geometry, wallMat, 0, 0, 0);
      box(group, w + 0.08, 0.09, 0.16, darkWood, 0, height - 0.04, 0);
      return group;
    }
    const front = wall(width, [0, floor, depth / 2], 0,
      [-1, 1].map((side) => ({ x: side * width * 0.285, y: windowY })), true);
    wall(width, [0, floor, -depth / 2], Math.PI, [{ x: 0, y: windowY, w: 0.7 }]);
    const sideWindows = depth > 3.1 ? [-depth * 0.22, depth * 0.22] : [0];
    for (const side of [-1, 1]) wall(depth, [side * width / 2, floor, 0], side * Math.PI / 2,
      sideWindows.map((x) => ({ x, y: windowY, w: 0.62 })));
    for (const x of [-width / 2, width / 2]) for (const z of [-depth / 2, depth / 2]) {
      box(house, 0.115, height + 0.04, 0.115, darkWood, x, floor + height / 2, z);
    }

    // Cửa được đặt trong lỗ tường thật, có tấm pano và tay nắm.
    box(front, doorW - 0.025, doorH - 0.025, 0.07, doorMat, 0, doorH / 2, -0.015);
    for (const side of [-1, 1]) {
      box(front, 0.09, doorH + 0.09, 0.17, darkWood, side * (doorW / 2 + 0.025), doorH / 2, 0.025);
      for (const y of [doorH * 0.25, doorH * 0.66]) box(front, doorW * 0.36, doorH * 0.26, 0.025,
        timber, side * doorW * 0.22, y, 0.035);
    }
    box(front, doorW + 0.18, 0.1, 0.17, darkWood, 0, doorH + 0.035, 0.025);
    const handle = mesh(front, unitSphere, brass, doorW * 0.3, doorH * 0.47, 0.09); handle.scale.set(0.025, 0.04, 0.025);
    mesh(front, new THREE.TorusGeometry(0.12, 0.033, 7, 18), wreathMat, 0, doorH * 0.78, 0.1);
    for (const angle of [0.4, 2.2, 4.1]) {
      const berry = mesh(front, unitSphere, berryMat, Math.cos(angle) * 0.12, doorH * 0.78 + Math.sin(angle) * 0.12, 0.125);
      berry.scale.setScalar(0.02);
    }
    box(house, doorW + 0.55, 0.11, 0.43, foundationMat, 0, 0.055, depth / 2 + 0.45);
    box(house, doorW + 0.35, 0.11, 0.3, foundationMat, 0, 0.165, depth / 2 + 0.22);

    // Gác mái gỗ và các thanh đỡ thay cho một khối tam giác màu phẳng.
    const gable = new THREE.Shape(); gable.moveTo(-width / 2, 0); gable.lineTo(width / 2, 0); gable.lineTo(0, roofH); gable.closePath();
    for (const side of [-1, 1]) {
      const group = new THREE.Group(); group.position.set(0, top, side * depth / 2); group.rotation.y = side === 1 ? 0 : Math.PI; house.add(group);
      const shape = gable.clone();
      if (hasAtticWindow && side === 1) {
        const w = Math.min(0.46, width * 0.18), h = Math.min(0.48, roofH * 0.4), y = roofH * 0.39;
        const hole = new THREE.Path(); hole.moveTo(-w / 2, y - h / 2); hole.lineTo(-w / 2, y + h / 2);
        hole.lineTo(w / 2, y + h / 2); hole.lineTo(w / 2, y - h / 2); hole.closePath(); shape.holes.push(hole);
        window(group, 0, y, w, h, false);
      }
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }); geometry.translate(0, 0, -0.06);
      mesh(group, geometry, timber, 0, 0, 0);
      beam(group, [-width / 2, 0, 0.09], [0, roofH, 0.09], 0.09);
      beam(group, [width / 2, 0, 0.09], [0, roofH, 0.09], 0.09);
      box(group, width + 0.1, 0.09, 0.13, darkWood, 0, 0.015, 0.05);
    }

    const roofRun = width / 2 + 0.22;
    const peak = top + roofH;
    const eave = top - 0.22 * roofH / (width / 2);
    const slopeLength = Math.hypot(roofRun, peak - eave);
    const roofDepth = depth + 0.56;
    for (const side of [-1, 1]) {
      const slope = new THREE.Group(); slope.position.set(side * roofRun / 2, (peak + eave) / 2, 0);
      slope.rotation.z = -side * Math.atan2(peak - eave, roofRun); house.add(slope);
      box(slope, slopeLength, 0.085, roofDepth, roofMat, 0, 0, 0);
      const snowGeometry = new THREE.BoxGeometry(slopeLength + 0.06, 0.09, roofDepth + 0.04, 10, 1, 12);
      const positions = snowGeometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) > 0) {
          const x = positions.getX(i), z = positions.getZ(i);
          const wave = Math.sin(z * 6.1 + variant) * Math.cos(x * 4.3 + 0.7) * 0.025;
          positions.setY(i, positions.getY(i) + 0.025 + wave);
        }
      }
      snowGeometry.computeVertexNormals(); mesh(slope, snowGeometry, snowMat, 0, 0.085, 0);
      for (const z of [-roofDepth / 2, roofDepth / 2]) box(slope, slopeLength + 0.03, 0.13, 0.085, darkWood, 0, -0.035, z);
      for (let i = 0; i < Math.floor(roofDepth * 2); i++) {
        const length = 0.06 + ((i * 17 + variant * 7) % 13) * 0.008;
        const icicle = mesh(house, new THREE.ConeGeometry(0.013, length, 5), iceMat,
          side * roofRun, eave - length / 2, -roofDepth / 2 + 0.15 + i * 0.46, false);
        icicle.rotation.z = Math.PI;
      }
    }
    box(house, 0.11, 0.1, roofDepth + 0.03, snowMat, 0, peak + 0.13, 0);

    // Mái hiên có cột/bracket, đặt tránh hai cửa sổ phía trước.
    if (architecture === 'timber' || hasPorchLight) {
      const w = Math.min(1.65, width * 0.38);
      const canopyY = floor + doorH + 0.21;
      const canopy = box(house, w, 0.09, 0.85, roofMat, 0, canopyY, depth / 2 + 0.31);
      canopy.rotation.x = 0.12;
      const cap = box(house, w + 0.05, 0.055, 0.89, snowMat, 0, canopyY + 0.075, depth / 2 + 0.31);
      cap.rotation.x = 0.12;
      for (const side of [-1, 1]) {
        if (architecture === 'timber') box(house, 0.07, canopyY - floor, 0.07, darkWood,
          side * (w / 2 - 0.07), floor + (canopyY - floor) / 2, depth / 2 + 0.65);
        else beam(house, [side * (w / 2 - 0.07), canopyY - 0.3, depth / 2 + 0.06],
          [side * (w / 2 - 0.07), canopyY - 0.04, depth / 2 + 0.48], 0.06);
      }
    }
    if (hasPorchLight) {
      const z = depth / 2 + 0.16, x = doorW / 2 + 0.22, y = floor + doorH * 0.83;
      box(house, 0.09, 0.16, 0.09, interiorMat, x, y, z, false);
      for (const side of [-1, 1]) box(house, 0.13, 0.025, 0.13, darkWood, x, y + side * 0.1, z);
      const light = new THREE.PointLight(0xffc58a, 0.45, 2.5, 2); light.position.set(x, y, z + 0.15); house.add(light);
    }

    const chimneyX = width * 0.28, chimneyZ = -depth * 0.2;
    const chimneyTop = peak + 0.38;
    const chimneyHeight = 0.85 + roofH * 0.4;
    box(house, 0.34 * chimneyScale, chimneyHeight, 0.36 * chimneyScale, chimneyMat, chimneyX, chimneyTop - chimneyHeight / 2, chimneyZ);
    box(house, 0.47 * chimneyScale, 0.08, 0.48 * chimneyScale, foundationMat, chimneyX, chimneyTop - 0.04, chimneyZ);
    box(house, 0.27 * chimneyScale, 0.018, 0.28 * chimneyScale, darkInterior, chimneyX, chimneyTop + 0.007, chimneyZ, false);
    for (const side of [-1, 1]) {
      box(house, 0.065 * chimneyScale, 0.045, 0.47 * chimneyScale, snowMat, chimneyX + side * 0.2 * chimneyScale, chimneyTop + 0.02, chimneyZ);
      box(house, 0.35 * chimneyScale, 0.045, 0.065 * chimneyScale, snowMat, chimneyX, chimneyTop + 0.02, chimneyZ + side * 0.2 * chimneyScale);
    }
    const chimneyTopLocal = new THREE.Vector3(chimneyX, chimneyTop + 0.1, chimneyZ);
    batchHouse(house);
    return { house, chimneyTopLocal };
  };
}
