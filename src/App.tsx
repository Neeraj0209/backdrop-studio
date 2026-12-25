import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccountModal } from './components/AccountModal'
import { CanvasStage } from './components/CanvasStage'
import { Header } from './components/Header'
import { HistoryDrawer } from './components/HistoryDrawer'
import { LandingUpload } from './components/LandingUpload'
import { Sidebar } from './components/Sidebar'
import { ASPECT_RATIOS, DEFAULT_SHADOW, TRANSPARENT_PRESET } from './lib/backgrounds'
import {
  imageToCanvas,
  removeSolidColorBg,
  runAiBackgroundRemoval,
  warmAiModel,
  type AiModelQuality,
} from './lib/bgRemoval'
import { loadImage, renderComposite } from './lib/canvasRenderer'
import {
  addHistoryItem,
  clearUserHistory,
  deleteHistoryItem,
  getActiveUser,
  getUserHistory,
  signInLocalUser,
  signOutLocalUser,
  submitProfileToSheet,
  type HistoryItem,
  type LocalUser,
} from './lib/localStore'
import { applyMaskCleanup, keepMainSubjectOnly, magicEraseAtPoint } from './lib/maskCleanup'
import type {
  ActiveTool,
  AspectRatioId,
  BackgroundPreset,
  BackgroundSettings,
  ExportFormat,
  RemovalStatus,
  SamplePhoto,
  ShadowSettings,
  SubjectAdjustments,
  SubjectTransform,
} from './types'

const DEFAULT_TRANSFORM: SubjectTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
}

const DEFAULT_ADJUSTMENTS: SubjectAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  edgeFeather: 0,
}

const DEFAULT_BG: BackgroundSettings = {
  preset: TRANSPARENT_PRESET,
  blur: 0,
  brightness: 100,
  overlayColor: '#000000',
  overlayOpacity: 0,
  patternScale: 1,
  gradientAngle: 135,
  fit: 'cover',
}

export function App() {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [sourceName, setSourceName] = useState<string>('removebg-edit')
  const [originalImg, setOriginalImg] = useState<HTMLImageElement | null>(null)
  const [rawCutoutCanvas, setRawCutoutCanvas] = useState<HTMLCanvasElement | null>(null)
  const [cutoutCanvas, setCutoutCanvas] = useState<HTMLCanvasElement | null>(null)
  const [cutoutVersion, setCutoutVersion] = useState(0)
  const [cleanupStrength, setCleanupStrength] = useState(28)

  const [removalStatus, setRemovalStatus] = useState<RemovalStatus>({
    state: 'idle',
    progress: 0,
    message: '',
  })

  const [bg, setBg] = useState<BackgroundSettings>(DEFAULT_BG)
  const [uploadedBackdrops, setUploadedBackdrops] = useState<BackgroundPreset[]>([])
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('original')

  const [transform, setTransform] = useState<SubjectTransform>(DEFAULT_TRANSFORM)
  const [shadow, setShadow] = useState<ShadowSettings>(DEFAULT_SHADOW)

  const [tool, setTool] = useState<ActiveTool>('move')
  const [brushSize, setBrushSize] = useState(44)
  const [wandTolerance, setWandTolerance] = useState(32)
  const [compareMode, setCompareMode] = useState(false)

  const [undoStack, setUndoStack] = useState<HTMLCanvasElement[]>([])
  const [toast, setToast] = useState<string | null>(null)

  const [user, setUser] = useState<LocalUser | null>(() => getActiveUser())
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [accountOpen, setAccountOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  const sourceObjectUrlRef = useRef<string | null>(null)
  const uploadedUrlsRef = useRef<string[]>([])
  const activeRunRef = useRef(0)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev))
    }, 2200)
  }, [])

  useEffect(() => {
    // Preload BRIA RMBG-1.4 (fast q8) silently in the background
    const timer = window.setTimeout(() => {
      warmAiModel('rmbg_fast')
    }, 350)
    return () => {
      window.clearTimeout(timer)
      if (sourceObjectUrlRef.current) URL.revokeObjectURL(sourceObjectUrlRef.current)
      uploadedUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  // Load saved local history whenever signed-in user changes
  useEffect(() => {
    let alive = true
    if (!user) {
      setHistoryItems([])
      return
    }
    getUserHistory(user.id).then((items) => {
      if (alive) setHistoryItems(items)
    })
    return () => {
      alive = false
    }
  }, [user])

  const handleSaveProfile = useCallback(
    (input: {
      name: string
      email: string
      phone: string
      city: string
      occupation: string
    }) => {
      const saved = signInLocalUser(input)
      setUser(saved)
      void submitProfileToSheet(input)
      showToast(`Welcome, ${saved.name.split(' ')[0]}!`)
    },
    [showToast]
  )

  const handleSignOut = useCallback(() => {
    signOutLocalUser()
    setUser(null)
    setHistoryItems([])
    setHistoryOpen(false)
    showToast('Signed out')
  }, [showToast])

  const handleDownloadHistoryItem = useCallback((item: HistoryItem) => {
    const ext = item.format === 'jpeg' ? 'jpg' : item.format
    const url = URL.createObjectURL(item.blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${item.fileName}-new-bg.${ext}`
    a.click()
    URL.revokeObjectURL(url)
  }, [])

  const handleDeleteHistoryItem = useCallback(
    async (id: string) => {
      await deleteHistoryItem(id)
      setHistoryItems((prev) => prev.filter((item) => item.id !== id))
    },
    []
  )

  const handleClearHistory = useCallback(async () => {
    if (!user) return
    await clearUserHistory(user.id)
    setHistoryItems([])
    showToast('History cleared')
  }, [user, showToast])

  const runRemoval = useCallback(
    async (targetSource: HTMLImageElement | string, model: AiModelQuality = 'rmbg_fast') => {
      const runId = ++activeRunRef.current
      setRemovalStatus({ state: 'loading', progress: 6, message: 'Preparing photo…' })
      try {
        const { canvas: rawCanvas, usedCloud } = await runAiBackgroundRemoval(targetSource, {
          model,
          onProgress: (progress, message) => {
            if (activeRunRef.current !== runId) return
            setRemovalStatus({ state: 'loading', progress, message })
          },
        })
        if (activeRunRef.current !== runId) return
        // Cloud AI (RMBG-2.0 / remove.bg) already outputs studio-grade alpha matting;
        // local RMBG-1.4 gets gentle ghost & pinhole cleanup.
        const defaultStrength = usedCloud ? 0 : 28
        const cleaned = usedCloud
          ? rawCanvas
          : applyMaskCleanup(rawCanvas, {
              cleanupStrength: defaultStrength,
              defringe: true,
            })
        const { canvas: mainCleaned } = usedCloud
          ? { canvas: cleaned }
          : keepMainSubjectOnly(cleaned, 0.14)
        setRawCutoutCanvas(rawCanvas)
        setCleanupStrength(defaultStrength)
        setCutoutCanvas(mainCleaned)
        setCutoutVersion((v) => v + 1)
        setUndoStack([])
        setRemovalStatus({ state: 'done', progress: 100, message: 'Done' })
      } catch (err) {
        if (activeRunRef.current !== runId) return
        const msg =
          err instanceof Error
            ? err.message
            : 'Please try again or use Quick Remove for solid backgrounds.'
        setRemovalStatus({ state: 'error', progress: 0, message: msg })
      }
    },
    []
  )

  const openImageUrl = useCallback(
    async (url: string, name: string, isObjectUrl: boolean) => {
      if (sourceObjectUrlRef.current && sourceObjectUrlRef.current !== url) {
        URL.revokeObjectURL(sourceObjectUrlRef.current)
        sourceObjectUrlRef.current = null
      }
      if (isObjectUrl) sourceObjectUrlRef.current = url

      let img: HTMLImageElement
      try {
        img = await loadImage(url)
      } catch {
        showToast('Could not read that image. Try a JPG, PNG, or WebP file.')
        return
      }
      setSourceUrl(url)
      setSourceName(name)
      setOriginalImg(img)
      setRawCutoutCanvas(null)
      setCutoutCanvas(imageToCanvas(img))
      setCutoutVersion((v) => v + 1)
      setCleanupStrength(28)
      setTransform(DEFAULT_TRANSFORM)
      setShadow(DEFAULT_SHADOW)
      setAspectRatio('original')
      setCompareMode(false)
      setTool('move')
      setUndoStack([])
      setBg(DEFAULT_BG)

      await runRemoval(img)
    },
    [runRemoval]
  )

  const handleSelectFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) return
      const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'removebg-edit'
      const objUrl = URL.createObjectURL(file)
      openImageUrl(objUrl, cleanName, true)
    },
    [openImageUrl]
  )

  const handleSelectSample = useCallback(
    (sample: SamplePhoto) => {
      openImageUrl(sample.url, sample.id, false)
    },
    [openImageUrl]
  )

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            handleSelectFile(file)
            showToast('Photo pasted')
            break
          }
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [handleSelectFile, showToast])

  const cloneCanvas = (c: HTMLCanvasElement) => {
    const snap = document.createElement('canvas')
    snap.width = c.width
    snap.height = c.height
    snap.getContext('2d')!.drawImage(c, 0, 0)
    return snap
  }

  const handleCommitBrushStroke = useCallback((beforeSnapshot: HTMLCanvasElement) => {
    setUndoStack((prev) => [...prev.slice(-14), beforeSnapshot])
  }, [])

  const handleUndo = useCallback(() => {
    if (!cutoutCanvas || undoStack.length === 0) return
    const prevSnap = undoStack[undoStack.length - 1]
    setUndoStack((u) => u.slice(0, -1))
    setCutoutCanvas(prevSnap)
    setCutoutVersion((v) => v + 1)
  }, [cutoutCanvas, undoStack])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleUndo])

  const { canvasWidth, canvasHeight } = useMemo(() => {
    if (!originalImg) return { canvasWidth: 1080, canvasHeight: 1080 }
    const ow = originalImg.naturalWidth || 1080
    const oh = originalImg.naturalHeight || 1080
    const opt = ASPECT_RATIOS.find((a) => a.id === aspectRatio)
    if (!opt || opt.ratio === null) {
      return { canvasWidth: ow, canvasHeight: oh }
    }
    const maxEdge = Math.max(ow, oh, 1080)
    if (opt.ratio >= 1) {
      return { canvasWidth: maxEdge, canvasHeight: Math.round(maxEdge / opt.ratio) }
    }
    return { canvasWidth: Math.round(maxEdge * opt.ratio), canvasHeight: maxEdge }
  }, [originalImg, aspectRatio])

  const handleSelectPreset = useCallback((preset: BackgroundPreset) => {
    setBg((prev) => ({
      ...prev,
      preset,
      blur: 0,
      gradientAngle: preset.gradient?.angle ?? 135,
    }))
  }, [])

  const handleUploadBackdrop = useCallback((file: File) => {
    const url = URL.createObjectURL(file)
    uploadedUrlsRef.current.push(url)
    const preset: BackgroundPreset = {
      id: `upload-${Date.now()}`,
      name: file.name.replace(/\.[^/.]+$/, '').slice(0, 16) || 'My Photo',
      category: 'upload',
      imageUrl: url,
    }
    setUploadedBackdrops((prev) => [preset, ...prev])
    setBg((prev) => ({ ...prev, preset, blur: 0 }))
  }, [])

  const handleRemoveUploadedBackdrop = useCallback((id: string) => {
    setUploadedBackdrops((prev) => prev.filter((p) => p.id !== id))
    setBg((prev) => (prev.preset.id === id ? { ...prev, preset: TRANSPARENT_PRESET } : prev))
  }, [])

  const handleRunColorKey = useCallback(() => {
    if (!originalImg || !cutoutCanvas) return
    handleCommitBrushStroke(cloneCanvas(cutoutCanvas))
    setCutoutCanvas(removeSolidColorBg(originalImg, 38))
    setCutoutVersion((v) => v + 1)
    setRemovalStatus({ state: 'done', progress: 100, message: 'Done' })
    showToast('Quick remove applied')
  }, [originalImg, cutoutCanvas, handleCommitBrushStroke, showToast])

  const handleCleanupStrengthChange = useCallback(
    (strength: number) => {
      setCleanupStrength(strength)
      if (!rawCutoutCanvas) return
      const cleaned = applyMaskCleanup(rawCutoutCanvas, {
        cleanupStrength: strength,
        defringe: strength > 0,
      })
      setCutoutCanvas(cleaned)
      setCutoutVersion((v) => v + 1)
    },
    [rawCutoutCanvas]
  )

  const handleWandClick = useCallback(
    (imgX: number, imgY: number) => {
      if (!cutoutCanvas || !originalImg) return
      const before = cloneCanvas(cutoutCanvas)
      const { canvas: next, erasedPixels } = magicEraseAtPoint(
        cutoutCanvas,
        originalImg,
        imgX,
        imgY,
        wandTolerance
      )
      if (erasedPixels > 0) {
        handleCommitBrushStroke(before)
        setCutoutCanvas(next)
        setCutoutVersion((v) => v + 1)
      } else {
        showToast('Try clicking directly on a background spot')
      }
    },
    [cutoutCanvas, originalImg, wandTolerance, handleCommitBrushStroke, showToast]
  )

  const handleRemoveExtras = useCallback(() => {
    if (!cutoutCanvas) return
    handleCommitBrushStroke(cloneCanvas(cutoutCanvas))
    const { canvas: next, removedIslands } = keepMainSubjectOnly(cutoutCanvas, 0.45)
    setCutoutCanvas(next)
    setCutoutVersion((v) => v + 1)
    showToast(
      removedIslands > 0
        ? `Removed ${removedIslands} extra object${removedIslands > 1 ? 's' : ''}`
        : 'Main subject already isolated'
    )
  }, [cutoutCanvas, handleCommitBrushStroke, showToast])

  const handleResetCutout = useCallback(() => {
    if (!originalImg || !cutoutCanvas) return
    handleCommitBrushStroke(cloneCanvas(cutoutCanvas))
    setCutoutCanvas(imageToCanvas(originalImg))
    setCutoutVersion((v) => v + 1)
    setRemovalStatus({ state: 'done', progress: 100, message: 'Done' })
    showToast('Original photo restored')
  }, [originalImg, cutoutCanvas, handleCommitBrushStroke, showToast])

  const handleDownload = useCallback(
    async (format: ExportFormat, quality: number, targetWidth: number, targetHeight: number) => {
      if (!cutoutCanvas) return
      const w = Math.max(1, Math.min(4096, Math.round(targetWidth)))
      const h = Math.max(1, Math.min(4096, Math.round(targetHeight)))
      const out = document.createElement('canvas')
      out.width = w
      out.height = h
      const ctx = out.getContext('2d')!
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'

      const effectiveBg: BackgroundSettings =
        format === 'jpeg' && bg.preset.category === 'transparent'
          ? {
              ...bg,
              preset: { id: 'plain-white', name: 'White', category: 'plain', color: '#FFFFFF' },
            }
          : bg

      await renderComposite(ctx, {
        subject: cutoutCanvas,
        bg: effectiveBg,
        transform,
        adjustments: DEFAULT_ADJUSTMENTS,
        shadow,
        width: w,
        height: h,
      })

      const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png'
      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob((b) => resolve(b), mime, quality)
      )
      if (!blob) return

      const ext = format === 'jpeg' ? 'jpg' : format
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${sourceName}-${w}x${h}.${ext}`
      a.click()
      URL.revokeObjectURL(url)

      // Auto-save edit to local browser history when signed in
      if (user) {
        const record = await addHistoryItem({
          userId: user.id,
          fileName: sourceName,
          backgroundName: bg.preset.name || 'Transparent',
          format,
          width: w,
          height: h,
          blob,
        })
        if (record) {
          setHistoryItems((prev) => [record, ...prev.slice(0, 23)])
        }
        showToast(`Saved & added to history`)
      } else {
        showToast(`Saved ${sourceName}-${w}x${h}.${ext}`)
      }
    },
    [cutoutCanvas, bg, transform, shadow, sourceName, showToast, user]
  )

  if (!sourceUrl || !originalImg || !cutoutCanvas) {
    return (
      <>
        <LandingUpload
          onSelectFile={handleSelectFile}
          onSelectSample={handleSelectSample}
          user={user}
          historyCount={historyItems.length}
          onOpenAccount={() => setAccountOpen(true)}
          onOpenHistory={() => setHistoryOpen(true)}
        />
        <AccountModal
          open={accountOpen}
          user={user}
          historyCount={historyItems.length}
          onClose={() => setAccountOpen(false)}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
          onOpenHistory={() => setHistoryOpen(true)}
        />
        <HistoryDrawer
          open={historyOpen}
          user={user}
          items={historyItems}
          onClose={() => setHistoryOpen(false)}
          onDownloadItem={handleDownloadHistoryItem}
          onDeleteItem={handleDeleteHistoryItem}
          onClearAll={handleClearHistory}
        />
      </>
    )
  }

  return (
    <div
      className="h-screen flex flex-col overflow-hidden bg-[#F6F6F4]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const file = e.dataTransfer.files?.[0]
        if (file && file.type.startsWith('image/')) {
          handleSelectFile(file)
        }
      }}
    >
      <Header
        onNewImage={() => {
          activeRunRef.current++
          setSourceUrl(null)
          setOriginalImg(null)
          setCutoutCanvas(null)
          setRemovalStatus({ state: 'idle', progress: 0, message: '' })
        }}
        compareMode={compareMode}
        onToggleCompare={() => setCompareMode((c) => !c)}
        hasCutout={removalStatus.state !== 'loading'}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        onDownload={handleDownload}
        user={user}
        historyCount={historyItems.length}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        <CanvasStage
          originalImg={originalImg}
          cutoutCanvas={cutoutCanvas}
          cutoutVersion={cutoutVersion}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          bg={bg}
          transform={transform}
          onTransformChange={(patch) => setTransform((t) => ({ ...t, ...patch }))}
          adjustments={DEFAULT_ADJUSTMENTS}
          shadow={shadow}
          tool={tool}
          onToolChange={(t) => {
            setTool(t)
            if (t !== 'move') setCompareMode(false)
          }}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          wandTolerance={wandTolerance}
          onWandToleranceChange={setWandTolerance}
          onWandClick={handleWandClick}
          canUndo={undoStack.length > 0}
          onUndo={handleUndo}
          compareMode={compareMode}
          removalStatus={removalStatus}
          onCommitBrushStroke={handleCommitBrushStroke}
          onBrushDraw={() => setCutoutVersion((v) => v + 1)}
          onErrorRetry={() =>
            (originalImg || sourceUrl) && runRemoval(originalImg || sourceUrl!)
          }
          onQuickColorKey={handleRunColorKey}
        />

        <Sidebar
          bg={bg}
          onBgChange={(patch) => setBg((b) => ({ ...b, ...patch }))}
          onSelectPreset={handleSelectPreset}
          uploadedBackdrops={uploadedBackdrops}
          onUploadBackdrop={handleUploadBackdrop}
          onRemoveUploadedBackdrop={handleRemoveUploadedBackdrop}
          aspectRatio={aspectRatio}
          onAspectRatioChange={setAspectRatio}
          tool={tool}
          onToolChange={(t) => {
            setTool(t)
            if (t !== 'move') setCompareMode(false)
          }}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          canUndo={undoStack.length > 0}
          onUndo={handleUndo}
          onResetCutout={handleResetCutout}
          onRerunHq={() =>
            (originalImg || sourceUrl) && runRemoval(originalImg || sourceUrl!, 'rmbg_hd')
          }
          isRemoving={removalStatus.state === 'loading'}
          cleanupStrength={cleanupStrength}
          onCleanupStrengthChange={handleCleanupStrengthChange}
          onRemoveExtras={handleRemoveExtras}
          transform={transform}
          onTransformChange={(patch) => setTransform((t) => ({ ...t, ...patch }))}
          onResetTransform={() => setTransform(DEFAULT_TRANSFORM)}
          shadow={shadow}
          onShadowChange={(patch) => setShadow((s) => ({ ...s, ...patch }))}
        />
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 md:left-[calc(50%-160px)] px-4 py-2 rounded-full bg-[#141517] text-white text-[12.5px] font-medium shadow-xl z-50 pointer-events-none">
          {toast}
        </div>
      )}

      <AccountModal
        open={accountOpen}
        user={user}
        historyCount={historyItems.length}
        onClose={() => setAccountOpen(false)}
        onSaveProfile={handleSaveProfile}
        onSignOut={handleSignOut}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <HistoryDrawer
        open={historyOpen}
        user={user}
        items={historyItems}
        onClose={() => setHistoryOpen(false)}
        onDownloadItem={handleDownloadHistoryItem}
        onDeleteItem={handleDeleteHistoryItem}
        onClearAll={handleClearHistory}
      />
    </div>
  )
}

export default App
