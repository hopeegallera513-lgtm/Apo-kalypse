import * as THREE from 'three';
import { OrientedCollider, PARK_EXIT_PORTAL } from './constants';
import {
  applyAtmosphereGrading,
  colorizeGeometry,
  MaterialPalette,
  ResourceRegistry,
  scaleGeometryUVs,
} from './materials';

export interface PlazaLandmarksContext {
  plazaGroup: THREE.Group;
  parkGroup: THREE.Group;
  palette: MaterialPalette;
  registry: ResourceRegistry;
  lobbyColliders: OrientedCollider[];
  terracottaWalkMat: THREE.Material;
  plazaPavingMat: THREE.Material;
}

function makeSignTexture(
  registry: ResourceRegistry,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = registry.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLetterBlockMaterials(
  registry: ResourceRegistry,
  palette: MaterialPalette
): {
  letterMats: THREE.MeshStandardMaterial[];
  sealFrontMat: THREE.MeshStandardMaterial;
  subtitleBannerMat: THREE.MeshStandardMaterial;
} {
  const letters = ['K', 'I', 'D', 'A', 'P', 'A', 'W', 'A', 'N'];
  const bgHex = ['#e06b4f', '#f2a649', '#efc448', '#6dbb58', '#4ea89e', '#5696cc', '#8f7bc9', '#e07898', '#e87b56'];
  const letterMats = letters.map((ch, idx) => {
    const tex = makeSignTexture(registry, 128, 192, (ctx, w, h) => {
      ctx.fillStyle = bgHex[idx];
      ctx.fillRect(0, 0, w, h);
      // Warm hand-painted bevel frame
      ctx.strokeStyle = 'rgba(255, 248, 228, 0.55)';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      // Soft drop shadow + crisp storybook cream lettering
      ctx.font = '900 108px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(42, 24, 14, 0.34)';
      ctx.fillText(ch, w / 2 + 3, h / 2 + 5);
      ctx.fillStyle = '#fff9ec';
      ctx.fillText(ch, w / 2, h / 2 + 2);
    });
    return applyAtmosphereGrading(
      registry.trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.55,
          metalness: 0.04,
          flatShading: false,
        })
      ),
      palette.atmosphereUniforms,
      { worldPaintScale: 0.04, sunBounce: 0.04 }
    );
  });

  // Authentic Kidapawan City Seal Medallion: Mt. Apo peak, golden sunrise, tropical fruits & banner
  const sealTex = makeSignTexture(registry, 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#faf3e3';
    ctx.fillRect(0, 0, w, h);
    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.fillStyle = '#36759c';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e4af3f';
    ctx.stroke();
    // Sunburst rays behind Mt. Apo
    ctx.fillStyle = '#fbd462';
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 42, 0, Math.PI * 2);
    ctx.fill();
    // Mt. Apo twin-shoulder silhouette
    ctx.fillStyle = '#3e8e55';
    ctx.beginPath();
    ctx.moveTo(28, 178);
    ctx.lineTo(94, 92);
    ctx.lineTo(128, 108);
    ctx.lineTo(164, 84);
    ctx.lineTo(228, 178);
    ctx.closePath();
    ctx.fill();
    // Highland spring river ribbon
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.moveTo(92, 178);
    ctx.quadraticCurveTo(128, 152, 166, 178);
    ctx.lineTo(148, 198);
    ctx.quadraticCurveTo(128, 178, 108, 198);
    ctx.closePath();
    ctx.fill();
    // Bottom scroll
    ctx.fillStyle = '#c85a42';
    ctx.fillRect(46, 192, w - 92, 26);
    ctx.fillStyle = '#fff8e8';
    ctx.font = '800 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KIDAPAWAN', cx, 205);
  });
  const sealFrontMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      map: sealTex,
      roughness: 0.48,
      metalness: 0.08,
      flatShading: false,
    })
  );

  const bannerTex = makeSignTexture(registry, 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#7c482c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f4c763';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fff6de';
    ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CITY OF FRUITS & HIGHLAND SPRINGS', w / 2, h / 2 + 1);
  });
  const subtitleBannerMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.65,
      metalness: 0.06,
      flatShading: false,
    })
  );

  return { letterMats, sealFrontMat, subtitleBannerMat };
}

export function buildKidapawanPlazaLandmarks(ctx: PlazaLandmarksContext): void {
  const { plazaGroup, parkGroup, palette, registry, lobbyColliders, terracottaWalkMat, plazaPavingMat } = ctx;
  const dummy = new THREE.Object3D();

  const createRingGeo = (rInner: number, rOuter: number, segs: number, repeatU = 16): THREE.BufferGeometry => {
    const pos: number[] = [];
    const norm: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const rings = [
      { r: rInner, v: 0 },
      { r: rOuter, v: 1 },
    ];
    for (let j = 0; j < rings.length; j++) {
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = u * Math.PI * 2;
        pos.push(Math.cos(ang) * rings[j].r, 0, Math.sin(ang) * rings[j].r);
        norm.push(0, 1, 0);
        uvs.push(u * repeatU, rings[j].v);
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < segs; i++) {
      idx.push(i, stride + i, stride + i + 1, i, stride + i + 1, i + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    return registry.trackGeo(geo);
  };

  // =========================================================================
  // 1. Continuous Paved Jogging & Strolling Loop + Quadrant Spur Walkways
  // =========================================================================
  const walkRingMat = (terracottaWalkMat as THREE.MeshStandardMaterial).clone();
  walkRingMat.polygonOffset = true;
  walkRingMat.polygonOffsetFactor = -1;
  walkRingMat.polygonOffsetUnits = -1;
  registry.trackMat(walkRingMat);

  const jogLoop = new THREE.Mesh(createRingGeo(31.8, 35.4, 64, 24), walkRingMat);
  jogLoop.position.set(0, 0.505, 0);
  jogLoop.receiveShadow = true;
  plazaGroup.add(jogLoop);

  // Cream sandstone curb edging bordering the jogging track
  const jogCurbInner = new THREE.Mesh(
    colorizeGeometry(createRingGeo(31.45, 31.85, 64, 18), 0xe6d0b1, 0.02, registry),
    palette.stone
  );
  jogCurbInner.position.set(0, 0.515, 0);
  jogCurbInner.receiveShadow = true;

  const jogCurbOuter = new THREE.Mesh(
    colorizeGeometry(createRingGeo(35.35, 35.75, 64, 18), 0xe6d0b1, 0.02, registry),
    palette.stone
  );
  jogCurbOuter.position.set(0, 0.515, 0);
  jogCurbOuter.receiveShadow = true;
  plazaGroup.add(jogCurbInner, jogCurbOuter);

  // Diagonal paved spur paths connecting central fountain terrace & jogging loop to each quadrant landmark
  const addSpurPath = (cx: number, cz: number, len: number, width: number, yaw: number) => {
    const geo = registry.trackGeo(new THREE.BoxGeometry(width, 0.14, len));
    scaleGeometryUVs(geo, Math.max(1, width * 0.3), Math.max(1, len * 0.25));
    const m = new THREE.Mesh(geo, terracottaWalkMat);
    m.position.set(cx, 0.44, cz);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    plazaGroup.add(m);
  };
  addSpurPath(-23, 23, 18, 4.2, -Math.PI * 0.25); // SW -> Rizal Court
  addSpurPath(-24, -24, 18, 4.2, Math.PI * 0.25); // NW -> Gazebo & Eagle
  addSpurPath(22, -22, 15, 4.2, -Math.PI * 0.25); // NE -> KIDAPAWAN Sign
  addSpurPath(23, 23, 16, 4.2, Math.PI * 0.25); // SE -> Tourism Center

  // =========================================================================
  // 2. Grounded Stone Plinths under the 8 Terrace Vintage Triple-Globe Lamps
  // =========================================================================
  const lampPlinthGeo = colorizeGeometry(new THREE.CylinderGeometry(0.42, 0.56, 0.42, 8), 0xead8ba, 0.025, registry);
  const lampPlinthInst = new THREE.InstancedMesh(lampPlinthGeo, palette.stone, 8);
  lampPlinthInst.castShadow = true;
  lampPlinthInst.receiveShadow = true;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    dummy.position.set(Math.cos(ang) * 28.2, 0.84, Math.sin(ang) * 28.2);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lampPlinthInst.setMatrixAt(i, dummy.matrix);
  }
  lampPlinthInst.instanceMatrix.needsUpdate = true;
  lampPlinthInst.computeBoundingSphere();
  parkGroup.add(lampPlinthInst);

  // =========================================================================
  // 3. SW Quadrant: Dr. Jose Rizal Monument & Ceremonial Philippine Flagpole
  // =========================================================================
  const rizalGroup = new THREE.Group();
  rizalGroup.position.set(-25, 0.48, 25);
  plazaGroup.add(rizalGroup);

  const rizalPad = new THREE.Mesh(
    scaleGeometryUVs(colorizeGeometry(new THREE.CylinderGeometry(6.8, 7.1, 0.16, 8), 0xefe3ce, 0.02, registry), 3, 3),
    plazaPavingMat
  );
  rizalPad.position.y = 0.08;
  rizalPad.receiveShadow = true;
  rizalGroup.add(rizalPad);

  const monument = new THREE.Group();
  monument.rotation.y = Math.PI * 0.75; // Faces NE toward the central plaza fountain
  rizalGroup.add(monument);

  // Stepped cream granite podium + tapered obelisk plinth
  [
    { w: 3.8, h: 0.26, y: 0.24, col: 0xe6d4b7 },
    { w: 2.9, h: 0.28, y: 0.5, col: 0xf1e4ce },
    { w: 1.9, h: 1.95, y: 1.6, col: 0xf7efe0 },
  ].forEach((st) => {
    const m = new THREE.Mesh(colorizeGeometry(new THREE.BoxGeometry(st.w, st.h, st.w), st.col, 0.025, registry), palette.stone);
    m.position.y = st.y;
    m.castShadow = true;
    m.receiveShadow = true;
    monument.add(m);
  });

  // Commemorative bronze plaque on Rizal monument front face
  const rizalPlaqueTex = makeSignTexture(registry, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5f4934';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e7bd65';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fbe9b8';
    ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DR. JOSE RIZAL', w / 2, 52);
    ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e7d5ab';
    ctx.fillText('KIDAPAWAN CITY PLAZA', w / 2, 88);
  });
  const plaqueMesh = new THREE.Mesh(
    registry.trackGeo(new THREE.PlaneGeometry(1.35, 0.68)),
    registry.trackMat(new THREE.MeshStandardMaterial({ map: rizalPlaqueTex, roughness: 0.42, metalness: 0.35 }))
  );
  plaqueMesh.position.set(0, 1.55, 0.96);
  monument.add(plaqueMesh);

  // Sculpted patinated-bronze Rizal statue (overcoat lathe, chest, head, held book)
  const bronzeMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.56,
      flatShading: false,
    })
  );
  bronzeMat.name = 'statue_bronze';
  const coatProfile = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.42, 0.45),
    new THREE.Vector2(0.32, 0.95),
    new THREE.Vector2(0.36, 1.32),
    new THREE.Vector2(0.24, 1.5),
  ];
  const statueCoat = new THREE.Mesh(colorizeGeometry(new THREE.LatheGeometry(coatProfile, 16), 0x4b5d56, 0.03, registry), bronzeMat);
  statueCoat.name = 'statue_prop';
  statueCoat.position.y = 2.58;
  statueCoat.castShadow = true;
  const statueHead = new THREE.Mesh(colorizeGeometry(new THREE.SphereGeometry(0.24, 14, 12), 0x566a62, 0.025, registry), bronzeMat);
  statueHead.name = 'statue_prop';
  statueHead.position.y = 4.28;
  statueHead.castShadow = true;
  const statueBook = new THREE.Mesh(colorizeGeometry(new THREE.BoxGeometry(0.28, 0.36, 0.14), 0xcda14b, 0.02, registry), palette.metal);
  statueBook.name = 'statue_prop';
  statueBook.position.set(0.22, 3.65, 0.28);
  statueBook.rotation.x = -0.25;
  monument.add(statueCoat, statueHead, statueBook);
  lobbyColliders.push({ cx: -25, cz: 25, halfW: 2.0, halfD: 2.0, yawRad: 0 });

  // Ceremonial Philippine Flagpole beside Rizal Court (-18.5, 0.48, 31.5)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(-18.5, 0.48, 31.5);
  plazaGroup.add(flagGroup);
  const fpBase = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.1, 1.35, 0.48, 8), 0xf2e4cc, 0.025, registry),
    palette.stone
  );
  fpBase.name = 'flagpole_prop';
  fpBase.position.y = 0.24;
  fpBase.castShadow = true;
  const fpPole = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.13, 8.6, 12), 0xe8edf2, 0.015, registry),
    palette.metal
  );
  fpPole.name = 'flagpole_prop';
  fpPole.position.y = 4.55;
  fpPole.castShadow = true;
  const fpFinial = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(0.2, 12, 10), 0xf6c453, 0.02, registry),
    palette.lanternGlow
  );
  fpFinial.position.y = 8.92;
  const phFlagTex = makeSignTexture(registry, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, h / 2, w, h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(106, h / 2);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // Golden 8-ray sun + 3 stars
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(38, h / 2, 13, 0, Math.PI * 2);
    ctx.fill();
    [
      [14, 22],
      [14, h - 22],
      [82, h / 2],
    ].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  const phFlag = new THREE.Mesh(
    registry.trackGeo(new THREE.BoxGeometry(2.5, 1.25, 0.05)),
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: phFlagTex,
        roughness: 0.72,
        metalness: 0.02,
        flatShading: false,
      })
    )
  );
  phFlag.name = 'flagpole_prop';
  phFlag.position.set(1.3, 7.95, 0);
  phFlag.rotation.y = 0.25;
  flagGroup.add(fpBase, fpPole, fpFinial, phFlag);
  lobbyColliders.push({ cx: -18.5, cz: 31.5, halfW: 1.15, halfD: 1.15, yawRad: 0 });

  // =========================================================================
  // 4. NW Quadrant: Octagonal Highland Gazebo, Philippine Eagle & Timpupo Fruit Carts
  // =========================================================================
  const gazeboGroup = new THREE.Group();
  gazeboGroup.position.set(-26, 0.48, -26);
  plazaGroup.add(gazeboGroup);

  const gazPad = new THREE.Mesh(
    scaleGeometryUVs(colorizeGeometry(new THREE.CylinderGeometry(4.8, 5.1, 0.24, 8), 0xf2e3cb, 0.025, registry), 2.5, 2.5),
    plazaPavingMat
  );
  gazPad.position.y = 0.12;
  gazPad.receiveShadow = true;
  gazPad.castShadow = true;
  gazeboGroup.add(gazPad);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(ang) * 3.95;
    const pz = Math.sin(ang) * 3.95;
    const plinth = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.28, 0.34, 0.9, 10), 0xead8bc, 0.02, registry),
      palette.stone
    );
    plinth.position.set(px, 0.65, pz);
    plinth.castShadow = true;
    const post = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.16, 0.19, 3.1, 10), 0x8d5837, 0.03, registry),
      palette.wood
    );
    post.position.set(px, 2.55, pz);
    post.castShadow = true;
    gazeboGroup.add(plinth, post);
    lobbyColliders.push({ cx: -26 + px, cz: -26 + pz, halfW: 0.36, halfD: 0.36, yawRad: 0 });
  }
  // 3 warm timber benches inside the Gazebo perimeter facing inward
  for (let b = 0; b < 3; b++) {
    const ba = (b * Math.PI * 2) / 3 + 0.3;
    const bSeat = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(2.1, 0.24, 0.7), 0x99633c, 0.03, registry),
      palette.wood
    );
    bSeat.position.set(Math.cos(ba) * 2.45, 0.56, Math.sin(ba) * 2.45);
    bSeat.rotation.y = -ba + Math.PI / 2;
    bSeat.castShadow = true;
    gazeboGroup.add(bSeat);
  }
  const gazRoofLower = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(5.5, 1.9, 8), 0x579264, 0.035, registry),
    palette.roof
  );
  gazRoofLower.position.y = 4.95;
  gazRoofLower.castShadow = true;
  const gazRoofUpper = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(2.6, 1.35, 8), 0xd47644, 0.03, registry),
    palette.roof
  );
  gazRoofUpper.position.y = 6.1;
  gazRoofUpper.castShadow = true;
  const gazFinial = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(0.26, 12, 10), 0xf6c453, 0.02, registry),
    palette.lanternGlow
  );
  gazFinial.position.y = 6.9;
  gazeboGroup.add(gazRoofLower, gazRoofUpper, gazFinial);

  // Philippine Eagle Monument on Mt. Apo volcanic stone pedestal (-14.5, 0.48, -22.5)
  const eagleGroup = new THREE.Group();
  eagleGroup.position.set(-14.5, 0.48, -22.5);
  eagleGroup.rotation.y = Math.PI * 0.25;
  plazaGroup.add(eagleGroup);
  const eagleRock = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.55, 1.6, 12), 0x767c72, 0.04, registry),
    palette.stone
  );
  eagleRock.position.y = 0.8;
  eagleRock.castShadow = true;
  const eagleBody = new THREE.Mesh(
    colorizeGeometry(new THREE.CapsuleGeometry(0.32, 0.72, 8, 12), 0xf5ecd9, 0.03, registry),
    palette.stone
  );
  eagleBody.position.set(0, 2.15, 0);
  eagleBody.rotation.x = 0.22;
  eagleBody.castShadow = true;
  const eagleHead = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(0.22, 12, 10), 0xfaf3e3, 0.02, registry),
    palette.stone
  );
  eagleHead.position.set(0, 2.75, 0.16);
  const eagleCrest = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(0.2, 0.34, 8), 0x8b623f, 0.03, registry),
    palette.wood
  );
  eagleCrest.position.set(0, 2.94, 0.02);
  eagleCrest.rotation.x = -0.45;
  const eagleBeak = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(0.08, 0.26, 8).rotateX(Math.PI * 0.55), 0xe6ad3e, 0.02, registry),
    palette.metal
  );
  eagleBeak.position.set(0, 2.72, 0.38);
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(
      colorizeGeometry(new THREE.CapsuleGeometry(0.16, 1.15, 6, 10), 0x6b4b32, 0.035, registry),
      palette.wood
    );
    wing.position.set(s * 0.72, 2.32, -0.08);
    wing.rotation.z = s * 1.05;
    wing.rotation.y = s * 0.2;
    wing.scale.set(0.65, 1, 1.4);
    wing.castShadow = true;
    eagleGroup.add(wing);
  }
  eagleGroup.add(eagleRock, eagleBody, eagleHead, eagleCrest, eagleBeak);
  lobbyColliders.push({ cx: -14.5, cz: -22.5, halfW: 1.45, halfD: 1.45, yawRad: 0 });

  // Kasadya sa Timpupo ("City of Fruits") Market Carts at (-32, 0.48, -32) & (-36.5, 0.48, -28)
  const fruitCartSpecs: Array<[number, number, number, number]> = [
    [-32.5, -31.8, Math.PI * 0.2, 0xd46b48],
    [-36.5, -27.5, Math.PI * 0.32, 0x4ea88e],
  ];
  const fruitGeo = colorizeGeometry(new THREE.SphereGeometry(0.22, 10, 8), 0xffffff, 0.03, registry);
  const fruitInst = new THREE.InstancedMesh(fruitGeo, palette.blossomFoliage, fruitCartSpecs.length * 9);
  const fruitCols = [new THREE.Color(0x9ac44d), new THREE.Color(0x7c2d6e), new THREE.Color(0xe65143)];
  let fIdx = 0;

  fruitCartSpecs.forEach(([fx, fz, fyaw, awningHex]) => {
    const cart = new THREE.Group();
    cart.position.set(fx, 0.48, fz);
    cart.rotation.y = fyaw;
    plazaGroup.add(cart);

    const counter = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(2.6, 0.92, 1.35), 0xa86c42, 0.03, registry),
      palette.wood
    );
    counter.position.y = 0.48;
    counter.castShadow = true;
    const canopy = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(2.85, 0.16, 1.65), awningHex, 0.03, registry),
      palette.cloth
    );
    canopy.position.y = 2.38;
    canopy.rotation.x = 0.12;
    canopy.castShadow = true;
    for (const px of [-1.15, 1.15]) {
      const post = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 8), 0x804f2f, 0.02, registry),
        palette.wood
      );
      post.position.set(px, 1.65, -0.58);
      cart.add(post);
    }
    cart.add(counter, canopy);
    lobbyColliders.push({ cx: fx, cz: fz, halfW: 1.45, halfD: 0.85, yawRad: fyaw });

    for (let k = 0; k < 9; k++) {
      const bx = ((k % 3) - 1) * 0.72;
      const bz = (Math.floor(k / 3) - 1) * 0.34;
      const cosY = Math.cos(fyaw);
      const sinY = Math.sin(fyaw);
      dummy.position.set(fx + bx * cosY + bz * sinY, 0.48 + 1.05, fz - bx * sinY + bz * cosY);
      dummy.rotation.set(0, k * 0.5, 0);
      dummy.scale.set(k % 3 === 0 ? 1.25 : 0.85, k % 3 === 0 ? 1.35 : 0.9, k % 3 === 0 ? 1.25 : 0.85);
      dummy.updateMatrix();
      fruitInst.setMatrixAt(fIdx, dummy.matrix);
      fruitInst.setColorAt(fIdx, fruitCols[k % 3]);
      fIdx++;
    }
  });
  fruitInst.instanceMatrix.needsUpdate = true;
  if (fruitInst.instanceColor) fruitInst.instanceColor.needsUpdate = true;
  fruitInst.computeBoundingSphere();
  plazaGroup.add(fruitInst);

  // =========================================================================
  // 5. SE Quadrant: Tourism Center Veranda Porch + Mt. Apo Trail Board & East Pergola
  // =========================================================================
  const verandaGroup = new THREE.Group();
  verandaGroup.position.set(28, 0.48, 28);
  plazaGroup.add(verandaGroup);

  const porchDeck = new THREE.Mesh(
    colorizeGeometry(new THREE.BoxGeometry(2.8, 0.34, 9.6), 0xdfb992, 0.025, registry),
    palette.stone
  );
  porchDeck.position.set(-6.9, 0.17, 0);
  porchDeck.receiveShadow = true;
  const porchAwning = new THREE.Mesh(
    colorizeGeometry(new THREE.BoxGeometry(3.2, 0.24, 10.2), 0xd27042, 0.03, registry),
    palette.roof
  );
  porchAwning.position.set(-6.9, 3.25, 0);
  porchAwning.rotation.z = 0.22;
  porchAwning.castShadow = true;
  verandaGroup.add(porchDeck, porchAwning);

  [-4.2, -1.5, 1.5, 4.2].forEach((pz) => {
    const col = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.14, 0.16, 2.9, 10), 0xf6ebd6, 0.02, registry),
      palette.stone
    );
    col.position.set(-8.0, 1.72, pz);
    col.castShadow = true;
    verandaGroup.add(col);
  });

  // Readable "TOURISM INFO & MT. APO GATEWAY" trailhead kiosk beside the porch
  const trailBoardTex = makeSignTexture(registry, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f8efd8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#387654';
    ctx.fillRect(0, 0, w, 38);
    ctx.fillStyle = '#fff9eb';
    ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KIDAPAWAN TOURISM', w / 2, 24);
    ctx.fillStyle = '#3b4a42';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('MT. APO TRAIL · LAKE AGCO', w / 2, 70);
    ctx.fillText('LAKE VENADO · TIMPUPO FEST', w / 2, 100);
    ctx.fillStyle = '#c86544';
    ctx.fillText('CITY OF HIGHLAND SPRINGS', w / 2, 132);
  });
  const boardFrame = new THREE.Mesh(
    colorizeGeometry(new THREE.BoxGeometry(0.28, 1.55, 2.35), 0x875434, 0.025, registry),
    palette.wood
  );
  boardFrame.position.set(-8.9, 1.65, -5.8);
  boardFrame.rotation.y = -Math.PI * 0.18;
  boardFrame.castShadow = true;
  const boardPost = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.1, 0.12, 1.1, 8), 0x704228, 0.02, registry),
    palette.wood
  );
  boardPost.position.set(0, -1.05, 0);
  const boardFace = new THREE.Mesh(
    registry.trackGeo(new THREE.PlaneGeometry(2.1, 1.3)),
    registry.trackMat(new THREE.MeshStandardMaterial({ map: trailBoardTex, roughness: 0.52 }))
  );
  boardFace.position.set(-0.15, 0, 0);
  boardFace.rotation.y = -Math.PI / 2;
  boardFrame.add(boardPost, boardFace);
  verandaGroup.add(boardFrame);
  lobbyColliders.push({ cx: 20.5, cz: 28, halfW: 1.6, halfD: 5.0, yawRad: 0 });

  // Plaza Family Bike Rental Bay beside the East Promenade (37.5, 0.48, 10.5)
  const bikeBay = new THREE.Group();
  bikeBay.position.set(37.5, 0.48, 10.5);
  plazaGroup.add(bikeBay);
  const rackBar = new THREE.Mesh(
    colorizeGeometry(new THREE.BoxGeometry(3.4, 0.14, 0.9), 0xe6d0b1, 0.02, registry),
    palette.stone
  );
  rackBar.position.y = 0.07;
  bikeBay.add(rackBar);
  [0xe06b4f, 0x4ea89e, 0xf2a649].forEach((bCol, bi) => {
    const bx = -1.05 + bi * 1.05;
    for (const wz of [-0.36, 0.36]) {
      const wheel = new THREE.Mesh(
        colorizeGeometry(new THREE.TorusGeometry(0.28, 0.06, 8, 16).rotateY(Math.PI / 2), 0x3b484f, 0.02, registry),
        palette.metal
      );
      wheel.position.set(bx, 0.34, wz);
      bikeBay.add(wheel);
    }
    const frame = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(0.1, 0.34, 0.72), bCol, 0.02, registry),
      palette.matte
    );
    frame.position.set(bx, 0.56, 0);
    frame.castShadow = true;
    bikeBay.add(frame);
  });
  lobbyColliders.push({ cx: 37.5, cz: 10.5, halfW: 1.85, halfD: 0.7, yawRad: 0 });

  // East Promenade Bougainvillea Timber Pergola (x: 34..42, straddling East Walkway at z = ±4.6)
  const pergolaGroup = new THREE.Group();
  pergolaGroup.position.set(38, 0.48, 0);
  plazaGroup.add(pergolaGroup);
  for (const px of [-3.6, 0, 3.6]) {
    for (const pz of [-4.5, 4.5]) {
      const p = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 10), 0x8b5635, 0.03, registry),
        palette.wood
      );
      p.position.set(px, 1.8, pz);
      p.castShadow = true;
      pergolaGroup.add(p);
      lobbyColliders.push({ cx: 38 + px, cz: pz, halfW: 0.3, halfD: 0.3, yawRad: 0 });
    }
    const crossBeam = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(0.32, 0.28, 10.2), 0x99623e, 0.025, registry),
      palette.wood
    );
    crossBeam.position.set(px, 3.68, 0);
    crossBeam.castShadow = true;
    pergolaGroup.add(crossBeam);
  }
  for (let lz = -3.8; lz <= 3.8; lz += 1.9) {
    const purlin = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(9.2, 0.16, 0.22), 0xa86e48, 0.025, registry),
      palette.wood
    );
    purlin.position.set(0, 3.86, lz);
    pergolaGroup.add(purlin);
  }

  // Park Exit West Archway Header Sign ("KIDAPAWAN CITY PLAZA")
  const archTex = makeSignTexture(registry, 512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#6f4126';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f6c453';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fff9e8';
    ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KIDAPAWAN CITY PLAZA', w / 2, h / 2 + 2);
  });
  const archSignMat = registry.trackMat(new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.45 }));
  const archFront = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(8.2, 0.9)), archSignMat);
  archFront.position.set(PARK_EXIT_PORTAL.x - 0.72, 0.56 + 5.4, PARK_EXIT_PORTAL.z);
  archFront.rotation.y = -Math.PI / 2;
  const archBack = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(8.2, 0.9)), archSignMat);
  archBack.position.set(PARK_EXIT_PORTAL.x + 0.72, 0.56 + 5.4, PARK_EXIT_PORTAL.z);
  archBack.rotation.y = Math.PI / 2;
  parkGroup.add(archFront, archBack);

  // =========================================================================
  // 6. Instanced Jogging Loop Benches, Highland Pines, Palms & Bougainvillea
  // =========================================================================
  // 6 Inward-facing benches around the r = 36.2m jogging loop
  const outerBenches: Array<[number, number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.35;
    // Keep clear of East/West walkways
    if (Math.abs(Math.sin(ang)) < 0.25) continue;
    const bx = Math.cos(ang) * 36.4;
    const bz = Math.sin(ang) * 36.4;
    if (Math.abs(bx) > 46 || Math.abs(bz) > 44) continue;
    outerBenches.push([bx, bz, -ang + Math.PI / 2]);
  }
  if (outerBenches.length > 0) {
    const obSeatGeo = colorizeGeometry(new THREE.BoxGeometry(2.2, 0.4, 0.78), 0x99633c, 0.03, registry);
    const obBackGeo = colorizeGeometry(new THREE.BoxGeometry(2.2, 0.52, 0.16), 0x855331, 0.03, registry);
    const obSeats = new THREE.InstancedMesh(obSeatGeo, palette.wood, outerBenches.length);
    const obBacks = new THREE.InstancedMesh(obBackGeo, palette.wood, outerBenches.length);
    obSeats.castShadow = true;
    obSeats.receiveShadow = true;
    obBacks.castShadow = true;
    outerBenches.forEach(([bx, bz, yaw], i) => {
      dummy.position.set(bx, 0.48 + 0.24, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      obSeats.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx - Math.sin(yaw) * 0.34, 0.48 + 0.62, bz - Math.cos(yaw) * 0.34);
      dummy.rotation.set(-0.14, yaw, 0);
      dummy.updateMatrix();
      obBacks.setMatrixAt(i, dummy.matrix);
    });
    obSeats.instanceMatrix.needsUpdate = true;
    obBacks.instanceMatrix.needsUpdate = true;
    obSeats.computeBoundingSphere();
    obBacks.computeBoundingSphere();
    plazaGroup.add(obSeats, obBacks);
  }

  // Kidapawan "City of the Pines" Highland Pine Trees along Plaza Borders
  const pineCoords: Array<[number, number, number]> = [
    [-46, -42, 1.05],
    [-46, 42, 1.08],
    [-12, 43, 1.0],
    [12, 43, 1.02],
    [-12, -43, 1.04],
    [48, -40, 1.06],
    [48, 40, 1.0],
    [-34, 15, 0.92],
  ];
  const hpTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 12), 0x7a4e32, 0.03, registry);
  const hpTier1Geo = colorizeGeometry(new THREE.ConeGeometry(2.15, 2.9, 14), 0x357b45, 0.04, registry);
  const hpTier2Geo = colorizeGeometry(new THREE.ConeGeometry(1.62, 2.5, 14), 0x459452, 0.04, registry);
  const hpTier3Geo = colorizeGeometry(new THREE.ConeGeometry(1.08, 2.0, 12), 0x5cb262, 0.035, registry);
  const hpTrunks = new THREE.InstancedMesh(hpTrunkGeo, palette.wood, pineCoords.length);
  const hpT1 = new THREE.InstancedMesh(hpTier1Geo, palette.foliage, pineCoords.length);
  const hpT2 = new THREE.InstancedMesh(hpTier2Geo, palette.foliage, pineCoords.length);
  const hpT3 = new THREE.InstancedMesh(hpTier3Geo, palette.foliage, pineCoords.length);
  [hpTrunks, hpT1, hpT2, hpT3].forEach((m) => (m.castShadow = true));

  pineCoords.forEach(([px, pz, ps], i) => {
    dummy.rotation.set(0, i * 0.85, 0);
    dummy.scale.setScalar(ps);
    dummy.position.set(px, 0.48 + 1.6 * ps, pz);
    dummy.updateMatrix();
    hpTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 0.48 + 3.6 * ps, pz);
    dummy.updateMatrix();
    hpT1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 0.48 + 5.2 * ps, pz);
    dummy.updateMatrix();
    hpT2.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 0.48 + 6.6 * ps, pz);
    dummy.updateMatrix();
    hpT3.setMatrixAt(i, dummy.matrix);

    lobbyColliders.push({ cx: px, cz: pz, halfW: 0.45 * ps, halfD: 0.45 * ps, yawRad: 0 });
  });
  [hpTrunks, hpT1, hpT2, hpT3].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  });
  plazaGroup.add(hpTrunks, hpT1, hpT2, hpT3);

  // Tropical Royal Palms flanking Walkways & Tourism Center
  const palmCoords: Array<[number, number, number]> = [
    [-38, 10.8, 1.05],
    [-38, -10.8, 1.05],
    [16, 15, 0.95],
    [16, 36, 1.0],
    [48, -10, 1.02],
    [48, 10, 1.02],
  ];
  const palmTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.18, 0.3, 6.2, 12), 0x8e603f, 0.03, registry);
  const palmFrondGeo = colorizeGeometry(
    new THREE.CapsuleGeometry(0.28, 2.1, 6, 10).rotateZ(Math.PI / 2),
    0x55aa3f,
    0.035,
    registry
  );
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, palette.wood, palmCoords.length);
  const palmFronds = new THREE.InstancedMesh(palmFrondGeo, palette.foliage, palmCoords.length * 6);
  palmTrunks.name = 'palm_prop';
  palmFronds.name = 'palm_prop';
  palmTrunks.castShadow = true;
  palmFronds.castShadow = true;
  let pfIdx = 0;
  palmCoords.forEach(([px, pz, ps], i) => {
    dummy.position.set(px, 0.48 + 3.05 * ps, pz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.setScalar(ps);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(i, dummy.matrix);

    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * Math.PI * 2 + i * 0.4;
      dummy.position.set(px + Math.cos(fa) * 1.15 * ps, 0.48 + 5.95 * ps, pz + Math.sin(fa) * 1.15 * ps);
      dummy.rotation.set(0, -fa, -0.28);
      dummy.scale.set(ps, ps * 0.42, ps * 0.92);
      dummy.updateMatrix();
      palmFronds.setMatrixAt(pfIdx++, dummy.matrix);
    }
    lobbyColliders.push({ cx: px, cz: pz, halfW: 0.36 * ps, halfD: 0.36 * ps, yawRad: 0 });
  });
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmFronds.instanceMatrix.needsUpdate = true;
  palmTrunks.computeBoundingSphere();
  palmFronds.computeBoundingSphere();
  plazaGroup.add(palmTrunks, palmFronds);

  // Flowering Bougainvillea & Gumamela Shrubs bordering Pergola, Rizal Court, Gazebo & Jogging Loop
  const shrubCoords: Array<[number, number, number, number]> = [
    // Rizal Court flowerbed ring
    [-31, 25, 0.48, 0xe85d92],
    [-25, 31, 0.48, 0xf28749],
    [-29, 29, 0.48, 0xf7cf52],
    [-21, 20, 0.48, 0xe85d92],
    // Gazebo flower corners
    [-31, -26, 0.48, 0xe85d92],
    [-26, -31, 0.48, 0xf7cf52],
    [-21, -29, 0.48, 0xf28749],
    // East Pergola climbing bougainvillea tops (elevated on the pergola beams y = 3.95!)
    [34.4, -4.4, 3.85, 0xe85d92],
    [38.0, -4.4, 3.95, 0xf06d9e],
    [41.6, -4.4, 3.85, 0xf28749],
    [34.4, 4.4, 3.85, 0xf06d9e],
    [38.0, 4.4, 3.95, 0xe85d92],
    [41.6, 4.4, 3.85, 0xf7cf52],
    // Tourism Cottage front window flower boxes
    [19.5, 24.0, 0.72, 0xe85d92],
    [19.5, 32.0, 0.72, 0xf28749],
  ];
  const shrubLeafGeo = colorizeGeometry(new THREE.SphereGeometry(0.62, 12, 10), 0x4ca13a, 0.03, registry);
  const shrubBloomGeo = colorizeGeometry(new THREE.SphereGeometry(0.28, 10, 8), 0xffffff, 0.02, registry);
  const shrubLeaves = new THREE.InstancedMesh(shrubLeafGeo, palette.foliage, shrubCoords.length);
  const shrubBlooms = new THREE.InstancedMesh(shrubBloomGeo, palette.blossomFoliage, shrubCoords.length * 3);
  const bloomCol = new THREE.Color();
  let bIdx = 0;

  shrubCoords.forEach(([sx, sz, sy, hex], i) => {
    dummy.position.set(sx, sy + 0.35, sz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(1.15, 0.78, 1.15);
    dummy.updateMatrix();
    shrubLeaves.setMatrixAt(i, dummy.matrix);

    bloomCol.setHex(hex);
    [
      [-0.32, 0.62, 0.2],
      [0.28, 0.66, -0.18],
      [0.05, 0.72, 0.28],
    ].forEach(([ox, oy, oz]) => {
      dummy.position.set(sx + ox, sy + oy, sz + oz);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      shrubBlooms.setMatrixAt(bIdx, dummy.matrix);
      shrubBlooms.setColorAt(bIdx, bloomCol);
      bIdx++;
    });
  });
  shrubLeaves.instanceMatrix.needsUpdate = true;
  shrubBlooms.instanceMatrix.needsUpdate = true;
  if (shrubBlooms.instanceColor) shrubBlooms.instanceColor.needsUpdate = true;
  shrubLeaves.computeBoundingSphere();
  shrubBlooms.computeBoundingSphere();
  plazaGroup.add(shrubLeaves, shrubBlooms);
}
