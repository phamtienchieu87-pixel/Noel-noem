import * as THREE from 'three';

const COLORS = { berry: 0x933e49, forest: 0x3f594b, blue: 0x425a70 };
export const THROW_RELEASE = .42;
export const THROW_DURATION = .98;

// Các phần tay/chân nối theo khớp, chiều dài theo tỷ lệ người lớn khoảng 1,8 m.
export function createHumanoid(profile = {}, { seated = false } = {}) {
  const santa = profile.role === 'santa', elf = profile.role === 'elf';
  const outfit = profile.outfit || 'coat';
  const group = new THREE.Group(); group.name = 'articulated-character';
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .86, envMapIntensity: .25, ...extra });
  const coat = mat(santa ? 0x9d2f3c : COLORS[profile.color] || COLORS.forest, { roughness: .98, envMapIntensity: .16 });
  const cloth = mat(santa ? 0x712732 : 0x3b4442), fur = mat(0xe6ddca), skin = mat(0xd4a080);
  const leather = mat(0x2d2927), gold = mat(0xbca062, { roughness: .5, metalness: .5 });
  const eye = new THREE.MeshBasicMaterial({ color: 0x222a29 });
  function add(parent, geometry, material, xyz, scale) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...xyz);
    if (scale) mesh.scale.set(...scale); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  const ball = (parent, material, xyz, scale) => add(parent, new THREE.SphereGeometry(1, 16, 12), material, xyz, scale);
  const cylinder = (parent, material, top, bottom, height, xyz) => add(parent, new THREE.CylinderGeometry(top, bottom, height, 12), material, xyz);
  function tailored(parent, material, points, xyz, depth = .72) {
    const mesh = add(parent, new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 24), material, xyz);
    mesh.scale.z = depth; return mesh;
  }
  function rounded(parent, material, width, height, depth, xyz, bevel = .025) {
    const shape = new THREE.Shape(); shape.moveTo(-width / 2 + bevel, -height / 2);
    shape.lineTo(width / 2 - bevel, -height / 2); shape.quadraticCurveTo(width / 2, -height / 2, width / 2, -height / 2 + bevel);
    shape.lineTo(width / 2, height / 2 - bevel); shape.quadraticCurveTo(width / 2, height / 2, width / 2 - bevel, height / 2);
    shape.lineTo(-width / 2 + bevel, height / 2); shape.quadraticCurveTo(-width / 2, height / 2, -width / 2, height / 2 - bevel);
    shape.lineTo(-width / 2, -height / 2 + bevel); shape.quadraticCurveTo(-width / 2, -height / 2, -width / 2 + bevel, -height / 2);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 2, steps: 1, curveSegments: 4 });
    geometry.translate(0, 0, -depth / 2 + bevel); return add(parent, geometry, material, xyz);
  }
  const hips = new THREE.Group(); hips.position.y = seated ? .57 : .96; group.add(hips);
  rounded(hips, cloth, santa ? .46 : .37, .18, santa ? .3 : .24, [0, -.02, 0]);
  const torso = new THREE.Group(); torso.position.y = .04; hips.add(torso);
  tailored(torso, coat, santa ? [[.3, -.19], [.32, -.1], [.33, .07], [.31, .26], [.28, .43], [.11, .52]]
    : outfit === 'coat' ? [[.23, -.3], [.22, -.04], [.19, .12], [.23, .36], [.245, .43], [.095, .52]]
      : [[.205, -.08], [.22, .03], [.21, .2], [.24, .4], [.095, .52]], [0, 0, 0]);
  if (santa) {
    tailored(torso, fur, [[.302, -.2], [.315, -.15]], [0, 0, 0]);
    tailored(torso, leather, [[.326, -.01], [.327, .065]], [0, 0, 0]);
    rounded(torso, gold, .1, .085, .025, [0, .027, .242], .008);
    rounded(torso, leather, .055, .042, .028, [0, .027, .26], .005);
    rounded(torso, fur, .045, .34, .018, [0, .29, .225], .008);
  } else if (outfit === 'sweater') {
    for (const y of [.07, .16, .28]) tailored(torso, fur, [[.222, y], [.222, y + .025]], [0, 0, 0]);
    for (const x of [-.1, 0, .1]) {
      const stitch = rounded(torso, fur, .045, .045, .012, [x, .23, .156], .004); stitch.rotation.z = Math.PI / 4;
    }
  } else {
    for (let i = 0; i < 4; i++) ball(torso, gold, [0, .12 + i * .08, .16], [.013, .013, .012]);
    const collar = add(torso, new THREE.TorusGeometry(.115, .037, 8, 24), mat(0xb6a07a), [0, .51, 0]); collar.rotation.x = Math.PI / 2;
    rounded(torso, mat(0xb6a07a), .09, .22, .035, [.09, .38, .17], .015);
    if (outfit === 'parka') {
      const hood = add(torso, new THREE.TorusGeometry(.145, .038, 8, 28, Math.PI * 1.45), fur, [0, .64, -.035]);
      hood.rotation.z = -.225 * Math.PI;
      for (const y of [.02, .14, .26, .38]) tailored(torso, coat, [[.226, y], [.23, y + .035]], [0, 0, 0]);
      for (const side of [-1, 1]) rounded(torso, cloth, .11, .09, .025, [side * .12, .06, .16], .012);
    }
  }
  cylinder(torso, skin, .064, .07, .11, [0, .555, 0]);
  const head = new THREE.Group(); head.name = 'character-head'; head.position.set(0, .705, 0); torso.add(head);
  const headMesh = ball(head, skin, [0, 0, 0], [.128, .17, .115]);
  const positions = headMesh.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i); if (y < -.2) positions.setX(i, positions.getX(i) * (1 + y * .2));
  }
  headMesh.geometry.computeVertexNormals();
  for (const side of [-1, 1]) {
    ball(head, skin, [side * .127, -.005, 0], [.025, .047, .024]);
    ball(head, fur, [side * .047, .025, .106], [.026, .017, .012]);
    ball(head, eye, [side * .047, .023, .117], [.012, .013, .007]);
    const brow = rounded(head, santa ? fur : leather, .052, .012, .012, [side * .048, .061, .105], .004);
    brow.rotation.z = -side * .07;
    if (elf) { const ear = add(head, new THREE.ConeGeometry(.029, .1, 6), skin, [side * .15, .012, 0]); ear.rotation.z = -side * 1.2; }
  }
  rounded(head, skin, .028, .055, .038, [0, -.005, .116], .008);
  ball(head, skin, [0, -.029, .14], [.029, .022, .025]);
  rounded(head, mat(0x855850), .044, .009, .012, [0, -.075, .106], .003);
  if (santa) {
    const beard = new THREE.LatheGeometry([[0, -.285], [.055, -.25], [.095, -.19], [.126, -.105], [.112, -.045]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 24, -Math.PI / 2, Math.PI);
    add(head, beard, fur, [0, 0, .045], [1, 1, .72]);
    for (let strand = 0; strand < 9; strand++) {
      const x = (strand - 4) * .023;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, -.075, .116 - Math.abs(x) * .14),
        new THREE.Vector3(x * .88, -.16, .132 - Math.abs(x) * .2), new THREE.Vector3(x * .48, -.255 + Math.abs(x) * .6, .082)]);
      add(head, new THREE.TubeGeometry(curve, 7, .0035, 4, false), fur, [0, 0, 0]);
    }
    for (const side of [-1, 1]) { const mustache = ball(head, fur, [side * .037, -.055, .126], [.048, .018, .02]); mustache.rotation.z = -side * .18; }
  }
  const hat = tailored(head, santa || elf ? coat : cloth,
    santa || elf ? [[.137, .105], [.135, .17], [.107, .28], [.06, .4], [.006, .46]]
      : [[.139, .105], [.14, .16], [.125, .23], [.07, .27], [0, .28]], [0, 0, 0], .93);
  const hatVertices = hat.geometry.attributes.position;
  if (santa || elf) for (let i = 0; i < hatVertices.count; i++) {
    const t = Math.max(0, (hatVertices.getY(i) - .15) / .31); hatVertices.setX(i, hatVertices.getX(i) + t * t * .16);
  }
  hat.geometry.computeVertexNormals();
  const hatBand = add(head, new THREE.TorusGeometry(.132, .024, 8, 28), fur, [0, .125, 0]); hatBand.rotation.x = Math.PI / 2;
  if (santa || elf) ball(head, fur, [.16, .46, 0], [.047, .047, .047]);
  const limbs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * (santa ? .13 : .11), -.045, 0); hips.add(leg);
    cylinder(leg, cloth, santa ? .112 : .09, santa ? .09 : .075, .42, [0, -.21, 0]);
    const knee = new THREE.Group(); knee.position.y = -.42; leg.add(knee);
    ball(knee, cloth, [0, 0, 0], santa ? [.09, .08, .085] : [.075, .075, .073]);
    cylinder(knee, cloth, santa ? .09 : .071, santa ? .072 : .058, .37, [0, -.185, 0]);
    cylinder(knee, leather, santa ? .09 : .071, santa ? .095 : .077, .19, [0, -.32, .005]);
    const foot = new THREE.Group(); foot.position.set(0, -.405, .065); knee.add(foot);
    rounded(foot, leather, santa ? .18 : .15, .105, santa ? .29 : .26, [0, 0, 0], .025);
    rounded(foot, mat(0x201e1c), santa ? .187 : .157, .035, santa ? .3 : .27, [0, -.054, 0], .012);
    const shoulder = new THREE.Group(); shoulder.position.set(side * (santa ? .285 : .255), .425, 0); torso.add(shoulder);
    ball(shoulder, coat, [side * .006, -.025, 0], [.092, .096, .086]);
    cylinder(shoulder, coat, .087, .068, .29, [0, -.155, 0]);
    const elbow = new THREE.Group(); elbow.position.y = -.30; shoulder.add(elbow);
    ball(elbow, coat, [0, 0, 0], [.067, .068, .066]);
    cylinder(elbow, coat, .067, .052, .265, [0, -.133, 0]);
    cylinder(elbow, santa ? fur : coat, .058, .058, .045, [0, -.25, 0]);
    const hand = new THREE.Group(); hand.position.set(0, -.285, 0); elbow.add(hand);
    rounded(hand, santa ? leather : skin, .081, .104, .053, [0, -.036, .005], .015);
    for (let finger = 0; finger < 4; finger++) cylinder(hand, santa ? leather : skin, .009, .008, .055,
      [(finger - 1.5) * .019, -.108 + Math.abs(finger - 1.5) * .006, .009]);
    const thumb = cylinder(hand, santa ? leather : skin, .014, .011, .055, [-side * .047, -.035, .016]); thumb.rotation.z = side * .5;
    limbs.push({ leg, knee, foot, shoulder, arm: shoulder, elbow, hand, side });
  }
  const rightArm = limbs.find(limb => limb.side === 1);
  const throwSocket = new THREE.Object3D(); throwSocket.position.set(0, -.09, .04); rightArm.hand.add(throwSocket);
  const heldGift = new THREE.Group(); throwSocket.add(heldGift); heldGift.visible = false;
  add(heldGift, new THREE.BoxGeometry(.19, .19, .19), mat(0xb6434d), [0, -.01, .035]);
  add(heldGift, new THREE.BoxGeometry(.035, .195, .195), gold, [0, -.01, .035]);
  add(heldGift, new THREE.BoxGeometry(.195, .195, .035), gold, [0, -.01, .035]);
  const eyeAnchor = new THREE.Object3D(); eyeAnchor.position.set(0, .028, .139); head.add(eyeAnchor);
  function animate({ stride = 0, moving = false, running = false, throwTime = null, elapsed = 0 } = {}) {
    const wave = moving ? Math.sin(stride) : 0, amplitude = running ? .67 : .42;
    hips.position.y = (seated ? .57 : .96) - (moving && !seated ? .88 * (1 - Math.cos(wave * amplitude)) : 0);
    hips.rotation.set(0, moving ? Math.sin(stride) * .025 : 0, moving ? wave * .025 : Math.sin(elapsed * .65) * .012);
    head.rotation.y = Math.sin(elapsed * .37) * .028;
    torso.rotation.set(moving ? .045 : Math.sin(elapsed * 1.8) * .005, 0, 0);
    for (const limb of limbs) {
      limb.leg.rotation.set(seated ? -1.3 : wave * amplitude * limb.side, 0, 0);
      limb.knee.rotation.x = seated ? 1.25 : Math.max(0, -wave * limb.side) * (running ? .95 : .6);
      limb.foot.rotation.x = -(limb.leg.rotation.x + limb.knee.rotation.x) * .8;
      limb.shoulder.rotation.set(seated ? -.85 : -wave * amplitude * limb.side * .7, 0, limb.side * .1);
      limb.elbow.rotation.x = seated ? -.6 : -.12 - (moving ? Math.max(0, wave * limb.side) * .2 : 0);
      limb.hand.rotation.set(0, 0, 0);
    }
    heldGift.visible = throwTime !== null && throwTime < THROW_RELEASE;
    if (throwTime !== null) {
      const t = THREE.MathUtils.clamp(throwTime / THROW_DURATION, 0, 1);
      const load = THREE.MathUtils.smoothstep(t, 0, .28), release = THREE.MathUtils.smoothstep(t, .28, .46);
      const recover = 1 - THREE.MathUtils.smoothstep(t, .65, 1);
      rightArm.shoulder.rotation.x = (load * .8 - release * 2.35) * recover;
      rightArm.shoulder.rotation.z = .15 + .18 * load * recover;
      rightArm.elbow.rotation.x = (.9 * load - 1.05 * release) * recover;
      rightArm.hand.rotation.x = -.22 * release * recover;
      torso.rotation.y = (.3 * load - .5 * release) * recover;
      torso.rotation.x = (-.07 * load + .17 * release) * recover;
      const left = limbs[0]; left.shoulder.rotation.x = -.42 * load * recover;
      left.elbow.rotation.x = -.8 * load * recover;
      if (!seated) { hips.rotation.y -= torso.rotation.y * .35; limbs[0].knee.rotation.x += .13 * load * recover; }
    }
  }
  animate();
  return { group, hips, torso, head, eyeAnchor, limbs, throwSocket, heldGift, animate };
}
