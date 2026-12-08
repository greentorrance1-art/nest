import type { Units } from '../types';

export const ML_PER_OZ = 29.5735;
const G_PER_LB = 453.592;
const CM_PER_IN = 2.54;

const trim = (n: number, digits = 1) => n.toFixed(digits).replace(/\.0+$/, '');

export function fmtVolume(ml: number | null | undefined, units: Units): string {
  if (ml == null || isNaN(ml)) return '';
  return units === 'us' ? `${trim(ml / ML_PER_OZ)} oz` : `${Math.round(ml)} ml`;
}
export const volumeUnit = (u: Units) => (u === 'us' ? 'oz' : 'ml');
export function toMl(value: number, units: Units): number {
  return units === 'us' ? value * ML_PER_OZ : value;
}
export function fromMl(ml: number, units: Units): number {
  return units === 'us' ? Number(trim(ml / ML_PER_OZ)) : Math.round(ml);
}

export function fmtWeight(g: number | null, units: Units): string {
  if (g == null) return '—';
  if (units === 'metric') return g >= 1000 ? `${trim(g / 1000, 2)} kg` : `${Math.round(g)} g`;
  const totalOz = g / (G_PER_LB / 16);
  const lb = Math.floor(totalOz / 16);
  return `${lb} lb ${trim(totalOz - lb * 16)} oz`;
}
export function lbOzToG(lb: number, oz: number): number { return lb * G_PER_LB + oz * (G_PER_LB / 16); }
export function gToLbOz(g: number): { lb: number; oz: number } {
  const totalOz = g / (G_PER_LB / 16);
  const lb = Math.floor(totalOz / 16);
  return { lb, oz: Number(trim(totalOz - lb * 16)) };
}

export function fmtLength(cm: number | null, units: Units): string {
  if (cm == null) return '—';
  return units === 'us' ? `${trim(cm / CM_PER_IN)} in` : `${trim(cm)} cm`;
}
export const inToCm = (n: number) => n * CM_PER_IN;
export const cmToIn = (n: number) => Number(trim(n / CM_PER_IN));
