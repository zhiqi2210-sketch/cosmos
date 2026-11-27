import * as THREE from 'three'
import type { Body } from '../types'
import { mulberry32 } from '../utils/math'

/** 3D 值噪声（置换表 + 三线性插值），用于无缝球面纹理 */
class Noise3D {
  private perm = new Uint8Array(512)

  constructor(seed: number) {
    const rand = mulberry32(seed)
    const p = new Uint8Array(256)
    for (let i = 0; i < 256; i++) p[i] = i
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      const t = p[i]
      p[i] = p[j]
      p[j] = t
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255]
  }

  private h(ix: number, iy: number, iz: number) {
    return this.perm[(this.perm[(this.perm[ix & 255] + iy) & 255] + iz) & 255] / 255
  }

  noise(x: number, y: number, z: number): number {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const zi = Math.floor(z)
    const xf = x - xi
    const yf = y - yi
    const zf = z - zi
    const u = xf * xf * (3 - 2 * xf)
    const v = yf * yf * (3 - 2 * yf)
    const w = zf * zf * (3 - 2 * zf)
    const n000 = this.h(xi, yi, zi)
    const n100 = this.h(xi + 1, yi, zi)
    const n010 = this.h(xi, yi + 1, zi)
    const n110 = this.h(xi + 1, yi + 1, zi)
    const n001 = this.h(xi, yi, zi + 1)
    const n101 = this.h(xi + 1, yi, zi + 1)
    const n011 = this.h(xi, yi + 1, zi + 1)
    const n111 = this.h(xi + 1, yi + 1, zi + 1)
    const nx00 = n000 + (n100 - n000) * u
    const nx10 = n010 + (n110 - n010) * u
    const nx01 = n001 + (n101 - n001) * u
    const nx11 = n011 + (n111 - n011) * u
    const nxy0 = nx00 + (nx10 - nx00) * v
    const nxy1 = nx01 + (nx11 - nx01) * v
    return nxy0 + (nxy1 - nxy0) * w
  }

  fbm(x: number, y: number, z: number, octaves = 4, lacunarity = 2.03, gain = 0.5) {
    let amp = 0.5
    let freq = 1
    let sum = 0
    let norm = 0
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise(x * freq, y * freq, z * freq)
      norm += amp
      amp *= gain
      freq *= lacunarity
    }
    return sum / norm
  }
}

type RGB = [number, number, number]

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '')
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(v, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

export type TextureStyle = 'star' | 'gas' | 'earth' | 'rock' | 'ice' | 'moon'

export function styleFor(body: Body): TextureStyle {
  if (body.type === 'star') return 'star'
  if (body.type === 'blackhole') return 'rock'
  if (body.type === 'moon' || body.type === 'asteroid') return 'moon'
  if (body.type === 'comet') return 'ice'
  const [r, g, b] = hexToRgb(body.color)
  if (body.radius > 3e7) return 'gas'
  if (b > r * 1.15 && b > g * 1.02) return 'earth'
  if (r > 0.62 && g > 0.62 && b > 0.62) return 'ice'
  return 'rock'
}

const cache = new Map<string, THREE.Texture>()

/** 生成等距圆柱投影纹理（无缝），结果缓存 */
export function getBodyTexture(body: Body): THREE.Texture {
  const style = styleFor(body)
  const key = `${style}-${body.color}-${body.seed % 997}`
  const hit = cache.get(key)
  if (hit) return hit

  const w = style === 'moon' ? 256 : 512
  const h = w / 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const data = img.data
  const base = hexToRgb(body.color)
  const noise = new Noise3D(body.seed + 17)
  const rand = mulberry32(body.seed + 3)

  // 预生成陨石坑
  const craters: { lon: number; lat: number; r: number; depth: number }[] = []
  if (style === 'moon' || style === 'rock') {
    const n = style === 'moon' ? 46 : 14
    for (let i = 0; i < n; i++) {
      craters.push({
        lon: rand() * Math.PI * 2,
        lat: (rand() - 0.5) * Math.PI,
        r: 0.01 + rand() * 0.06,
        depth: 0.25 + rand() * 0.45,
      })
    }
  }

  const spotLon = rand() * Math.PI * 2
  const spotLat = (rand() - 0.5) * 1.1

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1)
    const lat = (0.5 - v) * Math.PI
    const cosLat = Math.cos(lat)
    const sinLat = Math.sin(lat)
    for (let x = 0; x < w; x++) {
      const u = x / w
      const lon = (u - 0.5) * Math.PI * 2
      const px = cosLat * Math.cos(lon)
      const py = sinLat
      const pz = cosLat * Math.sin(lon)

      let r = base[0]
      let g = base[1]
      let b = base[2]

      if (style === 'star') {
        const n1 = noise.fbm(px * 5, py * 5, pz * 5, 4)
        const n2 = noise.fbm(px * 16 + 5, py * 16, pz * 16, 3)
        const granulation = 0.72 + n1 * 0.5 + (n2 - 0.5) * 0.25
        r = clamp01(0.55 + base[0] * 0.85) * granulation
        g = clamp01(0.45 + base[1] * 0.8) * granulation
        b = clamp01(0.25 + base[2] * 0.55) * granulation
        // 少量黑子
        const dLon = Math.atan2(Math.sin(lon - spotLon), Math.cos(lon - spotLon))
        const d = Math.hypot(dLon, lat - spotLat)
        if (d < 0.06) {
          const k = 0.35 + 0.65 * (d / 0.06)
          r *= k
          g *= k
          b *= k
        }
      } else if (style === 'gas') {
        const warp = noise.fbm(px * 3, py * 6, pz * 3, 4)
        const band = Math.sin(lat * 14 + warp * 5.5) * 0.5 + 0.5
        const fine = noise.fbm(px * 10, py * 26, pz * 10, 3)
        const shade = 0.72 + band * 0.36 + (fine - 0.5) * 0.18
        const warm: RGB = [0.95, 0.78, 0.55]
        const cool: RGB = [0.72, 0.62, 0.52]
        const c = mix(cool, warm, band)
        r = c[0] * shade * (0.75 + base[0] * 0.45)
        g = c[1] * shade * (0.75 + base[1] * 0.45)
        b = c[2] * shade * (0.75 + base[2] * 0.45)
        // 风暴椭圆
        const dLon = Math.atan2(Math.sin(lon - spotLon), Math.cos(lon - spotLon))
        const storm = Math.hypot(dLon / 0.16, (lat - spotLat) / 0.07)
        if (storm < 1) {
          const k = 1 - storm
          r = r * (1 - k * 0.35) + 0.85 * k * 0.35
          g = g * (1 - k * 0.35) + 0.42 * k * 0.35
          b = b * (1 - k * 0.35) + 0.25 * k * 0.35
        }
      } else if (style === 'earth') {
        const continent = noise.fbm(px * 2.3, py * 2.3, pz * 2.3, 5)
        const detail = noise.fbm(px * 9, py * 9, pz * 9, 4)
        const isLand = continent > 0.52
        if (isLand) {
          const green: RGB = [0.28, 0.46, 0.22]
          const brown: RGB = [0.55, 0.45, 0.28]
          const c = mix(green, brown, clamp01((continent - 0.52) / 0.18))
          const k = 0.75 + detail * 0.5
          r = c[0] * k
          g = c[1] * k
          b = c[2] * k
        } else {
          const deep: RGB = [0.03, 0.16, 0.38]
          const shallow: RGB = [0.08, 0.4, 0.62]
          const c = mix(deep, shallow, clamp01((0.52 - continent) / 0.2 + detail * 0.3))
          r = c[0]
          g = c[1]
          b = c[2]
        }
        // 云层
        const cloud = noise.fbm(px * 4.2 + 11, py * 4.2, pz * 4.2, 5)
        if (cloud > 0.55) {
          const a = clamp01((cloud - 0.55) / 0.22) * 0.85
          r = r * (1 - a) + a
          g = g * (1 - a) + a
          b = b * (1 - a) + a
        }
        // 极冠
        const polar = clamp01((Math.abs(lat) - 1.15) / 0.35)
        if (polar > 0) {
          r = r * (1 - polar * 0.85) + polar * 0.85
          g = g * (1 - polar * 0.85) + polar * 0.9
          b = b * (1 - polar * 0.85) + polar * 0.95
        }
      } else if (style === 'ice') {
        const n = noise.fbm(px * 3, py * 8, pz * 3, 4)
        const streak = Math.sin(lon * 6 + n * 7) * 0.5 + 0.5
        const shade = 0.78 + n * 0.35 + streak * 0.1
        r = base[0] * shade
        g = base[1] * shade
        b = base[2] * shade
      } else {
        // rock / moon
        const n = noise.fbm(px * 4, py * 4, pz * 4, 5)
        const n2 = noise.fbm(px * 14, py * 14, pz * 14, 3)
        let shade = 0.7 + n * 0.55 + (n2 - 0.5) * 0.2
        for (const c of craters) {
          const dLon = Math.atan2(Math.sin(lon - c.lon), Math.cos(lon - c.lon))
          const d = Math.hypot(dLon, lat - c.lat)
          if (d < c.r) {
            const t = d / c.r
            shade *= 1 - c.depth * (1 - t) * (1 - t) * 0.9
            if (t > 0.82) shade *= 1.12
          }
        }
        const gray = style === 'moon'
        if (gray) {
          const l = 0.55 * shade
          r = l * (0.98 + base[0] * 0.05)
          g = l
          b = l * 1.03
        } else {
          r = base[0] * shade
          g = base[1] * shade
          b = base[2] * shade
        }
      }

      const i = (y * w + x) * 4
      data[i] = clamp01(r) * 255
      data[i + 1] = clamp01(g) * 255
      data[i + 2] = clamp01(b) * 255
      data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}

let glowTex: THREE.Texture | null = null
export function getGlowTexture(): THREE.Texture {
  if (glowTex) return glowTex
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.18, 'rgba(255,245,220,0.85)')
  g.addColorStop(0.42, 'rgba(255,210,140,0.28)')
  g.addColorStop(0.72, 'rgba(180,150,255,0.07)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  glowTex = new THREE.CanvasTexture(canvas)
  glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}

let dotTex: THREE.Texture | null = null
export function getDotTexture(): THREE.Texture {
  if (dotTex) return dotTex
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.85)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  dotTex = new THREE.CanvasTexture(canvas)
  dotTex.colorSpace = THREE.SRGBColorSpace
  return dotTex
}

let starSprite: THREE.Texture | null = null
export function getStarSprite(): THREE.Texture {
  if (starSprite) return starSprite
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.12, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  starSprite = new THREE.CanvasTexture(canvas)
  starSprite.colorSpace = THREE.SRGBColorSpace
  return starSprite
}

/** 土星环：径向条带 + 阴影缝隙 */
export function getRingMaterial(color: string): THREE.ShaderMaterial {
  const c = hexToRgb(color)
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Vector3(c[0], c[1], c[2]) },
      uInner: { value: 1.35 },
      uOuter: { value: 2.35 },
    },
    vertexShader: `
      varying vec2 vXY;
      void main() {
        vXY = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uInner;
      uniform float uOuter;
      varying vec2 vXY;
      float hash(float n){ return fract(sin(n)*43758.5453); }
      void main() {
        float r = length(vXY);
        float t = (r - uInner) / (uOuter - uInner);
        if (t < 0.0 || t > 1.0) discard;
        float bands = 0.55 + 0.45 * sin(t * 62.0 + sin(t * 13.0) * 3.0);
        float gap1 = smoothstep(0.02, 0.0, abs(t - 0.62));
        float gap2 = smoothstep(0.015, 0.0, abs(t - 0.33));
        float alpha = (0.30 + bands * 0.5) * (1.0 - gap1 * 0.92) * (1.0 - gap2 * 0.6);
        alpha *= smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.9, t);
        gl_FragColor = vec4(uColor * (0.75 + bands * 0.35), alpha * 0.9);
      }
    `,
  })
}
