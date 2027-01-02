import * as THREE from 'three';

export interface PartMaterialLibrary {
  rubber: THREE.MeshStandardMaterial;
  rubberTread: THREE.MeshStandardMaterial;
  brushedAluminum: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  batteryBody: THREE.MeshStandardMaterial;
  batteryTop: THREE.MeshStandardMaterial;
  safetyAmber: THREE.MeshStandardMaterial;
  coolantBlue: THREE.MeshStandardMaterial;
  dangerRed: THREE.MeshStandardMaterial;
  filterWhite: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  clutchFriction: THREE.MeshStandardMaterial;
  radiatorCore: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createNoiseCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, size);
  }
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function createPartMaterialLibrary(maxAnisotropy: number): PartMaterialLibrary {
  const textures: THREE.Texture[] = [];

  // Brushed metal streak bump texture
  const brushedCanvas = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const shade = 110 + ((y * 37) % 45);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, s, 1);
    }
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % s;
      const y = (i * 41) % s;
      const w = 24 + (i % 50);
      const shade = 95 + (i % 70);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      ctx.fillRect(x, y, w, 1);
    }
  });
  const brushedBump = configureTexture(brushedCanvas, false, maxAnisotropy, 2, 2);
  textures.push(brushedBump);

  // Heavy truck tire tread bump texture
  const treadCanvas = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#dadada';
    const cols = 4;
    const rows = 8;
    const cw = s / cols;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const offset = (c % 2) * (rh * 0.3);
        ctx.fillRect(c * cw + 5, ((r * rh + offset) % s) + 3, cw - 10, rh - 7);
      }
    }
  });
  const treadBump = configureTexture(treadCanvas, false, maxAnisotropy, 6, 1);
  textures.push(treadBump);

  // Cast iron grain bump texture
  const castCanvas = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 97) % s;
      const y = (i * 53) % s;
      const v = 90 + ((i * 29) % 85);
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.fillRect(x, y, 2, 2);
    }
  });
  const castBump = configureTexture(castCanvas, false, maxAnisotropy, 3, 3);
  textures.push(castBump);

  // Radiator cooling fin stripe texture
  const finCanvas = createNoiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#222b38';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      ctx.fillStyle = '#b9c6d6';
      ctx.fillRect(0, y, s, 2);
      ctx.fillStyle = '#627185';
      ctx.fillRect(0, y + 2, s, 1);
    }
    for (let x = 0; x < s; x += 28) {
      ctx.fillStyle = '#8b9ab0';
      ctx.fillRect(x, 0, 3, s);
    }
  });
  const finColor = configureTexture(finCanvas, true, maxAnisotropy, 2, 2);
  textures.push(finColor);

  const materials: THREE.Material[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const rubber = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262d,
      roughness: 0.9,
      metalness: 0.04,
      bumpMap: castBump,
      bumpScale: 0.015,
    })
  );

  const rubberTread = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a31,
      roughness: 0.88,
      metalness: 0.05,
      bumpMap: treadBump,
      bumpScale: 0.06,
    })
  );

  const brushedAluminum = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.3,
      metalness: 0.88,
      bumpMap: brushedBump,
      bumpScale: 0.015,
    })
  );

  const castIron = track(
    new THREE.MeshStandardMaterial({
      color: 0x525a66,
      roughness: 0.65,
      metalness: 0.72,
      bumpMap: castBump,
      bumpScale: 0.03,
    })
  );

  const darkSteel = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.44,
      metalness: 0.8,
      bumpMap: brushedBump,
      bumpScale: 0.01,
    })
  );

  const chrome = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8edf3,
      roughness: 0.16,
      metalness: 0.96,
    })
  );

  const copper = track(
    new THREE.MeshStandardMaterial({
      color: 0xc87533,
      roughness: 0.28,
      metalness: 0.9,
      bumpMap: brushedBump,
      bumpScale: 0.02,
    })
  );

  const batteryBody = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2530,
      roughness: 0.58,
      metalness: 0.12,
    })
  );

  const batteryTop = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.46,
      metalness: 0.18,
    })
  );

  const safetyAmber = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.38,
      metalness: 0.22,
    })
  );

  const coolantBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.35,
      metalness: 0.25,
    })
  );

  const dangerRed = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.36,
      metalness: 0.22,
    })
  );

  const filterWhite = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.42,
      metalness: 0.15,
    })
  );

  const brass = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      roughness: 0.3,
      metalness: 0.88,
    })
  );

  const clutchFriction = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b4237,
      roughness: 0.86,
      metalness: 0.12,
      bumpMap: castBump,
      bumpScale: 0.04,
    })
  );

  const radiatorCore = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: finColor,
      bumpMap: finColor,
      bumpScale: 0.05,
      roughness: 0.42,
      metalness: 0.68,
    })
  );

  return {
    rubber,
    rubberTread,
    brushedAluminum,
    castIron,
    darkSteel,
    chrome,
    copper,
    batteryBody,
    batteryTop,
    safetyAmber,
    coolantBlue,
    dangerRed,
    filterWhite,
    brass,
    clutchFriction,
    radiatorCore,
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
