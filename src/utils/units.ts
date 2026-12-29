import type { UnitSystem } from '../types/project';

export const FEET_TO_METERS = 0.3048;
export const INCHES_TO_METERS = 0.0254;
export const SQM_TO_SQFT = 10.7639104167;

export function ft(feet: number): number {
  return Number((feet * FEET_TO_METERS).toFixed(4));
}

export function inches(val: number): number {
  return Number((val * INCHES_TO_METERS).toFixed(4));
}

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
