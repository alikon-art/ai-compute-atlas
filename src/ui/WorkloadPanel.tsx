import { useAtlas } from '../state'
import { fmtNum } from '../format'
import { MODEL_IDS, clampCtx, clampN, modelLabel, workloadIntensity, type ModelId, type Phase, type StateDtype, type WeightQuant } from '../workload'
import { useT } from './useT'

const QUANT_LABEL: Record<WeightQuant, string> = { w4: 'W4A16', w8: 'W8A16', bf16: 'BF16' }

function fmtBytes(b: number) {
  return b >= 1e9 ? `${fmtNum(b / 1e9)} GB` : `${fmtNum(b / 1e6)} MB`
}

export function WorkloadPanel() {
  const t = useT()
  const w = useAtlas((s) => s.workload)
  const set = useAtlas((s) => s.setWorkload)
  const r = workloadIntensity(w)

  return (
    <details className="workload panel" open>
      <summary>
        <span>{t.wl.title}</span>
        <strong className="mono">{fmtNum(r.intensity)}</strong>
        <span className="muted mono small">FLOP/Byte</span>
      </summary>
      <div className="wl-body">
        <label>
          <span>{t.wl.model}</span>
          <select value={w.model} onChange={(e) => set({ model: e.target.value as ModelId })}>
            {MODEL_IDS.map((id) => (
              <option key={id} value={id}>
                {modelLabel(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t.wl.weights}</span>
          <select value={w.quant} onChange={(e) => set({ quant: e.target.value as WeightQuant })}>
            {(Object.keys(QUANT_LABEL) as WeightQuant[]).map((q) => (
              <option key={q} value={q}>
                {QUANT_LABEL[q]}
              </option>
            ))}
          </select>
        </label>
        <div className="seg wl-phase" role="radiogroup">
          {(['decode', 'prefill'] as Phase[]).map((ph) => (
            <button
              key={ph}
              role="radio"
              aria-checked={w.phase === ph}
              className={w.phase === ph ? 'on' : ''}
              onClick={() => set({ phase: ph, n: ph === 'prefill' ? 6000 : 20 })}
            >
              {t.wl.phase[ph]}
            </button>
          ))}
        </div>
        <label>
          <span>{t.wl.n[w.phase]}</span>
          <input
            type="number"
            min={1}
            value={w.n}
            onChange={(e) => e.target.value !== '' && set({ n: clampN(Number(e.target.value)) })}
          />
        </label>
        {w.phase === 'decode' && (
          <>
            <label>
              <span>{t.wl.ctx}</span>
              <input
                type="number"
                min={1}
                step={100}
                value={w.ctx}
                onChange={(e) => e.target.value !== '' && set({ ctx: clampCtx(Number(e.target.value)) })}
              />
            </label>
            <label>
              <span>{t.wl.state}</span>
              <select value={w.state} onChange={(e) => set({ state: e.target.value as StateDtype })}>
                <option value="fp32">FP32</option>
                <option value="bf16">BF16</option>
              </select>
            </label>
          </>
        )}
        <p className="wl-sum mono">
          {t.wl.flops} {fmtNum(r.flops / 1e9)} GFLOP · {t.wl.bytes} {fmtBytes(r.bytes)}
        </p>
        <p className="wl-key">{t.wl.key}</p>
      </div>
    </details>
  )
}
