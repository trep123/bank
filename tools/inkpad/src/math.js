// TeXlet (int8), one tightly cropped expression per call.
// Model source, license and tensor metadata live in public/models/math.
let model

async function load(ort, baseUrl) {
  // The standalone page passes Uint8Arrays. A local HTTP server can
  // alternatively serve the same files directly for development and tests.
  const local = file => typeof baseUrl === 'string' ? new URL(file, baseUrl).href : baseUrl[file]
  const dictionary = local('tokenizer_meta.json')
  const { vocab } = typeof dictionary === 'string'
    ? await (await fetch(dictionary)).json()
    : JSON.parse(new TextDecoder().decode(dictionary))
  const options = { executionProviders: ['wasm'] }
  const encoder = await ort.InferenceSession.create(local('encoder.onnx'), options)
  try {
    const decoder = await ort.InferenceSession.create(local('decoder.onnx'), options)
    return { encoder, decoder, vocab }
  } catch (error) {
    await encoder.release()
    throw error
  }
}

// Crop the white drawing margin. UniMERNet uses *black* letterbox pixels
// and normalizes the grayscale values only after resizing the expression.
function pixels(ort, image) {
  const { width, height, data } = image
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4] >= 200) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < left) throw new Error('请先在画板上写一个公式。')

  const size = 384
  const w = right - left + 1
  const h = bottom - top + 1
  const scale = size / Math.max(w, h)
  const dw = Math.max(1, Math.round(w * scale))
  const dh = Math.max(1, Math.round(h * scale))
  const original = new OffscreenCanvas(w, h)
  original.getContext('2d').putImageData(image, -left, -top)
  const ctx = new OffscreenCanvas(size, size).getContext('2d', { alpha: false })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(original, Math.floor((size - dw) / 2), Math.floor((size - dh) / 2), dw, dh)
  const rgba = ctx.getImageData(0, 0, size, size).data
  const result = new Float32Array(size * size)
  for (let i = 0; i < result.length; i++) result[i] = (rgba[i * 4] / 255 - 0.7931) / 0.1738
  return new ort.Tensor('float32', result, [1, 1, size, size])
}

function format(tokens) {
  // Preserve delimiters between control words and letters, e.g. "\sin x".
  return tokens.map((token, i) =>
    /^\\[a-zA-Z]+$/.test(token) && /^[a-zA-Z]/.test(tokens[i + 1] || '') ? token + ' ' : token
  ).join('').replace(/(\\(?:i{1,3}|o)nt)\\limits(?=[_^])/g, '$1')
}

const states = ['k_0', 'v_0', 'k_1', 'v_1']

export async function recognizeMath(ort, image, baseUrl) {
  const input = pixels(ort, image)
  model ??= load(ort, baseUrl).catch(error => {
    model = undefined
    throw error
  })
  const { encoder, decoder, vocab } = await model
  const feeds = await encoder.run({ pixel_values: input })
  for (const state of states) {
    feeds['past_' + state] = new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 24])
  }
  const tokens = []
  let tokenId = 0 // BOS
  // Limit generation time for ambiguous marks that lead to decoder loops.
  while (tokens.length < 256) {
    feeds.input_ids = new ort.Tensor('int64', BigInt64Array.of(BigInt(tokenId)), [1, 1])
    const output = await decoder.run(feeds)
    const logits = output.logits.data
    tokenId = 0
    for (let i = 1; i < logits.length; i++) {
      if (logits[i] > logits[tokenId]) tokenId = i
    }
    if (tokenId === 2 && tokens.length) return format(tokens)
    if (tokenId < 4) throw new Error('没有识别出完整公式，请将符号写得更清楚。')
    tokens.push(vocab[tokenId])
    for (const state of states) feeds['past_' + state] = output['present_' + state]
  }
  throw new Error('公式过长或结构不清，请分成较短的公式再试。')
}
