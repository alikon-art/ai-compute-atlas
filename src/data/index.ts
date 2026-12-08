import nvidia from '../../data/nvidia.json'
import amd from '../../data/amd.json'
import intel from '../../data/intel.json'
import apple from '../../data/apple.json'
import china from '../../data/china.json'
import others from '../../data/others.json'
import meta from '../../data/meta.json'
import type {
  AtlasProduct,
  AxisPrecision,
  Metric,
  PrecisionKey,
  Product,
  ValueMode,
  VendorFile,
  VendorId,
} from './types'

export const VENDORS: VendorId[] = ['NVIDIA', 'AMD', 'Intel', 'Apple', 'China', 'Others']

export const VENDOR_COLOR: Record<VendorId, string> = {
  NVIDIA: '#76b900',
  AMD: '#ff4141',
  Intel: '#3d9cff',
  Apple: '#cfd6e0',
  China: '#2ed3b7',
  Others: '#a78bfa',
}

export const DATA_AS_OF: string = meta.asOf

const files: Record<VendorId, VendorFile> = {
  NVIDIA: nvidia as unknown as VendorFile,
  AMD: amd as unknown as VendorFile,
  Intel: intel as unknown as VendorFile,
  Apple: apple as unknown as VendorFile,
  China: china as unknown as VendorFile,
  Others: others as unknown as VendorFile,
}

export const PRODUCTS: AtlasProduct[] = VENDORS.flatMap((vendor) => {
  const file = files[vendor]
  const arch = new Map(file.architectures.map((a) => [a.id, a]))
  return file.products.map((p: Product) => ({ ...p, vendor, archInfo: arch.get(p.arch) }))
})

export const PRODUCT_BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]))

/* ---------- hierarchy: vendor → line → generation → products ---------- */

export interface GenNode {
  key: string
  name: string
  products: AtlasProduct[]
}
export interface LineNode {
  key: string
  name: string
  generations: GenNode[]
}
export interface VendorNode {
  vendor: VendorId
  lines: LineNode[]
}

export const TREE: VendorNode[] = VENDORS.map((vendor) => {
  const lines: LineNode[] = []
  for (const p of PRODUCTS.filter((x) => x.vendor === vendor)) {
    let line = lines.find((l) => l.name === p.line)
    if (!line) {
      line = { key: `${vendor}/${p.line}`, name: p.line, generations: [] }
      lines.push(line)
    }
    let gen = line.generations.find((g) => g.name === p.generation)
    if (!gen) {
      gen = { key: `${line.key}/${p.generation}`, name: p.generation, products: [] }
      line.generations.push(gen)
    }
    gen.products.push(p)
  }
  return { vendor, lines }
})

/* ---------- derived numbers ---------- */

export const MARKETING_SOURCE: Partial<Record<AxisPrecision, PrecisionKey>> = {
  fp16: 'fp16_acc16',
  fp8: 'fp8_acc16',
}

/** True when this SKU runs `key` at half its silicon rate (GeForce FP32 accumulate) and the row has a value. */
export function isHalved(p: AtlasProduct, key: PrecisionKey): boolean {
  return !!p.fp32acc_halved?.includes(key) && p.peaks[key]?.s === 'native' && p.peaks[key].v != null
}

/** Products the "unlocked" view changes. */
export const HALVED_IDS = new Set(PRODUCTS.filter((p) => p.fp32acc_halved?.length).map((p) => p.id))

/**
 * Practical dense peak (TFLOPS/TOPS) or null when the format has no hardware path / is unknown.
 * `unlocked` doubles the rows a GeForce SKU halves, i.e. the full rate of the same silicon.
 */
export function peakOf(p: AtlasProduct, key: PrecisionKey, unlocked = false): number | null {
  const pk = p.peaks[key]
  if (!pk || pk.v == null) return null
  if (pk.s === 'unsupported' || pk.s === 'unknown') return null
  return unlocked && isHalved(p, key) ? pk.v * 2 : pk.v
}

/** The figure a spec sheet would print: FP16-accumulate rate where it differs, ×2 when 2:4 sparsity applies. */
export function marketingOf(p: AtlasProduct, key: AxisPrecision, unlocked = false): number | null {
  const base = peakOf(p, key, unlocked)
  if (base == null) return null
  const alt = MARKETING_SOURCE[key]
  const altVal = alt ? peakOf(p, alt) : null
  const head = Math.max(base, altVal ?? 0)
  const sparse = p.sparsity_2x.includes(key) || (alt != null && p.sparsity_2x.includes(alt))
  return head * (sparse ? 2 : 1)
}

/** 16-bit baseline used for "× speed-up" — FP16 with FP32 accumulate, falling back to BF16 then FP32. */
export function baselineOf(p: AtlasProduct, unlocked = false): number | null {
  return peakOf(p, 'fp16', unlocked) ?? peakOf(p, 'bf16', unlocked) ?? peakOf(p, 'fp32', unlocked)
}

export function metricValue(p: AtlasProduct, key: AxisPrecision, metric: Metric, mode: ValueMode = {}): number | null {
  // bandwidth belongs to the chip, not to a precision
  if (metric === 'bandwidth') return p.memory.bandwidth_gbs
  const v = mode.marketing ? marketingOf(p, key, mode.unlocked) : peakOf(p, key, mode.unlocked)
  if (v == null) return null
  switch (metric) {
    case 'peak':
      return v
    case 'ratio': {
      const b = baselineOf(p, mode.unlocked)
      return b ? v / b : null
    }
    case 'perWatt':
      return p.power_w ? (v * 1000) / p.power_w : null
    case 'ridge':
      return p.memory.bandwidth_gbs ? (v * 1000) / p.memory.bandwidth_gbs : null
  }
}

/** What a non-brand sort ranks by: memory bandwidth when asked for or shown, otherwise the metric at that precision. */
export function sortValue(p: AtlasProduct, key: AxisPrecision | 'bandwidth', metric: Metric, mode: ValueMode = {}): number | null {
  if (key === 'bandwidth' || metric === 'bandwidth') return p.memory.bandwidth_gbs
  return metricValue(p, key, metric, mode)
}

export const DEFAULT_SELECTION: string[] = meta.defaultSelection.filter((id: string) => PRODUCT_BY_ID.has(id))

export const PRECISION_LABEL: Record<PrecisionKey, string> = {
  fp32: 'FP32',
  tf32: 'TF32',
  bf16: 'BF16',
  fp16: 'FP16',
  fp16_acc16: 'FP16·acc16',
  fp8: 'FP8',
  fp8_acc16: 'FP8·acc16',
  int8: 'INT8',
  fp6: 'FP6',
  fp4: 'FP4',
  int4: 'INT4',
}

/** What each row multiplies and what it accumulates in. FP32 runs on vector ALUs; every other row is a matrix-unit rate. */
export const PRECISION_MATH: Record<AxisPrecision, { mul: string; acc: 'FP32' | 'INT32' }> = {
  fp32: { mul: 'FP32', acc: 'FP32' },
  tf32: { mul: 'TF32', acc: 'FP32' },
  bf16: { mul: 'BF16', acc: 'FP32' },
  fp16: { mul: 'FP16', acc: 'FP32' },
  fp8: { mul: 'FP8', acc: 'FP32' },
  int8: { mul: 'INT8', acc: 'INT32' },
  fp6: { mul: 'FP6', acc: 'FP32' },
  fp4: { mul: 'FP4', acc: 'FP32' },
  int4: { mul: 'INT4', acc: 'INT32' },
}

export function isIntPrecision(key: PrecisionKey) {
  return key === 'int8' || key === 'int4'
}
