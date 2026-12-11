# 算力图谱 · AI Compute Atlas

English | [简体中文](README.zh-CN.md)

**Live:** https://alikon-art.github.io/ai-compute-atlas/

![AI Compute Atlas: a 3D bar field of peak throughput by precision, with the Radeon RX 9070 XT detail panel open](docs/screenshot-en.webp)

An interactive 3D map of the theoretical AI throughput of GPUs, iGPUs and SoCs from NVIDIA, AMD, Intel and Apple, plus Chinese GPUs and accelerator cards from other vendors, at every precision: FP32, TF32, BF16, FP16, FP8, INT8, FP6, FP4 and INT4.

A left drag turns the scene around the point you press. Select brands, product lines and generations to compare five metrics:

- **Peak:** dense TFLOPS / TOPS.
- **Speed-up:** each precision relative to the same chip's FP16 rate.
- **Efficiency:** GFLOPS per rated watt.
- **Ridge point:** peak ÷ memory bandwidth, the arithmetic intensity at which a workload stops being bandwidth-bound.
- **Bandwidth:** peak memory bandwidth, one bar per chip.

Each bar shows how a precision runs:

- **Solid:** matrix units.
- **Hatched:** vector units only.
- **✕ on the floor:** the precision is not supported.
- **Dotted outline on the floor:** the vendor hasn't published the rate.

The *spec-sheet* toggle overlays the marketing figure (FP16 accumulate, 2:4 sparsity) as a ghost bar above the dense value.

The *Unlock GeForce* toggle shows GeForce cards at the full rate of their silicon. The part a retail driver doesn't deliver is drawn as a dim segment above a bright seam.

The **ridge point** view has a workload intensity calculator. Pick a model, a weight format and a batch, and it works out the FLOPs per byte of memory traffic of one inference step, drawn as a plane over the BF16 and FP16 rows. A bar above the plane means that chip is bandwidth-bound on this workload; below it, compute-bound. The models:

- **Language:** Qwen3.5-9B, 27B and 35B-A3B, for decode and prefill.
- **Image:** MOSS-Image, FLUX.2 [dev], FLUX.2 [klein] 4B, Qwen-Image-2.1 and Z-Image-Turbo.
- **Video:** MiniMax H3, Wan2.2 A14B, Wan2.2 TI2V-5B, HunyuanVideo-1.5 and LTX-2.

An image or video step runs thousands to over a hundred thousand tokens, so its intensity sits far above every chip's ridge point: these models are compute-bound.

Every view is a URL, so a comparison can be shared by copying the link.

## Conventions

### What each row computes

| Precision | Multiply | Accumulate | Note |
|---|---|---|---|
| FP32 | FP32 × FP32 | FP32 | Plain FP32 FMA on vector ALUs |
| TF32 | TF32 × TF32 | FP32 | FP32 inputs cut to a 10-bit mantissa |
| BF16 | BF16 × BF16 | FP32 | |
| FP16 | FP16 × FP16 | FP32 | The 1× speed-up baseline |
| FP8 | FP8 × FP8 | FP32 | E4M3 / E5M2 |
| INT8 | INT8 × INT8 | INT32 | |
| FP6 | FP6 × FP6 | FP32 | E2M3 / E3M2 |
| FP4 | FP4 × FP4 | FP32 | E2M1, including NVFP4 / MXFP4 block scaling |
| INT4 | INT4 × INT4 | INT32 | |

Every row except FP32 is a matrix-unit rate. When a chip has no matrix unit for a precision and runs it on vector ALUs, its bar is hatched.

### Other conventions

| | |
|---|---|
| Sparsity | Dense peaks. 2:4 sparse figures appear only in the spec-sheet overlay. |
| Unlock GeForce | GeForce runs TF32, BF16, FP16 and FP8 at half rate with FP32 accumulate. The toggle doubles those rows, to the rate the same silicon reaches on RTX PRO cards. INT8, INT4 and FP4 are not halved, so they stay the same. Unlocked figures are theoretical: retail drivers don't deliver them. |
| FP16 accumulate | An opt-in speed-up, not the default. Mainstream inference libraries accumulate in FP32; a kernel has to turn FP16 accumulate on, trading precision for speed. GeForce runs twice as fast with it, which is why vendor figures use it. |
| Spec sheet | The overlay shows the vendor's figure: FP16 and FP8 at FP16 accumulate, and ×2 wherever 2:4 sparsity is supported. So GeForce's spec-sheet FP16 figure is 4× the dense value here: 2× for FP16 accumulate and 2× for sparsity. |
| Speed-up | Peak ÷ the same chip's FP16 (FP32-accumulate) peak. GeForce's baseline runs at half rate, so its FP32 reads 0.5×; chips with full-rate FP32 accumulate, such as the RX 9070 XT and RTX PRO 6000, read 0.25×. |
| Power | Rated TGP / TBP / TDP, not measured. |
| iGPU / SoC bandwidth | A typical memory configuration; real systems vary. |
| China / Others | Most of these vendors publish only a few precisions; the rest show as a dotted outline. Ascend counts the Cube units only, like every other vendor's matrix-unit rate; Huawei's headline figures add the Vector units and are quoted in the notes. The FP32 row counts vector units only: where a vendor publishes only a matrix-unit FP32 rate, that cell shows as unpublished and the figure goes in the notes. A marketing figure that may be sparse is kept as published and marked `estimate`. Products with no official figures and conflicting third-party ones are left out for now. |
| Workload intensity | Shapes come from each model's config on Hugging Face. Weights are read once per step, whatever the batch. Every matrix multiply reads its BF16 input and writes its BF16 output once; attention reads Q, K and V and writes its output once (flash attention). Image and video models count one denoising step of the diffusion transformer, without the text encoder or VAE; models that use CFG run both passes as one batch. |

Theoretical peak is not inference speed. The software stack, kernels and memory bandwidth usually set the real ceiling.

## Data

Each vendor's hardware is in its own file: `data/nvidia.json`, `data/amd.json`, `data/intel.json` and `data/apple.json`. Chinese vendors share `data/china.json` and other vendors share `data/others.json`; in both, the company is the product line.

Every product carries:

- its source links;
- a confidence level:
  - `official`: copied from the vendor's own tables;
  - `derived`: computed as per-unit rate × units × clock and checked against a published figure;
  - `measured`;
  - `estimate`.
- a short note on anything unusual;
- for GeForce cards, `fp32acc_halved`: the rows the card runs at half rate with FP32 accumulate, which the unlock toggle doubles.

Undisclosed rates stay `unknown` rather than guessed.

`npm run data` validates the files. The build runs it too.

The dataset reflects public information as of the `asOf` date in `data/meta.json`. Corrections with a source are welcome.

## Development

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

The build is a static site in `dist/`. It uses relative paths, so it can be served from any sub-path.

The stack is Vite, React 19, TypeScript, three.js with @react-three/fiber and drei, postprocessing and zustand.

The bar field is one instanced mesh with a custom shader. Selection, metric and precision changes animate in place.

## License

MIT, for both the code and the dataset. See [LICENSE](LICENSE). Contributions are covered in [CONTRIBUTING.md](CONTRIBUTING.md).
