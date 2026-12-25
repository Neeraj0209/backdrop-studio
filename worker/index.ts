interface Env {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>
  }
}

const HF_ORIGIN = 'https://huggingface.co'
const ORT_ORIGIN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist'

async function proxyUpstream(request: Request, targetUrl: string, cacheTtlSeconds: number): Promise<Response> {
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
