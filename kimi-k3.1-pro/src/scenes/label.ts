import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';

export function makeTextSprite(text: string, color = '#c1cada'): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '500 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#02060d'; ctx.shadowBlur = 5;
  ctx.fillStyle = color; ctx.fillText(text, 128, 24, 244);
  const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new Sprite(material); sprite.scale.set(4.8, 0.9, 1); sprite.renderOrder = 5;
  return sprite;
}
