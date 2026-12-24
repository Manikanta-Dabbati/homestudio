import type { UnitSystem } from './types';

export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_INCH = 0.0254;
export const SQ_FEET_PER_SQ_METER = 10.763910416709722;

export function formatLength(meters: number, units: UnitSystem): string {
  if (!Number.isFinite(meters)) return units === 'metric' ? '0.00 m' : `0' 0"`;
  if (units === 'metric') {
    return `${meters.toFixed(2)} m`;
  }
  const sign = meters < 0 ? '-' : '';
  const totalHalfInches = Math.round((Math.abs(meters) / METERS_PER_INCH) * 2);
  const feet = Math.floor(totalHalfInches / 24);
  const remHalfInches = totalHalfInches - feet * 24;
  const wholeInches = Math.floor(remHalfInches / 2);
  const hasHalf = remHalfInches % 2 === 1;
  const inchPart = hasHalf ? `${wholeInches}½"` : `${wholeInches}"`;
  return `${sign}${feet}' ${inchPart}`;
}

export function formatArea(sqMeters: number, units: UnitSystem): string {
  if (!Number.isFinite(sqMeters)) return units === 'metric' ? '0.00 m²' : '0.0 ft²';
  if (units === 'metric') {
    return `${sqMeters.toFixed(2)} m²`;
  }
  return `${(sqMeters * SQ_FEET_PER_SQ_METER).toFixed(1)} ft²`;
}

export function formatInputLength(meters: number, units: UnitSystem): string {
  if (units === 'metric') {
    return Number(meters.toFixed(3)).toString();
  }
  return formatLength(meters, 'imperial');
}

/**
 * Parse a user length string into meters.
 * Accepts: "4.2", "4.2m", "420cm", "4200mm", "13'9\"", "13' 9½\"", "13ft 9in", "13ft", "165in".
 * Bare numbers are interpreted as meters in metric mode or feet in imperial mode.
 */
export function parseLength(raw: string, defaultUnits: UnitSystem): number | null {
  const cleaned = raw.trim().replace(/½/g, '.5').replace(/¼/g, '.25').replace(/¾/g, '.75').replace(/′/g, "'").replace(/″/g, '"');
  if (!cleaned) return null;

  const sign = cleaned.startsWith('-') ? -1 : 1;
  const body = cleaned.replace(/^[+-]\s*/, '').toLowerCase();

  // Feet and optional inches: 13'9", 13' 9.5", 13ft 9in, 13ft, 13'
  const ftInMatch = body.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inches)?)?$/);
  if (ftInMatch) {
    const feet = Number.parseFloat(ftInMatch[1]);
    const inches = ftInMatch[2] ? Number.parseFloat(ftInMatch[2]) : 0;
    if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
    return sign * (feet * METERS_PER_FOOT + inches * METERS_PER_INCH);
  }

  // Inches only: 36", 36in
  const inMatch = body.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inches)$/);
  if (inMatch) {
    const inches = Number.parseFloat(inMatch[1]);
    return Number.isFinite(inches) ? sign * inches * METERS_PER_INCH : null;
  }

  // Millimeters
  const mmMatch = body.match(/^(\d+(?:\.\d+)?)\s*mm$/);
  if (mmMatch) {
    const mm = Number.parseFloat(mmMatch[1]);
    return Number.isFinite(mm) ? sign * (mm / 1000) : null;
  }

  // Centimeters
  const cmMatch = body.match(/^(\d+(?:\.\d+)?)\s*cm$/);
  if (cmMatch) {
    const cm = Number.parseFloat(cmMatch[1]);
    return Number.isFinite(cm) ? sign * (cm / 100) : null;
  }

  // Meters
  const mMatch = body.match(/^(\d+(?:\.\d+)?)\s*m$/);
  if (mMatch) {
    const m = Number.parseFloat(mMatch[1]);
    return Number.isFinite(m) ? sign * m : null;
  }

  // Bare number
  const bareMatch = body.match(/^(\d+(?:\.\d+)?)$/);
  if (bareMatch) {
    const val = Number.parseFloat(bareMatch[1]);
    if (!Number.isFinite(val)) return null;
    return sign * (defaultUnits === 'imperial' ? val * METERS_PER_FOOT : val);
  }

  return null;
}
