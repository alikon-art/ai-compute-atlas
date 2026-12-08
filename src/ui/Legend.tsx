import { HALVED_IDS, PRODUCT_BY_ID } from '../data'
import { useAtlas } from '../state'
import { useT } from './useT'

function Swatch({ kind }: { kind: 'native' | 'vector' | 'unsupported' | 'unknown' | 'ghost' | 'unlocked' }) {
  const c = '#c9d1dc'
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2" height="4" fill={c} opacity="0.75" />
        </pattern>
      </defs>
      {kind === 'native' && (
        <>
          <rect x="5" y="3" width="8" height="13" rx="1" fill={c} opacity="0.55" />
          <rect x="5" y="3" width="8" height="2" rx="1" fill="#fff" />
        </>
      )}
      {kind === 'vector' && <rect x="5" y="3" width="8" height="13" rx="1" fill="url(#hatch)" />}
      {kind === 'unsupported' && (
        <>
          <rect x="3.5" y="3.5" width="11" height="11" rx="1" fill="none" stroke={c} opacity="0.7" />
          <path d="M6.5 6.5l5 5M11.5 6.5l-5 5" stroke={c} opacity="0.7" />
        </>
      )}
      {kind === 'unknown' && (
        <>
          <rect x="3.5" y="3.5" width="11" height="11" rx="1" fill="none" stroke={c} strokeDasharray="1.6 1.6" opacity="0.75" />
          <circle cx="9" cy="9" r="1.2" fill={c} />
        </>
      )}
      {kind === 'unlocked' && (
        <>
          <rect x="5" y="9.5" width="8" height="6.5" rx="1" fill={c} opacity="0.55" />
          <rect x="5" y="9" width="8" height="1.2" fill="#fff" />
          <rect x="5" y="3" width="8" height="6" fill={c} opacity="0.16" />
          <path d="M5 5h8M5 7h8" stroke={c} strokeWidth="0.8" opacity="0.6" />
        </>
      )}
      {kind === 'ghost' && (
        <>
          <rect x="5" y="9" width="8" height="7" rx="1" fill={c} opacity="0.55" />
          <rect x="5" y="2.5" width="8" height="6.5" fill="none" stroke={c} opacity="0.7" />
        </>
      )}
    </svg>
  )
}

export function Legend() {
  const t = useT()
  const marketing = useAtlas((s) => s.marketing)
  const unlocked = useAtlas((s) => s.unlocked && s.metric !== 'ratio' && s.selected.some((id) => HALVED_IDS.has(id)))
  const bandwidth = useAtlas((s) => s.metric === 'bandwidth')
  const missing = useAtlas((s) => s.selected.some((id) => PRODUCT_BY_ID.get(id)?.memory.bandwidth_gbs == null))
  // bandwidth bars are all solid; only an unpublished figure needs a key
  if (bandwidth)
    return missing ? (
      <div className="legend panel" aria-label="legend">
        <span>
          <Swatch kind="unknown" />
          {t.status.unknown}
        </span>
      </div>
    ) : null
  return (
    <div className="legend panel" aria-label="legend">
      <span>
        <Swatch kind="native" />
        {t.status.native}
      </span>
      <span>
        <Swatch kind="vector" />
        {t.status.vector}
      </span>
      <span>
        <Swatch kind="unsupported" />
        {t.status.unsupported}
      </span>
      <span>
        <Swatch kind="unknown" />
        {t.status.unknown}
      </span>
      {unlocked && (
        <span>
          <Swatch kind="unlocked" />
          {t.unlockedPart}
        </span>
      )}
      {marketing && (
        <span>
          <Swatch kind="ghost" />
          {t.ghost}
        </span>
      )}
    </div>
  )
}
