// PP-OCRv5_mobile_rec consumes one horizontal line in BGR format.
const height = 48
let loading

async function loadModel(ort, baseUrl) {
  let model, dictionary
  if (typeof baseUrl === 'string') {
    const response = await fetch(new URL('dict.json', baseUrl).href)
    if (!response.ok) throw new Error('无法读取本地文字字典')
    dictionary = await response.json()
    model = new URL('inference.onnx', baseUrl).href
  } else {
    dictionary = JSON.parse(new TextDecoder().decode(baseUrl['dict.json']))
    model = baseUrl['inference.onnx']
  }
  const characters = ['', ...dictionary, ' ']
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ['wasm'],
    logSeverityLevel: 3,
  })
  return { session, characters }
}

function lineTensor(ort, image, margin) {
  const source = new OffscreenCanvas(image.width, image.height)
  source.getContext('2d').putImageData(image, 0, 0)
  const lineHeight = height - margin * 2
  const lineWidth = Math.min(3192, Math.ceil(image.width * lineHeight / image.height))
  const width = Math.max(320, Math.ceil((lineWidth + 8) / 8) * 8)
  const canvas = new OffscreenCanvas(lineWidth + 8, height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 4, margin, lineWidth, lineHeight)
  const { data } = ctx.getImageData(0, 0, canvas.width, height)

  // Right-padding must be zero in normalized space, not white.
  const plane = width * height
  const pixels = new Float32Array(3 * plane)
  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < canvas.width; x++, p += 4) {
      const i = y * width + x
      pixels[i] = data[p + 2] / 127.5 - 1
      pixels[i + plane] = data[p + 1] / 127.5 - 1
      pixels[i + plane * 2] = data[p] / 127.5 - 1
    }
  }
  return new ort.Tensor('float32', pixels, [1, 3, height, width])
}

// CTC greedy decoding. A blank between two identical characters keeps both.
function decode({ data, dims }, characters) {
  const [, steps, size] = dims
  if (characters.length !== size) throw new Error('文字模型与字典不匹配')
  let last = 0
  let text = ''
  let sum = 0
  let count = 0
  for (let t = 0; t < steps; t++) {
    const row = t * size
    let best = 0
    for (let j = 1; j < size; j++) {
      if (data[row + j] > data[row + best]) best = j
    }
    if (best && best !== last) {
      text += characters[best]
      sum += data[row + best]
      count++
    }
    last = best
  }
  return { text: text.trim(), score: count ? sum / count : 0 }
}

export async function recognizeText(ort, image, baseUrl) {
  loading ??= loadModel(ort, baseUrl).catch(error => {
    loading = undefined
    throw error
  })
  const { session, characters } = await loading
  async function predict(margin) {
    const input = lineTensor(ort, image, margin)
    const result = await session.run({ [session.inputNames[0]]: input })
    return decode(result[session.outputNames[0]], characters)
  }
  let best = await predict(2)
  if (best.score < 0.9) {
    const alternate = await predict(5)
    if (alternate.score > best.score) best = alternate
  }
  return best.text
}
