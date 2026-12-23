import { useEffect, useRef, useState } from 'react'
import {
  Brush,
  ChevronDown,
  Eraser,
  Move,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react'
import {
  ASPECT_RATIOS,
  PRESETS_BY_CATEGORY,
  SHADOW_PRESETS,
  TRANSPARENT_PRESET,
} from '../lib/backgrounds'
import { getPresetThumbnail } from '../lib/canvasRenderer'
import type {
  ActiveTool,
  AspectRatioId,
  BackgroundCategory,
  BackgroundPreset,
  BackgroundSettings,
  ShadowSettings,
  SubjectTransform,
} from '../types'

interface SidebarProps {
  bg: BackgroundSettings
  onBgChange: (patch: Partial<BackgroundSettings>) => void
  onSelectPreset: (preset: BackgroundPreset) => void
  uploadedBackdrops: BackgroundPreset[]
  onUploadBackdrop: (file: File) => void
  onRemoveUploadedBackdrop: (id: string) => void
  aspectRatio: AspectRatioId
  onAspectRatioChange: (id: AspectRatioId) => void
  tool: ActiveTool
  onToolChange: (t: ActiveTool) => void
  brushSize: number
  onBrushSizeChange: (v: number) => void
  canUndo: boolean
  onUndo: () => void
  onResetCutout: () => void
  onRerunHq: () => void
  isRemoving: boolean
  cleanupStrength: number
  onCleanupStrengthChange: (v: number) => void
  onRemoveExtras: () => void
  transform: SubjectTransform
  onTransformChange: (patch: Partial<SubjectTransform>) => void
  onResetTransform: () => void
  shadow: ShadowSettings
  onShadowChange: (patch: Partial<ShadowSettings>) => void
}

const SIMPLE_CATEGORIES: { id: BackgroundCategory; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'abstract', label: 'Abstract' },
  { id: 'print', label: 'Prints' },
  { id: 'scenic', label: 'Studio' },
]

function PresetSwatch({
  preset,
  active,
  onClick,
}: {
  preset: BackgroundPreset
  active: boolean
  onClick: () => void
}) {
  const [thumb, setThumb] = useState<string | null>(preset.imageUrl ?? null)

  useEffect(() => {
    if (preset.category === 'plain' || preset.category === 'transparent') return
    if (preset.imageUrl) {
      setThumb(preset.imageUrl)
      return
    }
    let alive = true
    getPresetThumbnail(preset).then((url) => {
      if (alive) setThumb(url)
    })
    return () => {
      alive = false
    }
  }, [preset])

  return (
    <button
      onClick={onClick}
      title={preset.name}
      className={`group relative block w-full min-w-0 rounded-xl overflow-hidden text-left transition-all cursor-pointer border ${
        active
          ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/25'
          : 'border-black/10 hover:border-black/30'
      }`}
    >
      <div
        className={`w-full aspect-4/3 relative overflow-hidden ${
          preset.category === 'transparent' ? 'checker-light' : 'bg-[#F0F0EE]'
        }`}
      >
        {preset.category === 'plain' && (
          <div className="absolute inset-0" style={{ backgroundColor: preset.color }} />
        )}
        {thumb && (
          <img
            src={thumb}
            alt={preset.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          />
        )}
      </div>
      <div className="px-1.5 py-1 bg-white">
        <div className="text-[10.5px] font-medium text-[#2A2C32] truncate">{preset.name}</div>
      </div>
    </button>
  )
}

export function Sidebar({
  bg,
  onBgChange,
  onSelectPreset,
  uploadedBackdrops,
  onUploadBackdrop,
  onRemoveUploadedBackdrop,
  aspectRatio,
  onAspectRatioChange,
  tool,
  onToolChange,
  brushSize,
  onBrushSizeChange,
  canUndo,
  onUndo,
  onResetCutout,
  onRerunHq,
  isRemoving,
  cleanupStrength,
  onCleanupStrengthChange,
  onRemoveExtras,
  transform,
  onTransformChange,
  onResetTransform,
  shadow,
  onShadowChange,
}: SidebarProps) {
  const [category, setCategory] = useState<BackgroundCategory>('plain')
  const [moreOpen, setMoreOpen] = useState(false)
  const bgUploadRef = useRef<HTMLInputElement>(null)

  const handleBackdropFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && file.type.startsWith('image/')) {
      onUploadBackdrop(file)
    }
    e.target.value = ''
  }

  const activeCategoryPresets = PRESETS_BY_CATEGORY[category]
  const showBlurSlider =
    bg.preset.category === 'scenic' ||
    bg.preset.category === 'upload' ||
    bg.preset.category === 'abstract'
  const showPatternScale = bg.preset.category === 'print' && bg.preset.printId !== 'marble'

  return (
    <aside className="w-full md:w-[320px] lg:w-[344px] shrink-0 bg-white border-t md:border-t-0 md:border-l border-black/8 flex flex-col max-h-[46vh] md:max-h-none md:h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
        {/* Heading */}
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[#141517]">Choose Background</h2>
          <label
            title="Pick any solid color"
            className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#52555E] hover:text-[#141517] cursor-pointer"
          >
            <input
              type="color"
              value={bg.preset.category === 'plain' ? bg.preset.color ?? '#FFFFFF' : '#FFFFFF'}
              onChange={(e) =>
                onSelectPreset({
                  id: 'plain-custom',
                  name: 'Custom',
                  category: 'plain',
                  color: e.target.value,
                })
              }
              className="w-4 h-4 rounded cursor-pointer border-0 p-0 bg-transparent"
            />
            Color picker
          </label>
        </div>

        {/* Top Quick Actions: None + Upload Your Own */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onSelectPreset(TRANSPARENT_PRESET)}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-[12.5px] font-semibold transition cursor-pointer ${
              bg.preset.category === 'transparent'
                ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                : 'border-black/10 bg-white text-[#2A2C32] hover:bg-[#F7F7F8]'
            }`}
          >
            <span className="w-4 h-4 rounded checker-light border border-black/15 shrink-0" />
            None
          </button>

          <input
            ref={bgUploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleBackdropFile}
          />
          <button
            onClick={() => bgUploadRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-dashed border-[#BFC5D2] bg-[#FAFAFC] hover:border-[#4F46E5] hover:bg-[#EEF2FF]/60 text-[12.5px] font-semibold text-[#141517] transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#4F46E5]" />
            My Photo
          </button>
        </div>

        {/* Recent Uploaded Backgrounds */}
        {uploadedBackdrops.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#6E717A] uppercase tracking-wider">
              Your Uploads
            </div>
            <div className="grid grid-cols-3 gap-2">
              {uploadedBackdrops.map((preset) => (
                <div key={preset.id} className="relative group min-w-0">
                  <PresetSwatch
                    preset={preset}
                    active={bg.preset.id === preset.id}
                    onClick={() => onSelectPreset(preset)}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onRemoveUploadedBackdrop(preset.id)
                    }}
                    title="Remove"
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Simple Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {SIMPLE_CATEGORIES.map((cat) => {
            const active = category === cat.id
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#141517] text-white'
                    : 'bg-[#F3F4F6] text-[#52555E] hover:bg-[#E7E9ED]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Swatch Grid */}
        <div className="grid grid-cols-3 gap-2">
          {activeCategoryPresets.map((preset) => (
            <div key={preset.id} className="relative min-w-0">
              <PresetSwatch
                preset={preset}
                active={bg.preset.id === preset.id}
                onClick={() => onSelectPreset(preset)}
              />
            </div>
          ))}
        </div>

        {/* Simple Quick Controls */}
        <div className="pt-3 border-t border-black/8 space-y-3">
          {/* Soft Shadow Toggle */}
          <label className="flex items-center justify-between cursor-pointer select-none">
            <span className="text-[12.5px] font-medium text-[#2A2C32]">Soft Shadow</span>
            <button
              type="button"
              role="switch"
              aria-checked={shadow.enabled}
              onClick={() =>
                shadow.enabled
                  ? onShadowChange({ preset: 'none', ...SHADOW_PRESETS.none })
                  : onShadowChange({ preset: 'soft', ...SHADOW_PRESETS.soft })
              }
              className={`w-10 h-5.5 rounded-full transition-colors relative cursor-pointer ${
                shadow.enabled ? 'bg-[#141517]' : 'bg-[#D4D6DC]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  shadow.enabled ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </label>

          {/* Clean Cutout Quick Fix */}
          <div className="space-y-2 pt-2 border-t border-black/6">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#565963] font-medium">Edge Cleanup</span>
              <span className="text-[#141517] font-semibold tabular-nums">{cleanupStrength}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={95}
              step={1}
              value={cleanupStrength}
              onChange={(e) => onCleanupStrengthChange(parseFloat(e.target.value))}
              className="studio-slider"
            />
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                onClick={() => onToolChange(tool === 'wand' ? 'move' : 'wand')}
                className={`py-1.5 px-2 rounded-lg border text-[11.5px] font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                  tool === 'wand'
                    ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                    : 'border-black/10 bg-[#FAFAFA] hover:bg-[#F1F2F4] text-[#2A2C32]'
                }`}
              >
                <Wand2 className="w-3 h-3" />
                {tool === 'wand' ? 'Stop Magic' : 'Magic Erase'}
              </button>
              <button
                onClick={() => onToolChange(tool === 'erase' ? 'move' : 'erase')}
                className={`py-1.5 px-2 rounded-lg border text-[11.5px] font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                  tool === 'erase'
                    ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                    : 'border-black/10 bg-[#FAFAFA] hover:bg-[#F1F2F4] text-[#2A2C32]'
                }`}
              >
                <Eraser className="w-3 h-3" />
                {tool === 'erase' ? 'Stop Brush' : 'Erase Brush'}
              </button>
            </div>
            <button
              onClick={onRemoveExtras}
              className="w-full py-1.5 px-2 rounded-lg border border-black/10 bg-white hover:bg-[#F7F7F8] text-[11.5px] font-medium text-[#3B3E45] transition cursor-pointer"
            >
              Keep Main Subject Only
            </button>
          </div>

          {/* Background Blur (only when useful) */}
          {showBlurSlider && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#565963] font-medium">Background Blur</span>
                <span className="text-[#141517] font-semibold tabular-nums">{bg.blur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={bg.blur}
                onChange={(e) => onBgChange({ blur: parseFloat(e.target.value) })}
                className="studio-slider"
              />
            </div>
          )}

          {/* Pattern Size (only for prints) */}
          {showPatternScale && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#565963] font-medium">Pattern Size</span>
                <span className="text-[#141517] font-semibold tabular-nums">
                  {bg.patternScale.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.4}
                step={0.1}
                value={bg.patternScale}
                onChange={(e) => onBgChange({ patternScale: parseFloat(e.target.value) })}
                className="studio-slider"
              />
            </div>
          )}
        </div>

        {/* Collapsible More Options (Touch Up & Resize) */}
        <div className="pt-2 border-t border-black/8">
          <button
            onClick={() => setMoreOpen((v) => !v)}
            className="w-full py-2 flex items-center justify-between text-[12.5px] font-semibold text-[#3B3E45] hover:text-[#141517] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Touch Up &amp; Resize
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {moreOpen && (
            <div className="pt-3 pb-2 space-y-4">
              {/* Erase / Restore */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[#565963]">Brush Tool</span>
                  {canUndo && (
                    <button
                      onClick={onUndo}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      Undo
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'move', label: 'Move', icon: Move },
                      { id: 'erase', label: 'Erase', icon: Eraser },
                      { id: 'restore', label: 'Restore', icon: Brush },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon
                    const active = tool === item.id
                    return (
                      <button
                        key={item.id}
                        onClick={() => onToolChange(item.id)}
                        className={`flex items-center justify-center gap-1 py-2 rounded-lg border text-[11.5px] font-semibold transition cursor-pointer ${
                          active
                            ? 'border-[#4F46E5] bg-[#EEF2FF] text-[#3730A3]'
                            : 'border-black/10 bg-white text-[#4A4D55] hover:bg-[#F7F7F8]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {item.label}
                      </button>
                    )
                  })}
                </div>

                {tool !== 'move' && (
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-[11px] text-[#565963]">
                      <span>Brush Size</span>
                      <span className="font-semibold text-[#141517]">{brushSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={120}
                      value={brushSize}
                      onChange={(e) => onBrushSizeChange(parseFloat(e.target.value))}
                      className="studio-slider"
                    />
                  </div>
                )}
              </div>

              {/* Photo Size / Ratio */}
              <div className="space-y-2">
                <span className="text-[11.5px] font-medium text-[#565963]">Frame Ratio</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {ASPECT_RATIOS.slice(0, 6).map((ar) => (
                    <button
                      key={ar.id}
                      onClick={() => onAspectRatioChange(ar.id)}
                      className={`py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer transition ${
                        aspectRatio === ar.id
                          ? 'bg-[#141517] text-white'
                          : 'bg-[#F3F4F6] text-[#52555E] hover:bg-[#E7E9ED]'
                      }`}
                    >
                      {ar.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject Scale */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[#565963] font-medium">Subject Size</span>
                  <button
                    onClick={onResetTransform}
                    className="text-[#4F46E5] font-medium hover:underline cursor-pointer"
                  >
                    Center
                  </button>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => onTransformChange({ scale: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={onRerunHq}
                  disabled={isRemoving}
                  className="py-1.5 rounded-lg border border-black/10 bg-[#FAFAFA] hover:bg-[#F1F2F4] text-[#2A2C32] text-[11.5px] font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  Re-run AI
                </button>
                <button
                  onClick={onResetCutout}
                  className="py-1.5 rounded-lg border border-black/10 text-[#52555E] hover:bg-[#F7F7F8] text-[11.5px] font-medium transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
