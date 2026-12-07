import { lazy, Suspense, useEffect } from 'react'
import { useAtlas } from './state'
import { TopBar } from './ui/TopBar'
import { Rail } from './ui/Rail'
import { PrecisionDock } from './ui/PrecisionDock'
import { DetailPanel } from './ui/DetailPanel'
import { Tooltip } from './ui/Tooltip'
import { Legend } from './ui/Legend'
import { TableView } from './ui/TableView'
import { WorkloadPanel } from './ui/WorkloadPanel'
import { useT } from './ui/useT'

const Stage = lazy(() => import('./scene/Stage').then((m) => ({ default: m.Stage })))

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const HAS_GL = webglAvailable()

export function App() {
  const mode = useAtlas((s) => s.mode)
  const lang = useAtlas((s) => s.lang)
  const focusId = useAtlas((s) => s.focusId)
  const selected = useAtlas((s) => s.selected)
  const metric = useAtlas((s) => s.metric)
  const railCollapsed = useAtlas((s) => s.railCollapsed)
  const t = useT()

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = lang === 'zh' ? '算力图谱 · AI Compute Atlas' : 'AI Compute Atlas · 算力图谱'
  }, [lang])

  const showTable = mode === 'table' || !HAS_GL

  return (
    <div className={`app ${focusId ? 'has-detail' : ''} ${railCollapsed ? 'rail-collapsed' : ''}`}>
      {HAS_GL && (
        <div className="stage-wrap" aria-hidden={showTable}>
          <Suspense fallback={<div className="stage-loading" />}>
            <Stage paused={showTable} />
          </Suspense>
        </div>
      )}
      {showTable && <TableView />}
      {!showTable && selected.length === 0 && <div className="empty-hint">{t.noSelection}</div>}
      <TopBar canToggleScene={HAS_GL} />
      <Rail />
      {!showTable && <PrecisionDock />}
      {!showTable && <Legend />}
      {!showTable && metric === 'ridge' && <WorkloadPanel />}
      <DetailPanel />
      {!showTable && <Tooltip />}
    </div>
  )
}
