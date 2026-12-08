export const PRECISION_KEYS = [
  'fp32',
  'tf32',
  'bf16',
  'fp16',
  'fp16_acc16',
  'fp8',
  'fp8_acc16',
  'int8',
  'fp6',
  'fp4',
  'int4',
] as const

export type PrecisionKey = (typeof PRECISION_KEYS)[number]

/** Precisions that get their own lane in the 3D scene. The *_acc16 variants only feed the "marketing" overlay. */
export const AXIS_PRECISIONS = ['fp32', 'tf32', 'bf16', 'fp16', 'fp8', 'int8', 'fp6', 'fp4', 'int4'] as const
export type AxisPrecision = (typeof AXIS_PRECISIONS)[number]

export type Status = 'native' | 'vector' | 'unsupported' | 'unknown'
export type Confidence = 'official' | 'derived' | 'measured' | 'estimate'
export type Kind = 'dGPU' | 'iGPU' | 'SoC' | 'Accelerator'

export interface Peak {
  v: number | null
  s: Status
}

export interface Source {
  label: string
  url: string
}

export interface Architecture {
  id: string
  name: string
  notes_zh: string
  notes_en: string
}

export interface Product {
  id: string
  name: string
  /** compact label for the 3D floor */
  short: string
  line: string
  generation: string
  arch: string
  chip: string | null
  kind: Kind
  year: number
  units: { count: number | null; label: string } | null
  clock_mhz: number | null
  memory: {
    capacity_gb: number[]
    type: string | null
    bus_bits: number | null
    bandwidth_gbs: number | null
    shared: boolean
  }
  power_w: number | null
  peaks: Record<PrecisionKey, Peak>
  sparsity_2x: PrecisionKey[]
  /** Rows whose FP32-accumulate rate this SKU runs at half speed (GeForce). The unlocked view doubles them. */
  fp32acc_halved?: PrecisionKey[]
  confidence: Confidence
  notes_zh: string
  notes_en: string
  sources: Source[]
}

export interface VendorFile {
  vendor: string
  architectures: Architecture[]
  products: Product[]
}

/** China and Others group several companies each; the company is the product line */
export type VendorId = 'NVIDIA' | 'AMD' | 'Intel' | 'Apple' | 'China' | 'Others'

export interface AtlasProduct extends Product {
  vendor: VendorId
  archInfo: Architecture | undefined
}

export type Metric = 'peak' | 'ratio' | 'perWatt' | 'ridge' | 'bandwidth'

/** How values are read: `marketing` = spec-sheet figure, `unlocked` = GeForce FP32-accumulate at full rate. */
export interface ValueMode {
  marketing?: boolean
  unlocked?: boolean
}
export type Scale = 'log' | 'linear'
