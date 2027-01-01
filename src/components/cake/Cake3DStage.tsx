import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildPipingBorder,
  buildSliceCutFaceGroup,
  buildTierDripGroup,
  buildToppingMesh,
  createCakeCrossSectionTexture,
  createContactShadowTexture,
  createFrostingBumpTexture,
  createMarblePedestalTexture,
  createPlaqueCanvasTexture,
  createTierBodyGeometry,
  disposeObjectSubtree,
  sampleCakePerimeter,
} from './cake3dGeometry';
import { getTierMetrics, type Cake3DConfig } from './cake3dTypes';

export interface Cake3DStageHandle {
  captureSnapshot: () => string | null;
  resetCamera: () => void;
  zoomBy: (delta: number) => void;
  toggleSpin: () => boolean;
}

interface Cake3DStageProps {
  config: Cake3DConfig;
  autoRotate?: boolean;
  onSpinChange?: (spinning: boolean) => void;
  onInteract?: () => void;
  className?: string;
}

// Reusable module-scope math helpers (zero GC inside frame loop)
const _vTarget = new THREE.Vector3();
const _vPos = new THREE.Vector3();

// Cutaway wedge spans the front-right 56° sector so camera immediately sees interior layers
const SLICE_START_ANGLE = Math.PI * 0.22;
const SLICE_SWEEP_ANGLE = Math.PI * 0.31; // ~56°
const SLICE_MID_ANGLE = SLICE_START_ANGLE + SLICE_SWEEP_ANGLE * 0.5;
const SLICE_DIR_X = Math.cos(SLICE_MID_ANGLE);
const SLICE_DIR_Z = Math.sin(SLICE_MID_ANGLE);

interface ToppingAnimState {
  group: THREE.Group;
  yTarget: number;
  yCurrent: number;
  yVel: number;
  squash: number;
  inWedge: boolean;
  baseX: number;
  baseZ: number;
}

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const Cake3DStage = forwardRef<Cake3DStageHandle, Cake3DStageProps>(
  function Cake3DStage(
    { config, autoRotate = true, onSpinChange, onInteract, className = '' },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const configRef = useRef<Cake3DConfig>(config);
    configRef.current = config;

    const autoRotateRef = useRef<boolean>(autoRotate);
    autoRotateRef.current = autoRotate;

    const onSpinChangeRef = useRef(onSpinChange);
    onSpinChangeRef.current = onSpinChange;

    const onInteractRef = useRef(onInteract);
    onInteractRef.current = onInteract;

    const [webglLost, setWebglLost] = useState(false);

    // Imperative hooks bridge into mounted Three.js engine
    const engineRef = useRef<{
      rebuildCake: () => void;
      updatePlaque: () => void;
      updateColorsAndFinish: () => void;
      syncToppings: () => void;
      setSliceTarget: (open: boolean) => void;
      setSpin: (spin: boolean) => void;
      captureSnapshot: () => string | null;
      resetCamera: () => void;
      zoomBy: (delta: number) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => engineRef.current?.captureSnapshot() ?? null,
      resetCamera: () => engineRef.current?.resetCamera(),
      zoomBy: (delta: number) => engineRef.current?.zoomBy(delta),
      toggleSpin: () => {
        const next = !autoRotateRef.current;
        autoRotateRef.current = next;
        engineRef.current?.setSpin(next);
        onSpinChangeRef.current?.(next);
        return next;
      },
    }));

    // Mount Three.js scene ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const handleContextRestored = () => {
        setWebglLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // Warm bakery studio backdrop matching our cream / espresso / gold aesthetic
      const scene = new THREE.Scene();
      const studioBg = new THREE.Color(0xf6ede1);
      scene.background = studioBg;
      scene.fog = new THREE.Fog(0xf6ede1, 10.5, 22);

      // Studio environment reflections (for metallic gold leaf, brushed rims & glossy ganache)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(
        34,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        60
      );
      const defaultCamPos = new THREE.Vector3(0.4, 3.35, 6.2);
      const defaultTarget = new THREE.Vector3(0, 1.05, 0);
      camera.position.copy(defaultCamPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.minDistance = 2.8;
      controls.maxDistance = 10.5;
      controls.minPolarAngle = 0.22;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      controls.autoRotateSpeed = 0.9;
      controls.target.copy(defaultTarget);
      controls.update();

      // Studio 3-point lighting rig (warm key, cool hemisphere fill, crisp rim backlight)
      const hemi = new THREE.HemisphereLight(0xf3f6ff, 0xcba98a, 1.05);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff3de, 2.05);
      keyLight.position.set(4.5, 7.5, 5.2);
      keyLight.castShadow = !isSoftwareGl;
      if (keyLight.castShadow) {
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 20;
        keyLight.shadow.camera.left = -3.8;
        keyLight.shadow.camera.right = 3.8;
        keyLight.shadow.camera.top = 4.2;
        keyLight.shadow.camera.bottom = -3.2;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.025;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xffe7c2, 0.95);
      rimLight.position.set(-4.8, 4.2, -5.0);
      scene.add(rimLight);

      // Soft curved studio floor sweep
      const floorGeo = new THREE.CircleGeometry(14, 48);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0xf1e5d5,
        roughness: 0.94,
        metalness: 0.0,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.82;
      floor.receiveShadow = true;
      scene.add(floor);

      // Turntable pedestal group (Cream marble + brushed gold rim + sculpted Lathe stand)
      const pedestalGroup = new THREE.Group();
      scene.add(pedestalGroup);

      const marbleTex = createMarblePedestalTexture(maxAniso);
      const marbleMat = new THREE.MeshPhysicalMaterial({
        map: marbleTex,
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.02,
        clearcoat: 0.35,
        clearcoatRoughness: 0.22,
      });
      const goldTrimMat = new THREE.MeshPhysicalMaterial({
        color: 0xd4ab45,
        metalness: 0.92,
        roughness: 0.2,
        clearcoat: 0.4,
      });
      const espressoStandMat = new THREE.MeshStandardMaterial({
        color: 0x3b2116,
        roughness: 0.55,
        metalness: 0.08,
      });

      // Top platter (top surface flush at y = 0)
      const platterGeo = new THREE.CylinderGeometry(2.38, 2.32, 0.14, 64);
      const platter = new THREE.Mesh(platterGeo, marbleMat);
      platter.position.y = -0.07;
      platter.receiveShadow = true;
      platter.castShadow = !isSoftwareGl;
      pedestalGroup.add(platter);

      // Brushed gold rim bevel wrapping platter edge
      const rimTorus = new THREE.Mesh(
        new THREE.TorusGeometry(2.365, 0.028, 12, 72),
        goldTrimMat
      );
      rimTorus.rotation.x = Math.PI / 2;
      rimTorus.position.y = -0.02;
      pedestalGroup.add(rimTorus);

      // Lathe sculpted pedestal stem
      const stemPts = [
        new THREE.Vector2(0.01, -0.82),
        new THREE.Vector2(1.22, -0.82),
        new THREE.Vector2(1.18, -0.72),
        new THREE.Vector2(0.86, -0.62),
        new THREE.Vector2(0.46, -0.44),
        new THREE.Vector2(0.56, -0.28),
        new THREE.Vector2(0.95, -0.14),
        new THREE.Vector2(0.01, -0.14),
      ];
      const stemGeo = new THREE.LatheGeometry(stemPts, 48);
      const stem = new THREE.Mesh(stemGeo, espressoStandMat);
      stem.castShadow = !isSoftwareGl;
      stem.receiveShadow = true;
      pedestalGroup.add(stem);

      // Gold foot collar ring
      const footRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.022, 10, 64),
        goldTrimMat
      );
      footRing.rotation.x = Math.PI / 2;
      footRing.position.y = -0.76;
      pedestalGroup.add(footRing);

      // Soft contact shadow under pedestal base
      const shadowTex = createContactShadowTexture();
      const floorShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 4.4),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      floorShadow.rotation.x = -Math.PI / 2;
      floorShadow.position.y = -0.812;
      pedestalGroup.add(floorShadow);

      // Contact shadow directly under cake tiers on top of platter
      const cakeShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(3.9, 3.9),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.45,
        })
      );
      cakeShadow.rotation.x = -Math.PI / 2;
      cakeShadow.position.y = 0.004;
      pedestalGroup.add(cakeShadow);

      // Dynamic Cake Root + Wedge Group + Toppings + Plaque
      const cakeRoot = new THREE.Group();
      scene.add(cakeRoot);

      const mainCakeGroup = new THREE.Group();
      const sliceWedgeGroup = new THREE.Group();
      const toppingsGroup = new THREE.Group();
      const plaqueGroup = new THREE.Group();
      cakeRoot.add(mainCakeGroup, sliceWedgeGroup, toppingsGroup, plaqueGroup);

      // Shared live materials updated smoothly when colors/finish change
      const frostingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.frostingColorHex),
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.06,
        clearcoatRoughness: 0.5,
      });
      const dripMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.accentColorHex),
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      });
      const topPipingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.topAccentColorHex),
        roughness: 0.38,
        metalness: 0.12,
      });
      const bottomPipingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.bottomAccentColorHex),
        roughness: 0.38,
        metalness: 0.12,
      });
      const cutFaceMat = new THREE.MeshStandardMaterial({
        roughness: 0.78,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });

      // Live Royal Name Plaque mesh (front of cake board)
      let plaqueTex: THREE.CanvasTexture | null = null;
      const plaqueMat = new THREE.MeshStandardMaterial({
        roughness: 0.36,
        metalness: 0.1,
      });
      const plaqueBoardGeo = new THREE.BoxGeometry(1.42, 0.52, 0.055);
      const plaqueFrameMat = goldTrimMat;
      const plaqueFrame = new THREE.Mesh(plaqueBoardGeo, plaqueFrameMat);
      plaqueFrame.castShadow = !isSoftwareGl;
      const plaqueFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.36, 0.46),
        plaqueMat
      );
      plaqueFace.position.z = 0.029;
      plaqueGroup.add(plaqueFrame, plaqueFace);

      // Keep track of animations
      let sliceCurrent = configRef.current.sliceOpen ? 1 : 0;
      let sliceTarget = sliceCurrent;
      let stackPopScale = 1;
      let stackPopVel = 0;
      let builtGeometrySignature = '';
      let activeBumpTexture: THREE.CanvasTexture | null = null;
      let activeCrossTexture: THREE.CanvasTexture | null = null;
      const toppingAnims = new Map<string, ToppingAnimState>();
      let camGoalPos: THREE.Vector3 | null = null;
      let camGoalTarget: THREE.Vector3 | null = null;
      let lastTime = performance.now();

      // Render-on-demand scheduler (with software WebGL afterDraw pacing)
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      function afterDraw(cb: () => void) {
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
      }

      const updateMaterials = () => {
        const cfg = configRef.current;
        frostingMat.color.set(cfg.frostingColorHex);
        dripMat.color.set(cfg.accentColorHex);
        topPipingMat.color.set(cfg.topAccentColorHex || cfg.accentColorHex);
        bottomPipingMat.color.set(cfg.bottomAccentColorHex || cfg.accentColorHex);

        // Surface finish PBR tuning
        if (cfg.surfaceFinish === 'Pearl Lustre') {
          frostingMat.roughness = 0.34;
          frostingMat.clearcoat = 0.42;
          frostingMat.metalness = 0.08;
        } else if (cfg.surfaceFinish === 'Edible Gold Dust') {
          frostingMat.roughness = 0.36;
          frostingMat.clearcoat = 0.25;
          frostingMat.metalness = 0.22;
        } else {
          frostingMat.roughness = 0.64;
          frostingMat.clearcoat = 0.05;
          frostingMat.metalness = 0.0;
        }

        // Drip style PBR tuning
        if (cfg.dripStyle === 'Metallic Ribbon') {
          dripMat.metalness = 0.88;
          dripMat.roughness = 0.2;
          dripMat.clearcoat = 0.6;
        } else if (cfg.dripStyle === 'Thick Ganache') {
          dripMat.metalness = 0.04;
          dripMat.roughness = 0.26;
          dripMat.clearcoat = 0.55;
        } else {
          dripMat.metalness = 0.06;
          dripMat.roughness = 0.14;
          dripMat.clearcoat = 0.92;
        }

        // Side bump texture
        if (activeBumpTexture) {
          activeBumpTexture.dispose();
          activeBumpTexture = null;
        }
        activeBumpTexture = createFrostingBumpTexture(cfg.sideTexture, maxAniso);
        frostingMat.bumpMap = activeBumpTexture;
        frostingMat.bumpScale = cfg.sideTexture === 'Smooth Velvet' ? 0.012 : 0.042;
        frostingMat.needsUpdate = true;

        // Cross-section interior sponge + cream texture
        if (activeCrossTexture) {
          activeCrossTexture.dispose();
          activeCrossTexture = null;
        }
        activeCrossTexture = createCakeCrossSectionTexture(
          cfg.spongeColorHex,
          cfg.fillingColorHex,
          cfg.frostingColorHex,
          maxAniso
        );
        cutFaceMat.map = activeCrossTexture;
        cutFaceMat.needsUpdate = true;
      };

      const updatePlaque = () => {
        const cfg = configRef.current;
        if (plaqueTex) {
          plaqueTex.dispose();
        }
        plaqueTex = createPlaqueCanvasTexture(
          cfg.inscriptionText,
          cfg.inscriptionStyle,
          cfg.accentColorHex,
          maxAniso
        );
        plaqueMat.map = plaqueTex;
        plaqueMat.needsUpdate = true;

        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const bottomTier = tiers[0];
        const frontR = Math.max(bottomTier.radius + 0.34, 1.72);
        plaqueGroup.position.set(0, 0.21, Math.min(frontR, 2.02));
        plaqueGroup.rotation.set(-0.34, 0, 0);
        requestRender();
      };

      const clearDynamicGroup = (grp: THREE.Group) => {
        while (grp.children.length > 0) {
          const child = grp.children[0];
          grp.remove(child);
          child.traverse((n) => {
            const m = n as THREE.Mesh;
            // Dispose geometry only; shared materials are managed at scene level
            if (m.geometry) m.geometry.dispose();
          });
        }
      };

      const rebuildCake = () => {
        const cfg = configRef.current;
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const showCut = sliceTarget > 0.01 || sliceCurrent > 0.01;
        const sig = `${cfg.shape}|${cfg.tiers}|${cfg.weightKg}|${cfg.dripPlacement}|${cfg.dripStyle}|${cfg.topBorderStyle}|${cfg.bottomBorderStyle}|${showCut ? 'cut' : 'full'}`;

        updateMaterials();
        updatePlaque();

        if (sig === builtGeometrySignature) {
          requestRender();
          return;
        }
        const tierChanged =
          !builtGeometrySignature ||
          builtGeometrySignature.split('|')[1] !== String(cfg.tiers);
        builtGeometrySignature = sig;

        clearDynamicGroup(mainCakeGroup);
        clearDynamicGroup(sliceWedgeGroup);

        if (tierChanged && !isSoftwareGl) {
          stackPopScale = 0.9;
          stackPopVel = 2.6;
        }

        // Update camera target center gently for taller multi-tier cakes
        const totalHeight = tiers[tiers.length - 1].yTop;
        defaultTarget.set(0, totalHeight * 0.48 + 0.05, 0);
        if (camGoalTarget) {
          camGoalTarget.copy(defaultTarget);
        } else if (!controls.enabled) {
          controls.target.copy(defaultTarget);
        }

        tiers.forEach((tier) => {
          const tierMain = new THREE.Group();
          tierMain.position.y = tier.yBase;

          const tierWedge = new THREE.Group();
          tierWedge.position.y = tier.yBase;

          const wantsDrip =
            cfg.dripPlacement === 'All Tiers' ||
            (cfg.dripPlacement === 'Top Tier Only' && tier.index === tiers.length - 1) ||
            (cfg.dripPlacement === 'Bottom Tier Only' && tier.index === 0);

          if (showCut) {
            // Main cutaway cake body (360° - 56°)
            const mainSweep = Math.PI * 2 - SLICE_SWEEP_ANGLE;
            const mainStart = SLICE_START_ANGLE + SLICE_SWEEP_ANGLE;
            const mainGeo = createTierBodyGeometry(
              cfg.shape,
              tier.radius,
              tier.height,
              mainStart,
              mainSweep
            );
            const mainMesh = new THREE.Mesh(mainGeo, frostingMat);
            mainMesh.castShadow = !isSoftwareGl;
            mainMesh.receiveShadow = true;
            tierMain.add(mainMesh);

            // Exposed interior sponge/cream layers on main body cut faces
            tierMain.add(
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE, cutFaceMat),
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE + SLICE_SWEEP_ANGLE, cutFaceMat)
            );

            // Sliced wedge body (56°)
            const wedgeGeo = createTierBodyGeometry(
              cfg.shape,
              tier.radius,
              tier.height,
              SLICE_START_ANGLE,
              SLICE_SWEEP_ANGLE
            );
            const wedgeMesh = new THREE.Mesh(wedgeGeo, frostingMat);
            wedgeMesh.castShadow = !isSoftwareGl;
            wedgeMesh.receiveShadow = true;
            tierWedge.add(wedgeMesh);

            // Exposed interior sponge/cream layers on wedge cut faces
            tierWedge.add(
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE, cutFaceMat),
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE + SLICE_SWEEP_ANGLE, cutFaceMat)
            );

            if (wantsDrip) {
              tierMain.add(
                buildTierDripGroup(
                  cfg.shape,
                  tier.radius,
                  tier.height,
                  cfg.dripStyle,
                  dripMat,
                  SLICE_START_ANGLE,
                  SLICE_START_ANGLE + SLICE_SWEEP_ANGLE
                )
              );
            }

            const topRim = buildPipingBorder(
              cfg.shape,
              tier.radius,
              tier.height,
              cfg.topBorderStyle,
              topPipingMat,
              SLICE_START_ANGLE,
              SLICE_START_ANGLE + SLICE_SWEEP_ANGLE
            );
            if (topRim) tierMain.add(topRim);

            const botRim = buildPipingBorder(
              cfg.shape,
              tier.radius,
              0,
              cfg.bottomBorderStyle,
              bottomPipingMat,
              SLICE_START_ANGLE,
              SLICE_START_ANGLE + SLICE_SWEEP_ANGLE
            );
            if (botRim) tierMain.add(botRim);
          } else {
            // Full unbroken 360° tier
            const fullGeo = createTierBodyGeometry(cfg.shape, tier.radius, tier.height);
            const fullMesh = new THREE.Mesh(fullGeo, frostingMat);
            fullMesh.castShadow = !isSoftwareGl;
            fullMesh.receiveShadow = true;
            tierMain.add(fullMesh);

            if (wantsDrip) {
              tierMain.add(
                buildTierDripGroup(cfg.shape, tier.radius, tier.height, cfg.dripStyle, dripMat)
              );
            }

            const topRim = buildPipingBorder(
              cfg.shape,
              tier.radius,
              tier.height,
              cfg.topBorderStyle,
              topPipingMat
            );
            if (topRim) tierMain.add(topRim);

            const botRim = buildPipingBorder(
              cfg.shape,
              tier.radius,
              0,
              cfg.bottomBorderStyle,
              bottomPipingMat
            );
            if (botRim) tierMain.add(botRim);
          }

          mainCakeGroup.add(tierMain);
          if (showCut) sliceWedgeGroup.add(tierWedge);
        });

        // Subtle shadow scaling to match base tier width
        const baseScale = tiers[0].radius / 1.5;
        cakeShadow.scale.setScalar(baseScale);

        syncToppings(true);
        requestRender();
      };

      const syncToppings = (repositionAll = false) => {
        const cfg = configRef.current;
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const presentIds = new Set(cfg.toppings.map((t) => t.instanceId));

        // Remove deleted / undone toppings
        for (const [id, anim] of toppingAnims.entries()) {
          if (!presentIds.has(id)) {
            toppingsGroup.remove(anim.group);
            disposeObjectSubtree(anim.group);
            toppingAnims.delete(id);
          }
        }

        // Add or update active toppings
        cfg.toppings.forEach((t, idx) => {
          const safeTierIdx = Math.min(t.tierIndex, tiers.length - 1);
          const tier = tiers[safeTierIdx];
          const p = sampleCakePerimeter(cfg.shape, tier.radius * t.radiusFrac, t.angle);
          const norm =
            ((t.angle - SLICE_START_ANGLE) % (Math.PI * 2) + Math.PI * 2) %
            (Math.PI * 2);
          const inWedge = norm > 0.04 && norm < SLICE_SWEEP_ANGLE - 0.04;

          const existing = toppingAnims.get(t.instanceId);
          if (existing) {
            if (repositionAll) {
              existing.baseX = p.x;
              existing.baseZ = p.z;
              existing.yTarget = tier.yTop + 0.01;
              existing.yCurrent = existing.yTarget;
              existing.inWedge = inWedge;
              existing.group.position.set(p.x, existing.yTarget, p.z);
            }
            return;
          }

          // New interactive drop topping with spring bounce!
          const meshGroup = buildToppingMesh(t.kind, idx);
          meshGroup.traverse((n) => {
            const m = n as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = !isSoftwareGl;
              m.receiveShadow = true;
            }
          });
          meshGroup.rotation.y = t.yaw;
          meshGroup.scale.setScalar(t.scale);

          const startOffset = isSoftwareGl ? 0 : 1.45;
          const yTarget = tier.yTop + 0.01;
          meshGroup.position.set(p.x, yTarget + startOffset, p.z);
          toppingsGroup.add(meshGroup);

          toppingAnims.set(t.instanceId, {
            group: meshGroup,
            yTarget,
            yCurrent: yTarget + startOffset,
            yVel: 0,
            squash: 0,
            inWedge,
            baseX: p.x,
            baseZ: p.z,
          });
        });

        requestRender();
      };

      // Controls interactions cancel scripted camera transitions & pause spin cleanly
      const onControlStart = () => {
        camGoalPos = null;
        camGoalTarget = null;
        if (autoRotateRef.current) {
          autoRotateRef.current = false;
          controls.autoRotate = false;
          onSpinChangeRef.current?.(false);
        }
        onInteractRef.current?.();
      };
      const onControlChange = () => {
        requestRender();
      };
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      function stepAnimations(dt: number): boolean {
        let moving = false;

        // Smooth camera preset glide
        if (camGoalPos && camGoalTarget) {
          const factor = 1 - Math.exp(-7 * dt);
          camera.position.lerp(camGoalPos, factor);
          controls.target.lerp(camGoalTarget, factor);
          if (
            camera.position.distanceTo(camGoalPos) < 0.02 &&
            controls.target.distanceTo(camGoalTarget) < 0.02
          ) {
            camera.position.copy(camGoalPos);
            controls.target.copy(camGoalTarget);
            camGoalPos = null;
            camGoalTarget = null;
          } else {
            moving = true;
          }
        }

        // Smooth Slice View wedge slide out/in
        const sliceDiff = Math.abs(sliceTarget - sliceCurrent);
        if (sliceDiff > 0.002) {
          sliceCurrent = THREE.MathUtils.damp(sliceCurrent, sliceTarget, 6.5, dt);
          moving = true;
        } else if (sliceCurrent !== sliceTarget) {
          sliceCurrent = sliceTarget;
          if (sliceCurrent === 0) {
            // Re-seal full seamless cake once closed
            rebuildCake();
          }
        }

        // Apply slice wedge slide & subtle celebratory tilt
        const slideDist = sliceCurrent * 1.15;
        const liftY = sliceCurrent * 0.08;
        sliceWedgeGroup.position.set(
          SLICE_DIR_X * slideDist,
          liftY,
          SLICE_DIR_Z * slideDist
        );
        sliceWedgeGroup.rotation.y = sliceCurrent * 0.08;

        // Gentle shift for plaque while sliced so it never clips the moving wedge
        const plaqueSlideOut = sliceCurrent * 0.42;
        plaqueGroup.position.x = -plaqueSlideOut;
        plaqueGroup.rotation.y = -sliceCurrent * 0.14;

        // Tier stack pop spring
        if (Math.abs(1 - stackPopScale) > 0.002 || Math.abs(stackPopVel) > 0.002) {
          const force = (1 - stackPopScale) * 140;
          stackPopVel = (stackPopVel + force * dt) * Math.exp(-11 * dt);
          stackPopScale += stackPopVel * dt;
          cakeRoot.scale.set(
            1 + (1 - stackPopScale) * 0.25,
            stackPopScale,
            1 + (1 - stackPopScale) * 0.25
          );
          moving = true;
        } else {
          cakeRoot.scale.set(1, 1, 1);
        }

        // Damped gravity-bounce physics for dropped 3D toppings
        toppingAnims.forEach((anim) => {
          const dist = anim.yCurrent - anim.yTarget;
          if (dist > 0.003 || Math.abs(anim.yVel) > 0.015) {
            anim.yVel -= 14.5 * dt; // gravity
            anim.yCurrent += anim.yVel * dt;
            if (anim.yCurrent <= anim.yTarget) {
              anim.yCurrent = anim.yTarget;
              if (Math.abs(anim.yVel) > 0.85) {
                anim.yVel = -anim.yVel * 0.34;
                anim.squash = 0.22;
              } else {
                anim.yVel = 0;
              }
            }
            moving = true;
          } else {
            anim.yCurrent = anim.yTarget;
          }

          if (anim.squash > 0.004) {
            anim.squash = THREE.MathUtils.damp(anim.squash, 0, 12, dt);
            anim.group.scale.set(
              1 + anim.squash * 0.4,
              1 - anim.squash * 0.5,
              1 + anim.squash * 0.4
            );
            moving = true;
          } else {
            anim.group.scale.set(1, 1, 1);
          }

          const wx = anim.inWedge ? SLICE_DIR_X * slideDist : 0;
          const wz = anim.inWedge ? SLICE_DIR_Z * slideDist : 0;
          const wy = anim.inWedge ? liftY : 0;
          anim.group.position.set(
            anim.baseX + wx,
            anim.yCurrent + wy,
            anim.baseZ + wz
          );
        });

        return moving || controls.autoRotate;
      }

      function requestRender() {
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
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;

          const stillAnimating = stepAnimations(dt);
          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (!disposed && (renderDirty || stillAnimating)) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      // Bind resize observer so split-screen mobile/desktop resizing is instant & sharp
      const handleResize = () => {
        if (disposed || !container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        // Slightly widen FOV on very narrow/tall containers so cake always fills stage cleanly
        camera.fov = w / h < 1.05 ? 40 : 34;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);
      handleResize();

      // Build initial cake
      rebuildCake();
      requestRender();

      // Expose imperative bridge
      engineRef.current = {
        rebuildCake,
        updatePlaque,
        updateColorsAndFinish: () => {
          updateMaterials();
          updatePlaque();
          requestRender();
        },
        syncToppings: () => syncToppings(false),
        setSliceTarget: (open: boolean) => {
          const prevOpen = sliceTarget > 0.5;
          sliceTarget = open ? 1 : 0;
          if (open && !prevOpen) {
            // Switch immediately to cutaway meshes so sliding wedge reveals layers
            rebuildCake();
            // Gently swing camera to show off the exposed sponge & cream layers
            if (!isSoftwareGl) {
              _vTarget.set(0.18, defaultTarget.y, 0.12);
              _vPos.set(3.4, 2.8, 4.9);
              camGoalPos = _vPos.clone();
              camGoalTarget = _vTarget.clone();
              autoRotateRef.current = false;
              controls.autoRotate = false;
              onSpinChangeRef.current?.(false);
            }
          }
          requestRender();
        },
        setSpin: (spin: boolean) => {
          controls.autoRotate = !isSoftwareGl && spin;
          requestRender();
        },
        captureSnapshot: () => {
          try {
            // Force a clean synchronous frame render immediately prior to toDataURL
            renderer.render(scene, camera);
            return renderer.domElement.toDataURL('image/jpeg', 0.86);
          } catch {
            return null;
          }
        },
        resetCamera: () => {
          if (isSoftwareGl) {
            camera.position.copy(defaultCamPos);
            controls.target.copy(defaultTarget);
            controls.update();
          } else {
            camGoalPos = defaultCamPos.clone();
            camGoalTarget = defaultTarget.clone();
          }
          requestRender();
        },
        zoomBy: (delta: number) => {
          const dir = camera.position.clone().sub(controls.target);
          const nextDist = THREE.MathUtils.clamp(
            dir.length() + delta,
            controls.minDistance,
            controls.maxDistance
          );
          dir.setLength(nextDist);
          camera.position.copy(controls.target).add(dir);
          controls.update();
          requestRender();
        },
      };

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        clearDynamicGroup(mainCakeGroup);
        clearDynamicGroup(sliceWedgeGroup);
        toppingAnims.forEach((a) => disposeObjectSubtree(a.group));
        toppingAnims.clear();
        if (plaqueTex) plaqueTex.dispose();
        if (activeBumpTexture) activeBumpTexture.dispose();
        if (activeCrossTexture) activeCrossTexture.dispose();
        marbleTex.dispose();
        shadowTex.dispose();
        frostingMat.dispose();
        dripMat.dispose();
        topPipingMat.dispose();
        bottomPipingMat.dispose();
        cutFaceMat.dispose();
        plaqueMat.dispose();
        plaqueBoardGeo.dispose();
        marbleMat.dispose();
        goldTrimMat.dispose();
        espressoStandMat.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        envTarget.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // Sync structural cake props without tearing down WebGL canvas
    useEffect(() => {
      engineRef.current?.rebuildCake();
    }, [
      config.shape,
      config.tiers,
      config.weightKg,
      config.dripPlacement,
      config.dripStyle,
      config.topBorderStyle,
      config.bottomBorderStyle,
    ]);

    // Sync colors, side textures, finishes & interior sponge/filling
    useEffect(() => {
      engineRef.current?.updateColorsAndFinish();
    }, [
      config.frostingColorHex,
      config.accentColorHex,
      config.topAccentColorHex,
      config.bottomAccentColorHex,
      config.sideTexture,
      config.surfaceFinish,
      config.spongeColorHex,
      config.fillingColorHex,
    ]);

    // Sync live 3D plaque inscription
    useEffect(() => {
      engineRef.current?.updatePlaque();
    }, [config.inscriptionText, config.inscriptionStyle]);

    // Sync dropped toppings (triggers bounce animation on additions)
    useEffect(() => {
      engineRef.current?.syncToppings();
    }, [config.toppings]);

    // Sync slice cutaway animation
    useEffect(() => {
      engineRef.current?.setSliceTarget(config.sliceOpen);
    }, [config.sliceOpen]);

    // Sync auto-rotate
    useEffect(() => {
      engineRef.current?.setSpin(autoRotate);
    }, [autoRotate]);

    if (webglLost) {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-[#f6ede1] text-[#2C150D] p-6 text-center h-full w-full ${className}`}
        >
          <div className="flex flex-col items-center gap-1.5 mb-3">
            {Array.from({ length: config.tiers }).map((_, idx) => {
              const widthPx = 56 + idx * 24;
              return (
                <div
                  key={idx}
                  className="h-7 rounded-md border-2 shadow-sm"
                  style={{
                    width: `${widthPx}px`,
                    backgroundColor: config.frostingColorHex,
                    borderColor: config.accentColorHex,
                  }}
                />
              );
            })}
          </div>
          <p className="text-xs font-bold">
            {config.weightKg} kg · {config.tiers} {config.tiers === 1 ? 'Tier' : 'Tiers'} · {config.shape}
          </p>
          <p className="text-[11px] text-[#7A6154] mt-0.5">
            &ldquo;{config.inscriptionText || 'Happy Birthday!'}&rdquo; · 3D view paused (WebGL unavailable)
          </p>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className={`relative w-full h-full select-none cursor-grab active:cursor-grabbing ${className}`}
        aria-label="Interactive 360 degree 3D Cake Preview"
      />
    );
  }
);
