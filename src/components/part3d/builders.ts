import * as THREE from 'three';
import type { TruckPartModelId } from '../../lib/truckParts';
import type { PartMaterialLibrary } from './materials';

export interface BuiltPartAssembly {
  root: THREE.Group;
  interactables: THREE.Mesh[];
  explodables: Array<{
    obj: THREE.Object3D;
    basePos: THREE.Vector3;
    explodeOffset: THREE.Vector3;
  }>;
  dispose: () => void;
}

function registerPart(
  mesh: THREE.Mesh,
  zoneId: string,
  explodeOffset: THREE.Vector3,
  interactables: THREE.Mesh[],
  explodables: BuiltPartAssembly['explodables'],
  shadow = true
): THREE.Mesh {
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  mesh.userData.zoneId = zoneId;
  mesh.userData.basePos = mesh.position.clone();
  mesh.userData.explodeOffset = explodeOffset;
  mesh.userData.originalMaterial = mesh.material;
  interactables.push(mesh);
  explodables.push({
    obj: mesh,
    basePos: mesh.position.clone(),
    explodeOffset,
  });
  return mesh;
}

function createZoneGroup(
  zoneId: string,
  explodeOffset: THREE.Vector3,
  explodables: BuiltPartAssembly['explodables']
): THREE.Group {
  const g = new THREE.Group();
  g.userData.zoneId = zoneId;
  explodables.push({
    obj: g,
    basePos: g.position.clone(),
    explodeOffset,
  });
  return g;
}

function cloneMaterialForHighlight(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  return base.clone();
}

export function buildTruckPartModel(
  partId: TruckPartModelId,
  mats: PartMaterialLibrary
): BuiltPartAssembly {
  const root = new THREE.Group();
  const interactables: THREE.Mesh[] = [];
  const explodables: BuiltPartAssembly['explodables'] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const matCopy = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    const c = cloneMaterialForHighlight(m);
    ownedMaterials.push(c);
    return c;
  };

  if (partId === 'tire_wheel') {
    // Primary tread tire ring
    const treadMat = matCopy(mats.rubberTread);
    const tread = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(1.45, 1.45, 0.92, 48, 1, true)), treadMat),
      'tread',
      new THREE.Vector3(0, 0, -0.55),
      interactables,
      explodables
    );
    tread.rotation.z = Math.PI / 2;
    root.add(tread);

    // Inner bead torus sidewalls
    const swMat = matCopy(mats.rubber);
    const swLeft = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(1.16, 0.32, 20, 48)), swMat),
      'sidewall',
      new THREE.Vector3(-0.75, 0, 0),
      interactables,
      explodables
    );
    swLeft.rotation.y = Math.PI / 2;
    swLeft.position.x = -0.18;
    root.add(swLeft);

    const swRight = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(1.16, 0.32, 20, 48)), swMat),
      'sidewall',
      new THREE.Vector3(0.75, 0, 0),
      interactables,
      explodables
    );
    swRight.rotation.y = Math.PI / 2;
    swRight.position.x = 0.18;
    root.add(swRight);

    // Instanced heavy tread shoulder lugs (24 lugs sharing treadMat for uniform highlight)
    const lugGeo = geo(new THREE.BoxGeometry(0.94, 0.1, 0.22));
    const lugMesh = new THREE.InstancedMesh(lugGeo, treadMat, 24);
    lugMesh.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.position.set(0, Math.cos(a) * 1.44, Math.sin(a) * 1.44);
      dummy.rotation.set(a, 0, 0);
      dummy.updateMatrix();
      lugMesh.setMatrixAt(i, dummy.matrix);
    }
    lugMesh.computeBoundingSphere();
    const lugGroup = createZoneGroup('tread', new THREE.Vector3(0, 0, -0.55), explodables);
    lugGroup.add(lugMesh);
    root.add(lugGroup);

    // Steel rim barrel & flanges
    const rimMat = matCopy(mats.brushedAluminum);
    const rim = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.88, 0.88, 0.82, 36, 1, false)), rimMat),
      'rim',
      new THREE.Vector3(0.6, 0, 0),
      interactables,
      explodables
    );
    rim.rotation.z = Math.PI / 2;
    root.add(rim);

    const rimLip = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.86, 0.06, 14, 36)), rimMat),
      'rim',
      new THREE.Vector3(1.15, 0, 0),
      interactables,
      explodables
    );
    rimLip.rotation.y = Math.PI / 2;
    rimLip.position.x = 0.4;
    root.add(rimLip);

    // Axle Hub & 10 Lug Nuts
    const hubMat = matCopy(mats.darkSteel);
    const hub = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.36, 0.42, 0.96, 24)), hubMat),
      'hub',
      new THREE.Vector3(1.3, 0, 0),
      interactables,
      explodables
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.x = 0.14;
    root.add(hub);

    const nutGeo = geo(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 6));
    const nutMat = matCopy(mats.chrome);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const nut = registerPart(
        new THREE.Mesh(nutGeo, nutMat),
        'hub',
        new THREE.Vector3(1.5, Math.cos(a) * 0.16, Math.sin(a) * 0.16),
        interactables,
        explodables
      );
      nut.rotation.z = Math.PI / 2;
      nut.position.set(0.46, Math.cos(a) * 0.56, Math.sin(a) * 0.56);
      root.add(nut);
    }

    // Center hub cap amber ring
    const cap = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 20)), matCopy(mats.safetyAmber)),
      'hub',
      new THREE.Vector3(1.75, 0, 0),
      interactables,
      explodables
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.62;
    root.add(cap);
  } else if (partId === 'brake_chamber') {
    // Ventilated Disc Rotor
    const rotorMat = matCopy(mats.castIron);
    const rotor = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(1.22, 1.22, 0.26, 40)), rotorMat),
      'rotor',
      new THREE.Vector3(-0.7, 0, 0),
      interactables,
      explodables
    );
    rotor.rotation.z = Math.PI / 2;
    root.add(rotor);

    const hat = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.62, 0.68, 0.52, 24)), matCopy(mats.darkSteel)),
      'rotor',
      new THREE.Vector3(-0.95, 0, 0),
      interactables,
      explodables
    );
    hat.rotation.z = Math.PI / 2;
    hat.position.x = -0.18;
    root.add(hat);

    // Heavy Caliper Housing
    const caliperMat = matCopy(mats.dangerRed);
    const caliper = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(0.62, 1.05, 0.92)), caliperMat),
      'caliper',
      new THREE.Vector3(0.35, 0.4, 0.65),
      interactables,
      explodables
    );
    caliper.position.set(0.08, 0.52, 0.9);
    root.add(caliper);

    // Brake Pads inside caliper
    const pad = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(0.14, 0.72, 0.66)), matCopy(mats.clutchFriction)),
      'caliper',
      new THREE.Vector3(0.65, 0.35, 0.5),
      interactables,
      explodables
    );
    pad.position.set(0.24, 0.52, 0.85);
    root.add(pad);

    // Double Diaphragm Air Brake Chamber (30/30)
    const chMat = matCopy(mats.darkSteel);
    const chamber = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.46, 0.46, 0.96, 28)), chMat),
      'chamber',
      new THREE.Vector3(1.15, 0.2, 0.7),
      interactables,
      explodables
    );
    chamber.rotation.x = Math.PI / 2;
    chamber.position.set(0.48, 0.56, 1.48);
    root.add(chamber);

    const clamp = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.47, 0.045, 10, 28)), matCopy(mats.chrome)),
      'chamber',
      new THREE.Vector3(1.15, 0.2, 0.7),
      interactables,
      explodables
    );
    clamp.position.set(0.48, 0.56, 1.48);
    root.add(clamp);

    // Braided air line tube
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.48, 0.95, 1.65),
      new THREE.Vector3(0.55, 1.45, 1.25),
      new THREE.Vector3(0.32, 1.55, 0.45),
      new THREE.Vector3(-0.2, 1.38, -0.35),
    ]);
    const hose = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(curve, 24, 0.055, 12, false)), matCopy(mats.safetyAmber)),
      'line',
      new THREE.Vector3(0, 0.85, 0.2),
      interactables,
      explodables
    );
    root.add(hose);

    const fitting = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 6)), matCopy(mats.brass)),
      'line',
      new THREE.Vector3(0, 0.75, 0.35),
      interactables,
      explodables
    );
    fitting.position.set(0.48, 0.98, 1.65);
    root.add(fitting);
  } else if (partId === 'battery_bank') {
    // Mounting tray
    const tray = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(2.55, 0.16, 2.05)), matCopy(mats.darkSteel)),
      'tray',
      new THREE.Vector3(0, -0.55, 0),
      interactables,
      explodables
    );
    tray.position.y = 0.08;
    root.add(tray);

    const strap = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(2.6, 0.06, 0.18)), matCopy(mats.safetyAmber)),
      'tray',
      new THREE.Vector3(0, 0.95, 0),
      interactables,
      explodables
    );
    strap.position.set(0, 1.32, 0);
    root.add(strap);

    // Battery A
    const batAMat = matCopy(mats.batteryBody);
    const batA = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.12, 1.08, 1.78)), batAMat),
      'cell_a',
      new THREE.Vector3(-0.65, 0, 0),
      interactables,
      explodables
    );
    batA.position.set(-0.62, 0.7, 0);
    root.add(batA);

    const topA = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.14, 0.12, 1.8)), matCopy(mats.batteryTop)),
      'cell_a',
      new THREE.Vector3(-0.65, 0.4, 0),
      interactables,
      explodables
    );
    topA.position.set(-0.62, 1.24, 0);
    root.add(topA);

    // Battery B
    const batB = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.12, 1.08, 1.78)), matCopy(mats.batteryBody)),
      'cell_b',
      new THREE.Vector3(0.65, 0, 0),
      interactables,
      explodables
    );
    batB.position.set(0.62, 0.7, 0);
    root.add(batB);

    const topB = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.14, 0.12, 1.8)), matCopy(mats.batteryTop)),
      'cell_b',
      new THREE.Vector3(0.65, 0.4, 0),
      interactables,
      explodables
    );
    topB.position.set(0.62, 1.24, 0);
    root.add(topB);

    // Terminals & Series Jumper Cable
    const posMat = matCopy(mats.dangerRed);
    const negMat = matCopy(mats.darkSteel);
    const copperMat = matCopy(mats.copper);

    const posts: Array<[number, number, THREE.Material]> = [
      [-0.86, -0.62, posMat],
      [-0.38, -0.62, negMat],
      [0.38, -0.62, posMat],
      [0.86, -0.62, negMat],
    ];
    for (const [x, z, m] of posts) {
      const post = registerPart(
        new THREE.Mesh(geo(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 16)), m),
        'terminals',
        new THREE.Vector3(0, 0.75, 0),
        interactables,
        explodables
      );
      post.position.set(x, 1.38, z);
      root.add(post);
    }

    const jumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 1.46, -0.62),
      new THREE.Vector3(0, 1.72, -0.52),
      new THREE.Vector3(0.38, 1.46, -0.62),
    ]);
    const jumper = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(jumperCurve, 20, 0.055, 12, false)), copperMat),
      'terminals',
      new THREE.Vector3(0, 0.95, 0),
      interactables,
      explodables
    );
    root.add(jumper);

    // 6 filler caps per battery
    const capGeo = geo(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12));
    for (const bx of [-0.62, 0.62]) {
      for (let i = 0; i < 6; i++) {
        const cap = new THREE.Mesh(capGeo, mats.safetyAmber);
        cap.position.set(bx - 0.34 + (i % 3) * 0.34, 1.32, i < 3 ? 0.12 : 0.56);
        root.add(cap);
      }
    }
  } else if (partId === 'turbocharger') {
    // Center bearing housing (CHRA)
    const center = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.42, 0.42, 0.88, 24)), matCopy(mats.darkSteel)),
      'center',
      new THREE.Vector3(0, 0, 0),
      interactables,
      explodables
    );
    center.rotation.z = Math.PI / 2;
    center.position.y = 1.0;
    root.add(center);

    // Oil feed flange on top
    const oilFlange = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(0.28, 0.3, 0.36)), matCopy(mats.brass)),
      'center',
      new THREE.Vector3(0, 0.65, 0),
      interactables,
      explodables
    );
    oilFlange.position.set(0, 1.48, 0);
    root.add(oilFlange);

    // Cold side Compressor Snail (Brushed Aluminum)
    const compMat = matCopy(mats.brushedAluminum);
    const compScroll = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.68, 0.32, 22, 36)), compMat),
      'compressor',
      new THREE.Vector3(-0.95, 0, 0),
      interactables,
      explodables
    );
    compScroll.rotation.y = Math.PI / 2;
    compScroll.position.set(-0.62, 1.0, 0);
    root.add(compScroll);

    const compInlet = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.46, 0.46, 0.5, 28)), compMat),
      'compressor',
      new THREE.Vector3(-1.35, 0, 0),
      interactables,
      explodables
    );
    compInlet.rotation.z = Math.PI / 2;
    compInlet.position.set(-0.92, 1.0, 0);
    root.add(compInlet);

    const compOutlet = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 20)), compMat),
      'compressor',
      new THREE.Vector3(-0.95, 0.5, 0.35),
      interactables,
      explodables
    );
    compOutlet.position.set(-0.62, 1.62, 0.36);
    root.add(compOutlet);

    // Impeller blades visible inside inlet
    const bladeGeo = geo(new THREE.BoxGeometry(0.28, 0.04, 0.38));
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(bladeGeo, mats.chrome);
      const a = (i / 8) * Math.PI * 2;
      b.position.set(-1.12, 1.0 + Math.cos(a) * 0.16, Math.sin(a) * 0.16);
      b.rotation.set(a, 0.35, 0);
      root.add(b);
    }

    // Hot side Turbine Snail (Cast Iron)
    const turbMat = matCopy(mats.castIron);
    const turbScroll = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.64, 0.3, 20, 32)), turbMat),
      'turbine',
      new THREE.Vector3(0.95, 0, 0),
      interactables,
      explodables
    );
    turbScroll.rotation.y = Math.PI / 2;
    turbScroll.position.set(0.62, 1.0, 0);
    root.add(turbScroll);

    const turbOutlet = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.42, 0.42, 0.48, 24)), turbMat),
      'turbine',
      new THREE.Vector3(1.35, 0, 0),
      interactables,
      explodables
    );
    turbOutlet.rotation.z = Math.PI / 2;
    turbOutlet.position.set(0.92, 1.0, 0);
    root.add(turbOutlet);

    // Wastegate actuator canister + linkage rod
    const act = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 20)), matCopy(mats.safetyAmber)),
      'actuator',
      new THREE.Vector3(0, 0.65, 0.85),
      interactables,
      explodables
    );
    act.rotation.z = Math.PI / 2;
    act.position.set(-0.25, 1.48, 0.72);
    root.add(act);

    const rod = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 12)), matCopy(mats.chrome)),
      'actuator',
      new THREE.Vector3(0.35, 0.65, 0.85),
      interactables,
      explodables
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0.28, 1.48, 0.72);
    root.add(rod);
  } else if (partId === 'alternator') {
    const housingMat = matCopy(mats.brushedAluminum);
    const bodyFront = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.9, 0.9, 0.56, 32)), housingMat),
      'housing',
      new THREE.Vector3(-0.55, 0, 0),
      interactables,
      explodables
    );
    bodyFront.rotation.z = Math.PI / 2;
    bodyFront.position.set(-0.28, 1.05, 0);
    root.add(bodyFront);

    const bodyRear = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.88, 0.88, 0.5, 32)), housingMat),
      'housing',
      new THREE.Vector3(0.55, 0, 0),
      interactables,
      explodables
    );
    bodyRear.rotation.z = Math.PI / 2;
    bodyRear.position.set(0.28, 1.05, 0);
    root.add(bodyRear);

    // Copper Stator core visible between halves
    const stator = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.76, 0.14, 16, 36)), matCopy(mats.copper)),
      'stator',
      new THREE.Vector3(0, 0.45, 0),
      interactables,
      explodables
    );
    stator.rotation.y = Math.PI / 2;
    stator.position.set(0, 1.05, 0);
    root.add(stator);

    // Ribbed Belt Pulley
    const pulley = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.36, 0.36, 0.38, 28)), matCopy(mats.darkSteel)),
      'pulley',
      new THREE.Vector3(-1.35, 0, 0),
      interactables,
      explodables
    );
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(-0.88, 1.05, 0);
    root.add(pulley);

    // Voltage regulator & terminals
    const reg = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(0.36, 0.58, 0.72)), matCopy(mats.batteryBody)),
      'regulator',
      new THREE.Vector3(1.25, 0.15, 0),
      interactables,
      explodables
    );
    reg.position.set(0.68, 1.12, 0.2);
    root.add(reg);

    const bPlus = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 12)), matCopy(mats.brass)),
      'regulator',
      new THREE.Vector3(1.45, 0.25, 0),
      interactables,
      explodables
    );
    bPlus.rotation.z = Math.PI / 2;
    bPlus.position.set(0.9, 1.24, 0.2);
    root.add(bPlus);

    // Mounting ears
    const ear = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(0.92, 0.22, 0.32)), matCopy(mats.brushedAluminum)),
      'housing',
      new THREE.Vector3(0, -0.55, 0),
      interactables,
      explodables
    );
    ear.position.set(0, 0.14, 0.25);
    root.add(ear);
  } else if (partId === 'radiator') {
    // Core fins panel
    const core = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(2.35, 1.85, 0.24)), matCopy(mats.radiatorCore)),
      'core',
      new THREE.Vector3(0, 0, -0.65),
      interactables,
      explodables
    );
    core.position.set(0, 1.22, 0);
    root.add(core);

    // Top & bottom tanks
    const tankMat = matCopy(mats.batteryBody);
    const topTank = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(2.5, 0.34, 0.42)), tankMat),
      'tanks',
      new THREE.Vector3(0, 0.65, 0),
      interactables,
      explodables
    );
    topTank.position.set(0, 2.26, 0);
    root.add(topTank);

    const botTank = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(2.5, 0.34, 0.42)), tankMat),
      'tanks',
      new THREE.Vector3(0, -0.55, 0),
      interactables,
      explodables
    );
    botTank.position.set(0, 0.18, 0);
    root.add(botTank);

    // Side frame rails
    for (const sx of [-1.24, 1.24]) {
      const rail = new THREE.Mesh(geo(new THREE.BoxGeometry(0.14, 1.88, 0.32)), mats.darkSteel);
      rail.position.set(sx, 1.22, 0);
      root.add(rail);
    }

    // Cooling fan hub & 7 curved blades
    const fanGroup = createZoneGroup('fan', new THREE.Vector3(0, 0, 0.95), explodables);
    const fanHub = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 24)), matCopy(mats.safetyAmber)),
      'fan',
      new THREE.Vector3(0, 0, 0),
      interactables,
      []
    );
    fanHub.rotation.x = Math.PI / 2;
    fanHub.position.set(0, 1.22, 0.38);
    fanGroup.add(fanHub);

    const bladeMat = matCopy(mats.darkSteel);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const blade = registerPart(
        new THREE.Mesh(geo(new THREE.BoxGeometry(0.2, 0.68, 0.04)), bladeMat),
        'fan',
        new THREE.Vector3(0, 0, 0),
        interactables,
        []
      );
      blade.position.set(Math.cos(a) * 0.56, 1.22 + Math.sin(a) * 0.56, 0.36);
      blade.rotation.set(0, 0.35, a + Math.PI / 2);
      fanGroup.add(blade);
    }
    root.add(fanGroup);

    // Upper coolant hose
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.88, 2.34, 0.16),
      new THREE.Vector3(-1.35, 2.48, 0.45),
      new THREE.Vector3(-1.62, 2.25, 0.72),
    ]);
    const hose = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(hoseCurve, 18, 0.09, 12, false)), matCopy(mats.coolantBlue)),
      'hoses',
      new THREE.Vector3(-0.6, 0.5, 0.6),
      interactables,
      explodables
    );
    root.add(hose);

    const lowerHose = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.09, 0.09, 0.65, 16)), matCopy(mats.coolantBlue)),
      'hoses',
      new THREE.Vector3(0.65, -0.25, 0.55),
      interactables,
      explodables
    );
    lowerHose.rotation.z = Math.PI / 2;
    lowerHose.position.set(1.38, 0.22, 0.16);
    root.add(lowerHose);
  } else if (partId === 'starter_motor') {
    const motor = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.56, 0.56, 1.65, 28)), matCopy(mats.darkSteel)),
      'motor',
      new THREE.Vector3(0.55, 0, 0),
      interactables,
      explodables
    );
    motor.rotation.z = Math.PI / 2;
    motor.position.set(0.28, 0.78, 0);
    root.add(motor);

    const solenoid = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 24)), matCopy(mats.safetyAmber)),
      'solenoid',
      new THREE.Vector3(0, 0.75, 0),
      interactables,
      explodables
    );
    solenoid.rotation.z = Math.PI / 2;
    solenoid.position.set(0.02, 1.54, 0.12);
    root.add(solenoid);

    const nose = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.58, 0.74, 0.62, 24)), matCopy(mats.brushedAluminum)),
      'mount',
      new THREE.Vector3(-0.65, 0, 0),
      interactables,
      explodables
    );
    nose.rotation.z = Math.PI / 2;
    nose.position.set(-0.78, 0.78, 0);
    root.add(nose);

    const pinion = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 12)), matCopy(mats.chrome)),
      'pinion',
      new THREE.Vector3(-1.35, 0, 0),
      interactables,
      explodables
    );
    pinion.rotation.z = Math.PI / 2;
    pinion.position.set(-1.18, 0.78, 0);
    root.add(pinion);

    const stud = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 12)), matCopy(mats.copper)),
      'solenoid',
      new THREE.Vector3(0.45, 0.85, 0),
      interactables,
      explodables
    );
    stud.rotation.z = Math.PI / 2;
    stud.position.set(0.62, 1.56, 0.12);
    root.add(stud);
  } else if (partId === 'air_compressor') {
    const crankcase = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.45, 0.75, 1.15)), matCopy(mats.castIron)),
      'drive',
      new THREE.Vector3(0, -0.45, 0),
      interactables,
      explodables
    );
    crankcase.position.set(0, 0.45, 0);
    root.add(crankcase);

    const cylMat = matCopy(mats.darkSteel);
    for (const cx of [-0.36, 0.36]) {
      const cyl = registerPart(
        new THREE.Mesh(geo(new THREE.CylinderGeometry(0.32, 0.34, 0.82, 24)), cylMat),
        'cylinders',
        new THREE.Vector3(cx * 0.45, 0.3, 0),
        interactables,
        explodables
      );
      cyl.position.set(cx, 1.16, 0);
      root.add(cyl);
    }

    const head = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.38, 0.34, 0.88)), matCopy(mats.brushedAluminum)),
      'head',
      new THREE.Vector3(0, 0.9, 0),
      interactables,
      explodables
    );
    head.position.set(0, 1.72, 0);
    root.add(head);

    const outletCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 1.88, 0),
      new THREE.Vector3(0.95, 2.08, 0.25),
      new THREE.Vector3(1.22, 1.52, 0.45),
    ]);
    const outlet = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(outletCurve, 20, 0.065, 12, false)), matCopy(mats.copper)),
      'outlet',
      new THREE.Vector3(0.85, 0.55, 0.35),
      interactables,
      explodables
    );
    root.add(outlet);

    const pulley = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.46, 0.46, 0.22, 24)), matCopy(mats.safetyAmber)),
      'drive',
      new THREE.Vector3(-0.95, -0.1, 0),
      interactables,
      explodables
    );
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(-0.92, 0.48, 0);
    root.add(pulley);
  } else if (partId === 'fuel_filter') {
    // Upper aluminum manifold head
    const head = registerPart(
      new THREE.Mesh(geo(new THREE.BoxGeometry(1.75, 0.34, 0.82)), matCopy(mats.brushedAluminum)),
      'pump',
      new THREE.Vector3(0, 0.8, 0),
      interactables,
      explodables
    );
    head.position.set(0, 1.82, 0);
    root.add(head);

    // Priming hand pump knob
    const primer = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 20)), matCopy(mats.safetyAmber)),
      'pump',
      new THREE.Vector3(0, 1.25, 0),
      interactables,
      explodables
    );
    primer.position.set(-0.55, 2.12, 0);
    root.add(primer);

    // Primary spin-on diesel filter
    const primary = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.38, 0.38, 1.18, 28)), matCopy(mats.filterWhite)),
      'primary',
      new THREE.Vector3(-0.65, -0.25, 0),
      interactables,
      explodables
    );
    primary.position.set(-0.46, 1.08, 0);
    root.add(primary);

    // Water separator filter + clear drain bowl
    const secondary = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 28)), matCopy(mats.coolantBlue)),
      'separator',
      new THREE.Vector3(0.65, -0.2, 0),
      interactables,
      explodables
    );
    secondary.position.set(0.46, 1.22, 0);
    root.add(secondary);

    const bowl = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.34, 0.24, 0.42, 24)), matCopy(mats.brass)),
      'separator',
      new THREE.Vector3(0.65, -0.75, 0),
      interactables,
      explodables
    );
    bowl.position.set(0.46, 0.54, 0);
    root.add(bowl);

    // Fuel braided hoses
    const feedCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.88, 1.84, 0),
      new THREE.Vector3(-1.35, 1.72, 0.22),
      new THREE.Vector3(-1.55, 1.15, 0.36),
    ]);
    const feed = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(feedCurve, 18, 0.05, 12, false)), matCopy(mats.dangerRed)),
      'lines',
      new THREE.Vector3(-0.7, 0.35, 0.4),
      interactables,
      explodables
    );
    root.add(feed);

    const returnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.88, 1.84, 0),
      new THREE.Vector3(1.35, 1.72, -0.18),
      new THREE.Vector3(1.52, 1.15, -0.28),
    ]);
    const ret = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(returnCurve, 18, 0.05, 12, false)), matCopy(mats.safetyAmber)),
      'lines',
      new THREE.Vector3(0.7, 0.35, -0.4),
      interactables,
      explodables
    );
    root.add(ret);
  } else if (partId === 'clutch_kit') {
    // Heavy Flywheel
    const fw = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(1.24, 1.24, 0.24, 40)), matCopy(mats.castIron)),
      'flywheel',
      new THREE.Vector3(-0.95, 0, 0),
      interactables,
      explodables
    );
    fw.rotation.z = Math.PI / 2;
    fw.position.set(-0.34, 1.32, 0);
    root.add(fw);

    // Friction Clutch Disc
    const disc = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(1.04, 1.04, 0.14, 36)), matCopy(mats.clutchFriction)),
      'disc',
      new THREE.Vector3(0, 0, 0),
      interactables,
      explodables
    );
    disc.rotation.z = Math.PI / 2;
    disc.position.set(0.02, 1.32, 0);
    root.add(disc);

    // Damper springs inside disc
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spring = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 12)), mats.safetyAmber);
      spring.rotation.x = a;
      spring.position.set(0.02, 1.32 + Math.cos(a) * 0.42, Math.sin(a) * 0.42);
      root.add(spring);
    }

    // Pressure plate cover
    const cover = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.9, 0.18, 16, 36)), matCopy(mats.brushedAluminum)),
      'pressure',
      new THREE.Vector3(0.85, 0, 0),
      interactables,
      explodables
    );
    cover.rotation.y = Math.PI / 2;
    cover.position.set(0.32, 1.32, 0);
    root.add(cover);

    // Release Bearing (Throwout)
    const bearing = registerPart(
      new THREE.Mesh(geo(new THREE.TorusGeometry(0.32, 0.11, 14, 28)), matCopy(mats.chrome)),
      'bearing',
      new THREE.Vector3(1.55, 0, 0),
      interactables,
      explodables
    );
    bearing.rotation.y = Math.PI / 2;
    bearing.position.set(0.66, 1.32, 0);
    root.add(bearing);
  } else if (partId === 'leaf_spring') {
    // Stacked curved leaf springs
    const leafMat = matCopy(mats.castIron);
    const lengths = [2.9, 2.55, 2.15, 1.7, 1.25];
    lengths.forEach((len, idx) => {
      const leaf = registerPart(
        new THREE.Mesh(geo(new THREE.BoxGeometry(len, 0.1, 0.48)), leafMat),
        'leaves',
        new THREE.Vector3(0, (2 - idx) * -0.18, 0),
        interactables,
        explodables
      );
      leaf.position.set(0, 0.72 - idx * 0.11, 0);
      root.add(leaf);
    });

    // U-Bolts clamp assembly
    const uMat = matCopy(mats.safetyAmber);
    for (const ux of [-0.34, 0.34]) {
      const u = registerPart(
        new THREE.Mesh(geo(new THREE.BoxGeometry(0.08, 0.72, 0.6)), uMat),
        'ubolt',
        new THREE.Vector3(ux * 0.4, -0.45, 0),
        interactables,
        explodables
      );
      u.position.set(ux, 0.56, 0);
      root.add(u);
    }

    // Air suspension bellow (rubber air bag)
    const bagMat = matCopy(mats.rubber);
    const bagTop = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.46, 0.42, 0.4, 24)), bagMat),
      'airbag',
      new THREE.Vector3(0.95, 0.6, 0),
      interactables,
      explodables
    );
    bagTop.position.set(0.92, 1.25, 0);
    root.add(bagTop);

    const bagBot = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.42, 0.46, 0.4, 24)), bagMat),
      'airbag',
      new THREE.Vector3(0.95, 0.25, 0),
      interactables,
      explodables
    );
    bagBot.position.set(0.92, 0.94, 0);
    root.add(bagBot);

    // Shock absorber
    const shockLower = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.14, 0.14, 0.85, 16)), matCopy(mats.coolantBlue)),
      'shock',
      new THREE.Vector3(-0.85, 0.4, 0.4),
      interactables,
      explodables
    );
    shockLower.rotation.z = -0.22;
    shockLower.position.set(-0.78, 1.04, 0.36);
    root.add(shockLower);

    const shockUpper = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 16)), matCopy(mats.chrome)),
      'shock',
      new THREE.Vector3(-0.95, 0.9, 0.4),
      interactables,
      explodables
    );
    shockUpper.rotation.z = -0.22;
    shockUpper.position.set(-0.62, 1.56, 0.36);
    root.add(shockUpper);
  } else if (partId === 'exhaust_dpf') {
    // DPF main stainless canister
    const can = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.56, 0.56, 1.85, 32)), matCopy(mats.brushedAluminum)),
      'canister',
      new THREE.Vector3(0, 0.35, 0),
      interactables,
      explodables
    );
    can.rotation.z = Math.PI / 2;
    can.position.set(0, 0.92, 0);
    root.add(can);

    // Retaining bands
    for (const bx of [-0.62, 0.62]) {
      const band = new THREE.Mesh(geo(new THREE.TorusGeometry(0.58, 0.04, 10, 32)), mats.darkSteel);
      band.rotation.y = Math.PI / 2;
      band.position.set(bx, 0.92, 0);
      root.add(band);
    }

    // Inlet pipe & flange
    const inlet = registerPart(
      new THREE.Mesh(geo(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 20)), matCopy(mats.castIron)),
      'inlet',
      new THREE.Vector3(-0.95, 0, 0),
      interactables,
      explodables
    );
    inlet.rotation.z = Math.PI / 2;
    inlet.position.set(-1.32, 0.92, 0);
    root.add(inlet);

    // Outlet bent stack
    const outCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.92, 0.92, 0),
      new THREE.Vector3(1.38, 0.98, 0),
      new THREE.Vector3(1.56, 1.62, 0),
    ]);
    const outlet = registerPart(
      new THREE.Mesh(geo(new THREE.TubeGeometry(outCurve, 20, 0.22, 16, false)), matCopy(mats.chrome)),
      'outlet',
      new THREE.Vector3(0.95, 0.3, 0),
      interactables,
      explodables
    );
    root.add(outlet);

    // NOx / Temp sensors
    for (const sx of [-0.36, 0.36]) {
      const sensor = registerPart(
        new THREE.Mesh(geo(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12)), matCopy(mats.safetyAmber)),
        'sensors',
        new THREE.Vector3(0, 0.95, 0.4),
        interactables,
        explodables
      );
      sensor.position.set(sx, 1.62, 0.22);
      sensor.rotation.x = 0.35;
      root.add(sensor);
    }
  }

  // Ground every assembled part flush on y = 0 with bottom-center pivot
  const bbox = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  bbox.getCenter(center);
  const minY = bbox.min.y;

  // Offset every explodable child's base position relative to grounding shift
  const shiftX = -center.x;
  const shiftY = -minY + 0.06;
  const shiftZ = -center.z;

  root.children.forEach((child) => {
    child.position.x += shiftX;
    child.position.y += shiftY;
    child.position.z += shiftZ;
  });
  explodables.forEach((item) => {
    item.basePos.copy(item.obj.position);
  });

  // Add subtle soft radial contact shadow disc at y = 0.015 (never floats, never z-fights)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = geo(new THREE.CircleGeometry(2.05, 32));
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  ownedMaterials.push(shadowMat);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  return {
    root,
    interactables,
    explodables,
    dispose: () => {
      ownedGeometries.forEach((g) => g.dispose());
      ownedMaterials.forEach((m) => m.dispose());
      shadowTex.dispose();
    },
  };
}
