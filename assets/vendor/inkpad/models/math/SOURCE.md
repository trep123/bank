# TeXlet 公式识别模型

本目录包含 [aloudreader/texlet](https://huggingface.co/aloudreader/texlet/tree/d4585c397c478745e06eb48be234ee320a8327a8) 的 int8 ONNX 版本，版权归 The TeXlet authors (2026) 所有。权重依照 [GNU AGPL-3.0-only](./LICENSE) 分发，原始归属及衍生来源见 [NOTICE](./NOTICE)。[上游代码地址](https://github.com/vacuum-in/texlet) 由模型作者提供。

从该修订的 onnx/int8/ 原样下载全部六个文件及仓库根目录的 LICENSE、NOTICE、SHA256SUMS。文件均使用上游 SHA256SUMS 验证。未打包 PyTorch 版模型。

应用内以 WebAssembly 在本地运行，每次输入一个手写公式，在 384×384 黑底居中的灰度图上识别，用缓存的注意力状态逐词解码。为避免异常笔迹导致过长等待，前端对单次结果限制为 255 个词元。复杂公式、潦草笔迹、混排文字及生僻命令可能出现错误，需要人工校对。
