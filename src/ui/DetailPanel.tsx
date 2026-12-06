import { useEffect } from 'react'
import { PRECISION_LABEL, PRODUCT_BY_ID, VENDOR_COLOR, baselineOf, marketingOf, peakOf } from '../data'
import { AXIS_PRECISIONS } from '../data/types'
import { fmtBandwidth, fmtCapacity, fmtNum } from '../format'
import { useAtlas } from '../state'
import { useT } from './useT'
import { IconClose, IconExternal } from './icons'

export function DetailPanel() {
  const t = useT()
  const lang = useAtlas((s) => s.lang)
  const focusId = useAtlas((s) => s.focusId)
  const marketing = useAtlas((s) => s.marketing)
  const setFocus = useAtlas((s) => s.setFocus)
  const p = focusId ? PRODUCT_BY_ID.get(focusId) : undefined

  useEffect(() => {
    if (!p) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(null)
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [p, setFocus])

  if (!p) return null
  const color = VENDOR_COLOR[p.vendor]
  const base = baselineOf(p)
  const peaks = AXIS_PRECISIONS.map((k) => ({ k, v: peakOf(p, k), g: marketingOf(p, k), s: p.peaks[k]?.s ?? 'unknown' }))
  const max = Math.max(...peaks.map((x) => (marketing ? (x.g ?? 0) : (x.v ?? 0))), 1)
  const note = lang === 'zh' ? p.notes_zh : p.notes_en
  const archNote = p.archInfo ? (lang === 'zh' ? p.archInfo.notes_zh : p.archInfo.notes_en) : ''

  const specs: [string, string | null][] = [
    [t.units, p.units?.count ? `${p.units.count} ${p.units.label}` : null],
    [t.clock, p.clock_mhz ? `${(p.clock_mhz / 1000).toFixed(2).replace(/0$/, '')} GHz` : null],
    [
      t.memory,
      [fmtCapacity(p.memory.capacity_gb), p.memory.type, p.memory.shared ? t.shared : null].filter(Boolean).join(' · ') || null,
    ],
    [t.bandwidth, [fmtBandwidth(p.memory.bandwidth_gbs), p.memory.bus_bits ? `${p.memory.bus_bits}-bit` : null].filter(Boolean).join(' · ') || null],
    [t.power, p.power_w ? `${p.power_w} W` : null],
  ]

  return (
    <aside className="detail panel" style={{ '--c': color } as React.CSSProperties} aria-label={p.name}>
      <header>
        <div>
          <div className="eyebrow mono">
            {p.vendor} · {p.line} · {p.generation} · {p.year}
          </div>
          <h2>{p.name}</h2>
          <div className="sub">
            {t.kind[p.kind]}
            {p.chip ? ` · ${p.chip}` : ''}
            {p.archInfo ? ` · ${p.archInfo.name}` : ''}
          </div>
        </div>
        <button className="icon-btn" aria-label={t.close} onClick={() => setFocus(null)}>
          <IconClose />
        </button>
      </header>

      <dl className="specs">
        {specs
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="mono">{v}</dd>
            </div>
          ))}
      </dl>

      <table className="ladder">
        <caption className="sr-only">{t.baseline}</caption>
        <tbody>
          {peaks.map(({ k, v, g, s }) => {
            const shown = marketing ? g : v
            const w = shown ? Math.max(2, (shown / max) * 100) : 0
            const ratio = v != null && base ? v / base : null
            return (
              <tr key={k} className={`st-${s}`}>
                <th className="mono">{PRECISION_LABEL[k]}</th>
                <td className="bar">
                  {shown != null ? (
                    <span className={`fill ${s}`} style={{ width: `${w}%` }} />
                  ) : (
                    <span className="nil">{t.status[s === 'unknown' ? 'unknown' : 'unsupported']}</span>
                  )}
                </td>
                <td className="num mono">
                  {v != null ? fmtNum(v) : ''}
                  {marketing && g != null && v != null && g > v * 1.001 && <span className="mk"> / {fmtNum(g)}</span>}
                </td>
                <td className="ratio mono">{ratio != null ? `${fmtNum(ratio)}×` : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="ladder-note muted small">
        TFLOPS · TOPS · {t.baseline}
      </p>

      {archNote && (
        <section>
          <h3>{t.archNote}</h3>
          <p>{archNote}</p>
        </section>
      )}
      {note && <p className="note">{note}</p>}

      <section className="sources">
        <h3>
          {t.sources}
          <span className={`conf ${p.confidence}`}>{t.confidence[p.confidence]}</span>
        </h3>
        <ul>
          {p.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.label}
                <IconExternal />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}
