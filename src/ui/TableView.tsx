import { useMemo } from 'react'
import { PRECISION_LABEL, PRODUCT_BY_ID, VENDOR_COLOR, VENDORS, isHalved, metricValue, sortValue, PRODUCTS } from '../data'
import { AXIS_PRECISIONS, type AtlasProduct } from '../data/types'
import { fmtBandwidth, fmtMetric } from '../format'
import { useAtlas } from '../state'
import { useT } from './useT'

const ORDER = new Map(PRODUCTS.map((p, i) => [p.id, i]))

export function TableView() {
  const t = useT()
  const selected = useAtlas((s) => s.selected)
  const metric = useAtlas((s) => s.metric)
  const marketing = useAtlas((s) => s.marketing)
  const unlocked = useAtlas((s) => s.unlocked)
  const sortKey = useAtlas((s) => s.sortKey)
  const setSortKey = useAtlas((s) => s.setSortKey)
  const focusId = useAtlas((s) => s.focusId)
  const setFocus = useAtlas((s) => s.setFocus)

  const rows = useMemo(() => {
    const ps = selected.map((id) => PRODUCT_BY_ID.get(id)).filter((p): p is AtlasProduct => !!p)
    if (sortKey === 'brand')
      return ps.sort((a, b) => VENDORS.indexOf(a.vendor) - VENDORS.indexOf(b.vendor) || ORDER.get(a.id)! - ORDER.get(b.id)!)
    const mode = { marketing, unlocked }
    return ps.sort((a, b) => (sortValue(b, sortKey, metric, mode) ?? -1) - (sortValue(a, sortKey, metric, mode) ?? -1))
  }, [selected, sortKey, metric, marketing, unlocked])
  // bandwidth has no precision columns; there every ranking is by bandwidth
  const bandwidth = metric === 'bandwidth'
  const cols = bandwidth ? [] : AXIS_PRECISIONS
  const bwSort = sortKey === 'bandwidth' || (bandwidth && sortKey !== 'brand')

  return (
    <div className="table-view">
      <div className="table-scroll panel">
        <table>
          <thead>
            <tr>
              <th className="sticky-col">
                <button className={sortKey === 'brand' ? 'on' : ''} onClick={() => setSortKey('brand')}>
                  {t.hardware}
                </button>
              </th>
              {cols.map((k) => (
                <th key={k} className="mono" aria-sort={sortKey === k ? 'descending' : 'none'}>
                  <button className={sortKey === k ? 'on' : ''} onClick={() => setSortKey(k)}>
                    {PRECISION_LABEL[k]}
                  </button>
                </th>
              ))}
              <th aria-sort={bwSort ? 'descending' : 'none'}>
                <button className={bwSort ? 'on' : ''} onClick={() => setSortKey('bandwidth')}>
                  {t.bandwidth}
                </button>
              </th>
              <th>{t.power}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={focusId === p.id ? 'focus' : ''} style={{ '--c': VENDOR_COLOR[p.vendor] } as React.CSSProperties}>
                <th className="sticky-col">
                  <button className="row-name" onClick={() => setFocus(focusId === p.id ? null : p.id)}>
                    <i />
                    {p.name}
                  </button>
                </th>
                {cols.map((k) => {
                  const v = metricValue(p, k, metric, { marketing, unlocked })
                  const s = p.peaks[k]?.s ?? 'unknown'
                  const unl = unlocked && isHalved(p, k) && metric !== 'ratio'
                  return (
                    <td key={k} className={`mono st-${s}${unl ? ' unl' : ''}`}>
                      {v != null ? fmtMetric(v, metric) : <span className="nil">{s === 'unsupported' ? '✕' : '?'}</span>}
                    </td>
                  )
                })}
                <td className="mono">{fmtBandwidth(p.memory.bandwidth_gbs) ?? '—'}</td>
                <td className="mono">{p.power_w ? `${p.power_w} W` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
