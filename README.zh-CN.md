# 算力图谱 · AI Compute Atlas

[English](README.md) | 简体中文

**在线访问：** https://alikon-art.github.io/ai-compute-atlas/

![算力图谱：按精度排列的 3D 峰值算力柱状图，右侧打开了 Radeon RX 9070 XT 的详情面板](docs/screenshot-zh.webp)

可拖拽的 3D 图谱，对比 NVIDIA、AMD、Intel、Apple 各代独显、核显和 SoC，以及国产 GPU 和其他厂商的 AI 加速卡在每种精度下的理论 AI 算力，覆盖 FP32、TF32、BF16、FP16、FP8、INT8、FP6、FP4 和 INT4。

勾选品牌、产品线和代际，再拖动场景对比四个指标：

- **峰值算力**：稠密 TFLOPS / TOPS。
- **加速倍数**：各精度相对同一芯片 FP16 速率的倍数。
- **能效**：每标称瓦特的 GFLOPS。
- **屋脊点**：峰值 ÷ 内存带宽。负载的计算密度低于它时，瓶颈在带宽。

柱子的样式表示这个精度怎么跑：

- **实心**：矩阵单元。
- **斜纹**：只有向量单元。
- **地面打 ✕**：不支持这个精度。
- **地面虚线框**：厂商没有公开速率。

打开**宣传口径**，会在稠密值上方叠一层半透明柱，显示厂商宣传值（FP16 累加、2:4 稀疏）。

打开 **GeForce 解锁**，GeForce 卡按芯片的全速显示。零售驱动给不到的那一截，画成亮线上方的暗色段。

**屋脊点**视图带一个负载强度计算器：选好模型、权重格式和批量，算出一步推理每读写 1 字节做多少次运算（FLOP/Byte），在 BF16、FP16 两行上画成一个平面。柱子高过平面，这张卡跑这个负载卡在带宽；低于平面，卡在算力。可选的模型：

- **语言模型**：Qwen3.5-9B、27B、35B-A3B，分生成和预填充。
- **图片模型**：MOSS-Image、FLUX.2 [dev]、FLUX.2 [klein] 4B、Qwen-Image-2.1、Z-Image-Turbo。
- **视频模型**：MiniMax H3、Wan2.2 A14B、Wan2.2 TI2V-5B、HunyuanVideo-1.5、LTX-2。

图片和视频模型一步要处理几千到十几万个 token，强度远高于所有芯片的屋脊点，瓶颈都在算力。

每个视图都对应一个链接，复制链接就能分享同样的对比。

## 口径

### 每一行算的是什么

| 精度 | 乘法 | 累加 | 说明 |
|---|---|---|---|
| FP32 | FP32 × FP32 | FP32 | 向量单元上的普通 FP32 FMA |
| TF32 | TF32 × TF32 | FP32 | 输入是 FP32，尾数截为 10 位 |
| BF16 | BF16 × BF16 | FP32 | |
| FP16 | FP16 × FP16 | FP32 | 加速倍数的 1× 基准 |
| FP8 | FP8 × FP8 | FP32 | E4M3 / E5M2 |
| INT8 | INT8 × INT8 | INT32 | |
| FP6 | FP6 × FP6 | FP32 | E2M3 / E3M2 |
| FP4 | FP4 × FP4 | FP32 | E2M1，含 NVFP4 / MXFP4 块缩放 |
| INT4 | INT4 × INT4 | INT32 | |

除 FP32 外都是矩阵单元的速率。芯片没有对应的矩阵单元、只能在向量单元上跑时，柱子画斜纹。

### 其他约定

| | |
|---|---|
| 稀疏 | 一律按稠密峰值。2:4 稀疏数字只在宣传口径叠加层里出现。 |
| GeForce 解锁 | GeForce 在 FP32 累加下把 TF32、BF16、FP16、FP8 砍到半速。开关把这几行翻倍，换算成同一芯片在 RTX PRO 卡上的速率。INT8、INT4、FP4 没有被砍，所以保持不变。解锁值是理论数字，零售驱动给不到。 |
| FP16 累加 | 可选的提速手段，不是默认做法。主流推理库默认用 FP32 累加，FP16 累加要内核主动打开，用精度换速度。GeForce 用 FP16 累加能快一倍，所以厂商宣传值用的是它。 |
| 宣传口径 | 叠加层显示厂商宣传值：FP16、FP8 取 FP16 累加速率，支持 2:4 稀疏的精度再 ×2。所以 GeForce 宣传的 FP16 数字是这里稠密值的 4 倍：FP16 累加 2 倍，稀疏再 2 倍。 |
| 加速倍数 | 峰值 ÷ 同一芯片 FP16（FP32 累加）峰值。GeForce 的分母是半速，所以它的 FP32 显示 0.5×；RX 9070 XT、RTX PRO 6000 这类 FP32 累加全速的芯片显示 0.25×。 |
| 功耗 | 标称 TGP / TBP / TDP，不是实测。 |
| 核显 / SoC 带宽 | 取典型内存配置，实际随整机而变。 |
| 国产 / 其他厂商 | 多数厂商只公布少数几种精度，没公布的画地面虚线框。昇腾按 Cube 单元的速率记，与其他厂商只算矩阵单元的口径一致；华为的标称值另含 Vector 单元，写在备注里。FP32 一行只记向量单元：只公布了矩阵单元 FP32 的型号，这一格记为未公开，数值写在备注里。分不清是稠密还是稀疏的宣传数字按原值记录，可信度标为 `estimate`。没有官方算力、第三方说法又互相矛盾的型号暂不收录。 |
| 负载强度 | 结构取自各模型 Hugging Face 上的 config。权重每步读一次，与批量无关；每个矩阵乘法读入、写出 BF16 激活各一次；注意力按 flash attention 读 Q、K、V、写输出各一次。图片、视频模型只算扩散 Transformer 的一步去噪，文本编码器和 VAE 不计；用 CFG 的模型把正、负两路合成一批。 |

理论峰值不等于推理速度。真正的上限通常由软件栈、内核实现和内存带宽决定。

## 数据

每个厂商一个文件：`data/nvidia.json`、`data/amd.json`、`data/intel.json`、`data/apple.json`。国产厂商合在 `data/china.json`，其他厂商合在 `data/others.json`，两个文件都以公司作为产品线。

每款产品都带有：

- 来源链接；
- 可信度：
  - `official`：直接取自厂商自己的规格表；
  - `derived`：按单元速率 × 单元数 × 频率推算，并与公开数字核对过；
  - `measured`：实测；
  - `estimate`：估算。
- 一句说明特殊情况的备注；
- GeForce 卡另有 `fp32acc_halved`：FP32 累加下被砍半的行，解锁开关把它们翻倍。

厂商没公开的速率标成 `unknown`，不去猜。

`npm run data` 会校验这些文件，构建时也会自动运行。

数据反映 `data/meta.json` 里 `asOf` 日期之前的公开信息。欢迎附上来源提交更正。

## 开发

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

构建产物是 `dist/` 里的静态站点。它使用相对路径，可以部署在任意子路径下。

技术栈：Vite、React 19、TypeScript、three.js（@react-three/fiber 与 drei）、postprocessing、zustand。

整片柱子是一个实例化网格加自定义着色器。切换产品、指标或精度时，柱子会在原位过渡动画。

## 许可证

代码和数据都采用 MIT 许可证，见 [LICENSE](LICENSE)。贡献方式见 [CONTRIBUTING.md](CONTRIBUTING.md)。
