import type { Metric } from './data/types'

export function fmtNum(v: number): string {
  const a = Math.abs(v)
  if (a === 0) return '0'
  if (a >= 10000) return Math.round(v).toLocaleString('en-US')
  if (a >= 1000) return Math.round(v).toLocaleString('en-US')
  if (a >= 100) return v.toFixed(0)
  if (a >= 10) return trim(v.toFixed(1))
  if (a >= 1) return trim(v.toFixed(2))
  return trim(v.toPrecision(2))
}

function trim(s: string) {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s
}

export function fmtMetric(v: number, metric: Metric): string {
  if (metric === 'ratio') return `${fmtNum(v)}×`
  return fmtNum(v)
}

export function fmtTick(v: number, metric: Metric): string {
  if (metric === 'ratio') return `${fmtNum(v)}×`
  if (v >= 1000) return `${fmtNum(v / 1000)}k`
  return fmtNum(v)
}

export function fmtBandwidth(gbs: number | null) {
  if (gbs == null) return null
  return gbs >= 1000 ? `${trim((gbs / 1000).toFixed(2))} TB/s` : `${fmtNum(gbs)} GB/s`
}

export function fmtCapacity(list: number[]) {
  if (!list.length) return null
  const u = [...new Set(list)].sort((a, b) => a - b)
  return u.map((g) => (g >= 1024 ? `${trim((g / 1024).toFixed(1))} TB` : `${g}`)).join(' / ') + (u[u.length - 1] >= 1024 ? '' : ' GB')
}
