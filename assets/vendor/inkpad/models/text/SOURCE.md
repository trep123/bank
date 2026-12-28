# PP-OCRv5_mobile_rec

模型由 PaddleOCR 团队提供，来自 [PaddlePaddle 官方 ONNX 仓库](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx/tree/ed152b8b495f84de93cda5709d768548a9127622)，按 [Apache 2.0 许可证](./LICENSE.txt) 分发。

- `inference.onnx` 是该版本的原始模型，未改动。SHA-256 `da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092`。
- `dict.json` 由同一版本的 `inference.yml` 转换而来，仅保留 `PostProcess.character_dict` 数组，保留原始顺序及全部 18,383 个条目。识别时在开头加 CTC 空白标记，在末尾加半角空格。
