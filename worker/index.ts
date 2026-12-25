interface Env {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>
  }
  FAL_KEY?: string
  REMOVE_BG_KEY?: string
}

const HF_ORIGIN = 'https://huggingface.co'
const ORT_ORIGIN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist'

function dataUrlToBlob(dataUrl: string): { blob: Blob; mime: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl)
  if (!match) throw new Error('Invalid image data URL')
  const mime = match[1]
  const bin = atob(match[2])
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return { blob: new Blob([bytes], { type: mime }), mime }
}

async function handleCloudRemoveBg(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  if (!env.FAL_KEY && !env.REMOVE_BG_KEY) {
    return Response.json({ error: 'cloud_not_configured' }, { status: 501 })
  }

  let body: { imageDataUrl?: string }
  try {
    body = (await request.json()) as { imageDataUrl?: string }
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const imageDataUrl = body.imageDataUrl
  if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    return Response.json({ error: 'Missing valid imageDataUrl' }, { status: 400 })
  }

  if (env.FAL_KEY) {
    const falRes = await fetch('https://fal.run/fal-ai/bria/background/remove', {
      method: 'POST',
      headers: {
        Authorization: `Key ${env.FAL_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ image_url: imageDataUrl }),
    })

    if (!falRes.ok) {
      const errText = await falRes.text().catch(() => '')
      return Response.json(
        { error: `Cloud AI error (${falRes.status})`, detail: errText.slice(0, 200) },
        { status: 502 }
      )
    }

    const falJson = (await falRes.json()) as { image?: { url?: string } }
    const outUrl = falJson.image?.url
    if (!outUrl) {
      return Response.json({ error: 'Cloud AI returned no output image' }, { status: 502 })
    }

    const imgRes = await fetch(outUrl)
    if (!imgRes.ok) {
      return Response.json({ error: 'Failed to download cutout from Cloud AI' }, { status: 502 })
    }

    return new Response(imgRes.body, {
      status: 200,
      headers: {
        'Content-Type': imgRes.headers.get('Content-Type') || 'image/png',
        'Cache-Control': 'no-store',
        'X-Engine': 'cloud-rmbg-2.0',
      },
    })
  }

  // Optional remove.bg API key support
  const { blob } = dataUrlToBlob(imageDataUrl)
  const form = new FormData()
  form.append('image_file', blob, 'photo.jpg')
  form.append('size', 'auto')

  const rbgRes = await fetch('https://api.remove.bg/v1.0/removebg', {
    method: 'POST',
    headers: { 'X-Api-Key': env.REMOVE_BG_KEY! },
    body: form,
  })

  if (!rbgRes.ok) {
    const errText = await rbgRes.text().catch(() => '')
    return Response.json(
      { error: `remove.bg API error (${rbgRes.status})`, detail: errText.slice(0, 200) },
      { status: 502 }
    )
  }

  return new Response(rbgRes.body, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
      'X-Engine': 'cloud-removebg',
    },
  })
}

async function proxyUpstream(
  request: Request,
  targetUrl: string,
  cacheTtlSeconds: number
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range, If-None-Match, Content-Type',
      },
    })
  }

  const forwardHeaders = new Headers()
  const range = request.headers.get('Range')
  if (range) forwardHeaders.set('Range', range)
  const accept = request.headers.get('Accept')
  if (accept) forwardHeaders.set('Accept', accept)

  const upstream = await fetch(targetUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: forwardHeaders,
    redirect: 'follow',
  })

  const outHeaders = new Headers(upstream.headers)
  outHeaders.delete('cross-origin-opener-policy')
  outHeaders.delete('cross-origin-embedder-policy')
  outHeaders.delete('set-cookie')
  outHeaders.set('Access-Control-Allow-Origin', '*')
  outHeaders.set('Access-Control-Expose-Headers', '*')
  outHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin')
  outHeaders.set('X-BG-Proxy', '1')
  if (upstream.ok) {
    outHeaders.set('Cache-Control', `public, max-age=${cacheTtlSeconds}`)
  }

  // Stream body directly without buffering large 44-88MB ONNX weights in Worker memory
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/capabilities') {
      const hasFal = Boolean(env.FAL_KEY)
      const hasRbg = Boolean(env.REMOVE_BG_KEY)
      return Response.json(
        {
          cloudAvailable: hasFal || hasRbg,
          provider: hasFal ? 'fal-bria-rmbg-2.0' : hasRbg ? 'remove.bg' : 'local',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (url.pathname === '/api/remove-bg') {
      return handleCloudRemoveBg(request, env)
    }

    if (url.pathname.startsWith('/hf/')) {
      const rest = url.pathname.slice('/hf/'.length)
      return proxyUpstream(request, `${HF_ORIGIN}/${rest}${url.search}`, 86400)
    }

    if (url.pathname.startsWith('/ort/')) {
      const rest = url.pathname.slice('/ort/'.length)
      return proxyUpstream(request, `${ORT_ORIGIN}/${rest}${url.search}`, 31536000)
    }

    return env.ASSETS.fetch(request)
  },
}
