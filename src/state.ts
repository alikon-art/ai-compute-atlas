import { create } from 'zustand'
import { AXIS_PRECISIONS, type AxisPrecision, type Metric, type Scale } from './data/types'
import { DEFAULT_SELECTION, PRODUCT_BY_ID } from './data'
import type { Lang } from './i18n'
import { DEFAULT_WORKLOAD, decodeWorkload, encodeWorkload, type WorkloadInput } from './workload'

export type ViewPreset = 'iso' | 'front' | 'top'
export type SortKey = 'brand' | 'bandwidth' | AxisPrecision
export type Mode = 'scene' | 'table'

export const DEFAULT_PRECISIONS: AxisPrecision[] = ['fp32', 'tf32', 'bf16', 'fp16', 'fp8', 'int8', 'fp4', 'int4']

export interface HoverTarget {
  pid: string
  prec: AxisPrecision
  x: number
  y: number
}

interface AtlasState {
  lang: Lang
  selected: string[]
  precisions: AxisPrecision[]
  metric: Metric
  scale: Scale
  marketing: boolean
  unlocked: boolean
  sortKey: SortKey
  mode: Mode
  focusId: string | null
  view: { preset: ViewPreset; nonce: number }
  railOpen: boolean
  /** desktop only: the hardware rail slid out of the way */
  railCollapsed: boolean
  workload: WorkloadInput
  workloadMin: boolean
  setLang: (l: Lang) => void
  toggleProduct: (id: string) => void
  setProducts: (ids: string[], on: boolean) => void
  setSelected: (ids: string[]) => void
  togglePrecision: (k: AxisPrecision) => void
  setMetric: (m: Metric) => void
  setScale: (s: Scale) => void
  setMarketing: (v: boolean) => void
  setUnlocked: (v: boolean) => void
  setSortKey: (k: SortKey) => void
  setMode: (m: Mode) => void
  setFocus: (id: string | null) => void
  setView: (v: ViewPreset) => void
  setRailOpen: (v: boolean) => void
  setRailCollapsed: (v: boolean) => void
  setWorkloadMin: (v: boolean) => void
  setWorkload: (w: Partial<WorkloadInput>) => void
}

/* ---------- URL hash <-> state ---------- */

const METRICS: Metric[] = ['peak', 'ratio', 'perWatt', 'ridge', 'bandwidth']

function readHash() {
  const out: Partial<AtlasState> = {}
  const h = new URLSearchParams(location.hash.replace(/^#/, ''))
  const p = h.get('p')
  if (p != null) out.selected = p.split(',').filter((id) => PRODUCT_BY_ID.has(id))
  const k = h.get('k')
  if (k) {
    const ks = k.split(',').filter((x): x is AxisPrecision => (AXIS_PRECISIONS as readonly string[]).includes(x))
    if (ks.length) out.precisions = AXIS_PRECISIONS.filter((x) => ks.includes(x))
  }
  const m = h.get('m')
  if (m && (METRICS as string[]).includes(m)) out.metric = m as Metric
  const s = h.get('s')
  if (s === 'log' || s === 'linear') out.scale = s
  if (h.get('mk') === '1') out.marketing = true
  if (h.get('u') === '1') out.unlocked = true
  const o = h.get('o')
  if (o && (o === 'brand' || o === 'bandwidth' || (AXIS_PRECISIONS as readonly string[]).includes(o))) out.sortKey = o as SortKey
  const l = h.get('l')
  if (l === 'zh' || l === 'en') out.lang = l
  const f = h.get('f')
  if (f && PRODUCT_BY_ID.has(f)) out.focusId = f
  if (h.get('t') === '1') out.mode = 'table'
  const w = h.get('w')
  const wl = w ? decodeWorkload(w) : null
  if (wl) out.workload = wl
  return out
}

function writeHash(s: AtlasState) {
  const h = new URLSearchParams()
  h.set('p', s.selected.join(','))
  h.set('k', s.precisions.join(','))
  h.set('m', s.metric)
  h.set('s', s.scale)
  if (s.marketing) h.set('mk', '1')
  if (s.unlocked) h.set('u', '1')
  if (s.sortKey !== 'brand') h.set('o', s.sortKey)
  h.set('l', s.lang)
  if (s.focusId) h.set('f', s.focusId)
  if (s.mode === 'table') h.set('t', '1')
  if (s.metric === 'ridge') h.set('w', encodeWorkload(s.workload))
  const next = '#' + h.toString().replace(/%2C/g, ',')
  if (location.hash !== next) history.replaceState(null, '', next)
}

const initialLang: Lang = navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'

export const useAtlas = create<AtlasState>((set) => ({
  lang: initialLang,
  selected: DEFAULT_SELECTION,
  precisions: DEFAULT_PRECISIONS,
  metric: 'peak',
  scale: 'linear',
  marketing: false,
  unlocked: false,
  sortKey: 'brand',
  mode: 'scene',
  focusId: null,
  view: { preset: 'iso', nonce: 0 },
  railOpen: false,
  railCollapsed: false,
  workload: DEFAULT_WORKLOAD,
  workloadMin: false,
  ...readHash(),
  setLang: (lang) => set({ lang }),
  toggleProduct: (id) =>
    set((s) => {
      const on = s.selected.includes(id)
      const selected = on ? s.selected.filter((x) => x !== id) : [...s.selected, id]
      return { selected, focusId: on && s.focusId === id ? null : s.focusId }
    }),
  setProducts: (ids, on) =>
    set((s) => {
      const cur = new Set(s.selected)
      for (const id of ids) {
        if (on) cur.add(id)
        else cur.delete(id)
      }
      const selected = [...s.selected.filter((x) => cur.has(x)), ...ids.filter((x) => on && !s.selected.includes(x))]
      return { selected, focusId: s.focusId && cur.has(s.focusId) ? s.focusId : null }
    }),
  setSelected: (ids) => set((s) => ({ selected: ids, focusId: s.focusId && ids.includes(s.focusId) ? s.focusId : null })),
  togglePrecision: (k) =>
    set((s) => {
      const on = s.precisions.includes(k)
      if (on && s.precisions.length === 1) return {}
      const next = on ? s.precisions.filter((x) => x !== k) : [...s.precisions, k]
      return {
        precisions: AXIS_PRECISIONS.filter((x) => next.includes(x)),
        sortKey: on && s.sortKey === k ? 'brand' : s.sortKey,
      }
    }),
  setMetric: (metric) => set({ metric, scale: 'linear' }),
  setScale: (scale) => set({ scale }),
  setMarketing: (marketing) => set({ marketing }),
  setUnlocked: (unlocked) => set({ unlocked }),
  setSortKey: (sortKey) => set({ sortKey }),
  setMode: (mode) => set({ mode }),
  setFocus: (focusId) => set({ focusId }),
  setView: (preset) => set((s) => ({ view: { preset, nonce: s.view.nonce + 1 } })),
  setRailOpen: (railOpen) => set({ railOpen }),
  setRailCollapsed: (railCollapsed) => set({ railCollapsed }),
  setWorkloadMin: (workloadMin) => set({ workloadMin }),
  setWorkload: (w) => set((s) => ({ workload: { ...s.workload, ...w } })),
}))

useAtlas.subscribe((s) => writeHash(s))
writeHash(useAtlas.getState())

/** Pointer hover lives in its own store: it changes every frame and must not re-render the panels. */
export const useHover = create<{ hover: HoverTarget | null; setHover: (h: HoverTarget | null) => void }>((set) => ({
  hover: null,
  setHover: (hover) => set({ hover }),
}))
