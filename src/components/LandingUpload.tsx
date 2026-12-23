import { useRef, useState } from 'react'
import { History, Layers, ShieldCheck, Upload, User } from 'lucide-react'
import { SAMPLE_PHOTOS } from '../lib/backgrounds'
import type { LocalUser } from '../lib/localStore'
import type { SamplePhoto } from '../types'

interface LandingUploadProps {
  onSelectFile: (file: File) => void
  onSelectSample: (sample: SamplePhoto) => void
  user: LocalUser | null
  historyCount: number
  onOpenAccount: () => void
  onOpenHistory: () => void
}

export function LandingUpload({
  onSelectFile,
  onSelectSample,
  user,
  historyCount,
  onOpenAccount,
  onOpenHistory,
}: LandingUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/')) {
      onSelectFile(file)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onSelectFile(file)
    e.target.value = ''
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F4] text-[#141517]">
      {/* Simple Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#141517] text-white flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-semibold tracking-tight text-[15px]">removebg</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:flex text-[12.5px] text-[#5B5D64] items-center gap-1.5 mr-1">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
            Private · Free
          </span>
          {user && (
            <button
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-black/10 hover:bg-[#F3F4F6] text-[12.5px] font-medium text-[#2A2C32] transition cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-[#4F46E5]" />
              <span>History{historyCount > 0 ? ` (${historyCount})` : ''}</span>
            </button>
          )}
          <button
            onClick={onOpenAccount}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-black/10 hover:border-[#141517] text-[12.5px] font-medium text-[#141517] transition cursor-pointer"
          >
            {user ? (
              <>
                <span className="w-5 h-5 rounded-full bg-[#141517] text-white text-[10.5px] font-semibold flex items-center justify-center uppercase">
                  {user.name.slice(0, 1)}
                </span>
                <span className="max-w-[96px] truncate">{user.name.split(' ')[0]}</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Focused Center Upload Area */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-6 pb-16 flex flex-col items-center justify-center text-center">
        <h1 className="font-serif text-[46px] sm:text-[58px] leading-[1.05] tracking-[-0.02em] text-[#111214] mb-3">
          Remove &amp; change any <span className="italic text-[#4F46E5]">background</span>
        </h1>
        <p className="text-[16px] text-[#5B5E68] mb-8 max-w-md">
          Upload a photo, choose a plain, abstract, printed, or custom background, and download.
        </p>

        {/* Big Clear Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`w-full max-w-lg rounded-3xl border-2 border-dashed p-10 sm:p-12 cursor-pointer transition-all duration-200 bg-white ${
            dragging
              ? 'border-[#4F46E5] bg-[#EEF2FF] scale-[1.01]'
              : 'border-[#D4D6DC] hover:border-[#141517] shadow-[0_12px_40px_rgba(20,21,23,0.06)]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#141517] hover:bg-[#27292F] text-white text-[15px] font-semibold shadow-sm transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {dragging ? 'Drop photo here' : 'Upload Photo'}
          </button>
          <p className="text-[13px] text-[#70737C] mt-4">
            or drag &amp; drop an image anywhere in this box
          </p>
        </div>

        {/* Simple 1-click Sample Photos */}
        <div className="mt-9 w-full max-w-lg">
          <p className="text-[12.5px] text-[#6E717A] mb-3">No photo ready? Try one of these:</p>
          <div className="grid grid-cols-3 gap-3">
            {SAMPLE_PHOTOS.map((sample) => (
              <button
                key={sample.id}
                onClick={() => onSelectSample(sample)}
                className="group rounded-2xl overflow-hidden bg-white border border-black/8 hover:border-[#141517] hover:shadow-md transition-all cursor-pointer"
              >
                <div className="aspect-square overflow-hidden bg-[#ECECE9]">
                  <img
                    src={sample.url}
                    alt={sample.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="py-1.5 text-[12px] font-medium text-[#2A2C32]">
                  {sample.label.split(' ').pop()}
                </div>
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
