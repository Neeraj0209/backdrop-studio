import type {
  BackgroundPreset,
  BackgroundSettings,
  ShadowSettings,
  SubjectAdjustments,
  SubjectTransform,
} from '../types'

// Cache loaded images so switching presets is instant
const imageCache = new Map<string, Promise<HTMLImageElement>>()

export function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(url)
  if (existing) return existing
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = (err) => {
      imageCache.delete(url)
      reject(err)
    }
    img.src = url
  })
  imageCache.set(url, promise)
  return promise
}

// Deterministic seeded PRNG so prints/abstracts look crisp & consistent across preview and export
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  fit: 'cover' | 'contain' | 'stretch' = 'cover'
) {
  if (fit === 'stretch') {
    ctx.drawImage(img, 0, 0, w, h)
    return
  }
  const ir = img.naturalWidth / img.naturalHeight
  const cr = w / h
  let dw = w
  let dh = h
  let dx = 0
  let dy = 0

  if (fit === 'cover') {
    if (ir > cr) {
      dw = h * ir
      dx = (w - dw) / 2
    } else {
      dh = w / ir
      dy = (h - dh) / 2
    }
  } else {
    if (ir > cr) {
      dh = w / ir
      dy = (h - dh) / 2
    } else {
      dw = h * ir
      dx = (w - dw) / 2
    }
  }
  ctx.drawImage(img, dx, dy, dw, dh)
}

function drawGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: BackgroundPreset,
  angleOverride?: number
) {
  const grad = preset.gradient
  if (!grad) return

  let canvasGrad: CanvasGradient
  if (grad.type === 'radial') {
    const r = Math.hypot(w, h) * 0.56
    canvasGrad = ctx.createRadialGradient(w * 0.5, h * 0.44, r * 0.04, w * 0.5, h * 0.5, r)
  } else {
    const deg = angleOverride ?? grad.angle ?? 135
    const rad = ((deg - 90) * Math.PI) / 180
    const len = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))
    const cx = w / 2
    const cy = h / 2
    const x0 = cx - (Math.cos(rad) * len) / 2
    const y0 = cy - (Math.sin(rad) * len) / 2
    const x1 = cx + (Math.cos(rad) * len) / 2
    const y1 = cy + (Math.sin(rad) * len) / 2
    canvasGrad = ctx.createLinearGradient(x0, y0, x1, y1)
  }

  grad.colors.forEach((c, i) => {
    const stop = grad.stops ? grad.stops[i] : i / Math.max(1, grad.colors.length - 1)
    canvasGrad.addColorStop(stop, c)
  })
  ctx.fillStyle = canvasGrad
  ctx.fillRect(0, 0, w, h)
}

function drawAbstract(ctx: CanvasRenderingContext2D, w: number, h: number, preset: BackgroundPreset) {
  const p = preset.palette ?? ['#0F172A', '#38BDF8', '#A78BFA', '#F472B6']
  const id = preset.abstractId
  ctx.save()

  if (id === 'aurora') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const blobs = [
      { x: 0.2, y: 0.22, r: 0.58, c: p[1] },
      { x: 0.82, y: 0.28, r: 0.55, c: p[2] },
      { x: 0.5, y: 0.85, r: 0.62, c: p[3] },
      { x: 0.18, y: 0.78, r: 0.44, c: p[2] },
    ]
    const maxDim = Math.max(w, h)
    blobs.forEach((b) => {
      const g = ctx.createRadialGradient(w * b.x, h * b.y, 0, w * b.x, h * b.y, maxDim * b.r)
      g.addColorStop(0, b.c + 'CC')
      g.addColorStop(0.48, b.c + '55')
      g.addColorStop(1, b.c + '00')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    })
  } else if (id === 'liquid-waves') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const layers = 3
    for (let i = 0; i < layers; i++) {
      ctx.beginPath()
      const baseY = h * (0.28 + i * 0.22)
      const amp = h * (0.09 - i * 0.01)
      ctx.moveTo(0, h)
      ctx.lineTo(0, baseY)
      const steps = 60
      for (let s = 0; s <= steps; s++) {
        const t = s / steps
        const x = t * w
        const y =
          baseY +
          Math.sin(t * Math.PI * 2.1 + i * 1.6) * amp +
          Math.cos(t * Math.PI * 4.2 - i * 0.9) * (amp * 0.35)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = p[i + 1] ?? p[p.length - 1]
      ctx.fill()
    }
    // Soft highlight sheen
    const sheen = ctx.createLinearGradient(0, 0, w, h)
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)')
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)')
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, w, h)
  } else if (id === 'bauhaus') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const s = Math.min(w, h)
    // Large geometric arch
    ctx.fillStyle = p[2]
    ctx.beginPath()
    ctx.arc(w * 0.14, h * 0.22, s * 0.38, 0, Math.PI * 2)
    ctx.fill()
    // Warm rectangle
    ctx.fillStyle = p[1]
    ctx.fillRect(w * 0.62, 0, w * 0.4, h * 0.54)
    // Yellow quarter circle
    ctx.fillStyle = p[3]
    ctx.beginPath()
    ctx.moveTo(0, h)
    ctx.arc(0, h, s * 0.44, -Math.PI / 2, 0)
    ctx.closePath()
    ctx.fill()
    // Crisp dark pill/arc
    ctx.fillStyle = p[4] ?? '#1D1E22'
    ctx.beginPath()
    ctx.arc(w * 0.82, h * 0.82, s * 0.26, Math.PI, Math.PI * 2)
    ctx.lineTo(w * 1.08, h)
    ctx.lineTo(w * 0.56, h)
    ctx.closePath()
    ctx.fill()
    // Fine line detail
    ctx.strokeStyle = p[4] ?? '#1D1E22'
    ctx.lineWidth = Math.max(2, s * 0.008)
    ctx.beginPath()
    ctx.moveTo(w * 0.08, h * 0.58)
    ctx.lineTo(w * 0.42, h * 0.58)
    ctx.stroke()
  } else if (id === 'prism-orbs') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const s = Math.min(w, h)
    // Subtle dark gradient backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, s * 0.9)
    bg.addColorStop(0, '#231E38')
    bg.addColorStop(1, p[0])
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    const orbs = [
      { x: 0.22, y: 0.25, r: 0.24, c1: p[1], c2: p[2] },
      { x: 0.82, y: 0.72, r: 0.3, c1: p[2], c2: p[3] },
      { x: 0.75, y: 0.2, r: 0.14, c1: p[3], c2: p[1] },
      { x: 0.16, y: 0.8, r: 0.16, c1: p[3], c2: '#FFFFFF' },
    ]
    orbs.forEach((o) => {
      const cx = w * o.x
      const cy = h * o.y
      const r = s * o.r
      const og = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.05, cx, cy, r)
      og.addColorStop(0, '#FFFFFF')
      og.addColorStop(0.28, o.c1)
      og.addColorStop(0.85, o.c2)
      og.addColorStop(1, 'rgba(0,0,0,0.2)')
      ctx.save()
      ctx.shadowColor = o.c1
      ctx.shadowBlur = r * 0.45
      ctx.fillStyle = og
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    })
  } else if (id === 'sunset-dunes') {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, p[0])
    sky.addColorStop(0.55, p[1])
    sky.addColorStop(1, p[2])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    // Soft sun disk
    const s = Math.min(w, h)
    const sg = ctx.createRadialGradient(w * 0.5, h * 0.36, s * 0.02, w * 0.5, h * 0.36, s * 0.28)
    sg.addColorStop(0, '#FFFDF7')
    sg.addColorStop(0.42, '#FFE8CE')
    sg.addColorStop(1, 'rgba(255,232,206,0)')
    ctx.fillStyle = sg
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.36, s * 0.28, 0, Math.PI * 2)
    ctx.fill()

    // Dunes
    const dunes = [
      { y: 0.56, amp: 0.08, ph: 0.3, c: p[2] },
      { y: 0.69, amp: 0.07, ph: 2.2, c: p[3] },
      { y: 0.82, amp: 0.06, ph: 4.1, c: p[4] ?? '#4A2C3B' },
    ]
    dunes.forEach((d) => {
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let i = 0; i <= 50; i++) {
        const t = i / 50
        ctx.lineTo(t * w, h * d.y + Math.sin(t * Math.PI * 2 + d.ph) * h * d.amp)
      }
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = d.c
      ctx.fill()
    })
  } else if (id === 'paper-arches') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const arches = [
      { rx: 0.46, ry: 0.86, y: 0.98, c: p[1] },
      { rx: 0.36, ry: 0.68, y: 0.98, c: p[2] },
      { rx: 0.26, ry: 0.48, y: 0.98, c: p[3] },
    ]
    arches.forEach((a) => {
      ctx.save()
      ctx.shadowColor = 'rgba(40,32,20,0.14)'
      ctx.shadowBlur = Math.min(w, h) * 0.04
      ctx.shadowOffsetY = -4
      ctx.fillStyle = a.c
      ctx.beginPath()
      ctx.ellipse(w * 0.5, h * a.y, w * a.rx, h * a.ry, 0, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    })
  } else if (id === 'organic-blobs') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const s = Math.min(w, h)
    const drawBlob = (cx: number, cy: number, r: number, color: string, rot: number) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      ctx.fillStyle = color
      ctx.beginPath()
      const pts = 8
      for (let i = 0; i <= pts; i++) {
        const ang = (i / pts) * Math.PI * 2
        const rad = r * (0.86 + 0.18 * Math.sin(ang * 3))
        const px = Math.cos(ang) * rad
        const py = Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else {
          const prev = ((i - 1) / pts) * Math.PI * 2
          const mid = (prev + ang) / 2
          const mr = r * (0.94 + 0.16 * Math.sin(mid * 3))
          ctx.quadraticCurveTo(Math.cos(mid) * mr * 1.12, Math.sin(mid) * mr * 1.12, px, py)
        }
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    drawBlob(w * 0.18, h * 0.2, s * 0.34, p[1], 0.4)
    drawBlob(w * 0.86, h * 0.28, s * 0.3, p[2], 1.2)
    drawBlob(w * 0.72, h * 0.88, s * 0.36, p[3], 2.1)
    drawBlob(w * 0.14, h * 0.82, s * 0.22, p[2] + 'BB', 0.8)
  } else if (id === 'cyber-grid') {
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, p[0])
    bg.addColorStop(0.55, '#19143A')
    bg.addColorStop(1, p[0])
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    const horizonY = h * 0.56
    // Neon horizon glow
    const glow = ctx.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, Math.max(w, h) * 0.45)
    glow.addColorStop(0, p[3] + 'AA')
    glow.addColorStop(0.35, p[1] + '66')
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)

    // Perspective grid lines
    ctx.strokeStyle = p[2] + '88'
    ctx.lineWidth = Math.max(1, w * 0.002)
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath()
      ctx.moveTo(w * 0.5 + i * w * 0.02, horizonY)
      ctx.lineTo(w * 0.5 + i * w * 0.18, h)
      ctx.stroke()
    }
    for (let j = 0; j < 12; j++) {
      const t = Math.pow(j / 11, 2.1)
      const y = horizonY + t * (h - horizonY)
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
  } else if (id === 'neon-ribbons') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const ribbons = [
      { c: p[1], y: 0.25, amp: 0.18, lw: 0.09, ph: 0 },
      { c: p[2], y: 0.52, amp: 0.15, lw: 0.075, ph: 1.5 },
      { c: p[3], y: 0.78, amp: 0.16, lw: 0.08, ph: 3.1 },
    ]
    const s = Math.min(w, h)
    ribbons.forEach((r) => {
      ctx.save()
      ctx.strokeStyle = r.c
      ctx.lineWidth = s * r.lw
      ctx.lineCap = 'round'
      ctx.shadowColor = r.c
      ctx.shadowBlur = s * 0.08
      ctx.beginPath()
      for (let i = 0; i <= 60; i++) {
        const t = i / 60
        const x = -w * 0.08 + t * w * 1.16
        const y = h * r.y + Math.sin(t * Math.PI * 2.2 + r.ph) * h * r.amp
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.restore()
    })
  } else if (id === 'minimal-ring') {
    ctx.fillStyle = p[0]
    ctx.fillRect(0, 0, w, h)
    const s = Math.min(w, h)
    ctx.strokeStyle = p[1]
    ctx.lineWidth = s * 0.06
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.48, s * 0.34, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = p[2]
    ctx.lineWidth = Math.max(2, s * 0.006)
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.48, s * 0.4, -Math.PI * 0.25, Math.PI * 0.65)
    ctx.stroke()
  }

  ctx.restore()
}

function createPrintTile(preset: BackgroundPreset, tileSize: number): HTMLCanvasElement {
  const tile = document.createElement('canvas')
  tile.width = tileSize
  tile.height = tileSize
  const c = tile.getContext('2d')!
  const p = preset.palette ?? ['#F7F3EC', '#1E1E24']
  const rand = mulberry32(
    preset.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  )

  c.fillStyle = p[0]
  c.fillRect(0, 0, tileSize, tileSize)

  const id = preset.printId
  if (id === 'polka') {
    c.fillStyle = p[1]
    const r = tileSize * 0.08
    const pts = [
      [0.25, 0.25],
      [0.75, 0.75],
    ]
    pts.forEach(([x, y]) => {
      c.beginPath()
      c.arc(x * tileSize, y * tileSize, r, 0, Math.PI * 2)
      c.fill()
    })
  } else if (id === 'stripes') {
    c.strokeStyle = p[1]
    c.lineWidth = tileSize * 0.14
    for (let i = -tileSize; i <= tileSize * 2; i += tileSize * 0.5) {
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i + tileSize, tileSize)
      c.stroke()
    }
  } else if (id === 'gingham') {
    c.fillStyle = p[1] + '55'
    c.fillRect(0, 0, tileSize * 0.5, tileSize)
    c.fillRect(0, 0, tileSize, tileSize * 0.5)
  } else if (id === 'grid') {
    c.strokeStyle = p[1]
    c.lineWidth = Math.max(1, tileSize * 0.025)
    c.strokeRect(0, 0, tileSize, tileSize)
    c.beginPath()
    c.moveTo(tileSize * 0.5, 0)
    c.lineTo(tileSize * 0.5, tileSize)
    c.moveTo(0, tileSize * 0.5)
    c.lineTo(tileSize, tileSize * 0.5)
    c.stroke()
  } else if (id === 'halftone') {
    c.fillStyle = p[1] + 'DD'
    const step = tileSize / 4
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const rad = step * (0.18 + 0.12 * Math.sin(((x + y) / 4) * Math.PI))
        c.beginPath()
        c.arc(x * step + step / 2, y * step + step / 2, rad, 0, Math.PI * 2)
        c.fill()
      }
    }
  } else if (id === 'linen') {
    c.strokeStyle = p[1]
    c.lineWidth = Math.max(1, tileSize * 0.02)
    for (let i = 0; i < tileSize; i += 6) {
      c.globalAlpha = 0.25 + rand() * 0.35
      c.beginPath()
      c.moveTo(0, i)
      c.lineTo(tileSize, i)
      c.stroke()
      c.strokeStyle = p[2] ?? p[1]
      c.beginPath()
      c.moveTo(i, 0)
      c.lineTo(i, tileSize)
      c.stroke()
    }
    c.globalAlpha = 1
  } else if (id === 'terrazzo') {
    const colors = p.slice(1)
    for (let i = 0; i < 24; i++) {
      const cx = rand() * tileSize
      const cy = rand() * tileSize
      const sz = tileSize * (0.04 + rand() * 0.09)
      const col = colors[Math.floor(rand() * colors.length)]
      const sides = 4 + Math.floor(rand() * 3)
      const rot = rand() * Math.PI * 2
      const drawChip = (ox: number, oy: number) => {
        c.save()
        c.translate(cx + ox, cy + oy)
        c.rotate(rot)
        c.fillStyle = col
        c.beginPath()
        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2
          const rad = sz * (0.65 + rand() * 0.5)
          const px = Math.cos(ang) * rad
          const py = Math.sin(ang) * rad
          if (s === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.closePath()
        c.fill()
        c.restore()
      }
      drawChip(0, 0)
      if (cx < sz * 1.5) drawChip(tileSize, 0)
      if (cx > tileSize - sz * 1.5) drawChip(-tileSize, 0)
      if (cy < sz * 1.5) drawChip(0, tileSize)
      if (cy > tileSize - sz * 1.5) drawChip(0, -tileSize)
    }
  } else if (id === 'confetti') {
    const colors = p.slice(1)
    for (let i = 0; i < 30; i++) {
      const cx = rand() * tileSize
      const cy = rand() * tileSize
      const col = colors[Math.floor(rand() * colors.length)]
      c.save()
      c.translate(cx, cy)
      c.rotate(rand() * Math.PI * 2)
      c.fillStyle = col
      if (i % 3 === 0) {
        c.beginPath()
        c.arc(0, 0, tileSize * 0.025, 0, Math.PI * 2)
        c.fill()
      } else {
        c.fillRect(-tileSize * 0.04, -tileSize * 0.015, tileSize * 0.08, tileSize * 0.03)
      }
      c.restore()
    }
  } else if (id === 'botanical') {
    const drawLeaf = (x: number, y: number, ang: number, scale: number, col: string) => {
      c.save()
      c.translate(x, y)
      c.rotate(ang)
      c.scale(scale, scale)
      c.fillStyle = col
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-tileSize * 0.14, -tileSize * 0.12, -tileSize * 0.1, -tileSize * 0.34, 0, -tileSize * 0.42)
      c.bezierCurveTo(tileSize * 0.1, -tileSize * 0.34, tileSize * 0.14, -tileSize * 0.12, 0, 0)
      c.fill()
      c.strokeStyle = p[0]
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(0, -2)
      c.lineTo(0, -tileSize * 0.34)
      c.stroke()
      c.restore()
    }
    drawLeaf(tileSize * 0.25, tileSize * 0.52, -0.5, 0.72, p[1])
    drawLeaf(tileSize * 0.78, tileSize * 0.42, 0.6, 0.62, p[3] ?? p[1])
    drawLeaf(tileSize * 0.56, tileSize * 0.94, 0.15, 0.76, p[2] ?? p[1])
    drawLeaf(tileSize * 0.12, tileSize * 0.96, -0.25, 0.52, p[3] ?? p[1])
  } else if (id === 'herringbone') {
    c.strokeStyle = p[1]
    c.lineWidth = tileSize * 0.08
    c.lineCap = 'square'
    const step = tileSize * 0.25
    for (let y = -step; y <= tileSize + step; y += step) {
      for (let x = -step; x <= tileSize + step; x += step * 2) {
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + step, y + step * 0.5)
        c.lineTo(x + step * 2, y)
        c.stroke()
      }
    }
  } else if (id === 'houndstooth') {
    const q = tileSize / 2
    c.fillStyle = p[1]
    c.fillRect(0, 0, q, q)
    c.beginPath()
    c.moveTo(q, 0)
    c.lineTo(tileSize, 0)
    c.lineTo(q, q)
    c.closePath()
    c.fill()
    c.beginPath()
    c.moveTo(0, q)
    c.lineTo(q, q)
    c.lineTo(0, tileSize)
    c.closePath()
    c.fill()
    c.beginPath()
    c.moveTo(q, q)
    c.lineTo(tileSize, q)
    c.lineTo(tileSize, tileSize)
    c.closePath()
    c.fill()
  }

  return tile
}

function drawMarble(ctx: CanvasRenderingContext2D, w: number, h: number, preset: BackgroundPreset) {
  const p = preset.palette ?? ['#F8F8F6', '#D9D7D2', '#B7B5AE', '#8E8D89']
  const rand = mulberry32(preset.id === 'print-marble-dark' ? 42 : 19)
  ctx.fillStyle = p[0]
  ctx.fillRect(0, 0, w, h)

  // Soft mineral washes
  for (let i = 0; i < 6; i++) {
    const x = rand() * w
    const y = rand() * h
    const r = Math.max(w, h) * (0.3 + rand() * 0.35)
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, p[1] + '55')
    g.addColorStop(1, p[0] + '00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }

  // Organic veins
  for (let v = 0; v < 14; v++) {
    let x = rand() * w
    let y = v % 2 === 0 ? 0 : rand() * h
    const ang = 0.5 + rand() * 0.7
    ctx.save()
    ctx.strokeStyle = v % 4 === 0 ? p[3] : p[2]
    ctx.globalAlpha = v % 4 === 0 ? 0.52 : 0.35
    ctx.lineWidth = (v % 4 === 0 ? 2.4 : 1.2) * (Math.min(w, h) / 700)
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s = 0; s < 40; s++) {
      x += Math.cos(ang + (rand() - 0.5) * 1.1) * (w * 0.045)
      y += Math.sin(ang + (rand() - 0.5) * 1.1) * (h * 0.045)
      ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.restore()
  }
}

function drawProceduralScene(ctx: CanvasRenderingContext2D, w: number, h: number, preset: BackgroundPreset) {
  const s = preset.sceneId
  if (s === 'studio-spot') {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.38, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72)
    g.addColorStop(0, '#FFFFFF')
    g.addColorStop(0.55, '#F0F1F3')
    g.addColorStop(1, '#CFD4DC')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // Subtle horizon floor
    const floor = ctx.createLinearGradient(0, h * 0.72, 0, h)
    floor.addColorStop(0, 'rgba(0,0,0,0)')
    floor.addColorStop(0.08, 'rgba(15,23,42,0.06)')
    floor.addColorStop(1, 'rgba(15,23,42,0.02)')
    ctx.fillStyle = floor
    ctx.fillRect(0, h * 0.72, w, h * 0.28)
  } else if (s === 'dark-spot') {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.36, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.68)
    g.addColorStop(0, '#3B4252')
    g.addColorStop(0.45, '#1B1F27')
    g.addColorStop(1, '#090A0D')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  } else if (s === 'window-gobo') {
    ctx.fillStyle = '#EAE4DA'
    ctx.fillRect(0, 0, w, h)
    const sun = ctx.createRadialGradient(w * 0.75, h * 0.2, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.85)
    sun.addColorStop(0, '#FFF8EE')
    sun.addColorStop(0.6, '#E9E0D2')
    sun.addColorStop(1, '#CFC2B0')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, w, h)

    ctx.save()
    ctx.filter = `blur(${Math.max(4, Math.min(w, h) * 0.016)}px)`
    ctx.fillStyle = 'rgba(72, 58, 44, 0.16)'
    ctx.translate(w * 0.15, -h * 0.1)
    ctx.rotate(0.28)
    // Soft window mullions
    ctx.fillRect(w * 0.18, 0, w * 0.045, h * 1.4)
    ctx.fillRect(w * 0.48, 0, w * 0.045, h * 1.4)
    ctx.fillRect(-w * 0.2, h * 0.42, w * 1.5, h * 0.045)
    ctx.fillRect(-w * 0.2, h * 0.86, w * 1.5, h * 0.045)
    ctx.restore()
  } else if (s === 'bokeh-warm') {
    const bg = ctx.createLinearGradient(0, 0, w, h)
    bg.addColorStop(0, '#1D1821')
    bg.addColorStop(0.5, '#332436')
    bg.addColorStop(1, '#1A131C')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    const rand = mulberry32(99)
    const cols = ['#FFE5B4', '#FFC87C', '#F9A8D4', '#FDE68A', '#FB923C']
    for (let i = 0; i < 28; i++) {
      const x = rand() * w
      const y = rand() * h
      const r = Math.min(w, h) * (0.04 + rand() * 0.13)
      const col = cols[Math.floor(rand() * cols.length)]
      ctx.fillStyle = col
      ctx.globalAlpha = 0.08 + rand() * 0.18
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (s === 'pastel-sky') {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#93C5FD')
    sky.addColorStop(0.58, '#E0F2FE')
    sky.addColorStop(1, '#FCE7F3')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    const rand = mulberry32(12)
    ctx.save()
    ctx.filter = `blur(${Math.max(8, Math.min(w, h) * 0.03)}px)`
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    for (let i = 0; i < 10; i++) {
      const x = rand() * w
      const y = h * (0.28 + rand() * 0.56)
      ctx.beginPath()
      ctx.ellipse(x, y, w * (0.14 + rand() * 0.14), h * (0.06 + rand() * 0.06), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

export async function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: BackgroundSettings
) {
  ctx.clearRect(0, 0, w, h)
  const { preset } = bg
  if (preset.category === 'transparent') return

  const needsFilter = bg.blur > 0 || bg.brightness !== 100
  const drawInner = async (target: CanvasRenderingContext2D) => {
    if (preset.category === 'plain') {
      target.fillStyle = preset.color ?? '#FFFFFF'
      target.fillRect(0, 0, w, h)
    } else if (preset.category === 'gradient') {
      drawGradient(target, w, h, preset, bg.gradientAngle)
    } else if (preset.category === 'abstract') {
      drawAbstract(target, w, h, preset)
    } else if (preset.category === 'print') {
      if (preset.printId === 'marble') {
        drawMarble(target, w, h, preset)
      } else {
        const baseTile = Math.max(48, Math.round((Math.min(w, h) / 5.5) * bg.patternScale))
        const tile = createPrintTile(preset, baseTile)
        const pattern = target.createPattern(tile, 'repeat')
        if (pattern) {
          target.fillStyle = pattern
          target.fillRect(0, 0, w, h)
        }
      }
    } else if (preset.imageUrl) {
      const img = await loadImage(preset.imageUrl)
      drawCoverImage(target, img, w, h, bg.fit)
    } else if (preset.sceneId) {
      drawProceduralScene(target, w, h, preset)
    }
  }

  if (needsFilter) {
    // Draw offscreen and expand slightly when blurring so edges never fade out
    const pad = Math.ceil(bg.blur * 2.2)
    const off = document.createElement('canvas')
    off.width = w
    off.height = h
    const octx = off.getContext('2d')!
    await drawInner(octx)

    ctx.save()
    ctx.filter = `blur(${bg.blur}px) brightness(${bg.brightness}%)`
    ctx.drawImage(off, -pad, -pad, w + pad * 2, h + pad * 2)
    ctx.restore()
  } else {
    await drawInner(ctx)
  }

  if (bg.overlayOpacity > 0) {
    ctx.save()
    ctx.globalAlpha = bg.overlayOpacity
    ctx.fillStyle = bg.overlayColor
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }
}

export interface CompositeOptions {
  subject: HTMLCanvasElement | HTMLImageElement
  bg: BackgroundSettings
  transform: SubjectTransform
  adjustments: SubjectAdjustments
  shadow: ShadowSettings
  width: number
  height: number
}

export async function renderComposite(ctx: CanvasRenderingContext2D, opts: CompositeOptions) {
  const { subject, bg, transform, adjustments, shadow, width: w, height: h } = opts
  await drawBackground(ctx, w, h, bg)

  const sw = subject instanceof HTMLImageElement ? subject.naturalWidth : subject.width
  const sh = subject instanceof HTMLImageElement ? subject.naturalHeight : subject.height
  if (sw === 0 || sh === 0) return

  // Compute subject contain fit relative to canvas
  const sr = sw / sh
  const cr = w / h
  let drawW = w
  let drawH = h
  if (sr > cr) {
    drawW = w
    drawH = w / sr
  } else {
    drawH = h
    drawW = h * sr
  }

  // Optional edge feathering on offscreen canvas when > 0
  let subjectSource: HTMLCanvasElement | HTMLImageElement = subject
  if (adjustments.edgeFeather > 0) {
    const fCanvas = document.createElement('canvas')
    fCanvas.width = sw
    fCanvas.height = sh
    const fctx = fCanvas.getContext('2d')!
    // Create slightly blurred alpha mask
    const mask = document.createElement('canvas')
    mask.width = sw
    mask.height = sh
    const mctx = mask.getContext('2d')!
    mctx.filter = `blur(${adjustments.edgeFeather}px)`
    mctx.drawImage(subject, 0, 0)
    // Mask subject cleanly with feathered alpha
    fctx.drawImage(mask, 0, 0)
    fctx.globalCompositeOperation = 'source-in'
    fctx.drawImage(subject, 0, 0)
    subjectSource = fCanvas
  }

  const cx = w / 2 + transform.x * w
  const cy = h / 2 + transform.y * h
  const scaleFactor = Math.min(w, h) / 700 // normalize shadow metrics to output size

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((transform.rotation * Math.PI) / 180)
  ctx.scale(transform.flipX ? -transform.scale : transform.scale, transform.scale)

  // Drop shadow
  if (shadow.enabled && shadow.opacity > 0) {
    ctx.shadowColor = hexToRgba(shadow.color, shadow.opacity)
    ctx.shadowBlur = shadow.blur * scaleFactor
    ctx.shadowOffsetX = shadow.offsetX * scaleFactor
    ctx.shadowOffsetY = shadow.offsetY * scaleFactor
  }

  // Color match filters
  const filters: string[] = []
  if (adjustments.brightness !== 100) filters.push(`brightness(${adjustments.brightness}%)`)
  if (adjustments.contrast !== 100) filters.push(`contrast(${adjustments.contrast}%)`)
  if (adjustments.saturation !== 100) filters.push(`saturate(${adjustments.saturation}%)`)
  if (adjustments.warmth > 0) filters.push(`sepia(${adjustments.warmth}%)`)
  if (adjustments.warmth < 0) filters.push(`hue-rotate(${adjustments.warmth * 0.6}deg)`)
  if (filters.length) {
    ctx.filter = filters.join(' ')
  }

  ctx.drawImage(subjectSource, -drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16) || 0
  const g = parseInt(clean.slice(2, 4), 16) || 0
  const b = parseInt(clean.slice(4, 6), 16) || 0
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

// Thumbnail generator cached in memory for sidebar swatches
const thumbCache = new Map<string, string>()

export async function getPresetThumbnail(preset: BackgroundPreset): Promise<string> {
  if (preset.imageUrl) return preset.imageUrl
  const cached = thumbCache.get(preset.id)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 120
  const ctx = canvas.getContext('2d')!
  await drawBackground(ctx, 160, 120, {
    preset,
    blur: 0,
    brightness: 100,
    overlayColor: '#000000',
    overlayOpacity: 0,
    patternScale: 1,
    gradientAngle: preset.gradient?.angle ?? 135,
    fit: 'cover',
  })
  const url = canvas.toDataURL('image/png')
  thumbCache.set(preset.id, url)
  return url
}
