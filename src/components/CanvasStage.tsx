import { useEffect, useRef, useState } from 'react'
import { Check, Columns2, Minus, Plus, Sparkles, Undo2 } from 'lucide-react'
import { renderComposite } from '../lib/canvasRenderer'
import type {
  ActiveTool,
  BackgroundSettings,
  RemovalStatus,
  ShadowSettings,
  SubjectAdjustments,
  SubjectTransform,
} from '../types'

interface CanvasStageProps {
  originalImg: HTMLImageElement
  cutoutCanvas: HTMLCanvasElement
  cutoutVersion: number
  canvasWidth: number
  canvasHeight: number
  bg: BackgroundSettings
  transform: SubjectTransform
  onTransformChange: (patch: Partial<SubjectTransform>) => void
  adjustments: SubjectAdjustments
  shadow: ShadowSettings
  tool: ActiveTool
  onToolChange: (t: ActiveTool) => void
  brushSize: number
  onBrushSizeChange: (v: number) => void
  wandTolerance: number
  onWandToleranceChange: (v: number) => void
  onWandClick: (imgX: number, imgY: number) => void
  canUndo: boolean
  onUndo: () => void
  compareMode: boolean
  removalStatus: RemovalStatus
  onCommitBrushStroke: (snapshot: HTMLCanvasElement) => void
  onBrushDraw: () => void
  onErrorRetry?: () => void
  onQuickColorKey?: () => void
}

export function CanvasStage({
  originalImg,
  cutoutCanvas,
  cutoutVersion,
  canvasWidth,
  canvasHeight,
  bg,
  transform,
  onTransformChange,
  adjustments,
  shadow,
  tool,
  onToolChange,
  brushSize,
  onBrushSizeChange,
  wandTolerance,
  onWandToleranceChange,
  onWandClick,
  canUndo,
  onUndo,
  compareMode,
  removalStatus,
  onCommitBrushStroke,
  onBrushDraw,
  onErrorRetry,
  onQuickColorKey,
}: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [splitPos, setSplitPos] = useState(0.5)
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null)
  const [stageDims, setStageDims] = useState({ w: 640, h: 480 })

  const dragStateRef = useRef<{
    mode: 'none' | 'move' | 'paint' | 'split'
    startX: number
    startY: number
    originX: number
    originY: number
    lastImgX: number
    lastImgY: number
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    lastImgX: 0,
    lastImgY: 0,
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      const padX = 48
      const padY = 48
      const maxW = Math.max(180, rect.width - padX)
      const maxH = Math.max(180, rect.height - padY)
      const ratio = canvasWidth / canvasHeight
      let w = maxW
      let h = w / ratio
      if (h > maxH) {
        h = maxH
        w = h * ratio
      }
      setStageDims({ w: Math.round(w), h: Math.round(h) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [canvasWidth, canvasHeight])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const maxEdge = 1280
    const scale = Math.min(1, maxEdge / Math.max(canvasWidth, canvasHeight))
    const pw = Math.max(1, Math.round(canvasWidth * scale))
    const ph = Math.max(1, Math.round(canvasHeight * scale))
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw
      canvas.height = ph
    }
    const ctx = canvas.getContext('2d')!
    let cancelled = false
    const run = async () => {
      if (cancelled) return
      await renderComposite(ctx, {
        subject: cutoutCanvas,
        bg,
        transform,
        adjustments,
        shadow,
        width: pw,
        height: ph,
      })
    }
    run()
    return () => {
      cancelled = true
    }
  }, [
    cutoutCanvas,
    cutoutVersion,
    canvasWidth,
    canvasHeight,
    bg,
    transform,
    adjustments,
    shadow,
  ])

  const clientToSubjectCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const u = (clientX - rect.left) / rect.width
    const v = (clientY - rect.top) / rect.height

    const cw = canvasWidth
    const ch = canvasHeight
    const px = u * cw
    const py = v * ch

    const cx = cw / 2 + transform.x * cw
    const cy = ch / 2 + transform.y * ch
    const dx = px - cx
    const dy = py - cy

    const rad = (-transform.rotation * Math.PI) / 180
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad)
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad)

    const sx = ((transform.flipX ? -1 : 1) * rx) / transform.scale
    const sy = ry / transform.scale

    const sw = cutoutCanvas.width
    const sh = cutoutCanvas.height
    const sr = sw / sh
    const cr = cw / ch
    let drawW = cw
    let drawH = ch
    if (sr > cr) {
      drawW = cw
      drawH = cw / sr
    } else {
      drawH = ch
      drawW = ch * sr
    }

    const imgX = (sx + drawW / 2) * (sw / drawW)
    const imgY = (sy + drawH / 2) * (sh / drawH)
    return { x: imgX, y: imgY, scaleRatio: sw / (drawW * transform.scale) }
  }

  const paintDab = (imgX: number, imgY: number, scaleRatio: number) => {
    const ctx = cutoutCanvas.getContext('2d')!
    const radius = Math.max(2, (brushSize / 2) * scaleRatio * (canvasWidth / Math.max(1, stageDims.w)))
    const inner = radius * 0.65

    ctx.save()
    if (tool === 'erase') {
      ctx.globalCompositeOperation = 'destination-out'
      const g = ctx.createRadialGradient(imgX, imgY, inner, imgX, imgY, radius)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(imgX, imgY, radius, 0, Math.PI * 2)
      ctx.fill()
    } else if (tool === 'restore') {
      const size = Math.ceil(radius * 2) + 4
      const off = document.createElement('canvas')
      off.width = size
      off.height = size
      const octx = off.getContext('2d')!
      octx.drawImage(
        originalImg,
        imgX - size / 2,
        imgY - size / 2,
        size,
        size,
        0,
        0,
        size,
        size
      )
      octx.globalCompositeOperation = 'destination-in'
      const g = octx.createRadialGradient(size / 2, size / 2, inner, size / 2, size / 2, radius)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      octx.fillStyle = g
      octx.beginPath()
      octx.arc(size / 2, size / 2, radius, 0, Math.PI * 2)
      octx.fill()
      ctx.drawImage(off, imgX - size / 2, imgY - size / 2)
    }
    ctx.restore()
  }

  const cloneCutoutSnapshot = () => {
    const snap = document.createElement('canvas')
    snap.width = cutoutCanvas.width
    snap.height = cutoutCanvas.height
    snap.getContext('2d')!.drawImage(cutoutCanvas, 0, 0)
    return snap
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (removalStatus.state === 'loading' || compareMode) return
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)

    if (tool === 'move') {
      dragStateRef.current = {
        mode: 'move',
        startX: e.clientX,
        startY: e.clientY,
        originX: transform.x,
        originY: transform.y,
        lastImgX: 0,
        lastImgY: 0,
      }
    } else if (tool === 'wand') {
      const pt = clientToSubjectCoords(e.clientX, e.clientY)
      if (!pt) return
      onWandClick(pt.x, pt.y)
    } else {
      const pt = clientToSubjectCoords(e.clientX, e.clientY)
      if (!pt) return
      onCommitBrushStroke(cloneCutoutSnapshot())
      paintDab(pt.x, pt.y, pt.scaleRatio)
      onBrushDraw()
      dragStateRef.current = {
        mode: 'paint',
        startX: e.clientX,
        startY: e.clientY,
        originX: 0,
        originY: 0,
        lastImgX: pt.x,
        lastImgY: pt.y,
      }
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (rect) {
      setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    }

    const st = dragStateRef.current
    if (st.mode === 'move' && rect) {
      const dx = (e.clientX - st.startX) / rect.width
      const dy = (e.clientY - st.startY) / rect.height
      onTransformChange({
        x: Math.max(-0.9, Math.min(0.9, st.originX + dx)),
        y: Math.max(-0.9, Math.min(0.9, st.originY + dy)),
      })
    } else if (st.mode === 'paint') {
      const pt = clientToSubjectCoords(e.clientX, e.clientY)
      if (!pt) return
      const dist = Math.hypot(pt.x - st.lastImgX, pt.y - st.lastImgY)
      const step = Math.max(2, brushSize * pt.scaleRatio * 0.16)
      const steps = Math.max(1, Math.ceil(dist / step))
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        paintDab(
          st.lastImgX + (pt.x - st.lastImgX) * t,
          st.lastImgY + (pt.y - st.lastImgY) * t,
          pt.scaleRatio
        )
      }
      st.lastImgX = pt.x
      st.lastImgY = pt.y
      onBrushDraw()
    }
  }

  const handlePointerUp = () => {
    dragStateRef.current.mode = 'none'
  }

  const handleSplitPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation()
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    dragStateRef.current.mode = 'split'
  }

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (dragStateRef.current.mode !== 'split') return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const next = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width))
    setSplitPos(next)
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handlePointerUp}
      className="relative flex-1 min-h-0 stage-dots overflow-hidden flex items-center justify-center select-none"
    >
      {/* Clean Canvas Card */}
      <div
        className="relative rounded-2xl shadow-[0_24px_60px_rgba(20,21,23,0.14)] overflow-hidden ring-1 ring-black/8 checker-light"
        style={{ width: stageDims.w, height: stageDims.h }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setCursorPos(null)}
          className={`block w-full h-full touch-none ${
            compareMode
              ? 'cursor-default'
              : tool === 'move'
              ? 'cursor-grab active:cursor-grabbing'
              : tool === 'wand'
              ? 'cursor-crosshair'
              : 'cursor-none'
          }`}
        />

        {/* Brush cursor */}
        {!compareMode && tool !== 'move' && tool !== 'wand' && cursorPos && (
          <div
            className="pointer-events-none absolute rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
            style={{
              width: brushSize,
              height: brushSize,
              left: cursorPos.x - brushSize / 2,
              top: cursorPos.y - brushSize / 2,
              backgroundColor:
                tool === 'erase' ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.18)',
            }}
          />
        )}

        {/* Before / After Comparison Slider */}
        {compareMode && (
          <>
            <div
              className="absolute inset-0 pointer-events-none overflow-hidden"
              style={{ clipPath: `inset(0 ${Math.round((1 - splitPos) * 1000) / 10}% 0 0)` }}
            >
              <img
                src={originalImg.src}
                alt="Original"
                className="w-full h-full object-contain bg-[#141517]/5"
              />
            </div>

            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.45)] cursor-ew-resize z-20"
              style={{ left: `${splitPos * 100}%` }}
              onPointerDown={handleSplitPointerDown}
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white text-[#141517] shadow-lg border border-black/10 flex items-center justify-center">
                <Columns2 className="w-4 h-4" />
              </div>
            </div>

            <span className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur text-white text-[11px] font-semibold">
              Before
            </span>
            <span className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur text-white text-[11px] font-semibold">
              After
            </span>
          </>
        )}

        {/* Simple Loading Overlay */}
        {removalStatus.state === 'loading' && (
          <div className="absolute inset-0 bg-white/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-30">
            <div className="w-11 h-11 rounded-2xl bg-[#141517] text-white flex items-center justify-center mb-3.5 shadow-sm">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div className="text-[15px] font-semibold text-[#141517] mb-1">
              Removing background…
            </div>
            <div className="text-[12.5px] text-[#5B5E68] mb-4">{removalStatus.message}</div>
            <div className="w-48 h-1.5 rounded-full bg-black/10 overflow-hidden">
              <div
                className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(6, removalStatus.progress)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Overlay */}
        {removalStatus.state === 'error' && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-30">
            <div className="text-[14px] font-semibold text-[#DC2626] mb-1">
              Couldn&apos;t remove background automatically
            </div>
            <p className="text-[12px] text-[#5B5E68] max-w-xs mb-4">{removalStatus.message}</p>
            <div className="flex items-center gap-2">
              {onErrorRetry && (
                <button
                  onClick={onErrorRetry}
                  className="px-4 py-1.5 rounded-full bg-[#141517] text-white text-[12px] font-semibold cursor-pointer"
                >
                  Try Again
                </button>
              )}
              {onQuickColorKey && (
                <button
                  onClick={onQuickColorKey}
                  className="px-4 py-1.5 rounded-full border border-black/15 bg-white text-[#141517] text-[12px] font-semibold cursor-pointer"
                >
                  Quick Remove
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Show a compact pill ONLY while erasing, restoring, or using Magic Erase */}
      {tool !== 'move' && !compareMode && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#141517] text-white rounded-full pl-3.5 pr-2 py-1.5 shadow-xl text-[12px] font-medium z-20 whitespace-nowrap">
          <span>
            {tool === 'wand' ? 'Click spot to erase' : tool === 'erase' ? 'Erase' : 'Restore'}
          </span>
          <div className="flex items-center gap-1 border-l border-white/15 pl-2">
            {tool === 'wand' ? (
              <>
                <span className="text-[11px] text-white/70 mr-0.5 hidden sm:inline">Strength</span>
                <button
                  onClick={() => onWandToleranceChange(Math.max(10, wandTolerance - 6))}
                  title="Tighter match"
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-6 text-center tabular-nums text-[11px]">{wandTolerance}</span>
                <button
                  onClick={() => onWandToleranceChange(Math.min(80, wandTolerance + 6))}
                  title="Wider match"
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => onBrushSizeChange(Math.max(10, brushSize - 10))}
                  title="Smaller brush"
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-7 text-center tabular-nums text-[11px]">{brushSize}</span>
                <button
                  onClick={() => onBrushSizeChange(Math.min(120, brushSize + 10))}
                  title="Larger brush"
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
          {canUndo && (
            <button
              onClick={onUndo}
              title="Undo"
              className="p-1 rounded-full hover:bg-white/15 cursor-pointer border-l border-white/15 pl-2"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => onToolChange('move')}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-[#141517] text-[12px] font-semibold cursor-pointer ml-1"
          >
            <Check className="w-3.5 h-3.5" />
            Done
          </button>
        </div>
      )}
    </div>
  )
}
