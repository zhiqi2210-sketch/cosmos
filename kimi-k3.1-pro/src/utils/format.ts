import { AU, DAY, YEAR } from '../physics/constants';
import type { Vec3 } from '../physics/vector';

export const scientific = (n: number, digits = 3) => {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  const exponent = Math.floor(Math.log10(Math.abs(n)));
  const superscript = String(exponent).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${(n / 10 ** exponent).toFixed(digits)} × 10${superscript}`;
};
export function formatEnergy(n: number) {
  if (!Number.isFinite(n)) return '—';
  const exponent = Math.floor(Math.log10(Math.abs(n) || 1));
  const superscript = String(exponent).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${(n / 10 ** exponent).toFixed(3)} × 10${superscript} J`;
}
export function formatTime(seconds: number, precise = false): string {
  if (Math.abs(seconds) >= YEAR) return `${(seconds / YEAR).toFixed(precise ? 5 : 2)} 年`;
  if (Math.abs(seconds) >= DAY) return `${(seconds / DAY).toFixed(precise ? 3 : 2)} 天`;
  if (Math.abs(seconds) >= 3600) return `${(seconds / 3600).toFixed(2)} 小时`;
  if (Math.abs(seconds) >= 60) return `${(seconds / 60).toFixed(2)} 分钟`;
  return `${seconds.toFixed(precise ? 3 : 0)} 秒`;
}
export function formatDistance(meters: number) {
  if (Math.abs(meters) >= AU * 0.1) return `${(meters / AU).toFixed(4)} AU`;
  if (Math.abs(meters) >= 1000) return `${(meters / 1000).toPrecision(5)} km`;
  return `${meters.toPrecision(5)} m`;
}
export function formatSpeed(ms: number) { return ms >= 1000 ? `${(ms / 1000).toFixed(3)} km/s` : `${ms.toFixed(3)} m/s`; }
export const vectorText = (v: Vec3, scale = 1) => `(${[v.x, v.y, v.z].map(n => (n * scale).toPrecision(4)).join(', ')})`;
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const uid = () => globalThis.crypto.randomUUID();
