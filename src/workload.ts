/**
 * Arithmetic intensity (FLOP per byte of memory traffic) of a model step, to set against a chip's ridge point.
 * Shapes come from each model's Hugging Face config.json. Assumptions:
 * - lm_head stays BF16; the embedding is a row lookup and is not read in full;
 * - weights are read once per step, whatever the batch;
 * - each sequence reads and writes its Gated DeltaNet state once per step and reads its KV cache (BF16);
 * - MoE routing is uniform, so the experts touched grow with the number of tokens in the step;
 * - attention score FLOPs are left out (small at the context lengths here).
 */

export type ModelId = 'q35-9b' | 'q35-27b' | 'q35-35b-a3b'
export type WeightQuant = 'w4' | 'w8' | 'bf16'
export type StateDtype = 'fp32' | 'bf16'
export type Phase = 'decode' | 'prefill'

interface Shape {
  label: string
  hidden: number
  layers: number
  fullAttn: number
  ffn: number
  heads: number
  kvHeads: number
  headDim: number
  linKeyHeads: number
  linValueHeads: number
  linHeadDim: number
  vocab: number
  experts?: { count: number; perToken: number; ffn: number; sharedFfn: number }
}

const SHAPES: Record<ModelId, Shape> = {
  'q35-9b': { label: 'Qwen3.5-9B', hidden: 4096, layers: 32, fullAttn: 8, ffn: 12288, heads: 16, kvHeads: 4, headDim: 256, linKeyHeads: 16, linValueHeads: 32, linHeadDim: 128, vocab: 248320 },
  'q35-27b': { label: 'Qwen3.5-27B', hidden: 5120, layers: 64, fullAttn: 16, ffn: 17408, heads: 24, kvHeads: 4, headDim: 256, linKeyHeads: 16, linValueHeads: 48, linHeadDim: 128, vocab: 248320 },
  'q35-35b-a3b': {
    label: 'Qwen3.5-35B-A3B', hidden: 2048, layers: 40, fullAttn: 10, ffn: 0, heads: 16, kvHeads: 2, headDim: 256, linKeyHeads: 16, linValueHeads: 32, linHeadDim: 128, vocab: 248320,
    experts: { count: 256, perToken: 8, ffn: 512, sharedFfn: 512 },
  },
}

export const MODEL_IDS = Object.keys(SHAPES) as ModelId[]
export const modelLabel = (id: ModelId) => SHAPES[id].label

const BYTES: Record<WeightQuant, number> = { w4: 0.5 + 2 / 128, w8: 1 + 2 / 128, bf16: 2 }

function parts(s: Shape) {
  const h = s.hidden
  const lin = s.layers - s.fullAttn
  const attn = h * s.heads * s.headDim * 2 + 2 * h * s.kvHeads * s.headDim + s.heads * s.headDim * h // gated q, k, v, o
  const gdn = h * (2 * s.linKeyHeads * s.linHeadDim + 2 * s.linValueHeads * s.linHeadDim) + h * 2 * s.linValueHeads + s.linValueHeads * s.linHeadDim * h
  const e = s.experts
  const expert = e ? 3 * h * e.ffn : 0
  const ffnFixed = e ? 3 * h * e.sharedFfn + h * e.count : 3 * h * s.ffn
  const body = s.fullAttn * attn + lin * gdn + s.layers * ffnFixed
  const lmHead = s.vocab * h
  const active = body + (e ? s.layers * e.perToken * expert : 0) + lmHead
  return {
    body,
    expert,
    lmHead,
    flopPerToken: 2 * active,
    stateElems: lin * s.linValueHeads * s.linHeadDim * s.linHeadDim,
    kvPerToken: s.fullAttn * 2 * s.kvHeads * s.headDim * 2,
  }
}

export interface WorkloadInput {
  model: ModelId
  quant: WeightQuant
  phase: Phase
  /** decode: sequences generating together; prefill: tokens in one forward pass */
  n: number
  /** decode only: tokens of context each sequence attends to */
  ctx: number
  state: StateDtype
}

export interface WorkloadResult {
  flops: number
  bytes: number
  intensity: number
}

export function workloadIntensity(w: WorkloadInput): WorkloadResult {
  const s = SHAPES[w.model]
  const p = parts(s)
  const n = Math.max(1, w.n)
  // tokens in the step decide how many experts get read
  let weights = p.body * BYTES[w.quant] + p.lmHead * 2
  if (s.experts) {
    const touched = s.experts.count * (1 - (1 - s.experts.perToken / s.experts.count) ** n)
    weights += s.layers * touched * p.expert * BYTES[w.quant]
  }
  const perSeq = w.phase === 'decode' ? 2 * p.stateElems * (w.state === 'fp32' ? 4 : 2) + p.kvPerToken * w.ctx : 0
  const flops = n * p.flopPerToken
  const bytes = weights + (w.phase === 'decode' ? n * perSeq : 0)
  return { flops, bytes, intensity: flops / bytes }
}

export const DEFAULT_WORKLOAD: WorkloadInput = { model: 'q35-9b', quant: 'w4', phase: 'decode', n: 20, ctx: 500, state: 'fp32' }

/* compact hash form: model.quant.phase.n.ctx.state */
const MODEL_KEY: Record<ModelId, string> = { 'q35-9b': '9b', 'q35-27b': '27b', 'q35-35b-a3b': '35b' }

export function encodeWorkload(w: WorkloadInput) {
  return [MODEL_KEY[w.model], w.quant, w.phase === 'decode' ? 'd' : 'p', w.n, w.ctx, w.state].join('.')
}

export function decodeWorkload(s: string): WorkloadInput | null {
  const [m, q, ph, n, ctx, st] = s.split('.')
  const model = MODEL_IDS.find((id) => MODEL_KEY[id] === m)
  if (!model || !(q in BYTES) || (ph !== 'd' && ph !== 'p') || (st !== 'fp32' && st !== 'bf16')) return null
  const nn = Number(n)
  const cc = Number(ctx)
  if (!Number.isFinite(nn) || !Number.isFinite(cc)) return null
  return { model, quant: q as WeightQuant, phase: ph === 'd' ? 'decode' : 'prefill', n: clampN(nn), ctx: clampCtx(cc), state: st }
}

export const clampN = (v: number) => Math.min(100000, Math.max(1, Math.round(v)))
export const clampCtx = (v: number) => Math.min(262144, Math.max(1, Math.round(v)))
