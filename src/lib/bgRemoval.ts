import { preload, removeBackground, type Config } from '@imgly/background-removal'

export type AiModelQuality = 'isnet_quint8' | 'isnet_fp16'

const MAX_INFERENCE_EDGE = 1280
let preloadPromise: Promise<void> | null = null

/**
 * Warm up the lightweight quantized model in the background while the user
 * picks a photo, so the first removal starts almost immediately.
 */
export function warmAiModel(model: AiModelQuality = 'isnet_quint8') {
  if (preloadPromise) return
  preloadPromise = preload({
    model,
    output: { format: 'image/png', quality: 1 },
  }).catch(() => {
    preloadPromise = null
  })
}

async function sourceToBlob(source: Blob | File | string): Promise<Blob> {
  if (source instanceof Blob) return source
  const absUrl =
    source.startsWith('blob:') || source.startsWith('data:')
      ? source
      : new URL(source, window.location.origin).href
  const res = await fetch(absUrl)
  if (!res.ok) {
    throw new Error(`Failed to load source image (HTTP ${res.status})`)
  }
  return res.blob()
}

async function loadBlobToImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Downscales huge photos before sending to AI inference (dramatically faster &
 * avoids mobile memory crashes), while keeping the original full-res image to
 * reapply the crisp alpha mask at the end.
 */
async function prepareInferenceBlob(originalImg: HTMLImageElement): Promise<{
  blob: Blob
  wasResized: boolean
}> {
  const w = originalImg.naturalWidth
  const h = originalImg.naturalHeight
  const maxDim = Math.max(w, h)
  const scale = maxDim > MAX_INFERENCE_EDGE ? MAX_INFERENCE_EDGE / maxDim : 1
  const tw = Math.max(1, Math.round(w * scale))
  const th = Math.max(1, Math.round(h * scale))

  const c = document.createElement('canvas')
  c.width = tw
  c.height = th
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(originalImg, 0, 0, tw, th)

  const blob = await new Promise<Blob | null>((resolve) =>
    c.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
  )
  if (!blob) throw new Error('Could not prepare image for processing')
  return { blob, wasResized: scale < 1 }
}

/**
 * Applies a (possibly smaller) AI cutout alpha mask cleanly onto the original
 * full-resolution image so downloaded files stay razor sharp.
 */
function applyMaskToFullRes(
  originalImg: HTMLImageElement,
  cutoutImg: HTMLImageElement
): HTMLCanvasElement {
  const ow = originalImg.naturalWidth
  const oh = originalImg.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = ow
  canvas.height = oh
  const ctx = canvas.getContext('2d')!

  // Upscale alpha mask cleanly
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(cutoutImg, 0, 0, ow, oh)
  // Paint original crisp RGB pixels strictly inside the alpha mask
  ctx.globalCompositeOperation = 'source-in'
  ctx.drawImage(originalImg, 0, 0, ow, oh)
  ctx.globalCompositeOperation = 'source-over'
  return canvas
}

export async function runAiBackgroundRemoval(
  source: Blob | File | string,
  options: {
    model?: AiModelQuality
    onProgress?: (progress: number, message: string) => void
  } = {}
): Promise<HTMLCanvasElement> {
  const { model = 'isnet_quint8', onProgress } = options

  onProgress?.(6, 'Preparing photo…')
  const rawBlob = await sourceToBlob(source)
  const originalImg = await loadBlobToImage(rawBlob)
  const { blob: inferBlob, wasResized } = await prepareInferenceBlob(originalImg)

  const config: Config = {
    model,
    device: 'cpu',
    output: {
      format: 'image/png',
      quality: 1,
    },
    progress: (key, current, total) => {
      if (!onProgress) return
      const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0
      if (key.startsWith('fetch:')) {
        onProgress(8 + Math.round(ratio * 48), `Loading fast AI model… ${Math.round(ratio * 100)}%`)
      } else if (key.startsWith('compute:inference')) {
        onProgress(56 + Math.round(ratio * 36), 'Removing background…')
      } else {
        onProgress(94, 'Cleaning up edges…')
      }
    },
  }

  let resultBlob: Blob
  try {
    resultBlob = await removeBackground(inferBlob, config)
  } catch (firstErr) {
    // One automatic retry on transient fetch/WASM hiccup
    onProgress?.(12, 'Retrying background removal…')
    try {
      resultBlob = await removeBackground(inferBlob, config)
    } catch {
      throw firstErr
    }
  }

  onProgress?.(97, 'Sharpening final cutout…')
  const cutoutImg = await loadBlobToImage(resultBlob)

  const finalCanvas = wasResized
    ? applyMaskToFullRes(originalImg, cutoutImg)
    : (() => {
        const c = document.createElement('canvas')
        c.width = cutoutImg.naturalWidth
        c.height = cutoutImg.naturalHeight
        c.getContext('2d')!.drawImage(cutoutImg, 0, 0)
        return c
      })()

  onProgress?.(100, 'Done')
  return finalCanvas
}

/**
 * Fast color-based background remover (good for solid studio shots or quick fallback).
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
      const ratio =
        (Math.sqrt(d) - Math.sqrt(tolSq)) / Math.max(1, Math.sqrt(softTolSq) - Math.sqrt(tolSq))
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
