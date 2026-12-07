import { PRECISION_LABEL, PRECISION_MATH, PRODUCT_BY_ID, VENDOR_COLOR, baselineOf, isHalved, isIntPrecision, metricValue, peakOf } from '../data'
import { fmtMetric, fmtNum } from '../format'
import { useAtlas, useHover } from '../state'
import { useT } from './useT'

export function Tooltip() {
  const t = useT()
  const hover = useHover((s) => s.hover)
  const metric = useAtlas((s) => s.metric)
  const marketing = useAtlas((s) => s.marketing)
  const unlocked = useAtlas((s) => s.unlocked)
  if (!hover) return null
  const p = PRODUCT_BY_ID.get(hover.pid)
  if (!p) return null
  const k = hover.prec
  const peak = peakOf(p, k, unlocked)
  const locked = unlocked && isHalved(p, k) ? peakOf(p, k) : null
  const status = p.peaks[k]?.s ?? 'unknown'
  const v = metricValue(p, k, metric, { unlocked })
  const g = marketing ? metricValue(p, k, metric, { marketing, unlocked }) : null
  const base = baselineOf(p, unlocked)
  const unit = isIntPrecision(k) ? 'TOPS' : 'TFLOPS'

  const left = Math.min(hover.x + 16, window.innerWidth - 260)
  const top = Math.min(hover.y + 16, window.innerHeight - 150)

  return (
    <div className="tooltip panel" style={{ left, top, '--c': VENDOR_COLOR[p.vendor] } as React.CSSProperties} role="status">
      <div className="tt-head">
        <span className="tt-name">{p.name}</span>
        <span className="mono tt-prec">{PRECISION_LABEL[k]}</span>
      </div>
      {v != null ? (
        <div className="tt-value mono">
          {fmtMetric(v, metric)}
          <small>{metric === 'peak' ? unit : t.metricUnit[metric]}</small>
          {g != null && g > v * 1.001 && <span className="tt-mk"> / {fmtMetric(g, metric)}</span>}
        </div>
      ) : (
        <div className="tt-value muted">{t.status[status === 'unsupported' ? 'unsupported' : 'unknown']}</div>
      )}
      <div className="tt-math mono">{t.math.line(PRECISION_MATH[k].mul, PRECISION_MATH[k].acc)}</div>
      <div className="tt-meta">
        {peak != null && metric !== 'peak' && (
          <span className="mono">
            {fmtNum(peak)} {unit}
          </span>
        )}
        {peak != null && base && metric !== 'ratio' && <span className="mono">{fmtNum(peak / base)}×</span>}
        {locked != null && <span className="mono">{t.unlockedFrom(`${fmtNum(locked)} ${unit}`)}</span>}
        <span className={`tt-status ${status}`}>{t.status[status]}</span>
      </div>
    </div>
  )
}
