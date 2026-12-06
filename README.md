# 算力图谱 · AI Compute Atlas

English | [简体中文](README.zh-CN.md)

**Live:** https://alikon-art.github.io/ai-compute-atlas/

![AI Compute Atlas: a 3D bar field of peak throughput by precision, with the Radeon RX 9070 XT detail panel open](docs/screenshot-en.webp)

An interactive 3D map of the theoretical AI throughput of GPUs, iGPUs and SoCs from NVIDIA, AMD, Intel and Apple, at every precision: FP32, TF32, BF16, FP16, FP8, INT8, FP6, FP4 and INT4.

Select brands, product lines and generations, then drag the scene to compare:

- **Peak:** dense TFLOPS / TOPS.
- **Speed-up:** each precision relative to the same chip's FP16 rate.
- **Efficiency:** GFLOPS per rated watt.
- **Ridge point:** peak ÷ memory bandwidth, the arithmetic intensity at which a workload stops being bandwidth-bound.

Each bar shows how a precision runs:

- **Solid:** matrix units.
- **Hatched:** vector units only.
- **✕ on the floor:** the precision is not supported.
- **Dotted outline on the floor:** the vendor hasn't published the rate.

The *spec-sheet* toggle overlays the marketing figure (FP16 accumulate, 2:4 sparsity) as a ghost bar above the dense value.

Every view is a URL, so a comparison can be shared by copying the link.

## Conventions

| | |
|---|---|
| Sparsity | Dense peaks. 2:4 sparse figures appear only in the spec-sheet overlay. |
| Accumulate | FP16, BF16 and FP8 at FP32 accumulate; INT8 and INT4 at INT32. GeForce runs FP32 accumulate at half rate, so its spec-sheet FP16 figure is 4× the dense value here: 2× for FP16 accumulate and 2× for sparsity. |
| Speed-up | Peak ÷ the same chip's FP16 (FP32-accumulate) peak. |
| Power | Rated TGP / TBP / TDP, not measured. |
| iGPU / SoC bandwidth | A typical memory configuration; real systems vary. |

Theoretical peak is not inference speed. The software stack, kernels and memory bandwidth usually set the real ceiling.

## Data

Each vendor's hardware is in its own file: `data/nvidia.json`, `data/amd.json`, `data/intel.json` and `data/apple.json`.

Every product carries:

- its source links;
- a confidence level:
  - `official`: copied from the vendor's own tables;
  - `derived`: computed as per-unit rate × units × clock and checked against a published figure;
  - `measured`;
  - `estimate`.
- a short note on anything unusual.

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
