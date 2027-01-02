import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Layers,
  MapPin,
  RotateCcw,
  Search,
  Send,
  Wrench,
} from 'lucide-react';
import {
  resolvePartForSearch,
  searchTruckParts,
  SEVERITY_LABELS,
  TRUCK_PARTS_CATALOG,
  type TruckPartModelId,
} from '../lib/truckParts';
import type {
  DriverLocation,
  PartInspectionAttachment,
  PartSeverity,
  Workshop,
} from '../types';
import { buildTruckPartModel, type BuiltPartAssembly } from './part3d/builders';
import { createPartMaterialLibrary, type PartMaterialLibrary } from './part3d/materials';

interface PartInspector3DProps {
  driverLocation: DriverLocation | null;
  nearestWorkshop: Workshop | null;
  onSendToRoadside: (attachment: PartInspectionAttachment) => void;
}

type CameraPreset = 'iso' | 'front' | 'side' | 'top';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; label: string }> = {
  iso: { pos: [5.0, 3.5, 5.6], label: 'ثلاثي الأبعاد' },
  front: { pos: [0.0, 2.0, 6.8], label: 'أمامي' },
  side: { pos: [6.8, 2.0, 0.2], label: 'جانبي' },
  top: { pos: [0.2, 7.2, 2.4], label: 'علوي' },
};

const SEVERITY_COLORS: Record<PartSeverity, number> = {
  minor: 0x38bdf8,
  replace: 0xf59e0b,
  critical: 0xef4444,
};

// Scratch objects reused outside the render loop (zero per-frame allocations)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3(0, 1.25, 0);
const _tempVec = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function applyZoneHighlight(
  assembly: BuiltPartAssembly | null,
  activeZoneId: string | null,
  severity: PartSeverity
): void {
  if (!assembly) return;
  const tintHex = SEVERITY_COLORS[severity];
  assembly.interactables.forEach((mesh) => {
    const mat = mesh.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    if (activeZoneId && mesh.userData.zoneId === activeZoneId) {
      mat.emissive.setHex(tintHex);
      mat.emissiveIntensity = 0.42;
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
  });
}

export const PartInspector3D: React.FC<PartInspector3DProps> = ({
  driverLocation,
  nearestWorkshop,
  onSendToRoadside,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [manualPartId, setManualPartId] = useState<TruckPartModelId | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('');
  const [severity, setSeverity] = useState<PartSeverity>('replace');
  const [driverNotes, setDriverNotes] = useState('');
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const searchResults = useMemo(() => searchTruckParts(searchQuery), [searchQuery]);

  const resolved = useMemo(() => {
    if (manualPartId && !searchQuery.trim()) {
      const match = TRUCK_PARTS_CATALOG.find((p) => p.id === manualPartId) || TRUCK_PARTS_CATALOG[0];
      return {
        part: match,
        displayNameAr: match.nameAr,
        displayNameEn: match.nameEn,
        isCustomSearch: false,
      };
    }
    if (manualPartId && searchResults.some((p) => p.id === manualPartId)) {
      const match = searchResults.find((p) => p.id === manualPartId)!;
      return {
        part: match,
        displayNameAr: match.nameAr,
        displayNameEn: match.nameEn,
        isCustomSearch: false,
      };
    }
    return resolvePartForSearch(searchQuery);
  }, [manualPartId, searchQuery, searchResults]);

  const activePart = resolved.part;

  // Ensure selected zone always belongs to the active part
  useEffect(() => {
    if (!activePart.zones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(activePart.zones[0]?.id || '');
    }
  }, [activePart, selectedZoneId]);

  const activeZone =
    activePart.zones.find((z) => z.id === selectedZoneId) || activePart.zones[0];

  // Isolated Three.js scene refs
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneStateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    mats: PartMaterialLibrary;
    assembly: BuiltPartAssembly | null;
    isSoftwareGl: boolean;
    explodeCurrent: number;
    explodeTarget: number;
    camAnimating: boolean;
    camTargetPos: THREE.Vector3;
    requestRender: () => void;
    loadPart: (partId: TruckPartModelId) => void;
  } | null>(null);

  const selectedZoneRef = useRef(selectedZoneId);
  const severityRef = useRef(severity);
  const onZonePickRef = useRef<(zoneId: string) => void>(() => {});

  selectedZoneRef.current = selectedZoneId;
  severityRef.current = severity;
  onZonePickRef.current = (zoneId: string) => {
    setSelectedZoneId(zoneId);
  };

  // Mount Three.js renderer once
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح. يمكنك اختيار منطقة العطل وإرسال الطلب مباشرة.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'part-3d-canvas');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.042);

    // Studio environment reflections (PMREM RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 640) / (container.clientHeight || 420),
      0.1,
      60
    );
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_targetLook);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 11.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    // Warm/cool 3-point studio lighting rig (<= 1 shadow caster)
    const hemi = new THREE.HemisphereLight(0xc8dcf8, 0x1e2530, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
    keyLight.position.set(5.5, 8.2, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
    rimLight.position.set(-5.0, 4.0, -5.5);
    scene.add(rimLight);

    // Subtle grounded workshop floor disc + concentric technical grid
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.12,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(12, 24, 0x334155, 0x1e293b);
    grid.position.y = 0.008;
    const gridMat = grid.material as THREE.Material;
    if ('polygonOffset' in gridMat) {
      gridMat.polygonOffset = true;
      gridMat.polygonOffsetFactor = -1;
      gridMat.polygonOffsetUnits = -1;
    }
    scene.add(grid);

    const mats = createPartMaterialLibrary(renderer.capabilities.getMaxAnisotropy());

    // On-demand render scheduler with SwiftShader afterDraw() fence pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const st = sceneStateRef.current;
        let needsFollowUp = false;

        if (st) {
          // Smooth exploded view interpolation
          if (Math.abs(st.explodeCurrent - st.explodeTarget) > 0.004) {
            st.explodeCurrent = st.isSoftwareGl
              ? st.explodeTarget
              : THREE.MathUtils.damp(st.explodeCurrent, st.explodeTarget, 9, dt);
            needsFollowUp = Math.abs(st.explodeCurrent - st.explodeTarget) > 0.004;
            if (st.assembly) {
              st.assembly.explodables.forEach((entry) => {
                _tempVec
                  .copy(entry.basePos)
                  .addScaledVector(entry.explodeOffset, st.explodeCurrent);
                entry.obj.position.copy(_tempVec);
              });
            }
          }

          // Smooth camera preset glide
          if (st.camAnimating) {
            if (st.isSoftwareGl) {
              camera.position.copy(st.camTargetPos);
              controls.target.copy(_targetLook);
              st.camAnimating = false;
            } else {
              camera.position.x = THREE.MathUtils.damp(camera.position.x, st.camTargetPos.x, 7, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, st.camTargetPos.y, 7, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, st.camTargetPos.z, 7, dt);
              controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 7, dt);
              controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 7, dt);
              controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 7, dt);
              if (camera.position.distanceTo(st.camTargetPos) < 0.04) {
                camera.position.copy(st.camTargetPos);
                st.camAnimating = false;
              } else {
                needsFollowUp = true;
              }
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsFollowUp) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const loadPart = (partId: TruckPartModelId) => {
      const st = sceneStateRef.current;
      if (!st) return;
      if (st.assembly) {
        scene.remove(st.assembly.root);
        st.assembly.dispose();
        st.assembly = null;
      }
      const next = buildTruckPartModel(partId, mats);
      // Apply current explode factor immediately
      next.explodables.forEach((entry) => {
        _tempVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, st.explodeCurrent);
        entry.obj.position.copy(_tempVec);
      });
      applyZoneHighlight(next, selectedZoneRef.current, severityRef.current);
      st.assembly = next;
      scene.add(next.root);
      requestRender();
    };

    const stateObj = {
      renderer,
      scene,
      camera,
      controls,
      mats,
      assembly: null as BuiltPartAssembly | null,
      isSoftwareGl,
      explodeCurrent: 0,
      explodeTarget: 0,
      camAnimating: false,
      camTargetPos: _targetPos.clone().set(...CAMERA_PRESETS.iso.pos),
      requestRender,
      loadPart,
    };
    sceneStateRef.current = stateObj;

    // Load initial part
    loadPart(activePart.id);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Cancel camera glide when user grabs OrbitControls
    const onControlStart = () => {
      stateObj.camAnimating = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Click raycasting on sub-zones (ignore drags)
    let pointerDownX = 0;
    let pointerDownY = 0;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 6 || !stateObj.assembly) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(stateObj.assembly.interactables, false);
      if (hits.length > 0) {
        const zId = hits[0].object.userData.zoneId as string | undefined;
        if (zId) {
          onZonePickRef.current(zId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL context loss guard
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('انقطع عرض الرسومات ثلاثية الأبعاد مؤقتاً. أعد تحميل الصفحة أو أرسل الطلب باستخدام بيانات القطعة.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (stateObj.assembly) {
        stateObj.assembly.dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      mats.dispose();
      renderer.dispose();
      sceneStateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap 3D model when searched/selected part changes
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    st.loadPart(activePart.id);
  }, [activePart.id]);

  // Update highlighted damaged zone & severity tint in 3D
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st || !st.assembly) return;
    applyZoneHighlight(st.assembly, selectedZoneId, severity);
    st.requestRender();
  }, [selectedZoneId, severity, activePart.id]);

  // Update exploded view slider target
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    st.explodeTarget = explodeFactor;
    if (st.isSoftwareGl && st.assembly) {
      st.explodeCurrent = explodeFactor;
      st.assembly.explodables.forEach((entry) => {
        _tempVec.copy(entry.basePos).addScaledVector(entry.explodeOffset, explodeFactor);
        entry.obj.position.copy(_tempVec);
      });
    }
    st.requestRender();
  }, [explodeFactor]);

  const applyCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    const st = sceneStateRef.current;
    if (!st) return;
    st.camTargetPos.set(...CAMERA_PRESETS[preset].pos);
    st.camAnimating = true;
    st.requestRender();
  }, []);

  const handleSend = () => {
    let snapshotDataUrl: string | null = null;
    const st = sceneStateRef.current;
    if (st && !webglError) {
      try {
        // Explicit synchronous render right before reading drawing buffer
        st.controls.update();
        st.renderer.render(st.scene, st.camera);
        snapshotDataUrl = st.renderer.domElement.toDataURL('image/jpeg', 0.78);
      } catch {
        snapshotDataUrl = null;
      }
    }

    onSendToRoadside({
      partId: activePart.id,
      partNameAr: resolved.displayNameAr,
      partNameEn: resolved.displayNameEn,
      partCode: activePart.code,
      categoryAr: activePart.categoryAr,
      isCustomSearch: resolved.isCustomSearch,
      damagedZoneId: activeZone?.id || activePart.zones[0].id,
      damagedZoneLabelAr: activeZone?.labelAr || activePart.zones[0].labelAr,
      severity,
      notes: driverNotes.trim() || undefined,
      snapshotDataUrl,
    });
  };

  return (
    <div className="space-y-5" data-testid="part-inspector-view">
      {/* Search Header */}
      <section className="bg-[#111827] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
              <Box className="w-5 h-5 text-[#F59E0B]" />
              <span>فحص القطعة التالفة ثلاثي الأبعاد (3D)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              ابحث عن أي قطعة في الشاحنة لتظهر أمامك ثلاثية الأبعاد، حدّد موضع العطل، وأرسلها مباشرة لأقرب خدمة طريق.
            </p>
          </div>
          {nearestWorkshop && (
            <div className="text-xs text-slate-300 flex items-center gap-1.5 bg-[#0F172A] border border-slate-800 rounded-xl px-3.5 py-2 shrink-0">
              <MapPin className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>
                أقرب خدمة طريق: <strong className="text-white">{nearestWorkshop.name}</strong>
                {nearestWorkshop.distanceKm !== undefined ? ` · ${nearestWorkshop.distanceKm} كم` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setManualPartId(null);
            }}
            placeholder="ابحث عن أي قطعة (مثال: إطار، فرامل، بطارية، تيربو، دينامو، ردياتير، سلف، شكمان...)"
            aria-label="ابحث عن قطعة الشاحنة التالفة"
            className="w-full min-h-[46px] pr-10 pl-4 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
          />
        </div>

        {/* Interactive catalog selector */}
        <div className="flex flex-wrap gap-2">
          {(searchResults.length > 0 ? searchResults : TRUCK_PARTS_CATALOG.slice(0, 6)).map((part) => {
            const active = activePart.id === part.id && !resolved.isCustomSearch;
            return (
              <button
                key={part.id}
                type="button"
                onClick={() => {
                  setManualPartId(part.id);
                  if (searchQuery.trim() && !searchResults.some((p) => p.id === part.id)) {
                    setSearchQuery('');
                  }
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                    : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {part.nameAr}
              </button>
            );
          })}
        </div>

        {resolved.isCustomSearch && (
          <div className="text-xs text-amber-200 bg-[#0F172A] border border-amber-700/60 rounded-xl px-3.5 py-2.5">
            تم عرض نموذج تشخيصي ثلاثي الأبعاد قريب للقطعة <strong>«{resolved.displayNameAr}»</strong> — يمكنك تدوير القطعة وتحديد المنطقة المتضررة وإرسال الاسم الكامل لأقرب ورشة.
          </div>
        )}
      </section>

      {/* Main Split: Unobstructed 3D Viewport + Damage Details Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* 3D Viewport Column */}
        <section className="lg:col-span-8 bg-[#0B1220] border border-slate-800 rounded-2xl overflow-hidden relative min-h-[430px] sm:min-h-[520px] flex flex-col">
          {/* Isolated WebGL mount container */}
          <div
            ref={canvasMountRef}
            className="w-full h-full min-h-[430px] sm:min-h-[520px] flex-1 cursor-grab active:cursor-grabbing"
          />

          {/* Minimal Top Title Badge (solid rgba, zero backdrop-blur over WebGL) */}
          <div className="pointer-events-none absolute top-3 right-3 bg-[#0F172A]/90 border border-slate-700/80 rounded-xl px-3.5 py-2 max-w-[75%]">
            <div className="text-xs sm:text-sm font-extrabold text-white leading-snug">
              {resolved.displayNameAr}
            </div>
            <div className="text-[11px] text-slate-400">
              <span className="font-mono" dir="ltr">{activePart.code}</span>
              {' · '}
              <span>{activePart.categoryAr}</span>
            </div>
          </div>

          <div className="pointer-events-none absolute top-3 left-3 hidden sm:block bg-[#0F172A]/85 border border-slate-800 rounded-xl px-3 py-1.5 text-[11px] text-slate-300">
            اسحب للتدوير · مرّر للتكبير · انقر على القطعة لتحديد العطل
          </div>

          {/* WebGL Fallback */}
          {webglError && (
            <div className="absolute inset-0 bg-[#0B1220] flex flex-col items-center justify-center p-6 text-center space-y-3 z-20">
              <Wrench className="w-10 h-10 text-[#F59E0B]" />
              <p className="text-sm font-bold text-white">{webglError}</p>
            </div>
          )}

          {/* Unified Collapsible Bottom Control Dock (solid rgba, zero backdrop-blur) */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(94%,700px)] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockExpanded((v) => !v)}
              className="mb-1 px-3 py-1 rounded-t-lg bg-[#111827]/95 border border-b-0 border-slate-700 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1"
            >
              {dockExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <span>{dockExpanded ? 'إخفاء أدوات العرض' : 'إظهار أدوات العرض'}</span>
            </button>

            {dockExpanded && (
              <div className="w-full bg-[#111827]/95 border border-slate-700 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                {/* Exploded view slider */}
                <label className="flex items-center gap-2 text-xs text-slate-200 min-w-[180px] flex-1">
                  <Layers className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span className="whitespace-nowrap font-bold">تفكيك القطعة</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="flex-1 accent-[#F59E0B]"
                    aria-label="مستوى تفكيك القطعة ثلاثية الأبعاد"
                  />
                  <span className="font-mono text-[11px] text-[#F59E0B] w-9 text-left tabular-nums">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                {/* Camera angle presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['iso', 'front', 'side', 'top'] as CameraPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyCameraPreset(preset)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 ${
                        cameraPreset === preset
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                          : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {CAMERA_PRESETS[preset].label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setExplodeFactor(0);
                      applyCameraPreset('iso');
                    }}
                    aria-label="إعادة ضبط العرض"
                    className="p-1.5 rounded-lg bg-[#1E293B] border border-slate-700 text-slate-300 hover:text-[#F59E0B]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Inspection & Dispatch Column */}
        <section className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#F59E0B]">تقرير فحص القطعة</div>
            <h3 className="text-base font-extrabold text-white">{resolved.displayNameAr}</h3>
            <p className="text-xs text-slate-400 leading-relaxed">{activePart.summaryAr}</p>
          </div>

          {/* Select Damaged Zone */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-200">1. حدّد الجزء الخربان (أو انقر عليه في المجسم 3D)</div>
            <div className="grid grid-cols-1 gap-2">
              {activePart.zones.map((zone) => {
                const selected = zone.id === selectedZoneId;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={`w-full text-right px-3.5 py-2.5 rounded-xl border transition-colors ${
                      selected
                        ? 'bg-[#1E293B] border-[#F59E0B] text-white'
                        : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{zone.labelAr}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{zone.hintAr}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-200">2. درجة خطورة العطل</div>
            <div className="grid grid-cols-3 gap-2">
              {(['minor', 'replace', 'critical'] as PartSeverity[]).map((lvl) => {
                const active = severity === lvl;
                const activeClass =
                  lvl === 'critical'
                    ? 'bg-red-600 border-red-500 text-white'
                    : lvl === 'replace'
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                    : 'bg-sky-600 border-sky-500 text-white';
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverity(lvl)}
                    className={`min-h-[42px] px-2 rounded-xl border text-[11px] font-extrabold transition-colors ${
                      active
                        ? activeClass
                        : 'bg-[#0F172A] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {lvl === 'minor' ? 'فحص بسيط' : lvl === 'replace' ? 'استبدال' : 'طارئ جداً'}
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] text-slate-400">
              المختار: <strong className="text-slate-200">{SEVERITY_LABELS[severity]}</strong>
            </div>
          </div>

          {/* Quick Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-200" htmlFor="part-notes">
              3. ملاحظة سريعة للفني (اختياري)
            </label>
            <textarea
              id="part-notes"
              rows={2}
              value={driverNotes}
              onChange={(e) => setDriverNotes(e.target.value)}
              placeholder="مثال: الشاحنة محملة، يوجد تهريب زيت مستمر، احتاج قطعة بديلة فوراً..."
              className="w-full p-3 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-[#F59E0B] outline-none text-xs text-white placeholder:text-slate-500 resize-none"
            />
          </div>

          {/* Send Action */}
          <div className="mt-auto space-y-2 pt-2">
            <button
              type="button"
              onClick={handleSend}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>إرسال القطعة لأقرب خدمة طريق</span>
            </button>
            {!driverLocation && (
              <p className="text-[11px] text-amber-300 text-center">
                سيُطلب منك تحديد موقعك (GPS أو مدينة) قبل تأكيد الإرسال للورشة الأقرب.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
