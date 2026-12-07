import { useAtlas } from '../state'
import { fmtNum } from '../format'
import {
  MODEL_IDS,
  clampBatch,
  clampCtx,
  clampFrames,
  clampN,
  modelDefaults,
  modelKind,
  modelLabel,
  resOptions,
  workloadIntensity,
  type Kind,
  type ModelId,
  type Phase,
  type StateDtype,
  type WeightQuant,
} from '../workload'
import { useT } from './useT'
import { IconFold } from './icons'

const QUANT_LABEL: Record<WeightQuant, string> = { w4: 'W4A16', w8: 'W8A16', bf16: 'BF16' }
const KINDS: Kind[] = ['llm', 'image', 'video']

function fmtBytes(b: number) {
  return b >= 1e9 ? `${fmtNum(b / 1e9)} GB` : `${fmtNum(b / 1e6)} MB`
}

function fmtFlops(f: number) {
  if (f >= 1e15) return `${fmtNum(f / 1e15)} PFLOP`
  if (f >= 1e12) return `${fmtNum(f / 1e12)} TFLOP`
  return `${fmtNum(f / 1e9)} GFLOP`
}

export function WorkloadPanel() {
  const t = useT()
  const w = useAtlas((s) => s.workload)
  const set = useAtlas((s) => s.setWorkload)
  const min = useAtlas((s) => s.workloadMin)
  const setMin = useAtlas((s) => s.setWorkloadMin)
  const r = workloadIntensity(w)
  const kind = modelKind(w.model)

  return (
    <section className={`workload panel ${min ? 'min' : ''}`} aria-label={t.wl.title}>
      <div className="wl-head">
        <span>{t.wl.title}</span>
        <strong className="mono">{fmtNum(r.intensity)}</strong>
        <span className="muted mono small">FLOP/Byte</span>
        <button
          className="wl-fold"
          aria-label={min ? t.wl.expand : t.wl.minimize}
          title={min ? t.wl.expand : t.wl.minimize}
          aria-expanded={!min}
          aria-controls="wl-body"
          onClick={() => setMin(!min)}
        >
          <IconFold open={!min} />
        </button>
      </div>
      {!min && (
        <div className="wl-body" id="wl-body">
          <label>
            <span>{t.wl.model}</span>
            <select
              value={w.model}
              onChange={(e) => {
                const model = e.target.value as ModelId
                set({ model, ...modelDefaults(model, w) })
              }}
            >
              {KINDS.map((k) => {
                const ids = MODEL_IDS.filter((id) => modelKind(id) === k)
                return (
                  ids.length > 0 && (
                    <optgroup key={k} label={t.wl.kind[k]}>
                      {ids.map((id) => (
                        <option key={id} value={id}>
                          {modelLabel(id)}
                        </option>
                      ))}
                    </optgroup>
                  )
                )
              })}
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
          {kind === 'llm' ? (
            <>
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
            </>
          ) : (
            <>
              <label>
                <span>{t.wl.res}</span>
                <select
                  value={`${w.w}x${w.h}`}
                  onChange={(e) => {
                    const [x, y] = e.target.value.split('x').map(Number)
                    set({ w: x, h: y })
                  }}
                >
                  {[...resOptions(w.model), ...(resOptions(w.model).some(([x, y]) => x === w.w && y === w.h) ? [] : [[w.w, w.h]])].map(([x, y]) => (
                    <option key={`${x}x${y}`} value={`${x}x${y}`}>
                      {x}×{y}
                    </option>
                  ))}
                </select>
              </label>
              {kind === 'video' && (
                <label>
                  <span>{t.wl.frames}</span>
                  <input
                    type="number"
                    min={1}
                    step={4}
                    value={w.frames}
                    onChange={(e) => e.target.value !== '' && set({ frames: clampFrames(Number(e.target.value)) })}
                  />
                </label>
              )}
              <label>
                <span>{t.wl.batch[kind]}</span>
                <input
                  type="number"
                  min={1}
                  value={w.n}
                  onChange={(e) => e.target.value !== '' && set({ n: clampBatch(Number(e.target.value)) })}
                />
              </label>
            </>
          )}
          <p className="wl-sum mono">
            {t.wl.perStep}
            {r.tokens != null && ` ${fmtNum(r.tokens)} ${t.wl.tokens} ·`} {t.wl.flops} {fmtFlops(r.flops)} · {t.wl.bytes} {fmtBytes(r.bytes)}
          </p>
          <p className="wl-key">{t.wl.key}</p>
        </div>
      )}
    </section>
  )
}
