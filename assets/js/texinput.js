// LaTeX 输入增强：公式快捷工具面板 + 命令自动补全（输入 \del 弹出包含 del 的命令，Tab / Enter 补全）
// 作用于：[data-calc] 公式输入框、[data-essay] 解答题、.inkpad-code 手写板结果框、[data-tex-input]
import { renderTex, loadKatex } from './mathtex.js?v=20261228a';

const C = '▮'; // 模板中的光标位置

/* ---------------- 命令库（补全用）：[命令, 插入模板, 说明] ---------------- */
const CMDS = [
  // 结构
  ['\\frac', '\\frac{▮}{}', '分式'], ['\\dfrac', '\\dfrac{▮}{}', '分式（大）'], ['\\tfrac', '\\tfrac{▮}{}', '分式（小）'],
  ['\\sqrt', '\\sqrt{▮}', '平方根'], ['\\sqrt[n]', '\\sqrt[▮]{}', 'n 次根'],
  ['\\binom', '\\binom{▮}{}', '组合数'], ['\\left(', '\\left( ▮ \\right)', '自适应圆括号'], ['\\left[', '\\left[ ▮ \\right]', '自适应方括号'],
  ['\\left\\{', '\\left\\{ ▮ \\right.', '左大括号（分段）'], ['\\left|', '\\left| ▮ \\right|', '自适应绝对值'],
  ['\\overline', '\\overline{▮}', '上划线'], ['\\underline', '\\underline{▮}', '下划线'], ['\\hat', '\\hat{▮}', '帽子'], ['\\bar', '\\bar{▮}', '横线'],
  ['\\vec', '\\vec{▮}', '向量'], ['\\dot', '\\dot{▮}', '一阶导点'], ['\\ddot', '\\ddot{▮}', '二阶导点'], ['\\tilde', '\\tilde{▮}', '波浪'],
  ['\\overrightarrow', '\\overrightarrow{▮}', '向量箭头'], ['\\underbrace', '\\underbrace{▮}_{}', '下括号'], ['\\overbrace', '\\overbrace{▮}^{}', '上括号'],
  ['\\boxed', '\\boxed{▮}', '方框'], ['\\text', '\\text{▮}', '正文文字'], ['\\mathrm', '\\mathrm{▮}', '直立体'], ['\\mathbf', '\\mathbf{▮}', '粗体'],
  ['\\mathcal', '\\mathcal{▮}', '花体（如 \\mathcal{L}）'], ['\\mathbb', '\\mathbb{▮}', '黑板体（如 \\mathbb{R}）'], ['\\operatorname', '\\operatorname{▮}', '自定义算子'],
  // 微积分 / 大型运算
  ['\\int', '\\int ', '积分'], ['\\int_a^b', '\\int_{▮}^{} ', '定积分'], ['\\iint', '\\iint ', '二重积分'], ['\\iiint', '\\iiint ', '三重积分'], ['\\oint', '\\oint ', '环路积分'],
  ['\\sum', '\\sum_{▮}^{} ', '求和'], ['\\prod', '\\prod_{▮}^{} ', '连乘'], ['\\lim', '\\lim_{▮ \\to } ', '极限'], ['\\limits', '\\limits', '上下限放正上下方'],
  ['\\partial', '\\partial ', '偏导 ∂'], ['\\nabla', '\\nabla ', '梯度 ∇'], ['\\infty', '\\infty', '无穷 ∞'], ['\\mathrm{d}', '\\mathrm{d}', '直立 d'],
  ['\\bigcup', '\\bigcup', '并（大）'], ['\\bigcap', '\\bigcap', '交（大）'],
  // 函数
  ['\\sin', '\\sin ', 'sin'], ['\\cos', '\\cos ', 'cos'], ['\\tan', '\\tan ', 'tan'], ['\\cot', '\\cot ', 'cot'], ['\\sec', '\\sec ', 'sec'], ['\\csc', '\\csc ', 'csc'],
  ['\\arcsin', '\\arcsin ', 'arcsin'], ['\\arccos', '\\arccos ', 'arccos'], ['\\arctan', '\\arctan ', 'arctan'], ['\\sinh', '\\sinh ', 'sinh'], ['\\cosh', '\\cosh ', 'cosh'], ['\\tanh', '\\tanh ', 'tanh'],
  ['\\ln', '\\ln ', '自然对数'], ['\\log', '\\log ', '对数'], ['\\lg', '\\lg ', '常用对数'], ['\\exp', '\\exp ', '指数函数'],
  ['\\max', '\\max ', '最大'], ['\\min', '\\min ', '最小'], ['\\sup', '\\sup ', '上确界'], ['\\inf', '\\inf ', '下确界'], ['\\det', '\\det ', '行列式'], ['\\arg', '\\arg ', '辐角'],
  ['\\mathrm{Re}', '\\mathrm{Re}\\,', '实部 Re'], ['\\mathrm{Im}', '\\mathrm{Im}\\,', '虚部 Im'], ['\\mathrm{Sa}', '\\mathrm{Sa}(▮)', '抽样函数 Sa'], ['\\mathrm{sinc}', '\\mathrm{sinc}(▮)', 'sinc'],
  // 希腊字母
  ...'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega'
    .split(' ').map((g) => [`\\${g}`, `\\${g}`, `希腊字母 ${g}`]),
  ...'Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'.split(' ').map((g) => [`\\${g}`, `\\${g}`, `大写希腊 ${g}`]),
  // 运算与关系
  ['\\times', '\\times ', '乘号 ×'], ['\\div', '\\div ', '除号 ÷'], ['\\cdot', '\\cdot ', '点乘 ·'], ['\\pm', '\\pm ', '正负 ±'], ['\\mp', '\\mp ', '负正 ∓'],
  ['\\ast', '\\ast ', '星号（卷积）∗'], ['\\star', '\\star ', '星'], ['\\circ', '\\circ ', '圆圈 ∘'], ['\\bullet', '\\bullet ', '实心点'], ['\\oplus', '\\oplus ', '直和 ⊕'], ['\\otimes', '\\otimes ', '张量积 ⊗'],
  ['\\leq', '\\leq ', '小于等于 ≤'], ['\\le', '\\le ', '小于等于 ≤'], ['\\geq', '\\geq ', '大于等于 ≥'], ['\\ge', '\\ge ', '大于等于 ≥'], ['\\neq', '\\neq ', '不等于 ≠'], ['\\ne', '\\ne ', '不等于 ≠'],
  ['\\approx', '\\approx ', '约等于 ≈'], ['\\equiv', '\\equiv ', '恒等 ≡'], ['\\sim', '\\sim ', '相似 ∼'], ['\\simeq', '\\simeq ', '渐近等于 ≃'], ['\\cong', '\\cong ', '全等 ≅'], ['\\propto', '\\propto ', '正比 ∝'],
  ['\\ll', '\\ll ', '远小于 ≪'], ['\\gg', '\\gg ', '远大于 ≫'], ['\\in', '\\in ', '属于 ∈'], ['\\notin', '\\notin ', '不属于 ∉'], ['\\subset', '\\subset ', '真子集 ⊂'], ['\\subseteq', '\\subseteq ', '子集 ⊆'],
  ['\\supset', '\\supset ', '超集 ⊃'], ['\\cup', '\\cup ', '并 ∪'], ['\\cap', '\\cap ', '交 ∩'], ['\\emptyset', '\\emptyset', '空集 ∅'], ['\\varnothing', '\\varnothing', '空集'],
  ['\\forall', '\\forall ', '任意 ∀'], ['\\exists', '\\exists ', '存在 ∃'], ['\\neg', '\\neg ', '非 ¬'], ['\\land', '\\land ', '与 ∧'], ['\\lor', '\\lor ', '或 ∨'],
  ['\\perp', '\\perp ', '垂直 ⊥'], ['\\parallel', '\\parallel ', '平行 ∥'], ['\\angle', '\\angle ', '角 ∠'], ['\\triangle', '\\triangle ', '三角形 △'], ['\\degree', '^{\\circ}', '度 °'],
  ['\\therefore', '\\therefore ', '所以 ∴'], ['\\because', '\\because ', '因为 ∵'], ['\\cdots', '\\cdots', '居中省略号 ⋯'], ['\\ldots', '\\ldots', '省略号 …'], ['\\vdots', '\\vdots', '竖省略号'], ['\\ddots', '\\ddots', '斜省略号'],
  // 箭头
  ['\\to', '\\to ', '箭头 →'], ['\\rightarrow', '\\rightarrow ', '右箭头 →'], ['\\leftarrow', '\\leftarrow ', '左箭头 ←'], ['\\leftrightarrow', '\\leftrightarrow ', '双向箭头 ↔（变换对）'],
  ['\\Rightarrow', '\\Rightarrow ', '推出 ⇒'], ['\\Leftarrow', '\\Leftarrow ', '被推出 ⇐'], ['\\Leftrightarrow', '\\Leftrightarrow ', '等价 ⇔'], ['\\mapsto', '\\mapsto ', '映射 ↦'],
  ['\\longrightarrow', '\\longrightarrow ', '长右箭头'], ['\\uparrow', '\\uparrow ', '上箭头'], ['\\downarrow', '\\downarrow ', '下箭头'], ['\\xrightarrow', '\\xrightarrow{▮}', '带字箭头'],
  // 括号 / 取整
  ['\\lfloor', '\\lfloor ▮ \\rfloor', '向下取整'], ['\\lceil', '\\lceil ▮ \\rceil', '向上取整'], ['\\langle', '\\langle ▮ \\rangle', '尖括号'], ['\\{', '\\{ ▮ \\}', '花括号'],
  ['\\|', '\\| ▮ \\|', '范数'], ['\\lvert', '\\lvert ▮ \\rvert', '绝对值'],
  // 环境
  ['\\begin{cases}', '\\begin{cases} ▮ & \\\\  & \\end{cases}', '分段函数'], ['\\begin{matrix}', '\\begin{matrix} ▮ & \\\\  & \\end{matrix}', '矩阵'],
  ['\\begin{pmatrix}', '\\begin{pmatrix} ▮ & \\\\  & \\end{pmatrix}', '圆括号矩阵'], ['\\begin{bmatrix}', '\\begin{bmatrix} ▮ & \\\\  & \\end{bmatrix}', '方括号矩阵'],
  ['\\begin{vmatrix}', '\\begin{vmatrix} ▮ & \\\\  & \\end{vmatrix}', '行列式'], ['\\begin{aligned}', '\\begin{aligned} ▮ &=  \\\\ &= \\end{aligned}', '多行对齐'],
  // 空格
  ['\\quad', '\\quad ', '大空格'], ['\\qquad', '\\qquad ', '更大空格'], ['\\,', '\\,', '小空格'],
  // 信号与系统常用
  ['\\delta(t)', '\\delta(t)', '单位冲激'], ['\\varepsilon(t)', '\\varepsilon(t)', '单位阶跃'], ["\\delta'(t)", "\\delta'(t)", '冲激偶'],
  ['\\mathcal{L}', '\\mathcal{L}[▮]', '拉普拉斯变换'], ['\\mathcal{F}', '\\mathcal{F}[▮]', '傅里叶变换'], ['\\omega_0', '\\omega_0', '基波角频率'],
  ['e^{-j\\omega t}', 'e^{-j\\omega t}', '傅里叶核'], ['F(j\\omega)', 'F(j\\omega)', '频谱'], ['H(j\\omega)', 'H(j\\omega)', '频率响应'], ['H(s)', 'H(s)', '系统函数'],
];

/* ---------------- 快捷工具面板（参考 LaTeXLive 分组） ---------------- */
const KIT = [
  ['常用符号', ['+', '-', '\\pm', '\\times', '\\div', '\\cdot', '=', '\\neq', '\\approx', '\\equiv', '<', '>', '\\leq', '\\geq', '\\ll', '\\gg', '\\propto', '\\infty', '\\partial', '\\nabla', '\\in', '\\notin', '\\subseteq', '\\cup', '\\cap', '\\emptyset', '\\forall', '\\exists', '\\therefore', '\\because', '\\to', '\\leftrightarrow', '\\Rightarrow', '\\Leftrightarrow', '\\cdots', '\\angle', '^{\\circ}', '\\%']],
  ['希腊字母', ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\varepsilon', '\\epsilon', '\\zeta', '\\eta', '\\theta', '\\lambda', '\\mu', '\\nu', '\\xi', '\\pi', '\\rho', '\\sigma', '\\tau', '\\varphi', '\\phi', '\\chi', '\\psi', '\\omega', '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Sigma', '\\Phi', '\\Psi', '\\Omega']],
  ['分数微分', ['\\frac{▮}{}', '\\dfrac{▮}{}', '\\frac{d▮}{dx}', '\\frac{\\partial ▮}{\\partial x}', "▮'", "▮''", '\\frac{d^2▮}{dx^2}', '\\dot{▮}', '\\ddot{▮}', '\\mathrm{d}']],
  ['根式角标', ['\\sqrt{▮}', '\\sqrt[▮]{}', '▮^{}', '▮_{}', '▮_{}^{}', 'e^{▮}', 'x^{2}', 'x_{n}', '\\overline{▮}', '\\hat{▮}', '\\vec{▮}', '\\tilde{▮}']],
  ['极限对数', ['\\lim_{▮ \\to }', '\\lim_{x \\to \\infty}', '\\lim_{x \\to 0}', '\\ln', '\\log_{▮}', '\\lg', '\\exp', 'e^{▮}', '\\max', '\\min']],
  ['三角函数', ['\\sin', '\\cos', '\\tan', '\\cot', '\\sec', '\\csc', '\\arcsin', '\\arccos', '\\arctan', '\\sinh', '\\cosh', '\\tanh', '\\sin^{2}', '\\cos^{2}']],
  ['积分运算', ['\\int', '\\int_{▮}^{}', '\\int_{-\\infty}^{+\\infty}', '\\int_{0}^{\\infty}', '\\int_{0_-}^{\\infty}', '\\iint', '\\oint', 'd▮', '\\,dt', '\\,d\\tau', '\\,d\\omega']],
  ['大型运算', ['\\sum_{▮}^{}', '\\sum_{n=-\\infty}^{\\infty}', '\\sum_{k=0}^{n}', '\\prod_{▮}^{}', '\\bigcup', '\\bigcap', '\\lim_{▮}']],
  ['括号取整', ['(▮)', '[▮]', '\\{▮\\}', '|▮|', '\\left( ▮ \\right)', '\\left[ ▮ \\right]', '\\left| ▮ \\right|', '\\lfloor ▮ \\rfloor', '\\lceil ▮ \\rceil', '\\langle ▮ \\rangle', '\\|▮\\|']],
  ['数组矩阵', ['\\begin{cases} ▮ & \\\\  & \\end{cases}', '\\begin{pmatrix} ▮ & \\\\  & \\end{pmatrix}', '\\begin{bmatrix} ▮ & \\\\  & \\end{bmatrix}', '\\begin{vmatrix} ▮ & \\\\  & \\end{vmatrix}', '\\binom{▮}{}']],
  ['信号系统', ['\\delta(t)', '\\varepsilon(t)', "\\delta'(t)", 't\\varepsilon(t)', '\\delta(t-t_0)', 'f(t)*h(t)', 'e^{-j\\omega t}', 'e^{j\\omega_0 t}', 'F(j\\omega)', 'H(j\\omega)', 'H(s)', '\\mathcal{L}[▮]', '\\mathcal{F}[▮]', '\\leftrightarrow', '\\omega_0', '\\mathrm{Sa}(▮)', '0_-', '0_+', 'y_{zi}(t)', 'y_{zs}(t)', '\\mathrm{Re}\\,s>', '\\frac{1}{s+▮}', '\\frac{1}{j\\omega+▮}', '\\pi\\delta(\\omega)']],
];

/* ---------------- 工具：判断字段、插入、光标坐标 ---------------- */
const FIELD_SEL = '[data-calc], [data-essay], .inkpad-code, [data-tex-input]';
const isField = (el) => el?.matches?.(FIELD_SEL) && !el.disabled && !el.readOnly && !el.closest('.inkpad.mode-text');
const isEssay = (el) => el.matches('[data-essay]');

/** 解答题里光标是否在 $…$ 内（同一行 $ 个数为奇数） */
function insideDollar(el, pos) {
  const line = el.value.slice(el.value.lastIndexOf('\n', pos - 1) + 1, pos);
  return ((line.match(/(?<!\\)\$/g) || []).length % 2) === 1;
}

/** 在 [start,end) 处用模板替换，光标落在 ▮ 处（没有 ▮ 则在末尾） */
function insertTpl(el, tpl, start, end, { wrapDollar = true } = {}) {
  let text = tpl;
  if (start == null) {
    // 来自工具面板：选中的内容作为模板第一个参数
    start = el.selectionStart; end = el.selectionEnd;
    const sel = el.value.slice(start, end);
    if (sel && text.includes(C)) text = text.replace(C, sel + C);
  }
  if (wrapDollar && isEssay(el) && !insideDollar(el, start)) text = `$${text.includes(C) ? text : text + C}$`;
  const at = text.indexOf(C);
  const clean = text.replace(C, '');
  el.focus();
  el.setRangeText(clean, start, end, 'end');
  const caret = at >= 0 ? start + at : start + clean.length;
  el.setSelectionRange(caret, caret);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** 输入框中光标的屏幕坐标（镜像元素法） */
function caretRect(el) {
  const cs = getComputedStyle(el);
  const div = document.createElement('div');
  const props = ['boxSizing', 'width', 'height', 'overflowX', 'overflowY', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'lineHeight',
    'fontFamily', 'textAlign', 'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing', 'tabSize'];
  props.forEach((p) => { div.style[p] = cs[p]; });
  const isInput = el.tagName === 'INPUT';
  Object.assign(div.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', whiteSpace: isInput ? 'pre' : 'pre-wrap', wordWrap: 'break-word', overflow: 'hidden' });
  if (isInput) div.style.height = 'auto';
  div.textContent = el.value.slice(0, el.selectionStart);
  const span = document.createElement('span');
  span.textContent = el.value.slice(el.selectionStart) || '.';
  div.appendChild(span);
  document.body.appendChild(div);
  const r = el.getBoundingClientRect();
  const x = r.left + span.offsetLeft - el.scrollLeft + parseFloat(cs.borderLeftWidth || 0) * 0;
  const y = r.top + span.offsetTop - el.scrollTop;
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
  div.remove();
  if (isInput) return { left: Math.min(x, r.right - 20), top: r.top, bottom: r.bottom };
  return { left: Math.min(x, r.right - 20), top: y, bottom: Math.min(y + lh, r.bottom) };
}

/* ---------------- 自动补全 ---------------- */
let pop = null; // { el, start, items, idx, box }

function tokenAt(el) {
  const pos = el.selectionStart;
  if (pos !== el.selectionEnd) return null;
  const m = /\\[A-Za-z]*$/.exec(el.value.slice(Math.max(0, pos - 30), pos));
  if (!m) return null;
  if (isEssay(el) && !insideDollar(el, pos - m[0].length)) {
    // 解答题文字行里也允许补全：插入时会自动包 $…$
  }
  return { start: pos - m[0].length, word: m[0].slice(1).toLowerCase() };
}

function match(word) {
  if (!word) return CMDS.slice(0, 0);
  const seen = new Set();
  const scored = [];
  for (const c of CMDS) {
    const name = c[0].slice(1).toLowerCase();
    const i = name.indexOf(word);
    const j = c[2].toLowerCase().indexOf(word);
    if (i < 0 && j < 0) continue;
    if (seen.has(c[0])) continue;
    seen.add(c[0]);
    scored.push([i === 0 ? 0 : i > 0 ? 1 : 2, name.length, c]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return scored.slice(0, 12).map((s) => s[2]);
}

function closePop() { pop?.box.remove(); pop = null; }

function showPop(el, tok) {
  const items = match(tok.word);
  if (!items.length) return closePop();
  if (!pop || pop.el !== el) { closePop(); pop = { el, box: document.createElement('div') }; pop.box.className = 'texac'; document.body.appendChild(pop.box); }
  Object.assign(pop, { start: tok.start, items, idx: 0 });
  renderPop();
  const r = caretRect(el);
  const bw = Math.min(360, window.innerWidth - 16);
  pop.box.style.width = `${bw}px`;
  pop.box.style.left = `${Math.max(8, Math.min(r.left - 12, window.innerWidth - bw - 8))}px`;
  const below = r.bottom + 6;
  const h = pop.box.offsetHeight;
  pop.box.style.top = `${below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below}px`;
}

function renderPop() {
  const { items, idx, box } = pop;
  box.innerHTML = `<div class="texac-head">LaTeX 命令 · <kbd>Tab</kbd>/<kbd>Enter</kbd> 补全 · <kbd>↑</kbd><kbd>↓</kbd> 选择 · <kbd>Esc</kbd> 关闭</div>${items.map((c, i) => `
    <button type="button" class="texac-item ${i === idx ? 'on' : ''}" data-i="${i}">
      <span class="texac-glyph" data-g="${encodeURIComponent(glyphOf(c))}"></span>
      <code>${escHtml(c[0])}</code><em>${escHtml(c[2])}</em>
    </button>`).join('')}`;
  loadKatex().then(() => box.querySelectorAll('[data-g]').forEach((g) => renderTex(g, decodeURIComponent(g.dataset.g)))).catch(() => {});
  box.querySelector('.texac-item.on')?.scrollIntoView({ block: 'nearest' });
}
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** 预览用：把模板中的空位填成方框 */
const glyphOf = (c) => {
  const t = c[1].replace(C, '\\square ').replace(/\{\}/g, '{\\square}').replace(/\{ *\}/g, '{\\square}');
  return /^\\(?:quad|qquad|,|limits|left|text|operatorname|mathrm\{d\})$/.test(c[0]) ? '\\square' : t;
};

function accept(i = pop.idx) {
  const { el, start, items } = pop;
  const c = items[i];
  closePop();
  insertTpl(el, c[1], start, el.selectionStart, { wrapDollar: true });
}

/** Tab 跳到下一个空的 {} / [] 参数 */
function jumpNextSlot(el) {
  const pos = el.selectionEnd;
  const rest = el.value.slice(pos);
  const m = /\{\}|\[\]|\{ +\}|& +\\\\|& +\\end/.exec(rest);
  if (!m) return false;
  const p = pos + m.index + 1;
  el.setSelectionRange(p, p);
  return true;
}

document.addEventListener('input', (e) => {
  const el = e.target;
  if (!isField(el)) return;
  if (localStorage.getItem('zx:texac') === '0') return closePop();
  const tok = tokenAt(el);
  if (tok && tok.word.length >= 1) showPop(el, tok); else closePop();
}, true);

document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (!isField(el) || e.isComposing) return;
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (pop && pop.el === el) {
    if (e.key === 'ArrowDown') { stop(); pop.idx = (pop.idx + 1) % pop.items.length; return renderPop(); }
    if (e.key === 'ArrowUp') { stop(); pop.idx = (pop.idx - 1 + pop.items.length) % pop.items.length; return renderPop(); }
    if (e.key === 'Tab' || (e.key === 'Enter' && !e.ctrlKey && !e.metaKey)) { stop(); return accept(); }
    if (e.key === 'Escape') { stop(); return closePop(); }
  }
  if (e.key === 'Tab' && !e.shiftKey) {
    const tok = tokenAt(el);
    if (tok && tok.word) {
      const m = match(tok.word);
      // 已是完整命令（如 \pi）就不再补全，直接跳到下一个空位
      const exact = m.find((c) => c[0].toLowerCase() === `\\${tok.word}` && c[1].trim() === c[0]);
      if (m.length && !exact) { stop(); return insertTpl(el, m[0][1], tok.start, el.selectionStart); }
    }
    if (jumpNextSlot(el)) stop();
  }
}, true);

document.addEventListener('mousedown', (e) => {
  if (!pop) return;
  const it = e.target.closest('.texac-item');
  if (it && pop.box.contains(it)) { e.preventDefault(); accept(Number(it.dataset.i)); return; }
  if (!pop.box.contains(e.target) && e.target !== pop.el) closePop();
}, true);
document.addEventListener('focusout', (e) => { if (pop && e.target === pop.el) setTimeout(() => { if (pop && document.activeElement !== pop.el) closePop(); }, 120); });
window.addEventListener('resize', closePop);
window.addEventListener('scroll', (e) => { if (pop && !pop.box.contains(e.target)) closePop(); }, true);

/* ---------------- 快捷工具面板 ---------------- */
let kitTab = Number(localStorage.getItem('zx:texkit:tab') || 0) || 0;
let lastField = null;
document.addEventListener('focusin', (e) => { if (isField(e.target)) lastField = e.target; });

/** 在 host 里渲染面板；fieldOf() 返回目标输入框 */
export function mountKit(host, fieldOf) {
  host.innerHTML = `
    <div class="texkit-tabs">${KIT.map(([name], i) => `<button type="button" class="${i === kitTab ? 'on' : ''}" data-kt="${i}">${name}</button>`).join('')}</div>
    <div class="texkit-grid"></div>`;
  const grid = host.querySelector('.texkit-grid');
  const draw = () => {
    const list = KIT[kitTab][1];
    grid.innerHTML = list.map((t, i) => `<button type="button" class="texkit-key" data-k="${i}" title="${escHtml(t.replace(C, ''))}"><span></span></button>`).join('');
    loadKatex().then(() => grid.querySelectorAll('.texkit-key').forEach((b, i) => renderTex(b.firstElementChild, glyphOf([list[i], list[i]])))).catch(() => {});
  };
  host.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // 不抢输入框焦点
  host.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-kt]');
    if (tab) {
      kitTab = Number(tab.dataset.kt);
      localStorage.setItem('zx:texkit:tab', kitTab);
      host.querySelectorAll('[data-kt]').forEach((b) => b.classList.toggle('on', b === tab));
      return draw();
    }
    const key = e.target.closest('[data-k]');
    if (!key) return;
    const el = fieldOf() || lastField;
    if (!el || el.disabled) return;
    let tpl = KIT[kitTab][1][Number(key.dataset.k)];
    if (/^\\[a-zA-Z]+$/.test(tpl)) tpl += ' ';
    if (!tpl.includes(C)) tpl += C;
    insertTpl(el, tpl);
  });
  draw();
}

/** 切换卡片里的面板：按钮 [data-texkit-toggle]，容器 [data-texkit] */
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-texkit-toggle]');
  if (!btn) return;
  const scope = btn.closest('.q-card, .inkpad') || document;
  const host = scope.querySelector('[data-texkit]');
  if (!host) return;
  const open = host.hidden;
  host.hidden = !open;
  btn.classList.toggle('on', open);
  localStorage.setItem('zx:texkit:open', open ? '1' : '0');
  if (open && !host.childElementCount) mountKit(host, () => scope.querySelector(`${FIELD_SEL.split(',').map((s) => s.trim() + ':not([disabled])').join(',')}`));
});

/** 记住面板展开状态：新渲染的卡片自动展开 */
export const kitOpenByDefault = () => localStorage.getItem('zx:texkit:open') === '1';
new MutationObserver(() => {
  if (!kitOpenByDefault()) return;
  document.querySelectorAll('[data-texkit][hidden]:not([data-auto])').forEach((host) => {
    host.dataset.auto = '1';
    const scope = host.closest('.q-card, .inkpad') || document;
    const btn = scope.querySelector('[data-texkit-toggle]');
    if (btn) btn.click();
  });
}).observe(document.body, { childList: true, subtree: true });
