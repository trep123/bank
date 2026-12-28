// 知序 · 手写输入板（公式 → LaTeX，文字 → 文本），纯前端、本机识别
import { createBoard, raster } from './ink.js'

const SVG = {
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  eraser: '<path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  clear: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  spark: '<path d="M12 3l1.9 5.8L20 10.6l-5 3.7 1.9 6-4.9-3.6-4.9 3.6 1.9-6-5-3.7 6.1-1.8z"/>',
  sigma: '<path d="M18 7V4H6l6 8-6 8h12v-3"/>',
  type: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
}
const ico = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const MB = (n) => (n / 1048576).toFixed(1)
const KIND = { math: '公式', text: '文字' }

/* ---------------- 识别工作线程（全局单例） ---------------- */
let worker = null
let seq = 0
const jobs = new Map()
let base = ''

export function configure(opts = {}) { if (opts.base) base = new URL(opts.base, location.href).href }

function getWorker() {
  if (worker) return worker
  if (!base) base = new URL('assets/vendor/inkpad/', location.href).href
  worker = new Worker(new URL('ink-worker.js', base).href)
  worker.onmessage = ({ data }) => {
    const job = jobs.get(data.id)
    if (!job) return
    if (data.progress) return job.progress?.(data.progress)
    jobs.delete(data.id)
    clearTimeout(job.timer)
    data.error ? job.reject(new Error(data.error)) : job.resolve(data.result)
  }
  worker.onerror = (e) => {
    e.preventDefault?.()
    for (const job of jobs.values()) job.reject(new Error('无法启动本机识别，请使用新版 Chrome、Edge 或 Safari。'))
    jobs.clear()
    worker?.terminate()
    worker = null
  }
  call('init', { base })
  return worker
}
function call(type, payload = {}, { progress, transfer = [], timeout = 0 } = {}) {
  const w = worker || getWorker()
  const id = ++seq
  return new Promise((resolve, reject) => {
    const job = { resolve, reject, progress }
    if (timeout) job.timer = setTimeout(() => {
      jobs.delete(id)
      worker?.terminate(); worker = null
      for (const j of jobs.values()) j.reject(new Error('识别已中断'))
      jobs.clear()
      reject(new Error('本次识别超时，请把内容写短一些再试。'))
    }, timeout)
    jobs.set(id, job)
    w.postMessage({ id, type, ...payload }, transfer)
  })
}
let queue = Promise.resolve()
function serial(fn) { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p }

/** 预先下载某个模式的模型（可选） */
export function preload(mode = 'math', progress) { return serial(() => call('preload', { mode }, { progress })) }

/* ---------------- 输入板 ---------------- */
let openPad = null

/**
 * 打开手写板
 * @param {object} o
 * @param {'math'|'text'} [o.mode]       默认模式
 * @param {boolean} [o.lockMode]          锁定模式（隐藏切换）
 * @param {string} [o.title]
 * @param {string} [o.hint]               题目提示（显示在顶部）
 * @param {boolean} [o.multi]             连续输入：显示「插入并继续」
 * @param {(el:HTMLElement, value:string, mode:string)=>void} [o.preview]  公式预览渲染（由宿主提供 KaTeX）
 * @param {(value:string, mode:string)=>void} o.onInsert
 */
export function open(o = {}) {
  if (openPad) openPad.close()
  let mode = o.mode === 'text' ? 'text' : 'math'
  const states = {} // 两种模式各自保留画板
  const results = new WeakMap() // ink -> {value}
  let timer = null, busy = false, revision = 0, auto = localStorage.getItem('zx:inkpad:auto') !== '0'
  let big = localStorage.getItem('zx:inkpad:big') === '1'

  const mask = document.createElement('div')
  mask.className = 'inkpad-mask'
  mask.innerHTML = `
    <div class="inkpad ${big ? 'big' : ''}" role="dialog" aria-modal="true" aria-label="手写输入">
      <header class="inkpad-head">
        <div class="inkpad-title"><span class="inkpad-eyebrow">HANDWRITING</span><strong>${esc(o.title || '手写作答')}</strong></div>
        <div class="inkpad-seg" role="tablist" ${o.lockMode ? 'hidden' : ''}>
          <button role="tab" data-mode="math">${ico('sigma')}<span>公式</span></button>
          <button role="tab" data-mode="text">${ico('type')}<span>文字</span></button>
        </div>
        <button class="inkpad-icon" data-act="big" title="放大画板">${ico(big ? 'shrink' : 'expand')}</button>
        <button class="inkpad-icon" data-act="close" title="关闭 (Esc)">${ico('x')}</button>
      </header>
      ${o.hint ? `<div class="inkpad-hint">${esc(o.hint)}</div>` : ''}
      <div class="inkpad-paper">
        <canvas class="inkpad-canvas" aria-label="书写区域"></canvas>
        <div class="inkpad-empty"><span></span><small>停笔约 1 秒自动识别 · 一次写一个公式或一行文字</small></div>
        <div class="inkpad-tools">
          <button class="inkpad-tool on" data-act="pen" title="画笔 (P)">${ico('pen')}</button>
          <button class="inkpad-tool" data-act="eraser" title="整笔橡皮 (E)">${ico('eraser')}</button>
          <i></i>
          <button class="inkpad-tool" data-act="undo" title="撤销 (Ctrl+Z)">${ico('undo')}</button>
          <button class="inkpad-tool" data-act="redo" title="重做 (Ctrl+Y)">${ico('redo')}</button>
          <button class="inkpad-tool" data-act="clear" title="清空画板">${ico('clear')}</button>
        </div>
      </div>
      <section class="inkpad-result">
        <div class="inkpad-status" data-status>等待书写</div>
        <div class="inkpad-progress" hidden><i></i></div>
        <div class="inkpad-preview" data-preview></div>
        <div class="inkpad-edit">
          <input class="inkpad-code" data-code spellcheck="false" autocomplete="off" placeholder="识别结果会出现在这里，可直接修改" />
          <button class="inkpad-run" data-act="run" title="立即识别 (Ctrl+Enter)">${ico('spark')}<span>识别</span></button>
          <button class="inkpad-run inkpad-kitbtn" data-texkit-toggle title="公式快捷工具">${ico('sigma')}</button>
        </div>
        <div class="texkit inkpad-kit" data-texkit hidden></div>
      </section>
      <footer class="inkpad-foot">
        <label class="inkpad-auto"><input type="checkbox" data-auto ${auto ? 'checked' : ''}/><span></span>自动识别</label>
        <span class="inkpad-grow"></span>
        <button class="btn btn-ghost" data-act="close">取消</button>
        ${o.multi ? `<button class="btn btn-soft" data-act="next">${ico('plus')}<span>插入并继续</span></button>` : ''}
        <button class="btn btn-primary" data-act="insert">${ico('check')}<span>插入答案</span></button>
      </footer>
    </div>`
  document.body.appendChild(mask)
  document.body.classList.add('inkpad-open')
  const $ = (s) => mask.querySelector(s)
  const pad = $('.inkpad')
  const code = $('[data-code]')
  const canvas = $('canvas')
  requestAnimationFrame(() => mask.classList.add('show'))

  const board = createBoard(canvas, { start, change })
  board.tools.color = getComputedStyle(document.documentElement).getPropertyValue('--ink')?.trim() || '#1c2939'

  function setStatus(text, kind = '') {
    const el = $('[data-status]')
    el.className = `inkpad-status ${kind}`
    el.textContent = text
  }
  function progress(p) {
    const bar = $('.inkpad-progress')
    if (!p) { bar.hidden = true; return }
    bar.hidden = false
    const pct = p.total ? Math.min(100, (p.loaded / p.total) * 100) : 0
    bar.firstElementChild.style.width = `${pct}%`
    setStatus(`首次使用，正在下载识别模型 ${MB(p.loaded)} / ${MB(p.total)} MB（之后离线可用）`, 'loading')
  }
  function renderPreview() {
    const v = code.value.trim()
    const el = $('[data-preview]')
    el.classList.toggle('is-text', mode === 'text')
    if (!v) { el.innerHTML = `<span class="inkpad-muted">${busy ? '正在本机识别…' : '预览'}</span>`; return }
    if (mode === 'math' && o.preview) o.preview(el, v, mode)
    else el.textContent = v
  }
  function updateButtons() {
    const has = board.ink.lines.length > 0
    $('[data-act="undo"]').disabled = !board.canUndo
    $('[data-act="redo"]').disabled = !board.canRedo
    $('[data-act="clear"]').disabled = !has
    $('[data-act="run"]').disabled = busy || !has
    $('[data-act="insert"]').disabled = !code.value.trim()
    const nx = $('[data-act="next"]'); if (nx) nx.disabled = !code.value.trim()
    $('.inkpad-empty').hidden = has
    $('[data-act="run"]').classList.toggle('loading', busy)
  }
  function setMode(m) {
    if (states[mode]) states[mode] = { ...board.save(), code: code.value }
    else states[mode] = { ...board.save(), code: code.value }
    mode = m
    pad.classList.toggle('mode-text', m === 'text')
    clearTimeout(timer); revision++; busy = false
    mask.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m))
    $('.inkpad-empty span').textContent = m === 'math' ? '在这里写一个公式' : '在这里写一行文字'
    $('[data-act="run"] span').textContent = `识别${KIND[m]}`
    code.placeholder = m === 'math' ? 'LaTeX 结果，可直接修改；输入 \\ 加命令可补全' : '文字结果，可直接修改'
    const s = states[m]
    if (s?.ink) board.restore(s); else board.restore({ ink: { lines: [], example: -1 }, back: [], forward: [] })
    code.value = s?.code || ''
    renderPreview(); updateButtons()
    setStatus(board.ink.lines.length ? (code.value ? '已识别' : '待识别') : '等待书写')
  }

  function start() {
    clearTimeout(timer); revision++; busy = false
    setStatus('书写中…')
  }
  function change() {
    clearTimeout(timer); revision++; busy = false
    const last = results.get(board.ink)
    if (last) code.value = last.value
    else if (!board.ink.lines.length) code.value = ''
    renderPreview(); updateButtons()
    if (last) setStatus('已识别', 'ok')
    else if (!board.ink.lines.length) setStatus('等待书写')
    else { setStatus('待识别'); if (auto) timer = setTimeout(run, 950) }
  }

  async function run() {
    clearTimeout(timer)
    const ink = board.ink
    if (!ink.lines.length || busy) return
    const rev = ++revision
    busy = true; updateButtons(); renderPreview()
    setStatus('正在本机识别…', 'loading')
    const cv = raster(ink.lines)
    const image = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height)
    const m = mode
    try {
      const value = await serial(() => (rev === revision ? call('recognize', { mode: m, image }, { progress, transfer: [image.data.buffer], timeout: 120000 }) : null))
      progress(null)
      if (value == null || rev !== revision || closed) return
      results.set(ink, { value })
      code.value = value
      setStatus(value ? '已识别，可修改后插入' : '没有识别出内容，请写清楚一些', value ? 'ok' : 'warn')
    } catch (err) {
      progress(null)
      if (rev === revision && !closed) setStatus(err.message || '识别失败', 'error')
    } finally {
      if (rev === revision) busy = false
      if (!closed) { renderPreview(); updateButtons() }
    }
  }

  let closed = false
  function close() {
    if (closed) return
    closed = true
    clearTimeout(timer)
    document.removeEventListener('keydown', onKey, true)
    mask.classList.remove('show')
    document.body.classList.remove('inkpad-open')
    setTimeout(() => mask.remove(), 200)
    if (openPad === api) openPad = null
    o.onClose?.()
  }
  function insert(keep) {
    const v = code.value.trim()
    if (!v) return
    o.onInsert?.(v, mode)
    if (keep) {
      board.clear(); code.value = ''; results.delete(board.ink)
      renderPreview(); updateButtons(); setStatus('已插入，继续写下一行', 'ok')
    } else close()
  }
  function setTool(eraser) {
    board.tools.eraser = eraser
    $('[data-act="pen"]').classList.toggle('on', !eraser)
    $('[data-act="eraser"]').classList.toggle('on', eraser)
  }

  mask.addEventListener('pointerdown', (e) => { if (e.target === mask) mask.dataset.down = '1' })
  mask.addEventListener('click', (e) => {
    if (e.target === mask && mask.dataset.down) { delete mask.dataset.down; return close() }
    const m = e.target.closest('[data-mode]')
    if (m) return setMode(m.dataset.mode)
    const act = e.target.closest('[data-act]')?.dataset.act
    if (!act) return
    if (act === 'close') return close()
    if (act === 'pen') return setTool(false)
    if (act === 'eraser') return setTool(true)
    if (act === 'undo') return board.undo()
    if (act === 'redo') return board.redo()
    if (act === 'clear') return board.clear()
    if (act === 'run') return run()
    if (act === 'insert') return insert(false)
    if (act === 'next') return insert(true)
    if (act === 'big') {
      big = !big
      pad.classList.toggle('big', big)
      localStorage.setItem('zx:inkpad:big', big ? '1' : '0')
      e.target.closest('button').innerHTML = ico(big ? 'shrink' : 'expand')
    }
  })
  $('[data-auto]').addEventListener('change', (e) => {
    auto = e.target.checked
    localStorage.setItem('zx:inkpad:auto', auto ? '1' : '0')
    if (auto && board.ink.lines.length && !results.get(board.ink)) run()
  })
  code.addEventListener('input', () => {
    const r = results.get(board.ink)
    if (r) r.value = code.value
    renderPreview(); updateButtons()
    setStatus(code.value.trim() ? '已手动修改' : '等待书写')
  })
  function onKey(e) {
    e.stopPropagation()
    const inField = e.target === code
    if (e.key === 'Escape') { e.preventDefault(); return close() }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); return run() }
    if (e.key === 'Enter' && inField && !e.isComposing) { e.preventDefault(); return insert(false) }
    if (inField) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? board.redo() : board.undo() }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); return board.redo() }
    if (e.key.toLowerCase() === 'p') return setTool(false)
    if (e.key.toLowerCase() === 'e') return setTool(true)
  }
  document.addEventListener('keydown', onKey, true)

  setMode(mode)
  if (o.initial) { code.value = o.initial; renderPreview(); updateButtons(); setStatus('当前答案，可重新书写替换') }
  const api = { close, get mode() { return mode } }
  openPad = api
  return api
}

export const isOpen = () => !!openPad
