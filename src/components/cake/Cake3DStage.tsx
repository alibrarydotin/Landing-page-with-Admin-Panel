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
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  buildCrownTopperGroup,
  buildPipingBorder,
  buildSideWallWrapGroup,
  buildSliceCutFaceGroup,
  buildTierDripGroup,
  buildToppingMesh,
  createCakeCrossSectionMaps,
  createContactShadowTexture,
  createCurvedPlaqueGroup,
  createEdiblePhotoPlaceholderTexture,
  createFrostingPbrMaps,
  createLacePorcelainBoardTexture,
  createPlaqueCanvasTexture,
  createSparkleSpriteTexture,
  createStudioBackdropTexture,
  createStudioTableTexture,
  createTierBodyGeometry,
  disposeObjectSubtree,
  sampleCakePerimeter,
} from './cake3dGeometry';
import {
  buildStudioSpriteTopping,
  preloadGarnishCutouts,
} from './garnishSpriteLoader';
import {
  getTierMetrics,
  type Cake3DConfig,
  type CameraAnglePreset,
  type SurfacePlacementHit,
  type ToppingKind,
} from './cake3dTypes';

export interface Cake3DStageHandle {
  captureSnapshot: () => string | null;
  captureHeroSnapshot: () => Promise<string | null>;
  resetCamera: () => void;
  setCameraAngle: (preset: CameraAnglePreset) => void;
  zoomBy: (delta: number) => void;
  toggleSpin: () => boolean;
}

interface Cake3DStageProps {
  config: Cake3DConfig;
  autoRotate?: boolean;
  onSpinChange?: (spinning: boolean) => void;
  onInteract?: () => void;
  onPlaceAtSurface?: (hit: SurfacePlacementHit) => void;
  onSelectTopping?: (id: string | null) => void;
  className?: string;
}

const _vTarget = new THREE.Vector3();
const _vPos = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _fwdVec = new THREE.Vector3(0, 0, 1);
const _tangentFwd = new THREE.Vector3();
const _tangentRight = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _localHitPt = new THREE.Vector3();
const _localHitNorm = new THREE.Vector3();
const _normMatrix = new THREE.Matrix3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _butterflyPitchRad = -THREE.MathUtils.degToRad(25);
const _goldHexPattern = /d4af37|c98a1a|e3b958|d8a133|f5d8a8/i;

function applyToppingOrientation(
  group: THREE.Group,
  kind: ToppingKind,
  exactSurface: boolean,
  isSideWall: boolean,
  normal: THREE.Vector3,
  yaw: number
) {
  if (group.userData.spriteBacked || group.userData.isStudioSprite) {
    group.traverse((n) => {
      const sp = n as THREE.Sprite;
      if (sp.isSprite) {
        const tilt = Math.sin(yaw) * 0.24;
        sp.material.rotation = kind === 'lollipops' ? tilt : tilt * 0.65;
      }
    });
    return;
  }

  if (kind === 'butterflies') {
    // Build orthonormal tangent basis: local +Y = outward surface normal,
    // local +Z = upward along cake wall (or world +Z on horizontal top deck)
    const refUp = Math.abs(normal.y) < 0.9 ? _upVec : _fwdVec;
    _tangentFwd.copy(refUp).addScaledVector(normal, -refUp.dot(normal));
    if (_tangentFwd.lengthSq() < 1e-5) {
      _tangentFwd.set(0, 0, 1);
    } else {
      _tangentFwd.normalize();
    }
    _tangentRight.crossVectors(normal, _tangentFwd).normalize();
    _basisMat.makeBasis(_tangentRight, normal, _tangentFwd);
    group.quaternion.setFromRotationMatrix(_basisMat);
    group.rotateY(yaw);
    // Graceful 25° upward tilt so wings hover cleanly away from the wall
    group.rotateX(_butterflyPitchRad);
    return;
  }

  if (exactSurface) {
    group.quaternion.setFromUnitVectors(_upVec, normal);
    if (!isSideWall) group.rotateY(yaw);
  } else {
    group.rotation.set(0, yaw, 0);
  }
}

const SLICE_START_ANGLE = Math.PI * 0.22;
const SLICE_SWEEP_ANGLE = Math.PI * 0.31; // ~56° cutaway revealing inner sponge/cream
const SLICE_MID_ANGLE = SLICE_START_ANGLE + SLICE_SWEEP_ANGLE * 0.5;
const SLICE_DIR_X = Math.cos(SLICE_MID_ANGLE);
const SLICE_DIR_Z = Math.sin(SLICE_MID_ANGLE);

interface ToppingAnimState {
  group: THREE.Group;
  kind: ToppingKind;
  yTarget: number;
  yCurrent: number;
  yVel: number;
  squash: number;
  inWedge: boolean;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScale: number;
  exactSurface: boolean;
  isSideWall: boolean;
  normal: THREE.Vector3;
  yaw: number;
  posKey: string;
  dropDist: number;
  dropVel: number;
  sparkled: boolean;
}

interface SparkleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  life: number;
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
    {
      config,
      autoRotate = true,
      onSpinChange,
      onInteract,
      onPlaceAtSurface,
      onSelectTopping,
      className = '',
    },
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

    const onPlaceAtSurfaceRef = useRef(onPlaceAtSurface);
    onPlaceAtSurfaceRef.current = onPlaceAtSurface;

    const onSelectToppingRef = useRef(onSelectTopping);
    onSelectToppingRef.current = onSelectTopping;

    const [webglLost, setWebglLost] = useState(false);

    const engineRef = useRef<{
      rebuildCake: () => void;
      updatePlaque: () => void;
      updateColorsInstant: () => void;
      updateColorsAndFinish: () => void;
      updateCrossSection: () => void;
      syncToppings: () => void;
      syncSelectionRing: () => void;
      updateEdiblePhoto: () => void;
      updateCrownTopper: () => void;
      setSliceTarget: (open: boolean) => void;
      setSpin: (spin: boolean) => void;
      captureSnapshot: () => string | null;
      captureHeroSnapshot: () => Promise<string | null>;
      resetCamera: () => void;
      setCameraAngle: (preset: CameraAnglePreset) => void;
      zoomBy: (delta: number) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => engineRef.current?.captureSnapshot() ?? null,
      captureHeroSnapshot: async () =>
        (await engineRef.current?.captureHeroSnapshot()) ?? null,
      resetCamera: () => engineRef.current?.resetCamera(),
      setCameraAngle: (preset: CameraAnglePreset) => engineRef.current?.setCameraAngle(preset),
      zoomBy: (delta: number) => engineRef.current?.zoomBy(delta),
      toggleSpin: () => {
        const next = !autoRotateRef.current;
        autoRotateRef.current = next;
        engineRef.current?.setSpin(next);
        onSpinChangeRef.current?.(next);
        return next;
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.92;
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

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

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

      // Warm champagne-taupe luxury bakery studio backdrop (#E8DEC8 -> #D6C7AE vignette)
      const scene = new THREE.Scene();
      const backdropTex = createStudioBackdropTexture(maxAniso);
      scene.background = backdropTex;
      scene.fog = new THREE.Fog(0xd8c9b0, 12.5, 29);

      // Subtle studio RoomEnvironment reflections (calibrated so brass & glaze gleam without washing out ivory!)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.38;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(
        32,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        60
      );
      const isInitialCompact =
        container.clientWidth < 680 ||
        container.clientWidth / Math.max(1, container.clientHeight) < 1.38;
      const computeHeroCameraPose = (isCompact: boolean, totalHeight: number) => {
        const targetY = Math.max(0.48, totalHeight * 0.44);
        const heightScale = Math.max(0.78, (totalHeight + 1.85) / 4.55);
        const heroDist = (isCompact ? 11.25 : 10.45) * heightScale;
        const elev = THREE.MathUtils.degToRad(isCompact ? 27 : 25);
        const azim = THREE.MathUtils.degToRad(13);
        return {
          target: new THREE.Vector3(0, targetY, 0),
          pos: new THREE.Vector3(
            heroDist * Math.cos(elev) * Math.sin(azim),
            targetY + heroDist * Math.sin(elev),
            heroDist * Math.cos(elev) * Math.cos(azim)
          ),
        };
      };
      const initialTiers = getTierMetrics(configRef.current.tiers, configRef.current.weightKg);
      const initialTotalHeight = initialTiers[initialTiers.length - 1].yTop;
      const initialPose = computeHeroCameraPose(isInitialCompact, initialTotalHeight);
      const defaultCamPos = initialPose.pos.clone();
      const defaultTarget = initialPose.target.clone();
      camera.position.copy(defaultCamPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.minDistance = 2.6;
      controls.maxDistance = 15.5;
      controls.minPolarAngle = 0.16;
      controls.maxPolarAngle = Math.PI * 0.488;
      controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.target.copy(defaultTarget);
      controls.update();

      // === DRAMATIC PHOTOGRAPHIC STUDIO LIGHTING RIG ===
      // Low ambient & gentle warm hemisphere bounce keep ivory textured and NEVER washed out
      const ambient = new THREE.AmbientLight(0xfff3e0, 0.16);
      scene.add(ambient);

      const hemi = new THREE.HemisphereLight(0xf6efe4, 0x7d6044, 0.18);
      scene.add(hemi);

      // Warm studio Key Light from top-front-left casting crisp-yet-soft shadows across tiers, piping & roses
      const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.8);
      keyLight.position.set(-4, 7, 5);
      keyLight.castShadow = !isSoftwareGl;
      if (keyLight.castShadow) {
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 20;
        keyLight.shadow.camera.left = -3.8;
        keyLight.shadow.camera.right = 3.8;
        keyLight.shadow.camera.top = 4.6;
        keyLight.shadow.camera.bottom = -3.2;
        keyLight.shadow.bias = -0.00035;
        keyLight.shadow.normalBias = 0.018;
        keyLight.shadow.radius = 3.2;
      }
      scene.add(keyLight);

      // Subtle warm champagne Rim Light from behind to sculpt the silhouette against the taupe backdrop
      const rimLight = new THREE.DirectionalLight(0xffe4b5, 0.9);
      rimLight.position.set(4, 5, -5);
      scene.add(rimLight);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const keySoftbox = new THREE.RectAreaLight(0xfff5e4, 0.72, 4.2, 3.0);
        keySoftbox.position.set(-4.0, 4.4, 3.8);
        keySoftbox.lookAt(0, 1.1, 0);
        scene.add(keySoftbox);

        const fillSoftbox = new THREE.RectAreaLight(0xf2e4cc, 0.24, 3.4, 2.5);
        fillSoftbox.position.set(4.2, 2.8, 2.8);
        fillSoftbox.lookAt(0, 1.0, 0);
        scene.add(fillSoftbox);
      }

      // === WARM CREAM STUDIO TABLETOP ===
      const tableTex = createStudioTableTexture(maxAniso);
      const tableGeo = new THREE.CircleGeometry(16, 64);
      tableGeo.rotateX(-Math.PI / 2);
      const tableMat = new THREE.MeshStandardMaterial({
        map: tableTex,
        roughness: 0.88,
        metalness: 0.0,
      });
      const tableFloor = new THREE.Mesh(tableGeo, tableMat);
      tableFloor.position.y = -1.16;
      tableFloor.receiveShadow = true;
      scene.add(tableFloor);

      // === TALL SCULPTED ANTIQUE-BRASS PEDESTAL STAND & LACE PORCELAIN CAKE BOARD ===
      const pedestalGroup = new THREE.Group();
      scene.add(pedestalGroup);

      const brassMat = new THREE.MeshPhysicalMaterial({
        color: 0xc29a3b,
        metalness: 0.88,
        roughness: 0.24,
        anisotropy: 0.72,
        clearcoat: 0.36,
        clearcoatRoughness: 0.2,
      });

      const darkBrassMat = new THREE.MeshPhysicalMaterial({
        color: 0x8f6b20,
        metalness: 0.9,
        roughness: 0.28,
      });

      const porcelainBoardTex = createLacePorcelainBoardTexture(maxAniso);
      const porcelainBoardMat = new THREE.MeshPhysicalMaterial({
        map: porcelainBoardTex,
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
      });

      // Elevated bevelled antique-brass platter tray (LatheGeometry with sculpted rolled rim)
      const platterPts = [
        new THREE.Vector2(0.01, -0.22),
        new THREE.Vector2(1.1, -0.22),
        new THREE.Vector2(1.88, -0.18),
        new THREE.Vector2(2.38, -0.14),
        new THREE.Vector2(2.48, -0.09),
        new THREE.Vector2(2.50, -0.055),
        new THREE.Vector2(2.44, -0.032),
        new THREE.Vector2(2.35, -0.044),
        new THREE.Vector2(2.26, -0.068),
        new THREE.Vector2(0.01, -0.068),
      ];
      const platter = new THREE.Mesh(new THREE.LatheGeometry(platterPts, 80), brassMat);
      platter.receiveShadow = true;
      platter.castShadow = !isSoftwareGl;
      pedestalGroup.add(platter);

      // Ornate beaded collar rings lining brass platter underside & rim
      const upperBrassRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.46, 0.028, 14, 88),
        brassMat
      );
      upperBrassRing.rotation.x = Math.PI / 2;
      upperBrassRing.position.y = -0.056;
      pedestalGroup.add(upperBrassRing);

      const lowerBrassRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.22, 0.02, 12, 80),
        darkBrassMat
      );
      lowerBrassRing.rotation.x = Math.PI / 2;
      lowerBrassRing.position.y = -0.165;
      pedestalGroup.add(lowerBrassRing);

      // Tall sculpted turned antique-brass stem with wide flared Victorian foot
      const stemPts = [
        new THREE.Vector2(0.01, -1.16),
        new THREE.Vector2(1.42, -1.16),
        new THREE.Vector2(1.40, -1.09),
        new THREE.Vector2(1.24, -1.01),
        new THREE.Vector2(0.86, -0.92),
        new THREE.Vector2(0.54, -0.78),
        new THREE.Vector2(0.40, -0.66),
        new THREE.Vector2(0.62, -0.56), // turned mid-bulb ornament
        new THREE.Vector2(0.42, -0.44),
        new THREE.Vector2(0.52, -0.34),
        new THREE.Vector2(0.76, -0.26),
        new THREE.Vector2(1.12, -0.22),
        new THREE.Vector2(0.01, -0.22),
      ];
      const stem = new THREE.Mesh(new THREE.LatheGeometry(stemPts, 72), brassMat);
      stem.castShadow = !isSoftwareGl;
      stem.receiveShadow = true;
      pedestalGroup.add(stem);

      [
        { r: 1.32, y: -1.04, t: 0.026 },
        { r: 0.625, y: -0.56, t: 0.024 },
        { r: 0.44, y: -0.42, t: 0.018 },
      ].forEach((b) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(b.r, b.t, 12, 68),
          darkBrassMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = b.y;
        pedestalGroup.add(ring);
      });

      const shadowTex = createContactShadowTexture();
      const floorShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(5.0, 5.0),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.86,
        })
      );
      floorShadow.rotation.x = -Math.PI / 2;
      floorShadow.position.y = -1.152;
      pedestalGroup.add(floorShadow);

      const platterAo = new THREE.Mesh(
        new THREE.PlaneGeometry(6.6, 6.6),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.34,
        })
      );
      platterAo.rotation.x = -Math.PI / 2;
      platterAo.position.y = -1.148;
      pedestalGroup.add(platterAo);

      // Thin white scalloped lace/porcelain cake board resting atop antique-brass tray (top at y = 0)
      const cakeDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(2.08, 2.1, 0.068, 72),
        porcelainBoardMat
      );
      cakeDrum.position.y = -0.034;
      cakeDrum.receiveShadow = true;
      cakeDrum.castShadow = !isSoftwareGl;
      pedestalGroup.add(cakeDrum);

      // Deep grounded contact shadow directly under bottom tier on porcelain cake board
      const cakeShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 4.2),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      cakeShadow.rotation.x = -Math.PI / 2;
      cakeShadow.position.y = 0.003;
      pedestalGroup.add(cakeShadow);

      // === DYNAMIC CAKE HIERARCHY ===
      const cakeRoot = new THREE.Group();
      scene.add(cakeRoot);

      const mainCakeGroup = new THREE.Group();
      const sliceWedgeGroup = new THREE.Group();
      const toppingsGroup = new THREE.Group();
      const crownGroup = new THREE.Group();
      const edibleWaferGroup = new THREE.Group();
      const sparkleGroup = new THREE.Group();
      cakeRoot.add(mainCakeGroup, sliceWedgeGroup, toppingsGroup, crownGroup, edibleWaferGroup, sparkleGroup);

      // Subtle gold highlight ring for tap-to-select placed garnish
      const selectionRingMat = new THREE.MeshBasicMaterial({
        color: 0xf0c24b,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      });
      const selectionRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.017, 12, 48),
        selectionRingMat
      );
      selectionRing.rotation.x = Math.PI / 2;
      selectionRing.visible = false;
      selectionRing.renderOrder = 20;
      selectionRing.userData.isSelectionRing = true;
      toppingsGroup.add(selectionRing);

      const sparkleTex = createSparkleSpriteTexture();
      const activeBursts: SparkleBurst[] = [];
      let toppingsInitialized = false;

      const spawnSparkleBurst = (x: number, y: number, z: number, normY = 1) => {
        if (isSoftwareGl) return;
        const count = 20;
        const positions = new Float32Array(count * 3);
        const velocities = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + Math.random() * 0.45;
          const speed = 0.65 + Math.random() * 0.95;
          positions[i * 3] = x + Math.cos(a) * 0.04;
          positions[i * 3 + 1] = y + 0.05;
          positions[i * 3 + 2] = z + Math.sin(a) * 0.04;
          velocities[i * 3] = Math.cos(a) * speed;
          velocities[i * 3 + 1] = (0.75 + Math.random() * 1.15) * (normY >= 0 ? 1 : -0.4);
          velocities[i * 3 + 2] = Math.sin(a) * speed;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
          map: sparkleTex,
          color: 0xffe493,
          size: 0.24,
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        });
        const points = new THREE.Points(geo, mat);
        sparkleGroup.add(points);
        activeBursts.push({ points, velocities, age: 0, life: 0.68 });
      };

      // Photorealistic edible PBR materials
      const frostingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.frostingColorHex),
        roughness: 0.52,
        metalness: 0.0,
        clearcoat: 0.14,
        clearcoatRoughness: 0.36,
        sheen: 0.35,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color(0xfffaf0),
      });

      const dripMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.accentColorHex),
        roughness: 0.1,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: 1.35,
      });

      // Procedural subtle micro-bump map for plush whipped buttercream piping
      const createPipingCreamBumpMap = (): THREE.CanvasTexture => {
        const size = 256;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#808080';
          ctx.fillRect(0, 0, size, size);
          // Soft longitudinal piping striations
          for (let y = 0; y < size; y += 3) {
            const v = 128 + Math.round(Math.sin((y / size) * Math.PI * 22) * 18);
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(0, y, size, 2);
          }
          // Subtle aerated cream micro-pores
          for (let i = 0; i < 650; i++) {
            const px = (Math.sin(i * 12.9898) * 43758.5453) % 1;
            const py = (Math.sin(i * 78.233) * 43758.5453) % 1;
            const x = Math.abs(px) * size;
            const y = Math.abs(py) * size;
            const r = 0.6 + (i % 3) * 0.45;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(155,155,155,0.28)' : 'rgba(98,98,98,0.24)';
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 1);
        tex.needsUpdate = true;
        return tex;
      };
      const creamPipingBumpTex = createPipingCreamBumpMap();

      const topPipingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.topPipingColorHex || configRef.current.pipingColorHex),
        roughness: 0.34,
        metalness: 0.03,
        sheen: 0.45,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(0xfff7ea),
        clearcoat: 0.25,
        clearcoatRoughness: 0.28,
        bumpMap: creamPipingBumpTex,
        bumpScale: 0.012,
        envMapIntensity: 1.08,
      });

      const bottomPipingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.bottomPipingColorHex || configRef.current.pipingColorHex),
        roughness: 0.34,
        metalness: 0.03,
        sheen: 0.45,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(0xfff7ea),
        clearcoat: 0.25,
        clearcoatRoughness: 0.28,
        bumpMap: creamPipingBumpTex,
        bumpScale: 0.012,
        envMapIntensity: 1.08,
      });

      const ribbonMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(configRef.current.accentColorHex),
        roughness: 0.26,
        metalness: 0.18,
        sheen: 0.85,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(0xfff0d4),
        clearcoat: 0.32,
      });

      const cutFaceMat = new THREE.MeshPhysicalMaterial({
        roughness: 1.0,
        metalness: 0.0,
        clearcoat: 0.2,
        clearcoatRoughness: 0.24,
        bumpScale: 0.048,
        side: THREE.DoubleSide,
      });

      const sharedMats = new Set<THREE.Material>([
        frostingMat,
        dripMat,
        topPipingMat,
        bottomPipingMat,
        ribbonMat,
        cutFaceMat,
        brassMat,
        darkBrassMat,
        porcelainBoardMat,
      ]);

      // Curved ornate gold-rimmed scroll plaque mounted cleanly on front of cake
      let plaqueTex: THREE.CanvasTexture | null = null;
      const plaqueMat = new THREE.MeshPhysicalMaterial({
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.55,
        clearcoatRoughness: 0.22,
      });
      sharedMats.add(plaqueMat);
      let plaqueCurveSig = 'Round|1.24';
      let plaqueGroup = createCurvedPlaqueGroup(plaqueMat, brassMat, 1.24, true);
      cakeRoot.add(plaqueGroup);

      // Edible Photo Texture Loader state
      const textureLoader = new THREE.TextureLoader();
      textureLoader.setCrossOrigin('anonymous');
      let loadedEdibleUrl = '';
      let loadedEdibleTex: THREE.Texture | null = null;
      let placeholderEdibleTex: THREE.CanvasTexture | null = null;
      let edibleLoadToken = 0;

      const getActiveEdibleTex = (): THREE.Texture => {
        if (loadedEdibleTex && configRef.current.ediblePhotoUrl) {
          return loadedEdibleTex;
        }
        if (!placeholderEdibleTex) {
          placeholderEdibleTex = createEdiblePhotoPlaceholderTexture();
        }
        return placeholderEdibleTex;
      };

      // Raycastable body meshes for Tap-to-Place Anywhere
      let cakeBodyMeshes: THREE.Mesh[] = [];
      let candleFlames: THREE.Mesh[] = [];

      // Animation state
      let sliceCurrent = configRef.current.sliceOpen ? 1 : 0;
      let sliceTarget = sliceCurrent;
      let stackPopScale = 1;
      let stackPopVel = 0;
      let builtGeometrySignature = '';
      let activeFrostKey = '';
      let activeFrostMaps: {
        map: THREE.CanvasTexture | null;
        bumpMap: THREE.CanvasTexture;
        normalMap: THREE.CanvasTexture;
        roughnessMap: THREE.CanvasTexture;
      } | null = null;
      const frostMapsCache = new Map<
        string,
        {
          map: THREE.CanvasTexture | null;
          bumpMap: THREE.CanvasTexture;
          normalMap: THREE.CanvasTexture;
          roughnessMap: THREE.CanvasTexture;
        }
      >();
      let activeCrossKey = '';
      let activeCrossMaps: {
        map: THREE.CanvasTexture;
        bumpMap: THREE.CanvasTexture;
        roughnessMap: THREE.CanvasTexture;
      } | null = null;
      const crossMapsCache = new Map<
        string,
        {
          map: THREE.CanvasTexture;
          bumpMap: THREE.CanvasTexture;
          roughnessMap: THREE.CanvasTexture;
        }
      >();
      const _whiteColor = new THREE.Color(0xffffff);
      let userHasInteracted = false;
      const toppingAnims = new Map<string, ToppingAnimState>();
      let camGoalPos: THREE.Vector3 | null = null;
      let camGoalTarget: THREE.Vector3 | null = null;
      let lastTime = performance.now();
      let elapsedTime = 0;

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

      const clearDynamicGroup = (grp: THREE.Group) => {
        while (grp.children.length > 0) {
          const child = grp.children[0];
          grp.remove(child);
          child.traverse((n) => {
            const m = n as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
            if (m.material) {
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              mats.forEach((mat) => {
                if (!sharedMats.has(mat)) {
                  const std = mat as THREE.MeshStandardMaterial;
                  if (
                    std.map &&
                    std.map !== loadedEdibleTex &&
                    std.map !== placeholderEdibleTex &&
                    std.map !== plaqueTex &&
                    std.map !== shadowTex &&
                    std.map !== activeCrossMaps?.map &&
                    std.map !== activeFrostMaps?.map
                  ) {
                    std.map.dispose();
                  }
                  if (
                    std.bumpMap &&
                    std.bumpMap !== activeFrostMaps?.bumpMap &&
                    std.bumpMap !== activeCrossMaps?.bumpMap &&
                    std.bumpMap !== creamPipingBumpTex
                  ) {
                    std.bumpMap.dispose();
                  }
                  if (
                    std.normalMap &&
                    std.normalMap !== activeFrostMaps?.normalMap
                  ) {
                    std.normalMap.dispose();
                  }
                  if (
                    std.roughnessMap &&
                    std.roughnessMap !== activeFrostMaps?.roughnessMap &&
                    std.roughnessMap !== activeCrossMaps?.roughnessMap
                  ) {
                    std.roughnessMap.dispose();
                  }
                  mat.dispose();
                }
              });
            }
          });
        }
      };

      const disposeFrostEntry = (entry: {
        map: THREE.CanvasTexture | null;
        bumpMap: THREE.CanvasTexture;
        normalMap: THREE.CanvasTexture;
        roughnessMap: THREE.CanvasTexture;
      }) => {
        if (entry.map) entry.map.dispose();
        entry.bumpMap.dispose();
        entry.normalMap.dispose();
        entry.roughnessMap.dispose();
      };

      const disposeCrossEntry = (entry: {
        map: THREE.CanvasTexture;
        bumpMap: THREE.CanvasTexture;
        roughnessMap: THREE.CanvasTexture;
      }) => {
        entry.map.dispose();
        entry.bumpMap.dispose();
        entry.roughnessMap.dispose();
      };

      const updateCrossSection = () => {
        const cfg = configRef.current;
        const key = `${cfg.spongeColorHex}::${cfg.fillingColorHex}::${cfg.frostingColorHex}`;
        if (key === activeCrossKey && activeCrossMaps) return;
        let entry = crossMapsCache.get(key);
        if (!entry) {
          if (crossMapsCache.size >= 10) {
            const oldestKey = crossMapsCache.keys().next().value;
            if (oldestKey) {
              const old = crossMapsCache.get(oldestKey);
              if (old) disposeCrossEntry(old);
              crossMapsCache.delete(oldestKey);
            }
          }
          entry = createCakeCrossSectionMaps(
            cfg.spongeColorHex,
            cfg.fillingColorHex,
            cfg.frostingColorHex,
            maxAniso
          );
          crossMapsCache.set(key, entry);
        }
        activeCrossKey = key;
        activeCrossMaps = entry;
        cutFaceMat.map = entry.map;
        cutFaceMat.bumpMap = entry.bumpMap;
        cutFaceMat.roughnessMap = entry.roughnessMap;
      };

      const applyPipingMaterial = (
        mat: THREE.MeshPhysicalMaterial,
        hex: string,
        borderStyle: string
      ) => {
        const isGoldPipe =
          borderStyle === 'Twisted Gold Rope' || _goldHexPattern.test(hex);
        mat.color.set(hex);
        mat.metalness = isGoldPipe ? 0.92 : 0.03;
        mat.roughness = isGoldPipe ? 0.18 : 0.34;
        mat.clearcoat = isGoldPipe ? 0.55 : 0.25;
        mat.clearcoatRoughness = isGoldPipe ? 0.1 : 0.28;
        mat.sheen = isGoldPipe ? 0.1 : 0.45;
        mat.sheenRoughness = isGoldPipe ? 0.35 : 0.42;
        mat.bumpScale = isGoldPipe ? 0.005 : 0.012;
        mat.envMapIntensity = isGoldPipe ? 1.4 : 1.08;
      };

      const applyDripMaterial = (dripStyle: Cake3DConfig['dripStyle'], accentHex: string) => {
        if (dripStyle === 'Metallic Ribbon') {
          dripMat.color.set(0xd4af37);
          dripMat.metalness = 0.94;
          dripMat.roughness = 0.14;
          dripMat.clearcoat = 0.6;
          dripMat.clearcoatRoughness = 0.08;
          dripMat.envMapIntensity = 1.45;
        } else if (dripStyle === 'Rose Gold Metallic') {
          dripMat.color.set(0xe09f87);
          dripMat.metalness = 0.92;
          dripMat.roughness = 0.16;
          dripMat.clearcoat = 0.62;
          dripMat.clearcoatRoughness = 0.09;
          dripMat.envMapIntensity = 1.45;
        } else if (dripStyle === 'Salted Caramel') {
          dripMat.color.set(0xb86e2e);
          dripMat.metalness = 0.04;
          dripMat.roughness = 0.09;
          dripMat.clearcoat = 1.0;
          dripMat.clearcoatRoughness = 0.04;
          dripMat.envMapIntensity = 1.38;
        } else if (dripStyle === 'Strawberry Pink Glaze') {
          dripMat.color.set(0xe86a8c);
          dripMat.metalness = 0.02;
          dripMat.roughness = 0.1;
          dripMat.clearcoat = 1.0;
          dripMat.clearcoatRoughness = 0.04;
          dripMat.envMapIntensity = 1.35;
        } else if (dripStyle === 'White Chocolate Snow') {
          dripMat.color.set(0xfaf3e6);
          dripMat.metalness = 0.02;
          dripMat.roughness = 0.14;
          dripMat.clearcoat = 0.92;
          dripMat.clearcoatRoughness = 0.08;
          dripMat.envMapIntensity = 1.2;
        } else if (dripStyle === 'Rainbow Pastel Drip') {
          dripMat.color.set(0xfff4fa);
          dripMat.metalness = 0.02;
          dripMat.roughness = 0.1;
          dripMat.clearcoat = 1.0;
          dripMat.clearcoatRoughness = 0.04;
          dripMat.envMapIntensity = 1.32;
        } else if (dripStyle === 'Thick Ganache') {
          dripMat.color.set(accentHex || 0x4b2412);
          dripMat.metalness = 0.04;
          dripMat.roughness = 0.1;
          dripMat.clearcoat = 1.0;
          dripMat.clearcoatRoughness = 0.04;
          dripMat.envMapIntensity = 1.35;
        } else {
          // Classic Glossy Dark Ganache
          dripMat.color.set(accentHex || 0x2b140c);
          dripMat.metalness = 0.04;
          dripMat.roughness = 0.1;
          dripMat.clearcoat = 1.0;
          dripMat.clearcoatRoughness = 0.04;
          dripMat.envMapIntensity = 1.35;
        }
      };

      // Ultra-fast <1ms color update path (zero canvas regeneration, zero shader recompile)
      const updateColorsInstant = () => {
        const cfg = configRef.current;
        applyDripMaterial(cfg.dripStyle, cfg.accentColorHex);
        ribbonMat.color.set(cfg.accentColorHex);

        applyPipingMaterial(
          topPipingMat,
          cfg.topPipingColorHex || cfg.pipingColorHex || cfg.accentColorHex,
          cfg.topBorderStyle
        );
        applyPipingMaterial(
          bottomPipingMat,
          cfg.bottomPipingColorHex || cfg.pipingColorHex || cfg.accentColorHex,
          cfg.bottomBorderStyle
        );

        if (
          cfg.surfaceFinish === 'Artisanal Marble Ombre' ||
          cfg.surfaceFinish === 'Rustic Naked Crumb'
        ) {
          updateMaterials();
          return;
        }

        if (cfg.surfaceFinish === 'Crushed Pistachio Coat') {
          frostingMat.color.set(0xffffff);
        } else {
          frostingMat.color.set(cfg.frostingColorHex);
        }
        if (cfg.surfaceFinish === 'Velvet Matte Cocoa') {
          frostingMat.sheenColor.set(cfg.frostingColorHex).lerp(_whiteColor, 0.26);
        }
        if (cfg.sliceOpen) {
          updateCrossSection();
        }
        requestRender();
      };

      const updateMaterials = () => {
        const cfg = configRef.current;
        applyDripMaterial(cfg.dripStyle, cfg.accentColorHex);
        ribbonMat.color.set(cfg.accentColorHex);

        applyPipingMaterial(
          topPipingMat,
          cfg.topPipingColorHex || cfg.pipingColorHex || cfg.accentColorHex,
          cfg.topBorderStyle
        );
        applyPipingMaterial(
          bottomPipingMat,
          cfg.bottomPipingColorHex || cfg.pipingColorHex || cfg.accentColorHex,
          cfg.bottomBorderStyle
        );

        // Cache PBR maps per (surfaceFinish, sideWrap); include colors for Marble Ombre & Naked Crumb
        const frostKey =
          cfg.surfaceFinish === 'Artisanal Marble Ombre' ||
          cfg.surfaceFinish === 'Rustic Naked Crumb'
            ? `${cfg.surfaceFinish}::${cfg.sideWrap}::${cfg.frostingColorHex}::${cfg.accentColorHex}`
            : `${cfg.surfaceFinish}::${cfg.sideWrap}`;

        if (frostKey !== activeFrostKey || !activeFrostMaps) {
          let cached = frostMapsCache.get(frostKey);
          if (!cached) {
            if (frostMapsCache.size >= 16) {
              const oldestKey = frostMapsCache.keys().next().value;
              if (oldestKey) {
                const old = frostMapsCache.get(oldestKey);
                if (old) disposeFrostEntry(old);
                frostMapsCache.delete(oldestKey);
              }
            }
            cached = createFrostingPbrMaps(
              cfg.surfaceFinish,
              cfg.sideWrap,
              maxAniso,
              cfg.frostingColorHex,
              cfg.accentColorHex
            );
            frostMapsCache.set(frostKey, cached);
          }
          activeFrostKey = frostKey;
          activeFrostMaps = cached;
          frostingMat.map = cached.map;
          frostingMat.bumpMap = cached.bumpMap;
          frostingMat.normalMap = cached.normalMap;
          frostingMat.roughnessMap = cached.roughnessMap;
          // roughness scalar MUST be 1.0 so roughnessMap encodes exact physical roughness directly
          frostingMat.roughness = 1.0;
          frostingMat.needsUpdate = true;
        }

        if (cfg.surfaceFinish === 'Artisanal Marble Ombre') {
          frostingMat.color.set(0xffffff);
          frostingMat.metalness = 0.02;
          frostingMat.clearcoat = 0.36;
          frostingMat.clearcoatRoughness = 0.18;
          frostingMat.sheen = 0.24;
          frostingMat.sheenRoughness = 0.52;
          frostingMat.sheenColor.set(0xfffaf0);
          frostingMat.bumpScale = 0.022;
          frostingMat.normalScale.set(0.55, 0.55);
        } else if (cfg.surfaceFinish === 'Rustic Naked Crumb') {
          frostingMat.color.set(0xffffff);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.08;
          frostingMat.clearcoatRoughness = 0.42;
          frostingMat.sheen = 0.25;
          frostingMat.sheenRoughness = 0.65;
          frostingMat.sheenColor.set(0xf5e6cf);
          frostingMat.bumpScale = 0.055;
          frostingMat.normalScale.set(1.15, 1.15);
        } else if (cfg.surfaceFinish === 'Horizontal Comb Stripes') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.18;
          frostingMat.clearcoatRoughness = 0.28;
          frostingMat.sheen = 0.32;
          frostingMat.sheenRoughness = 0.52;
          frostingMat.sheenColor.set(0xfffaf0);
          frostingMat.bumpScale = 0.078;
          frostingMat.normalScale.set(1.45, 1.45);
        } else if (cfg.surfaceFinish === 'Crushed Pistachio Coat') {
          frostingMat.color.set(0xffffff);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.0;
          frostingMat.sheen = 0.18;
          frostingMat.sheenRoughness = 0.72;
          frostingMat.sheenColor.set(0xd7e3be);
          frostingMat.bumpScale = 0.085;
          frostingMat.normalScale.set(1.4, 1.4);
        } else if (cfg.surfaceFinish === 'Glossy Mirror Glaze') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.04;
          frostingMat.clearcoat = 1.0;
          frostingMat.clearcoatRoughness = 0.05;
          frostingMat.sheen = 0.0;
          frostingMat.bumpScale = 0.008;
          frostingMat.normalScale.set(0.24, 0.24);
        } else if (cfg.surfaceFinish === 'Cream Swirl Rosettes') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.18;
          frostingMat.clearcoatRoughness = 0.28;
          frostingMat.sheen = 0.38;
          frostingMat.sheenRoughness = 0.54;
          frostingMat.sheenColor.set(0xfffaf0);
          frostingMat.bumpScale = 0.082;
          frostingMat.normalScale.set(1.48, 1.48);
        } else if (cfg.surfaceFinish === 'Rustic Buttercream Swirls') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.14;
          frostingMat.clearcoatRoughness = 0.3;
          frostingMat.sheen = 0.4;
          frostingMat.sheenRoughness = 0.56;
          frostingMat.sheenColor.set(0xfffaf0);
          frostingMat.bumpScale = 0.068;
          frostingMat.normalScale.set(1.22, 1.22);
        } else if (cfg.surfaceFinish === 'Velvet Matte Cocoa') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.0;
          frostingMat.sheen = 0.85;
          frostingMat.sheenRoughness = 0.78;
          frostingMat.sheenColor
            .set(cfg.frostingColorHex)
            .lerp(_whiteColor, 0.26);
          frostingMat.bumpScale = 0.04;
          frostingMat.normalScale.set(0.95, 0.95);
        } else if (cfg.surfaceFinish === 'Pearlescent Shimmer') {
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.34;
          frostingMat.clearcoat = 0.72;
          frostingMat.clearcoatRoughness = 0.14;
          frostingMat.sheen = 0.55;
          frostingMat.sheenColor.set(0xfff5e0);
          frostingMat.bumpScale = 0.028;
          frostingMat.normalScale.set(0.48, 0.48);
        } else {
          // Smooth Royal Fondant
          frostingMat.color.set(cfg.frostingColorHex);
          frostingMat.metalness = 0.0;
          frostingMat.clearcoat = 0.08;
          frostingMat.clearcoatRoughness = 0.34;
          frostingMat.sheen = 0.24;
          frostingMat.sheenRoughness = 0.62;
          frostingMat.sheenColor.set(0xfffaf0);
          frostingMat.bumpScale = 0.014;
          frostingMat.normalScale.set(0.32, 0.32);
        }

        if (cfg.sideWrap === 'quilted-gold-studs') {
          frostingMat.bumpScale = 0.072;
          frostingMat.normalScale.set(1.42, 1.42);
        }

        updateCrossSection();
      };

      const updatePlaque = () => {
        const cfg = configRef.current;
        if (cfg.ediblePhotoPlacement === 'front-plaque') {
          plaqueMat.map = getActiveEdibleTex();
          plaqueMat.needsUpdate = true;
        } else {
          if (plaqueTex) plaqueTex.dispose();
          plaqueTex = createPlaqueCanvasTexture(
            cfg.inscriptionText,
            cfg.inscriptionStyle,
            cfg.accentColorHex,
            maxAniso
          );
          plaqueMat.map = plaqueTex;
          plaqueMat.needsUpdate = true;
        }

        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        // Mount ornate dark-chocolate & gold-rimmed plaque concentrically on front of MIDDLE tier when >= 2 tiers
        const mountTier = tiers.length >= 2 ? tiers[1] : tiers[0];
        const nextSig = `${cfg.shape}|${mountTier.radius.toFixed(3)}`;
        if (nextSig !== plaqueCurveSig) {
          cakeRoot.remove(plaqueGroup);
          // Dispose only geometries + cloned gold back material (shared mats stay alive!)
          plaqueGroup.traverse((node) => {
            const m = node as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
            if (m.material && !sharedMats.has(m.material as THREE.Material)) {
              (m.material as THREE.Material).dispose();
            }
          });
          plaqueCurveSig = nextSig;
          plaqueGroup = createCurvedPlaqueGroup(
            plaqueMat,
            brassMat,
            mountTier.radius,
            cfg.shape === 'Round'
          );
          cakeRoot.add(plaqueGroup);
        }

        const frontSample = sampleCakePerimeter(cfg.shape, mountTier.radius, Math.PI / 2);
        const plaqueScale = tiers.length === 3 ? 0.88 : tiers.length === 2 ? 0.94 : 1.0;
        // Hug the curved tier surface tightly instead of protruding forward like a flat card
        plaqueGroup.scale.setScalar(plaqueScale);
        plaqueGroup.position.set(
          0,
          mountTier.yBase + mountTier.height * 0.48,
          frontSample.z + 0.028
        );
        plaqueGroup.rotation.set(0, 0, 0);
        requestRender();
      };

      const updateEdibleWaferSheet = () => {
        clearDynamicGroup(edibleWaferGroup);
        const cfg = configRef.current;
        if (
          cfg.ediblePhotoPlacement !== 'top-circle' &&
          cfg.ediblePhotoPlacement !== 'top-rect'
        ) {
          requestRender();
          return;
        }
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const topTier = tiers[tiers.length - 1];
        const tex = getActiveEdibleTex();
        const waferMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.48,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });

        if (cfg.ediblePhotoPlacement === 'top-circle') {
          const r = topTier.radius * 0.62;
          const diskGeo = new THREE.CircleGeometry(r, 48);
          diskGeo.rotateX(-Math.PI / 2);
          const disk = new THREE.Mesh(diskGeo, waferMat);
          disk.position.y = topTier.yTop + 0.012;
          edibleWaferGroup.add(disk);

          const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 10, 48), brassMat);
          rim.rotation.x = Math.PI / 2;
          rim.position.y = topTier.yTop + 0.014;
          edibleWaferGroup.add(rim);
        } else {
          const w = topTier.radius * 1.12;
          const h = topTier.radius * 0.82;
          const rectGeo = new THREE.PlaneGeometry(w, h);
          rectGeo.rotateX(-Math.PI / 2);
          const rect = new THREE.Mesh(rectGeo, waferMat);
          rect.position.y = topTier.yTop + 0.012;
          edibleWaferGroup.add(rect);

          const border = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.04, 0.014, h + 0.04),
            brassMat
          );
          border.position.y = topTier.yTop + 0.004;
          edibleWaferGroup.add(border);
        }
        requestRender();
      };

      const updateCrownTopper = () => {
        clearDynamicGroup(crownGroup);
        candleFlames = [];
        const cfg = configRef.current;
        if (cfg.crownTopper === 'none') {
          requestRender();
          return;
        }
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const topTier = tiers[tiers.length - 1];
        const photoTex = cfg.ediblePhotoUrl || cfg.crownTopper === 'photo-frame'
          ? getActiveEdibleTex()
          : null;
        const { group, candleFlames: flames } = buildCrownTopperGroup(
          cfg.crownTopper,
          cfg.candleNumber,
          topTier.radius,
          photoTex,
          brassMat
        );
        group.position.y = topTier.yTop + 0.006;
        group.traverse((n) => {
          const m = n as THREE.Mesh;
          if (m.isMesh && !flames.includes(m)) {
            m.castShadow = !isSoftwareGl;
            m.receiveShadow = true;
          }
        });
        crownGroup.add(group);
        candleFlames = flames;
        requestRender();
      };

      const updateEdiblePhoto = () => {
        const cfg = configRef.current;
        const url = (cfg.ediblePhotoUrl || '').trim();
        if (url === loadedEdibleUrl) {
          updateEdibleWaferSheet();
          updatePlaque();
          updateCrownTopper();
          return;
        }
        loadedEdibleUrl = url;
        const token = ++edibleLoadToken;
        if (!url) {
          if (loadedEdibleTex) {
            loadedEdibleTex.dispose();
            loadedEdibleTex = null;
          }
          updateEdibleWaferSheet();
          updatePlaque();
          updateCrownTopper();
          return;
        }
        textureLoader.load(
          url,
          (tex) => {
            if (disposed || token !== edibleLoadToken) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = maxAniso;
            tex.needsUpdate = true;
            if (loadedEdibleTex) loadedEdibleTex.dispose();
            loadedEdibleTex = tex;
            updateEdibleWaferSheet();
            updatePlaque();
            updateCrownTopper();
          },
          undefined,
          () => {
            if (disposed || token !== edibleLoadToken) return;
            if (loadedEdibleTex) {
              loadedEdibleTex.dispose();
              loadedEdibleTex = null;
            }
            updateEdibleWaferSheet();
            updatePlaque();
            updateCrownTopper();
          }
        );
      };

      const rebuildCake = () => {
        const cfg = configRef.current;
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const showCut = sliceTarget > 0.01 || sliceCurrent > 0.01;
        const dripLen = cfg.dripLength ?? 'Medium';
        const dripThick = cfg.dripThickness ?? 'Medium';
        const wrapPlacement = cfg.sideWrapPlacement ?? 'All Tiers';
        const sig = `${cfg.shape}|${cfg.tiers}|${cfg.weightKg}|${cfg.dripPlacement}|${cfg.dripStyle}|${dripLen}|${dripThick}|${cfg.topBorderStyle}|${cfg.bottomBorderStyle}|${cfg.sideWrap}|${wrapPlacement}|${showCut ? 'cut' : 'full'}`;

        updateMaterials();
        updatePlaque();

        if (sig === builtGeometrySignature) {
          updateEdibleWaferSheet();
          updateCrownTopper();
          requestRender();
          return;
        }
        const tierChanged =
          !builtGeometrySignature ||
          builtGeometrySignature.split('|')[1] !== String(cfg.tiers);
        builtGeometrySignature = sig;

        clearDynamicGroup(mainCakeGroup);
        clearDynamicGroup(sliceWedgeGroup);
        cakeBodyMeshes = [];

        if (tierChanged && !isSoftwareGl) {
          stackPopScale = 0.92;
          stackPopVel = 2.4;
        }

        const totalHeight = tiers[tiers.length - 1].yTop;
        const isCompactNow =
          container.clientWidth < 680 ||
          container.clientWidth / Math.max(1, container.clientHeight) < 1.38;
        const heroPose = computeHeroCameraPose(isCompactNow, totalHeight);
        // Center elevated 45° hero framing cleanly between stand foot and top crown topper / roses
        defaultTarget.copy(heroPose.target);
        defaultCamPos.copy(heroPose.pos);
        if (camGoalTarget) camGoalTarget.copy(defaultTarget);
        if (!userHasInteracted) {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
          controls.update();
        }

        tiers.forEach((tier) => {
          const tierMain = new THREE.Group();
          tierMain.position.y = tier.yBase;

          const tierWedge = new THREE.Group();
          tierWedge.position.y = tier.yBase;

          if (tier.index > 0 && !showCut) {
            const tierAo = new THREE.Mesh(
              new THREE.PlaneGeometry(tier.radius * 2.6, tier.radius * 2.6),
              new THREE.MeshBasicMaterial({
                map: shadowTex,
                transparent: true,
                depthWrite: false,
                opacity: 0.78,
              })
            );
            tierAo.rotation.x = -Math.PI / 2;
            tierAo.position.y = 0.004;
            tierMain.add(tierAo);
          }

          // Tight dark ambient-occlusion crevice seam ring directly under every tier's piping border
          if (!showCut && cfg.shape === 'Round') {
            const creviceRing = new THREE.Mesh(
              new THREE.TorusGeometry(tier.radius * 1.015, 0.022, 10, 72),
              new THREE.MeshBasicMaterial({
                color: 0x3b2416,
                transparent: true,
                opacity: 0.24,
                depthWrite: false,
              })
            );
            creviceRing.rotation.x = Math.PI / 2;
            creviceRing.position.y = 0.012;
            tierMain.add(creviceRing);
          }

          const midIndex = Math.floor((tiers.length - 1) / 2);
          const wantsDrip =
            cfg.dripPlacement === 'All Tiers' ||
            (cfg.dripPlacement === 'Top Tier Only' && tier.index === tiers.length - 1) ||
            (cfg.dripPlacement === 'Middle Tier Only' && tier.index === midIndex) ||
            (cfg.dripPlacement === 'Bottom Tier Only' && tier.index === 0) ||
            (cfg.dripPlacement === 'Alternating Tiers' &&
              (tiers.length - 1 - tier.index) % 2 === 0);

          const wantsWrap =
            wrapPlacement === 'All Tiers' ||
            (wrapPlacement === 'Bottom Only' && tier.index === 0) ||
            (wrapPlacement === 'Middle Only' && tier.index === midIndex) ||
            (wrapPlacement === 'Top Only' && tier.index === tiers.length - 1);

          if (showCut) {
            const mainSweep = Math.PI * 2 - SLICE_SWEEP_ANGLE;
            const mainStart = SLICE_START_ANGLE + SLICE_SWEEP_ANGLE;
            const mainMesh = new THREE.Mesh(
              createTierBodyGeometry(cfg.shape, tier.radius, tier.height, mainStart, mainSweep),
              frostingMat
            );
            mainMesh.userData.tierIndex = tier.index;
            mainMesh.castShadow = !isSoftwareGl;
            mainMesh.receiveShadow = true;
            tierMain.add(mainMesh);
            cakeBodyMeshes.push(mainMesh);

            tierMain.add(
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE, cutFaceMat),
              buildSliceCutFaceGroup(cfg.shape, tier.radius * 0.996, tier.height, SLICE_START_ANGLE + SLICE_SWEEP_ANGLE, cutFaceMat)
            );

            const wedgeMesh = new THREE.Mesh(
              createTierBodyGeometry(cfg.shape, tier.radius, tier.height, SLICE_START_ANGLE, SLICE_SWEEP_ANGLE),
              frostingMat
            );
            wedgeMesh.castShadow = !isSoftwareGl;
            wedgeMesh.receiveShadow = true;
            tierWedge.add(wedgeMesh);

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
                  SLICE_START_ANGLE + SLICE_SWEEP_ANGLE,
                  dripLen,
                  dripThick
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
            const fullMesh = new THREE.Mesh(
              createTierBodyGeometry(cfg.shape, tier.radius, tier.height),
              frostingMat
            );
            fullMesh.userData.tierIndex = tier.index;
            fullMesh.castShadow = !isSoftwareGl;
            fullMesh.receiveShadow = true;
            tierMain.add(fullMesh);
            cakeBodyMeshes.push(fullMesh);

            if (wantsWrap) {
              const wrapGroup = buildSideWallWrapGroup(
                cfg.shape,
                tier.radius,
                tier.height,
                cfg.sideWrap,
                brassMat,
                ribbonMat,
                tier.index === 0 || wrapPlacement !== 'All Tiers'
              );
              if (wrapGroup) tierMain.add(wrapGroup);
            }

            if (wantsDrip) {
              tierMain.add(
                buildTierDripGroup(
                  cfg.shape,
                  tier.radius,
                  tier.height,
                  cfg.dripStyle,
                  dripMat,
                  undefined,
                  undefined,
                  dripLen,
                  dripThick
                )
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

        const baseScale = tiers[0].radius / 1.5;
        cakeShadow.scale.setScalar(baseScale);
        cakeDrum.scale.set(baseScale * 0.96, 1, baseScale * 0.96);

        updateEdibleWaferSheet();
        updateCrownTopper();
        syncToppings(true);
        requestRender();
      };

      const syncSelectionRing = () => {
        const selId = configRef.current.selectedToppingId;
        if (!selId) {
          selectionRing.visible = false;
          requestRender();
          return;
        }
        const anim = toppingAnims.get(selId);
        if (!anim) {
          selectionRing.visible = false;
          requestRender();
          return;
        }
        selectionRing.visible = true;
        if (anim.exactSurface) {
          selectionRing.quaternion.setFromUnitVectors(_upVec, anim.normal);
          // TorusGeometry defaults to XY plane; rotateX(+PI/2) aligns ring plane to XZ (normal = +Y)
          selectionRing.rotateX(Math.PI / 2);
          selectionRing.position.set(
            anim.baseX + anim.normal.x * 0.025,
            anim.baseY + anim.normal.y * 0.025,
            anim.baseZ + anim.normal.z * 0.025
          );
        } else {
          selectionRing.rotation.set(Math.PI / 2, 0, 0);
          selectionRing.position.set(anim.baseX, anim.yTarget + 0.03, anim.baseZ);
        }
        selectionRing.scale.setScalar(anim.baseScale * 1.18);
        requestRender();
      };

      const syncToppings = (repositionAll = false) => {
        const cfg = configRef.current;
        const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
        const presentIds = new Set(cfg.toppings.map((t) => t.instanceId));

        for (const [id, anim] of toppingAnims.entries()) {
          if (!presentIds.has(id)) {
            toppingsGroup.remove(anim.group);
            disposeObjectSubtree(anim.group);
            toppingAnims.delete(id);
          }
        }

        cfg.toppings.forEach((t, idx) => {
          const safeTierIdx = Math.min(t.tierIndex, tiers.length - 1);
          const tier = tiers[safeTierIdx];
          const hasExactSurface = Boolean(t.localPos && t.normal);
          const p = sampleCakePerimeter(cfg.shape, tier.radius * t.radiusFrac, t.angle);
          const norm =
            ((t.angle - SLICE_START_ANGLE) % (Math.PI * 2) + Math.PI * 2) %
            (Math.PI * 2);
          const inWedge =
            !t.isSideWall && norm > 0.04 && norm < SLICE_SWEEP_ANGLE - 0.04;
          const posKey = hasExactSurface && t.localPos
            ? `${t.localPos[0].toFixed(3)}|${t.localPos[1].toFixed(3)}|${t.localPos[2].toFixed(3)}|${t.normal?.[0].toFixed(2)}|${t.normal?.[1].toFixed(2)}|${t.normal?.[2].toFixed(2)}`
            : `${safeTierIdx}|${t.angle.toFixed(3)}|${t.radiusFrac.toFixed(3)}`;

          const existing = toppingAnims.get(t.instanceId);
          if (existing) {
            const scaleChanged = Math.abs(existing.baseScale - t.scale) > 0.001;
            const yawChanged = Math.abs(existing.yaw - t.yaw) > 0.001;
            const posChanged = existing.posKey !== posKey;
            existing.baseScale = t.scale;
            existing.inWedge = inWedge;

            if (posChanged || repositionAll) {
              existing.posKey = posKey;
              if (hasExactSurface && t.localPos && t.normal) {
                const normalVec = new THREE.Vector3(t.normal[0], t.normal[1], t.normal[2]).normalize();
                const extraOffset = t.kind === 'butterflies' ? 0.015 : 0;
                const lx = t.localPos[0] + normalVec.x * extraOffset;
                const ly = t.localPos[1] + normalVec.y * extraOffset;
                const lz = t.localPos[2] + normalVec.z * extraOffset;
                existing.exactSurface = true;
                existing.isSideWall = Boolean(t.isSideWall);
                existing.normal.copy(normalVec);
                existing.baseX = lx;
                existing.baseY = ly;
                existing.baseZ = lz;
                existing.yTarget = ly;
                existing.yCurrent = ly;
                existing.group.position.set(lx, ly, lz);
                applyToppingOrientation(
                  existing.group,
                  t.kind,
                  true,
                  existing.isSideWall,
                  existing.normal,
                  t.yaw
                );
              } else {
                existing.exactSurface = false;
                existing.isSideWall = false;
                existing.normal.set(0, 1, 0);
                existing.baseX = p.x;
                existing.baseZ = p.z;
                existing.yTarget = tier.yTop + (t.kind === 'butterflies' ? 0.022 : 0.008);
                existing.yCurrent = existing.yTarget;
                existing.baseY = existing.yTarget;
                existing.group.position.set(p.x, existing.yTarget, p.z);
                applyToppingOrientation(
                  existing.group,
                  t.kind,
                  false,
                  false,
                  existing.normal,
                  t.yaw
                );
              }
            } else if (yawChanged) {
              applyToppingOrientation(
                existing.group,
                t.kind,
                existing.exactSurface,
                existing.isSideWall,
                existing.normal,
                t.yaw
              );
            }

            if (yawChanged || scaleChanged) {
              existing.yaw = t.yaw;
              existing.group.scale.setScalar(existing.baseScale);
              if (!isSoftwareGl) existing.squash = 0.14;
            }
            return;
          }

          const spriteGroup = buildStudioSpriteTopping(t.kind, idx, Boolean(t.isSideWall));
          const meshGroup = spriteGroup ?? buildToppingMesh(t.kind, idx);
          meshGroup.userData.toppingId = t.instanceId;
          meshGroup.traverse((n) => {
            n.userData.toppingId = t.instanceId;
          });

          if (!spriteGroup) {
            meshGroup.traverse((n) => {
              const m = n as THREE.Mesh;
              if (m.isMesh) {
                m.castShadow = !isSoftwareGl;
                m.receiveShadow = true;
              }
            });
          } else {
            meshGroup.userData.spriteBacked = true;
          }
          meshGroup.scale.setScalar(t.scale);

          if (hasExactSurface && t.localPos && t.normal) {
            const normalVec = new THREE.Vector3(t.normal[0], t.normal[1], t.normal[2]).normalize();
            applyToppingOrientation(
              meshGroup,
              t.kind,
              true,
              Boolean(t.isSideWall),
              normalVec,
              t.yaw
            );
            // Butterflies sit +0.015 proud along surface normal so wings never sink into frosting
            const extraOffset = t.kind === 'butterflies' ? 0.015 : 0;
            const lx = t.localPos[0] + normalVec.x * extraOffset;
            const ly = t.localPos[1] + normalVec.y * extraOffset;
            const lz = t.localPos[2] + normalVec.z * extraOffset;
            const startDrop = isSoftwareGl || !toppingsInitialized ? 0 : 0.56;
            meshGroup.position.set(
              lx + normalVec.x * startDrop,
              ly + normalVec.y * startDrop,
              lz + normalVec.z * startDrop
            );
            toppingsGroup.add(meshGroup);

            toppingAnims.set(t.instanceId, {
              group: meshGroup,
              kind: t.kind,
              yTarget: ly,
              yCurrent: ly,
              yVel: 0,
              squash: 0,
              inWedge,
              baseX: lx,
              baseY: ly,
              baseZ: lz,
              baseScale: t.scale,
              exactSurface: true,
              isSideWall: Boolean(t.isSideWall),
              normal: normalVec,
              yaw: t.yaw,
              posKey,
              dropDist: startDrop,
              dropVel: 0,
              sparkled: !toppingsInitialized,
            });
          } else {
            const normalVec = new THREE.Vector3(0, 1, 0);
            applyToppingOrientation(meshGroup, t.kind, false, false, normalVec, t.yaw);
            const startOffset = isSoftwareGl || !toppingsInitialized ? 0 : 1.35;
            const yTarget = tier.yTop + (t.kind === 'butterflies' ? 0.022 : 0.008);
            meshGroup.position.set(p.x, yTarget + startOffset, p.z);
            toppingsGroup.add(meshGroup);

            toppingAnims.set(t.instanceId, {
              group: meshGroup,
              kind: t.kind,
              yTarget,
              yCurrent: yTarget + startOffset,
              yVel: 0,
              squash: 0,
              inWedge,
              baseX: p.x,
              baseY: yTarget,
              baseZ: p.z,
              baseScale: t.scale,
              exactSurface: false,
              isSideWall: false,
              normal: normalVec,
              yaw: t.yaw,
              posKey,
              dropDist: 0,
              dropVel: 0,
              sparkled: !toppingsInitialized,
            });
          }
        });

        toppingsInitialized = true;
        syncSelectionRing();
        requestRender();
      };

      // Tap-vs-Drag 3D Selection & Surface Raycast Placement
      let pointerDownX = 0;
      let pointerDownY = 0;
      const onPointerDown = (e: PointerEvent) => {
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        const moveDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        if (moveDist >= 6) return; // User was rotating/dragging camera

        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_ndc, camera);

        // 1. Check placed garnishes first so users can tap ANY placed item to select/edit/delete it
        const pickableToppings = toppingsGroup.children.filter(
          (ch) => !ch.userData.isSelectionRing
        );
        if (pickableToppings.length > 0 && onSelectToppingRef.current) {
          const tHits = _raycaster.intersectObjects(pickableToppings, true);
          for (let i = 0; i < tHits.length; i++) {
            let cur: THREE.Object3D | null = tHits[i].object;
            while (cur && cur !== toppingsGroup) {
              if (typeof cur.userData.toppingId === 'string') {
                onSelectToppingRef.current(cur.userData.toppingId);
                return;
              }
              cur = cur.parent;
            }
          }
        }

        // 2. If Tap-to-Place is active, place a new garnish on the tapped cake surface
        if (configRef.current.tapToPlaceActive && onPlaceAtSurfaceRef.current) {
          const hits = _raycaster.intersectObjects(cakeBodyMeshes, false);
          if (hits.length === 0) {
            onSelectToppingRef.current?.(null);
            return;
          }
          const hit = hits[0];
          const hitMesh = hit.object as THREE.Mesh;
          const tierIndex =
            typeof hitMesh.userData.tierIndex === 'number'
              ? hitMesh.userData.tierIndex
              : 0;

          cakeRoot.updateMatrixWorld(true);
          _localHitPt.copy(hit.point);
          cakeRoot.worldToLocal(_localHitPt);

          _localHitNorm.set(0, 1, 0);
          if (hit.face) {
            _normMatrix.getNormalMatrix(hitMesh.matrixWorld);
            _localHitNorm.copy(hit.face.normal).applyMatrix3(_normMatrix).normalize();
          }
          const isSideWall = Math.abs(_localHitNorm.y) < 0.55;
          // Slight outward offset prevents z-fighting against curved wall
          _localHitPt.addScaledVector(_localHitNorm, isSideWall ? 0.01 : 0.008);

          onPlaceAtSurfaceRef.current({
            localPos: [_localHitPt.x, _localHitPt.y, _localHitPt.z],
            normal: [_localHitNorm.x, _localHitNorm.y, _localHitNorm.z],
            tierIndex,
            isSideWall,
            angle: Math.atan2(_localHitPt.z, _localHitPt.x),
          });
          return;
        }

        // 3. Clicking empty area / cake wall deselects active garnish
        onSelectToppingRef.current?.(null);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onControlStart = () => {
        userHasInteracted = true;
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
        elapsedTime += dt;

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

        const sliceDiff = Math.abs(sliceTarget - sliceCurrent);
        if (sliceDiff > 0.002) {
          sliceCurrent = THREE.MathUtils.damp(sliceCurrent, sliceTarget, 6.5, dt);
          moving = true;
        } else if (sliceCurrent !== sliceTarget) {
          sliceCurrent = sliceTarget;
          if (sliceCurrent === 0) rebuildCake();
        }

        const slideDist = sliceCurrent * 1.15;
        const liftY = sliceCurrent * 0.08;
        sliceWedgeGroup.position.set(
          SLICE_DIR_X * slideDist,
          liftY,
          SLICE_DIR_Z * slideDist
        );
        sliceWedgeGroup.rotation.y = sliceCurrent * 0.08;

        plaqueGroup.position.x = -sliceCurrent * 0.48;
        plaqueGroup.rotation.y = -sliceCurrent * 0.2;

        if (Math.abs(1 - stackPopScale) > 0.002 || Math.abs(stackPopVel) > 0.002) {
          const force = (1 - stackPopScale) * 140;
          stackPopVel = (stackPopVel + force * dt) * Math.exp(-11 * dt);
          stackPopScale += stackPopVel * dt;
          cakeRoot.scale.set(
            1 + (1 - stackPopScale) * 0.22,
            stackPopScale,
            1 + (1 - stackPopScale) * 0.22
          );
          moving = true;
        } else {
          cakeRoot.scale.set(1, 1, 1);
        }

        // Gentle warm flicker on number candle flames
        if (candleFlames.length > 0 && !isSoftwareGl) {
          candleFlames.forEach((flame, idx) => {
            const flicker = 0.88 + Math.sin(elapsedTime * 11 + idx * 2.7) * 0.16 + Math.cos(elapsedTime * 17 + idx) * 0.08;
            flame.scale.set(0.95 + (flicker - 1) * 0.2, flicker, 0.95 + (flicker - 1) * 0.2);
          });
          moving = true;
        }

        toppingAnims.forEach((anim) => {
          if (anim.exactSurface) {
            if (anim.dropDist > 0.002 || Math.abs(anim.dropVel) > 0.015) {
              anim.dropVel -= 14.0 * dt;
              anim.dropDist += anim.dropVel * dt;
              if (anim.dropDist <= 0) {
                anim.dropDist = 0;
                if (!anim.sparkled) {
                  anim.sparkled = true;
                  spawnSparkleBurst(anim.baseX, anim.baseY, anim.baseZ, anim.normal.y);
                }
                if (Math.abs(anim.dropVel) > 0.7) {
                  anim.dropVel = -anim.dropVel * 0.34;
                  anim.squash = 0.24;
                } else {
                  anim.dropVel = 0;
                }
              }
              moving = true;
            } else {
              anim.dropDist = 0;
            }
          } else {
            const dist = anim.yCurrent - anim.yTarget;
            if (dist > 0.003 || Math.abs(anim.yVel) > 0.015) {
              anim.yVel -= 15.5 * dt;
              anim.yCurrent += anim.yVel * dt;
              if (anim.yCurrent <= anim.yTarget) {
                anim.yCurrent = anim.yTarget;
                if (!anim.sparkled) {
                  anim.sparkled = true;
                  spawnSparkleBurst(anim.baseX, anim.yTarget, anim.baseZ, 1);
                }
                if (Math.abs(anim.yVel) > 0.85) {
                  anim.yVel = -anim.yVel * 0.36;
                  anim.squash = 0.26;
                } else {
                  anim.yVel = 0;
                }
              }
              moving = true;
            } else {
              anim.yCurrent = anim.yTarget;
            }
          }

          if (anim.squash > 0.004) {
            anim.squash = THREE.MathUtils.damp(anim.squash, 0, 11.5, dt);
            anim.group.scale.set(
              anim.baseScale * (1 + anim.squash * 0.34),
              anim.baseScale * (1 - anim.squash * 0.38),
              anim.baseScale * (1 + anim.squash * 0.34)
            );
            moving = true;
          } else {
            anim.group.scale.setScalar(anim.baseScale);
          }

          const wx = anim.inWedge ? SLICE_DIR_X * slideDist : 0;
          const wz = anim.inWedge ? SLICE_DIR_Z * slideDist : 0;
          const wy = anim.inWedge ? liftY : 0;
          if (anim.exactSurface) {
            anim.group.position.set(
              anim.baseX + anim.normal.x * anim.dropDist + wx,
              anim.baseY + anim.normal.y * anim.dropDist + wy,
              anim.baseZ + anim.normal.z * anim.dropDist + wz
            );
          } else {
            anim.group.position.set(
              anim.baseX + wx,
              anim.yCurrent + wy,
              anim.baseZ + wz
            );
          }
        });

        // Update golden particle sparkle bursts on topping landing
        for (let i = activeBursts.length - 1; i >= 0; i--) {
          const b = activeBursts[i];
          b.age += dt;
          if (b.age >= b.life) {
            sparkleGroup.remove(b.points);
            b.points.geometry.dispose();
            (b.points.material as THREE.Material).dispose();
            activeBursts.splice(i, 1);
            continue;
          }
          const t = b.age / b.life;
          const posAttr = b.points.geometry.attributes.position as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          for (let p = 0; p < arr.length; p += 3) {
            b.velocities[p + 1] -= 2.4 * dt; // subtle gravity arc
            arr[p] += b.velocities[p] * dt;
            arr[p + 1] += b.velocities[p + 1] * dt;
            arr[p + 2] += b.velocities[p + 2] * dt;
          }
          posAttr.needsUpdate = true;
          const mat = b.points.material as THREE.PointsMaterial;
          mat.opacity = Math.max(0, 1 - t * t);
          mat.size = 0.24 * (1 - t * 0.45);
          moving = true;
        }

        // Subtle breathing pulse on selected garnish gold ring
        if (selectionRing.visible) {
          const selId = configRef.current.selectedToppingId;
          const anim = selId ? toppingAnims.get(selId) : undefined;
          if (anim) {
            const wx = anim.inWedge ? SLICE_DIR_X * slideDist : 0;
            const wz = anim.inWedge ? SLICE_DIR_Z * slideDist : 0;
            const wy = anim.inWedge ? liftY : 0;
            if (anim.exactSurface) {
              selectionRing.position.set(
                anim.baseX + anim.normal.x * 0.025 + wx,
                anim.baseY + anim.normal.y * 0.025 + wy,
                anim.baseZ + anim.normal.z * 0.025 + wz
              );
            } else {
              selectionRing.position.set(anim.baseX + wx, anim.yCurrent + 0.03 + wy, anim.baseZ + wz);
            }
            if (!isSoftwareGl) {
              const pulse = 1 + Math.sin(elapsedTime * 4.2) * 0.08;
              selectionRing.scale.setScalar(anim.baseScale * 1.18 * pulse);
              selectionRingMat.opacity = 0.72 + Math.sin(elapsedTime * 4.2) * 0.22;
              moving = true;
            }
          }
        }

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

      const handleResize = () => {
        if (disposed || !container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        const aspect = w / h;
        const isCompact = w < 680 || aspect < 1.38;
        camera.aspect = aspect;
        camera.fov = isCompact ? 40 : 33;
        camera.updateProjectionMatrix();

        // Maintain elevated 45° hero framing on resize so top roses, tiers, plaque, and brass stand stay balanced
        const resizeTiers = getTierMetrics(configRef.current.tiers, configRef.current.weightKg);
        const resizePose = computeHeroCameraPose(
          isCompact,
          resizeTiers[resizeTiers.length - 1].yTop
        );
        defaultCamPos.copy(resizePose.pos);
        defaultTarget.copy(resizePose.target);
        if (!userHasInteracted) {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
          controls.update();
        }
        renderer.setSize(w, h, false);
        requestRender();
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);
      handleResize();

      rebuildCake();
      updateEdiblePhoto();
      requestRender();

      // Upgrade toppings seamlessly once high-resolution studio cutout sprites finish decoding
      void preloadGarnishCutouts().then(() => {
        if (disposed) return;
        toppingAnims.forEach((anim) => {
          toppingsGroup.remove(anim.group);
          disposeObjectSubtree(anim.group);
        });
        toppingAnims.clear();
        const prevInit = toppingsInitialized;
        toppingsInitialized = false;
        syncToppings(true);
        toppingsInitialized = prevInit;
        requestRender();
      });

      engineRef.current = {
        rebuildCake,
        updatePlaque,
        updateColorsInstant,
        updateColorsAndFinish: () => {
          updateMaterials();
          requestRender();
        },
        updateCrossSection: () => {
          updateCrossSection();
          requestRender();
        },
        syncToppings: () => syncToppings(false),
        syncSelectionRing,
        updateEdiblePhoto,
        updateCrownTopper,
        setSliceTarget: (open: boolean) => {
          const prevOpen = sliceTarget > 0.5;
          sliceTarget = open ? 1 : 0;
          if (open && !prevOpen) {
            rebuildCake();
            if (!isSoftwareGl) {
              _vTarget.set(0.18, defaultTarget.y, 0.12);
              _vPos.set(3.45, 2.75, 4.95);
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
          const prevPos = camera.position.clone();
          const prevTarget = controls.target.clone();
          const prevAutoRotate = controls.autoRotate;
          const prevDamping = controls.enableDamping;
          const prevGoalPos = camGoalPos ? camGoalPos.clone() : null;
          const prevGoalTarget = camGoalTarget ? camGoalTarget.clone() : null;
          const prevRingVisible = selectionRing.visible;
          const prevCakeScale = cakeRoot.scale.clone();

          try {
            const cfg = configRef.current;
            const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
            const totalHeight = tiers[tiers.length - 1].yTop;
            const minY = -1.2;
            const maxY =
              totalHeight +
              (cfg.crownTopper && cfg.crownTopper !== 'none' ? 1.05 : 0.72);
            const boxH = maxY - minY;
            const boxW = Math.max(2.55, tiers[0].radius * 1.14) * 2;
            const targetY = (minY + maxY) * 0.5;
            const aspect = Math.max(0.5, camera.aspect || 1);
            const vFov = THREE.MathUtils.degToRad(camera.fov);
            const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
            const distV = (boxH * 0.62) / Math.tan(vFov / 2);
            const distH = (boxW * 0.60) / Math.tan(hFov / 2);
            const heroDist = Math.max(distV, distH);
            const azim = THREE.MathUtils.degToRad(12);
            const elev = THREE.MathUtils.degToRad(17);

            controls.autoRotate = false;
            controls.enableDamping = false;
            camGoalPos = null;
            camGoalTarget = null;
            selectionRing.visible = false;
            cakeRoot.scale.set(1, 1, 1);

            controls.target.set(0, targetY, 0);
            camera.position.set(
              heroDist * Math.cos(elev) * Math.sin(azim),
              targetY + heroDist * Math.sin(elev),
              heroDist * Math.cos(elev) * Math.cos(azim)
            );
            controls.update();
            camera.updateMatrixWorld(true);
            renderer.render(scene, camera);
            return renderer.domElement.toDataURL('image/png', 1.0);
          } catch {
            return null;
          } finally {
            camera.position.copy(prevPos);
            controls.target.copy(prevTarget);
            controls.enableDamping = prevDamping;
            controls.autoRotate = prevAutoRotate;
            controls.update();
            camGoalPos = prevGoalPos;
            camGoalTarget = prevGoalTarget;
            selectionRing.visible = prevRingVisible;
            cakeRoot.scale.copy(prevCakeScale);
            requestRender();
          }
        },
        captureHeroSnapshot: async () => {
          const prevPos = camera.position.clone();
          const prevTarget = controls.target.clone();
          const prevAutoRotate = controls.autoRotate;
          const prevDamping = controls.enableDamping;
          const prevGoalPos = camGoalPos ? camGoalPos.clone() : null;
          const prevGoalTarget = camGoalTarget ? camGoalTarget.clone() : null;
          const prevRingVisible = selectionRing.visible;
          const prevCakeScale = cakeRoot.scale.clone();

          try {
            const cfg = configRef.current;
            const tiers = getTierMetrics(cfg.tiers, cfg.weightKg);
            const totalHeight = tiers[tiers.length - 1].yTop;
            const minY = -1.2;
            const maxY =
              totalHeight +
              (cfg.crownTopper && cfg.crownTopper !== 'none' ? 1.05 : 0.72);
            const boxH = maxY - minY;
            const boxW = Math.max(2.55, tiers[0].radius * 1.14) * 2;
            const targetY = (minY + maxY) * 0.5;
            const aspect = Math.max(0.5, camera.aspect || 1);
            const vFov = THREE.MathUtils.degToRad(camera.fov);
            const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
            const distV = (boxH * 0.62) / Math.tan(vFov / 2);
            const distH = (boxW * 0.60) / Math.tan(hFov / 2);
            const heroDist = Math.max(distV, distH);
            const azim = THREE.MathUtils.degToRad(12);
            const elev = THREE.MathUtils.degToRad(17);

            controls.autoRotate = false;
            controls.enableDamping = false;
            camGoalPos = null;
            camGoalTarget = null;
            selectionRing.visible = false;
            cakeRoot.scale.set(1, 1, 1);

            controls.target.set(0, targetY, 0);
            camera.position.set(
              heroDist * Math.cos(elev) * Math.sin(azim),
              targetY + heroDist * Math.sin(elev),
              heroDist * Math.cos(elev) * Math.cos(azim)
            );
            controls.update();
            camera.updateMatrixWorld(true);
            renderer.render(scene, camera);

            if (!isSoftwareGl && typeof requestAnimationFrame === 'function') {
              await new Promise<void>((resolve) => {
                requestAnimationFrame(() => {
                  renderer.render(scene, camera);
                  requestAnimationFrame(() => {
                    renderer.render(scene, camera);
                    resolve();
                  });
                });
              });
            }

            if (disposed) return null;
            return renderer.domElement.toDataURL('image/png', 1.0);
          } catch {
            return null;
          } finally {
            if (!disposed) {
              camera.position.copy(prevPos);
              controls.target.copy(prevTarget);
              controls.enableDamping = prevDamping;
              controls.autoRotate = prevAutoRotate;
              controls.update();
              camGoalPos = prevGoalPos;
              camGoalTarget = prevGoalTarget;
              selectionRing.visible = prevRingVisible;
              cakeRoot.scale.copy(prevCakeScale);
              requestRender();
            }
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
        setCameraAngle: (preset: CameraAnglePreset) => {
          const tiers = getTierMetrics(configRef.current.tiers, configRef.current.weightKg);
          const totalHeight = tiers[tiers.length - 1].yTop;
          const isCompact =
            container.clientWidth < 680 ||
            container.clientWidth / Math.max(1, container.clientHeight) < 1.38;
          const heroPose = computeHeroCameraPose(isCompact, totalHeight);
          const dist = heroPose.pos.distanceTo(heroPose.target);
          const target = heroPose.target.clone();
          let nextPos: THREE.Vector3;

          if (preset === 'front') {
            nextPos = new THREE.Vector3(0, target.y + 0.18, dist * 0.92);
          } else if (preset === 'top') {
            target.set(0, Math.max(0.45, totalHeight * 0.68), 0);
            nextPos = new THREE.Vector3(0.15, totalHeight + dist * 0.58, 2.25);
          } else {
            defaultCamPos.copy(heroPose.pos);
            defaultTarget.copy(heroPose.target);
            nextPos = heroPose.pos.clone();
          }

          if (isSoftwareGl) {
            camera.position.copy(nextPos);
            controls.target.copy(target);
            controls.update();
          } else {
            camGoalPos = nextPos;
            camGoalTarget = target;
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
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        clearDynamicGroup(mainCakeGroup);
        clearDynamicGroup(sliceWedgeGroup);
        clearDynamicGroup(crownGroup);
        clearDynamicGroup(edibleWaferGroup);
        toppingAnims.forEach((a) => disposeObjectSubtree(a.group));
        toppingAnims.clear();
        activeBursts.forEach((b) => {
          sparkleGroup.remove(b.points);
          b.points.geometry.dispose();
          (b.points.material as THREE.Material).dispose();
        });
        activeBursts.length = 0;
        sparkleTex.dispose();
        if (plaqueTex) plaqueTex.dispose();
        if (loadedEdibleTex) loadedEdibleTex.dispose();
        if (placeholderEdibleTex) placeholderEdibleTex.dispose();
        frostMapsCache.forEach((entry) => disposeFrostEntry(entry));
        frostMapsCache.clear();
        activeFrostMaps = null;
        crossMapsCache.forEach((entry) => disposeCrossEntry(entry));
        crossMapsCache.clear();
        activeCrossMaps = null;
        porcelainBoardTex.dispose();
        backdropTex.dispose();
        tableTex.dispose();
        shadowTex.dispose();
        frostingMat.dispose();
        dripMat.dispose();
        creamPipingBumpTex.dispose();
        topPipingMat.dispose();
        bottomPipingMat.dispose();
        selectionRing.geometry.dispose();
        selectionRingMat.dispose();
        ribbonMat.dispose();
        cutFaceMat.dispose();
        plaqueMat.dispose();
        disposeObjectSubtree(plaqueGroup);
        brassMat.dispose();
        darkBrassMat.dispose();
        porcelainBoardMat.dispose();
        envTarget.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    useEffect(() => {
      engineRef.current?.rebuildCake();
    }, [
      config.shape,
      config.tiers,
      config.weightKg,
      config.dripPlacement,
      config.dripStyle,
      config.dripLength,
      config.dripThickness,
      config.topBorderStyle,
      config.bottomBorderStyle,
      config.sideWrap,
      config.sideWrapPlacement,
    ]);

    // Instant 0ms color changes via direct Three.js material.color.set(hex)
    useEffect(() => {
      engineRef.current?.updateColorsInstant();
    }, [
      config.frostingColorHex,
      config.accentColorHex,
      config.pipingColorHex,
      config.topPipingColorHex,
      config.bottomPipingColorHex,
    ]);

    // Finish / side-wrap / drip-style changes (cached once per surface finish + wrap)
    useEffect(() => {
      engineRef.current?.updateColorsAndFinish();
    }, [
      config.surfaceFinish,
      config.sideWrap,
      config.dripStyle,
    ]);

    // Cross-section interior maps only rebuild when sponge or filling flavor changes
    useEffect(() => {
      engineRef.current?.updateCrossSection();
    }, [
      config.spongeColorHex,
      config.fillingColorHex,
    ]);

    useEffect(() => {
      engineRef.current?.updatePlaque();
    }, [config.inscriptionText, config.inscriptionStyle, config.ediblePhotoPlacement]);

    useEffect(() => {
      engineRef.current?.updateCrownTopper();
    }, [config.crownTopper, config.candleNumber, config.tiers, config.weightKg]);

    useEffect(() => {
      engineRef.current?.updateEdiblePhoto();
    }, [config.ediblePhotoUrl, config.ediblePhotoPlacement]);

    useEffect(() => {
      engineRef.current?.syncToppings();
    }, [config.toppings]);

    useEffect(() => {
      engineRef.current?.syncSelectionRing();
    }, [config.selectedToppingId]);

    useEffect(() => {
      engineRef.current?.setSliceTarget(config.sliceOpen);
    }, [config.sliceOpen]);

    useEffect(() => {
      engineRef.current?.setSpin(autoRotate);
    }, [autoRotate]);

    if (webglLost) {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-[#F5EFE6] text-[#2C150D] p-6 text-center h-full w-full ${className}`}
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
        className={`relative w-full h-full select-none ${
          config.tapToPlaceActive
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        } ${className}`}
        aria-label="Interactive 360 degree photorealistic 3D Cake Preview"
      />
    );
  }
);
