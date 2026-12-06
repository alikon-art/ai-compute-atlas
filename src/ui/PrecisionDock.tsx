import { AXIS_PRECISIONS } from '../data/types'
import { PRECISION_LABEL } from '../data'
import { useAtlas, type SortKey } from '../state'
import { useT } from './useT'

export function PrecisionDock() {
  const t = useT()
  const precisions = useAtlas((s) => s.precisions)
  const toggle = useAtlas((s) => s.togglePrecision)
  const sortKey = useAtlas((s) => s.sortKey)
  const setSortKey = useAtlas((s) => s.setSortKey)

  return (
    <div className="dock panel">
      <div className="chips" role="group" aria-label={t.precisions}>
        {AXIS_PRECISIONS.map((k) => {
          const on = precisions.includes(k)
          return (
            <button key={k} className={`chip mono ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(k)}>
              {PRECISION_LABEL[k]}
            </button>
          )
        })}
      </div>
      <label className="sort">
        <span>{t.sortBy}</span>
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)}>
          <option value="brand">{t.sortBrand}</option>
          {precisions.map((k) => (
            <option key={k} value={k}>
              {PRECISION_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
