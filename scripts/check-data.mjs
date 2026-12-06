// Validates data/*.json against the dataset rules. Run: npm run data
import { readFileSync } from 'node:fs'

const KEYS = ['fp32', 'tf32', 'bf16', 'fp16', 'fp16_acc16', 'fp8', 'fp8_acc16', 'int8', 'fp6', 'fp4', 'int4']
const STATUS = ['native', 'vector', 'unsupported', 'unknown']
const CONF = ['official', 'derived', 'measured', 'estimate']
const KIND = ['dGPU', 'iGPU', 'SoC', 'Accelerator']
const VENDORS = ['nvidia', 'amd', 'intel', 'apple']

const errors = []
const warn = []
const ids = new Set()
let count = 0

for (const v of VENDORS) {
  const file = new URL(`../data/${v}.json`, import.meta.url)
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const arch = new Set(data.architectures.map((a) => a.id))
  for (const p of data.products) {
    count++
    const where = `${v}/${p.id}`
    if (ids.has(p.id)) errors.push(`${where}: duplicate id`)
    ids.add(p.id)
    if (!arch.has(p.arch)) errors.push(`${where}: unknown arch ${p.arch}`)
    if (typeof p.short !== 'string' || !p.short || p.short.length > 16) errors.push(`${where}: short name missing or longer than 16`)
    if (!KIND.includes(p.kind)) errors.push(`${where}: bad kind ${p.kind}`)
    if (!CONF.includes(p.confidence)) errors.push(`${where}: bad confidence ${p.confidence}`)
    if (!Array.isArray(p.sources) || p.sources.length === 0) errors.push(`${where}: no sources`)
    for (const s of p.sources ?? []) if (!/^https?:\/\//.test(s.url)) errors.push(`${where}: bad source url ${s.url}`)
    for (const k of KEYS) {
      const pk = p.peaks?.[k]
      if (!pk) {
        errors.push(`${where}: missing peak ${k}`)
        continue
      }
      if (!STATUS.includes(pk.s)) errors.push(`${where}: ${k} bad status ${pk.s}`)
      if ((pk.s === 'native' || pk.s === 'vector') && !(typeof pk.v === 'number' && pk.v > 0))
        errors.push(`${where}: ${k} is ${pk.s} but has no value`)
      if ((pk.s === 'unsupported' || pk.s === 'unknown') && pk.v != null) warn.push(`${where}: ${k} is ${pk.s} but has value ${pk.v}`)
    }
    const f16 = p.peaks?.fp16?.v
    const f16a = p.peaks?.fp16_acc16?.v
    if (f16 && f16a && f16a < f16) errors.push(`${where}: fp16_acc16 < fp16`)
    const f8 = p.peaks?.fp8?.v
    const f8a = p.peaks?.fp8_acc16?.v
    if (f8 && f8a && f8a < f8) errors.push(`${where}: fp8_acc16 < fp8`)
    for (const k of p.sparsity_2x ?? []) if (!KEYS.includes(k)) errors.push(`${where}: bad sparsity key ${k}`)
    if (p.memory?.bandwidth_gbs == null) warn.push(`${where}: no bandwidth`)
  }
}

const meta = JSON.parse(readFileSync(new URL('../data/meta.json', import.meta.url), 'utf8'))
for (const id of meta.defaultSelection) if (!ids.has(id)) errors.push(`meta.defaultSelection: unknown id ${id}`)

for (const w of warn) console.warn('warn ', w)
if (errors.length) {
  for (const e of errors) console.error('error', e)
  process.exit(1)
}
console.log(`data ok: ${count} products`)
