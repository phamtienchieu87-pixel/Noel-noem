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
  function seam(parent, material, points, radius = .003) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return add(parent, new THREE.TubeGeometry(curve, 12, radius, 5, false), material, [0, 0, 0]);
  }
  // Cross sections follow the garment, including folds at elbows, knees and cuffs.
  function garment(parent, material, profile, depth = .81, fold = .003) {
    const mesh = tailored(parent, material, profile, [0, 0, 0], depth);
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z);
      const ripple = fold * (Math.sin(a * 7 + y * 8) + .6 * Math.cos(a * 4 - y * 17));
      p.setXYZ(i, x + Math.sin(a) * ripple, y + fold * Math.sin(a * 3 + y * 16), z + Math.cos(a) * ripple);
    }
    mesh.geometry.computeVertexNormals();
    return mesh;
  }
  const trim = mat(santa ? 0x742331 : 0x272f36);
  const scarf = mat(profile.color === 'berry' ? 0xb09b73 : 0x9c4233);
  const hips = new THREE.Group(); hips.position.y = seated ? .57 : .96; group.add(hips);
  ball(hips, cloth, [0, -.02, 0], santa ? [.25,.12,.16] : [.19,.115,.14]);
  const torso = new THREE.Group(); torso.position.y = .04; hips.add(torso);
  const hem = outfit === 'coat' ? -.22 : -.095;
  garment(torso, coat, santa ? [[.3, -.19], [.32, -.1], [.33, .07], [.31, .26], [.28, .43], [.11, .52]]
    : [[.208, hem], [.217, hem + .017], [.207, -.048], [.208, .012], [.191, .067], [.184, .14],
      [.195, .21], [.203, .27], [.216, .355], [.237, .41], [.226, .45], [.168, .49], [.09, .52]],
    santa ? .72 : .77);
  if (!santa) {
    for (const side of [-1, 1]) {
      seam(torso, trim, [[side * .077,.492,-.071], [side * .15,.42,-.137], [side * .135,.32,-.127],
        [side * .129,.19,-.113], [side * .12,.075,-.12], [side * .145,hem,-.122]], .0025);
      seam(torso, trim, [[side * .17,.105,.077], [side * .144,.04,.116], [side * .122,-.04,.136]], .008);
    }
    if (outfit === 'coat') {
      tailored(torso, coat, [[.207,.052],[.201,.084],[.199,.1]], [0,0,0], .78);
      rounded(torso, trim, .135, .029, .016, [0,.078,-.158], .004);
      for (const side of [-1,1]) ball(torso, gold, [side * .054,.078,-.17], [.008,.008,.003]);
    }
    for (let i = 0; i < 3; i++) {
      const wrap = add(torso, new THREE.TorusGeometry(.127 - .006 * i,.036,10,36), scarf, [0,.485 + i * .029,0]);
      wrap.rotation.set(Math.PI / 2, .11 * (i - 1), 0);
    }
    const tail = rounded(torso, scarf, .067,.255,.019,[-.082,.368,-.16],.006);
    tail.rotation.z = -.24;
    for (let i = 0; i < 3; i++) rounded(tail, fur, .066,.005,.003,[0,-.102 + i * .012,-.013],.001);
  }
  if (santa) {
    tailored(torso, fur, [[.302, -.2], [.315, -.15]], [0, 0, 0]);
    tailored(torso, leather, [[.337, -.01], [.34, .065]], [0, 0, 0]);
    rounded(torso, gold, .1, .085, .025, [0, .027, .249], .008);
    rounded(torso, leather, .055, .042, .028, [0, .027, .266], .005);
    rounded(torso, fur, .045, .34, .018, [0, .29, .232], .008);
  } else if (outfit === 'sweater') {
    for (const y of [.07, .16, .28]) tailored(torso, fur, [[.222, y], [.222, y + .025]], [0, 0, 0]);
    for (const x of [-.1, 0, .1]) {
      const stitch = rounded(torso, fur, .045, .045, .012, [x, .23, .156], .004); stitch.rotation.z = Math.PI / 4;
    }
  } else {
    for (let i = 0; i < 4; i++) ball(torso, gold, [0, .12 + i * .08, .16], [.013, .013, .012]);
    if (outfit === 'parka') {
      const hood = add(torso, new THREE.TorusGeometry(.145, .038, 8, 28, Math.PI * 1.45), fur, [0, .64, -.035]);
      hood.rotation.z = -.225 * Math.PI;
      for (const y of [.02, .14, .26, .38]) tailored(torso, coat, [[.226, y], [.23, y + .035]], [0, 0, 0]);
      for (const side of [-1, 1]) rounded(torso, cloth, .11, .09, .025, [side * .12, .06, .16], .012);
    }
  }
  cylinder(torso, skin, .064, .07, .11, [0, .555, 0]);
  const head = new THREE.Group(); head.name = 'character-head'; head.position.set(0, .705, 0); torso.add(head);
  // Chin, jaw, cheekbones and brow have separate widths and forward offsets.
  const face = [[.001,-.148,.053],[.041,-.137,.047],[.076,-.104,.025],[.092,-.066,.01],
    [.106,-.025,.004],[.105,.009,.001],[.101,.026,0],[.104,.05,.005],[.103,.092,0],
    [.089,.121,0],[.056,.143,0],[0,.155,0]];
  const headMesh = add(head, new THREE.LatheGeometry(face.map(([x,y]) => new THREE.Vector2(x,y)), 40), skin, [0,0,0]);
  const positions = headMesh.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const socket = Math.exp(-((Math.abs(x) - .043) ** 2 + (y - .021) ** 2) / .00048);
    positions.setZ(i, face[i % face.length][2] + z * (z < 0 ? 1.14 : 1.07) - (z > 0 ? .007 * socket : 0));
  }
  headMesh.geometry.computeVertexNormals();
  const hair = santa ? fur : mat(0x392821);
  const cap = add(head, new THREE.SphereGeometry(1, 32, 16, Math.PI, Math.PI, 0, 2.42), hair,
    [0,.024,-.01],[.113,.154,.124]);
  cap.rotation.x = -.08;
  for (let i = 0; i < 20; i++) {
    const a = Math.PI * (.52 + i / 20);
    const lock = ball(head, i % 3 === 0 ? (santa ? fur : leather) : hair,
      [.103 * Math.sin(a),.007 + .009 * Math.sin(i * 5),.119 * Math.cos(a)], [.016,.072 + .021 * Math.sin(i * 2),.018]);
    lock.rotation.z = Math.sin(a) * .15;
  }
  for (const side of [-1, 1]) {
    ball(head, skin, [side * .103, -.005, 0], [.019, .035, .022]);
    ball(head, fur, [side * .043, .021, .094], [.022, .009, .009]);
    ball(head, eye, [side * .043, .021, .101], [.008, .008, .004]);
    seam(head, hair, [[side * .018,.047,.114], [side * .047,.054,.103], [side * .071,.046,.082]], .0045);
    ball(head, fur, [side * .043 - .002,.024,.105],[.002,.002,.001]);
    if (elf) { const ear = add(head, new THREE.ConeGeometry(.029, .1, 6), skin, [side * .15, .012, 0]); ear.rotation.z = -side * 1.2; }
  }
  const nose = ball(head, skin, [0,.002,.114], [.012,.039,.014]);
  nose.rotation.x = -.29;
  ball(head, skin, [0,-.026,.126],[.017,.013,.015]);
  seam(head, mat(0x8d5348), [[-.03,-.063,.104],[0,-.067,.112],[.03,-.063,.104]], .004);
  if (santa) {
    for (const side of [-1, 1]) {
      const frame = add(head, new THREE.TorusGeometry(.031, .0025, 6, 24), gold, [side * .042, .014, .119]);
      frame.scale.y = .8;
      frame.rotation.y = side * .16;
      seam(head, gold, [[side * .072,.016,.113],[side * .105,.018,.062],[side * .108,.015,0]], .002);
    }
    seam(head, gold, [[-.013,.014,.123],[0,.022,.13],[.013,.014,.123]], .002);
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
      : [[.119, .065], [.124, .102], [.117, .144], [.09, .179], [.052, .198], [0, .209]], [0, 0, 0], .93);
  const hatVertices = hat.geometry.attributes.position;
  if (santa || elf) for (let i = 0; i < hatVertices.count; i++) {
    const t = Math.max(0, (hatVertices.getY(i) - .15) / .31); hatVertices.setX(i, hatVertices.getX(i) + t * t * .16);
  }
  hat.geometry.computeVertexNormals();
  const hatBand = add(head, new THREE.TorusGeometry(santa ? .132 : .116, .018, 8, 32), santa ? fur : trim, [0, santa ? .125 : .079, 0]); hatBand.rotation.x = Math.PI / 2;
  if (santa || elf) ball(head, fur, [.16, .46, 0], [.047, .047, .047]);
  function bootPart(foot, material, profile) {
    const boot = tailored(foot, material, profile, [0, 0, 0], 1);
    const p = boot.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [width,, length, shift] = profile[i % profile.length];
      const z = width > 0 ? p.getZ(i) / width : 0;
      p.setXYZ(i, p.getX(i) * (1 + z * .12) * (santa ? 1.1 : 1), p.getY(i), z * length + shift);
    }
    boot.geometry.computeVertexNormals();
  }
  const sole = mat(0x19191c);
  const limbs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * (santa ? .13 : .095), -.045, 0); hips.add(leg);
    garment(leg, cloth, [[.073,-.417],[.08,-.387],[.074,-.359],[.085,-.332],[.076,-.301],
      [.089,-.22],[.103,-.115],[.108,-.025],[.098,.016]], 1.04);
    const knee = new THREE.Group(); knee.position.y = -.42; leg.add(knee);
    ball(knee, cloth, [0, 0, 0], santa ? [.09, .08, .085] : [.075, .075, .073]);
    garment(knee, cloth, [[.063,-.32],[.07,-.25],[.082,-.19],[.077,-.162],[.082,-.11],[.073,-.054],[.078,0]], 1.09);
    cylinder(knee, leather, santa ? .09 : .071, santa ? .095 : .077, .19, [0, -.32, .005]);
    const foot = new THREE.Group(); foot.position.set(0, -.405, .065); knee.add(foot);
    bootPart(foot, sole, [[0,-.072,0,0],[.071,-.072,.143,-.008],[.075,-.064,.151,-.008],[.076,-.04,.15,-.008],[0,-.039,0,0]]);
    bootPart(foot, leather, [[.072,-.04,.145,-.008],[.073,-.012,.146,-.009],[.07,.013,.132,-.018],
      [.065,.029,.102,-.044],[.065,.065,.073,-.065],[.077,.106,.081,-.065]]);
    for (let i = 0; i < 3; i++) seam(foot, trim, [[-.036,.051-i*.011,.001+i*.02],
      [0,.06-i*.012,.012+i*.021],[.036,.051-i*.011,.001+i*.02]], .004);
    const shoulder = new THREE.Group(); shoulder.position.set(side * (santa ? .285 : .224), .425, 0); torso.add(shoulder);
    garment(shoulder, coat, [[.065,-.303],[.072,-.264],[.065,-.242],[.076,-.219],[.08,-.13],
      [.088,-.054],[.083,-.007],[.067,.028],[.035,.051],[.001,.056]], 1.15);
    const elbow = new THREE.Group(); elbow.position.y = -.30; shoulder.add(elbow);
    ball(elbow, coat, [0, 0, 0], [.067, .068, .066]);
    garment(elbow, coat, [[.056,-.255],[.061,-.209],[.064,-.14],[.073,-.09],[.066,-.054],[.071,-.025],[.064,0]],1.04);
    cylinder(elbow, santa ? fur : coat, .058, .058, .045, [0, -.25, 0]);
    const hand = new THREE.Group(); hand.position.set(0, -.285, 0); elbow.add(hand);
    ball(hand, leather, [0,-.04,.005],[.042,.078,.048]);
    for (let finger = 0; finger < 4; finger++) {
      const tip = ball(hand, leather, [-side * .008,-.092 + Math.abs(finger - 1.5) * .005,(finger - 1.5) * .019],
        [.023,.035,.013]);
      tip.rotation.z = -side * .35;
    }
    ball(hand, leather, [-side * .026,-.044,.038],[.02,.036,.021]);
    limbs.push({ leg, knee, foot, shoulder, arm: shoulder, elbow, hand, side });
  }
  const rightArm = limbs.find(limb => limb.side === 1);
  const throwSocket = new THREE.Object3D(); throwSocket.position.set(0, -.09, .04); rightArm.hand.add(throwSocket);
  const heldGift = new THREE.Group(); throwSocket.add(heldGift); heldGift.visible = false;
  add(heldGift, new THREE.BoxGeometry(.19, .19, .19), mat(0xb6434d), [0, -.01, .035]);
  add(heldGift, new THREE.BoxGeometry(.035, .195, .195), gold, [0, -.01, .035]);
  add(heldGift, new THREE.BoxGeometry(.195, .195, .035), gold, [0, -.01, .035]);
  const eyeAnchor = new THREE.Object3D(); eyeAnchor.position.set(0, .028, .139); head.add(eyeAnchor);
  function animate({ stride = 0, moving = false, running = false, crouch = 0, air = 0, throwTime = null, elapsed = 0 } = {}) {
    const wave = moving && !seated ? Math.sin(stride) * (1 - air) : 0;
    const amplitude = (running ? .66 : .46) * (1 - crouch * .55);
    const bend = crouch * 1.08;
    // Move the pelvis back over the heels and lower it with the bent knees.
    hips.position.y = seated ? .57 : .96 - .825 * (1 - Math.cos(bend)) + .065 * Math.sin(bend)
      - .72 * (1 - Math.cos(wave * amplitude));
    hips.position.z = -.09 * crouch;
    hips.rotation.set(0, wave * .105, moving ? wave * .033 : Math.sin(elapsed * .65) * .012);
    head.rotation.y = Math.sin(elapsed * .37) * .04 + wave * .06;
    const lean = crouch * .46 + air * .14 + (moving ? running ? .19 : .065 : Math.sin(elapsed * 1.8) * .009);
    head.rotation.x = -.8 * lean;
    torso.rotation.set(lean, -wave * .22, -.02 * wave);
    for (const limb of limbs) {
      const step = wave * limb.side;
      const swing = moving ? Math.max(0, Math.cos(stride - .48) * limb.side) * (1 - air) : 0;
      const lift = swing * (running ? 1.14 : .59) * (1 - .65 * crouch);
      limb.leg.rotation.set(seated ? -1.3 : step * amplitude - bend - lift * .5 - air * (.54 + .31 * limb.side), 0, 0);
      limb.knee.rotation.x = seated ? 1.25 : 2 * bend + lift + air * .93;
      limb.foot.rotation.x = -(limb.leg.rotation.x + limb.knee.rotation.x) * (1 - air * .45);
      limb.shoulder.rotation.set(seated ? -.85 : -step * amplitude * .86 - .3 * crouch - .8 * air,
        0, limb.side * (.145 + air * .57));
      limb.elbow.rotation.x = seated ? -.6 : -.16 - .54 * crouch - (moving && running ? .85 : .13 * swing);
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
      torso.rotation.x = lean + (-.07 * load + .17 * release) * recover;
      const left = limbs[0]; left.shoulder.rotation.x = -.42 * load * recover;
      left.elbow.rotation.x = -.8 * load * recover;
      if (!seated) { hips.rotation.y -= torso.rotation.y * .35; limbs[0].knee.rotation.x += .13 * load * recover; }
    }
  }
  animate();
  return { group, hips, torso, head, eyeAnchor, limbs, throwSocket, heldGift, animate };
}
