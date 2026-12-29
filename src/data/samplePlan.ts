import type { ProjectData } from '../types/project';
import { BASEMENT_WALL_HEIGHT } from '../utils/geometry';
import { ft, inches } from '../utils/units';

/**
 * Generates a California-modern single-story starter home (~1,260 sq ft, 42' x 30')
 * on an 85' x 72' parcel.
 *
 * Coordinate invariant:
 * - +X = East (2D right), +Z = South (2D down), +Y = Up (y=0 finished interior floor)
 * - Exterior perimeter walls wind CLOCKWISE in (x, z) so Three.js local +Z faces inward
 *   (interiorPaintId) and -Z faces outward (exteriorPaintId).
 */
export function createSampleProject(): ProjectData {
  const now = new Date().toISOString();
  const extThick = inches(6);
  const intThick = inches(4.5);
  const wallH = ft(9);

  // Exterior footprint coordinates: 42' wide (-21' to +21') x 30' deep (-15' to +15')
  const xWest = ft(-21);
  const xSpine = ft(4);
  const xBath = ft(10);
  const xEast = ft(21);

  const zNorth = ft(-15);
  const zBedSouth = ft(3);
  const zSouth = ft(15);

  const xFoyerLeft = ft(-3);
  const zFoyerTop = ft(9);
  const zKitchenSouth = ft(-1);

  return {
    schemaVersion: 1,
    id: 'sample-california-modern',
    name: 'Oakridge Modern Residence',
    createdAt: now,
    updatedAt: now,
    units: 'imperial',
    settings: {
      gridSize: inches(6),
      snapToGrid: true,
      sunTime: 10.5,
      showCeilings: false,
      showRoof: false,
      showDimensions: true,
    },
    roof: {
      style: 'hip',
      pitch: 4,
      overhang: 0.4572,
      ridgeAxis: 'auto',
      materialId: 'roof-charcoal-shingle',
      fasciaColorId: 'paint-crisp-white',
    },
    customMaterials: {},
    walls: [
      // === Exterior Perimeter (CLOCKWISE so +Z = interior, -Z = exterior) ===
      {
        id: 'wall-north',
        start: { x: xWest, z: zNorth },
        end: { x: xEast, z: zNorth },
        thickness: extThick,
        height: wallH,
        interiorPaintId: 'paint-alabaster',
        exteriorPaintId: 'paint-swiss-coffee',
        trimId: 'paint-crisp-white',
      },
      {
        id: 'wall-east',
        start: { x: xEast, z: zNorth },
        end: { x: xEast, z: zSouth },
        thickness: extThick,
        height: wallH,
        interiorPaintId: 'paint-alabaster',
        exteriorPaintId: 'paint-swiss-coffee',
        trimId: 'paint-crisp-white',
      },
      {
        id: 'wall-south',
        start: { x: xEast, z: zSouth },
        end: { x: xWest, z: zSouth },
        thickness: extThick,
        height: wallH,
        interiorPaintId: 'paint-alabaster',
        exteriorPaintId: 'paint-swiss-coffee',
        trimId: 'paint-crisp-white',
      },
      {
        id: 'wall-west',
        start: { x: xWest, z: zSouth },
        end: { x: xWest, z: zNorth },
        thickness: extThick,
        height: wallH,
        interiorPaintId: 'paint-alabaster',
        exteriorPaintId: 'paint-swiss-coffee',
        trimId: 'paint-crisp-white',
      },

      // === Interior Partitions ===
      {
        id: 'wall-spine',
        start: { x: xSpine, z: zNorth },
        end: { x: xSpine, z: zSouth },
        thickness: intThick,
        height: wallH,
        interiorPaintId: 'paint-sage-mist',
        exteriorPaintId: 'paint-alabaster',
        trimId: 'paint-crisp-white',
      },
      {
        id: 'wall-bed-south',
        start: { x: xSpine, z: zBedSouth },
        end: { x: xEast, z: zBedSouth },
        thickness: intThick,
        height: wallH,
        interiorPaintId: 'paint-alabaster',
        exteriorPaintId: 'paint-sage-mist',
        trimId: 'paint-crisp-white',
      },
      {
        id: 'wall-bath-west',
        start: { x: xBath, z: zBedSouth },
        end: { x: xBath, z: zSouth },
        thickness: intThick,
        height: wallH,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-alabaster',
        trimId: 'paint-crisp-white',
      },

      // === Partial Basement Walls (25' × 18', x: -21'..+4', z: -15'..+3', CLOCKWISE) ===
      {
        id: 'bwall-north',
        start: { x: xWest, z: zNorth },
        end: { x: xSpine, z: zNorth },
        thickness: inches(8),
        height: BASEMENT_WALL_HEIGHT,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-driftwood',
        trimId: 'paint-crisp-white',
        level: 'basement',
      },
      {
        id: 'bwall-east',
        start: { x: xSpine, z: zNorth },
        end: { x: xSpine, z: zBedSouth },
        thickness: inches(8),
        height: BASEMENT_WALL_HEIGHT,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-driftwood',
        trimId: 'paint-crisp-white',
        level: 'basement',
      },
      {
        id: 'bwall-south',
        start: { x: xSpine, z: zBedSouth },
        end: { x: xWest, z: zBedSouth },
        thickness: inches(8),
        height: BASEMENT_WALL_HEIGHT,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-driftwood',
        trimId: 'paint-crisp-white',
        level: 'basement',
      },
      {
        id: 'bwall-west',
        start: { x: xWest, z: zBedSouth },
        end: { x: xWest, z: zNorth },
        thickness: inches(8),
        height: BASEMENT_WALL_HEIGHT,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-driftwood',
        trimId: 'paint-crisp-white',
        level: 'basement',
      },
      {
        id: 'bwall-mech-partition',
        start: { x: ft(-9), z: zNorth },
        end: { x: ft(-9), z: zBedSouth },
        thickness: intThick,
        height: BASEMENT_WALL_HEIGHT,
        interiorPaintId: 'paint-warm-greige',
        exteriorPaintId: 'paint-warm-greige',
        trimId: 'paint-crisp-white',
        level: 'basement',
      },
    ],
    openings: [
      // North wall (length 42', offset measured West -> East from -21')
      {
        id: 'op-kitchen-win',
        wallId: 'wall-north',
        type: 'window',
        offset: ft(7), // x = -14'
        width: ft(6),
        height: ft(4),
        sillHeight: ft(3.2),
        trimId: 'paint-crisp-white',
      },
      {
        id: 'op-patio-door',
        wallId: 'wall-north',
        type: 'door',
        offset: ft(18), // x = -3'
        width: ft(6),
        height: ft(7),
        sillHeight: 0,
        swing: 'left',
        swingSide: 'out',
        doorStyle: 'sliding',
        trimId: 'paint-espresso',
      },
      {
        id: 'op-bed-north-win',
        wallId: 'wall-north',
        type: 'window',
        offset: ft(33.5), // x = +12.5'
        width: ft(5.5),
        height: ft(4.5),
        sillHeight: ft(2.8),
        trimId: 'paint-crisp-white',
      },

      // East wall (length 30', offset measured North -> South from -15')
      {
        id: 'op-bed-east-win',
        wallId: 'wall-east',
        type: 'window',
        offset: ft(9), // z = -6'
        width: ft(6),
        height: ft(4.5),
        sillHeight: ft(2.8),
        trimId: 'paint-crisp-white',
      },
      {
        id: 'op-bath-win',
        wallId: 'wall-east',
        type: 'window',
        offset: ft(24), // z = +9'
        width: ft(3),
        height: ft(2.5),
        sillHeight: ft(4.8),
        trimId: 'paint-crisp-white',
      },

      // South wall (length 42', offset measured East -> West from +21')
      {
        id: 'op-front-door',
        wallId: 'wall-south',
        type: 'door',
        offset: ft(20.5), // x = +0.5' (opens into Entry Foyer)
        width: ft(3.5),
        height: ft(7),
        sillHeight: 0,
        swing: 'right',
        swingSide: 'in',
        trimId: 'paint-espresso',
      },
      {
        id: 'op-living-south-win',
        wallId: 'wall-south',
        type: 'window',
        offset: ft(33), // x = -12'
        width: ft(7),
        height: ft(5),
        sillHeight: ft(2.2),
        trimId: 'paint-crisp-white',
      },

      // West wall (length 30', offset measured South -> North from +15')
      {
        id: 'op-living-west-win',
        wallId: 'wall-west',
        type: 'window',
        offset: ft(8), // z = +7'
        width: ft(5.5),
        height: ft(4.5),
        sillHeight: ft(2.5),
        trimId: 'paint-crisp-white',
      },

      // Interior Spine wall (x = +4', length 30', measured North -> South from -15')
      {
        id: 'op-hall-door',
        wallId: 'wall-spine',
        type: 'door',
        offset: ft(22), // z = +7'
        width: ft(3),
        height: ft(6.8),
        sillHeight: 0,
        swing: 'left',
        swingSide: 'out',
        trimId: 'paint-crisp-white',
      },

      // Bedroom South wall (z = +3', length 17', measured West -> East from +4')
      {
        id: 'op-bed-door',
        wallId: 'wall-bed-south',
        type: 'door',
        offset: ft(3), // x = +7'
        width: ft(3),
        height: ft(6.8),
        sillHeight: 0,
        swing: 'left',
        swingSide: 'out',
        trimId: 'paint-crisp-white',
      },

      // Bathroom West wall (x = +10', length 12', measured North -> South from +3')
      {
        id: 'op-bath-door',
        wallId: 'wall-bath-west',
        type: 'door',
        offset: ft(4.5), // z = +7.5'
        width: ft(2.8),
        height: ft(6.8),
        sillHeight: 0,
        swing: 'left',
        swingSide: 'out',
        trimId: 'paint-crisp-white',
      },

      // Basement Mechanical Partition (x = -9', length 18', measured North -> South from -15')
      {
        id: 'op-bsmt-door',
        wallId: 'bwall-mech-partition',
        type: 'door',
        offset: ft(12), // z = -3' (aligned with stair bottom landing)
        width: ft(3),
        height: ft(6.8),
        sillHeight: 0,
        swing: 'left',
        swingSide: 'in',
        trimId: 'paint-crisp-white',
      },
    ],
    rooms: [
      {
        id: 'room-kitchen-dining',
        name: 'Kitchen & Dining',
        polygon: [
          { x: xWest, z: zNorth },
          { x: xSpine, z: zNorth },
          { x: xSpine, z: zKitchenSouth },
          { x: xWest, z: zKitchenSouth },
        ],
        floorMaterialId: 'floor-travertine',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },
      {
        id: 'room-living',
        name: 'Living Room',
        polygon: [
          { x: xWest, z: zKitchenSouth },
          { x: xSpine, z: zKitchenSouth },
          { x: xSpine, z: zFoyerTop },
          { x: xFoyerLeft, z: zFoyerTop },
          { x: xFoyerLeft, z: zSouth },
          { x: xWest, z: zSouth },
        ],
        floorMaterialId: 'floor-white-oak',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },
      {
        id: 'room-entry',
        name: 'Entry Foyer',
        polygon: [
          { x: xFoyerLeft, z: zFoyerTop },
          { x: xSpine, z: zFoyerTop },
          { x: xSpine, z: zSouth },
          { x: xFoyerLeft, z: zSouth },
        ],
        floorMaterialId: 'floor-travertine',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },
      {
        id: 'room-primary-bed',
        name: 'Primary Bedroom',
        polygon: [
          { x: xSpine, z: zNorth },
          { x: xEast, z: zNorth },
          { x: xEast, z: zBedSouth },
          { x: xSpine, z: zBedSouth },
        ],
        floorMaterialId: 'floor-berber-carpet',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },
      {
        id: 'room-hallway',
        name: 'Hallway',
        polygon: [
          { x: xSpine, z: zBedSouth },
          { x: xBath, z: zBedSouth },
          { x: xBath, z: zSouth },
          { x: xSpine, z: zSouth },
        ],
        floorMaterialId: 'floor-white-oak',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },
      {
        id: 'room-bathroom',
        name: 'Bathroom',
        polygon: [
          { x: xBath, z: zBedSouth },
          { x: xEast, z: zBedSouth },
          { x: xEast, z: zSouth },
          { x: xBath, z: zSouth },
        ],
        floorMaterialId: 'floor-honed-slate',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
      },

      // Partial Basement Rooms (25' × 18' = 450 sq ft under North-West wing)
      {
        id: 'room-bsmt-mech',
        name: 'Basement Mechanical & Laundry',
        polygon: [
          { x: xWest, z: zNorth },
          { x: ft(-9), z: zNorth },
          { x: ft(-9), z: zBedSouth },
          { x: xWest, z: zBedSouth },
        ],
        floorMaterialId: 'floor-concrete',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
        level: 'basement',
      },
      {
        id: 'room-bsmt-rec',
        name: 'Basement Rec & Storage',
        polygon: [
          { x: ft(-9), z: zNorth },
          { x: xSpine, z: zNorth },
          { x: xSpine, z: zBedSouth },
          { x: ft(-9), z: zBedSouth },
        ],
        floorMaterialId: 'floor-concrete',
        ceilingMaterialId: 'ceiling-matte-white',
        elevation: 0,
        level: 'basement',
      },
    ],
    stairs: [
      {
        id: 'stair-basement',
        position: { x: ft(1.8), z: ft(-6.5) },
        width: ft(3.5),
        length: ft(10),
        rotationY: 0,
        railings: 'both',
        topGuardrail: true,
      },
    ],
    landscape: {
      parcelBounds: {
        minX: ft(-42),
        maxX: ft(43),
        minZ: ft(-36),
        maxZ: ft(36),
      },
      terrain: {
        baseElevation: 0,
        groundMaterialId: 'ground-meadow',
      },
      hardscapes: [
        {
          id: 'hard-rear-patio',
          name: 'Rear Limestone Patio',
          polygon: [
            { x: ft(-16), z: ft(-27) },
            { x: ft(8), z: ft(-27) },
            { x: ft(8), z: zNorth },
            { x: ft(-16), z: zNorth },
          ],
          materialId: 'hardscape-limestone',
          elevation: -0.04,
        },
        {
          id: 'hard-front-walkway',
          name: 'Front Entry Walkway',
          polygon: [
            { x: ft(-2), z: zSouth },
            { x: ft(3), z: zSouth },
            { x: ft(3), z: ft(30) },
            { x: ft(-2), z: ft(30) },
          ],
          materialId: 'hardscape-concrete',
          elevation: -0.04,
        },
      ],
      foliage: [
        {
          id: 'fol-maple-nw',
          assetId: 'tree-maple',
          label: 'Backyard Maple',
          position: { x: ft(-29), y: 0, z: ft(-24) },
          rotationY: 0.4,
          scale: 1.15,
          snapTarget: 'floor',
        },
        {
          id: 'fol-maple-se',
          assetId: 'tree-maple',
          label: 'Front Shade Maple',
          position: { x: ft(29), y: 0, z: ft(22) },
          rotationY: 1.8,
          scale: 1.0,
          snapTarget: 'floor',
        },
        {
          id: 'fol-cypress-1',
          assetId: 'tree-cypress',
          label: 'North Cypress',
          position: { x: ft(26), y: 0, z: ft(-20) },
          rotationY: 0,
          scale: 1.05,
          snapTarget: 'floor',
        },
        {
          id: 'fol-cypress-2',
          assetId: 'tree-cypress',
          label: 'East Cypress',
          position: { x: ft(28), y: 0, z: ft(-14) },
          rotationY: 0.9,
          scale: 0.95,
          snapTarget: 'floor',
        },
        {
          id: 'fol-boxwood-1',
          assetId: 'shrub-boxwood',
          position: { x: ft(-18), y: 0, z: ft(18.5) },
          rotationY: 0,
          scale: 1.0,
          snapTarget: 'floor',
        },
        {
          id: 'fol-boxwood-2',
          assetId: 'shrub-boxwood',
          position: { x: ft(-13), y: 0, z: ft(18.5) },
          rotationY: 0.4,
          scale: 0.95,
          snapTarget: 'floor',
        },
        {
          id: 'fol-boxwood-3',
          assetId: 'shrub-boxwood',
          position: { x: ft(-8), y: 0, z: ft(18.5) },
          rotationY: 0.2,
          scale: 1.0,
          snapTarget: 'floor',
        },
        {
          id: 'fol-olive-entry-l',
          assetId: 'planter-olive',
          position: { x: ft(-4), y: 0, z: ft(17.5) },
          rotationY: 0.3,
          scale: 1.0,
          snapTarget: 'floor',
        },
        {
          id: 'fol-olive-entry-r',
          assetId: 'planter-olive',
          position: { x: ft(5), y: 0, z: ft(17.5) },
          rotationY: 1.1,
          scale: 1.0,
          snapTarget: 'floor',
        },
        {
          id: 'fol-olive-patio',
          assetId: 'planter-olive',
          position: { x: ft(-14.2), y: 0, z: ft(-24.8) },
          rotationY: 0.6,
          scale: 1.05,
          snapTarget: 'floor',
        },
        {
          id: 'fol-gas-grill',
          assetId: 'outdoor-gas-grill',
          label: 'Stainless Gas Grill',
          position: { x: ft(4.5), y: 0, z: ft(-24.5) },
          rotationY: 0,
          scale: 1.0,
          snapTarget: 'floor',
        },
      ],
    },
    decor: [
      // Living Room cluster
      {
        id: 'dec-living-rug',
        assetId: 'rug-area',
        label: 'Living Area Rug',
        position: { x: ft(-12.5), y: 0, z: ft(7.5) },
        rotationY: 0,
        scale: 1.1,
        snapTarget: 'floor',
        colorOverride: '#d0c6b8',
      },
      {
        id: 'dec-living-sofa',
        assetId: 'sofa-modern',
        label: 'Main Sofa',
        position: { x: ft(-12.5), y: 0, z: ft(4.5) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
        colorOverride: '#556677',
      },
      {
        id: 'dec-coffee-table',
        assetId: 'coffee-table',
        label: 'Coffee Table',
        position: { x: ft(-12.5), y: 0, z: ft(8.2) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-accent-chair',
        assetId: 'accent-chair',
        label: 'Lounge Chair',
        position: { x: ft(-6.8), y: 0, z: ft(7.8) },
        rotationY: -Math.PI * 0.62,
        scale: 1.0,
        snapTarget: 'floor',
        colorOverride: '#b96b52',
      },

      // Kitchen & Dining cluster (room-kitchen-dining: x -21'..+4', z -15'..-1')
      {
        id: 'dec-kitchen-island',
        assetId: 'kitchen-island',
        label: 'Kitchen Island',
        position: { x: ft(-12.0), y: 0, z: ft(-7.6) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
        colorOverride: '#3f5266',
      },
      {
        id: 'dec-dining-table',
        assetId: 'dining-table',
        label: 'Dining Table',
        position: { x: ft(-3.8), y: 0, z: ft(-7.5) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-sink',
        assetId: 'kitchen-cab-sink',
        label: 'Sink Base Cabinet',
        position: { x: ft(-14.0), y: 0, z: ft(-13.7) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-dishwasher',
        assetId: 'kitchen-dishwasher',
        label: 'Dishwasher',
        position: { x: ft(-11.0), y: 0, z: ft(-13.7) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-stack',
        assetId: 'kitchen-cab-stack',
        label: 'Upper + Lower Cabinets',
        position: { x: ft(-8.0), y: 0, z: ft(-13.7) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-knife',
        assetId: 'kitchen-knife-block',
        label: 'Knife Block',
        position: { x: ft(-11.2), y: 0.91, z: ft(-13.9) },
        rotationY: 0.25,
        scale: 1.0,
        snapTarget: 'surface',
      },
      {
        id: 'dec-kitchen-coffee',
        assetId: 'kitchen-coffee-maker',
        label: 'Coffee Maker',
        position: { x: ft(-8.2), y: 0.91, z: ft(-13.9) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'surface',
      },
      {
        id: 'dec-kitchen-fridge',
        assetId: 'kitchen-fridge',
        label: 'Refrigerator',
        position: { x: ft(-19.5), y: 0, z: ft(-4.2) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-lower-west',
        assetId: 'kitchen-cab-lower',
        label: 'Lower Cabinet',
        position: { x: ft(-19.7), y: 0, z: ft(-7.8) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-kitchen-upper-west',
        assetId: 'kitchen-cab-upper',
        label: 'Upper Wall Cabinet',
        position: { x: ft(-20.15), y: 1.38, z: ft(-7.8) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'wall',
      },
      {
        id: 'dec-kitchen-microwave',
        assetId: 'kitchen-microwave',
        label: 'Microwave',
        position: { x: ft(-19.8), y: 0.91, z: ft(-7.5) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'surface',
      },
      {
        id: 'dec-kitchen-range',
        assetId: 'kitchen-range',
        label: 'Stove / Oven Range',
        position: { x: ft(-19.6), y: 0, z: ft(-11.2) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },

      // Primary Bedroom cluster
      {
        id: 'dec-queen-bed',
        assetId: 'bed-queen',
        label: 'Queen Bed',
        position: { x: ft(16.2), y: 0, z: ft(-5.5) },
        rotationY: -Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
        colorOverride: '#dfd8cc',
      },
      {
        id: 'dec-bed-desk',
        assetId: 'desk-work',
        label: 'Bedroom Desk',
        position: { x: ft(11.5), y: 0, z: ft(-12.5) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-bed-wardrobe',
        assetId: 'storage-wardrobe',
        label: 'Bedroom Wardrobe',
        position: { x: ft(5.3), y: 0, z: ft(-8.5) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },

      // Living Room Storage
      {
        id: 'dec-living-bookshelf',
        assetId: 'storage-bookshelf',
        label: 'Tall Bookshelf',
        position: { x: ft(-19.8), y: 0, z: ft(1.5) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
      },

      // Bathroom cluster (x: 10'..21', z: 3'..15')
      {
        id: 'dec-bath-vanity',
        assetId: 'bath-vanity',
        label: 'Bathroom Vanity',
        position: { x: ft(13.8), y: 0, z: ft(4.1) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-bath-shower',
        assetId: 'bath-shower',
        label: 'Walk-In Shower',
        position: { x: ft(18.6), y: 0, z: ft(5.1) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-bath-tub',
        assetId: 'bath-tub',
        label: 'Soaking Bathtub',
        position: { x: ft(17.5), y: 0, z: ft(13.2) },
        rotationY: Math.PI,
        scale: 1.0,
        snapTarget: 'floor',
      },
      {
        id: 'dec-bath-toilet',
        assetId: 'bath-toilet',
        label: 'Toilet',
        position: { x: ft(12.2), y: 0, z: ft(13.5) },
        rotationY: Math.PI,
        scale: 1.0,
        snapTarget: 'floor',
      },

      // Primary Bedroom 7' Closet Shelf & Clothes Rod
      {
        id: 'dec-closet-shelf',
        assetId: 'storage-closet-shelf',
        label: "Closet Shelf & Rod (7')",
        position: { x: ft(14.5), y: ft(7), z: ft(2.1) },
        rotationY: Math.PI,
        scale: 1.0,
        snapTarget: 'wall',
        level: 'main',
      },

      // Exterior Main-Level Utilities (outside West wall)
      {
        id: 'dec-ext-ac',
        assetId: 'util-ac-condenser',
        label: 'Outdoor A/C Unit',
        position: { x: ft(-23.2), y: 0, z: ft(-10.5) },
        rotationY: -Math.PI / 2,
        scale: 1.0,
        snapTarget: 'floor',
        level: 'main',
      },
      {
        id: 'dec-ext-hose',
        assetId: 'util-garden-hose',
        label: 'Garden Hose & Reel',
        position: { x: ft(-21.75), y: 0.68, z: ft(11.0) },
        rotationY: -Math.PI / 2,
        scale: 1.0,
        snapTarget: 'wall',
        level: 'main',
      },

      // Basement Mechanical & Laundry (room-bsmt-mech: x -21'..-9', z -15'..+3')
      {
        id: 'dec-bsmt-water-heater',
        assetId: 'util-water-heater',
        label: 'Hot Water Heater',
        position: { x: ft(-19.2), y: 0, z: ft(-13.2) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
        level: 'basement',
      },
      {
        id: 'dec-bsmt-furnace',
        assetId: 'util-furnace',
        label: 'Furnace / Heater',
        position: { x: ft(-15.0), y: 0, z: ft(-13.2) },
        rotationY: 0,
        scale: 1.0,
        snapTarget: 'floor',
        level: 'basement',
      },
      {
        id: 'dec-bsmt-elec-panel',
        assetId: 'util-electrical-panel',
        label: 'Electrical Panel',
        position: { x: ft(-20.43), y: 1.32, z: ft(-10.0) },
        rotationY: Math.PI / 2,
        scale: 1.0,
        snapTarget: 'wall',
        level: 'basement',
      },
      {
        id: 'dec-bsmt-washer-dryer',
        assetId: 'util-washer-dryer',
        label: 'Washer & Dryer Pair',
        position: { x: ft(-14.5), y: 0, z: ft(1.35) },
        rotationY: Math.PI,
        scale: 1.0,
        snapTarget: 'floor',
        level: 'basement',
      },
      {
        id: 'dec-bsmt-utility-sink',
        assetId: 'util-utility-sink',
        label: 'Laundry / Utility Sink',
        position: { x: ft(-19.0), y: 0, z: ft(1.65) },
        rotationY: Math.PI,
        scale: 1.0,
        snapTarget: 'floor',
        level: 'basement',
      },
    ],
  };
}

export function createBlankProject(): ProjectData {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: `project-${Date.now()}`,
    name: 'Untitled Residence',
    createdAt: now,
    updatedAt: now,
    units: 'imperial',
    settings: {
      gridSize: inches(6),
      snapToGrid: true,
      sunTime: 11,
      showCeilings: false,
      showRoof: false,
      showDimensions: true,
    },
    roof: {
      style: 'hip',
      pitch: 4,
      overhang: 0.4572,
      ridgeAxis: 'auto',
      materialId: 'roof-charcoal-shingle',
      fasciaColorId: 'paint-crisp-white',
    },
    customMaterials: {},
    walls: [],
    openings: [],
    rooms: [],
    stairs: [],
    landscape: {
      parcelBounds: {
        minX: ft(-36),
        maxX: ft(36),
        minZ: ft(-30),
        maxZ: ft(30),
      },
      terrain: {
        baseElevation: 0,
        groundMaterialId: 'ground-meadow',
      },
      hardscapes: [],
      foliage: [],
    },
    decor: [],
  };
}
