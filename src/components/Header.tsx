import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Columns2, Download, History, ImagePlus, Layers, User } from 'lucide-react'
import type { LocalUser } from '../lib/localStore'
import type { ExportFormat } from '../types'

interface ResolutionOption {
  id: 'standard' | 'original' | 'hd' | '4k'
  label: string
  sublabel: string
  width: number
  height: number
}

interface HeaderProps {
  onNewImage: () => void
  compareMode: boolean
  onToggleCompare: () => void
  hasCutout: boolean
  canvasWidth: number
  canvasHeight: number
  onDownload: (format: ExportFormat, quality: number, targetWidth: number, targetHeight: number) => void
  user: LocalUser | null
  historyCount: number
  onOpenAccount: () => void
  onOpenHistory: () => void
}

function fitMaxEdge(w: number, h: number, maxEdge: number): { width: number; height: number } {
  const cur = Math.max(w, h)
  if (cur <= 0) return { width: maxEdge, height: maxEdge }
  const ratio = maxEdge / cur
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
  }
}

export function Header({
  onNewImage,
  compareMode,
  onToggleCompare,
  hasCutout,
  canvasWidth,
  canvasHeight,
  onDownload,
  user,
  historyCount,
  onOpenAccount,
  onOpenHistory,
}: HeaderProps) {
  const [exportOpen, setExportOpen] = useState(false)
  const [format, setFormat] = useState<ExportFormat>('png')
  const [resId, setResId] = useState<'standard' | 'original' | 'hd' | '4k'>('original')
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExportOpen(false)
      }
    }
    if (exportOpen) document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [exportOpen])

  const std = fitMaxEdge(canvasWidth, canvasHeight, 720)
  const hd = fitMaxEdge(canvasWidth, canvasHeight, Math.max(1920, Math.min(2400, Math.max(canvasWidth, canvasHeight) * 2)))
  const uhd = fitMaxEdge(canvasWidth, canvasHeight, 3840)

  const resolutionOptions: ResolutionOption[] = [
    { id: 'standard', label: 'Standard', sublabel: 'Fast · Web / WhatsApp', width: std.width, height: std.height },
    { id: 'original', label: 'Original', sublabel: 'Exact photo size', width: canvasWidth, height: canvasHeight },
    { id: 'hd', label: 'HD', sublabel: 'Sharp · Marketplace', width: hd.width, height: hd.height },
    { id: '4k', label: '4K Ultra', sublabel: 'Print & Banners', width: uhd.width, height: uhd.height },
  ]

  const selectedRes = resolutionOptions.find((r) => r.id === resId) ?? resolutionOptions[1]
  const qualityFor = (f: ExportFormat) => (f === 'jpeg' ? 0.92 : f === 'webp' ? 0.9 : 1)

  const triggerDownload = () => {
    onDownload(format, qualityFor(format), selectedRes.width, selectedRes.height)
    setExportOpen(false)
  }

  return (
    <header className="h-14 shrink-0 px-4 sm:px-5 bg-white border-b border-black/8 flex items-center justify-between gap-3 z-30">
      {/* Left: Brand + Change Photo */}
      <div className="flex items-center gap-3">
        <button
          onClick={onNewImage}
          title="Back to start"
          className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition"
        >
          <div className="w-7 h-7 rounded-lg bg-[#141517] text-white flex items-center justify-center">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold tracking-tight text-[14.5px]">removebg</span>
        </button>

        <div className="h-4 w-px bg-black/10" />

        <button
          onClick={onNewImage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium text-[#3B3E45] bg-[#F4F4F5] hover:bg-[#E7E9ED] transition cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Change Photo</span>
        </button>
      </div>

      {/* Right: Optional Sign-in / History + Before/After + Download */}
      <div className="flex items-center gap-2">
        {user && (
          <button
            onClick={onOpenHistory}
            title="Saved history"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[12px] font-medium border border-black/10 bg-white text-[#2A2C32] hover:bg-[#F7F7F8] transition cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>{historyCount}</span>
          </button>
        )}

        <button
          onClick={onOpenAccount}
          title={user ? `Signed in as ${user.name}` : 'Optional sign in to save history'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[12px] font-medium border border-black/10 bg-white text-[#2A2C32] hover:border-[#141517] transition cursor-pointer"
        >
          {user ? (
            <>
              <span className="w-4.5 h-4.5 rounded-full bg-[#141517] text-white text-[10px] font-semibold flex items-center justify-center uppercase">
                {user.name.slice(0, 1)}
              </span>
              <span className="hidden md:inline max-w-[80px] truncate">
                {user.name.split(' ')[0]}
              </span>
            </>
          ) : (
            <>
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign in</span>
            </>
          )}
        </button>

        <button
          onClick={onToggleCompare}
          disabled={!hasCutout}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium border transition cursor-pointer disabled:opacity-40 ${
            compareMode
              ? 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]'
              : 'bg-white text-[#3B3E45] border-black/10 hover:bg-[#F7F7F8]'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {compareMode ? 'Showing Original' : 'Before / After'}
          </span>
        </button>

        <div className="relative" ref={menuRef}>
          <div className="flex items-stretch rounded-full overflow-hidden bg-[#141517] text-white shadow-xs">
            <button
              onClick={() => onDownload(format, qualityFor(format), selectedRes.width, selectedRes.height)}
              disabled={!hasCutout}
              className="inline-flex items-center gap-1.5 pl-4 pr-3 py-1.5 text-[13px] font-semibold hover:bg-[#27292F] disabled:opacity-50 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              onClick={() => setExportOpen((v) => !v)}
              disabled={!hasCutout}
              aria-label="Choose resolution and format"
              className="pr-2.5 pl-1.5 border-l border-white/15 hover:bg-[#27292F] disabled:opacity-50 transition cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {exportOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-2xl border border-black/10 shadow-[0_18px_44px_rgba(0,0,0,0.14)] p-4 z-50 space-y-3.5">
              {/* Resolution */}
              <div>
                <div className="text-[11px] font-semibold text-[#6E717A] uppercase tracking-wider mb-2">
                  Resolution
                </div>
                <div className="space-y-1.5">
                  {resolutionOptions.map((opt) => {
                    const active = resId === opt.id
                    return (
                      <button
                        key={opt.id}
                        onClick={() => setResId(opt.id)}
                        className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'border-[#4F46E5] bg-[#EEF2FF]/80'
                            : 'border-black/8 bg-white hover:bg-[#F7F7F8]'
                        }`}
                      >
                        <div>
                          <div
                            className={`text-[12.5px] font-semibold ${
                              active ? 'text-[#312E81]' : 'text-[#141517]'
                            }`}
                          >
                            {opt.label}
                          </div>
                          <div className="text-[10.5px] text-[#6E717A]">{opt.sublabel}</div>
                        </div>
                        <span className="text-[11px] font-medium text-[#52555E] tabular-nums">
                          {opt.width}×{opt.height}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Format */}
              <div>
                <div className="text-[11px] font-semibold text-[#6E717A] uppercase tracking-wider mb-1.5">
                  File Format
                </div>
                <div className="grid grid-cols-3 gap-1 bg-[#F4F4F5] p-0.5 rounded-lg">
                  {(
                    [
                      { id: 'png' as ExportFormat, label: 'PNG' },
                      { id: 'jpeg' as ExportFormat, label: 'JPG' },
                      { id: 'webp' as ExportFormat, label: 'WebP' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFormat(f.id)}
                      className={`py-1.5 rounded-md text-[11.5px] font-semibold transition cursor-pointer ${
                        format === f.id ? 'bg-white text-[#141517] shadow-xs' : 'text-[#666972]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={triggerDownload}
                className="w-full py-2.5 rounded-full bg-[#141517] hover:bg-[#27292F] text-white text-[12.5px] font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download {selectedRes.label} ({format === 'jpeg' ? 'JPG' : format.toUpperCase()})
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
