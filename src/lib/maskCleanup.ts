export interface MaskCleanupOptions {
  /** 0 = untouched raw AI alpha, 100 = very aggressive ghost/halo removal */
  cleanupStrength: number
  /** Slightly trims bright halo fringe around cutout edges */
  defringe?: boolean
}

/**
 * Cleans up semi-transparent ghost residue and soft halo haze left by AI segmentation.
 * Uses a smooth S-ramp (alpha window) so hair/knit edges stay natural while ghosted
 * background objects (alpha 10–110) become cleanly transparent.
 */
export function applyMaskCleanup(
  rawCanvas: HTMLCanvasElement,
  opts: MaskCleanupOptions
): HTMLCanvasElement {
  const { cleanupStrength, defringe = true } = opts
  const w = rawCanvas.width
  const h = rawCanvas.height
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!
  ctx.drawImage(rawCanvas, 0, 0)

  if (cleanupStrength <= 0 && !defringe) return out

  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data
  const t = Math.max(0, Math.min(1, cleanupStrength / 100))

  // At t=0.55 (default), alpha <= 108 becomes 0 (kills ghosted plush/shadows),
  // alpha >= 218 becomes 255 (solid crisp subject), smooth ramp between.
  const lowCut = Math.round(t * 196)
  const highCut = Math.max(lowCut + 18, Math.round(255 - t * 68))
  const span = Math.max(1, highCut - lowCut)

  // Step 1: Alpha curve (ghost suppression + crisp subject core)
  if (cleanupStrength > 0) {
    for (let i = 3; i < data.length; i += 4) {
      const a = data[i]
      if (a <= lowCut) {
        data[i] = 0
      } else if (a >= highCut) {
        data[i] = 255
      } else {
        const norm = (a - lowCut) / span
        // Smoothstep for cleaner anti-aliased edge
        const smooth = norm * norm * (3 - 2 * norm)
        data[i] = Math.round(smooth * 255)
      }
    }
  }

  // Step 2: Salt-and-pepper pinhole fill + stray speck removal (removes isolated
  // 1-2px holes inside faces/sweaters and isolated dark background flecks near hair)
  if (w > 6 && h > 6) {
    const passA = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p++) {
      passA[p] = data[p * 4 + 3]
    }
    // 5×5 neighborhood fill kills 1-3px pinholes & stray speckles without softening real edges
    const radius = 2
    for (let y = radius; y < h - radius; y++) {
      const row = y * w
      for (let x = radius; x < w - radius; x++) {
        const p = row + x
        const a = passA[p]
        let solid = 0
        let empty = 0
        let sum = 0
        let count = 0
        for (let dy = -radius; dy <= radius; dy++) {
          const nr = (y + dy) * w
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx === 0 && dy === 0) continue
            const na = passA[nr + x + dx]
            if (na > 200) solid++
            else if (na < 40) empty++
            sum += na
            count++
          }
        }
        // Pinhole inside confident foreground (e.g., face/neck/sweater)
        if (a < 220 && solid >= 16) {
          data[p * 4 + 3] = 255
        }
        // Isolated stray fleck floating in empty background
        else if (a > 0 && empty >= 18) {
          data[p * 4 + 3] = 0
        }
        // Soften tiny edge anomalies during defringe
        else if (defringe && a > 0 && a < 210 && solid < 5) {
          data[p * 4 + 3] = Math.round(Math.min(a, (sum / count) * 0.85))
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0)
  return out
}

/**
 * Keeps only the main (largest) connected foreground subject island and removes
 * stray disconnected background objects, floating stickers, or ghosted patches.
 * Also preserves secondary islands that are >= 35% of the main subject size so
 * pairs of people/products aren't accidentally deleted.
 */
export function keepMainSubjectOnly(
  canvas: HTMLCanvasElement,
  minKeepRatio = 0.45
): {
  canvas: HTMLCanvasElement
  removedIslands: number
} {
  const w = canvas.width
  const h = canvas.height
  const total = w * h
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!
  ctx.drawImage(canvas, 0, 0)

  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data

  const labels = new Int32Array(total) // 0 = unvisited
  const queue = new Int32Array(total)
  const sizes: number[] = [0] // 1-indexed component sizes
  const threshold = 24
  let nextLabel = 1

  for (let p = 0; p < total; p++) {
    if (labels[p] !== 0 || data[p * 4 + 3] <= threshold) continue
    const label = nextLabel++
    let head = 0
    let tail = 0
    labels[p] = label
    queue[tail++] = p

    while (head < tail) {
      const curr = queue[head++]
      const x = curr % w
      const y = (curr - x) / w

      if (x > 0) {
        const n = curr - 1
        if (labels[n] === 0 && data[n * 4 + 3] > threshold) {
          labels[n] = label
          queue[tail++] = n
        }
      }
      if (x < w - 1) {
        const n = curr + 1
        if (labels[n] === 0 && data[n * 4 + 3] > threshold) {
          labels[n] = label
          queue[tail++] = n
        }
      }
      if (y > 0) {
        const n = curr - w
        if (labels[n] === 0 && data[n * 4 + 3] > threshold) {
          labels[n] = label
          queue[tail++] = n
        }
      }
      if (y < h - 1) {
        const n = curr + w
        if (labels[n] === 0 && data[n * 4 + 3] > threshold) {
          labels[n] = label
          queue[tail++] = n
        }
      }
    }

    sizes.push(tail)
  }

  if (sizes.length <= 2) {
    return { canvas: out, removedIslands: 0 }
  }

  let maxSize = 0
  for (let i = 1; i < sizes.length; i++) {
    if (sizes[i] > maxSize) maxSize = sizes[i]
  }

  // Keep the main subject and any sibling subject >= minKeepRatio of maxSize
  const minKeep = maxSize * minKeepRatio
  const keepLabel = new Uint8Array(sizes.length)
  let removedIslands = 0
  for (let i = 1; i < sizes.length; i++) {
    if (sizes[i] >= minKeep) {
      keepLabel[i] = 1
    } else if (sizes[i] > 10) {
      removedIslands++
    }
  }

  for (let p = 0; p < total; p++) {
    const lbl = labels[p]
    if (lbl === 0 || keepLabel[lbl] === 0) {
      data[p * 4 + 3] = 0
    }
  }

  ctx.putImageData(imgData, 0, 0)
  return { canvas: out, removedIslands }
}

/**
 * 1-click Magic Erase Wand: flood-fills from (startX, startY) across connected
 * pixels whose RGB color is similar to the clicked spot (using the original
 * image colors so subject edges stay accurate) and erases them cleanly with a
 * subtle soft feather at the boundary.
 */
export function magicEraseAtPoint(
  cutoutCanvas: HTMLCanvasElement,
  originalImg: HTMLImageElement,
  startX: number,
  startY: number,
  tolerance = 32
): { canvas: HTMLCanvasElement; erasedPixels: number } {
  const w = cutoutCanvas.width
  const h = cutoutCanvas.height
  const sx = Math.max(0, Math.min(w - 1, Math.round(startX)))
  const sy = Math.max(0, Math.min(h - 1, Math.round(startY)))

  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!
  ctx.drawImage(cutoutCanvas, 0, 0)

  const cutoutData = ctx.getImageData(0, 0, w, h)
  const outPixels = cutoutData.data

  // Read original RGB pixels at cutout resolution for reliable color boundary detection
  const origCanvas = document.createElement('canvas')
  origCanvas.width = w
  origCanvas.height = h
  const octx = origCanvas.getContext('2d')!
  octx.drawImage(originalImg, 0, 0, w, h)
  const origPixels = octx.getImageData(0, 0, w, h).data

  // Average a 3x3 patch around click point so noise doesn't skew target color
  let tr = 0
  let tg = 0
  let tb = 0
  let samples = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = Math.max(0, Math.min(w - 1, sx + dx))
      const ny = Math.max(0, Math.min(h - 1, sy + dy))
      const idx = (ny * w + nx) * 4
      if (outPixels[idx + 3] > 10) {
        tr += origPixels[idx]
        tg += origPixels[idx + 1]
        tb += origPixels[idx + 2]
        samples++
      }
    }
  }
  if (samples === 0) {
    return { canvas: out, erasedPixels: 0 }
  }
  tr /= samples
  tg /= samples
  tb /= samples

  // Perceptual weighted RGB distance squared
  const colorDist = (idx: number) => {
    const dr = origPixels[idx] - tr
    const dg = origPixels[idx + 1] - tg
    const db = origPixels[idx + 2] - tb
    return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11)
  }

  const hardTol = tolerance * 0.78
  const softTol = tolerance * 1.18
  const total = w * h
  const visited = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0
  let erasedPixels = 0

  const seed = sy * w + sx
  visited[seed] = 1
  queue[tail++] = seed

  while (head < tail) {
    const p = queue[head++]
    const idx = p * 4
    const alpha = outPixels[idx + 3]
    if (alpha === 0) continue

    const d = colorDist(idx)
    if (d <= hardTol) {
      outPixels[idx + 3] = 0
      erasedPixels++
    } else if (d <= softTol) {
      const ratio = (d - hardTol) / Math.max(1, softTol - hardTol)
      outPixels[idx + 3] = Math.round(alpha * ratio * ratio)
      erasedPixels++
      // Don't expand aggressively past the soft boundary
      continue
    } else {
      continue
    }

    const x = p % w
    const y = (p - x) / w
    if (x > 0 && !visited[p - 1]) {
      visited[p - 1] = 1
      queue[tail++] = p - 1
    }
    if (x < w - 1 && !visited[p + 1]) {
      visited[p + 1] = 1
      queue[tail++] = p + 1
    }
    if (y > 0 && !visited[p - w]) {
      visited[p - w] = 1
      queue[tail++] = p - w
    }
    if (y < h - 1 && !visited[p + w]) {
      visited[p + w] = 1
      queue[tail++] = p + w
    }
  }

  ctx.putImageData(cutoutData, 0, 0)
  return { canvas: out, erasedPixels }
}
