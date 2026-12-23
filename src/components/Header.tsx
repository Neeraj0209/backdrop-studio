import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Columns2, Download, History, ImagePlus, Layers, User } from 'lucide-react'
import type { LocalUser } from '../lib/localStore'
import type { ExportFormat } from '../types'

interface HeaderProps {
  onNewImage: () => void
  compareMode: boolean
  onToggleCompare: () => void
  hasCutout: boolean
  onDownload: (format: ExportFormat, quality: number, scale: number) => void
  user: LocalUser | null
  historyCount: number
  onOpenAccount: () => void
  onOpenHistory: () => void
}

export function Header({
  onNewImage,
  compareMode,
  onToggleCompare,
  hasCutout,
  onDownload,
  user,
  historyCount,
  onOpenAccount,
  onOpenHistory,
}: HeaderProps) {
  const [formatMenuOpen, setFormatMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFormatMenuOpen(false)
      }
    }
    if (formatMenuOpen) document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [formatMenuOpen])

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
          <span>{compareMode ? 'Showing Original' : 'Before / After'}</span>
        </button>

        <div className="relative" ref={menuRef}>
          <div className="flex items-stretch rounded-full overflow-hidden bg-[#141517] text-white shadow-xs">
            <button
              onClick={() => onDownload('png', 1, 1)}
              disabled={!hasCutout}
              className="inline-flex items-center gap-1.5 pl-4 pr-3 py-1.5 text-[13px] font-semibold hover:bg-[#27292F] disabled:opacity-50 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              onClick={() => setFormatMenuOpen((v) => !v)}
              disabled={!hasCutout}
              aria-label="More download formats"
              className="pr-2.5 pl-1.5 border-l border-white/15 hover:bg-[#27292F] disabled:opacity-50 transition cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {formatMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl border border-black/10 shadow-[0_14px_36px_rgba(0,0,0,0.12)] p-1.5 z-50">
              {(
                [
                  { format: 'png' as ExportFormat, label: 'PNG (Best quality)', q: 1, s: 1 },
                  { format: 'jpeg' as ExportFormat, label: 'JPG (Smaller file)', q: 0.92, s: 1 },
                  { format: 'webp' as ExportFormat, label: 'WebP (Web ready)', q: 0.9, s: 1 },
                ] as const
              ).map((item) => (
                <button
                  key={item.format}
                  onClick={() => {
                    onDownload(item.format, item.q, item.s)
                    setFormatMenuOpen(false)
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-[12.5px] font-medium text-[#2A2C32] hover:bg-[#F4F4F5] transition cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
