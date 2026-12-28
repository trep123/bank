# 手写输入板（inkpad）

由「墨识 InkMath」源码改造而来，接入知序题库作答流程：

- `src/ink.js` 画板（Canvas + Pointer Events，按墨迹裁切）、`src/math.js` 公式识别（TeXlet int8 → LaTeX）、`src/text.js` 文字识别（PP-OCRv5 mobile rec）：沿用原项目。
- `src/worker.js`：识别线程。模型不再内嵌进 HTML，而是首次使用时从 `assets/vendor/inkpad/` 按需下载（带进度），并写入 Cache Storage，之后离线可用。
- `src/pad.js`：题库风格的手写板弹窗（公式/文字切换、画笔/整笔橡皮、撤销重做、自动识别、识别结果可编辑并实时预览、插入并继续）。

构建（只有改动 `src/` 时才需要）：

```bash
cd tools/inkpad && npm ci && npm run build
# 输出 assets/js/inkpad.js 与 assets/vendor/inkpad/ink-worker.js、ort-wasm-simd-threaded.wasm
```

模型与许可：`assets/vendor/inkpad/models/math`（TeXlet，权重 AGPL-3.0-only，见目录内 LICENSE / NOTICE / SOURCE.md）、`models/text`（PP-OCRv5，Apache-2.0）、ONNX Runtime Web（MIT）、KaTeX（MIT，`assets/vendor/katex/LICENSE`）。对外分发请保留这些许可文件。
