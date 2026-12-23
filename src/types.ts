export type BackgroundCategory =
  | 'transparent'
  | 'plain'
  | 'gradient'
  | 'abstract'
  | 'print'
  | 'scenic'
  | 'upload'

export interface BackgroundPreset {
  id: string
  name: string
  category: BackgroundCategory
  /** For plain colors */
  color?: string
  /** For linear or radial gradients */
  gradient?: {
    type: 'linear' | 'radial'
    colors: string[]
    stops?: number[]
    angle?: number
  }
  /** For procedural abstract artworks */
  abstractId?:
    | 'aurora'
    | 'liquid-waves'
    | 'bauhaus'
    | 'prism-orbs'
    | 'sunset-dunes'
    | 'paper-arches'
    | 'cyber-grid'
    | 'organic-blobs'
    | 'neon-ribbons'
    | 'minimal-ring'
  /** For procedural seamless prints / patterns */
  printId?:
    | 'terrazzo'
    | 'marble'
    | 'botanical'
    | 'polka'
    | 'stripes'
    | 'gingham'
    | 'linen'
    | 'grid'
    | 'halftone'
    | 'confetti'
    | 'herringbone'
    | 'houndstooth'
  /** Optional palette for prints / abstract */
  palette?: string[]
  /** For scenic photo backdrops or procedural studio scenes */
  imageUrl?: string
  sceneId?: 'studio-spot' | 'dark-spot' | 'bokeh-warm' | 'pastel-sky' | 'window-gobo'
}

export interface BackgroundSettings {
  preset: BackgroundPreset
  blur: number // 0 - 30 px
  brightness: number // 50 - 150 %
  overlayColor: string
  overlayOpacity: number // 0 - 0.6
  patternScale: number // 0.5 - 2.5
  gradientAngle: number // 0 - 360
  fit: 'cover' | 'contain' | 'stretch'
}

export interface SubjectTransform {
  x: number // relative offset (-1 to 1 of canvas width)
  y: number // relative offset (-1 to 1 of canvas height)
  scale: number // 0.2 - 3
  rotation: number // -180 to 180 deg
  flipX: boolean
}

export interface SubjectAdjustments {
  brightness: number // 60 - 140
  contrast: number // 60 - 140
  saturation: number // 0 - 180
  warmth: number // -40 - 40
  edgeFeather: number // 0 - 10 px
}

export type ShadowPreset = 'none' | 'soft' | 'grounded' | 'floating' | 'dramatic'

export interface ShadowSettings {
  preset: ShadowPreset
  enabled: boolean
  blur: number
  opacity: number
  offsetX: number
  offsetY: number
  color: string
}

export type AspectRatioId = 'original' | '1:1' | '4:5' | '9:16' | '16:9' | '4:3'

export interface AspectRatioOption {
  id: AspectRatioId
  label: string
  sublabel: string
  ratio: number | null // null = original image ratio
}

export type ActiveTool = 'move' | 'wand' | 'erase' | 'restore'
export type SidebarTab = 'backdrop' | 'refine' | 'adjust'
export type CheckerTone = 'light' | 'dark'
export type ExportFormat = 'png' | 'jpeg' | 'webp'

export interface RemovalStatus {
  state: 'idle' | 'loading' | 'done' | 'error'
  progress: number // 0 - 100
  message: string
}

export interface SamplePhoto {
  id: string
  label: string
  category: string
  url: string
}
