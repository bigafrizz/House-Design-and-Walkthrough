import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Footprints, Home, Layers, Lock, Unlock } from 'lucide-react';
import { DEFAULT_CEILING_MATERIAL, resolveMaterial } from '../data/catalog';
import { useProjectStore } from '../state/useProjectStore';
import { buildAssetMesh, disposeObject3D } from '../three/proceduralAssets';
import {
  applyFloorPlanarUVs,
  disposeTextureCache,
  getProceduralMaterial,
} from '../three/proceduralTextures';
import { buildRoofGroup } from '../three/roofBuilder';
import { buildStairGroup } from '../three/stairBuilder';
import { buildWallGroup } from '../three/wallBuilder';
import type { FloorLevel, Point2D, Selection } from '../types/project';
import {
  BASEMENT_FLOOR_Y,
  computeWallJoinAdjustments,
  fitHoleInsidePolygon,
  getLevelElevation,
  getStairFootprintPolygon,
  insetPolygon,
  normalizeLevel,
  polygonCentroid,
  polygonSignedArea,
  polygonsDisjoint,
  polygonStrictlyInside,
  resolveWalkthroughCollision,
  resolveWalkthroughFloorY,
} from '../utils/geometry';
import { formatLength } from '../utils/units';

function toThreeShapePoints(polygon: Point2D[], wantCCW: boolean): THREE.Vector2[] {
  // Shape uses (wx, -wz) so rotateX(-PI/2) maps (wx, -wz, d) -> (wx, d, wz) identically to 2D!
  // Note: flipping z -> -z reverses signed area polarity relative to (x, z).
  const isCCWInShape = polygonSignedArea(polygon) < 0;
  const ordered = isCCWInShape === wantCCW ? polygon : [...polygon].reverse();
  return ordered.map((pt) => new THREE.Vector2(pt.x, -pt.z));
}

function createHorizontalSlabGeometry(
  polygon: Point2D[],
  thickness: number,
  tileScale = 1.6,
  holes: Point2D[][] = [],
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(toThreeShapePoints(polygon, true));
  for (const hole of holes) {
    if (hole.length < 3) continue;
    const path = new THREE.Path(toThreeShapePoints(hole, false));
    shape.holes.push(path);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);
  applyFloorPlanarUVs(geo, tileScale);
  return geo;
}

function createHorizontalPlaneGeometry(
  polygon: Point2D[],
  tileScale = 3.2,
  holes: Point2D[][] = [],
): THREE.ShapeGeometry {
  const shape = new THREE.Shape(toThreeShapePoints(polygon, true));
  for (const hole of holes) {
    if (hole.length < 3) continue;
    shape.holes.push(new THREE.Path(toThreeShapePoints(hole, false)));
  }
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  applyFloorPlanarUVs(geo, tileScale);
  return geo;
}

function computeSunEnvironment(
  hours: number,
  maxSpan = 30,
): {
  position: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  skyColor: THREE.Color;
} {
  // Normalized arc from 5:00 (0) to 20:00 (1)
  const clamped = Math.max(5, Math.min(20, hours));
  const t = (clamped - 5) / 15;
  const elevAngle = Math.sin(t * Math.PI); // 0 at dawn/dusk, 1 at solar noon
  const azimuth = (t - 0.5) * Math.PI * 1.15;

  const dist = Math.max(36, maxSpan * 0.72);
  const y = Math.max(4, elevAngle * dist * 0.94);
  const horiz = Math.cos(Math.asin(Math.min(0.95, y / dist))) * dist;
  const x = Math.sin(azimuth) * horiz;
  const z = Math.cos(azimuth) * horiz * 0.78;

  const goldenFactor = Math.max(0, 1 - elevAngle * 1.65);

  const skyDay = new THREE.Color('#c7dcf0');
  const skyGolden = new THREE.Color('#e8b288');
  const skyDusk = new THREE.Color('#27344a');

  const skyColor = skyDay.clone().lerp(skyGolden, goldenFactor * 0.75);
  if (elevAngle < 0.2) {
    skyColor.lerp(skyDusk, (0.2 - elevAngle) / 0.2);
  }

  const sunDay = new THREE.Color('#fff7eb');
  const sunGolden = new THREE.Color('#ffaf6b');
  const sunColor = sunDay.clone().lerp(sunGolden, goldenFactor);

  return {
    position: new THREE.Vector3(x, y, z),
    sunColor,
    sunIntensity: 0.45 + elevAngle * 1.65,
    hemiSky: skyColor.clone().lerp(new THREE.Color('#ffffff'), 0.25),
    hemiGround: new THREE.Color('#6f7460'),
    hemiIntensity: 0.42 + elevAngle * 0.48,
    skyColor,
  };
}

export const Scene3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const viewMode = useProjectStore((s) => s.viewMode);
  const levelView3D = useProjectStore((s) => s.levelView3D);
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const setViewMode = useProjectStore((s) => s.setViewMode);
  const setLevelView3D = useProjectStore((s) => s.setLevelView3D);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const [noclip, setNoclip] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [eyeHeight, setEyeHeight] = useState(1.65);
  const [walkLevel, setWalkLevel] = useState<FloorLevel>('main');
  const [walkRoofVisible, setWalkRoofVisible] = useState(true);

  // Refs synced cleanly for animation loop without recreating WebGL context
  const projectRef = useRef(project);
  const viewModeRef = useRef(viewMode);
  const noclipRef = useRef(noclip);
  const eyeHeightRef = useRef(eyeHeight);
  const walkFloorYRef = useRef(0);
  const walkLevelRef = useRef<FloorLevel>('main');
  const setSelectionRef = useRef(setSelection);

  projectRef.current = project;
  viewModeRef.current = viewMode;
  noclipRef.current = noclip;
  eyeHeightRef.current = eyeHeight;
  setSelectionRef.current = setSelection;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    worldGroup: THREE.Group;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    yaw: number;
    pitch: number;
    enteredWalk: boolean;
  } | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const dragLookRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // One-time WebGL setup & StrictMode-safe disposal
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(100, container.clientWidth);
    const height = Math.max(100, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c7dcf0');
    scene.fog = new THREE.Fog('#c7dcf0', 55, 130);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 900);
    camera.position.set(16.5, 12.5, 20.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2.5;
    controls.maxDistance = 68;
    controls.target.set(0, 1.1, 0);
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#dceeff', '#6f7460', 0.8);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff7eb', 1.85);
    sunLight.position.set(18, 26, 16);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 90;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 22;
    sunLight.shadow.camera.bottom = -22;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    // Subtle soft ambient rim fill so shadowed interior walls remain readable
    const fillLight = new THREE.DirectionalLight('#c6ddf7', 0.32);
    fillLight.position.set(-16, 10, -14);
    scene.add(fillLight);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    sceneRefs.current = {
      scene,
      camera,
      renderer,
      controls,
      worldGroup,
      sunLight,
      hemiLight,
      yaw: 0.35,
      pitch: -0.04,
      enteredWalk: false,
    };

    // Raycasting click-to-select (orbit mode)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      if (viewModeRef.current === 'walkthrough' && document.pointerLockElement !== renderer.domElement) {
        dragLookRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const refs = sceneRefs.current;
      if (!refs || viewModeRef.current !== 'walkthrough') return;

      if (document.pointerLockElement === renderer.domElement) {
        refs.yaw -= e.movementX * 0.0022;
        refs.pitch = Math.max(-1.25, Math.min(1.25, refs.pitch - e.movementY * 0.0022));
      } else if (dragLookRef.current.active) {
        const dx = e.clientX - dragLookRef.current.lastX;
        const dy = e.clientY - dragLookRef.current.lastY;
        dragLookRef.current.lastX = e.clientX;
        dragLookRef.current.lastY = e.clientY;
        refs.yaw -= dx * 0.0045;
        refs.pitch = Math.max(-1.25, Math.min(1.25, refs.pitch - dy * 0.0045));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      dragLookRef.current.active = false;
      const down = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      if (!down || viewModeRef.current === 'walkthrough') return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(worldGroup.children, true);
      for (const hit of hits) {
        const sel = hit.object.userData?.selection as Selection | undefined;
        if (sel) {
          setSelectionRef.current(sel);
          return;
        }
      }
      setSelectionRef.current(null);
    };

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    // ResizeObserver for clean container resizing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(80, Math.floor(entry.contentRect.width));
        const h = Math.max(80, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Keyboard controls for Walkthrough
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (
        viewModeRef.current === 'walkthrough' &&
        (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight')
      ) {
        e.preventDefault();
      }
      if (code === 'KeyN' && viewModeRef.current === 'walkthrough') {
        setNoclip((prev) => !prev);
      }
      keysRef.current.add(code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const moveVec = new THREE.Vector3();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const refs = sceneRefs.current;
      if (!refs) return;

      if (viewModeRef.current === 'walkthrough') {
        controls.enabled = false;
        const keys = keysRef.current;

        // Vertical eye height adjust via Q / E
        if (keys.has('KeyE')) {
          const nextH = Math.min(4.8, eyeHeightRef.current + 1.8 * dt);
          eyeHeightRef.current = nextH;
          setEyeHeight(Number(nextH.toFixed(2)));
        }
        if (keys.has('KeyQ')) {
          const nextH = Math.max(0.65, eyeHeightRef.current - 1.8 * dt);
          eyeHeightRef.current = nextH;
          setEyeHeight(Number(nextH.toFixed(2)));
        }

        euler.set(refs.pitch, refs.yaw, 0, 'YXZ');
        camera.quaternion.setFromEuler(euler);

        forward.set(-Math.sin(refs.yaw), 0, -Math.cos(refs.yaw)).normalize();
        right.set(Math.cos(refs.yaw), 0, -Math.sin(refs.yaw)).normalize();

        moveVec.set(0, 0, 0);
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveVec.add(forward);
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveVec.sub(forward);
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveVec.add(right);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveVec.sub(right);

        if (moveVec.lengthSq() > 0) {
          moveVec.normalize();
          const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.5 : 3.4;
          const nextX = camera.position.x + moveVec.x * speed * dt;
          const nextZ = camera.position.z + moveVec.z * speed * dt;

          if (noclipRef.current) {
            camera.position.x = nextX;
            camera.position.z = nextZ;
          } else {
            const p = projectRef.current;
            const curLevel: FloorLevel =
              walkFloorYRef.current < BASEMENT_FLOOR_Y * 0.5 ? 'basement' : 'main';
            const levelWalls = p.walls.filter((w) => normalizeLevel(w.level) === curLevel);
            const resolved = resolveWalkthroughCollision(
              camera.position.x,
              camera.position.z,
              nextX,
              nextZ,
              0.28,
              levelWalls,
              p.openings,
            );
            camera.position.x = resolved.x;
            camera.position.z = resolved.z;

            const elev = resolveWalkthroughFloorY(
              resolved.x,
              resolved.z,
              walkFloorYRef.current,
              p.stairs ?? [],
            );
            walkFloorYRef.current = elev.floorY;
            const nextLevel: FloorLevel =
              elev.floorY < BASEMENT_FLOOR_Y * 0.5 ? 'basement' : 'main';
            if (nextLevel !== walkLevelRef.current) {
              walkLevelRef.current = nextLevel;
              setWalkLevel(nextLevel);
            }
          }
        }
        camera.position.y = walkFloorYRef.current + eyeHeightRef.current;
      } else {
        controls.enabled = true;
        controls.update();
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      disposeObject3D(worldGroup);
      disposeTextureCache();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRefs.current = null;
    };
  }, []);

  // Transition camera cleanly when switching between Orbit and Walkthrough
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (viewMode === 'walkthrough' && !refs.enteredWalk) {
      walkFloorYRef.current = 0;
      walkLevelRef.current = 'main';
      setWalkLevel('main');
      setWalkRoofVisible(true);
      const mainRooms = projectRef.current.rooms.filter((r) => normalizeLevel(r.level) === 'main');
      const spawnRoom =
        mainRooms.find((r) => r.name.toLowerCase().includes('entry')) ??
        mainRooms.find((r) => r.name.toLowerCase().includes('living')) ??
        mainRooms[0];
      const spawn = spawnRoom ? polygonCentroid(spawnRoom.polygon) : { x: 0, z: 6 };
      refs.camera.position.set(spawn.x, eyeHeightRef.current, spawn.z);
      // Aim toward living/kitchen heart
      const lookX = -2.2;
      const lookZ = -2.5;
      refs.yaw = Math.atan2(-(lookX - spawn.x), -(lookZ - spawn.z));
      refs.pitch = -0.02;
      refs.enteredWalk = true;
    } else if (viewMode !== 'walkthrough' && refs.enteredWalk) {
      if (document.pointerLockElement === refs.renderer.domElement) {
        document.exitPointerLock();
      }
      refs.camera.position.set(16.5, 12.5, 20.5);
      refs.controls.target.set(0, levelView3D === 'basement' ? BASEMENT_FLOOR_Y + 0.9 : 1.1, 0);
      refs.controls.update();
      refs.enteredWalk = false;
    }
  }, [levelView3D, viewMode]);

  // Keep orbit focus centered vertically when toggling Basement cutaway view
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs || viewMode === 'walkthrough') return;
    refs.controls.target.y = levelView3D === 'basement' ? BASEMENT_FLOOR_Y + 0.9 : 1.1;
    refs.controls.update();
  }, [levelView3D, viewMode]);

  // Update sun angle & sky mood
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const pb = project.landscape.parcelBounds;
    const maxSpan = Math.max(pb.maxX - pb.minX, pb.maxZ - pb.minZ);
    const env = computeSunEnvironment(project.settings.sunTime, maxSpan);
    refs.sunLight.position.copy(env.position);
    refs.sunLight.color.copy(env.sunColor);
    refs.sunLight.intensity = env.sunIntensity;
    refs.hemiLight.color.copy(env.hemiSky);
    refs.hemiLight.groundColor.copy(env.hemiGround);
    refs.hemiLight.intensity = env.hemiIntensity;
    refs.scene.background = env.skyColor;
    if (refs.scene.fog instanceof THREE.Fog) {
      refs.scene.fog.color.copy(env.skyColor);
    }
  }, [project.settings.sunTime, project.landscape.parcelBounds]);

  // Rebuild synchronized 3D geometry whenever project, selection, viewMode, or levelView3D changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const { worldGroup } = refs;
    disposeObject3D(worldGroup);
    worldGroup.clear();

    const pb = project.landscape.parcelBounds;
    const parcelW = Math.max(12, pb.maxX - pb.minX);
    const parcelD = Math.max(12, pb.maxZ - pb.minZ);
    const parcelCx = (pb.minX + pb.maxX) * 0.5;
    const parcelCz = (pb.minZ + pb.maxZ) * 0.5;
    const maxSpan = Math.max(parcelW, parcelD);
    const stairs = project.stairs ?? [];

    const effectiveLevelView = viewMode === 'walkthrough' ? 'all' : levelView3D;
    const showMain = effectiveLevelView !== 'basement';
    const showBasement = effectiveLevelView !== 'main';

    refs.controls.maxDistance = Math.max(68, maxSpan * 1.85);
    if (refs.scene.fog instanceof THREE.Fog) {
      refs.scene.fog.near = Math.max(65, maxSpan * 1.35);
      refs.scene.fog.far = Math.max(190, maxSpan * 3.8);
    }
    const shadowExtent = Math.min(115, Math.max(24, maxSpan * 0.58));
    refs.sunLight.shadow.camera.left = -shadowExtent;
    refs.sunLight.shadow.camera.right = shadowExtent;
    refs.sunLight.shadow.camera.top = shadowExtent;
    refs.sunLight.shadow.camera.bottom = -shadowExtent;
    refs.sunLight.shadow.camera.far = Math.max(120, maxSpan * 2.6);
    refs.sunLight.shadow.camera.updateProjectionMatrix();

    const parcelPoly: Point2D[] = [
      { x: pb.minX, z: pb.minZ },
      { x: pb.maxX, z: pb.minZ },
      { x: pb.maxX, z: pb.maxZ },
      { x: pb.minX, z: pb.maxZ },
    ];

    // 1. Ground terrain plane, extended horizon apron (with cutouts for basement/stairs), hardscapes & foliage
    if (showMain) {
      const groundHoles: Point2D[][] = [];
      if (showBasement) {
        for (const r of project.rooms) {
          if (normalizeLevel(r.level) !== 'basement' || r.polygon.length < 3) continue;
          const hole = insetPolygon(r.polygon, 0.04);
          if (
            polygonStrictlyInside(hole, parcelPoly, 0.05) &&
            groundHoles.every((h) => polygonsDisjoint(hole, h, 0.02))
          ) {
            groundHoles.push(hole);
          }
        }
        for (const st of stairs) {
          const hole = getStairFootprintPolygon(st, 0.03);
          if (
            polygonStrictlyInside(hole, parcelPoly, 0.05) &&
            groundHoles.every((h) => polygonsDisjoint(hole, h, 0.02))
          ) {
            groundHoles.push(hole);
          }
        }
      }

      const groundMatDef = resolveMaterial(project, project.landscape.terrain.groundMaterialId);
      const groundMat = getProceduralMaterial(groundMatDef, false);
      const groundGeo = createHorizontalPlaneGeometry(parcelPoly, 3.2, groundHoles);
      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.position.set(0, -0.14, 0);
      groundMesh.receiveShadow = true;
      worldGroup.add(groundMesh);

      // Extended horizon apron with parcel cut out so nothing slices through basement/stairwell
      const apronHalf = Math.max(280, maxSpan * 4) * 0.5;
      const apronOuterPoly: Point2D[] = [
        { x: parcelCx - apronHalf, z: parcelCz - apronHalf },
        { x: parcelCx + apronHalf, z: parcelCz - apronHalf },
        { x: parcelCx + apronHalf, z: parcelCz + apronHalf },
        { x: parcelCx - apronHalf, z: parcelCz + apronHalf },
      ];
      const apronGeo = createHorizontalPlaneGeometry(apronOuterPoly, 12, [parcelPoly]);
      const apronMat = new THREE.MeshStandardMaterial({
        color: '#5f734a',
        roughness: 1,
        metalness: 0,
      });
      const apron = new THREE.Mesh(apronGeo, apronMat);
      apron.position.set(0, -0.16, 0);
      worldGroup.add(apron);

      // Parcel boundary edge frame
      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(parcelW, 0.02, parcelD));
      const borderLine = new THREE.LineSegments(
        borderGeo,
        new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.45 }),
      );
      borderLine.position.set(parcelCx, -0.13, parcelCz);
      worldGroup.add(borderLine);

      // Hardscape slabs (bottom -0.14, thickness 0.10 -> top -0.04)
      for (const hs of project.landscape.hardscapes) {
        if (hs.polygon.length < 3) continue;
        const matDef = resolveMaterial(project, hs.materialId);
        const isSel = selection?.kind === 'hardscape' && selection.id === hs.id;
        const mat = getProceduralMaterial(matDef, isSel);
        const geo = createHorizontalSlabGeometry(hs.polygon, 0.1, matDef.textureScale ?? 1.6);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = -0.14;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        mesh.userData = { selection: { kind: 'hardscape', id: hs.id } };
        worldGroup.add(mesh);
      }

      // Foliage & outbuildings
      for (const item of project.landscape.foliage) {
        const isSel = selection?.kind === 'foliage' && selection.id === item.id;
        worldGroup.add(buildAssetMesh(item, 'foliage', isSel));
      }
    } else {
      // Faint reference wireframe of main-floor walls at y = 0 when in Basement cutaway view
      const refPts: THREE.Vector3[] = [];
      for (const w of project.walls) {
        if (normalizeLevel(w.level) !== 'main') continue;
        refPts.push(new THREE.Vector3(w.start.x, 0, w.start.z));
        refPts.push(new THREE.Vector3(w.end.x, 0, w.end.z));
      }
      if (refPts.length > 0) {
        const refGeo = new THREE.BufferGeometry().setFromPoints(refPts);
        const refLines = new THREE.LineSegments(
          refGeo,
          new THREE.LineBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.28 }),
        );
        worldGroup.add(refLines);
      }
    }

    // 2. Room floor slabs (main top at y = 0.0 with stairwell cutouts; basement top at BASEMENT_FLOOR_Y)
    const showCeilings = project.settings.showCeilings || viewMode === 'walkthrough';
    const ceilHeight =
      project.walls.find((w) => normalizeLevel(w.level) === 'main')?.height ?? 2.7432;
    const ceilMat = getProceduralMaterial(DEFAULT_CEILING_MATERIAL, false);

    for (const room of project.rooms) {
      if (room.polygon.length < 3) continue;
      const roomLevel = normalizeLevel(room.level);
      if (roomLevel === 'main' && !showMain) continue;
      if (roomLevel === 'basement' && !showBasement) continue;

      const floorMatDef = resolveMaterial(project, room.floorMaterialId);
      const isSel = selection?.kind === 'room' && selection.id === room.id;
      const floorMat = getProceduralMaterial(floorMatDef, isSel);

      const stairHoles: Point2D[][] = [];
      if (roomLevel === 'main') {
        for (const st of stairs) {
          const fitted = fitHoleInsidePolygon(
            getStairFootprintPolygon(st, 0.02),
            room.polygon,
            0.02,
          );
          if (fitted && stairHoles.every((h) => polygonsDisjoint(fitted, h, 0.02))) {
            stairHoles.push(fitted);
          }
        }
      }

      const slabGeo = createHorizontalSlabGeometry(
        room.polygon,
        0.14,
        floorMatDef.textureScale ?? 1.6,
        stairHoles,
      );
      const slabMesh = new THREE.Mesh(slabGeo, floorMat);
      slabMesh.position.y = getLevelElevation(roomLevel) - 0.14 + (room.elevation ?? 0);
      slabMesh.receiveShadow = true;
      slabMesh.userData = { selection: { kind: 'room', id: room.id } };
      worldGroup.add(slabMesh);

      if (roomLevel === 'main' && showCeilings) {
        const ceilGeo = createHorizontalSlabGeometry(room.polygon, 0.08, 2.0);
        const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
        ceilMesh.position.y = ceilHeight + (room.elevation ?? 0);
        ceilMesh.castShadow = true;
        ceilMesh.receiveShadow = true;
        worldGroup.add(ceilMesh);
      }
    }

    // 3. Walls + parametric openings (joins isolated per level)
    const joinAdjustments = computeWallJoinAdjustments(project.walls);
    const selectedOpeningId = selection?.kind === 'opening' ? selection.id : null;

    for (const wall of project.walls) {
      const wallLevel = normalizeLevel(wall.level);
      if (wallLevel === 'main' && !showMain) continue;
      if (wallLevel === 'basement' && !showBasement) continue;

      const wallOpenings = project.openings.filter((o) => o.wallId === wall.id);
      const isWallSel = selection?.kind === 'wall' && selection.id === wall.id;
      const wallGroup = buildWallGroup(
        wall,
        wallOpenings,
        project,
        joinAdjustments[wall.id],
        isWallSel,
        selectedOpeningId,
      );
      worldGroup.add(wallGroup);
    }

    // 3b. House roof (shown automatically in Walkthrough via walkRoofVisible, toggleable in Orbit)
    const showRoof =
      (project.roof?.style ?? 'hip') !== 'none' &&
      (viewMode === 'walkthrough' ? walkRoofVisible : Boolean(project.settings.showRoof));
    if (showMain && showRoof) {
      const roofGroup = buildRoofGroup(project);
      if (roofGroup) worldGroup.add(roofGroup);
    }

    // 4. Staircases connecting Main Floor ↔ Basement
    for (const stair of stairs) {
      const isSel = selection?.kind === 'stair' && selection.id === stair.id;
      worldGroup.add(buildStairGroup(stair, isSel));
    }

    // 5. Decor filtered by visible level(s)
    for (const item of project.decor) {
      const itemLevel = normalizeLevel(item.level);
      if (itemLevel === 'main' && !showMain) continue;
      if (itemLevel === 'basement' && !showBasement) continue;
      const isSel = selection?.kind === 'decor' && selection.id === item.id;
      worldGroup.add(buildAssetMesh(item, 'decor', isSel));
    }

    // 6. Warm interior basement fill lighting (up to 4 rooms) so downstairs stays bright
    if (showBasement) {
      const basementRooms = project.rooms.filter((r) => normalizeLevel(r.level) === 'basement');
      for (const room of basementRooms.slice(0, 4)) {
        const c = polygonCentroid(room.polygon);
        const ptLight = new THREE.PointLight('#fff4e4', 1.35, 16, 1.4);
        ptLight.position.set(c.x, BASEMENT_FLOOR_Y + 2.25, c.z);
        worldGroup.add(ptLight);
      }
    }
  }, [levelView3D, project, selection, viewMode, walkRoofVisible]);

  const togglePointerLock = () => {
    const canvas = sceneRefs.current?.renderer.domElement;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    } else {
      canvas.requestPointerLock?.();
    }
  };

  const hasBasement =
    project.rooms.some((r) => normalizeLevel(r.level) === 'basement') ||
    project.walls.some((w) => normalizeLevel(w.level) === 'basement') ||
    (project.stairs?.length ?? 0) > 0;

  const teleportWalkLevel = (target: FloorLevel) => {
    const refs = sceneRefs.current;
    if (!refs) return;
    const roomsOnTarget = project.rooms.filter((r) => normalizeLevel(r.level) === target);
    const preferred =
      target === 'main'
        ? (roomsOnTarget.find((r) => r.name.toLowerCase().includes('entry')) ??
          roomsOnTarget.find((r) => r.name.toLowerCase().includes('living')) ??
          roomsOnTarget[0])
        : roomsOnTarget[0];
    const stairFallback = project.stairs?.[0]?.position;
    const dest = preferred ? polygonCentroid(preferred.polygon) : stairFallback ?? { x: 0, z: 0 };
    const nextFloorY = getLevelElevation(target);
    walkFloorYRef.current = nextFloorY;
    walkLevelRef.current = target;
    setWalkLevel(target);
    refs.camera.position.set(dest.x, nextFloorY + eyeHeightRef.current, dest.z);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1b2430]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left subtle Orbit controls overlay */}
      {viewMode !== 'walkthrough' && (
        <div className="pointer-events-auto absolute left-3 top-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-studio-border/80 bg-studio-bar/85 px-2.5 py-1.5 text-[11px] text-studio-muted shadow-lg backdrop-blur-sm">
          <span className="hidden sm:inline">Drag: Orbit</span>
          <span className="hidden text-studio-border sm:inline">·</span>
          <span className="hidden sm:inline">Right-drag: Pan</span>
          <span className="hidden text-studio-border sm:inline">·</span>
          <span>Click: Select</span>
          <div className="mx-1 h-3.5 w-px bg-studio-border" />
          <div className="flex items-center gap-0.5 rounded bg-studio-panel p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'main', label: 'Main' },
                { id: 'basement', label: 'Basement' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLevelView3D(opt.id)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  levelView3D === opt.id
                    ? 'bg-blueprint-500 text-white'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="mx-0.5 h-3.5 w-px bg-studio-border" />
          <button
            type="button"
            onClick={() => updateSettings({ showCeilings: !project.settings.showCeilings })}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              project.settings.showCeilings
                ? 'bg-blueprint-500/20 text-blueprint-400'
                : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
            }`}
          >
            <Layers className="h-3 w-3" />
            Ceilings
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ showRoof: !project.settings.showRoof })}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              project.settings.showRoof
                ? 'bg-blueprint-500/20 text-blueprint-400'
                : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
            }`}
          >
            <Home className="h-3 w-3" />
            Roof
          </button>
        </div>
      )}

      {/* Walkthrough HUD */}
      {viewMode === 'walkthrough' && (
        <div className="pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl border border-studio-border/90 bg-studio-bar/92 px-3.5 py-2 text-xs text-studio-text shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-blueprint-400">
            <Footprints className="h-4 w-4" />
            <span className="font-semibold">Walkthrough</span>
          </div>
          {hasBasement && (
            <>
              <div className="h-4 w-px bg-studio-border" />
              <div className="flex items-center gap-0.5 rounded-md bg-studio-card p-0.5">
                {(['main', 'basement'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => teleportWalkLevel(lvl)}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold capitalize transition-colors ${
                      walkLevel === lvl
                        ? 'bg-blueprint-500 text-white'
                        : 'text-studio-muted hover:text-studio-text'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="h-4 w-px bg-studio-border" />
          <span className="text-[11px] text-studio-muted">
            WASD/Arrows move · Drag look · Q/E height ({formatLength(eyeHeight, project.units)})
          </span>
          <div className="h-4 w-px bg-studio-border" />
          <button
            type="button"
            onClick={() => setNoclip((v) => !v)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              noclip
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-studio-card text-studio-muted hover:text-studio-text'
            }`}
          >
            {noclip ? 'Noclip: On' : 'Collision: On'}
          </button>
          {(project.roof?.style ?? 'hip') !== 'none' && (
            <button
              type="button"
              onClick={() => setWalkRoofVisible((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                walkRoofVisible
                  ? 'bg-blueprint-500/20 text-blueprint-400'
                  : 'bg-studio-card text-studio-muted hover:text-studio-text'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              {walkRoofVisible ? 'Roof: On' : 'Roof: Off'}
            </button>
          )}
          <button
            type="button"
            onClick={togglePointerLock}
            className="flex items-center gap-1 rounded-md bg-studio-card px-2 py-1 text-[11px] font-medium text-studio-text hover:bg-studio-hover"
          >
            {pointerLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {pointerLocked ? 'Release Mouse' : 'Lock Pointer'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className="rounded-md bg-blueprint-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blueprint-600"
          >
            Exit
          </button>
        </div>
      )}
    </div>
  );
};
