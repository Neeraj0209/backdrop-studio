import type { AspectRatioOption, BackgroundCategory, BackgroundPreset, SamplePhoto, ShadowPreset, ShadowSettings } from '../types'

export const SAMPLE_PHOTOS: SamplePhoto[] = [
  {
    id: 'sneaker',
    label: 'Running Sneaker',
    category: 'Product',
    url: '/samples/sneaker.jpg',
  },
  {
    id: 'portrait',
    label: 'Studio Portrait',
    category: 'Portrait',
    url: '/samples/portrait.jpg',
  },
  {
    id: 'skincare',
    label: 'Skincare Bottle',
    category: 'E-commerce',
    url: '/samples/skincare.jpg',
  },
]

export const ASPECT_RATIOS: AspectRatioOption[] = [
  { id: 'original', label: 'Original', sublabel: 'Source', ratio: null },
  { id: '1:1', label: '1:1', sublabel: 'Square', ratio: 1 },
  { id: '4:5', label: '4:5', sublabel: 'Instagram', ratio: 4 / 5 },
  { id: '9:16', label: '9:16', sublabel: 'Story / Reel', ratio: 9 / 16 },
  { id: '16:9', label: '16:9', sublabel: 'YouTube', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', sublabel: 'Classic', ratio: 4 / 3 },
]

export const BACKGROUND_CATEGORIES: { id: BackgroundCategory; label: string }[] = [
  { id: 'plain', label: 'Plain' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'abstract', label: 'Abstract' },
  { id: 'print', label: 'Prints' },
  { id: 'scenic', label: 'Studio' },
  { id: 'upload', label: 'Upload' },
]

export const TRANSPARENT_PRESET: BackgroundPreset = {
  id: 'transparent',
  name: 'Transparent',
  category: 'transparent',
}

export const PLAIN_PRESETS: BackgroundPreset[] = [
  { id: 'plain-white', name: 'Studio White', category: 'plain', color: '#FFFFFF' },
  { id: 'plain-alabaster', name: 'Alabaster', category: 'plain', color: '#F6F4EF' },
  { id: 'plain-cloud', name: 'Cloud Gray', category: 'plain', color: '#E8EBEF' },
  { id: 'plain-silver', name: 'Cool Silver', category: 'plain', color: '#CBD2D9' },
  { id: 'plain-slate', name: 'Slate', category: 'plain', color: '#475569' },
  { id: 'plain-obsidian', name: 'Obsidian', category: 'plain', color: '#111318' },
  { id: 'plain-sand', name: 'Warm Sand', category: 'plain', color: '#E6D8C3' },
  { id: 'plain-butter', name: 'Butter Cream', category: 'plain', color: '#FEF3C7' },
  { id: 'plain-peach', name: 'Soft Peach', category: 'plain', color: '#FED7C3' },
  { id: 'plain-blush', name: 'Blush Rose', category: 'plain', color: '#F9D6DC' },
  { id: 'plain-lavender', name: 'Lavender Mist', category: 'plain', color: '#E2DCF8' },
  { id: 'plain-powder', name: 'Powder Blue', category: 'plain', color: '#D4E6F8' },
  { id: 'plain-sage', name: 'Sage Mist', category: 'plain', color: '#D3E0D6' },
  { id: 'plain-coral', name: 'Coral Pop', category: 'plain', color: '#F26444' },
  { id: 'plain-terracotta', name: 'Terracotta', category: 'plain', color: '#B85D43' },
  { id: 'plain-cobalt', name: 'Cobalt', category: 'plain', color: '#2454E8' },
  { id: 'plain-emerald', name: 'Deep Emerald', category: 'plain', color: '#0F5A4A' },
  { id: 'plain-burgundy', name: 'Burgundy', category: 'plain', color: '#5A1E2F' },
]

export const GRADIENT_PRESETS: BackgroundPreset[] = [
  {
    id: 'grad-studio-light',
    name: 'Soft Studio',
    category: 'gradient',
    gradient: { type: 'radial', colors: ['#FFFFFF', '#E5E7EB'] },
  },
  {
    id: 'grad-warm-paper',
    name: 'Warm Glow',
    category: 'gradient',
    gradient: { type: 'radial', colors: ['#FFFDF8', '#E9DFCE'] },
  },
  {
    id: 'grad-sunset',
    name: 'Sunset Coral',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#FF9A62', '#FF5E7E', '#7C3AED'], angle: 135 },
  },
  {
    id: 'grad-aurora',
    name: 'Aurora Mist',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#A7F3D0', '#93C5FD', '#C4B5FD'], angle: 120 },
  },
  {
    id: 'grad-ocean',
    name: 'Pacific Blue',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#0EA5E9', '#2563EB', '#1E1B4B'], angle: 155 },
  },
  {
    id: 'grad-peach',
    name: 'Peach Cream',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#FFECD2', '#FCB69F'], angle: 135 },
  },
  {
    id: 'grad-indigo',
    name: 'Indigo Dusk',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#6366F1', '#8B5CF6', '#EC4899'], angle: 135 },
  },
  {
    id: 'grad-sage',
    name: 'Botanical Air',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#ECFEFF', '#D1FAE5', '#A7F3D0'], angle: 145 },
  },
  {
    id: 'grad-obsidian',
    name: 'Carbon Vignette',
    category: 'gradient',
    gradient: { type: 'radial', colors: ['#2E323C', '#0B0D11'] },
  },
  {
    id: 'grad-champagne',
    name: 'Champagne',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#F5ECE0', '#DFCBB2', '#C5AB8D'], angle: 135 },
  },
  {
    id: 'grad-matcha',
    name: 'Matcha Latte',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#F4F6EE', '#C7D6B5', '#8DA37A'], angle: 160 },
  },
  {
    id: 'grad-berry',
    name: 'Velvet Plum',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#3B0764', '#86198F', '#DB2777'], angle: 140 },
  },
  {
    id: 'grad-sky',
    name: 'Clear Sky',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#BAE6FD', '#E0F2FE', '#F8FAFC'], angle: 180 },
  },
  {
    id: 'grad-ember',
    name: 'Golden Ember',
    category: 'gradient',
    gradient: { type: 'linear', colors: ['#FDE68A', '#F59E0B', '#B45309'], angle: 135 },
  },
]

export const ABSTRACT_PRESETS: BackgroundPreset[] = [
  {
    id: 'abs-aurora',
    name: 'Aurora Mesh',
    category: 'abstract',
    abstractId: 'aurora',
    palette: ['#0F172A', '#38BDF8', '#A78BFA', '#F472B6'],
  },
  {
    id: 'abs-aurora-light',
    name: 'Pastel Mesh',
    category: 'abstract',
    abstractId: 'aurora',
    palette: ['#FAF9F6', '#FDBA74', '#C4B5FD', '#7DD3FC'],
  },
  {
    id: 'abs-liquid-waves',
    name: 'Liquid Waves',
    category: 'abstract',
    abstractId: 'liquid-waves',
    palette: ['#F6F1EA', '#E5C6B2', '#D19A82', '#9D5C48'],
  },
  {
    id: 'abs-liquid-blue',
    name: 'Ocean Silk',
    category: 'abstract',
    abstractId: 'liquid-waves',
    palette: ['#E6F1FA', '#A6CBEB', '#5E9AD3', '#235B9B'],
  },
  {
    id: 'abs-bauhaus',
    name: 'Bauhaus Art',
    category: 'abstract',
    abstractId: 'bauhaus',
    palette: ['#F5EFE4', '#E65236', '#214E8A', '#F0B429', '#1D1E22'],
  },
  {
    id: 'abs-prism-orbs',
    name: 'Prism Orbs',
    category: 'abstract',
    abstractId: 'prism-orbs',
    palette: ['#13111C', '#6366F1', '#EC4899', '#22D3EE'],
  },
  {
    id: 'abs-sunset-dunes',
    name: 'Sunset Dunes',
    category: 'abstract',
    abstractId: 'sunset-dunes',
    palette: ['#FFE8D6', '#F6BD9B', '#DE8A68', '#9C4F4A', '#4A2C3B'],
  },
  {
    id: 'abs-paper-arches',
    name: 'Paper Arches',
    category: 'abstract',
    abstractId: 'paper-arches',
    palette: ['#EFECE6', '#DED6C8', '#C6BBA8', '#A69A86'],
  },
  {
    id: 'abs-organic-blobs',
    name: 'Organic Forms',
    category: 'abstract',
    abstractId: 'organic-blobs',
    palette: ['#FBF8F3', '#D4E0D4', '#EBCBB8', '#D9C5D8'],
  },
  {
    id: 'abs-cyber-grid',
    name: 'Vapor Grid',
    category: 'abstract',
    abstractId: 'cyber-grid',
    palette: ['#090A14', '#4F46E5', '#22D3EE', '#F43F5E'],
  },
  {
    id: 'abs-neon-ribbons',
    name: 'Silk Ribbons',
    category: 'abstract',
    abstractId: 'neon-ribbons',
    palette: ['#0E0F14', '#A855F7', '#38BDF8', '#FB7185'],
  },
  {
    id: 'abs-minimal-ring',
    name: 'Zen Ring',
    category: 'abstract',
    abstractId: 'minimal-ring',
    palette: ['#F3F1EC', '#C9B8A3', '#1E1C1A'],
  },
]

export const PRINT_PRESETS: BackgroundPreset[] = [
  {
    id: 'print-terrazzo',
    name: 'Terrazzo',
    category: 'print',
    printId: 'terrazzo',
    palette: ['#F7F3EC', '#D67B5F', '#4A6B63', '#E4B867', '#2D3136', '#C9BEB0'],
  },
  {
    id: 'print-terrazzo-pastel',
    name: 'Pastel Terrazzo',
    category: 'print',
    printId: 'terrazzo',
    palette: ['#FAF7F5', '#F2A5A0', '#A3C4BC', '#F3D299', '#9BA3EB', '#E4D5D1'],
  },
  {
    id: 'print-marble',
    name: 'Carrara Marble',
    category: 'print',
    printId: 'marble',
    palette: ['#F8F8F6', '#D9D7D2', '#B7B5AE', '#8E8D89'],
  },
  {
    id: 'print-marble-dark',
    name: 'Obsidian Marble',
    category: 'print',
    printId: 'marble',
    palette: ['#18191C', '#2E3138', '#52565E', '#D5B278'],
  },
  {
    id: 'print-botanical',
    name: 'Botanical Leaf',
    category: 'print',
    printId: 'botanical',
    palette: ['#EFF3EC', '#6B8B6E', '#3E5E48', '#A8BE9F'],
  },
  {
    id: 'print-polka',
    name: 'Editorial Dots',
    category: 'print',
    printId: 'polka',
    palette: ['#FAF5EE', '#1E1E24'],
  },
  {
    id: 'print-stripes',
    name: 'Resort Stripes',
    category: 'print',
    printId: 'stripes',
    palette: ['#FAF6F0', '#2E5B7D'],
  },
  {
    id: 'print-gingham',
    name: 'Soft Gingham',
    category: 'print',
    printId: 'gingham',
    palette: ['#FFFFFF', '#D96D6D'],
  },
  {
    id: 'print-linen',
    name: 'Woven Linen',
    category: 'print',
    printId: 'linen',
    palette: ['#ECE7DE', '#D7CFC0', '#C5BBA8'],
  },
  {
    id: 'print-grid',
    name: 'Studio Grid',
    category: 'print',
    printId: 'grid',
    palette: ['#FAFAFA', '#DFE3E8'],
  },
  {
    id: 'print-halftone',
    name: 'Pop Halftone',
    category: 'print',
    printId: 'halftone',
    palette: ['#FFE66D', '#1F2937'],
  },
  {
    id: 'print-confetti',
    name: 'Confetti Party',
    category: 'print',
    printId: 'confetti',
    palette: ['#FFF9F2', '#F43F5E', '#3B82F6', '#F59E0B', '#10B981', '#8B5CF6'],
  },
  {
    id: 'print-herringbone',
    name: 'Herringbone',
    category: 'print',
    printId: 'herringbone',
    palette: ['#F2ECE4', '#C4B6A4'],
  },
  {
    id: 'print-houndstooth',
    name: 'Houndstooth',
    category: 'print',
    printId: 'houndstooth',
    palette: ['#F5F3EE', '#262626'],
  },
]

export const SCENIC_PRESETS: BackgroundPreset[] = [
  {
    id: 'scene-sunlit-wall',
    name: 'Sunlit Plaster',
    category: 'scenic',
    imageUrl: '/backdrops/sunlit-wall.jpg',
  },
  {
    id: 'scene-silk-waves',
    name: 'Champagne Silk',
    category: 'scenic',
    imageUrl: '/backdrops/silk-waves.jpg',
  },
  {
    id: 'scene-sage-gallery',
    name: 'Sage Gallery',
    category: 'scenic',
    imageUrl: '/backdrops/sage-gallery.jpg',
  },
  {
    id: 'scene-studio-spot',
    name: 'White Cyclorama',
    category: 'scenic',
    sceneId: 'studio-spot',
  },
  {
    id: 'scene-dark-spot',
    name: 'Dark Spotlight',
    category: 'scenic',
    sceneId: 'dark-spot',
  },
  {
    id: 'scene-window-gobo',
    name: 'Window Shadow',
    category: 'scenic',
    sceneId: 'window-gobo',
  },
  {
    id: 'scene-bokeh-warm',
    name: 'Warm Bokeh',
    category: 'scenic',
    sceneId: 'bokeh-warm',
  },
  {
    id: 'scene-pastel-sky',
    name: 'Soft Cloud Sky',
    category: 'scenic',
    sceneId: 'pastel-sky',
  },
]

export const ALL_PRESETS: BackgroundPreset[] = [
  TRANSPARENT_PRESET,
  ...PLAIN_PRESETS,
  ...GRADIENT_PRESETS,
  ...ABSTRACT_PRESETS,
  ...PRINT_PRESETS,
  ...SCENIC_PRESETS,
]

export const PRESETS_BY_CATEGORY: Record<BackgroundCategory, BackgroundPreset[]> = {
  transparent: [TRANSPARENT_PRESET],
  plain: PLAIN_PRESETS,
  gradient: GRADIENT_PRESETS,
  abstract: ABSTRACT_PRESETS,
  print: PRINT_PRESETS,
  scenic: SCENIC_PRESETS,
  upload: [],
}

export const SHADOW_PRESETS: Record<ShadowPreset, Omit<ShadowSettings, 'preset' | 'color'>> = {
  none: { enabled: false, blur: 0, opacity: 0, offsetX: 0, offsetY: 0 },
  soft: { enabled: true, blur: 28, opacity: 0.24, offsetX: 0, offsetY: 16 },
  grounded: { enabled: true, blur: 18, opacity: 0.34, offsetX: 0, offsetY: 10 },
  floating: { enabled: true, blur: 48, opacity: 0.28, offsetX: 0, offsetY: 32 },
  dramatic: { enabled: true, blur: 24, opacity: 0.45, offsetX: 22, offsetY: 18 },
}

export const DEFAULT_SHADOW: ShadowSettings = {
  preset: 'soft',
  enabled: true,
  blur: 28,
  opacity: 0.24,
  offsetX: 0,
  offsetY: 16,
  color: '#0F172A',
}
