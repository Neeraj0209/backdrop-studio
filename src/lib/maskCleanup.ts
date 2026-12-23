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

  // Step 2: Light edge defringe (removes isolated 1px translucent halo specs & weak fringe)
  if (defringe && w > 4 && h > 4) {
    const alphaCopy = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p++) {
      alphaCopy[p] = data[p * 4 + 3]
    }
    for (let y = 1; y < h - 1; y++) {
      const row = y * w
      for (let x = 1; x < w - 1; x++) {
        const p = row + x
        const a = alphaCopy[p]
        if (a > 0 && a < 210) {
          // Count solid neighbors in 3x3
          let solid = 0
          for (let dy = -1; dy <= 1; dy++) {
            const nr = (y + dy) * w
            for (let dx = -1; dx <= 1; dx++) {
              if (alphaCopy[nr + x + dx] > 180) solid++
            }
          }
          if (solid === 0) {
            // Isolated semi-transparent speck
            data[p * 4 + 3] = 0
          } else if (solid < 3) {
            // Faint outer fringe — soften slightly inward
            data[p * 4 + 3] = Math.round(a * 0.55)
          }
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
