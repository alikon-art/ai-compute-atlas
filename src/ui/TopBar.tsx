import { useEffect, useRef, useState } from 'react'
import { AXIS_PRECISIONS, type Metric } from '../data/types'
import { DATA_AS_OF, HALVED_IDS, PRECISION_LABEL, PRECISION_MATH } from '../data'
import { useAtlas, type ViewPreset } from '../state'
import { useT } from './useT'
import { IconCube, IconFront, IconInfo, IconIso, IconLink, IconMenu, IconTable, IconTop, Logo } from './icons'

const METRICS: Metric[] = ['peak', 'ratio', 'perWatt', 'ridge', 'bandwidth']
const NARROW = '(max-width: 920px)'

/** the rail is a drawer on narrow screens and a docked panel otherwise */
function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches)
  useEffect(() => {
    const m = window.matchMedia(NARROW)
    const h = () => setNarrow(m.matches)
    m.addEventListener('change', h)
    return () => m.removeEventListener('change', h)
  }, [])
  return narrow
}
export const REPO_URL: string = import.meta.env.VITE_REPO_URL ?? 'https://github.com/alikon-art/ai-compute-atlas'

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Conventions({ onClose }: { onClose: () => void }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    setTimeout(() => document.addEventListener('mousedown', h))
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', k)
    }
  }, [onClose])
  return (
    <div className="popover" ref={ref} role="dialog" aria-label={t.conventionsTitle}>
      <h3>{t.conventionsTitle}</h3>
      <table className="math">
        <thead>
          <tr>
            <th scope="col">{t.math.precision}</th>
            <th scope="col">{t.math.multiply}</th>
            <th scope="col">{t.math.accumulate}</th>
            <th scope="col">{t.math.note}</th>
          </tr>
        </thead>
        <tbody>
          {AXIS_PRECISIONS.map((k) => (
            <tr key={k}>
              <th scope="row" className="mono">
                {PRECISION_LABEL[k]}
              </th>
              <td className="mono">
                {PRECISION_MATH[k].mul} × {PRECISION_MATH[k].mul}
              </td>
              <td className="mono">{PRECISION_MATH[k].acc}</td>
              <td>{t.math.notes[k]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="math-rule">{t.math.matrixRule}</p>
      <ul>
        {t.conventions.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <p className="muted small">
        {t.dataAsOf} {DATA_AS_OF}
        {REPO_URL && (
          <>
            {' · '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              {t.openSource}
            </a>
          </>
        )}
      </p>
    </div>
  )
}

export function TopBar({ canToggleScene }: { canToggleScene: boolean }) {
  const t = useT()
  const metric = useAtlas((s) => s.metric)
  const scale = useAtlas((s) => s.scale)
  const marketing = useAtlas((s) => s.marketing)
  const unlocked = useAtlas((s) => s.unlocked)
  const canUnlock = useAtlas((s) => s.selected.some((id) => HALVED_IDS.has(id)))
  const mode = useAtlas((s) => s.mode)
  const lang = useAtlas((s) => s.lang)
  const preset = useAtlas((s) => s.view.preset)
  const railOpen = useAtlas((s) => s.railOpen)
  const railCollapsed = useAtlas((s) => s.railCollapsed)
  const narrow = useNarrow()
  const a = useAtlas.getState()
  const [info, setInfo] = useState(false)
  const [copied, setCopied] = useState(false)

  const views: { v: ViewPreset; label: string; icon: React.ReactNode }[] = [
    { v: 'iso', label: t.viewIso, icon: <IconIso /> },
    { v: 'front', label: t.viewFront, icon: <IconFront /> },
    { v: 'top', label: t.viewTop, icon: <IconTop /> },
  ]

  return (
    <header className="topbar">
      <div className="brand">
        <button
          className="icon-btn rail-toggle"
          aria-label={t.hardware}
          aria-expanded={narrow ? railOpen : !railCollapsed}
          onClick={() => (narrow ? a.setRailOpen(!railOpen) : a.setRailCollapsed(!railCollapsed))}
        >
          <IconMenu />
        </button>
        <Logo />
        <div className="brand-text">
          <strong>{t.title}</strong>
          <span>{t.subtitle}</span>
        </div>
      </div>

      <div className="controls">
        <Segmented
          label={t.metricGroup}
          value={metric}
          onChange={a.setMetric}
          options={METRICS.map((m) => ({ value: m, label: t.metric[m] }))}
        />
        <span className="unit mono">{t.metricUnit[metric]}</span>
        {mode === 'scene' && (
          <Segmented
            label={t.scaleGroup}
            value={scale}
            onChange={a.setScale}
            options={[
              { value: 'log', label: t.scaleLog },
              { value: 'linear', label: t.scaleLinear },
            ]}
          />
        )}
        <label className="switch">
          <input type="checkbox" checked={marketing} disabled={metric === 'bandwidth'} onChange={(e) => a.setMarketing(e.target.checked)} />
          <span className="track" aria-hidden />
          <span>{t.marketing}</span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={unlocked}
            disabled={!canUnlock || metric === 'bandwidth'}
            onChange={(e) => a.setUnlocked(e.target.checked)}
          />
          <span className="track" aria-hidden />
          <span>{t.unlock}</span>
        </label>
      </div>

      <div className="tools">
        {mode === 'scene' && (
          <div className="seg icons" role="radiogroup" aria-label="view">
            {views.map((v) => (
              <button
                key={v.v}
                role="radio"
                aria-checked={preset === v.v}
                aria-label={v.label}
                title={v.label}
                className={preset === v.v ? 'on' : ''}
                onClick={() => a.setView(v.v)}
              >
                {v.icon}
              </button>
            ))}
          </div>
        )}
        {canToggleScene && (
          <button
            className="icon-btn"
            aria-label={mode === 'scene' ? t.table : t.scene}
            title={mode === 'scene' ? t.table : t.scene}
            onClick={() => a.setMode(mode === 'scene' ? 'table' : 'scene')}
          >
            {mode === 'scene' ? <IconTable /> : <IconCube />}
          </button>
        )}
        <button
          className="icon-btn"
          aria-label={copied ? t.copied : t.share}
          title={copied ? t.copied : t.share}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href)
              setCopied(true)
              setTimeout(() => setCopied(false), 1600)
            } catch {
              /* clipboard blocked: the URL bar already holds the state */
            }
          }}
        >
          {copied ? <span className="mono small">✓</span> : <IconLink />}
        </button>
        <div className="pop-anchor">
          <button className="icon-btn" aria-label={t.conventionsTitle} title={t.conventionsTitle} aria-expanded={info} onClick={() => setInfo((v) => !v)}>
            <IconInfo />
          </button>
          {info && <Conventions onClose={() => setInfo(false)} />}
        </div>
        <button className="lang" onClick={() => a.setLang(lang === 'zh' ? 'en' : 'zh')} aria-label="language">
          {lang === 'zh' ? 'EN' : '中'}
        </button>
      </div>
    </header>
  )
}
