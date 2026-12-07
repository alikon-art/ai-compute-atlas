/**
 * Arithmetic intensity (FLOP per byte of memory traffic) of one model step, to set against a chip's ridge point.
 * Shapes come from each model's published config. Assumptions:
 * - weights are read once per step, whatever the batch; lm_head stays BF16; the embedding is a row lookup;
 * - every matrix multiply reads its BF16 input and writes its BF16 output once (elementwise ops are fused into them);
 * - attention reads Q, K and V and writes its output once (flash attention: tile re-reads stay in cache);
 * - language models: each sequence reads and writes its Gated DeltaNet state once per step and reads its KV cache (BF16);
 *   MoE routing is uniform, so the experts touched grow with the tokens in the step; prefill is one sequence and
 *   computes logits for its last token only;
 * - image and video models: one denoising step of the diffusion transformer. The text encoder and the VAE run once per
 *   generation and are left out. With classifier-free guidance the conditional and unconditional passes run as one batch.
 */

export type WeightQuant = 'w4' | 'w8' | 'bf16'
export type StateDtype = 'fp32' | 'bf16'
export type Phase = 'decode' | 'prefill'
export type Kind = 'llm' | 'image' | 'video'

interface LlmShape {
  kind: 'llm'
  label: string
  key: string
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

interface DitShape {
  kind: 'image' | 'video'
  label: string
  key: string
  /** transformer weights read per step (the active expert only, for a timestep-switched MoE) */
  params: number
  blocks: number
  hidden: number
  /** heads × head dim, where it differs from hidden */
  attn?: number
  ffn: number
  /** SwiGLU / GEGLU: three matrices instead of two */
  gated: boolean
  /** text tokens join the image tokens in self-attention (MMDiT); otherwise they enter by cross-attention */
  joint: boolean
  textTokens: number
  /** cross-attention only: width of the text features projected to K and V */
  textDim?: number
  /** pixels per latent token along each side: VAE downsampling × patch */
  spatial: number
  /** video: frames per latent frame (causal VAE: the first frame stands alone) and the temporal patch */
  temporal?: { vae: number; patch: number }
  /** video: latent frames for a clip, where the VAE does not follow the causal rule */
  latentFrames?: (frames: number) => number
  /** video: audio latents that join the same attention sequence */
  audio?: { perSecond: number; fps: number }
  cfg: boolean
  res: [number, number]
  frames?: number
}

type Shape = LlmShape | DitShape

const SHAPES = {
  'q35-9b': { kind: 'llm', label: 'Qwen3.5-9B', key: '9b', hidden: 4096, layers: 32, fullAttn: 8, ffn: 12288, heads: 16, kvHeads: 4, headDim: 256, linKeyHeads: 16, linValueHeads: 32, linHeadDim: 128, vocab: 248320 },
  'q35-27b': { kind: 'llm', label: 'Qwen3.5-27B', key: '27b', hidden: 5120, layers: 64, fullAttn: 16, ffn: 17408, heads: 24, kvHeads: 4, headDim: 256, linKeyHeads: 16, linValueHeads: 48, linHeadDim: 128, vocab: 248320 },
  'q35-35b-a3b': {
    kind: 'llm', label: 'Qwen3.5-35B-A3B', key: '35b', hidden: 2048, layers: 40, fullAttn: 10, ffn: 0, heads: 16, kvHeads: 2, headDim: 256, linKeyHeads: 16, linValueHeads: 32, linHeadDim: 128, vocab: 248320,
    experts: { count: 256, perToken: 8, ffn: 512, sharedFfn: 512 },
  },
  // image: transformer/config.json of each Hugging Face repo
  'moss-image': {
    // OpenMOSS-Team/MOSS-Image-SFT: 42 joint blocks, FLUX.2 VAE + 2×2 patch, CFG
    kind: 'image', label: 'MOSS-Image', key: 'moss', params: 5.08e9, blocks: 42, hidden: 3072, ffn: 8192, gated: true, joint: true,
    textTokens: 512, spatial: 16, cfg: true, res: [1024, 1024],
  },
  'flux2-dev': {
    // black-forest-labs/FLUX.2-dev: 8 double + 48 single stream blocks, guidance-distilled
    kind: 'image', label: 'FLUX.2 [dev]', key: 'flux2', params: 32e9, blocks: 56, hidden: 6144, ffn: 18432, gated: true, joint: true,
    textTokens: 512, spatial: 16, cfg: false, res: [1024, 1024],
  },
  'flux2-klein-4b': {
    // black-forest-labs/FLUX.2-klein-4B: 5 double + 20 single stream blocks, 4 steps
    kind: 'image', label: 'FLUX.2 [klein] 4B', key: 'klein4', params: 4e9, blocks: 25, hidden: 3072, ffn: 9216, gated: true, joint: true,
    textTokens: 512, spatial: 16, cfg: false, res: [1024, 1024],
  },
  'qwen-image-21': {
    // Qwen/Qwen-Image-2.1: 32 single-stream blocks, 16× VAE without patching, no CFG by default
    kind: 'image', label: 'Qwen-Image-2.1', key: 'qimg', params: 7.1e9, blocks: 32, hidden: 4096, ffn: 12288, gated: true, joint: true,
    textTokens: 512, spatial: 16, cfg: false, res: [2048, 2048],
  },
  'z-image-turbo': {
    // Tongyi-MAI/Z-Image-Turbo: 30 single-stream blocks + 2 refiners each side, 8 steps
    kind: 'image', label: 'Z-Image-Turbo', key: 'zimg', params: 6.15e9, blocks: 32, hidden: 3840, ffn: 10240, gated: true, joint: true,
    textTokens: 512, spatial: 16, cfg: false, res: [1024, 1024],
  },
  // video
  'minimax-h3': {
    // MiniMaxAI/MiniMax-H3: 33B single-stream, of which ~13B are AdaLN branches that inference precomputes;
    // video, audio and text in one sequence; 16×/4× VAE + 2×2 patch; clips of 17n+5 frames give 5n+2 latent frames; CFG-distilled
    kind: 'video', label: 'MiniMax H3', key: 'h3', params: 20e9, blocks: 50, hidden: 5376, attn: 7168, ffn: 14336, gated: true, joint: true,
    textTokens: 1024, spatial: 32, latentFrames: (f) => 5 * Math.max(0, Math.floor((f - 5) / 17)) + 2, audio: { perSecond: 80, fps: 24 },
    cfg: false, res: [1344, 768], frames: 124,
  },
  'wan22-a14b': {
    // Wan-AI/Wan2.2-T2V-A14B: two 14B experts switched by timestep, one per step; cross-attention to UMT5
    kind: 'video', label: 'Wan2.2 A14B', key: 'wan14', params: 14.29e9, blocks: 40, hidden: 5120, ffn: 13824, gated: false, joint: false,
    textTokens: 512, textDim: 4096, spatial: 16, temporal: { vae: 4, patch: 1 }, cfg: true, res: [1280, 720], frames: 81,
  },
  'wan22-5b': {
    // Wan-AI/Wan2.2-TI2V-5B: 16× VAE + 2×2 patch
    kind: 'video', label: 'Wan2.2 TI2V-5B', key: 'wan5', params: 5e9, blocks: 30, hidden: 3072, ffn: 14336, gated: false, joint: false,
    textTokens: 512, textDim: 4096, spatial: 32, temporal: { vae: 4, patch: 1 }, cfg: true, res: [1280, 704], frames: 121,
  },
  'hunyuanvideo-15': {
    // tencent/HunyuanVideo-1.5 720p T2V: 54 double-stream blocks; text stream padded to ~2k tokens
    kind: 'video', label: 'HunyuanVideo-1.5', key: 'hy15', params: 8.33e9, blocks: 54, hidden: 2048, ffn: 8192, gated: false, joint: true,
    textTokens: 1985, spatial: 16, temporal: { vae: 4, patch: 1 }, cfg: true, res: [1280, 720], frames: 121,
  },
  'ltx-2': {
    // Lightricks/LTX-2: 48 audio-video blocks, video stream shown (audio stream is ~1% of tokens); 32×/8× VAE; stage-1 size
    kind: 'video', label: 'LTX-2', key: 'ltx2', params: 18.9e9, blocks: 48, hidden: 4096, ffn: 16384, gated: false, joint: false,
    textTokens: 1024, textDim: 4096, spatial: 32, temporal: { vae: 8, patch: 1 }, cfg: true, res: [768, 512], frames: 121,
  },
} satisfies Record<string, Shape>

export type ModelId = keyof typeof SHAPES
export const MODEL_IDS = Object.keys(SHAPES) as ModelId[]
const shape = (id: ModelId): Shape => SHAPES[id]
export const modelLabel = (id: ModelId) => SHAPES[id].label
export const modelKind = (id: ModelId): Kind => SHAPES[id].kind

const BYTES: Record<WeightQuant, number> = { w4: 0.5 + 2 / 128, w8: 1 + 2 / 128, bf16: 2 }

export interface WorkloadInput {
  model: ModelId
  quant: WeightQuant
  phase: Phase
  /** decode: sequences generating together; prefill: tokens in one forward pass; image/video: generations in one batch */
  n: number
  /** decode only: tokens of context each sequence attends to */
  ctx: number
  state: StateDtype
  /** image/video: output size in pixels */
  w: number
  h: number
  /** video only */
  frames: number
}

export interface WorkloadResult {
  flops: number
  bytes: number
  intensity: number
  /** image/video: latent tokens one generation puts through the transformer */
  tokens?: number
}

function llmStep(s: LlmShape, w: WorkloadInput): WorkloadResult {
  const h = s.hidden
  const lin = s.layers - s.fullAttn
  const q = s.heads * s.headDim
  const kv = s.kvHeads * s.headDim
  // gated query: q and its gate come out of one projection
  const attnOut = 2 * q + 2 * kv
  const attn = h * attnOut + q * h
  const gdnOut = 2 * s.linKeyHeads * s.linHeadDim + 2 * s.linValueHeads * s.linHeadDim + 2 * s.linValueHeads
  const gdn = h * gdnOut + s.linValueHeads * s.linHeadDim * h
  const e = s.experts
  const expert = e ? 3 * h * e.ffn : 0
  const ffnFixed = e ? 3 * h * e.sharedFfn + h * e.count : 3 * h * s.ffn
  const body = s.fullAttn * attn + lin * gdn + s.layers * ffnFixed
  const lmHead = s.vocab * h
  const bodyMacs = body + (e ? s.layers * e.perToken * expert : 0)

  // activation elements each token reads and writes through the matrix multiplies and attention
  const ffnIo = (f: number) => h + 2 * f + f + h
  const io =
    s.fullAttn * (h + attnOut + q + h + 2 * q + 2 * kv) +
    lin * (h + gdnOut + s.linValueHeads * s.linHeadDim + h) +
    s.layers * ((e ? ffnIo(e.sharedFfn) + h + e.count : ffnIo(s.ffn)) + (e ? e.perToken * ffnIo(e.ffn) : 0))

  const n = Math.max(1, w.n)
  let weights = body * BYTES[w.quant] + lmHead * 2
  if (e) {
    const touched = e.count * (1 - (1 - e.perToken / e.count) ** n)
    weights += s.layers * touched * expert * BYTES[w.quant]
  }
  const decode = w.phase === 'decode'
  const logits = decode ? n : 1
  // QK and PV: decode attends to its context; prefill is causal over its own tokens
  const attnFlops = decode ? n * s.fullAttn * 4 * w.ctx * q : s.fullAttn * 2 * n * n * q
  const flops = 2 * (n * bodyMacs + logits * lmHead) + attnFlops
  const perSeq = decode ? 2 * lin * s.linValueHeads * s.linHeadDim * s.linHeadDim * (w.state === 'fp32' ? 4 : 2) + s.fullAttn * 2 * kv * 2 * w.ctx : 0
  const bytes = weights + 2 * (n * io + logits * (h + s.vocab)) + (decode ? n * perSeq : 0)
  return { flops, bytes, intensity: flops / bytes }
}

export function ditTokens(s: DitShape, w: number, h: number, frames: number) {
  const area = Math.ceil(w / s.spatial) * Math.ceil(h / s.spatial)
  if (s.kind === 'image') return area
  const f = Math.max(1, frames)
  const latent = s.latentFrames
    ? s.latentFrames(f)
    : s.temporal
      ? Math.ceil((1 + Math.floor((f - 1) / s.temporal.vae)) / s.temporal.patch)
      : 1
  return area * latent + (s.audio ? Math.ceil((s.audio.perSecond * f) / s.audio.fps) : 0)
}

function ditStep(s: DitShape, w: WorkloadInput): WorkloadResult {
  const T = ditTokens(s, w.w, w.h, w.frames)
  const S = s.textTokens
  const h = s.hidden
  const a = s.attn ?? h
  const f = s.ffn
  const tq = s.joint ? T + S : T
  const ffnMacs = (s.gated ? 3 : 2) * h * f
  const ffnIo = h + (s.gated ? 2 : 1) * f + f + h
  // per block: qkv and output projections, FFN, attention (QK and PV)
  let macs = tq * (4 * h * a + ffnMacs) + 2 * tq * tq * a
  let io = tq * (h + 3 * a + a + h + ffnIo) + tq * 4 * a
  if (!s.joint) {
    const d = s.textDim ?? h
    macs += T * 2 * h * a + S * 2 * d * a + 2 * T * S * a
    io += T * (h + a + a + h) + S * (d + 2 * a) + T * 2 * a + S * 2 * a
  }
  const batch = Math.max(1, w.n) * (s.cfg ? 2 : 1)
  const flops = batch * s.blocks * 2 * macs
  const bytes = s.params * BYTES[w.quant] + batch * s.blocks * io * 2
  return { flops, bytes, intensity: flops / bytes, tokens: T }
}

export function workloadIntensity(w: WorkloadInput): WorkloadResult {
  const s = shape(w.model)
  return s.kind === 'llm' ? llmStep(s, w) : ditStep(s, w)
}

export const DEFAULT_WORKLOAD: WorkloadInput = { model: 'q35-9b', quant: 'w4', phase: 'decode', n: 20, ctx: 500, state: 'fp32', w: 1024, h: 1024, frames: 1 }

/** the inputs a newly picked model starts from: its native size, one generation, or the LLM defaults */
export function modelDefaults(id: ModelId, cur: WorkloadInput): Partial<WorkloadInput> {
  const s = shape(id)
  if (s.kind === 'llm') return cur.model in SHAPES && modelKind(cur.model) === 'llm' ? {} : { phase: 'decode', n: 20 }
  return { n: 1, w: s.res[0], h: s.res[1], frames: s.frames ?? 1 }
}

/** output sizes offered per kind; a model's own native size is added if it is not among them */
const RES: Record<'image' | 'video', [number, number][]> = {
  image: [
    [1024, 1024],
    [1328, 1328],
    [2048, 2048],
    [1920, 1080],
    [2560, 1440],
  ],
  video: [
    [832, 480],
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ],
}

export function resOptions(id: ModelId): [number, number][] {
  const s = shape(id)
  if (s.kind === 'llm') return []
  const list = RES[s.kind]
  return list.some(([x, y]) => x === s.res[0] && y === s.res[1]) ? list : [s.res, ...list]
}

/* compact hash form — language models: key.quant.phase.n.ctx.state; image and video models: key.quant.g.n.WxH.frames */
export function encodeWorkload(w: WorkloadInput) {
  if (modelKind(w.model) === 'llm') return [SHAPES[w.model].key, w.quant, w.phase === 'decode' ? 'd' : 'p', w.n, w.ctx, w.state].join('.')
  return [SHAPES[w.model].key, w.quant, 'g', w.n, `${w.w}x${w.h}`, w.frames].join('.')
}

export function decodeWorkload(s: string): WorkloadInput | null {
  const [m, q, ph, n, a, b] = s.split('.')
  const model = MODEL_IDS.find((id) => SHAPES[id].key === m)
  if (!model || !(q in BYTES)) return null
  const nn = Number(n)
  if (!Number.isFinite(nn)) return null
  const base = { ...DEFAULT_WORKLOAD, model, quant: q as WeightQuant }
  if (modelKind(model) === 'llm') {
    const cc = Number(a)
    if ((ph !== 'd' && ph !== 'p') || (b !== 'fp32' && b !== 'bf16') || !Number.isFinite(cc)) return null
    return { ...base, phase: ph === 'd' ? 'decode' : 'prefill', n: clampN(nn), ctx: clampCtx(cc), state: b }
  }
  const [x, y] = (a ?? '').split('x').map(Number)
  const fr = Number(b)
  if (ph !== 'g' || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(fr)) return null
  return { ...base, n: clampBatch(nn), w: clampPx(x), h: clampPx(y), frames: modelKind(model) === 'video' ? clampFrames(fr) : 1 }
}

export const clampN = (v: number) => Math.min(100000, Math.max(1, Math.round(v)))
export const clampCtx = (v: number) => Math.min(262144, Math.max(1, Math.round(v)))
export const clampBatch = (v: number) => Math.min(64, Math.max(1, Math.round(v)))
export const clampFrames = (v: number) => Math.min(1000, Math.max(1, Math.round(v)))
const clampPx = (v: number) => Math.min(8192, Math.max(64, Math.round(v)))
