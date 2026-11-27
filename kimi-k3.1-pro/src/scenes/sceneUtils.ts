import { AU, SOLAR_RADIUS, schwarzschildRadius } from '../physics/constants';
import type { CelestialBody } from '../physics/types';
import type { Vec3 } from '../physics/vector';
import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three';

/** One AU is thirty scene units; the simulation XY plane becomes the scene XZ plane. */
export const scalePosition = (p: Vec3): [number, number, number] => [p.x / AU * 30, p.z / AU * 30, -p.y / AU * 30];

/** Monotone perceptual size ladder from physical radii; positions remain strictly linear AU.
 * Real radii are always available in the inspector, while tiny rocky bodies remain selectable.
 */
export function displayRadius(body: CelestialBody, maxSceneDistance = 100): number {
  const physical = body.type === 'blackHole' ? schwarzschildRadius(body.mass) : body.radius;
  const normalized = Math.log10(Math.max(1, physical) / 1e6) / Math.log10(SOLAR_RADIUS / 1e6);
  const reference = body.type === 'star' ? 2.8 : body.type === 'blackHole' ? 0.9 : 0.7;
  const scale = Math.max(0.6, Math.min(3, maxSceneDistance / 80));
  const radius = reference * Math.pow(Math.max(0.2, normalized), body.type === 'star' ? 0.65 : 0.55) * scale;
  return Math.max(0.14, Math.min(5.5, Number.isFinite(radius) ? radius : 0.3));
}

function seed(text: string): () => number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return () => { n += 0x6d2b79f5; let t = n; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** Browser-only, deterministic procedural texture; callers memoize and dispose it. */
export function makeBodyTexture(color: string, type: CelestialBody['type']): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new CanvasTexture(canvas);
  const random = seed(color + type), base = new Color(color);
  ctx.fillStyle = base.getStyle(); ctx.fillRect(0, 0, 256, 128);
  const shade = (amount: number) => base.clone().offsetHSL((random() - 0.5) * 0.035, 0, amount).getStyle();
  if (type === 'star') {
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = 0.08 + random() * 0.25; ctx.fillStyle = shade(random() * 0.35);
      const s = 1 + random() * 4; ctx.fillRect(random() * 256, random() * 128, s, s);
    }
  } else if (type === 'planet' && random() > 0.42) {
    for (let y = 0; y < 128; y += 5 + random() * 10) {
      ctx.globalAlpha = 0.2 + random() * 0.35; ctx.fillStyle = shade((random() - 0.5) * 0.35);
      ctx.beginPath(); ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.055 + random() * 3) * 3);
      ctx.lineTo(256, y + 8); ctx.lineTo(0, y + 8); ctx.fill();
    }
  } else {
    for (let i = 0; i < 90; i++) {
      const x = random() * 256, y = random() * 128, r = 2 + random() * 15;
      ctx.globalAlpha = 0.12 + random() * 0.35; ctx.fillStyle = shade((random() - 0.55) * 0.5);
      ctx.beginPath(); ctx.ellipse(x, y, r * (1 + random()), r * 0.65, random() * 3, 0, Math.PI * 2); ctx.fill();
      if (type === 'moon' || type === 'asteroid') { ctx.strokeStyle = shade(0.16); ctx.lineWidth = 1; ctx.stroke(); }
    }
  }
  ctx.globalAlpha = 1;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace; texture.wrapS = RepeatWrapping; texture.anisotropy = 4;
  return texture;
}
