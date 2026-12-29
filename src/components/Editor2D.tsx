import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DoorOpen,
  Hexagon,
  Layers,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Ruler,
  Square,
} from 'lucide-react';
import { findSurfaceElevationAt, getAssetMeta, resolveMaterial } from '../data/catalog';
import { useProjectStore } from '../state/useProjectStore';
import type {
  DoorStyle,
  DoorSwingSide,
  EditorTool,
  FloorLevel,
  Opening,
  PlacedItem,
  Point2D,
  SnapTarget,
  Staircase,
  Wall,
} from '../types/project';
import {
  clampOpeningToWall,
  distance2D,
  findNearestEndpoint,
  getWallCursorSide,
  normalizeLevel,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  projectPointOnSegment,
  snapPointToGrid,
  wallAngle,
  wallLength,
  worldToStairLocal,
} from '../utils/geometry';
import {
  formatArea,
  formatLength,
  formatLotAcresShort,
  formatShortLength,
  getGridPresets,
} from '../utils/units';

interface Camera2D {
  panX: number;
  panZ: number;
  ppm: number; // pixels per meter
}

type DragState =
  | { kind: 'pan'; startScreenX: number; startScreenY: number; origPanX: number; origPanZ: number }
  | { kind: 'wall-endpoint'; wallId: string; endpoint: 'start' | 'end' }
  | { kind: 'opening'; openingId: string; wallId: string }
  | { kind: 'stair'; stairId: string; offsetX: number; offsetZ: number }
  | {
      kind: 'item';
      itemKind: 'decor' | 'foliage';
      itemId: string;
      assetId: string;
      snapTarget: SnapTarget;
      origY: number;
      offsetX: number;
      offsetZ: number;
    };

function drawStairSymbol(
  ctx: CanvasRenderingContext2D,
  stair: Staircase,
  ppm: number,
  activeLevel: FloorLevel,
  isSelected: boolean,
  isGhost = false,
): void {
  const w = stair.width * ppm;
  const l = stair.length * ppm;
  const treadCount = 13;
  const stepH = l / treadCount;

  ctx.save();
  ctx.rotate(-stair.rotationY);
  if (isGhost) ctx.globalAlpha = 0.7;

  // Well background & perimeter
  ctx.fillStyle = isSelected ? 'rgba(186,230,253,0.7)' : 'rgba(241,238,232,0.88)';
  ctx.fillRect(-w * 0.5, -l * 0.5, w, l);

  // Treads
  ctx.strokeStyle = isSelected ? '#0284c7' : '#64748b';
  ctx.lineWidth = 0.9;
  for (let i = 1; i < treadCount; i++) {
    const ty = -l * 0.5 + i * stepH;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, ty);
    ctx.lineTo(w * 0.5, ty);
    ctx.stroke();
  }

  // Outer frame (dashed cutout indicator when on Main floor)
  ctx.strokeStyle = isGhost ? '#0284c7' : isSelected ? '#0ea5e9' : '#334155';
  ctx.lineWidth = isSelected || isGhost ? 2.2 : 1.4;
  if (activeLevel === 'main' && !stair.topGuardrail) ctx.setLineDash([5, 3]);
  ctx.strokeRect(-w * 0.5, -l * 0.5, w, l);
  ctx.setLineDash([]);

  // Railing bars along sides
  ctx.strokeStyle = isSelected ? '#0284c7' : '#1e293b';
  ctx.lineWidth = 2.6;
  if (stair.railings === 'both' || stair.railings === 'left') {
    ctx.beginPath();
    ctx.moveTo(-w * 0.5 + 2, -l * 0.5);
    ctx.lineTo(-w * 0.5 + 2, l * 0.5);
    ctx.stroke();
  }
  if (stair.railings === 'both' || stair.railings === 'right') {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 2, -l * 0.5);
    ctx.lineTo(w * 0.5 - 2, l * 0.5);
    ctx.stroke();
  }

  // Center walk-line arrow: DN from top (-l/2 -> +l/2) on Main, UP (+l/2 -> -l/2) on Basement
  const isDown = activeLevel === 'main';
  const yStart = isDown ? -l * 0.34 : l * 0.34;
  const yEnd = isDown ? l * 0.34 : -l * 0.34;
  const arrowDir = isDown ? 1 : -1;
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, yStart);
  ctx.lineTo(0, yEnd);
  ctx.moveTo(-5, yEnd - arrowDir * 6);
  ctx.lineTo(0, yEnd);
  ctx.lineTo(5, yEnd - arrowDir * 6);
  ctx.stroke();

  if (w >= 22 && l >= 36) {
    const label = isDown ? 'DN' : 'UP';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(-10, -7, 20, 14);
    ctx.fillStyle = '#0369a1';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
  }

  ctx.restore();
}

function getDecorDrawLayer(item: PlacedItem): number {
  if (item.assetId === 'rug-area') return 0;
  if (item.snapTarget === 'wall' || item.position.y >= 1.2) return 3;
  if (item.snapTarget === 'surface' || item.position.y >= 0.2) return 2;
  return 1;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(200,200,200,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draws a 2D architectural door opening (leaf + quarter-circle swing arc)
 * in wall-local coordinates where +Y corresponds to world/Three.js local +Z ('in').
 */
function drawDoorSymbol(
  ctx: CanvasRenderingContext2D,
  opCenter: number,
  opW: number,
  pxThick: number,
  hingeLeft: boolean,
  swingSide: DoorSwingSide,
  isDouble: boolean,
  isSelected: boolean,
  isGhost = false,
  doorStyle: DoorStyle = 'standard',
): void {
  const dir = swingSide === 'out' ? -1 : 1;
  const edgeY = dir * pxThick * 0.5;
  const leftEdgeX = opCenter - opW * 0.5;
  const rightEdgeX = opCenter + opW * 0.5;
  const leafRadius = isDouble ? opW * 0.5 : opW;

  const arcColor = isGhost ? '#0284c7' : isSelected ? '#0ea5e9' : '#475569';
  const leafColor = isGhost ? '#0284c7' : isSelected ? '#0ea5e9' : '#1e293b';

  ctx.save();

  if (doorStyle === 'sliding') {
    const panelW = opW * 0.52;
    const trackOff = Math.max(2, pxThick * 0.22);
    ctx.fillStyle = isGhost ? 'rgba(14,165,233,0.18)' : 'rgba(186,230,253,0.48)';
    ctx.fillRect(leftEdgeX, -trackOff - 1.5, opW, trackOff * 2 + 3);
    ctx.strokeStyle = isGhost ? '#0284c7' : isSelected ? '#0ea5e9' : '#0284c7';
    ctx.lineWidth = isGhost || isSelected ? 2.2 : 1.7;
    if (isGhost) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(leftEdgeX, -trackOff);
    ctx.lineTo(leftEdgeX + panelW, -trackOff);
    ctx.moveTo(rightEdgeX - panelW, trackOff);
    ctx.lineTo(rightEdgeX, trackOff);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = leafColor;
    ctx.lineWidth = 1.2;
    const arrowY = trackOff + Math.max(5, pxThick * 0.42);
    const ax1 = rightEdgeX - panelW * 0.72;
    const ax2 = rightEdgeX - panelW * 0.2;
    ctx.beginPath();
    ctx.moveTo(ax1, arrowY);
    ctx.lineTo(ax2, arrowY);
    ctx.moveTo(ax1 + 3.5, arrowY - 2.5);
    ctx.lineTo(ax1, arrowY);
    ctx.lineTo(ax1 + 3.5, arrowY + 2.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (doorStyle === 'garage') {
    const trackDepth = Math.min(opW * 0.62, Math.max(opW * 0.42, 22));
    const startY = dir * pxThick * 0.5;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = isGhost || isSelected ? '#0284c7' : '#64748b';
    ctx.lineWidth = isGhost || isSelected ? 1.5 : 1.1;
    ctx.strokeRect(leftEdgeX + 2, startY, Math.max(4, opW - 4), dir * trackDepth);
    ctx.beginPath();
    ctx.moveTo(leftEdgeX + 2, startY + dir * trackDepth * 0.5);
    ctx.lineTo(rightEdgeX - 2, startY + dir * trackDepth * 0.5);
    ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);
    ctx.fillStyle = isGhost ? 'rgba(14,165,233,0.45)' : isSelected ? '#0ea5e9' : '#334155';
    const barH = Math.max(5, pxThick * 0.56);
    ctx.fillRect(leftEdgeX, -barH * 0.5, opW, barH);
    if (opW >= 46) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 8px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GARAGE', opCenter, startY + dir * (trackDepth * 0.25 + 1));
    }
    ctx.restore();
    return;
  }

  if (isGhost) {
    ctx.setLineDash([4, 3]);
  }
  ctx.strokeStyle = arcColor;
  ctx.lineWidth = isGhost || isSelected ? 1.8 : 1.1;

  if (isDouble) {
    if (dir === 1) {
      ctx.beginPath();
      ctx.arc(leftEdgeX, edgeY, leafRadius, 0, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEdgeX, edgeY, leafRadius, Math.PI * 0.5, Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(leftEdgeX, edgeY, leafRadius, -Math.PI * 0.5, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEdgeX, edgeY, leafRadius, Math.PI, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = isGhost ? 2.8 : 2.4;
    ctx.strokeStyle = leafColor;
    ctx.beginPath();
    ctx.moveTo(leftEdgeX, edgeY);
    ctx.lineTo(leftEdgeX, edgeY + dir * leafRadius);
    ctx.moveTo(rightEdgeX, edgeY);
    ctx.lineTo(rightEdgeX, edgeY + dir * leafRadius);
    ctx.stroke();
  } else {
    const hingeX = hingeLeft ? leftEdgeX : rightEdgeX;
    ctx.beginPath();
    if (dir === 1 && hingeLeft) {
      ctx.arc(hingeX, edgeY, leafRadius, 0, Math.PI * 0.5);
    } else if (dir === 1 && !hingeLeft) {
      ctx.arc(hingeX, edgeY, leafRadius, Math.PI * 0.5, Math.PI);
    } else if (dir === -1 && hingeLeft) {
      ctx.arc(hingeX, edgeY, leafRadius, -Math.PI * 0.5, 0);
    } else {
      ctx.arc(hingeX, edgeY, leafRadius, Math.PI, Math.PI * 1.5);
    }
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = leafColor;
    ctx.lineWidth = isGhost ? 2.8 : 2.5;
    ctx.beginPath();
    ctx.moveTo(hingeX, edgeY);
    ctx.lineTo(hingeX, edgeY + dir * leafRadius);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFurnitureSymbol(
  ctx: CanvasRenderingContext2D,
  item: PlacedItem,
  ppm: number,
  isSelected: boolean,
): void {
  const meta = getAssetMeta(item.assetId);
  const w = (meta?.width ?? 1.0) * ppm;
  const d = (meta?.depth ?? 1.0) * ppm;
  const color = item.colorOverride ?? meta?.defaultColor ?? '#7c8b99';

  ctx.save();
  // Match Three.js obj.rotation.y = rotationY identically in 2D canvas (+X East, +Z South)
  ctx.rotate(-item.rotationY);
  ctx.scale(item.scale, item.scale);

  if (item.assetId === 'tree-maple' || item.assetId === 'shrub-boxwood' || item.assetId === 'tree-cypress') {
    const r = w * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, item.assetId === 'tree-maple' ? 0.34 : 0.48);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#2f4e2a';
    ctx.stroke();

    // Inner canopy ring & center trunk dot
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba('#2f4e2a', 0.4);
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = '#5a4332';
    ctx.fill();
  } else if (item.assetId === 'planter-olive') {
    const r = w * 0.46;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba('#9ca3af', 0.55);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2 : 1.1;
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#4b5563';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.75);
    ctx.fill();
  } else if (item.assetId === 'rug-area') {
    ctx.fillStyle = hexToRgba(color, 0.35);
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : hexToRgba('#6b6155', 0.55);
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.setLineDash([]);
  } else if (item.assetId === 'sofa-modern') {
    ctx.fillStyle = hexToRgba(color, 0.82);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#26303c';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Backrest & arms
    ctx.fillStyle = hexToRgba('#1e293b', 0.22);
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d * 0.24);
    ctx.fillRect(-w * 0.5, -d * 0.5, w * 0.08, d);
    ctx.fillRect(w * 0.42, -d * 0.5, w * 0.08, d);
  } else if (item.assetId === 'bed-queen') {
    ctx.fillStyle = '#f8f6f2';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Duvet
    ctx.fillStyle = hexToRgba(color, 0.78);
    ctx.fillRect(-w * 0.47, -d * 0.08, w * 0.94, d * 0.56);
    // Pillows
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.8;
    ctx.fillRect(-w * 0.42, -d * 0.44, w * 0.36, d * 0.18);
    ctx.strokeRect(-w * 0.42, -d * 0.44, w * 0.36, d * 0.18);
    ctx.fillRect(w * 0.06, -d * 0.44, w * 0.36, d * 0.18);
    ctx.strokeRect(w * 0.06, -d * 0.44, w * 0.36, d * 0.18);
    // Headboard bar
    ctx.fillStyle = '#4d392b';
    ctx.fillRect(-w * 0.52, -d * 0.52, w * 1.04, d * 0.05);
  } else if (item.assetId === 'dining-table') {
    ctx.fillStyle = hexToRgba(color, 0.78);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Chair outlines
    const cw = w * 0.2;
    const ch = d * 0.22;
    for (const cx of [-w * 0.3, 0, w * 0.3]) {
      ctx.fillStyle = 'rgba(71,85,105,0.45)';
      ctx.fillRect(cx - cw * 0.5, -d * 0.5 - ch * 0.8, cw, ch);
      ctx.fillRect(cx - cw * 0.5, d * 0.5 - ch * 0.2, cw, ch);
    }
  } else if (item.assetId === 'kitchen-island') {
    ctx.fillStyle = '#e8e3da';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Sink basin
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w * 0.32, -d * 0.32, w * 0.24, d * 0.38);
    // 3 stools
    for (const sx of [-w * 0.3, 0, w * 0.3]) {
      ctx.beginPath();
      ctx.arc(sx, d * 0.42, Math.max(3, d * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = '#9b7752';
      ctx.fill();
      ctx.stroke();
    }
  } else if (item.assetId === 'bath-toilet') {
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2 : 1.1;
    ctx.fillStyle = '#f8fafc';
    // Rear tank
    ctx.fillRect(-w * 0.48, -d * 0.48, w * 0.96, d * 0.28);
    ctx.strokeRect(-w * 0.48, -d * 0.48, w * 0.96, d * 0.28);
    // Oval bowl
    ctx.beginPath();
    ctx.ellipse(0, d * 0.14, w * 0.44, d * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Inner bowl ring
    ctx.beginPath();
    ctx.ellipse(0, d * 0.14, w * 0.28, d * 0.21, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  } else if (item.assetId === 'bath-vanity' || item.assetId === 'bath-double-vanity') {
    const isDouble = item.assetId === 'bath-double-vanity';
    ctx.fillStyle = '#f1efe9';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Basins
    const basinXs = isDouble ? [-w * 0.25, w * 0.25] : [0];
    for (const bx of basinXs) {
      ctx.beginPath();
      ctx.ellipse(bx, d * 0.04, isDouble ? w * 0.15 : w * 0.24, d * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Faucet dot
      ctx.beginPath();
      ctx.arc(bx, -d * 0.32, Math.max(1.5, d * 0.05), 0, Math.PI * 2);
      ctx.fillStyle = '#475569';
      ctx.fill();
    }
  } else if (item.assetId === 'bath-tub') {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Inner rounded basin
    const pad = Math.min(w, d) * 0.12;
    ctx.fillStyle = '#e2edf5';
    ctx.fillRect(-w * 0.5 + pad, -d * 0.5 + pad, w - pad * 2, d - pad * 2);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-w * 0.5 + pad, -d * 0.5 + pad, w - pad * 2, d - pad * 2);
    // Drain circle
    ctx.beginPath();
    ctx.arc(w * 0.31, 0, Math.max(2, d * 0.06), 0, Math.PI * 2);
    ctx.fillStyle = '#64748b';
    ctx.fill();
  } else if (item.assetId === 'bath-shower') {
    ctx.fillStyle = '#e6f0f7';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Diagonal shower pan lines to center drain
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -d * 0.5);
    ctx.lineTo(w * 0.5, d * 0.5);
    ctx.moveTo(w * 0.5, -d * 0.5);
    ctx.lineTo(-w * 0.5, d * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.5, w * 0.06), 0, Math.PI * 2);
    ctx.fillStyle = '#475569';
    ctx.fill();
  } else if (item.assetId === 'storage-bookshelf') {
    ctx.fillStyle = hexToRgba(color, 0.8);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.9;
    for (const sx of [-w * 0.25, 0, w * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(sx, -d * 0.45);
      ctx.lineTo(sx, d * 0.45);
      ctx.stroke();
    }
  } else if (item.assetId === 'storage-wardrobe') {
    ctx.fillStyle = hexToRgba(color, 0.88);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Double closet door split + diagonal hanger lines
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -d * 0.5);
    ctx.lineTo(0, d * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, 0);
    ctx.lineTo(w * 0.46, 0);
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (item.assetId === 'kitchen-cab-lower') {
    ctx.fillStyle = '#ede9e0';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, d * 0.25);
    ctx.lineTo(0, d * 0.5);
    ctx.stroke();
    ctx.fillRect(-w * 0.35, d * 0.38, w * 0.2, d * 0.08);
    ctx.fillRect(w * 0.15, d * 0.38, w * 0.2, d * 0.08);
  } else if (item.assetId === 'kitchen-cab-stack') {
    ctx.fillStyle = '#ede9e0';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Dashed rear band indicating shallower upper wall cabinet
    const upperD = d * (0.36 / 0.62);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-w * 0.5 + 1, -d * 0.5 + 1, w - 2, upperD);
    ctx.restore();
  } else if (item.assetId === 'kitchen-cab-upper') {
    ctx.save();
    ctx.fillStyle = 'rgba(232, 228, 220, 0.55)';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0284c7';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.restore();
  } else if (item.assetId === 'kitchen-cab-sink') {
    ctx.fillStyle = '#ede9e0';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Double stainless bowls + drains + faucet dot
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.9;
    ctx.fillRect(-w * 0.34, -d * 0.24, w * 0.3, d * 0.58);
    ctx.strokeRect(-w * 0.34, -d * 0.24, w * 0.3, d * 0.58);
    ctx.fillRect(w * 0.04, -d * 0.24, w * 0.3, d * 0.58);
    ctx.strokeRect(w * 0.04, -d * 0.24, w * 0.3, d * 0.58);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(-w * 0.19, d * 0.05, Math.max(1.5, d * 0.05), 0, Math.PI * 2);
    ctx.arc(w * 0.19, d * 0.05, Math.max(1.5, d * 0.05), 0, Math.PI * 2);
    ctx.arc(0, -d * 0.36, Math.max(1.8, d * 0.06), 0, Math.PI * 2);
    ctx.fill();
  } else if (item.assetId === 'kitchen-fridge') {
    ctx.fillStyle = '#cbd2da';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.4;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, d * 0.22);
    ctx.lineTo(0, d * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.max(7, Math.round(Math.min(w, d) * 0.32))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REF', 0, -d * 0.05);
  } else if (item.assetId === 'kitchen-range') {
    ctx.fillStyle = '#d1d7de';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    for (const bx of [-w * 0.24, w * 0.24]) {
      for (const bz of [-d * 0.2, d * 0.16]) {
        ctx.beginPath();
        ctx.arc(bx, bz, Math.max(2.5, Math.min(w, d) * 0.14), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (item.assetId === 'kitchen-dishwasher') {
    ctx.fillStyle = '#d6dce3';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#334155';
    ctx.font = `700 ${Math.max(6, Math.round(Math.min(w, d) * 0.34))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DW', 0, 0);
  } else if (item.assetId === 'kitchen-microwave') {
    ctx.fillStyle = '#374151';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2 : 1.1;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(w * 0.2, -d * 0.42);
    ctx.lineTo(w * 0.2, d * 0.42);
    ctx.stroke();
  } else if (item.assetId === 'kitchen-knife-block') {
    ctx.fillStyle = '#d6b992';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#5c4028';
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#8d5b34';
    ctx.fillRect(-w * 0.12, -d * 0.36, w * 0.5, d * 0.72);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-w * 0.04, -d * 0.24, w * 0.1, d * 0.48);
  } else if (item.assetId === 'kitchen-coffee-maker') {
    ctx.fillStyle = '#374151';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.beginPath();
    ctx.arc(0, d * 0.16, Math.max(2, Math.min(w, d) * 0.26), 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
  } else if (item.assetId === 'storage-console') {
    ctx.fillStyle = hexToRgba(color, 0.82);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 0.85;
    for (const sx of [-w * 0.17, w * 0.17]) {
      ctx.beginPath();
      ctx.moveTo(sx, -d * 0.5);
      ctx.lineTo(sx, d * 0.5);
      ctx.stroke();
    }
  } else if (item.assetId === 'living-tv-console') {
    ctx.fillStyle = hexToRgba(color, 0.85);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1f2937';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-w * 0.42, -d * 0.14, w * 0.84, Math.max(2.5, d * 0.16));
  } else if (item.assetId === 'living-fireplace') {
    ctx.fillStyle = hexToRgba(color, 0.85);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-w * 0.3, -d * 0.15, w * 0.6, d * 0.58);
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(0, d * 0.14, w * 0.16, d * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.assetId === 'bed-dresser') {
    ctx.fillStyle = hexToRgba(color, 0.86);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, -d * 0.5);
    ctx.lineTo(0, d * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(-w * 0.34, d * 0.36, w * 0.18, d * 0.08);
    ctx.fillRect(w * 0.16, d * 0.36, w * 0.18, d * 0.08);
  } else if (item.assetId === 'shop-workbench') {
    ctx.fillStyle = hexToRgba(color, 0.86);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Pegboard back lip & vise jaw
    ctx.fillStyle = '#475569';
    ctx.fillRect(-w * 0.5, -d * 0.5, w, Math.max(2, d * 0.12));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(w * 0.28, d * 0.38, w * 0.14, d * 0.2);
  } else if (item.assetId === 'shop-tool-chest') {
    ctx.fillStyle = hexToRgba(color, 0.9);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1f2937';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, d * 0.36);
    ctx.lineTo(w * 0.36, d * 0.36);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.fillRect(-w * 0.55, -d * 0.2, w * 0.06, d * 0.4);
  } else if (item.assetId === 'shop-rack') {
    ctx.fillStyle = hexToRgba(color, 0.58);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -d * 0.5);
    ctx.lineTo(w * 0.5, d * 0.5);
    ctx.moveTo(w * 0.5, -d * 0.5);
    ctx.lineTo(-w * 0.5, d * 0.5);
    ctx.stroke();
  } else if (item.assetId === 'shop-table-saw') {
    ctx.fillStyle = hexToRgba(color, 0.85);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Blade slot + rip fence
    ctx.fillStyle = '#111827';
    ctx.fillRect(-1.5, -d * 0.22, 3, d * 0.44);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w * 0.18, -d * 0.48);
    ctx.lineTo(w * 0.18, d * 0.48);
    ctx.stroke();
  } else if (item.assetId === 'garage-car') {
    ctx.fillStyle = hexToRgba(color, 0.82);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2.4 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Cabin & windshield outline (vehicle faces +X by default)
    ctx.fillStyle = 'rgba(186,230,253,0.45)';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.9;
    ctx.fillRect(-w * 0.22, -d * 0.38, w * 0.42, d * 0.76);
    ctx.strokeRect(-w * 0.22, -d * 0.38, w * 0.42, d * 0.76);
    // Subtle front windshield highlight
    ctx.fillStyle = 'rgba(15,23,42,0.28)';
    ctx.fillRect(w * 0.1, -d * 0.36, w * 0.12, d * 0.72);
    // Tires
    ctx.fillStyle = '#0f172a';
    for (const tx of [-w * 0.34, w * 0.24]) {
      ctx.fillRect(tx, -d * 0.54, w * 0.12, d * 0.08);
      ctx.fillRect(tx, d * 0.46, w * 0.12, d * 0.08);
    }
  } else if (item.assetId === 'garden-potting-bench') {
    ctx.fillStyle = hexToRgba(color, 0.84);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#4a3525';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Terracotta pots
    ctx.fillStyle = '#b45309';
    for (const px of [-w * 0.28, -w * 0.08]) {
      ctx.beginPath();
      ctx.arc(px, 0, Math.max(2, d * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4f772d';
    ctx.beginPath();
    ctx.arc(w * 0.24, 0, Math.max(2.5, d * 0.18), 0, Math.PI * 2);
    ctx.fill();
  } else if (item.assetId === 'out-garage') {
    ctx.fillStyle = hexToRgba('#cbd5e1', 0.65);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.8 : 1.8;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Roof ridge line + subtle slope shading
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.stroke();
    // Double bay indicators on front (+Z) edge
    ctx.fillStyle = '#475569';
    ctx.fillRect(-w * 0.42, d * 0.42, w * 0.36, Math.max(3, d * 0.08));
    ctx.fillRect(w * 0.06, d * 0.42, w * 0.36, Math.max(3, d * 0.08));
    if (w >= 48) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GARAGE', 0, -d * 0.16);
    }
  } else if (item.assetId === 'out-shed') {
    ctx.fillStyle = hexToRgba(color, 0.55);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.6 : 1.6;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#4d392b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.stroke();
    if (w >= 40) {
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 8px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SHED', 0, -d * 0.18);
    }
  } else if (item.assetId === 'out-greenhouse') {
    ctx.fillStyle = hexToRgba(color, 0.48);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0369a1';
    ctx.lineWidth = isSelected ? 2.6 : 1.5;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Mullion grid
    ctx.strokeStyle = hexToRgba('#0369a1', 0.45);
    ctx.lineWidth = 0.85;
    for (const fx of [-w * 0.25, 0, w * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(fx, -d * 0.5);
      ctx.lineTo(fx, d * 0.5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.stroke();
  } else if (item.assetId === 'out-pergola') {
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#7c4d2b';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillStyle = hexToRgba(color, 0.16);
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Open rafters
    const slats = 7;
    ctx.lineWidth = 1.0;
    for (let i = 1; i < slats; i++) {
      const rx = -w * 0.5 + (w * i) / slats;
      ctx.beginPath();
      ctx.moveTo(rx, -d * 0.52);
      ctx.lineTo(rx, d * 0.52);
      ctx.stroke();
    }
    // 4 corner posts
    ctx.fillStyle = '#5c381f';
    const ps = Math.max(3, Math.min(w, d) * 0.06);
    for (const px of [-w * 0.46, w * 0.46 - ps]) {
      for (const py of [-d * 0.46, d * 0.46 - ps]) {
        ctx.fillRect(px, py, ps, ps);
      }
    }
  } else if (item.assetId === 'out-porch') {
    ctx.fillStyle = hexToRgba(color, 0.42);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#4a3525';
    ctx.lineWidth = isSelected ? 2.6 : 1.6;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = hexToRgba('#3f2e21', 0.65);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -d * 0.5);
    ctx.lineTo(w * 0.5, d * 0.5);
    ctx.moveTo(w * 0.5, -d * 0.5);
    ctx.lineTo(-w * 0.5, d * 0.5);
    ctx.stroke();
    if (w >= 46) {
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 8px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PORCH', 0, 0);
    }
  } else if (item.assetId === 'outdoor-gas-grill') {
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Center hood
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-w * 0.25, -d * 0.44, w * 0.5, d * 0.88);
    ctx.strokeRect(-w * 0.25, -d * 0.44, w * 0.5, d * 0.88);
  } else if (item.assetId === 'outdoor-offset-smoker') {
    ctx.fillStyle = hexToRgba(color, 0.92);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    // Main barrel + firebox
    ctx.fillRect(-w * 0.48, -d * 0.34, w * 0.68, d * 0.68);
    ctx.strokeRect(-w * 0.48, -d * 0.34, w * 0.68, d * 0.68);
    ctx.fillRect(w * 0.2, -d * 0.28, w * 0.28, d * 0.56);
    ctx.strokeRect(w * 0.2, -d * 0.28, w * 0.28, d * 0.56);
    // Chimney stack dot
    ctx.beginPath();
    ctx.arc(-w * 0.4, -d * 0.12, Math.max(2, d * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = '#64748b';
    ctx.fill();
  } else if (item.assetId === 'outdoor-kamado') {
    ctx.fillStyle = '#9c6d45';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f2e21';
    ctx.lineWidth = isSelected ? 2.2 : 1.1;
    ctx.fillRect(-w * 0.5, -d * 0.42, w, d * 0.84);
    ctx.strokeRect(-w * 0.5, -d * 0.42, w, d * 0.84);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, d) * 0.38, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.stroke();
  } else if (item.assetId === 'outdoor-picnic-table') {
    ctx.fillStyle = hexToRgba(color, 0.88);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#4a3525';
    ctx.lineWidth = isSelected ? 2.2 : 1.1;
    // Benches
    ctx.fillRect(-w * 0.48, -d * 0.48, w * 0.96, d * 0.18);
    ctx.strokeRect(-w * 0.48, -d * 0.48, w * 0.96, d * 0.18);
    ctx.fillRect(-w * 0.48, d * 0.3, w * 0.96, d * 0.18);
    ctx.strokeRect(-w * 0.48, d * 0.3, w * 0.96, d * 0.18);
    // Tabletop
    ctx.fillRect(-w * 0.48, -d * 0.22, w * 0.96, d * 0.44);
    ctx.strokeRect(-w * 0.48, -d * 0.22, w * 0.96, d * 0.44);
  } else if (item.assetId === 'outdoor-firepit') {
    const r = w * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.82);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = '#ea580c';
    ctx.fill();
  } else if (item.assetId === 'water-pond') {
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.48, d * 0.46, 0, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.62);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2.6 : 1.5;
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#475569';
    ctx.stroke();
    // Ripples
    ctx.strokeStyle = 'rgba(224,242,254,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(-w * 0.08, -d * 0.04, w * 0.22, d * 0.18, 0.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (item.assetId === 'water-stream') {
    ctx.fillStyle = hexToRgba(color, 0.65);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#475569';
    ctx.lineWidth = isSelected ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -d * 0.28);
    ctx.quadraticCurveTo(0, -d * 0.55, w * 0.5, -d * 0.2);
    ctx.lineTo(w * 0.5, d * 0.32);
    ctx.quadraticCurveTo(0, d * 0.05, -w * 0.5, d * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.assetId === 'rock-boulders') {
    ctx.fillStyle = hexToRgba(color, 0.84);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.1;
    for (const [rx, ry, rad] of [
      [-w * 0.18, -d * 0.06, Math.min(w, d) * 0.34],
      [w * 0.22, d * 0.12, Math.min(w, d) * 0.26],
      [w * 0.14, -d * 0.2, Math.min(w, d) * 0.2],
    ] as const) {
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (item.assetId === 'garden-raised-bed') {
    ctx.fillStyle = '#5c4033';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#7c4d2b';
    ctx.lineWidth = isSelected ? 2.8 : 2.5;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    // Veggie plant rows
    ctx.fillStyle = '#4e753e';
    for (const gx of [-w * 0.3, -w * 0.1, w * 0.1, w * 0.3]) {
      for (const gy of [-d * 0.2, d * 0.2]) {
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(2, Math.min(w, d) * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (item.assetId === 'garden-flower-bed') {
    ctx.fillStyle = '#6f523b';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#3f6212';
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    const blooms = ['#f472b6', '#facc15', '#c084fc', '#fb923c', '#f8fafc', '#f472b6'];
    blooms.forEach((c, idx) => {
      const bx = -w * 0.32 + (idx % 3) * w * 0.32;
      const by = idx < 3 ? -d * 0.18 : d * 0.2;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(2.2, Math.min(w, d) * 0.11), 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
  } else if (item.assetId === 'tree-pine') {
    const r = w * 0.5;
    ctx.beginPath();
    const spikes = 12;
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? r : r * 0.72;
      const ang = (i * Math.PI) / spikes;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hexToRgba(color, 0.5);
    ctx.fill();
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e3523';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = '#4a3525';
    ctx.fill();
  } else if (item.assetId === 'storage-closet-shelf') {
    // Dashed wall shelf + horizontal hanging rod bar underneath
    ctx.fillStyle = hexToRgba(color, 0.55);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#475569';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.setLineDash([]);
    // Hanging rod line
    ctx.strokeStyle = isSelected ? '#0284c7' : '#334155';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, d * 0.08);
    ctx.lineTo(w * 0.46, d * 0.08);
    ctx.stroke();
    // Subtle hanger cross-ticks
    ctx.lineWidth = 0.9;
    for (const hx of [-w * 0.25, 0, w * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(hx, d * 0.08 - d * 0.28);
      ctx.lineTo(hx, d * 0.08 + d * 0.28);
      ctx.stroke();
    }
  } else if (item.assetId === 'util-water-heater') {
    const r = Math.min(w, d) * 0.46;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.88);
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.max(6, Math.round(r * 0.65))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WH', 0, 0);
  } else if (item.assetId === 'util-washer-dryer') {
    ctx.fillStyle = hexToRgba(color, 0.9);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.beginPath();
    ctx.moveTo(0, -d * 0.5);
    ctx.lineTo(0, d * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.max(6, Math.round(Math.min(w * 0.25, d * 0.36)))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('W', -w * 0.25, 0);
    ctx.fillText('D', w * 0.25, 0);
  } else if (item.assetId === 'util-washer-dryer-stack') {
    ctx.fillStyle = hexToRgba(color, 0.9);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#1e293b';
    ctx.font = `700 ${Math.max(6, Math.round(Math.min(w, d) * 0.3))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('W/D', 0, 0);
  } else if (item.assetId === 'util-furnace') {
    ctx.fillStyle = hexToRgba(color, 0.88);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -d * 0.48);
    ctx.lineTo(w * 0.48, d * 0.48);
    ctx.moveTo(w * 0.48, -d * 0.48);
    ctx.lineTo(-w * 0.48, d * 0.48);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${Math.max(6, Math.round(Math.min(w, d) * 0.28))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HVAC', 0, 0);
  } else if (item.assetId === 'util-ac-condenser') {
    ctx.fillStyle = hexToRgba(color, 0.85);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#1e293b';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, d) * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.24, 0);
    ctx.lineTo(w * 0.24, 0);
    ctx.moveTo(0, -d * 0.24);
    ctx.lineTo(0, d * 0.24);
    ctx.stroke();
  } else if (item.assetId === 'util-garden-hose') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2 : 1.1;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.beginPath();
    ctx.arc(0, 0.08 * d, Math.min(w, d) * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.92);
    ctx.fill();
    ctx.strokeStyle = '#14532d';
    ctx.stroke();
  } else if (item.assetId === 'util-utility-sink') {
    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w * 0.36, -d * 0.3, w * 0.72, d * 0.64);
    ctx.beginPath();
    ctx.arc(0, d * 0.02, Math.max(1.8, Math.min(w, d) * 0.08), 0, Math.PI * 2);
    ctx.fillStyle = '#475569';
    ctx.fill();
  } else if (item.assetId === 'util-electrical-panel') {
    ctx.fillStyle = hexToRgba(color, 0.92);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#0f172a';
    ctx.lineWidth = isSelected ? 2 : 1.2;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-w * 0.14, -d * 0.25, w * 0.28, d * 0.5);
  } else {
    ctx.fillStyle = hexToRgba(color, 0.72);
    ctx.strokeStyle = isSelected ? '#0ea5e9' : '#334155';
    ctx.lineWidth = isSelected ? 2.2 : 1.1;
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.strokeRect(-w * 0.5, -d * 0.5, w, d);
  }

  // Front direction indicator tick when selected
  if (isSelected) {
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, d * 0.5 + 8);
    ctx.stroke();
  }

  ctx.restore();
}

export const Editor2D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const activeLevel = useProjectStore((s) => s.activeLevel);
  const activeTool = useProjectStore((s) => s.activeTool);
  const placingAssetId = useProjectStore((s) => s.placingAssetId);
  const placingRotationY = useProjectStore((s) => s.placingRotationY);
  const placingDoorHinge = useProjectStore((s) => s.placingDoorHinge);
  const placingDoorStyle = useProjectStore((s) => s.placingDoorStyle);
  const parcelFitVersion = useProjectStore((s) => s.parcelFitVersion);
  const selection = useProjectStore((s) => s.selection);

  const setActiveLevel = useProjectStore((s) => s.setActiveLevel);
  const setActiveTool = useProjectStore((s) => s.setActiveTool);
  const setPlacingDoorStyle = useProjectStore((s) => s.setPlacingDoorStyle);
  const setSelection = useProjectStore((s) => s.setSelection);
  const pushHistorySnapshot = useProjectStore((s) => s.pushHistorySnapshot);
  const addWall = useProjectStore((s) => s.addWall);
  const updateWallEndpoints = useProjectStore((s) => s.updateWallEndpoints);
  const addOpening = useProjectStore((s) => s.addOpening);
  const updateOpening = useProjectStore((s) => s.updateOpening);
  const addRoom = useProjectStore((s) => s.addRoom);
  const addStaircase = useProjectStore((s) => s.addStaircase);
  const updateStaircase = useProjectStore((s) => s.updateStaircase);
  const addHardscape = useProjectStore((s) => s.addHardscape);
  const addPlacedItem = useProjectStore((s) => s.addPlacedItem);
  const updatePlacedItem = useProjectStore((s) => s.updatePlacedItem);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const [camera, setCamera] = useState<Camera2D>({ panX: 0, panZ: 0, ppm: 26 });
  const [cursorWorld, setCursorWorld] = useState<Point2D | null>(null);
  const [wallChainStart, setWallChainStart] = useState<Point2D | null>(null);
  const [polyPoints, setPolyPoints] = useState<Point2D[]>([]);
  const [spacePressed, setSpacePressed] = useState(false);

  const dragRef = useRef<DragState | null>(null);
  const hasAutoFitRef = useRef(false);
  const lastFitVersionRef = useRef(0);

  // Clear in-progress drawing chains when switching tools or floor levels
  useEffect(() => {
    setWallChainStart(null);
    setPolyPoints([]);
  }, [activeLevel, activeTool]);

  // Spacebar pan modifier
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
      if (e.key === 'Escape') {
        setWallChainStart(null);
        setPolyPoints([]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // ResizeObserver for crisp high-DPI canvas
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.floor(entry.contentRect.width));
        const h = Math.max(100, Math.floor(entry.contentRect.height));
        setCanvasSize({ width: w, height: h });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const zoomToFit = useCallback(() => {
    const bounds = project.landscape.parcelBounds;
    const bw = Math.max(12, bounds.maxX - bounds.minX);
    const bd = Math.max(12, bounds.maxZ - bounds.minZ);
    const pad = 0.86;
    const ppmX = (canvasSize.width * pad) / bw;
    const ppmZ = (canvasSize.height * pad) / bd;
    const nextPpm = Math.max(2.0, Math.min(80, Math.min(ppmX, ppmZ)));
    setCamera({
      panX: (bounds.minX + bounds.maxX) * 0.5,
      panZ: (bounds.minZ + bounds.maxZ) * 0.5,
      ppm: nextPpm,
    });
  }, [canvasSize.height, canvasSize.width, project.landscape.parcelBounds]);

  // Auto-fit once container has measured size
  useEffect(() => {
    if (!hasAutoFitRef.current && canvasSize.width > 120 && canvasSize.height > 120) {
      hasAutoFitRef.current = true;
      zoomToFit();
    }
  }, [canvasSize.height, canvasSize.width, zoomToFit]);

  // Re-fit when a lot preset requests it via parcelFitVersion
  useEffect(() => {
    if (parcelFitVersion > 0 && parcelFitVersion !== lastFitVersionRef.current) {
      lastFitVersionRef.current = parcelFitVersion;
      zoomToFit();
    }
  }, [parcelFitVersion, zoomToFit]);

  const worldToScreen = useCallback(
    (wx: number, wz: number): { sx: number; sy: number } => ({
      sx: canvasSize.width * 0.5 + (wx - camera.panX) * camera.ppm,
      sy: canvasSize.height * 0.5 + (wz - camera.panZ) * camera.ppm,
    }),
    [camera, canvasSize],
  );

  const screenToWorld = useCallback(
    (sx: number, sy: number): Point2D => ({
      x: (sx - canvasSize.width * 0.5) / camera.ppm + camera.panX,
      z: (sy - canvasSize.height * 0.5) / camera.ppm + camera.panZ,
    }),
    [camera, canvasSize],
  );

  const getSnappedPoint = useCallback(
    (rawWorld: Point2D, excludeWallId?: string): Point2D => {
      const cornerSnapTol = Math.max(0.28, 12 / camera.ppm);
      const levelWalls = project.walls.filter((w) => normalizeLevel(w.level) === activeLevel);
      const nearest = findNearestEndpoint(rawWorld, levelWalls, cornerSnapTol, excludeWallId);
      if (nearest) return nearest;
      return snapPointToGrid(rawWorld, project.settings.gridSize, project.settings.snapToGrid);
    },
    [activeLevel, camera.ppm, project.settings.gridSize, project.settings.snapToGrid, project.walls],
  );

  const findNearestWallHit = useCallback(
    (worldPt: Point2D, maxDistMeters: number): { wall: Wall; along: number; closest: Point2D; dist: number } | null => {
      let best: { wall: Wall; along: number; closest: Point2D; dist: number } | null = null;
      for (const wall of project.walls) {
        if (normalizeLevel(wall.level) !== activeLevel) continue;
        const proj = projectPointOnSegment(worldPt, wall.start, wall.end);
        const tol = Math.max(maxDistMeters, wall.thickness * 0.75 + 0.12);
        if (proj.dist <= tol && (!best || proj.dist < best.dist)) {
          best = { wall, along: proj.along, closest: proj.closest, dist: proj.dist };
        }
      }
      return best;
    },
    [activeLevel, project.walls],
  );

  // Main render pass
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvasSize.width * dpr);
    canvas.height = Math.floor(canvasSize.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Crisp architectural paper background (subtle cool tint on Basement level)
    ctx.fillStyle = activeLevel === 'basement' ? '#e6edf5' : '#eef2f6';
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    // Parcel lawn tint & property boundary
    const pb = project.landscape.parcelBounds;
    const pTopLeft = worldToScreen(pb.minX, pb.minZ);
    const pBotRight = worldToScreen(pb.maxX, pb.maxZ);
    const groundMat = resolveMaterial(project, project.landscape.terrain.groundMaterialId);
    ctx.fillStyle = hexToRgba(groundMat.color, 0.14);
    ctx.fillRect(
      pTopLeft.sx,
      pTopLeft.sy,
      pBotRight.sx - pTopLeft.sx,
      pBotRight.sy - pTopLeft.sy,
    );

    // 2. Adaptive Drafting Grid (scales cleanly up to 5-acre parcels)
    const gridStep = Math.max(0.1, project.settings.gridSize);
    let majorStep =
      project.units === 'imperial' ? Math.max(gridStep, 1.2192) : Math.max(gridStep, 1.0);
    while (majorStep * camera.ppm < 26 && majorStep < 200) {
      majorStep *= 2;
    }
    const majorEvery = Math.max(1, Math.round(majorStep / gridStep));
    const drawMinor = gridStep * camera.ppm >= 10;
    const stepStride = drawMinor ? 1 : majorEvery;

    const minWorld = screenToWorld(0, 0);
    const maxWorld = screenToWorld(canvasSize.width, canvasSize.height);
    const startIdxX = Math.floor(minWorld.x / (gridStep * stepStride)) * stepStride;
    const endIdxX = Math.ceil(maxWorld.x / (gridStep * stepStride)) * stepStride;
    const startIdxZ = Math.floor(minWorld.z / (gridStep * stepStride)) * stepStride;
    const endIdxZ = Math.ceil(maxWorld.z / (gridStep * stepStride)) * stepStride;

    for (let i = startIdxX; i <= endIdxX; i += stepStride) {
      const isMajor = i % majorEvery === 0;
      if (!isMajor && !drawMinor) continue;
      const sx = worldToScreen(i * gridStep, 0).sx;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, canvasSize.height);
      ctx.strokeStyle = isMajor ? 'rgba(71, 85, 105, 0.22)' : 'rgba(100, 116, 139, 0.10)';
      ctx.lineWidth = isMajor ? 1 : 0.6;
      ctx.stroke();
    }
    for (let j = startIdxZ; j <= endIdxZ; j += stepStride) {
      const isMajor = j % majorEvery === 0;
      if (!isMajor && !drawMinor) continue;
      const sy = worldToScreen(0, j * gridStep).sy;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(canvasSize.width, sy);
      ctx.strokeStyle = isMajor ? 'rgba(71, 85, 105, 0.22)' : 'rgba(100, 116, 139, 0.10)';
      ctx.lineWidth = isMajor ? 1 : 0.6;
      ctx.stroke();
    }

    // Parcel outline dashed border
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      pTopLeft.sx,
      pTopLeft.sy,
      pBotRight.sx - pTopLeft.sx,
      pBotRight.sy - pTopLeft.sy,
    );
    ctx.restore();

    // Parcel dimension label
    const pw = pb.maxX - pb.minX;
    const pd = pb.maxZ - pb.minZ;
    ctx.fillStyle = '#475569';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `PARCEL ${formatLength(pw, project.units)} × ${formatLength(pd, project.units)} (${formatLotAcresShort(pw * pd, project.units)})`,
      (pTopLeft.sx + pBotRight.sx) * 0.5,
      pTopLeft.sy - 8,
    );

    // 3. Hardscape polygons (Main floor exterior only)
    if (activeLevel === 'main') {
      for (const hs of project.landscape.hardscapes) {
        if (hs.polygon.length < 3) continue;
        const mat = resolveMaterial(project, hs.materialId);
        const isSel = selection?.kind === 'hardscape' && selection.id === hs.id;
        ctx.beginPath();
        hs.polygon.forEach((pt, idx) => {
          const s = worldToScreen(pt.x, pt.z);
          if (idx === 0) ctx.moveTo(s.sx, s.sy);
          else ctx.lineTo(s.sx, s.sy);
        });
        ctx.closePath();
        ctx.fillStyle = hexToRgba(mat.color, 0.62);
        ctx.fill();
        ctx.strokeStyle = isSel ? '#0ea5e9' : '#64748b';
        ctx.lineWidth = isSel ? 2.5 : 1.2;
        ctx.stroke();

        const c = polygonCentroid(hs.polygon);
        const cs = worldToScreen(c.x, c.z);
        ctx.fillStyle = '#334155';
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(hs.name, cs.sx, cs.sy);
      }
    }

    // 3b. Cross-level architectural reference underlay
    if (activeLevel === 'basement') {
      // Faint main-floor rooms + dashed main-floor walls so basement aligns upstairs
      for (const room of project.rooms) {
        if (normalizeLevel(room.level) !== 'main' || room.polygon.length < 3) continue;
        ctx.beginPath();
        room.polygon.forEach((pt, idx) => {
          const s = worldToScreen(pt.x, pt.z);
          if (idx === 0) ctx.moveTo(s.sx, s.sy);
          else ctx.lineTo(s.sx, s.sy);
        });
        ctx.closePath();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.fill();
      }
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
      ctx.lineWidth = 1.6;
      for (const w of project.walls) {
        if (normalizeLevel(w.level) !== 'main') continue;
        const s1 = worldToScreen(w.start.x, w.start.z);
        const s2 = worldToScreen(w.end.x, w.end.z);
        ctx.beginPath();
        ctx.moveTo(s1.sx, s1.sy);
        ctx.lineTo(s2.sx, s2.sy);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Faint dashed outline of basement walls when editing Main floor
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
      ctx.lineWidth = 1.3;
      for (const w of project.walls) {
        if (normalizeLevel(w.level) !== 'basement') continue;
        const s1 = worldToScreen(w.start.x, w.start.z);
        const s2 = worldToScreen(w.end.x, w.end.z);
        ctx.beginPath();
        ctx.moveTo(s1.sx, s1.sy);
        ctx.lineTo(s2.sx, s2.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Room floor polygons on activeLevel
    for (const room of project.rooms) {
      if (normalizeLevel(room.level) !== activeLevel) continue;
      if (room.polygon.length < 3) continue;
      const mat = resolveMaterial(project, room.floorMaterialId);
      const isSel = selection?.kind === 'room' && selection.id === room.id;
      ctx.beginPath();
      room.polygon.forEach((pt, idx) => {
        const s = worldToScreen(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(s.sx, s.sy);
        else ctx.lineTo(s.sx, s.sy);
      });
      ctx.closePath();
      ctx.fillStyle = hexToRgba(mat.color, isSel ? 0.56 : 0.36);
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      const c = polygonCentroid(room.polygon);
      const cs = worldToScreen(c.x, c.z);
      const area = polygonArea(room.polygon);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(room.name.toUpperCase(), cs.sx, cs.sy - 7);
      ctx.fillStyle = '#475569';
      ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(formatArea(area, project.units), cs.sx, cs.sy + 7);
    }

    // 5. Decor (activeLevel) & Foliage (main only) CAD symbols
    const sortedDecor = [...project.decor]
      .filter((d) => normalizeLevel(d.level) === activeLevel)
      .sort((a, b) => getDecorDrawLayer(a) - getDecorDrawLayer(b));
    for (const item of sortedDecor) {
      const s = worldToScreen(item.position.x, item.position.z);
      ctx.save();
      ctx.translate(s.sx, s.sy);
      drawFurnitureSymbol(ctx, item, camera.ppm, selection?.kind === 'decor' && selection.id === item.id);
      ctx.restore();
    }
    if (activeLevel === 'main') {
      for (const item of project.landscape.foliage) {
        const s = worldToScreen(item.position.x, item.position.z);
        ctx.save();
        ctx.translate(s.sx, s.sy);
        drawFurnitureSymbol(ctx, item, camera.ppm, selection?.kind === 'foliage' && selection.id === item.id);
        ctx.restore();
      }
    }

    // 5b. Staircases connecting Main ↔ Basement (visible on both levels)
    for (const stair of project.stairs ?? []) {
      const s = worldToScreen(stair.position.x, stair.position.z);
      ctx.save();
      ctx.translate(s.sx, s.sy);
      drawStairSymbol(
        ctx,
        stair,
        camera.ppm,
        activeLevel,
        selection?.kind === 'stair' && selection.id === stair.id,
        false,
      );
      ctx.restore();
    }

    // 6. Walls on activeLevel as crisp dark architectural poches with interior/exterior accents
    for (const wall of project.walls) {
      if (normalizeLevel(wall.level) !== activeLevel) continue;
      const len = wallLength(wall);
      if (len < 0.02) continue;
      const isSel = selection?.kind === 'wall' && selection.id === wall.id;
      const s1 = worldToScreen(wall.start.x, wall.start.z);
      const s2 = worldToScreen(wall.end.x, wall.end.z);
      const dx = s2.sx - s1.sx;
      const dy = s2.sy - s1.sy;
      const angle = Math.atan2(dy, dx);
      const pxLen = Math.hypot(dx, dy);
      const pxThick = Math.max(5, wall.thickness * camera.ppm);

      const intMat = resolveMaterial(project, wall.interiorPaintId);
      const extMat = resolveMaterial(project, wall.exteriorPaintId);

      ctx.save();
      ctx.translate(s1.sx, s1.sy);
      ctx.rotate(angle);

      // Core structural poche
      ctx.fillStyle = isSel ? '#0c4a6e' : '#1e293b';
      ctx.fillRect(0, -pxThick * 0.5, pxLen, pxThick);

      // Subtle interior (+Z) & exterior (-Z) color bands
      const band = Math.min(2.5, pxThick * 0.28);
      ctx.fillStyle = intMat.color;
      ctx.fillRect(0, pxThick * 0.5 - band, pxLen, band);
      ctx.fillStyle = extMat.color;
      ctx.fillRect(0, -pxThick * 0.5, pxLen, band);

      // Crisp border outline
      ctx.strokeStyle = isSel ? '#38bdf8' : '#0f172a';
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.strokeRect(0, -pxThick * 0.5, pxLen, pxThick);

      ctx.restore();

      // Right-side-up dimension callout
      if (project.settings.showDimensions && pxLen >= 42) {
        const midX = (s1.sx + s2.sx) * 0.5;
        const midY = (s1.sy + s2.sy) * 0.5;
        const nx = -dy / pxLen;
        const ny = dx / pxLen;
        const labelOffset = pxThick * 0.5 + 14;
        const lx = midX - nx * labelOffset;
        const ly = midY - ny * labelOffset;

        let textAngle = angle;
        if (textAngle > Math.PI * 0.5 || textAngle < -Math.PI * 0.5) {
          textAngle += Math.PI;
        }
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(textAngle);
        const label = formatLength(len, project.units);
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = isSel ? '#0284c7' : 'rgba(255,255,255,0.88)';
        ctx.fillRect(-tw * 0.5 - 4, -7, tw + 8, 14);
        ctx.fillStyle = isSel ? '#ffffff' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }

      // Interior side indicator when selected
      if (isSel) {
        const midX = (s1.sx + s2.sx) * 0.5;
        const midY = (s1.sy + s2.sy) * 0.5;
        const nx = -dy / pxLen;
        const ny = dx / pxLen;
        ctx.fillStyle = '#0284c7';
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('INT', midX + nx * (pxThick * 0.5 + 12), midY + ny * (pxThick * 0.5 + 12));
      }
    }

    // 7. Parametric Openings on activeLevel (cut cleanly into walls)
    for (const op of project.openings) {
      const wall = project.walls.find((w) => w.id === op.wallId);
      if (!wall || normalizeLevel(wall.level) !== activeLevel) continue;
      const len = wallLength(wall);
      if (len < 0.05) continue;
      const isSel = selection?.kind === 'opening' && selection.id === op.id;

      const s1 = worldToScreen(wall.start.x, wall.start.z);
      const s2 = worldToScreen(wall.end.x, wall.end.z);
      const angle = Math.atan2(s2.sy - s1.sy, s2.sx - s1.sx);
      const pxThick = Math.max(5, wall.thickness * camera.ppm);
      const opCenter = op.offset * camera.ppm;
      const opW = op.width * camera.ppm;

      ctx.save();
      ctx.translate(s1.sx, s1.sy);
      ctx.rotate(angle);

      // Clear wall opening gap
      ctx.fillStyle = activeLevel === 'basement' ? '#e6edf5' : '#eef2f6';
      ctx.fillRect(opCenter - opW * 0.5, -pxThick * 0.5 - 1.5, opW, pxThick + 3);

      if (op.type === 'door') {
        const hingeLeft = op.swing !== 'right';
        const swingSide: DoorSwingSide = op.swingSide ?? 'in';
        const doorStyle: DoorStyle = op.doorStyle ?? 'standard';
        const isDouble = doorStyle === 'standard' && opW >= 1.45 * camera.ppm;
        drawDoorSymbol(
          ctx,
          opCenter,
          opW,
          pxThick,
          hingeLeft,
          swingSide,
          isDouble,
          isSel,
          false,
          doorStyle,
        );
      } else {
        // Window glazing lines
        ctx.strokeStyle = isSel ? '#0ea5e9' : '#0284c7';
        ctx.lineWidth = isSel ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.moveTo(opCenter - opW * 0.5, -2);
        ctx.lineTo(opCenter + opW * 0.5, -2);
        ctx.moveTo(opCenter - opW * 0.5, 2);
        ctx.lineTo(opCenter + opW * 0.5, 2);
        ctx.stroke();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(opCenter - opW * 0.5, -pxThick * 0.5, opW, pxThick);
      }

      if (isSel) {
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.arc(opCenter, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 8. Selected wall endpoint drag handles
    if (selection?.kind === 'wall') {
      const wall = project.walls.find((w) => w.id === selection.id);
      if (wall) {
        for (const pt of [wall.start, wall.end]) {
          const s = worldToScreen(pt.x, pt.z);
          ctx.beginPath();
          ctx.arc(s.sx, s.sy, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#0ea5e9';
          ctx.stroke();
        }
      }
    }

    // 9. Active tool live ghost previews
    if (cursorWorld) {
      const snapped = getSnappedPoint(cursorWorld);

      if (activeTool === 'wall') {
        const sp = worldToScreen(snapped.x, snapped.z);
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0ea5e9';
        ctx.fill();

        if (wallChainStart) {
          const s1 = worldToScreen(wallChainStart.x, wallChainStart.z);
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = Math.max(4, 0.1524 * camera.ppm);
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.moveTo(s1.sx, s1.sy);
          ctx.lineTo(sp.sx, sp.sy);
          ctx.stroke();
          ctx.setLineDash([]);

          const d = distance2D(wallChainStart, snapped);
          const mx = (s1.sx + sp.sx) * 0.5;
          const my = (s1.sy + sp.sy) * 0.5;
          const label = formatLength(d, project.units);
          ctx.fillStyle = '#0284c7';
          ctx.fillRect(mx - 28, my - 22, 56, 18);
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, mx, my - 13);
        }
      } else if (activeTool === 'door' || activeTool === 'window') {
        const hit = findNearestWallHit(cursorWorld, activeTool === 'door' ? 1.1 : 0.65);
        if (hit) {
          const len = wallLength(hit.wall);
          const defaultW =
            activeTool === 'door'
              ? placingDoorStyle === 'garage'
                ? len >= 6.0
                  ? 4.8768
                  : Math.min(2.7432, len * 0.78)
                : placingDoorStyle === 'sliding'
                  ? Math.min(1.8288, len * 0.7)
                  : Math.min(0.9144, len * 0.6)
              : Math.min(1.524, len * 0.6);
          const clamped = clampOpeningToWall(hit.along, defaultW, len);
          const s1 = worldToScreen(hit.wall.start.x, hit.wall.start.z);
          const angle = -wallAngle(hit.wall);
          const pxW = defaultW * camera.ppm;
          const pxThick = Math.max(8, hit.wall.thickness * camera.ppm + 4);
          ctx.save();
          ctx.translate(s1.sx, s1.sy);
          ctx.rotate(angle);
          ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 2;
          ctx.fillRect(clamped * camera.ppm - pxW * 0.5, -pxThick * 0.5, pxW, pxThick);
          ctx.strokeRect(clamped * camera.ppm - pxW * 0.5, -pxThick * 0.5, pxW, pxThick);
          if (activeTool === 'door') {
            const swingSide = getWallCursorSide(cursorWorld, hit.wall);
            drawDoorSymbol(
              ctx,
              clamped * camera.ppm,
              pxW,
              pxThick,
              placingDoorHinge !== 'right',
              swingSide,
              false,
              true,
              true,
              placingDoorStyle,
            );
          }
          ctx.restore();
        }
      } else if (activeTool === 'room' || activeTool === 'hardscape') {
        if (polyPoints.length > 0) {
          ctx.beginPath();
          polyPoints.forEach((pt, idx) => {
            const s = worldToScreen(pt.x, pt.z);
            if (idx === 0) ctx.moveTo(s.sx, s.sy);
            else ctx.lineTo(s.sx, s.sy);
          });
          const curS = worldToScreen(snapped.x, snapped.z);
          ctx.lineTo(curS.sx, curS.sy);
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          for (let i = 0; i < polyPoints.length; i++) {
            const s = worldToScreen(polyPoints[i].x, polyPoints[i].z);
            ctx.beginPath();
            ctx.arc(s.sx, s.sy, i === 0 ? 6 : 4, 0, Math.PI * 2);
            ctx.fillStyle = i === 0 ? '#0284c7' : '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
        }
      } else if (activeTool === 'stair') {
        const s = worldToScreen(snapped.x, snapped.z);
        ctx.save();
        ctx.translate(s.sx, s.sy);
        drawStairSymbol(
          ctx,
          {
            id: 'ghost-stair',
            position: snapped,
            width: 1.0668,
            length: 3.3528,
            rotationY: placingRotationY,
            railings: 'both',
            topGuardrail: true,
          },
          camera.ppm,
          activeLevel,
          true,
          true,
        );
        ctx.restore();
      } else if ((activeTool === 'place-decor' || activeTool === 'place-foliage') && placingAssetId) {
        const s = worldToScreen(snapped.x, snapped.z);
        ctx.save();
        ctx.translate(s.sx, s.sy);
        ctx.globalAlpha = 0.65;
        drawFurnitureSymbol(
          ctx,
          {
            id: 'ghost',
            assetId: placingAssetId,
            position: { x: snapped.x, y: 0, z: snapped.z },
            rotationY: placingRotationY,
            scale: 1,
            snapTarget: 'floor',
          },
          camera.ppm,
          true,
        );
        ctx.restore();
      }
    }
  }, [
    activeLevel,
    activeTool,
    camera,
    canvasSize,
    cursorWorld,
    findNearestWallHit,
    getSnappedPoint,
    placingAssetId,
    placingDoorHinge,
    placingDoorStyle,
    placingRotationY,
    polyPoints,
    project,
    screenToWorld,
    selection,
    wallChainStart,
    worldToScreen,
  ]);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy } = getPointerCoords(e);
    const world = screenToWorld(sx, sy);

    // Right click cancels drawing chain
    if (e.button === 2) {
      if (wallChainStart || polyPoints.length > 0) {
        setWallChainStart(null);
        setPolyPoints([]);
        return;
      }
      if (activeTool !== 'select') {
        setActiveTool('select');
        return;
      }
    }

    // Panning via middle button, right button, or spacebar
    if (e.button === 1 || e.button === 2 || spacePressed) {
      dragRef.current = {
        kind: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        origPanX: camera.panX,
        origPanZ: camera.panZ,
      };
      return;
    }

    if (activeTool === 'wall') {
      const snapped = getSnappedPoint(world);
      if (!wallChainStart) {
        setWallChainStart(snapped);
      } else if (distance2D(wallChainStart, snapped) >= 0.25) {
        addWall(wallChainStart, snapped);
        setWallChainStart(snapped);
      }
      return;
    }

    if (activeTool === 'door' || activeTool === 'window') {
      const hit = findNearestWallHit(world, activeTool === 'door' ? 1.1 : 0.75);
      if (hit) {
        if (activeTool === 'door') {
          const swingSide = getWallCursorSide(world, hit.wall);
          addOpening(hit.wall.id, 'door', hit.along, {
            swing: placingDoorHinge,
            swingSide,
            doorStyle: placingDoorStyle,
          });
        } else {
          addOpening(hit.wall.id, 'window', hit.along);
        }
      }
      return;
    }

    if (activeTool === 'room' || activeTool === 'hardscape') {
      const snapped = getSnappedPoint(world);
      if (polyPoints.length >= 3) {
        const firstScreen = worldToScreen(polyPoints[0].x, polyPoints[0].z);
        if (Math.hypot(sx - firstScreen.sx, sy - firstScreen.sy) <= 14) {
          if (activeTool === 'room') addRoom(polyPoints);
          else addHardscape(polyPoints);
          setPolyPoints([]);
          return;
        }
      }
      setPolyPoints((prev) => [...prev, snapped]);
      return;
    }

    if (activeTool === 'stair') {
      const snapped = getSnappedPoint(world);
      addStaircase(snapped.x, snapped.z, placingRotationY);
      return;
    }

    if ((activeTool === 'place-decor' || activeTool === 'place-foliage') && placingAssetId) {
      const snapped = getSnappedPoint(world);
      const itemKind = activeTool === 'place-decor' ? 'decor' : 'foliage';
      addPlacedItem(itemKind, placingAssetId, snapped.x, snapped.z, placingRotationY);
      return;
    }

    // === SELECT TOOL HIT-TESTING ===
    // 1. Selected wall endpoint drag handles
    if (selection?.kind === 'wall') {
      const wall = project.walls.find(
        (w) => w.id === selection.id && normalizeLevel(w.level) === activeLevel,
      );
      if (wall) {
        for (const ep of ['start', 'end'] as const) {
          const hs = worldToScreen(wall[ep].x, wall[ep].z);
          if (Math.hypot(sx - hs.sx, sy - hs.sy) <= 12) {
            pushHistorySnapshot();
            dragRef.current = { kind: 'wall-endpoint', wallId: wall.id, endpoint: ep };
            return;
          }
        }
      }
    }

    // 1b. Staircases (selectable & draggable on both Main and Basement levels)
    for (let i = (project.stairs ?? []).length - 1; i >= 0; i--) {
      const st = project.stairs![i];
      const { lx, lz } = worldToStairLocal(st, world.x, world.z);
      if (Math.abs(lx) <= st.width * 0.5 + 0.14 && Math.abs(lz) <= st.length * 0.5 + 0.14) {
        setSelection({ kind: 'stair', id: st.id });
        pushHistorySnapshot();
        dragRef.current = {
          kind: 'stair',
          stairId: st.id,
          offsetX: st.position.x - world.x,
          offsetZ: st.position.z - world.z,
        };
        return;
      }
    }

    // 2. Openings on activeLevel
    let bestOpening: { op: Opening; dist: number } | null = null;
    for (const op of project.openings) {
      const wall = project.walls.find((w) => w.id === op.wallId);
      if (!wall || normalizeLevel(wall.level) !== activeLevel) continue;
      const len = wallLength(wall);
      if (len < 0.05) continue;
      const ux = (wall.end.x - wall.start.x) / len;
      const uz = (wall.end.z - wall.start.z) / len;
      const cx = wall.start.x + ux * op.offset;
      const cz = wall.start.z + uz * op.offset;
      const proj = projectPointOnSegment(
        world,
        { x: cx - ux * op.width * 0.5, z: cz - uz * op.width * 0.5 },
        { x: cx + ux * op.width * 0.5, z: cz + uz * op.width * 0.5 },
      );
      if (proj.dist <= wall.thickness * 0.7 + 0.16 && (!bestOpening || proj.dist < bestOpening.dist)) {
        bestOpening = { op, dist: proj.dist };
      }
    }
    if (bestOpening) {
      setSelection({ kind: 'opening', id: bestOpening.op.id });
      pushHistorySnapshot();
      dragRef.current = {
        kind: 'opening',
        openingId: bestOpening.op.id,
        wallId: bestOpening.op.wallId,
      };
      return;
    }

    // 3. Decor (activeLevel) & Foliage (main only)
    const testItemList = (list: PlacedItem[], kind: 'decor' | 'foliage'): PlacedItem | null => {
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        const meta = getAssetMeta(item.assetId);
        const rx = ((meta?.width ?? 1) * item.scale) * 0.55;
        const rz = ((meta?.depth ?? 1) * item.scale) * 0.55;
        const dx = world.x - item.position.x;
        const dz = world.z - item.position.z;
        const cos = Math.cos(item.rotationY);
        const sin = Math.sin(item.rotationY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) <= rx && Math.abs(lz) <= rz) {
          void kind;
          return item;
        }
      }
      return null;
    };

    if (activeLevel === 'main') {
      const hitFoliage = testItemList(project.landscape.foliage, 'foliage');
      if (hitFoliage) {
        setSelection({ kind: 'foliage', id: hitFoliage.id });
        pushHistorySnapshot();
        dragRef.current = {
          kind: 'item',
          itemKind: 'foliage',
          itemId: hitFoliage.id,
          assetId: hitFoliage.assetId,
          snapTarget: hitFoliage.snapTarget,
          origY: hitFoliage.position.y,
          offsetX: hitFoliage.position.x - world.x,
          offsetZ: hitFoliage.position.z - world.z,
        };
        return;
      }
    }
    // Hit-test decor on activeLevel by layer descending (wall-hung > surface > floor > rugs)
    const decorLayers = [3, 2, 1, 0];
    let hitDecor: PlacedItem | null = null;
    for (const layer of decorLayers) {
      const group = project.decor.filter(
        (d) => normalizeLevel(d.level) === activeLevel && getDecorDrawLayer(d) === layer,
      );
      const hit = testItemList(group, 'decor');
      if (hit) {
        hitDecor = hit;
        break;
      }
    }
    if (hitDecor) {
      setSelection({ kind: 'decor', id: hitDecor.id });
      pushHistorySnapshot();
      dragRef.current = {
        kind: 'item',
        itemKind: 'decor',
        itemId: hitDecor.id,
        assetId: hitDecor.assetId,
        snapTarget: hitDecor.snapTarget,
        origY: hitDecor.position.y,
        offsetX: hitDecor.position.x - world.x,
        offsetZ: hitDecor.position.z - world.z,
      };
      return;
    }

    // 4. Walls on activeLevel
    const wallHit = findNearestWallHit(world, 0.25);
    if (wallHit) {
      setSelection({ kind: 'wall', id: wallHit.wall.id });
      return;
    }

    // 5. Rooms on activeLevel
    for (let i = project.rooms.length - 1; i >= 0; i--) {
      if (
        normalizeLevel(project.rooms[i].level) === activeLevel &&
        pointInPolygon(world, project.rooms[i].polygon)
      ) {
        setSelection({ kind: 'room', id: project.rooms[i].id });
        return;
      }
    }

    // 6. Hardscapes (main only)
    if (activeLevel === 'main') {
      for (let i = project.landscape.hardscapes.length - 1; i >= 0; i--) {
        if (pointInPolygon(world, project.landscape.hardscapes[i].polygon)) {
          setSelection({ kind: 'hardscape', id: project.landscape.hardscapes[i].id });
          return;
        }
      }
    }

    // Empty click deselects & pans
    setSelection(null);
    dragRef.current = {
      kind: 'pan',
      startScreenX: sx,
      startScreenY: sy,
      origPanX: camera.panX,
      origPanZ: camera.panZ,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy } = getPointerCoords(e);
    const world = screenToWorld(sx, sy);
    setCursorWorld(world);

    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === 'pan') {
      const dx = sx - drag.startScreenX;
      const dy = sy - drag.startScreenY;
      setCamera((prev) => ({
        ...prev,
        panX: drag.origPanX - dx / prev.ppm,
        panZ: drag.origPanZ - dy / prev.ppm,
      }));
      return;
    }

    if (drag.kind === 'wall-endpoint') {
      const wall = project.walls.find((w) => w.id === drag.wallId);
      if (!wall) return;
      const snapped = getSnappedPoint(world, drag.wallId);
      if (drag.endpoint === 'start') {
        if (distance2D(snapped, wall.end) >= 0.3) {
          updateWallEndpoints(wall.id, snapped, wall.end, false);
        }
      } else if (distance2D(wall.start, snapped) >= 0.3) {
        updateWallEndpoints(wall.id, wall.start, snapped, false);
      }
      return;
    }

    if (drag.kind === 'opening') {
      const wall = project.walls.find((w) => w.id === drag.wallId);
      if (!wall) return;
      const proj = projectPointOnSegment(world, wall.start, wall.end);
      updateOpening(drag.openingId, { offset: proj.along }, false);
      return;
    }

    if (drag.kind === 'stair') {
      const snapped = snapPointToGrid(
        { x: world.x + drag.offsetX, z: world.z + drag.offsetZ },
        project.settings.gridSize,
        project.settings.snapToGrid,
      );
      updateStaircase(
        drag.stairId,
        { position: { x: Number(snapped.x.toFixed(3)), z: Number(snapped.z.toFixed(3)) } },
        false,
      );
      return;
    }

    if (drag.kind === 'item') {
      const targetRaw = { x: world.x + drag.offsetX, z: world.z + drag.offsetZ };
      const snapped = snapPointToGrid(
        targetRaw,
        project.settings.gridSize * 0.5,
        project.settings.snapToGrid,
      );
      const nextY =
        drag.snapTarget === 'surface'
          ? (findSurfaceElevationAt(snapped.x, snapped.z, project.decor, drag.itemId, activeLevel) ??
            getAssetMeta(drag.assetId)?.defaultElevationY ??
            0.91)
          : drag.origY;
      updatePlacedItem(
        drag.itemKind,
        drag.itemId,
        {
          position: {
            x: Number(snapped.x.toFixed(3)),
            y: Number(nextY.toFixed(4)),
            z: Number(snapped.z.toFixed(3)),
          },
        },
        false,
      );
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleDoubleClick = () => {
    if ((activeTool === 'room' || activeTool === 'hardscape') && polyPoints.length >= 3) {
      if (activeTool === 'room') addRoom(polyPoints);
      else addHardscape(polyPoints);
      setPolyPoints([]);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = screenToWorld(sx, sy);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;

    setCamera((prev) => {
      const nextPpm = Math.max(2.0, Math.min(180, prev.ppm * factor));
      const nextPanX = before.x - (sx - canvasSize.width * 0.5) / nextPpm;
      const nextPanZ = before.z - (sy - canvasSize.height * 0.5) / nextPpm;
      return { panX: nextPanX, panZ: nextPanZ, ppm: nextPpm };
    });
  };

  const toolButtons: { tool: EditorTool; label: string; icon: React.ReactNode }[] = [
    { tool: 'select', label: 'Select', icon: <MousePointer2 className="h-4 w-4" /> },
    { tool: 'wall', label: 'Draw Wall', icon: <PenTool className="h-4 w-4" /> },
    { tool: 'door', label: 'Place Door', icon: <DoorOpen className="h-4 w-4" /> },
    { tool: 'window', label: 'Place Window', icon: <Square className="h-4 w-4" /> },
    { tool: 'room', label: 'Room Floor', icon: <Hexagon className="h-4 w-4" /> },
    {
      tool: 'stair',
      label: 'Basement Stairs',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19h5v-4h5v-4h5V7" />
          <path d="M4 19h16" opacity="0.3" />
        </svg>
      ),
    },
    { tool: 'hardscape', label: 'Patio / Path', icon: <Maximize2 className="h-4 w-4" /> },
  ];

  const gridPresets = getGridPresets(project.units);

  const cursorStyle = spacePressed
    ? 'cursor-grab'
    : activeTool === 'select'
      ? 'cursor-default'
      : 'cursor-crosshair';

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-[#eef2f6]"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${cursorStyle}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          setCursorWorld(null);
          dragRef.current = null;
        }}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Left floating drafting tool rail */}
      <div className="pointer-events-auto absolute left-3 top-3 flex flex-col gap-1 rounded-xl border border-studio-border/90 bg-studio-bar/95 p-1.5 shadow-xl backdrop-blur-sm">
        {toolButtons.map(({ tool, label, icon }) => {
          const active = activeTool === tool;
          return (
            <button
              key={tool}
              type="button"
              title={label}
              onClick={() => setActiveTool(tool)}
              className={`group flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                active
                  ? 'bg-blueprint-500 text-white shadow-sm'
                  : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
              }`}
            >
              {icon}
            </button>
          );
        })}

        <div className="my-0.5 h-px bg-studio-border" />

        <button
          type="button"
          title={project.settings.snapToGrid ? 'Grid Snap: On' : 'Grid Snap: Off'}
          onClick={() => updateSettings({ snapToGrid: !project.settings.snapToGrid })}
          className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
            project.settings.snapToGrid
              ? 'bg-blueprint-500/20 text-blueprint-400'
              : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
          }`}
        >
          <Magnet className="h-4 w-4" />
        </button>

        <button
          type="button"
          title={project.settings.showDimensions ? 'Hide Dimensions' : 'Show Dimensions'}
          onClick={() => updateSettings({ showDimensions: !project.settings.showDimensions })}
          className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
            project.settings.showDimensions
              ? 'bg-blueprint-500/20 text-blueprint-400'
              : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
          }`}
        >
          <Ruler className="h-4 w-4" />
        </button>
      </div>

      {/* Active tool hint pill */}
      {activeTool !== 'select' && (
        <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-1.5">
          <div className="rounded-full border border-studio-border bg-studio-bar/90 px-3.5 py-1.5 text-xs font-medium text-studio-text shadow-lg backdrop-blur-sm">
            {activeTool === 'wall' &&
              `Drawing on ${activeLevel === 'basement' ? 'Basement' : 'Main Floor'} · Click corners · Right-click or Esc to finish`}
            {activeTool === 'door' &&
              placingDoorStyle === 'standard' &&
              'Move cursor to either side of a wall to set swing direction · Press R to flip hinge · Click to place'}
            {activeTool === 'door' &&
              placingDoorStyle === 'sliding' &&
              'Click any wall to place a 6\' sliding glass patio door'}
            {activeTool === 'door' &&
              placingDoorStyle === 'garage' &&
              'Move cursor to set interior rail side · Click any wall to place a garage door'}
            {activeTool === 'window' && 'Click any wall to place a window opening'}
            {activeTool === 'room' &&
              `Click ${activeLevel === 'basement' ? 'basement' : 'room'} corners · Double-click or click first point to close`}
            {activeTool === 'stair' &&
              'Click to place basement stairs · Press R to rotate 90° · Esc to cancel'}
            {activeTool === 'hardscape' &&
              'Click patio, path, or pond corners · Double-click or click first point to close'}
            {(activeTool === 'place-decor' || activeTool === 'place-foliage') &&
              'Click to drop item · Press R to rotate 45° · Esc to cancel'}
          </div>
          {activeTool === 'door' && (
            <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-studio-border bg-studio-bar/95 p-1 shadow-lg backdrop-blur-sm">
              {(
                [
                  { id: 'standard', label: 'Standard' },
                  { id: 'sliding', label: 'Sliding Glass' },
                  { id: 'garage', label: 'Garage' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPlacingDoorStyle(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    placingDoorStyle === opt.id
                      ? 'bg-blueprint-500 text-white'
                      : 'text-studio-muted hover:text-studio-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom-left zoom & grid bar */}
      <div className="pointer-events-auto absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg border border-studio-border/90 bg-studio-bar/92 px-2 py-1 text-[11px] text-studio-muted shadow-lg backdrop-blur-sm">
        <button
          type="button"
          title="Zoom Out"
          onClick={() => setCamera((c) => ({ ...c, ppm: Math.max(2.0, c.ppm * 0.82) }))}
          className="rounded p-1 hover:bg-studio-hover hover:text-studio-text"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[44px] text-center font-mono text-studio-text">
          {Math.round((camera.ppm / 26) * 100)}%
        </span>
        <button
          type="button"
          title="Zoom In"
          onClick={() => setCamera((c) => ({ ...c, ppm: Math.min(180, c.ppm * 1.22) }))}
          className="rounded p-1 hover:bg-studio-hover hover:text-studio-text"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Fit Parcel"
          onClick={zoomToFit}
          className="ml-0.5 rounded border border-studio-border px-1.5 py-0.5 text-[10px] font-medium text-studio-text hover:bg-studio-hover"
        >
          Fit
        </button>

        <div className="mx-1 h-3.5 w-px bg-studio-border" />

        {gridPresets.map((preset) => {
          const active = Math.abs(project.settings.gridSize - preset.sizeMeters) < 0.01;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => updateSettings({ gridSize: preset.sizeMeters })}
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                active
                  ? 'bg-blueprint-500/25 text-blueprint-400'
                  : 'text-studio-muted hover:bg-studio-hover hover:text-studio-text'
              }`}
            >
              {preset.label}
            </button>
          );
        })}

        {cursorWorld && (
          <>
            <div className="mx-1 hidden h-3.5 w-px bg-studio-border sm:block" />
            <span className="hidden font-mono text-[10px] text-studio-muted sm:inline">
              X {formatShortLength(Math.abs(cursorWorld.x), project.units)} · Z{' '}
              {formatShortLength(Math.abs(cursorWorld.z), project.units)}
            </span>
          </>
        )}
      </div>

      {/* Top-right Level Switcher + Compass indicator */}
      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2">
        <div
          className="flex items-center gap-0.5 rounded-full border border-studio-border bg-studio-bar/90 p-0.5 shadow-md backdrop-blur-sm"
          title="Switch Active 2D Floor Level"
        >
          <Layers className="ml-1.5 mr-0.5 h-3 w-3 text-studio-muted" />
          {(
            [
              { id: 'main', label: 'Main' },
              { id: 'basement', label: 'Basement' },
            ] as const
          ).map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setActiveLevel(lvl.id)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                activeLevel === lvl.id
                  ? 'bg-blueprint-500 text-white'
                  : 'text-studio-muted hover:text-studio-text'
              }`}
            >
              {lvl.label}
            </button>
          ))}
        </div>
        <div className="pointer-events-none flex h-8 w-8 flex-col items-center justify-center rounded-full border border-studio-border bg-studio-bar/85 text-[9px] font-bold text-studio-muted shadow-md">
          <span className="text-blueprint-400">N</span>
          <span className="-mt-1 text-[7px] text-studio-muted">▲</span>
        </div>
      </div>
    </div>
  );
};
