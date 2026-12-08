import { PRODUCT_BY_ID, PRODUCTS, VENDORS, isHalved, metricValue, sortValue } from '../data'
import type { AtlasProduct, AxisPrecision, Metric, Scale, Status, VendorId } from '../data/types'
import type { SortKey } from '../state'

export const COL_W = 1.12
export const VENDOR_GAP = 1.1
export const LANE_D = 1.85
export const BAR_W = 0.58
export const BAR_D = 0.86
export const MAX_H = 7.2
export const MIN_H = 0.07

export interface Cell {
  key: string
  pid: string
  prec: AxisPrecision
  vendor: VendorId
  x: number
  z: number
  value: number | null
  ghost: number | null
  status: Status
  h: number
  gh: number
  /** height of the retail rate when the unlocked view raised this bar above it; 0 otherwise */
  lh: number
}

export interface Column {
  product: AtlasProduct
  x: number
}

export interface VendorSpan {
  vendor: VendorId
  x0: number
  x1: number
}

export interface Layout {
  columns: Column[]
  lanes: { prec: AxisPrecision; z: number }[]
  vendorSpans: VendorSpan[]
  cells: Cell[]
  width: number
  depth: number
  x0: number
  x1: number
  z0: number
  z1: number
  /** depth the field takes with every chosen precision as a lane, whatever the metric; the camera frames this */
  frame: { z0: number; z1: number }
  ticks: { value: number; y: number; major: boolean }[]
  toY: (v: number) => number
  domain: [number, number]
}

const ORDER = new Map(PRODUCTS.map((p, i) => [p.id, i]))

function niceStep(span: number, target = 5) {
  const raw = span / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const n = raw / mag
  const step = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10
  return step * mag
}

export function computeLayout(
  ids: string[],
  precisions: AxisPrecision[],
  metric: Metric,
  scale: Scale,
  marketing: boolean,
  unlocked: boolean,
  sortKey: SortKey,
  /** a reference value (the workload plane) kept inside the log domain */
  extra: number | null = null,
): Layout {
  let products = ids.map((id) => PRODUCT_BY_ID.get(id)).filter((p): p is AtlasProduct => !!p)

  if (sortKey === 'brand') {
    products.sort(
      (a, b) => VENDORS.indexOf(a.vendor) - VENDORS.indexOf(b.vendor) || ORDER.get(a.id)! - ORDER.get(b.id)!,
    )
  } else {
    const mode = { unlocked }
    products.sort((a, b) => (sortValue(b, sortKey, metric, mode) ?? -1) - (sortValue(a, sortKey, metric, mode) ?? -1))
  }

  // x positions; vendor gaps only matter when grouped by brand
  const columns: Column[] = []
  const spans: VendorSpan[] = []
  let x = 0
  products.forEach((p, i) => {
    if (i > 0 && sortKey === 'brand' && products[i - 1].vendor !== p.vendor) x += VENDOR_GAP
    columns.push({ product: p, x })
    const last = spans[spans.length - 1]
    if (sortKey === 'brand') {
      if (!last || last.vendor !== p.vendor) spans.push({ vendor: p.vendor, x0: x, x1: x })
      else last.x1 = x
    }
    x += COL_W
  })
  const width = Math.max(0, x - COL_W)
  const shift = width / 2
  for (const c of columns) c.x -= shift
  for (const s of spans) {
    s.x0 -= shift
    s.x1 -= shift
  }

  const bandwidth = metric === 'bandwidth'
  const frameDepth = Math.max(0, (precisions.length - 1) * LANE_D)
  // bandwidth has no precision: one lane, carried by the front precision so its bars turn into the bandwidth bars
  const lanePrecs = bandwidth ? precisions.slice(0, 1) : precisions
  const depth = Math.max(0, (lanePrecs.length - 1) * LANE_D)
  // first precision (usually the slowest) sits at the front so taller lanes stay visible behind it
  const lanes = lanePrecs.map((prec, i) => ({ prec, z: depth / 2 - i * LANE_D }))

  // value domain
  const vals: number[] = []
  const raw: { col: Column; lane: (typeof lanes)[number]; v: number | null; g: number | null; l: number | null }[] = []
  for (const col of columns) {
    for (const lane of lanes) {
      const v = metricValue(col.product, lane.prec, metric, { unlocked })
      const g = marketing && !bandwidth ? metricValue(col.product, lane.prec, metric, { marketing, unlocked }) : null
      const l = unlocked && !bandwidth && isHalved(col.product, lane.prec) ? metricValue(col.product, lane.prec, metric) : null
      if (v != null && v > 0) vals.push(v)
      if (g != null && g > 0) vals.push(g)
      raw.push({ col, lane, v, g, l })
    }
  }
  if (extra != null && extra > 0 && scale === 'log' && vals.length) vals.push(extra)
  const vmax = vals.length ? Math.max(...vals) : 1
  const vmin = vals.length ? Math.min(...vals) : 0.1

  let toY: (v: number) => number
  let ticks: Layout['ticks'] = []
  let domain: [number, number]
  if (scale === 'log') {
    const lo = 10 ** Math.floor(Math.log10(vmin))
    const hi = 10 ** Math.ceil(Math.log10(vmax * 1.0001))
    const L0 = Math.log10(lo)
    const L1 = Math.max(Math.log10(hi), L0 + 1)
    toY = (v) => (v <= 0 ? 0 : Math.max(MIN_H, ((Math.log10(v) - L0) / (L1 - L0)) * MAX_H))
    for (let e = L0; e <= L1 + 1e-9; e++) {
      ticks.push({ value: 10 ** e, y: toY(10 ** e), major: true })
      if (e < L1 && L1 - L0 <= 3) {
        for (const m of [2, 5]) ticks.push({ value: m * 10 ** e, y: toY(m * 10 ** e), major: false })
      }
    }
    domain = [lo, 10 ** L1]
  } else {
    const step = niceStep(vmax)
    const top = Math.ceil(vmax / step) * step
    toY = (v) => (v <= 0 ? 0 : Math.max(MIN_H, (v / top) * MAX_H))
    for (let t = 0; t <= top + 1e-9; t += step) ticks.push({ value: t, y: (t / top) * MAX_H, major: true })
    domain = [0, top]
  }
  ticks = ticks.filter((t) => t.y >= 0 && t.y <= MAX_H + 1e-6)

  const cells: Cell[] = raw.map(({ col, lane, v, g, l }) => {
    const peak = col.product.peaks[lane.prec]
    const status: Status = bandwidth
      ? v == null
        ? 'unknown'
        : 'native'
      : v == null && peak?.s !== 'unknown' && peak?.s !== 'unsupported'
        ? 'unknown'
        : (peak?.s ?? 'unknown')
    const h = v != null ? toY(v) : 0
    const gh = g != null && v != null && g > v * 1.001 ? toY(g) : 0
    const lh = l != null && v != null && l < v * 0.999 ? toY(l) : 0
    return {
      key: `${col.product.id}|${lane.prec}`,
      pid: col.product.id,
      prec: lane.prec,
      vendor: col.product.vendor,
      x: col.x,
      z: lane.z,
      value: v,
      ghost: g,
      status,
      h,
      gh,
      lh,
    }
  })

  return {
    columns,
    lanes,
    vendorSpans: spans,
    cells,
    width,
    depth,
    x0: -width / 2,
    x1: width / 2,
    z0: -depth / 2,
    z1: depth / 2,
    frame: { z0: -frameDepth / 2, z1: frameDepth / 2 },
    ticks,
    toY,
    domain,
  }
}
