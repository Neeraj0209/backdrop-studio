import { removeBackground, type Config } from '@imgly/background-removal'

export type AiModelQuality = 'isnet_quint8' | 'isnet_fp16' | 'isnet'

export async function runAiBackgroundRemoval(
  source: Blob | File | string,
  options: {
    model?: AiModelQuality
    onProgress?: (progress: number, message: string) => void
  } = {}
): Promise<HTMLCanvasElement> {
  const { model = 'isnet', onProgress } = options

  const config: Config = {
    model,
    output: {
      format: 'image/png',
      quality: 1,
    },
    progress: (key, current, total) => {
      if (!onProgress) return
      const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0
      if (key.startsWith('fetch:')) {
        onProgress(Math.round(ratio * 65), `Downloading AI model… ${Math.round(ratio * 100)}%`)
      } else if (key.startsWith('compute:inference')) {
        onProgress(65 + Math.round(ratio * 30), 'Detecting subject edges…')
      } else {
        onProgress(95, 'Refining cutout mask…')
      }
    },
  }

  onProgress?.(4, 'Initializing local AI engine…')
  // Always resolve relative/local string URLs into a real Blob so @imgly never
  // resolves them against its remote publicPath CDN (https://staticimgly.com).
  let input: Blob | File | string = source
  if (typeof source === 'string' && !source.startsWith('blob:') && !source.startsWith('data:')) {
    const absUrl = new URL(source, window.location.origin).href
    const res = await fetch(absUrl)
    if (!res.ok) {
      throw new Error(`Failed to load source image (HTTP ${res.status})`)
    }
    input = await res.blob()
  }
  const blob = await removeBackground(input, config)
  onProgress?.(98, 'Finalizing transparent PNG…')

  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    onProgress?.(100, 'Background removed')
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Fast color-based background remover (good for solid studio shots or quick fallback).
 * Flood-fills from image corners within a perceptual RGB color tolerance.
 */
export function removeSolidColorBg(
  originalImg: HTMLImageElement,
  tolerance = 38
): HTMLCanvasElement {
  const w = originalImg.naturalWidth
  const h = originalImg.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(originalImg, 0, 0)

  const imgData = ctx.getImageData(0, 0, w, h)
  const data = imgData.data

  // Sample average corner colors
  const corners = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ]
  const samples = corners.map(([cx, cy]) => {
    const idx = (cy * w + cx) * 4
    return [data[idx], data[idx + 1], data[idx + 2]]
  })

  const tolSq = tolerance * tolerance * 3
  const softTolSq = (tolerance + 18) * (tolerance + 18) * 3
  const visited = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let qHead = 0
  let qTail = 0

  const minDistSq = (r: number, g: number, b: number) => {
    let best = Infinity
    for (let i = 0; i < samples.length; i++) {
      const dr = r - samples[i][0]
      const dg = g - samples[i][1]
      const db = b - samples[i][2]
      const d = dr * dr + dg * dg + db * db
      if (d < best) best = d
    }
    return best
  }

  // Seed border pixels
  const push = (x: number, y: number) => {
    const p = y * w + x
    if (visited[p]) return
    const idx = p * 4
    if (minDistSq(data[idx], data[idx + 1], data[idx + 2]) <= softTolSq) {
      visited[p] = 1
      queue[qTail++] = p
    }
  }

  for (let x = 0; x < w; x++) {
    push(x, 0)
    push(x, h - 1)
  }
  for (let y = 0; y < h; y++) {
    push(0, y)
    push(w - 1, y)
  }

  while (qHead < qTail) {
    const p = queue[qHead++]
    const x = p % w
    const y = (p - x) / w
    const idx = p * 4
    const d = minDistSq(data[idx], data[idx + 1], data[idx + 2])
    if (d <= tolSq) {
      data[idx + 3] = 0
    } else {
      const ratio = (Math.sqrt(d) - Math.sqrt(tolSq)) / Math.max(1, Math.sqrt(softTolSq) - Math.sqrt(tolSq))
      data[idx + 3] = Math.round(Math.min(1, Math.max(0, ratio)) * data[idx + 3])
    }

    if (x > 0) push(x - 1, y)
    if (x < w - 1) push(x + 1, y)
    if (y > 0) push(x, y - 1)
    if (y < h - 1) push(x, y + 1)
  }

  ctx.putImageData(imgData, 0, 0)
  return canvas
}

export function imageToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  return canvas
}
