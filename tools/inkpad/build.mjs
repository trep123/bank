// 构建：tools/inkpad/src → assets/js/inkpad.js（ES 模块）+ assets/vendor/inkpad/ink-worker.js
// 用法：cd tools/inkpad && npm ci && npm run build
import { build } from 'esbuild'
import { copyFileSync, mkdirSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const out = (p) => new URL(p, root).pathname
const common = { bundle: true, minify: true, target: 'es2022', platform: 'browser', legalComments: 'inline', logLevel: 'info' }

mkdirSync(out('assets/vendor/inkpad'), { recursive: true })
await build({ ...common, entryPoints: ['src/pad.js'], format: 'esm', outfile: out('assets/js/inkpad.js') })
await build({
  ...common, entryPoints: ['src/worker.js'], format: 'iife', outfile: out('assets/vendor/inkpad/ink-worker.js'),
  define: { 'import.meta.url': 'self.location.href' },
})
copyFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', out('assets/vendor/inkpad/ort-wasm-simd-threaded.wasm'))
