import {
  AutoModel,
  AutoProcessor,
  env,
  RawImage,
  type PreTrainedModel,
  type Processor,
} from '@huggingface/transformers'

export type AiModelQuality = 'rmbg_fast' | 'rmbg_hd'

// Prefer browser cache so subsequent runs load instantly without re-downloading
env.allowLocalModels = false
env.useBrowserCache = true

let proxyProbePromise: Promise<boolean> | null = null
let proxyIsActive = false
let lastFetchFailure = ''

// Track exact failing remote URL/status inside Transformers.js for clear diagnostics
const nativeFetch = globalThis.fetch.bind(globalThis)
env.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.href
      : input.url
  try {
    const res = await nativeFetch(input, init)
    if (!res.ok && res.status !== 206) {
      lastFetchFailure = `HTTP ${res.status} at ${urlStr}`
    }
    return res
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    lastFetchFailure = `${msg} (${urlStr})`
    throw err
  }
}

/**
 * Checks if our same-origin Cloudflare Worker proxy (/hf/* and /ort/*) is active.
 * When live on Cloudflare, routing model + WASM fetches through the Worker avoids
 * cross-origin redirects and ISP blocks on huggingface.co / jsdelivr.
 */
async function configureModelOrigin(): Promise<void> {
  if (!proxyProbePromise) {
    proxyProbePromise = (async () => {
      try {
        const res = await fetch('/hf/briaai/RMBG-1.4/resolve/main/config.json', {
          method: 'GET',
        })
        if (!res.ok) return false
        if (res.headers.get('X-BG-Proxy') === '1') return true
        // Hugging Face serves config.json as text/plain; verify JSON body rather than content-type
        const ct = res.headers.get('content-type') || ''
        if (ct.includes('html')) return false
        const text = await res.text()
        return text.trim().startsWith('{')
      } catch {
        return false
      }
    })()
  }

  const hasProxy = await proxyProbePromise
  proxyIsActive = hasProxy
  if (hasProxy) {
    const origin = window.location.origin
    env.remoteHost = `${origin}/hf/`
    const wasmEnv = env.backends?.onnx?.wasm
    if (wasmEnv && typeof wasmEnv.wasmPaths === 'object' && wasmEnv.wasmPaths) {
      const mjs = String(wasmEnv.wasmPaths.mjs || '')
      const usePlain = mjs && !mjs.includes('.asyncify')
      const suffix = usePlain ? '' : '.asyncify'
      wasmEnv.wasmPaths = {
        mjs: `${origin}/ort/ort-wasm-simd-threaded${suffix}.mjs`,
        wasm: `${origin}/ort/ort-wasm-simd-threaded${suffix}.wasm`,
      }
    }
  } else {
    env.remoteHost = 'https://huggingface.co/'
  }

  if (env.backends?.onnx?.wasm) {
    if (typeof globalThis.crossOriginIsolated !== 'boolean' || !globalThis.crossOriginIsolated) {
      env.backends.onnx.wasm.numThreads = 1
    }
  }
}

const MODEL_ID = 'briaai/RMBG-1.4'
// RMBG-1.4's native resolution is 1024×1024; resizing huge uploads down to 1024px
// maximizes speed & minimizes memory with zero accuracy loss inside the model.
const MAX_INFERENCE_EDGE = 1024
const MAX_CLOUD_EDGE = 2048

let cloudCapPromise: Promise<boolean> | null = null

async function isCloudAvailable(): Promise<boolean> {
  if (!cloudCapPromise) {
    cloudCapPromise = (async () => {
      try {
        const res = await nativeFetch('/api/capabilities')
        const ct = res.headers.get('content-type') || ''
        if (!res.ok || !ct.includes('json')) return false
        const data = (await res.json()) as { cloudAvailable?: boolean }
        return Boolean(data.cloudAvailable)
      } catch {
        return false
      }
    })()
  }
  return cloudCapPromise
}

async function runCloudRemoval(originalImg: HTMLImageElement): Promise<HTMLCanvasElement> {
  const w = originalImg.naturalWidth
  const h = originalImg.naturalHeight
  const maxDim = Math.max(w, h)
  const scale = maxDim > MAX_CLOUD_EDGE ? MAX_CLOUD_EDGE / maxDim : 1
  const tw = Math.max(1, Math.round(w * scale))
  const th = Math.max(1, Math.round(h * scale))

  const c = document.createElement('canvas')
  c.width = tw
  c.height = th
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(originalImg, 0, 0, tw, th)

  // Send compact JPEG data URL (< 1.5MB) to Worker -> fal.ai / remove.bg
  const imageDataUrl = c.toDataURL('image/jpeg', 0.92)
  const res = await nativeFetch('/api/remove-bg', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl }),
  })
  if (!res.ok) {
    throw new Error(`Cloud AI failed (${res.status})`)
  }
  const blob = await res.blob()
  const cutoutImg = await sourceToImage(blob)

  const out = document.createElement('canvas')
  out.width = cutoutImg.naturalWidth
  out.height = cutoutImg.naturalHeight
  out.getContext('2d')!.drawImage(cutoutImg, 0, 0)
  return out
}

interface LoadedEngine {
  model: PreTrainedModel
  processor: Processor
  device: 'webgpu' | 'wasm'
}

let cachedEngine: {
  key: string
  promise: Promise<LoadedEngine>
} | null = null

let webgpuSupportPromise: Promise<boolean> | null = null

async function hasWebGPU(): Promise<boolean> {
  if (webgpuSupportPromise) return webgpuSupportPromise
  webgpuSupportPromise = (async () => {
    try {
      const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }
      if (!nav.gpu) return false
      const adapter = await nav.gpu.requestAdapter()
      return Boolean(adapter)
    } catch {
      return false
    }
  })()
  return webgpuSupportPromise
}

async function getEngine(
  quality: AiModelQuality,
  onProgress?: (progress: number, message: string) => void
): Promise<LoadedEngine> {
  await configureModelOrigin()
  const gpuAvailable = await hasWebGPU()
  const device: 'webgpu' | 'wasm' = gpuAvailable ? 'webgpu' : 'wasm'
  // Use fp16 on WebGPU (much cleaner, avoids INT8 shader speckle noise!) and when HD requested.
  // Fall back to smaller q8 on CPU/WASM devices for faster download & inference.
  const dtype: 'fp16' | 'q8' = gpuAvailable || quality === 'rmbg_hd' ? 'fp16' : 'q8'
  const key = `${MODEL_ID}:${device}:${dtype}`

  if (cachedEngine && cachedEngine.key === key) {
    return cachedEngine.promise
  }

  const create = async (dev: 'webgpu' | 'wasm', dt: 'fp16' | 'q8'): Promise<LoadedEngine> => {
    const progress_callback = (info: { status?: string; progress?: number }) => {
      if (!onProgress) return
      if (info.status === 'progress' && typeof info.progress === 'number') {
        const pct = Math.min(100, Math.max(0, Math.round(info.progress)))
        onProgress(8 + Math.round((pct / 100) * 52), `Loading RMBG AI… ${pct}%`)
      } else if (info.status === 'ready') {
        onProgress(64, 'Removing background…')
      }
    }

    const model = await AutoModel.from_pretrained(MODEL_ID, {
      device: dev,
      dtype: dt,
      // Required for RMBG-1.4 because config.json declares SegformerForSemanticSegmentation
      config: { model_type: 'custom' } as never,
      progress_callback,
    })

    const processor = await AutoProcessor.from_pretrained(MODEL_ID, {
      config: {
        do_normalize: true,
        do_pad: false,
        do_rescale: true,
        do_resize: true,
        image_mean: [0.5, 0.5, 0.5],
        feature_extractor_type: 'ImageFeatureExtractor',
        image_std: [1, 1, 1],
        resample: 2,
        rescale_factor: 0.00392156862745098,
        size: { width: 1024, height: 1024 },
      },
    })

    return { model, processor, device: dev }
  }

  const promise = create(device, dtype).catch(async (err) => {
    if (device === 'webgpu' || dtype !== 'q8') {
      try {
        const fallback = await create('wasm', 'q8')
        cachedEngine = { key: `${MODEL_ID}:wasm:q8`, promise: Promise.resolve(fallback) }
        return fallback
      } catch {
        // Fall through to clear cache so user retry works cleanly
      }
    }
    cachedEngine = null
    throw err
  })

  cachedEngine = { key, promise }
  return promise
}

/**
 * Silently warms up BRIA RMBG-1.4 in the background while the user chooses a photo.
 */
export function warmAiModel(quality: AiModelQuality = 'rmbg_fast') {
  void getEngine(quality).catch(() => {
    // Ignore silent warmup failure; real run will retry cleanly
  })
}

async function sourceToImage(
  source: HTMLImageElement | Blob | File | string
): Promise<HTMLImageElement> {
  if (source instanceof HTMLImageElement) {
    if (source.complete && source.naturalWidth > 0) return source
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      source.onload = () => resolve(source)
      source.onerror = () => reject(new Error('Failed to decode source image'))
    })
  }
  if (typeof source === 'string') {
    const absUrl =
      source.startsWith('blob:') || source.startsWith('data:')
        ? source
        : new URL(source, window.location.origin).href
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      if (!absUrl.startsWith('blob:') && !absUrl.startsWith('data:')) {
        img.crossOrigin = 'anonymous'
      }
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Failed to load source image'))
      img.src = absUrl
    })
  }
  const url = URL.createObjectURL(source)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Failed to decode image file'))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Downscales large uploads to max 1024px edge before AI inference for speed &
 * stability, while keeping the original image so the final cutout stays full-res.
 */
function prepareInferenceCanvas(originalImg: HTMLImageElement): HTMLCanvasElement {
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
  return c
}

function applyFloatMaskToFullRes(
  originalImg: HTMLImageElement,
  maskData: Float32Array | Uint8Array | number[],
  mw: number,
  mh: number
): HTMLCanvasElement {
  const ow = originalImg.naturalWidth
  const oh = originalImg.naturalHeight

  // Clamp strictly to [0, 1] before mapping to [0, 255] so values like 1.004 never
  // wrap around to 0 (transparent pinholes inside face/sweater) or -0.004 to 255 (dark specks).
  const maskCanvas = document.createElement('canvas')
  maskCanvas.width = mw
  maskCanvas.height = mh
  const mctx = maskCanvas.getContext('2d')!
  const imgData = mctx.createImageData(mw, mh)
  const out = imgData.data

  for (let i = 0; i < mw * mh; i++) {
    const raw = maskData[i]
    const clamped = raw <= 0 ? 0 : raw >= 1 ? 1 : raw
    const p = i * 4
    out[p] = 255
    out[p + 1] = 255
    out[p + 2] = 255
    out[p + 3] = Math.round(clamped * 255)
  }
  mctx.putImageData(imgData, 0, 0)

  // Upscale alpha smoothly & clip the crisp original full-resolution RGB image
  const finalCanvas = document.createElement('canvas')
  finalCanvas.width = ow
  finalCanvas.height = oh
  const ctx = finalCanvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(maskCanvas, 0, 0, ow, oh)
  ctx.globalCompositeOperation = 'source-in'
  ctx.drawImage(originalImg, 0, 0, ow, oh)
  ctx.globalCompositeOperation = 'source-over'
  return finalCanvas
}

export async function runAiBackgroundRemoval(
  source: HTMLImageElement | Blob | File | string,
  options: {
    model?: AiModelQuality
    onProgress?: (progress: number, message: string) => void
  } = {}
): Promise<{ canvas: HTMLCanvasElement; usedCloud: boolean }> {
  const { model = 'rmbg_fast', onProgress } = options

  onProgress?.(6, 'Preparing photo…')
  const originalImg = await sourceToImage(source)

  // Fast Cloud GPU path (1-2s, RMBG-2.0 / remove.bg) when configured on Cloudflare Worker
  if (await isCloudAvailable()) {
    try {
      onProgress?.(35, 'Removing background (Pro Cloud AI)…')
      const cloudCanvas = await runCloudRemoval(originalImg)
      onProgress?.(100, 'Done')
      return { canvas: cloudCanvas, usedCloud: true }
    } catch {
      // Seamless fallback to local browser RMBG-1.4 if cloud quota/network fails
      onProgress?.(12, 'Switching to local AI…')
    }
  }

  const inferCanvas = prepareInferenceCanvas(originalImg)
  const rawInput = RawImage.fromCanvas(inferCanvas)

  lastFetchFailure = ''
  const engine = await getEngine(model, onProgress).catch((err) => {
    const rawMsg = err instanceof Error ? err.message : String(err)
    if (rawMsg.toLowerCase().includes('fetch') || lastFetchFailure) {
      const detail = lastFetchFailure || rawMsg
      throw new Error(
        `Model fetch failed [proxy=${proxyIsActive ? 'on' : 'off'}]: ${detail}`
      )
    }
    throw err
  })
  onProgress?.(68, engine.device === 'webgpu' ? 'Removing background (GPU)…' : 'Removing background…')

  const { pixel_values } = await engine.processor(rawInput)
  const { output } = (await engine.model({ input: pixel_values })) as {
    output: { data: Float32Array; dims: number[] }
  }

  onProgress?.(94, 'Applying mask at full resolution…')
  // output tensor shape is [1, 1, H, W] float32 (may slightly exceed [0, 1] on fp16/q8!)
  const dims = output.dims
  const mh = dims[dims.length - 2]
  const mw = dims[dims.length - 1]
  const finalCanvas = applyFloatMaskToFullRes(originalImg, output.data, mw, mh)
  onProgress?.(100, 'Done')
  return { canvas: finalCanvas, usedCloud: false }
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
