import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BUILTIN_MATERIALS,
  DECOR_CATALOG,
  FOLIAGE_CATALOG,
  HARDSCAPE_PRESETS,
  ROOF_PRESETS,
  findSurfaceElevationAt,
  getAssetMeta,
  resolveMaterial,
} from '../src/data/catalog';
import { createBlankProject, createSampleProject } from '../src/data/samplePlan';
import {
  BASEMENT_FLOOR_Y,
  BASEMENT_WALL_HEIGHT,
  clampOpeningToWall,
  computeMainRoofBounds,
  computeWallJoinAdjustments,
  fitHoleInsidePolygon,
  getLevelElevation,
  getStairFootprintPolygon,
  getWallCursorSide,
  insetPolygon,
  normalizeLevel,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  resolveWalkthroughCollision,
  resolveWalkthroughFloorY,
  splitWallSegments,
  wallAngle,
  wallLength,
} from '../src/utils/geometry';
import { DEFAULT_ROOF_CONFIG, validateAndNormalizeProject } from '../src/utils/projectIO';
import {
  LOT_SIZE_PRESETS,
  MAX_PARCEL_AREA_SQM,
  formatArea,
  formatLength,
  formatLotAcresShort,
  formatLotArea,
  formatShortLength,
  formatSunTime,
  fromDisplayValue,
  ft,
  getGridPresets,
  inches,
  toDisplayValue,
} from '../src/utils/units';

describe('units', () => {
  it('converts and formats imperial and metric lengths accurately', () => {
    assert.equal(formatLength(ft(14.5), 'imperial'), `14' 6"`);
    assert.equal(formatLength(inches(6), 'imperial'), `6"`);
    assert.equal(formatLength(4.42, 'metric'), '4.42 m');
    assert.equal(formatLength(0.45, 'metric'), '45 cm');
    assert.equal(formatShortLength(inches(18), 'imperial'), `18"`);
    assert.equal(formatShortLength(ft(10), 'imperial'), `10'`);
    assert.equal(formatArea(30.1, 'metric'), '30.1 m²');
    assert.equal(formatArea(ft(10) * ft(10), 'imperial'), '100 sq ft');
  });

  it('round-trips display numeric inputs cleanly', () => {
    const m = ft(12.25);
    const imp = toDisplayValue(m, 'imperial');
    assert.equal(imp, 12.25);
    assert.ok(Math.abs(fromDisplayValue(imp, 'imperial') - m) < 1e-3);

    const met = toDisplayValue(3.45, 'metric');
    assert.equal(met, 3.45);
    assert.ok(Math.abs(fromDisplayValue(met, 'metric') - 3.45) < 1e-3);
  });

  it('returns correct grid presets and sun clock labels', () => {
    const impPresets = getGridPresets('imperial');
    assert.equal(impPresets.length, 2);
    assert.equal(impPresets[0].label, '6"');
    assert.equal(impPresets[1].label, '12"');

    const metPresets = getGridPresets('metric');
    assert.equal(metPresets[0].label, '25 cm');
    assert.equal(metPresets[1].label, '50 cm');

    assert.equal(formatSunTime(10.5), '10:30 AM');
    assert.equal(formatSunTime(12), '12:00 PM');
    assert.equal(formatSunTime(18.25), '6:15 PM');
  });

  it('formats lot areas and enforces 5-acre preset bounds', () => {
    assert.equal(LOT_SIZE_PRESETS.length, 6);
    const maxPreset = LOT_SIZE_PRESETS[LOT_SIZE_PRESETS.length - 1];
    assert.equal(maxPreset.label, '5 ac (Max)');
    assert.ok(maxPreset.widthMeters * maxPreset.depthMeters <= MAX_PARCEL_AREA_SQM + 1);
    for (const preset of LOT_SIZE_PRESETS) {
      assert.ok(preset.widthMeters > 0 && preset.depthMeters > 0);
      assert.ok(preset.widthMeters * preset.depthMeters <= MAX_PARCEL_AREA_SQM + 1);
    }

    assert.equal(formatLotAcresShort(4046.8564224, 'imperial'), '1.00 ac');
    assert.equal(formatLotAcresShort(10000, 'metric'), '1.00 ha');
    assert.match(formatLotArea(4046.8564224, 'imperial'), /^1\.00 ac \(43,560 sq ft\)$/);
    assert.match(formatLotArea(10000, 'metric'), /^1\.00 ha \(10,000 m²\)$/);
    assert.equal(formatLotArea(250, 'imperial'), '2,691 sq ft');
  });
});

describe('geometry', () => {
  it('splits walls with door and window into non-overlapping solid segments', () => {
    const res = splitWallSegments(10, 2.7, [
      {
        id: 'd1',
        wallId: 'w1',
        type: 'door',
        offset: 2.5,
        width: 1.0,
        height: 2.1,
        sillHeight: 0,
      },
      {
        id: 'win1',
        wallId: 'w1',
        type: 'window',
        offset: 7.0,
        width: 1.6,
        height: 1.2,
        sillHeight: 0.9,
      },
    ]);

    assert.equal(res.resolvedOpenings.length, 2);
    // Pillars: [0..2.0], [3.0..6.2], [7.8..10.0]
    assert.equal(res.pillars.length, 3);
    assert.ok(Math.abs(res.pillars[0].uEnd - 2.0) < 1e-6);
    assert.ok(Math.abs(res.pillars[1].uStart - 3.0) < 1e-6);
    assert.ok(Math.abs(res.pillars[1].uEnd - 6.2) < 1e-6);
    assert.ok(Math.abs(res.pillars[2].uStart - 7.8) < 1e-6);
    // No spandrel under door (sillHeight === 0), 1 spandrel under window
    assert.equal(res.spandrels.length, 1);
    assert.ok(Math.abs(res.spandrels[0].yTop - 0.9) < 1e-6);
    // 2 headers above door & window
    assert.equal(res.headers.length, 2);
    assert.ok(Math.abs(res.headers[0].yBottom - 2.1) < 1e-6);
    assert.ok(Math.abs(res.headers[1].yBottom - 2.1) < 1e-6);
  });

  it('prevents overlapping openings from producing inverted segments', () => {
    const res = splitWallSegments(6, 2.7, [
      { id: 'a', wallId: 'w', type: 'door', offset: 2.0, width: 1.5, height: 2.1, sillHeight: 0 },
      { id: 'b', wallId: 'w', type: 'window', offset: 2.2, width: 1.5, height: 1.2, sillHeight: 0.9 },
    ]);
    for (const seg of [...res.pillars, ...res.headers, ...res.spandrels]) {
      assert.ok(seg.uEnd > seg.uStart);
      assert.ok(seg.yTop > seg.yBottom);
    }
    assert.ok(res.resolvedOpenings[1].uStart >= res.resolvedOpenings[0].uEnd);
  });

  it('computes deterministic butt-joint corner adjustments for L-corners and T-junctions', () => {
    const project = createSampleProject();
    const adj = computeWallJoinAdjustments(project.walls);
    // Exterior corners: wall-north (index 0) extends by half thickness of east/west walls
    assert.ok(adj['wall-north'].extendStart > 0);
    assert.ok(adj['wall-north'].extendEnd > 0);
    // Interior spine T-junction meets exterior north & south walls and trims inward
    assert.ok(adj['wall-spine'].extendStart < 0);
    assert.ok(adj['wall-spine'].extendEnd < 0);
  });

  it('computes polygon area, centroid, and point-in-polygon accurately', () => {
    const rect = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 3 },
      { x: 0, z: 3 },
    ];
    assert.ok(Math.abs(polygonArea(rect) - 12) < 1e-6);
    const c = polygonCentroid(rect);
    assert.ok(Math.abs(c.x - 2) < 1e-6);
    assert.ok(Math.abs(c.z - 1.5) < 1e-6);
    assert.equal(pointInPolygon({ x: 2, z: 1.5 }, rect), true);
    assert.equal(pointInPolygon({ x: 5, z: 1.5 }, rect), false);
  });

  it('blocks walkthrough through solid walls while permitting doorway passage', () => {
    const wall = {
      id: 'w',
      start: { x: -4, z: 0 },
      end: { x: 4, z: 0 },
      thickness: 0.16,
      height: 2.7,
      interiorPaintId: 'paint-alabaster',
      exteriorPaintId: 'paint-swiss-coffee',
      trimId: 'paint-crisp-white',
    };
    const door = {
      id: 'd',
      wallId: 'w',
      type: 'door' as const,
      offset: 4, // x = 0
      width: 1.0,
      height: 2.1,
      sillHeight: 0,
    };

    // Walking straight into solid wall at x = -2 should be pushed back to z > 0.3
    const blocked = resolveWalkthroughCollision(-2, 0.6, -2, 0.1, 0.28, [wall], [door]);
    assert.ok(blocked.z >= 0.35, `Expected blocked z >= 0.35, got ${blocked.z}`);

    // Walking through doorway center at x = 0 passes cleanly to z = -0.5
    const passed = resolveWalkthroughCollision(0, 0.5, 0, -0.5, 0.28, [wall], [door]);
    assert.ok(Math.abs(passed.z - -0.5) < 1e-4, `Expected unobstructed passage, got z=${passed.z}`);

    // Closed garage door blocks walkthrough passage; open garage door allows passage
    const garageClosed = {
      ...door,
      id: 'g-closed',
      width: 2.74,
      doorStyle: 'garage' as const,
      doorOpen: false,
    };
    const blockedGarage = resolveWalkthroughCollision(0, 0.6, 0, 0.1, 0.28, [wall], [garageClosed]);
    assert.ok(blockedGarage.z >= 0.35, `Expected closed garage door to block, got z=${blockedGarage.z}`);

    const garageOpen = { ...garageClosed, id: 'g-open', doorOpen: true };
    const passedGarage = resolveWalkthroughCollision(0, 0.5, 0, -0.5, 0.28, [wall], [garageOpen]);
    assert.ok(Math.abs(passedGarage.z - -0.5) < 1e-4, `Expected open garage door to pass, got z=${passedGarage.z}`);

    // Sliding glass door permits passage
    const slidingDoor = { ...door, id: 'slide', width: 1.83, doorStyle: 'sliding' as const };
    const passedSlide = resolveWalkthroughCollision(0, 0.5, 0, -0.5, 0.28, [wall], [slidingDoor]);
    assert.ok(Math.abs(passedSlide.z - -0.5) < 1e-4, `Expected sliding door to pass, got z=${passedSlide.z}`);
  });

  it('clamps opening offsets inside wall bounds', () => {
    const offset = clampOpeningToWall(0.0, 1.0, 4.0, 0.08);
    assert.ok(Math.abs(offset - 0.58) < 1e-6);
  });

  it('determines in/out door swing side accurately from cursor position on walls', () => {
    // Horizontal West -> East wall: normal (+Z = South) is 'in', (-Z = North) is 'out'
    const horiz = { start: { x: -4, z: 0 }, end: { x: 4, z: 0 } };
    assert.equal(getWallCursorSide({ x: 0, z: 1 }, horiz), 'in');
    assert.equal(getWallCursorSide({ x: 0, z: -1 }, horiz), 'out');

    // Reversed East -> West wall flips local +Z to North
    const horizRev = { start: { x: 4, z: 0 }, end: { x: -4, z: 0 } };
    assert.equal(getWallCursorSide({ x: 0, z: -1 }, horizRev), 'in');
    assert.equal(getWallCursorSide({ x: 0, z: 1 }, horizRev), 'out');

    // Vertical North -> South wall: normal (-X = West) is 'in', (+X = East) is 'out'
    const vert = { start: { x: 0, z: -4 }, end: { x: 0, z: 4 } };
    assert.equal(getWallCursorSide({ x: -1, z: 0 }, vert), 'in');
    assert.equal(getWallCursorSide({ x: 1, z: 0 }, vert), 'out');
  });

  it('isolates wall join adjustments between main and basement levels', () => {
    assert.equal(BASEMENT_FLOOR_Y, -2.7432);
    assert.equal(BASEMENT_WALL_HEIGHT, 2.6032);
    assert.equal(normalizeLevel(undefined), 'main');
    assert.equal(normalizeLevel('main'), 'main');
    assert.equal(normalizeLevel('basement'), 'basement');
    assert.equal(getLevelElevation(undefined), 0);
    assert.equal(getLevelElevation('basement'), BASEMENT_FLOOR_Y);

    const makeWall = (
      id: string,
      start: { x: number; z: number },
      end: { x: number; z: number },
      level: 'main' | 'basement',
    ) => ({
      id,
      start,
      end,
      thickness: 0.2,
      height: level === 'basement' ? BASEMENT_WALL_HEIGHT : 2.7432,
      interiorPaintId: 'paint-alabaster',
      exteriorPaintId: 'paint-swiss-coffee',
      trimId: 'paint-crisp-white',
      level,
    });

    // Coincident corner across different levels should NOT adjust each other
    const adjCross = computeWallJoinAdjustments([
      makeWall('m1', { x: 0, z: 0 }, { x: 4, z: 0 }, 'main'),
      makeWall('b1', { x: 0, z: 0 }, { x: 0, z: 4 }, 'basement'),
    ]);
    assert.ok(Math.abs(adjCross.m1.extendStart) < 1e-9);
    assert.ok(Math.abs(adjCross.b1.extendStart) < 1e-9);

    // Same-level corner SHOULD adjust cleanly
    const adjSame = computeWallJoinAdjustments([
      makeWall('b1', { x: 0, z: 0 }, { x: 4, z: 0 }, 'basement'),
      makeWall('b2', { x: 0, z: 0 }, { x: 0, z: 4 }, 'basement'),
    ]);
    assert.ok(adjSame.b1.extendStart > 0 || adjSame.b2.extendStart !== 0);
  });

  it('computes stair footprints, inset cutouts, and walkthrough floor transitions', () => {
    const stair = {
      id: 'st-test',
      position: { x: 0, z: 0 },
      width: 1.0,
      length: 3.0,
      rotationY: 0,
      railings: 'both' as const,
      topGuardrail: true,
    };

    const footprint = getStairFootprintPolygon(stair);
    assert.equal(footprint.length, 4);
    assert.ok(Math.abs(polygonArea(footprint) - 3.0) < 1e-5);

    const roomOuter = [
      { x: -3, z: -3 },
      { x: 3, z: -3 },
      { x: 3, z: 3 },
      { x: -3, z: 3 },
    ];
    const inset = insetPolygon(roomOuter, 0.25);
    assert.ok(Math.abs(polygonArea(inset) - 5.5 * 5.5) < 1e-4);
    assert.ok(fitHoleInsidePolygon(footprint, roomOuter) !== null);

    // Smaller than the hole even after the maximum 0.2m progressive inset
    const tightOuter = [
      { x: -0.25, z: -1.0 },
      { x: 0.25, z: -1.0 },
      { x: 0.25, z: 1.0 },
      { x: -0.25, z: 1.0 },
    ];
    assert.equal(fitHoleInsidePolygon(footprint, tightOuter), null);

    // Descending from top entry (-L/2 = -1.5) -> midpoint (0) -> bottom (+L/2 = +1.5)
    const atTop = resolveWalkthroughFloorY(0, -1.5, 0, [stair]);
    assert.equal(atTop.onStairId, 'st-test');
    assert.ok(Math.abs(atTop.floorY - 0) < 1e-5);

    // Walking straight into the bottom opening from main floor (y = 0) must NOT drop through
    const atDeepFromMain = resolveWalkthroughFloorY(0, 1.4, 0, [stair]);
    assert.equal(atDeepFromMain.onStairId, null);
    assert.equal(atDeepFromMain.floorY, 0);

    // Smooth descent along the stairs
    const mid = resolveWalkthroughFloorY(0, 0, -0.9, [stair]);
    assert.equal(mid.onStairId, 'st-test');
    assert.ok(Math.abs(mid.floorY - BASEMENT_FLOOR_Y * 0.5) < 1e-5);

    const bottom = resolveWalkthroughFloorY(0, 1.5, BASEMENT_FLOOR_Y * 0.85, [stair]);
    assert.equal(bottom.onStairId, 'st-test');
    assert.ok(Math.abs(bottom.floorY - BASEMENT_FLOOR_Y) < 1e-5);

    // Leaving stair on basement side stays on basement floor
    const inBasement = resolveWalkthroughFloorY(0, 3.0, BASEMENT_FLOOR_Y, [stair]);
    assert.equal(inBasement.onStairId, null);
    assert.equal(inBasement.floorY, BASEMENT_FLOOR_Y);
  });
});

describe('samplePlan and projectIO', () => {
  it('includes bathroom and storage fixtures in the decor catalog', () => {
    const expectedIds = [
      'bath-toilet',
      'bath-vanity',
      'bath-double-vanity',
      'bath-tub',
      'bath-shower',
      'storage-bookshelf',
      'storage-wardrobe',
      'storage-console',
    ];
    for (const id of expectedIds) {
      assert.ok(
        DECOR_CATALOG.some((item) => item.id === id),
        `Missing catalog item ${id}`,
      );
      const meta = getAssetMeta(id);
      assert.ok(meta, `getAssetMeta failed for ${id}`);
      assert.ok(meta.roomGroup === 'bath' || meta.roomGroup === 'storage');
    }
  });

  it('includes kitchen cabinets, appliances, and countertop accessories with surface snapping', () => {
    const kitchenIds = [
      'kitchen-island',
      'kitchen-cab-stack',
      'kitchen-cab-lower',
      'kitchen-cab-upper',
      'kitchen-cab-sink',
      'kitchen-fridge',
      'kitchen-range',
      'kitchen-dishwasher',
      'kitchen-microwave',
      'kitchen-knife-block',
      'kitchen-coffee-maker',
    ];
    for (const id of kitchenIds) {
      assert.ok(
        DECOR_CATALOG.some((item) => item.id === id),
        `Missing kitchen catalog item ${id}`,
      );
      const meta = getAssetMeta(id);
      assert.ok(meta, `getAssetMeta failed for ${id}`);
      assert.equal(meta.roomGroup, 'kitchen', `${id} should have roomGroup 'kitchen'`);
    }

    const items = [
      {
        id: 'cab1',
        assetId: 'kitchen-cab-lower',
        position: { x: 0, y: 0, z: 0 },
        rotationY: 0,
        scale: 1,
        snapTarget: 'floor' as const,
      },
      {
        id: 'cab-rot',
        assetId: 'kitchen-cab-lower',
        position: { x: 5, y: 0, z: 0 },
        rotationY: Math.PI / 2,
        scale: 1,
        snapTarget: 'floor' as const,
      },
      {
        id: 'isl1',
        assetId: 'kitchen-island',
        position: { x: 0, y: 0, z: 4 },
        rotationY: 0,
        scale: 1,
        snapTarget: 'floor' as const,
      },
    ];
    assert.equal(findSurfaceElevationAt(0, 0, items), 0.91);
    assert.equal(findSurfaceElevationAt(0, 0, items, 'cab1'), null);
    // Rotated cabinet (depth 0.62 along X, width 1.22 along Z)
    assert.equal(findSurfaceElevationAt(5, 0.5, items), 0.91);
    assert.equal(findSurfaceElevationAt(5.5, 0, items), null);
    assert.equal(findSurfaceElevationAt(0, 4, items), 0.923);
    assert.equal(findSurfaceElevationAt(20, 20, items), null);
  });

  it('includes workshop/garage decor, outbuildings, grills, water/gardens, and new hardscapes', () => {
    const newDecor: Array<[string, string]> = [
      ['living-tv-console', 'living'],
      ['living-fireplace', 'living'],
      ['bed-dresser', 'bedroom'],
      ['shop-workbench', 'workshop'],
      ['shop-tool-chest', 'workshop'],
      ['shop-rack', 'workshop'],
      ['shop-table-saw', 'workshop'],
      ['garage-car', 'workshop'],
      ['garden-potting-bench', 'workshop'],
    ];
    for (const [id, group] of newDecor) {
      assert.ok(DECOR_CATALOG.some((i) => i.id === id), `Missing decor ${id}`);
      const meta = getAssetMeta(id);
      assert.ok(meta, `getAssetMeta failed for ${id}`);
      assert.equal(meta.roomGroup, group, `${id} should have roomGroup ${group}`);
    }

    const newLandscape: Array<[string, string]> = [
      ['out-garage', 'structures'],
      ['out-shed', 'structures'],
      ['out-greenhouse', 'structures'],
      ['out-pergola', 'structures'],
      ['out-porch', 'structures'],
      ['outdoor-gas-grill', 'grills'],
      ['outdoor-offset-smoker', 'grills'],
      ['outdoor-kamado', 'grills'],
      ['outdoor-picnic-table', 'grills'],
      ['outdoor-firepit', 'grills'],
      ['water-pond', 'water-garden'],
      ['water-stream', 'water-garden'],
      ['rock-boulders', 'water-garden'],
      ['garden-raised-bed', 'water-garden'],
      ['garden-flower-bed', 'water-garden'],
      ['tree-pine', 'plants'],
    ];
    for (const [id, group] of newLandscape) {
      assert.ok(FOLIAGE_CATALOG.some((i) => i.id === id), `Missing landscape item ${id}`);
      const meta = getAssetMeta(id);
      assert.ok(meta, `getAssetMeta failed for ${id}`);
      assert.equal(meta.landscapeGroup, group, `${id} should have landscapeGroup ${group}`);
    }

    assert.ok(HARDSCAPE_PRESETS.some((p) => p.id === 'hardscape-water'));
    assert.ok(HARDSCAPE_PRESETS.some((p) => p.id === 'hardscape-mulch'));
  });

  it("includes 7' closet shelf & rod and utility/mechanical items with level-filtered surface snapping", () => {
    const shelfMeta = getAssetMeta('storage-closet-shelf');
    assert.ok(shelfMeta, 'Missing storage-closet-shelf');
    assert.equal(shelfMeta.roomGroup, 'storage');
    assert.equal(shelfMeta.defaultSnapTarget, 'wall');
    assert.ok(Math.abs((shelfMeta.defaultElevationY ?? 0) - ft(7)) < 1e-4);

    const utilityIds = [
      'util-water-heater',
      'util-washer-dryer',
      'util-washer-dryer-stack',
      'util-furnace',
      'util-ac-condenser',
      'util-garden-hose',
      'util-utility-sink',
      'util-electrical-panel',
    ];
    for (const id of utilityIds) {
      assert.ok(DECOR_CATALOG.some((i) => i.id === id), `Missing utility ${id}`);
      const meta = getAssetMeta(id);
      assert.ok(meta, `getAssetMeta failed for ${id}`);
      assert.equal(meta.roomGroup, 'utility', `${id} should have roomGroup 'utility'`);
    }

    const levelItems = [
      {
        id: 'wd-bsmt',
        assetId: 'util-washer-dryer',
        position: { x: 2, y: 0, z: 2 },
        rotationY: 0,
        scale: 1,
        snapTarget: 'floor' as const,
        level: 'basement' as const,
      },
    ];
    assert.equal(findSurfaceElevationAt(2, 2, levelItems, undefined, 'basement'), 0.98);
    assert.equal(findSurfaceElevationAt(2, 2, levelItems, undefined, 'main'), null);
  });

  it('generates a fully valid sample project with clockwise walls and partial basement', () => {
    const project = createSampleProject();
    const valid = validateAndNormalizeProject(JSON.parse(JSON.stringify(project)));
    assert.equal(valid.ok, true);

    // Check Main Floor interior area === 42' x 30' = 1,260 sq ft
    const mainRooms = project.rooms.filter((r) => normalizeLevel(r.level) === 'main');
    const mainSqM = mainRooms.reduce((acc, r) => acc + polygonArea(r.polygon), 0);
    const mainSqFt = mainSqM * 10.7639104167;
    assert.ok(Math.abs(mainSqFt - 1260) < 2, `Expected ~1260 main sq ft, got ${mainSqFt.toFixed(1)}`);

    // Check partial Basement area === 25' x 18' = 450 sq ft (strictly smaller than main floor)
    const basementRooms = project.rooms.filter((r) => normalizeLevel(r.level) === 'basement');
    const bsmtSqM = basementRooms.reduce((acc, r) => acc + polygonArea(r.polygon), 0);
    const bsmtSqFt = bsmtSqM * 10.7639104167;
    assert.ok(Math.abs(bsmtSqFt - 450) < 2, `Expected ~450 basement sq ft, got ${bsmtSqFt.toFixed(1)}`);
    assert.ok(bsmtSqFt < mainSqFt, 'Basement should be partial, not full exterior footprint');

    // Verify all 4 main exterior walls wind clockwise so local +Z points inward toward (0, 0)
    const exteriorIds = ['wall-north', 'wall-east', 'wall-south', 'wall-west'];
    for (const id of exteriorIds) {
      const w = project.walls.find((x) => x.id === id);
      assert.ok(w, `Missing exterior wall ${id}`);
      const theta = wallAngle(w);
      const inX = Math.sin(theta);
      const inZ = Math.cos(theta);
      const midX = (w.start.x + w.end.x) * 0.5;
      const midZ = (w.start.z + w.end.z) * 0.5;
      const toCenterDot = inX * -midX + inZ * -midZ;
      assert.ok(toCenterDot > 0, `Wall ${id} local +Z should face inward (dot=${toCenterDot})`);
    }

    // Verify all 4 basement perimeter walls wind clockwise around (-8.5', -6')
    const bsmtCenterX = ft(-8.5);
    const bsmtCenterZ = ft(-6);
    for (const id of ['bwall-north', 'bwall-east', 'bwall-south', 'bwall-west']) {
      const w = project.walls.find((x) => x.id === id);
      assert.ok(w, `Missing basement wall ${id}`);
      assert.equal(w.level, 'basement');
      const theta = wallAngle(w);
      const inX = Math.sin(theta);
      const inZ = Math.cos(theta);
      const midX = (w.start.x + w.end.x) * 0.5;
      const midZ = (w.start.z + w.end.z) * 0.5;
      const toCenterDot = inX * (bsmtCenterX - midX) + inZ * (bsmtCenterZ - midZ);
      assert.ok(toCenterDot > 0, `Basement wall ${id} local +Z should face inward (dot=${toCenterDot})`);
    }

    // Verify every opening fits inside its parent wall without overlapping another opening
    for (const wall of project.walls) {
      const len = wallLength(wall);
      const ops = project.openings.filter((o) => o.wallId === wall.id);
      const split = splitWallSegments(len, wall.height, ops);
      assert.equal(split.resolvedOpenings.length, ops.length);
      for (const op of ops) {
        assert.ok(op.offset - op.width * 0.5 > 0.05, `Opening ${op.id} clips wall start`);
        assert.ok(op.offset + op.width * 0.5 < len - 0.05, `Opening ${op.id} clips wall end`);
        assert.ok(op.sillHeight + op.height < wall.height, `Opening ${op.id} exceeds wall height`);
        if (op.type === 'door') {
          assert.ok(
            op.swingSide === 'in' || op.swingSide === 'out',
            `Door ${op.id} missing explicit swingSide`,
          );
        }
      }
      assert.ok(BUILTIN_MATERIALS[wall.interiorPaintId]);
      assert.ok(BUILTIN_MATERIALS[wall.exteriorPaintId]);
      assert.ok(BUILTIN_MATERIALS[wall.trimId]);
    }

    // Verify staircase count and floor cutout fits cleanly inside Kitchen & Dining
    assert.equal(project.stairs?.length, 1);
    const kitchenRoom = project.rooms.find((r) => r.id === 'room-kitchen-dining');
    assert.ok(kitchenRoom, 'Missing room-kitchen-dining');
    const stair = project.stairs![0];
    assert.ok(
      fitHoleInsidePolygon(getStairFootprintPolygon(stair), kitchenRoom.polygon) !== null,
      'Basement stair cutout should fit cleanly inside room-kitchen-dining',
    );

    // Verify all rooms, hardscapes, decor, and foliage resolve cleanly
    for (const room of project.rooms) {
      assert.ok(polygonArea(room.polygon) > 2, `Room ${room.name} too small`);
      assert.ok(resolveMaterial(project, room.floorMaterialId));
    }
    const pb = project.landscape.parcelBounds;
    for (const item of [...project.decor, ...project.landscape.foliage]) {
      assert.ok(getAssetMeta(item.assetId), `Unknown asset ${item.assetId}`);
      assert.ok(
        item.position.x > pb.minX &&
          item.position.x < pb.maxX &&
          item.position.z > pb.minZ &&
          item.position.z < pb.maxZ,
        `Item ${item.id} lies outside parcel bounds`,
      );
    }

    // Verify interior main decor lies inside house, basement decor inside basement, and exterior utilities outside house
    const exteriorUtilityIds = new Set(['dec-ext-ac', 'dec-ext-hose']);
    for (const item of project.decor) {
      if (normalizeLevel(item.level) === 'basement') {
        assert.ok(
          item.position.x > ft(-21) &&
            item.position.x < ft(4) &&
            item.position.z > ft(-15) &&
            item.position.z < ft(3),
          `Basement decor ${item.id} outside basement footprint`,
        );
      } else if (exteriorUtilityIds.has(item.id)) {
        const outsideHouse =
          item.position.x < ft(-21) ||
          item.position.x > ft(21) ||
          item.position.z < ft(-15) ||
          item.position.z > ft(15);
        assert.ok(outsideHouse, `Exterior utility ${item.id} should sit outside main house walls`);
      } else {
        assert.ok(
          item.position.x > ft(-21) &&
            item.position.x < ft(21) &&
            item.position.z > ft(-15) &&
            item.position.z < ft(15),
          `Decor ${item.id} outside house footprint`,
        );
      }
    }

    // Verify 7' closet shelf & rod mounts inside Primary Bedroom
    const primaryBed = project.rooms.find((r) => r.id === 'room-primary-bed');
    assert.ok(primaryBed, 'Missing room-primary-bed');
    const closetShelf = project.decor.find((d) => d.id === 'dec-closet-shelf');
    assert.ok(closetShelf, 'Missing dec-closet-shelf');
    assert.equal(closetShelf.snapTarget, 'wall');
    assert.ok(Math.abs(closetShelf.position.y - ft(7)) < 1e-4, 'Closet shelf should mount at 7 ft');
    assert.equal(
      pointInPolygon({ x: closetShelf.position.x, z: closetShelf.position.z }, primaryBed.polygon),
      true,
      'Closet shelf should sit inside room-primary-bed',
    );

    // Verify furnished bathroom fixtures sit strictly inside room-bathroom
    const bathRoom = project.rooms.find((r) => r.id === 'room-bathroom');
    assert.ok(bathRoom, 'Missing room-bathroom');
    for (const bathId of ['dec-bath-vanity', 'dec-bath-shower', 'dec-bath-tub', 'dec-bath-toilet']) {
      const item = project.decor.find((d) => d.id === bathId);
      assert.ok(item, `Missing bathroom decor ${bathId}`);
      assert.equal(
        pointInPolygon({ x: item.position.x, z: item.position.z }, bathRoom.polygon),
        true,
        `Bathroom item ${bathId} is outside room-bathroom`,
      );
    }

    // Verify furnished kitchen cabinets/appliances sit inside room-kitchen-dining at proper elevations
    const kitchenItemIds = [
      'dec-kitchen-island',
      'dec-kitchen-sink',
      'dec-kitchen-dishwasher',
      'dec-kitchen-stack',
      'dec-kitchen-knife',
      'dec-kitchen-coffee',
      'dec-kitchen-fridge',
      'dec-kitchen-lower-west',
      'dec-kitchen-upper-west',
      'dec-kitchen-microwave',
      'dec-kitchen-range',
    ];
    for (const kid of kitchenItemIds) {
      const item = project.decor.find((d) => d.id === kid);
      assert.ok(item, `Missing kitchen decor ${kid}`);
      assert.equal(
        pointInPolygon({ x: item.position.x, z: item.position.z }, kitchenRoom.polygon),
        true,
        `Kitchen item ${kid} is outside room-kitchen-dining`,
      );
      if (item.snapTarget === 'surface') {
        assert.ok(Math.abs(item.position.y - 0.91) < 1e-4, `${kid} should sit on 0.91m counter`);
      } else if (item.snapTarget === 'wall') {
        assert.ok(Math.abs(item.position.y - 1.38) < 1e-4, `${kid} should mount at 1.38m height`);
      }
    }
  });

  it('rejects malformed JSON, validates stairs, defaults legacy stairs, and filters orphaned openings', () => {
    assert.equal(validateAndNormalizeProject(null).ok, false);
    assert.equal(validateAndNormalizeProject({ schemaVersion: 99 }).ok, false);

    const p = createSampleProject();
    p.openings.push({
      id: 'orphan',
      wallId: 'does-not-exist',
      type: 'door',
      offset: 1,
      width: 0.9,
      height: 2.1,
      sillHeight: 0,
    });
    const res = validateAndNormalizeProject(p);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(
        res.data.openings.some((o) => o.id === 'orphan'),
        false,
      );
      assert.equal(res.data.stairs?.length, 1);
      assert.equal(res.data.stairs?.[0].id, 'stair-basement');
    }

    // Legacy project JSON without stairs field defaults to []
    const legacy: Record<string, unknown> = { ...createSampleProject() };
    delete legacy.stairs;
    const legacyRes = validateAndNormalizeProject(legacy);
    assert.equal(legacyRes.ok, true);
    if (legacyRes.ok) {
      assert.deepEqual(legacyRes.data.stairs, []);
    }

    // Corrupted stairs array rejected
    const badStairs = { ...createSampleProject(), stairs: [{ id: 'bad', width: -1 }] };
    assert.equal(validateAndNormalizeProject(badStairs).ok, false);

    const blank = createBlankProject();
    assert.equal(validateAndNormalizeProject(blank).ok, true);
    assert.equal(blank.walls.length, 0);
    assert.deepEqual(blank.stairs, []);
    assert.deepEqual(blank.roof, DEFAULT_ROOF_CONFIG);
  });

  it('includes roof presets, computes main-floor roof bounds, and normalizes legacy roof JSON', () => {
    assert.equal(ROOF_PRESETS.length, 7);
    for (const preset of ROOF_PRESETS) {
      assert.equal(preset.category, 'roof');
      assert.ok(BUILTIN_MATERIALS[preset.id], `Missing ${preset.id} in BUILTIN_MATERIALS`);
    }

    const sample = createSampleProject();
    const bounds = computeMainRoofBounds(sample.walls, sample.rooms);
    assert.equal(bounds.valid, true);
    // 42' x 30' walls with 6" thickness -> 42.5' x 30.5'
    assert.ok(Math.abs(bounds.width - ft(42.5)) < 0.02, `Expected ~42.5 ft width, got ${bounds.width}`);
    assert.ok(Math.abs(bounds.depth - ft(30.5)) < 0.02, `Expected ~30.5 ft depth, got ${bounds.depth}`);
    assert.ok(Math.abs(bounds.wallTopY - ft(9)) < 1e-4);

    // Empty project returns invalid bounds
    const emptyBounds = computeMainRoofBounds([], []);
    assert.equal(emptyBounds.valid, false);

    // Preserves custom roof config
    const custom = {
      ...sample,
      roof: {
        style: 'gable' as const,
        pitch: 6,
        overhang: 0.6,
        ridgeAxis: 'north-south' as const,
        materialId: 'roof-standing-seam-dark',
        fasciaColorId: 'paint-charcoal',
      },
    };
    const customRes = validateAndNormalizeProject(custom);
    assert.equal(customRes.ok, true);
    if (customRes.ok) {
      assert.deepEqual(customRes.data.roof, custom.roof);
    }

    // Legacy JSON without roof or settings.showRoof defaults cleanly
    const legacy: Record<string, unknown> = JSON.parse(JSON.stringify(sample));
    delete legacy.roof;
    delete (legacy.settings as Record<string, unknown>).showRoof;
    const legacyRes = validateAndNormalizeProject(legacy);
    assert.equal(legacyRes.ok, true);
    if (legacyRes.ok) {
      assert.deepEqual(legacyRes.data.roof, DEFAULT_ROOF_CONFIG);
      assert.equal(legacyRes.data.settings.showRoof, false);
    }

    // Out-of-range pitch/overhang are clamped; non-object roof is rejected
    const clampedRes = validateAndNormalizeProject({
      ...sample,
      roof: { style: 'shed', pitch: 99, overhang: -2, ridgeAxis: 'auto', materialId: 'roof-terracotta-tile', fasciaColorId: 'paint-alabaster' },
    });
    assert.equal(clampedRes.ok, true);
    if (clampedRes.ok) {
      assert.equal(clampedRes.data.roof?.pitch, 12);
      assert.equal(clampedRes.data.roof?.overhang, 0);
    }
    assert.equal(validateAndNormalizeProject({ ...sample, roof: 'invalid' }).ok, false);
  });
});
