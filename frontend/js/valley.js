import * as THREE from 'three';

// Relief is periodic so the last strip joins the first without a seam.
export function addValley(scene, townRadius) {
  const tau = Math.PI * 2;
  const relief = a => Math.sin(a * 7) * .32 + Math.cos(a * 13) * .26 +
    Math.sin(a * 29) * .17 + Math.cos(a * 47) * .09 + Math.sin(a * 117) * .06;
  for (let layer = 0; layer < 2; layer++) {
    const columns = 480, rows = 16;
    const geo = new THREE.PlaneGeometry(1, 1, columns, rows);
    const positions = geo.attributes.position, colors = [];
    const rock = new THREE.Color(layer ? 0x465878 : 0x263f57);
    const snow = new THREE.Color(layer ? 0xeaf4ff : 0x9eb6cf);
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) {
      const t = y / rows, a = x / columns * tau;
      const ridge = relief(a + layer * 2 + .04 * t);
      const radius = townRadius + 12 + layer * 45 + t * (66 + layer * 40) + 9 * relief(a + 3);
      const height = -3 + t * (21 + 23 * layer + ridge * (21 + 25 * layer)) +
        Math.sin(t * Math.PI) * (relief(a - t * .08) * 14 + 3);
      positions.setXYZ(y * (columns + 1) + x, radius * Math.sin(a), height, radius * Math.cos(a));
      const frost = THREE.MathUtils.smoothstep(t + .23 * relief(3 * a + .02 * t), .6, .89);
      colors.push(...rock.clone().lerp(snow, frost).toArray());
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, vertexColors: true, roughness: 1, envMapIntensity: .1, flatShading: true,
    }));
    scene.add(mesh);
  }

  // A few crossed, jagged silhouettes per distant fir keep the skyline inexpensive.
  const vertices = [], colors = [];
  for (let plane = 0; plane < 3; plane++) for (let tier = 0; tier < 13; tier++) {
    const h = tier / 15, angle = plane * Math.PI / 3 + tier * .39;
    for (const side of [-1, 1]) {
      const w = side * (.21 - h * .19) * (1 + .11 * Math.sin(tier * 7 + plane));
      vertices.push(0,h,0, w * Math.cos(angle),h - .025,w * Math.sin(angle), 0,Math.min(1,h + .28),0);
      colors.push(.15,.28,.28, .33,.5,.52, .7,.85,.92);
    }
  }
  const fir = new THREE.BufferGeometry();
  fir.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  fir.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const forest = new THREE.InstancedMesh(fir, new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, vertexColors: true, color: 0x335560,
  }), 1500);
  const dummy = new THREE.Object3D();
  let seed = 321;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < forest.count; i++) {
    const a = tau * random(), radius = townRadius + 6 + random() * 27;
    dummy.position.set(Math.sin(a) * radius, -.2, Math.cos(a) * radius);
    dummy.rotation.y = tau * random();
    dummy.scale.setScalar(5 + random() * 9 + 3 * Math.sin(a * 19));
    dummy.updateMatrix();
    forest.setMatrixAt(i, dummy.matrix);
  }
  scene.add(forest);
}

export function addGroundLight(scene, points) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, '#fff3ca'); glow.addColorStop(.48, '#ffb35966'); glow.addColorStop(1, '#ff934000');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 128, 128);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true,
    opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false });
  const lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), material, points.length);
  points.forEach(({ x, z }, i) => lights.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, .065, z)));
  scene.add(lights);
}
