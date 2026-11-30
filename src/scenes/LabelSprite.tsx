import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
/**
 * 用 Canvas 纹理 + Sprite 绘制天体名称标签。
 *
 * 为什么不用 drei 的 <Html>：Html 会为每个标签创建一个独立的 DOM 根，
 * 70+ 天体时既有逐帧 transform 开销，也会在 React 19 下产生
 * "Attempted to synchronously unmount a root" 警告与卸载顺序问题。
 * Sprite 方案只有一个 draw call，且完全留在 WebGL 管线内。
 */
export function LabelSprite({
  name,
  type,
  color,
  selected,
  offset,
}: {
  name: string
  type: string
  color: string
  selected: boolean
  offset: number
}) {
  const texture = useMemo(() => makeLabelTexture(name, type, color, selected), [name, type, color, selected])
  useEffect(() => () => texture.dispose(), [texture])
  const aspect = texture.image ? texture.image.width / texture.image.height : 4
  const height = selected ? 0.026 : 0.019
  return (
    <sprite
      position={[0, offset, 0]}
      scale={[height * aspect, height, 1]}
      renderOrder={20}
    >
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} depthWrite={false} transparent />
    </sprite>
  )
}

// 需要 useRef，单独 import 放在底部会破坏 React 规则，这里显式引入
import { useRef } from 'react'

function makeLabelTexture(name: string, type: string, color: string, selected: boolean): THREE.CanvasTexture {
  const pad = 18
  const font = 34
  const small = 20
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const display = name.length > 12 ? `${name.slice(0, 12)}…` : name
  ctx.font = `600 ${font}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`
  const nameWidth = ctx.measureText(display).width
  ctx.font = `500 ${small}px "SF Mono",Consolas,monospace`
  const typeWidth = ctx.measureText(type).width
  const width = Math.ceil(pad * 2 + 16 + nameWidth + 10 + typeWidth)
  const height = Math.ceil(font * 2.1)
  canvas.width = width
  canvas.height = height

  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, width, height)
  // 背板
  const r = height / 2
  c.beginPath()
  c.moveTo(r, 0)
  c.arcTo(width, 0, width, height, r)
  c.arcTo(width, height, 0, height, r)
  c.arcTo(0, height, 0, 0, r)
  c.arcTo(0, 0, width, 0, r)
  c.closePath()
  c.fillStyle = selected ? 'rgba(8,20,34,0.82)' : 'rgba(6,11,22,0.58)'
  c.fill()
  if (selected) {
    c.strokeStyle = 'rgba(62,230,216,0.75)'
    c.lineWidth = 3
    c.stroke()
  }

  // 颜色圆点
  c.beginPath()
  c.arc(pad + 6, height / 2, 7, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
  c.strokeStyle = 'rgba(255,255,255,0.55)'
  c.lineWidth = 1.5
  c.stroke()

  const textX = pad + 22
  c.textBaseline = 'middle'
  c.font = `600 ${font}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`
  c.fillStyle = selected ? '#ffffff' : 'rgba(232,238,255,0.92)'
  c.fillText(display, textX, height / 2 + 1)

  c.font = `500 ${small}px "SF Mono",Consolas,monospace`
  c.fillStyle = 'rgba(139,154,184,0.9)'
  c.fillText(type, textX + nameWidth + 10, height / 2 + 2)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}
