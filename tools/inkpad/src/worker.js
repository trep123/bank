// 手写识别工作线程：按需下载模型（带进度、Cache Storage 持久缓存），ONNX Runtime Web 单线程 WASM 推理
import * as ort from 'onnxruntime-web/wasm'
import { recognizeMath } from './math.js'
import { recognizeText } from './text.js'

ort.env.wasm.numThreads = 1
ort.env.wasm.proxy = false
ort.env.logLevel = 'error'

const CACHE = 'zhixu-inkpad-v1'
const FILES = {
  shared: ['ort-wasm-simd-threaded.wasm'],
  math: ['models/math/encoder.onnx', 'models/math/decoder.onnx', 'models/math/tokenizer_meta.json'],
  text: ['models/text/inference.onnx', 'models/text/dict.json'],
}
// 近似体积，用于在拿不到 Content-Length 时估算进度
const SIZE = {
  'ort-wasm-simd-threaded.wasm': 12361745,
  'models/math/encoder.onnx': 16040718, 'models/math/decoder.onnx': 5520873, 'models/math/tokenizer_meta.json': 8641,
  'models/text/inference.onnx': 16534782, 'models/text/dict.json': 110781,
}
let base = ''
const ready = {} // group -> Promise<{name: Uint8Array}>

async function openCache() {
  try { return self.caches ? await caches.open(CACHE) : null } catch { return null }
}

// 进度：report(name, 已下载字节)
async function fetchAll(group, report) {
  const cache = await openCache()
  const names = FILES[group]
  const got = Object.fromEntries(names.map(n => [n, 0]))
  const tick = () => names.forEach(n => report(n, got[n]))
  const out = {}
  await Promise.all(names.map(async name => {
    const url = new URL(name, base).href
    let res = cache && await cache.match(url).catch(() => null)
    const fromCache = !!res
    if (!res) {
      res = await fetch(url)
      if (!res.ok) throw new Error(`无法下载识别模型（${res.status}）`)
    }
    const chunks = []
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      got[name] = Math.min(SIZE[name], got[name] + value.length)
      tick()
    }
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer())
    got[name] = SIZE[name]
    tick()
    if (cache && !fromCache) cache.put(url, new Response(bytes.slice())).catch(() => {})
    out[name.split('/').pop()] = bytes
  }))
  return out
}

function load(group, report) {
  ready[group] ??= fetchAll(group, report).catch(err => { delete ready[group]; throw err })
  return ready[group]
}

let initialized = false
const done = {}
self.onmessage = async ({ data }) => {
  const { id, type } = data
  const post = (msg) => self.postMessage({ id, ...msg })
  try {
    if (type === 'init') { base = data.base; return post({ result: true }) }
    const mode = data.mode === 'math' ? 'math' : 'text'
    const need = [...(initialized ? [] : FILES.shared), ...(done[mode] ? [] : FILES[mode])]
    const total = need.reduce((s, n) => s + SIZE[n], 0)
    const seen = {}
    let last = 0
    const report = (name, bytes) => {
      seen[name] = bytes
      const now = Date.now()
      if (now - last < 120 && bytes < SIZE[name]) return
      last = now
      post({ progress: { loaded: Object.values(seen).reduce((a, b) => a + b, 0), total } })
    }
    if (!initialized) {
      const shared = await load('shared', report)
      ort.env.wasm.wasmBinary = shared['ort-wasm-simd-threaded.wasm']
      initialized = true
    }
    const files = await load(mode, report)
    done[mode] = true
    if (type === 'preload') return post({ result: true })
    const infer = mode === 'math' ? recognizeMath : recognizeText
    post({ result: await infer(ort, data.image, files) })
  } catch (err) {
    console.error(err)
    post({ error: String(err?.message || err) })
  }
}
