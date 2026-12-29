import type { UnitSystem } from '../types/project';

export const FEET_TO_METERS = 0.3048;
export const INCHES_TO_METERS = 0.0254;
export const SQM_TO_SQFT = 10.7639104167;
export const SQM_PER_ACRE = 4046.8564224;
export const MAX_PARCEL_ACRES = 5;
export const MAX_PARCEL_AREA_SQM = MAX_PARCEL_ACRES * SQM_PER_ACRE;

export function ft(feet: number): number {
  return Number((feet * FEET_TO_METERS).toFixed(4));
}

export function inches(val: number): number {
  return Number((val * INCHES_TO_METERS).toFixed(4));
}

export interface LotSizePreset {
  id: string;
  label: string;
  widthMeters: number;
  depthMeters: number;
}

export const LOT_SIZE_PRESETS: LotSizePreset[] = [
  { id: 'suburban', label: '0.15 ac', widthMeters: ft(85), depthMeters: ft(72) },
  { id: 'quarter', label: '0.25 ac', widthMeters: ft(110), depthMeters: ft(100) },
  { id: 'half', label: '0.5 ac', widthMeters: ft(150), depthMeters: ft(145) },
  { id: 'one', label: '1 ac', widthMeters: ft(210), depthMeters: ft(208) },
  { id: 'two-half', label: '2.5 ac', widthMeters: ft(330), depthMeters: ft(330) },
  { id: 'five', label: '5 ac (Max)', widthMeters: ft(467), depthMeters: ft(466) },
];

export function formatLength(meters: number, units: UnitSystem): string {
  const safe = Number.isFinite(meters) ? Math.max(0, meters) : 0;
  if (units === 'metric') {
    if (safe < 1) {
      return `${Math.round(safe * 100)} cm`;
    }
    return `${safe.toFixed(2)} m`;
  }
  const totalInches = Math.round(safe / INCHES_TO_METERS);
  const feet = Math.floor(totalInches / 12);
  const remInches = totalInches % 12;
  if (feet === 0) return `${remInches}"`;
  if (remInches === 0) return `${feet}' 0"`;
  return `${feet}' ${remInches}"`;
}

export function formatShortLength(meters: number, units: UnitSystem): string {
  const safe = Number.isFinite(meters) ? Math.max(0, meters) : 0;
  if (units === 'metric') {
    return `${safe.toFixed(2)} m`;
  }
  const totalInches = Math.round(safe / INCHES_TO_METERS);
  if (totalInches < 24) {
    return `${totalInches}"`;
  }
  const feet = Math.floor(totalInches / 12);
  const remInches = totalInches % 12;
  return remInches === 0 ? `${feet}'` : `${feet}'${remInches}"`;
}

export function formatArea(sqMeters: number, units: UnitSystem): string {
  const safe = Number.isFinite(sqMeters) ? Math.max(0, sqMeters) : 0;
  if (units === 'metric') {
    return `${safe.toFixed(1)} m²`;
  }
  return `${Math.round(safe * SQM_TO_SQFT).toLocaleString('en-US')} sq ft`;
}

export function formatLotArea(sqMeters: number, units: UnitSystem): string {
  const safe = Number.isFinite(sqMeters) ? Math.max(0, sqMeters) : 0;
  if (units === 'metric') {
    if (safe >= 1000) {
      return `${(safe / 10000).toFixed(2)} ha (${Math.round(safe).toLocaleString('en-US')} m²)`;
    }
    return `${Math.round(safe).toLocaleString('en-US')} m²`;
  }
  const acres = safe / SQM_PER_ACRE;
  const sqFt = Math.round(safe * SQM_TO_SQFT);
  if (acres >= 0.1) {
    return `${acres.toFixed(2)} ac (${sqFt.toLocaleString('en-US')} sq ft)`;
  }
  return `${sqFt.toLocaleString('en-US')} sq ft`;
}

export function formatLotAcresShort(sqMeters: number, units: UnitSystem): string {
  const safe = Number.isFinite(sqMeters) ? Math.max(0, sqMeters) : 0;
  if (units === 'metric') {
    return `${(safe / 10000).toFixed(2)} ha`;
  }
  return `${(safe / SQM_PER_ACRE).toFixed(2)} ac`;
}

/** Convert internal meters to feet (imperial) or meters (metric) for numeric inputs */
export function toDisplayValue(meters: number, units: UnitSystem): number {
  const raw = units === 'imperial' ? meters / FEET_TO_METERS : meters;
  return Number(raw.toFixed(units === 'imperial' ? 2 : 3));
}

/** Convert feet (imperial) or meters (metric) input value back to meters */
export function fromDisplayValue(value: number, units: UnitSystem): number {
  if (!Number.isFinite(value)) return 0;
  return units === 'imperial' ? value * FEET_TO_METERS : value;
}

export function getLengthUnitLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'ft' : 'm';
}

export interface GridPreset {
  label: string;
  sizeMeters: number;
}

export function getGridPresets(units: UnitSystem): GridPreset[] {
  if (units === 'imperial') {
    return [
      { label: '6"', sizeMeters: 6 * INCHES_TO_METERS },
      { label: '12"', sizeMeters: 12 * INCHES_TO_METERS },
    ];
  }
  return [
    { label: '25 cm', sizeMeters: 0.25 },
    { label: '50 cm', sizeMeters: 0.5 },
  ];
}

export function formatSunTime(hours: number): string {
  const clamped = Math.max(0, Math.min(23.99, hours));
  const wholeHours = Math.floor(clamped);
  const mins = Math.round((clamped - wholeHours) * 60);
  const adjustedHours = (wholeHours + (mins === 60 ? 1 : 0)) % 24;
  const adjustedMins = mins === 60 ? 0 : mins;
  const period = adjustedHours >= 12 ? 'PM' : 'AM';
  const displayHour = adjustedHours % 12 === 0 ? 12 : adjustedHours % 12;
  return `${displayHour}:${String(adjustedMins).padStart(2, '0')} ${period}`;
}
