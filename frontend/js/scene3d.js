// Điều khiển bàn phím (WASD / Mũi tên / Space)

    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
    import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
    import { createSantaSleighEnsemble } from './santa-sleigh.js?v=valley-1';
    import { SleighCameraRig } from './sleigh-camera.js?v=town-100';
    import { bindFlightControls } from './flight-input.js?v=valley-1';
    import { WishOrnamentLayer } from './wish-ornaments.js';
    import { mountTreeExperience } from './tree-app.js?v=arrival-2';
    import { createTownTreePicker } from './town-tree-pick.js?v=arrival-2';
    import { createCottageBuilder } from './winter-cottages.js?v=town-3';
    import { townPlots, decorateTown, batchTownGeometry, TOWN_RADIUS } from './winter-town.js?v=valley-1';
    import { addValley, addGroundLight } from './valley.js?v=valley-1';
    import { TownPlayer } from './town-player.js?v=valley-1';

    function createBackdropTexture(topHex, midHex, botHex, auroraHex = null) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, topHex);
      grad.addColorStop(0.62, midHex);
      grad.addColorStop(1, botHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Dải cực quang mờ ảo trên bầu trời đêm nếu chọn chế độ Đêm cực quang
      if (auroraHex) {
        const aGrad = ctx.createRadialGradient(260, 150, 20, 260, 160, 240);
        aGrad.addColorStop(0, auroraHex);
        aGrad.addColorStop(1, 'rgba(6, 13, 31, 0)');
        ctx.fillStyle = aGrad;
        ctx.fillRect(0, 0, 512, 360);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createPineNeedleTextures() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = 512;
      bumpCanvas.height = 512;
      const bctx = bumpCanvas.getContext('2d');

      ctx.clearRect(0, 0, 512, 512);
      bctx.fillStyle = '#000000';
      bctx.fillRect(0, 0, 512, 512);

      const stemGrad = ctx.createLinearGradient(256, 512, 256, 20);
      stemGrad.addColorStop(0, '#3a2314');
      stemGrad.addColorStop(0.7, '#4d321d');
      stemGrad.addColorStop(1, '#3d4f27');
      ctx.strokeStyle = stemGrad;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(256, 505);
      ctx.quadraticCurveTo(253, 260, 256, 24);
      ctx.stroke();

      const needleCount = 260;
      for (let i = 0; i < needleCount; i++) {
        const t = i / needleCount;
        const y = 495 - t * 465;
        const side = i % 2 === 0 ? -1 : 1;
        const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94);
        const len = (36 + envelope * 155) * (0.85 + Math.random() * 0.3);
        const angle = side * (0.42 + (1 - t) * 0.32 + (Math.random() - 0.5) * 0.16);
        const endX = 256 + Math.sin(angle) * len;
        const endY = y - Math.cos(angle) * len * 0.88;
        const gBase = Math.floor(46 + t * 44 + Math.random() * 14);
        const rBase = Math.floor(14 + t * 18 + Math.random() * 8);
        const bBase = Math.floor(18 + t * 16 + Math.random() * 8);

        const nGrad = ctx.createLinearGradient(256, y, endX, endY);
        nGrad.addColorStop(0, `rgb(${Math.floor(rBase * 0.65)}, ${Math.floor(gBase * 0.7)}, ${Math.floor(bBase * 0.68)})`);
        nGrad.addColorStop(0.78, `rgb(${rBase}, ${gBase}, ${bBase})`);
        if (t > 0.36 && Math.random() > 0.45) {
          nGrad.addColorStop(1, `rgb(${Math.min(220, rBase + 115)}, ${Math.min(232, gBase + 120)}, ${Math.min(242, bBase + 130)})`);
        } else {
          nGrad.addColorStop(1, `rgb(${rBase + 14}, ${gBase + 22}, ${bBase + 12})`);
        }

        ctx.strokeStyle = nGrad;
        ctx.lineWidth = 3.2 - t * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(256, y);
        ctx.quadraticCurveTo(
          256 + Math.sin(angle) * len * 0.5,
          y - Math.cos(angle) * len * 0.35,
          endX,
          endY
        );
        ctx.stroke();

        bctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + t * 0.45})`;
        bctx.lineWidth = 3.2;
        bctx.beginPath();
        bctx.moveTo(256, y);
        bctx.lineTo(endX, endY);
        bctx.stroke();
      }

      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      bumpMap.anisotropy = 4;
      return { map, bumpMap };
    }

    function createBarkTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#332014';
      ctx.fillRect(0, 0, 256, 512);

      for (let i = 0; i < 420; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 512;
        const w = 2 + Math.random() * 6;
        const h = 18 + Math.random() * 55;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(20, 11, 6, 0.55)' : 'rgba(78, 52, 34, 0.38)';
        ctx.fillRect(x, y, w, h);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 6);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createSnowFloorTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
      grad.addColorStop(0, '#eef4fa');
      grad.addColorStop(0.65, '#dce6f2');
      grad.addColorStop(1, '#b8c7db');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Tạo vân lấp lánh li ti của tinh thể tuyết
      for (let i = 0; i < 3500; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const alpha = Math.random() * 0.35;
        ctx.fillStyle = Math.random() > 0.4 ? `rgba(255,255,255,${alpha})` : `rgba(148,163,184,${alpha * 0.7})`;
        ctx.fillRect(x, y, 2, 2);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(16, 16);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function createSoftGlowSpriteTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.28, 'rgba(255, 240, 200, 0.75)');
      grad.addColorStop(0.6, 'rgba(255, 210, 130, 0.22)');
      grad.addColorStop(1, 'rgba(255, 200, 100, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const backdropPresets = {
      starlight: createBackdropTexture('#0e1a36', '#334667', '#567499'),
      aurora: createBackdropTexture('#030914', '#081b2e', '#0f283d', 'rgba(34, 197, 94, 0.22)'),
      warmnight: createBackdropTexture('#090d1c', '#161b33', '#27243b', 'rgba(245, 158, 11, 0.14)'),
    };

    /**
     * =========================================================================
     * 2. KHỞI TẠO SCENE, CAMERA, RENDERER & PHẢN CHIẾU ĐÊM TRONG TRẺO
     * =========================================================================
     */
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.background = backdropPresets.starlight;
    // Sương mù đêm rất nhẹ chỉ ở chân trời xa để giữ tiền cảnh cây thông sắc nét 100%
    scene.fog = new THREE.FogExp2(0x263855, 0.008);

    const camera = new THREE.PerspectiveCamera(49, window.innerWidth / window.innerHeight, 0.1, 760);
    camera.position.set(0, 3.25, 9.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    // RoomEnvironment ở cường độ thấp (0.42) để quả châu thủy tinh & kim loại phản chiếu lấp lánh mà không bị bạc màu
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment(renderer);
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Điều khiển xoay 360 độ mượt mà
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.65;
    controls.target.set(0, 2.65, 0);
    controls.minDistance = 2.6;
    controls.maxDistance = 220;
    controls.maxPolarAngle = Math.PI * 0.495; // Không cho camera chui xuống dưới mặt tuyết
    controls.minPolarAngle = 0.18;

    /**
     * =========================================================================
     * 3. HỆ THỐNG ÁNH SÁNG ĐÊM GIÁNG SINH CÂN BẰNG (TRĂNG XANH + ĐÈN ẤM CÂY THÔNG)
     * =========================================================================
     */
    const hemiLight = new THREE.HemisphereLight(0x8ab4f8, 0x26354d, 0.85);
    scene.add(hemiLight);

    // Ánh sáng chính ấm áp chiếu từ góc trước giúp nhìn rõ từng tầng lá kim, ruy băng & hộp quà trong đêm
    const frontKeyLight = new THREE.DirectionalLight(0xffe4bd, 1.45);
    frontKeyLight.position.set(75, 110, 90);
    frontKeyLight.castShadow = true;
    frontKeyLight.shadow.mapSize.set(2048, 2048);
    frontKeyLight.shadow.camera.near = 1;
    frontKeyLight.shadow.camera.far = 340;
    const d = 38;
    frontKeyLight.shadow.camera.left = -d;
    frontKeyLight.shadow.camera.right = d;
    frontKeyLight.shadow.camera.top = d;
    frontKeyLight.shadow.camera.bottom = -d;
    frontKeyLight.shadow.bias = -0.0002;
    frontKeyLight.shadow.normalBias = 0.018;
    frontKeyLight.shadow.camera.updateProjectionMatrix();
    scene.add(frontKeyLight, frontKeyLight.target);

    // Ánh sáng phụ nhẹ bên hông để mặt tối của cây không bị đen bệt
    const leftFillLight = new THREE.DirectionalLight(0x9bc2ff, 0.78);
    leftFillLight.position.set(-6.5, 5.4, 4.5);
    scene.add(leftFillLight);

    // Ánh trăng bạc chiếu từ phía sau tạo đường viền (rim light) nổi bật tán thông trên nền trời đêm
    const backRimLight = new THREE.DirectionalLight(0xb8d4ff, 1.35);
    backRimLight.position.set(-4.5, 8.8, -8.2);
    scene.add(backRimLight);

    // Các nguồn sáng điểm ấm bên trong tán cây để ánh đèn LED hắt sáng vào từng lớp lá kim
    const innerTreeLights = [
      new THREE.PointLight(0xffbe55, 2.8, 6.0, 1.5),
      new THREE.PointLight(0xffb347, 2.6, 5.5, 1.5),
      new THREE.PointLight(0xffcf75, 2.3, 5.0, 1.5),
    ];
    innerTreeLights[0].position.set(0.45, 1.6, 0.55);
    innerTreeLights[1].position.set(-0.55, 2.9, -0.35);
    innerTreeLights[2].position.set(0.25, 4.2, 0.35);
    innerTreeLights.forEach((pl) => scene.add(pl));

    // Post-processing: RenderPass + UnrealBloomPass cân chỉnh chuẩn đêm (chỉ đèn LED, sao, trăng & bụi phép tỏa sáng)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38, // strength vừa phải tạo hào quang ấm áp
      0.45, // radius
      0.88  // threshold cao giữ lá cây và tuyết sắc nét không lóa
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    /**
     * =========================================================================
     * 4. DỰNG CÂY THÔNG NOEL 3D CHÂN THỰC (THÂN GỖ, CÀNH & HÀNG TRĂM NHÁNH LÁ KIM)
     * =========================================================================
     */
    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    const treeHeight = 5.3;
    const baseY = 0.25;

    // 4.1. Thân cây gỗ thuôn dần từ gốc lên ngọn
    const barkTex = createBarkTexture();
    const trunkGeo = new THREE.CylinderGeometry(0.035, 0.24, treeHeight * 0.94, 18, 12);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: barkTex,
      bumpMap: barkTex,
      bumpScale: 0.03,
      roughness: 0.92,
      metalness: 0.02,
      color: 0x5c3c24,
    });
    const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    trunkMesh.position.y = baseY + (treeHeight * 0.94) / 2;
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    treeGroup.add(trunkMesh);

    // 4.2. Cành gỗ tỏa tròn theo từng tầng sinh học
    const branchWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3b2516,
      roughness: 0.9,
    });

    // 4.3. Lá kim dạng tấm cong, dùng texture như trước khi thử lá 3D.
    function createCurvedFrondGeometry() {
      const geo = new THREE.PlaneGeometry(1, 1, 4, 6);
      geo.translate(0, 0.5, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const droop = -Math.pow(y, 1.75) * 0.22;
        const arch = (1 - Math.pow(x * 2, 2)) * 0.065 * Math.sin(y * Math.PI);
        pos.setZ(i, droop + arch);
      }
      geo.computeVertexNormals();
      return geo;
    }

    const { map: needleMap, bumpMap: needleBump } = createPineNeedleTextures();
    const frondGeo = createCurvedFrondGeometry();
    const frondMat = new THREE.MeshStandardMaterial({
      map: needleMap,
      bumpMap: needleBump,
      bumpScale: 0.025,
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.04,
    });

    const frondsData = [];
    const tiers = 26;
    const dummy = new THREE.Object3D();

    for (let tier = 0; tier < tiers; tier++) {
      const progress = tier / (tiers - 1); // 0 ở tầng dưới cùng -> 1 ở ngọn
      const y = baseY + 0.38 + progress * (treeHeight - 0.52);

      // Bán kính tán cây tạo đường cong tự nhiên hơi phình nhẹ ở 1/3 dưới rồi thon nhọn lên đỉnh
      const maxRadius = 2.08 * Math.pow(1 - progress, 0.84) + 0.1;
      const branchesInTier = Math.max(5, Math.round(15 * (1 - progress * 0.68)));

      for (let b = 0; b < branchesInTier; b++) {
        const baseAngle = (b / branchesInTier) * Math.PI * 2 + tier * 0.47;
        const yaw = baseAngle + (Math.random() - 0.5) * 0.24;
        const branchLen = maxRadius * (0.86 + Math.random() * 0.26);

        // Cành gỗ chính cho các tầng dưới và giữa
        const pitch =
        Math.PI * (0.46 - progress * 0.24) + (Math.random() - 0.5) * 0.12;

        const roll = (Math.random() - 0.5) * 0.45;
        const scaleW = branchLen * (0.68 + Math.random() * 0.22);
        const scaleL = branchLen * (1.05 + Math.random() * 0.16);

        if (progress < 0.78 && b % 2 === 0) {
          const woodLength = branchLen * 0.72;

          const bGeo = new THREE.CylinderGeometry(
            0.003,
            0.014,
            woodLength,
            6,
            6
          );
          bGeo.translate(0, woodLength / 2, 0);
          const positions = bGeo.attributes.position;

          for (let i = 0; i < positions.count; i++) {
            const t = positions.getY(i) / woodLength;
            const bend = t * t * woodLength * 0.12;

            positions.setZ(i, positions.getZ(i) - bend);
          }
          bGeo.computeVertexNormals();

          const bMech = new THREE.Mesh(bGeo, branchWoodMat);
          bMech.position.set(0, y, 0);

          bMech.rotation.set(pitch, yaw, roll, 'YXZ');

          bMech.castShadow = true;
          bMech.receiveShadow = true;

          treeGroup.add(bMech);
        }
        frondsData.push({
          pos: new THREE.Vector3(0, y, 0),
          rot: new THREE.Euler(pitch, yaw, roll, 'YXZ'),
          scale: new THREE.Vector3(scaleW, scaleL, scaleW),
          color: new THREE.Color().setHSL(
            0.33 + (Math.random() - 0.5) * 0.03,
            0.55 + Math.random() * 0.14,
            0.22 + progress * 0.1 + Math.random() * 0.05
          ),
        });

        // Các nhánh lá kim phụ đan xen chéo góc để tạo độ xòe 3D dày dặn như cây thật
        const subCount = progress < 0.65 ? 3 : 2;
        for (let s = 0; s < subCount; s++) {
          const distRatio = 0.28 + s * 0.26;
          const subSide = s % 2 === 0 ? 1 : -1;
          const subYaw = yaw + subSide * (0.38 + Math.random() * 0.22);
          const subPitch = pitch + (Math.random() - 0.45) * 0.22;
          const subRoll = subSide * (0.28 + Math.random() * 0.35);

          const startOffset = new THREE.Vector3(0, distRatio * branchLen, 0).applyEuler(
            new THREE.Euler(pitch, yaw, 0, 'YXZ')
          );

          const subLen = branchLen * (0.62 - distRatio * 0.28);
          frondsData.push({
            pos: new THREE.Vector3(0, y, 0).add(startOffset),
            rot: new THREE.Euler(subPitch, subYaw, subRoll, 'YXZ'),
            scale: new THREE.Vector3(subLen * 0.78, subLen * 1.05, subLen * 0.78),
            color: new THREE.Color().setHSL(
              0.34 + (Math.random() - 0.5) * 0.035,
              0.52 + Math.random() * 0.15,
              0.24 + progress * 0.11 + Math.random() * 0.05
            ),
          });
        }
      }
    }

    // Chỏm ngọn thẳng đứng trên đỉnh cây
    for (let topI = 0; topI < 8; topI++) {
      const a = (topI / 8) * Math.PI * 2;
      frondsData.push({
        pos: new THREE.Vector3(0, baseY + treeHeight - 0.28, 0),
        rot: new THREE.Euler(0.18 + Math.random() * 0.12, a, (Math.random() - 0.5) * 0.2, 'YXZ'),
        scale: new THREE.Vector3(0.24, 0.46, 0.24),
        color: new THREE.Color().setHSL(0.34, 0.56, 0.3),
      });
    }

    const frondInstanced = new THREE.InstancedMesh(frondGeo, frondMat, frondsData.length);
    frondInstanced.castShadow = true;
    frondInstanced.receiveShadow = true;

    frondsData.forEach((item, idx) => {
      dummy.position.copy(item.pos);
      dummy.rotation.copy(item.rot);
      dummy.scale.copy(item.scale);
      dummy.updateMatrix();
      frondInstanced.setMatrixAt(idx, dummy.matrix);
      frondInstanced.setColorAt(idx, item.color);
    });
    frondInstanced.instanceMatrix.needsUpdate = true;
    if (frondInstanced.instanceColor) frondInstanced.instanceColor.needsUpdate = true;
    treeGroup.add(frondInstanced);

    /**
     * =========================================================================
     * 5. NGÔI SAO VÀNG 3D VÁT CẠNH & HÀO QUANG TRÊN ĐỈNH CÂY
     * =========================================================================
     */
    function createBeveledStarGeometry(outerR = 0.34, innerR = 0.145, depth = 0.09) {
      const shape = new THREE.Shape();
      const points = 5;
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();

      const extrudeSettings = {
        depth,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.032,
        bevelThickness: 0.035,
      };
      const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
      geo.center();
      return geo;
    }

    const starGroup = new THREE.Group();
    starGroup.position.set(0, baseY + treeHeight + 0.18, 0);
    treeGroup.add(starGroup);

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe07d,
      emissive: 0xffb732,
      emissiveIntensity: 1.85,
      metalness: 0.85,
      roughness: 0.18,
    });
    const starMesh = new THREE.Mesh(createBeveledStarGeometry(), starMat);
    starGroup.add(starMesh);

    const starPointLight = new THREE.PointLight(0xffcf6b, 4.5, 6.5, 1.5);
    starGroup.add(starPointLight);

    const glowSpriteTex = createSoftGlowSpriteTexture();
    const starHaloMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: 0xffd573,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starHalo = new THREE.Sprite(starHaloMat);
    starHalo.scale.set(1.9, 1.9, 1);
    starGroup.add(starHalo);

    /**
     * =========================================================================
     * 6. DÂY RUY BĂNG NHUNG ĐỎ VIỀN VÀNG & ĐÈN LED ĐOM ĐÓM XOẮN ỐC
     * =========================================================================
     */
    // 6.1. Dải ruy băng uốn lượn tự nhiên quanh tán cây
    const ribbonPoints = [];
    const ribbonTurns = 4.6;
    const ribbonSteps = 160;
    for (let i = 0; i <= ribbonSteps; i++) {
      const t = i / ribbonSteps;
      const y = baseY + 0.55 + t * (treeHeight - 0.9);
      const r = (2.06 * Math.pow(1 - t, 0.84) + 0.16) * 0.97;
      const angle = t * Math.PI * 2 * ribbonTurns;
      ribbonPoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPoints);

    // Dựng hình học dải ruy băng dẹt hướng mặt ra ngoài
    const ribbonSegs = 220;
    const ribbonWidth = 0.085;
    const ribbonPositions = [];
    const ribbonNormals = [];
    const ribbonIndices = [];

    for (let i = 0; i <= ribbonSegs; i++) {
      const u = i / ribbonSegs;
      const pt = ribbonCurve.getPointAt(u);
      const tangent = ribbonCurve.getTangentAt(u);
      const radialOut = new THREE.Vector3(pt.x, 0, pt.z).normalize();
      const upVec = new THREE.Vector3().crossVectors(tangent, radialOut).normalize();

      const pTop = pt.clone().addScaledVector(upVec, ribbonWidth * 0.5);
      const pBot = pt.clone().addScaledVector(upVec, -ribbonWidth * 0.5);

      ribbonPositions.push(pTop.x, pTop.y, pTop.z, pBot.x, pBot.y, pBot.z);
      ribbonNormals.push(radialOut.x, radialOut.y, radialOut.z, radialOut.x, radialOut.y, radialOut.z);

      if (i < ribbonSegs) {
        const idx = i * 2;
        ribbonIndices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }

    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPositions, 3));
    ribbonGeo.setAttribute('normal', new THREE.Float32BufferAttribute(ribbonNormals, 3));
    ribbonGeo.setIndex(ribbonIndices);

    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: 0x9e1922,
      roughness: 0.42,
      metalness: 0.15,
      sheen: 1.0,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffb86c),
      side: THREE.DoubleSide,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.castShadow = true;
    treeGroup.add(ribbonMesh);

    // 6.2. Hàng trăm bóng đèn LED nhỏ xoắn ốc + dây dẫn mảnh
    const ledCount = 260;
    const ledTurns = 8.2;
    const ledWirePts = [];
    const ledData = [];

    const bulbGeo = new THREE.SphereGeometry(0.025, 10, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulbInstanced = new THREE.InstancedMesh(bulbGeo, bulbMat, ledCount);

    const ledPaletteWarm = [0xffdf8e, 0xffc65c, 0xffe8ad, 0xffb347];
    const ledPaletteFrost = [0xdbeafe, 0x93c5fd, 0xfef3c7, 0xe0f2fe];

    for (let i = 0; i < ledCount; i++) {
      const t = i / (ledCount - 1);
      const y = baseY + 0.44 + t * (treeHeight - 0.66) + Math.sin(i * 1.7) * 0.03;
      const baseR = 2.05 * Math.pow(1 - t, 0.84) + 0.13;
      const r = baseR * (0.86 + (i % 3) * 0.065);
      const angle = t * Math.PI * 2 * ledTurns + 0.7;

      const pos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      ledWirePts.push(pos);

      const hex = ledPaletteWarm[i % ledPaletteWarm.length];
      ledData.push({
        pos,
        phase: Math.random() * Math.PI * 2,
        speed: 1.6 + Math.random() * 2.4,
        warmColor: new THREE.Color(hex),
        frostColor: new THREE.Color(ledPaletteFrost[i % ledPaletteFrost.length]),
      });

      dummy.position.copy(pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bulbInstanced.setMatrixAt(i, dummy.matrix);
      bulbInstanced.setColorAt(i, ledData[i].warmColor.clone().multiplyScalar(3.2));
    }
    bulbInstanced.instanceMatrix.needsUpdate = true;
    if (bulbInstanced.instanceColor) bulbInstanced.instanceColor.needsUpdate = true;
    treeGroup.add(bulbInstanced);

    // Dây đồng tối mảnh nối các bóng đèn LED
    const wireCurve = new THREE.CatmullRomCurve3(ledWirePts);
    const wireGeo = new THREE.TubeGeometry(wireCurve, 280, 0.0045, 4, false);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x162418, roughness: 0.7 });
    treeGroup.add(new THREE.Mesh(wireGeo, wireMat));

    /**
     * =========================================================================
     * 7. QUẢ CHÂU THỦY TINH CAO CẤP (CLEARCOAT PBR) & MÓC TREO KIM LOẠI
     * =========================================================================
     */
    const baubleMaterials = [
      // Đỏ Ruby bóng bẩy
      new THREE.MeshPhysicalMaterial({
        color: 0xb8141e,
        metalness: 0.25,
        roughness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.5,
      }),
      // Vàng Champagne kim loại
      new THREE.MeshPhysicalMaterial({
        color: 0xd9a441,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.6,
      }),
      // Trắng ngọc trai ánh xà cừ
      new THREE.MeshPhysicalMaterial({
        color: 0xf4efe6,
        metalness: 0.12,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.4,
      }),
      // Xanh ngọc lục bảo sâu
      new THREE.MeshPhysicalMaterial({
        color: 0x0f5e3c,
        metalness: 0.35,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.5,
      }),
    ];

    const capMat = new THREE.MeshStandardMaterial({
      color: 0xe6c16c,
      metalness: 0.92,
      roughness: 0.22,
    });

    const baubleGeo = new THREE.SphereGeometry(1, 28, 28);
    const capGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.26, 12);
    const ringGeo = new THREE.TorusGeometry(0.14, 0.032, 8, 16);

    const ornamentCount = 68;
    const ornaments = [];

    for (let i = 0; i < ornamentCount; i++) {
      const t = 0.06 + (i / ornamentCount) * 0.84;
      const y = baseY + 0.45 + t * (treeHeight - 0.72);
      const outerR = 2.02 * Math.pow(1 - t, 0.84) + 0.1;
      const r = outerR * (0.88 + (i % 3) * 0.05);
      // Góc vàng (Golden Angle) giúp phân bố quả châu tự nhiên không bị thẳng hàng
      const angle = i * 2.39996 + Math.sin(i) * 0.2;

      const radius = (0.095 + (1 - t) * 0.045) * (0.88 + (i % 4) * 0.08);
      const holder = new THREE.Group();
      holder.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);

      const sphere = new THREE.Mesh(baubleGeo, baubleMaterials[i % baubleMaterials.length]);
      sphere.scale.setScalar(radius);
      sphere.castShadow = true;
      sphere.receiveShadow = true;
      holder.add(sphere);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.scale.setScalar(radius);
      cap.position.y = radius * 1.02;
      holder.add(cap);

      const ring = new THREE.Mesh(ringGeo, capMat);
      ring.scale.setScalar(radius);
      ring.position.y = radius * 1.22;
      holder.add(ring);

      treeGroup.add(holder);
      ornaments.push({
        mesh: holder,
        phase: Math.random() * Math.PI * 2,
        amp: 0.018 + Math.random() * 0.015,
      });
    }

    /**
     * =========================================================================
     * 8. MẶT ĐẤT TUYẾT PHỦ, THẢM GỐC CÂY & NHỮNG HỘP QUÀ RUY BĂNG LỤA
     * =========================================================================
     */
    const snowTex = createSnowFloorTexture();
    const groundGeo = new THREE.CircleGeometry(TOWN_RADIUS + 55, 192);
    const groundMat = new THREE.MeshStandardMaterial({
      map: snowTex,
      roughness: 0.82,
      metalness: 0.04,
      color: 0xaec2de,
      envMapIntensity: 0.25,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
    addValley(scene, TOWN_RADIUS);

    // Thảm vải nhung tròn dưới gốc cây
    const skirtGeo = new THREE.CylinderGeometry(1.75, 1.85, 0.045, 48);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x7a161d,
      roughness: 0.88,
    });
    const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    skirtMesh.position.y = 0.022;
    skirtMesh.receiveShadow = true;
    scene.add(skirtMesh);

    // Viền lông trắng quanh thảm gốc cây
    const trimGeo = new THREE.TorusGeometry(1.8, 0.055, 12, 64);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.92 });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.rotation.x = Math.PI / 2;
    trimMesh.position.y = 0.04;
    trimMesh.receiveShadow = true;
    scene.add(trimMesh);

    // Các hộp quà gói giấy mỹ thuật & nơ lụa quanh gốc cây
    function createGiftBox(w, h, d, boxColor, ribbonColor) {
      const g = new THREE.Group();

      const boxMat = new THREE.MeshStandardMaterial({
        color: boxColor,
        roughness: 0.45,
        metalness: 0.08,
      });
      const ribMat = new THREE.MeshPhysicalMaterial({
        color: ribbonColor,
        roughness: 0.28,
        metalness: 0.35,
        clearcoat: 0.6,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 0.16, d * 1.04), boxMat);
      lid.position.y = h * 0.94;
      lid.castShadow = true;
      g.add(lid);

      const ribW = Math.min(w, d) * 0.16;
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, h * 1.03, ribW), ribMat);
      rib1.position.y = h * 0.51;
      g.add(rib1);

      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(ribW, h * 1.03, d * 1.05), ribMat);
      rib2.position.y = h * 0.51;
      g.add(rib2);

      // Nơ ruy băng 2 cánh trên nắp hộp
      const bowGeo = new THREE.TorusGeometry(ribW * 1.15, ribW * 0.28, 8, 16);
      const bow1 = new THREE.Mesh(bowGeo, ribMat);
      bow1.position.set(-ribW * 0.85, h * 1.05, 0);
      bow1.rotation.set(0.3, 0.2, 0.5);
      g.add(bow1);

      const bow2 = new THREE.Mesh(bowGeo, ribMat);
      bow2.position.set(ribW * 0.85, h * 1.05, 0);
      bow2.rotation.set(-0.3, -0.2, -0.5);
      g.add(bow2);

      return g;
    }

    const giftsConfig = [
      { w: 0.54, h: 0.42, d: 0.54, pos: [1.05, 0.04, 0.85], rotY: 0.4, c: 0xb91c1c, r: 0xfcd34d },
      { w: 0.42, h: 0.34, d: 0.38, pos: [1.38, 0.04, 0.38], rotY: -0.35, c: 0xf5efe6, r: 0x991b1b },
      { w: 0.58, h: 0.36, d: 0.46, pos: [-1.1, 0.04, 0.72], rotY: 0.65, c: 0x14532d, r: 0xfde68a },
      { w: 0.36, h: 0.48, d: 0.36, pos: [-0.72, 0.04, 1.15], rotY: -0.2, c: 0xd97706, r: 0xfffbeb },
      { w: 0.48, h: 0.32, d: 0.48, pos: [0.15, 0.04, -1.28], rotY: 0.25, c: 0x7f1d1d, r: 0xfbbf24 },
      { w: 0.38, h: 0.38, d: 0.38, pos: [-0.95, 0.04, -0.92], rotY: 0.8, c: 0x1e3a5f, r: 0xe2e8f0 },
    ];
    giftsConfig.forEach((cfg) => {
      const box = createGiftBox(cfg.w, cfg.h, cfg.d, cfg.c, cfg.r);
      box.position.set(...cfg.pos);
      box.rotation.y = cfg.rotY;
      scene.add(box);
    });

    /**
     * =========================================================================
     * 8.5. NGÔI LÀNG GIÁNG SINH XUNG QUANH: NHÀ GỖ MÁI TUYẾT, ĐÈN ĐƯỜNG & NGƯỜI TUYẾT
     * =========================================================================
     */
    const villageGroup = new THREE.Group();
    scene.add(villageGroup);

    const smokePuffs = [];

    const createCozyCottage = createCottageBuilder(renderer);
    const lampGlowMat = new THREE.SpriteMaterial({ map: createSoftGlowSpriteTexture(), color: 0xffd4a0,
      transparent: true, opacity: .16, depthWrite: false, toneMapped: false });


    // Dựng cột đèn đường cổ điển phát sáng ấm áp quanh quảng trường
    function createVintageLampPost() {
      const postGroup = new THREE.Group();
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.78,
        roughness: 0.32,
      });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.35, 12), ironMat);
      base.position.y = 0.175;
      postGroup.add(base);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 2.55, 10), ironMat);
      pole.position.y = 1.45;
      pole.castShadow = true;
      postGroup.add(pole);

      for (let corner = 0; corner < 4; corner++) {
        const angle = corner * Math.PI / 2 + Math.PI / 4;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(.02, .33, .02), ironMat);
        rail.position.set(Math.cos(angle) * .13, 2.82, Math.sin(angle) * .13); postGroup.add(rail);
      }

      const lanternGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.09, 0.26, 6),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(1.4), toneMapped: false })
      );
      lanternGlass.position.y = 2.82;
      postGroup.add(lanternGlass);
      const glow = new THREE.Sprite(lampGlowMat); glow.position.set(0, 2.82, 0); glow.scale.setScalar(.95); postGroup.add(glow);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6), ironMat);
      cap.position.y = 3.06;
      postGroup.add(cap);

      const lampLight = new THREE.PointLight(0xffca6b, 2.4, 7.5, 1.6);
      lampLight.position.set(0, 2.75, 0);
      postGroup.add(lampLight);

      return postGroup;
    }

    // Dựng chú người tuyết 3D dễ thương đội mũ len & quàng khăn đỏ
    function createSnowmanCharacter() {
      const sm = new THREE.Group();
      const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
      const coalMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
      const scarfMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });

      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 18), snowMat);
      bot.position.y = 0.4;
      bot.castShadow = true;
      sm.add(bot);

      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 18), snowMat);
      mid.position.y = 0.98;
      mid.castShadow = true;
      sm.add(mid);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 18), snowMat);
      head.position.y = 1.44;
      head.castShadow = true;
      sm.add(head);

      // Khăn quàng cổ đỏ
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 18), scarfMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.24;
      sm.add(scarf);

      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.04), scarfMat);
      scarfTail.position.set(0.14, 1.08, 0.18);
      scarfTail.rotation.z = -0.2;
      sm.add(scarfTail);

      // Mũ chóp đen
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), coalMat);
      hatBrim.position.y = 1.63;
      sm.add(hatBrim);

      const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.28, 16), coalMat);
      hatTop.position.y = 1.78;
      sm.add(hatTop);

      // Mũi cà rốt & mắt than
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.038, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.44, 0.29);
      sm.add(nose);

      [-0.075, 0.075].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), coalMat);
        eye.position.set(ex, 1.5, 0.21);
        sm.add(eye);
      });

      // Hai cánh tay cành cây
      const twigMat = new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.9 });
      [-1, 1].forEach((side) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.52, 6), twigMat);
        arm.position.set(side * 0.44, 1.06, 0.04);
        arm.rotation.z = -side * 0.95;
        sm.add(arm);
      });

      return sm;
    }

    // Dựng đoạn hàng rào gỗ phủ tuyết trang trí quanh khuôn viên
    function createSnowyFenceSegment(length = 2.6) {
      const fence = new THREE.Group();
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
      const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });

      const posts = 4;
      for (let i = 0; i < posts; i++) {
        const x = -length / 2 + (i / (posts - 1)) * length;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), woodMat);
        post.position.set(x, 0.36, 0);
        post.castShadow = true;
        fence.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), snowCapMat);
        cap.scale.set(1, 0.65, 1);
        cap.position.set(x, 0.73, 0);
        fence.add(cap);
      }

      [0.26, 0.54].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(length + 0.1, 0.07, 0.05), woodMat);
        rail.position.set(0, ry, 0);
        fence.add(rail);
      });

      return fence;
    }

    // Hai khu nhà quanh quảng trường, chừa đường đi giữa các lô.
    const cottagesLayout = townPlots();
    const townHomes = [];

    const smokeSpriteMat = new THREE.SpriteMaterial({
      map: createSoftGlowSpriteTexture(),
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const houseStyles = [
      {
        architecture: 'timber',
        width: 4,
        height: 1.9,
        depth: 2.8,
        roofRatio: 0.45,
        hasAtticWindow: false,
        doorColor: 0x49382f,
      },
      {
        architecture: 'plaster',
        width: 2.6,
        height: 2.6,
        depth: 2.5,
        roofRatio: 0.85,
        hasAtticWindow: true,
        doorColor: 0x39443d,
      },
      {
        architecture: 'stone',
        width: 2.9,
        height: 1.8,
        depth: 3.6,
        roofRatio: 0.6,
        hasAtticWindow: true,
        doorColor: 0x55413a,
      }


    ]
    


    const cottageTemplates = new Map();
    cottagesLayout.forEach((cfg, idx) => {
      const style = houseStyles[idx % houseStyles.length];
      const templateKey = `${idx % houseStyles.length}:${cfg.wall}:${cfg.porch}`;
      if (!cottageTemplates.has(templateKey)) cottageTemplates.set(templateKey, createCozyCottage({
        architecture: style.architecture,
        variant: idx % 3,
        width: style.width,
        height: style.height,
        depth: style.depth,
        roofRatio: style.roofRatio,
        hasAtticWindow: style.hasAtticWindow,
        doorColor: style.doorColor,
        wallColor: cfg.wall,
        roofColor: cfg.roof,
        hasPorchLight: cfg.porch,
        chimneyScale: 1.65,
      }));
      const template = cottageTemplates.get(templateKey);
      const house = template.house.clone(true), chimneyTopLocal = template.chimneyTopLocal;
      const houseScale = 1.45;
      house.scale.setScalar(houseScale);
      house.position.set(cfg.x, 0, cfg.z);
      // Hướng mặt tiền ngôi nhà nhìn vào trung tâm cây thông
      house.lookAt(0, 0, 0);
      villageGroup.add(house);

      // Tạo làn khói trắng nhẹ bay lên từ ống khói mỗi ngôi nhà
      house.updateMatrixWorld(true);
      const chimneyWorld = chimneyTopLocal.clone().applyMatrix4(house.matrixWorld);
      townHomes.push({ id: cfg.id, house, chimney: chimneyWorld, width: style.width,
        depth: style.depth, height: style.height, scale: houseScale, ring: cfg.ring });
      for (let p = 0; p < (idx < 30 ? 3 : 1); p++) {
        const puff = new THREE.Sprite(smokeSpriteMat);
        puff.position.copy(chimneyWorld);
        puff.scale.setScalar(0.45);
        villageGroup.add(puff);
        smokePuffs.push({
          sprite: puff,
          origin: chimneyWorld.clone(),
          offset: (p / 3) + idx * 0.17,
          speed: 0.22 + (idx % 3) * 0.04,
        });
      }
    });

    const town = decorateTown({ group: villageGroup, homes: townHomes, createLamp: createVintageLampPost, needleMap, needleBump });

    // Đặt 4 cột đèn đường cổ điển quanh lối đi quảng trường
    [
      [-3.6, -8.8],
      [3.6, -8.8],
      [-3.6, 8.8],
      [3.6, 8.8],
    ].forEach(([lx, lz]) => {
      const lamp = createVintageLampPost();
      lamp.position.set(lx, 0, lz);
      villageGroup.add(lamp);
      town.lamps.push({ x: lx, z: lz });
      town.obstacles.push({ x: lx, z: lz, radius: .22 });
    });

    addGroundLight(scene, town.lamps);

    // Đặt 2 chú người tuyết cạnh lối đi trước cây thông
    const snowman1 = createSnowmanCharacter();
    snowman1.position.set(-3.1, 0, 3.2);
    snowman1.rotation.y = 0.55;
    villageGroup.add(snowman1);

    const snowman2 = createSnowmanCharacter();
    snowman2.scale.setScalar(0.84);
    snowman2.position.set(3.4, 0, 2.9);
    snowman2.rotation.y = -0.65;
    villageGroup.add(snowman2);
    town.obstacles.push({ x: -3.1, z: 3.2, radius: .45 }, { x: 3.4, z: 2.9, radius: .4 });

    // Đặt các đoạn hàng rào gỗ phủ tuyết tạo điểm nhấn quanh quảng trường
    [
      { x: -6.4, z: -1.8, rotY: Math.PI * 0.42 },
      { x: 6.5, z: -1.5, rotY: -Math.PI * 0.42 },
      { x: -2.2, z: -6.8, rotY: 0.15 },
      { x: 2.4, z: -6.7, rotY: -0.15 },
    ].forEach((f) => {
      const seg = createSnowyFenceSegment(2.6);
      seg.position.set(f.x, 0, f.z);
      seg.rotation.y = f.rotY;
      villageGroup.add(seg);
    });

    /**
     * =========================================================================
     * 9. BẦU TRỜI NGÀN SAO, MẶT TRĂNG TRÒN & ÔNG GIÀ NOEL CÙNG TUẦN LỘC BAY QUA
     * =========================================================================
     */

    // 9.1. Ngàn sao lấp lánh trên vòm trời đêm
    const bgStarsCount = 650;
    const bgStarsGeo = new THREE.BufferGeometry();
    const bgStarsPos = new Float32Array(bgStarsCount * 3);
    for (let i = 0; i < bgStarsCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.88); // Chỉ phân bố phía trên đường chân trời
      const radius = 540 + Math.random() * 60;
      bgStarsPos[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
      bgStarsPos[i * 3 + 1] = Math.cos(phi) * radius + 1.5;
      bgStarsPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
    }
    bgStarsGeo.setAttribute('position', new THREE.BufferAttribute(bgStarsPos, 3));
    const bgStarsMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      map: glowSpriteTex,
      size: 3.3, fog: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bgStarsSystem = new THREE.Points(bgStarsGeo, bgStarsMat);
    scene.add(bgStarsSystem);

    // 9.2. Mặt trăng tròn tỏa sáng dịu trên bầu trời đêm
    const moonGroup = new THREE.Group();
    const moonOffset = new THREE.Vector3(-11.5, 6.6, -26).multiplyScalar(18);
    moonGroup.scale.setScalar(14);
    scene.add(moonGroup);

    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false })
    );
    moonGroup.add(moonMesh);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: 0xffe9a3, fog: false,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    moonHalo.scale.set(9.5, 9.5, 1);
    moonGroup.add(moonHalo);

    // 9.3. Dựng mô hình 3D Ông già Noel ngồi xe trượt tuyết & đàn 4 chú tuần lộc
    const { ensemble: santaEnsemble, reindeerList, eyeAnchor, santaHead, santaRig } = createSantaSleighEnsemble();
    scene.add(santaEnsemble);

    // Vùng chạm vô hình rộng quanh xe trượt tuyết & tuần lộc để bấm trúng dễ dàng cả trên chuột và cảm ứng
    const santaHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 2.1, 1.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    santaHitbox.position.set(1.4, 0.65, 0);
    santaEnsemble.add(santaHitbox);

    // Dải bụi sao phép thuật (Golden Stardust Trail) bay theo sau xe của Ông già Noel
    const trailCount = 90;
    const trailGeo = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(trailCount * 3);
    const trailAges = new Float32Array(trailCount);
    for (let i = 0; i < trailCount; i++) {
      trailPositions[i * 3] = 0;
      trailPositions[i * 3 + 1] = -50;
      trailPositions[i * 3 + 2] = 0;
      trailAges[i] = i / trailCount;
    }
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.PointsMaterial({
      color: 0xffdf78,
      map: glowSpriteTex,
      size: 0.34,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const santaTrailSystem = new THREE.Points(trailGeo, trailMat);
    scene.add(santaTrailSystem);

    // 9.4. Hệ thống tuyết rơi nhẹ nhàng trong đêm
    const snowCount = 900;
    const snowGeo = new THREE.BufferGeometry();
    const snowPositions = new Float32Array(snowCount * 3);
    const snowVelocities = new Float32Array(snowCount * 3);

    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 24;
      snowPositions[i * 3 + 1] = Math.random() * 13;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 24;

      snowVelocities[i * 3] = (Math.random() - 0.5) * 0.22;
      snowVelocities[i * 3 + 1] = 0.55 + Math.random() * 0.85;
      snowVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: glowSpriteTex,
      size: 0.095,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const snowSystem = new THREE.Points(snowGeo, snowMat);
    scene.add(snowSystem);

    /**
     * =========================================================================
     * 10. ĐIỀU KHIỂN TRẠNG THÁI GIAO DIỆN TỐI GIẢN
     * =========================================================================
     */
    const state = {
      mood: 'starlight', // Mặc định Đêm trăng sao
      twinkle: 'sparkle', // Mặc định đèn Lấp lánh như ảnh mẫu
      snow: true,
      santaEnabled: true,
      cameraMode: 'free',
      santaProgress: 0.18, // Bắt đầu ở vị trí dễ nhìn thấy ngay khi mở trang
      trailCursor: 0,
      autoReturnStart: new THREE.Vector3(),
      autoReturnT: 1,
      // Vị trí và hướng xe dùng chung cho góc nhìn thứ nhất và thứ ba.
      sleighPos: new THREE.Vector3(0, 6.2, -9.5),
      sleighYaw: 0,
      sleighPitch: 0,
      sleighRoll: 0,
      keys: {
        left: false,
        right: false,
        up: false,
        down: false,
        boost: false,
      },
    };

    santaEnsemble.position.copy(getSantaFlightPosition(state.santaProgress));
    const initialFlightDirection = getSantaFlightPosition(state.santaProgress + 0.008)
      .sub(santaEnsemble.position).normalize();
    santaEnsemble.rotation.set(0,
      Math.atan2(-initialFlightDirection.z, initialFlightDirection.x),
      Math.asin(THREE.MathUtils.clamp(initialFlightDirection.y, -0.5, 0.5)), 'YXZ');
    const cameraRig = new SleighCameraRig(camera, controls, {
      ensemble: santaEnsemble, eyeAnchor, santaHead,
    });
    const wishLayer = new WishOrnamentLayer({ treeGroup, camera, renderer, treeHeight, baseY,
      onPick: (id) => treeExperience.openWish(id) });
    const treeExperience = mountTreeExperience({ onTreeChange: (tree) => {
      wishLayer.setTree(tree);
      ornaments.forEach(({ mesh }) => { mesh.visible = !tree || tree.is_public; });
      state.mood = tree?.theme || 'starlight';
      scene.background = backdropPresets[state.mood] || backdropPresets.starlight;
    } });
    let townPlayer;
    const hitSquareTree = createTownTreePicker({ treeGroup, camera, canvas: renderer.domElement, treeHeight, baseY, homes: town.homes });
    const flightControls = bindFlightControls({ state, cameraRig, camera, renderer, container,
      santaEnsemble, santaTrailSystem,
      onScenePick: (x, y) => {
        if (!hitSquareTree(x, y) && !wishLayer.hit(x, y)) return false;
        treeExperience.composeFromTree(); return true;
      },
      onSceneHover: (x, y) => hitSquareTree(x, y),
      onModeChange: (mode) => { treeExperience.setFlightMode(mode); townPlayer?.onFlightMode(mode); },
      isInterfaceOpen: () => treeExperience.isDialogOpen() || Boolean(townPlayer?.isDialogOpen()),
      isInputBlocked: () => Boolean(townPlayer?.walking),
      beforeModeChange: (mode) => { if (mode !== 'free') townPlayer?.leaveWalk(); },
    });
    townPlayer = new TownPlayer({ scene, camera, controls, state, flightControls, santaEnsemble, santaRig, town, treeExperience });
    batchTownGeometry(villageGroup);

    /**
     * =========================================================================
     * 11. VÒNG LẶP ANIMATION 60FPS & RESPONSIVE RESIZE
     * =========================================================================
     */
    // Giảm độ sáng tổng thể của cảnh để tạo cảm giác ấm áp hơn, tránh bị chói mắt khi nhìn vào các nguồn sáng
    renderer.toneMappingExposure = 0.85;
    // Giảm cường độ các nguồn đèn
    hemiLight.intensity = 0.35;
    frontKeyLight.intensity = 0.95;
    leftFillLight.intensity = 0.37;
    backRimLight.intensity = 0.55;
    //Giảm độ mạnh của hiệu ứng Bloom để tránh làm mờ các chi tiết nhỏ
    Object.assign(bloomPass, {
      strength: 0.15,
      radius: 0.45,
      threshold: 1.1
    })
    //
    const dimmed = new Set();
    scene.traverse((object) => {
      if (!object.material) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (material.isMeshStandardMaterial && !dimmed.has(material)) {
          dimmed.add(material);
          material.emissiveIntensity *= 0.18;
        }
      });
    });
    const clock = new THREE.Clock();
    const tempColor = new THREE.Color();

    function getSantaFlightPosition(u) {
      // Quỹ đạo bay lượn vòng cung rộng trên bầu trời đêm phía trên & quanh cây thông
      const angle = (u - 0.5) * Math.PI * 1.45;
      const radiusX = 11.5;
      const radiusZ = 8.5;
      const x = Math.sin(angle) * radiusX;
      const z = -4.5 - Math.cos(angle) * radiusZ;
      const y = 6.3 + Math.sin(u * Math.PI) * 1.55 + Math.sin(u * Math.PI * 4) * 0.22;
      return new THREE.Vector3(x, y, z);
    }

    function animate() {
      requestAnimationFrame(animate);

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();


      // 11.1. Hiệu ứng nhấp nháy đèn LED trên cây
      for (let i = 0; i < ledCount; i++) {
        const item = ledData[i];
        const baseColor = state.mood === 'aurora' ? item.frostColor : item.warmColor;
        let intensity = 2.8;

        if (state.twinkle === 'gentle') {
          intensity = 2.2 + Math.sin(elapsed * item.speed + item.phase) * 1.1;
        } else if (state.twinkle === 'sparkle') {
          const wave = Math.sin(elapsed * (item.speed * 2.4) + item.phase);
          intensity = wave > 0.55 ? 4.2 : 1.1;
        } else {
          intensity = 2.85;
        }

        tempColor.copy(baseColor).multiplyScalar(intensity);
        bulbInstanced.setColorAt(i, tempColor);
      }
      if (bulbInstanced.instanceColor) bulbInstanced.instanceColor.needsUpdate = true;

      // Nhịp thở ánh sáng ấm bên trong tán thông & ngôi sao đỉnh
      const pulse = 1 + Math.sin(elapsed * 2.1) * 0.12;
      starHalo.scale.set(1.9 * pulse, 1.9 * pulse, 1);
      starMesh.rotation.y = Math.sin(elapsed * 0.7) * 0.25;

      // Sao đêm lấp lánh nhẹ
      bgStarsMat.opacity = 0.75 + Math.sin(elapsed * 1.5) * 0.18;

      // 11.2. Đung đưa cực nhẹ cho các quả châu treo trên đầu cành
      for (let i = 0; i < ornaments.length; i++) {
        const o = ornaments[i];
        o.mesh.rotation.z = Math.sin(elapsed * 1.4 + o.phase) * o.amp;
        o.mesh.rotation.x = Math.cos(elapsed * 1.1 + o.phase) * o.amp * 0.7;
      }

      // 11.2b. Làn khói trắng bay lên từ ống khói các ngôi nhà gỗ
      for (let i = 0; i < smokePuffs.length; i++) {
        const sp = smokePuffs[i];
        const cycle = (elapsed * sp.speed + sp.offset) % 1;
        sp.sprite.position.set(
          sp.origin.x + Math.sin(elapsed * 0.9 + i) * 0.28 * cycle + cycle * 0.35,
          sp.origin.y + cycle * 2.1,
          sp.origin.z + Math.cos(elapsed * 0.7 + i) * 0.22 * cycle
        );
        const s = 0.35 + cycle * 0.85;
        sp.sprite.scale.set(s, s, 1);
      }

      // 11.3. Chuyển động Ông già Noel & đàn tuần lộc bay trên bầu trời đêm + rải bụi sao
      if (state.santaEnabled) {
        let currPos;
        let isBoosting = false;

        if (state.cameraMode !== 'free') {
          // Chế độ người dùng tự lái đàn tuần lộc trên bầu trời đêm
          const { turn: turnInput, climb: climbInput } = flightControls.axes();
          isBoosting = state.keys.boost;

          const turnSpeed = 1.35;
          state.sleighYaw += turnInput * turnSpeed * delta;

          // Nghiêng cánh xe mượt mà khi rẽ trái/phải & ngóc đầu khi bay lên/xuống
          const targetRoll = -turnInput * 0.28;
          const targetPitch = climbInput * 0.24;
          state.sleighRoll = THREE.MathUtils.lerp(state.sleighRoll, targetRoll, 0.12);
          state.sleighPitch = THREE.MathUtils.lerp(state.sleighPitch, targetPitch, 0.12);

          const flySpeed = isBoosting ? 9 : 3.2;
          const forwardVec = new THREE.Vector3(Math.cos(state.sleighYaw), 0, -Math.sin(state.sleighYaw));
          state.sleighPos.addScaledVector(forwardVec, flySpeed * delta);
          state.sleighPos.y = THREE.MathUtils.clamp(
            state.sleighPos.y + climbInput * 1.9 * delta,
            4,
            24
          );

          // Tự bẻ lái nhẹ khi xe ra đến rìa bầu trời thị trấn.
          const distFromCenter = Math.hypot(state.sleighPos.x, state.sleighPos.z);
          if (distFromCenter > TOWN_RADIUS - 2) {
            const backAngle = Math.atan2(state.sleighPos.z, -state.sleighPos.x);
            let diff = backAngle - state.sleighYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            state.sleighYaw += diff * 1.8 * delta;
          }

          currPos = state.sleighPos;
          santaEnsemble.position.copy(currPos);
          santaEnsemble.rotation.order = 'YXZ';
          santaEnsemble.rotation.set(state.sleighRoll, state.sleighYaw, state.sleighPitch);

        } else {
          // Chế độ bay tự động chậm rãi trên bầu trời đêm khi quan sát cây thông
          state.santaProgress = (state.santaProgress + delta * 0.024) % 1;
          const orbitPos = getSantaFlightPosition(state.santaProgress);
          state.autoReturnT = Math.min(1, state.autoReturnT + delta * 0.4);
          currPos = state.autoReturnStart.clone().lerp(orbitPos,
            THREE.MathUtils.smoothstep(state.autoReturnT, 0, 1));
          const nextPos = getSantaFlightPosition((state.santaProgress + 0.008) % 1);

          santaEnsemble.position.copy(currPos);
          santaEnsemble.rotation.order = 'YXZ';
          const dir = nextPos.clone().sub(orbitPos).normalize();
          const yaw = Math.atan2(-dir.z, dir.x);
          const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.5, 0.5));
          santaEnsemble.rotation.set(0, yaw, pitch);
        }

        // Chuyển động phi nước đại của 4 chú tuần lộc (chạy nhanh hơn khi tăng tốc)
        const gallopFreq = isBoosting ? 18 : 11;
        for (let i = 0; i < reindeerList.length; i++) {
          const rItem = reindeerList[i];
          const gallop = Math.sin(elapsed * gallopFreq + rItem.phase);
          rItem.group.position.y = rItem.baseY + Math.abs(gallop) * 0.05;
          rItem.group.rotation.z = gallop * 0.09;
          rItem.legs[0].rotation.z = gallop * 0.65;
          rItem.legs[1].rotation.z = gallop * 0.55;
          rItem.legs[2].rotation.z = -gallop * 0.65;
          rItem.legs[3].rotation.z = -gallop * 0.55;
        }

        // Phát hạt bụi sao vàng phía đuôi xe trượt tuyết
        const tailLocal = new THREE.Vector3(-0.7, 0.25, 0);
        santaEnsemble.localToWorld(tailLocal);

        const tArr = trailGeo.attributes.position.array;
        const cIdx = state.trailCursor * 3;
        tArr[cIdx] = tailLocal.x + (Math.random() - 0.5) * 0.28;
        tArr[cIdx + 1] = tailLocal.y + (Math.random() - 0.5) * 0.22;
        tArr[cIdx + 2] = tailLocal.z + (Math.random() - 0.5) * 0.28;
        state.trailCursor = (state.trailCursor + 1) % trailCount;
        trailGeo.attributes.position.needsUpdate = true;
      }

      if (!townPlayer.walking) {
        flightControls.look(delta);
        cameraRig.update(delta);
      }
      townPlayer.update(delta, elapsed);
      scene.fog.density = Math.max(.0015, .0048 / (1 + Math.max(0, camera.position.y - 12) / 50));
      bgStarsSystem.position.copy(camera.position);
      moonGroup.position.copy(camera.position).add(moonOffset);
      // Follow the player with a small shadow frustum, snapping to reduce shimmer.
      const anchor = townPlayer.walking ? townPlayer.position : state.cameraMode === 'free' ? controls.target : state.sleighPos;
      frontKeyLight.target.position.set(Math.round(anchor.x), 0, Math.round(anchor.z));
      frontKeyLight.position.set(75, 110, 90).add(frontKeyLight.target.position);
      wishLayer.update(elapsed);

      // 11.4. Chuyển động tuyết rơi theo gió nhẹ
      if (state.snow) {
        snowSystem.position.set(camera.position.x, Math.max(0, camera.position.y - 6), camera.position.z);
        const posArr = snowGeo.attributes.position.array;
        for (let i = 0; i < snowCount; i++) {
          const idx = i * 3;
          posArr[idx] += (snowVelocities[idx] + Math.sin(elapsed * 0.6 + i) * 0.12) * delta;
          posArr[idx + 1] -= snowVelocities[idx + 1] * delta;
          posArr[idx + 2] += (snowVelocities[idx + 2] + Math.cos(elapsed * 0.5 + i) * 0.12) * delta;

          if (posArr[idx + 1] < 0.05) {
            posArr[idx + 1] = 12.5;
            posArr[idx] = (Math.random() - 0.5) * 24;
            posArr[idx + 2] = (Math.random() - 0.5) * 24;
          }
        }
        snowGeo.attributes.position.needsUpdate = true;
      }

      composer.render();
    }

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    });

    window.addEventListener('load', () => {
      const loader = document.getElementById('loader');
      if (loader) {
        loader.style.opacity = '0';
        setTimeout(() => loader.remove(), 700);
      }
      animate();
      townPlayer.startOnboarding();
    });
