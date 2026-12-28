// 数学公式：KaTeX 按需加载渲染 + 计算题答案等价判断
// 题干/选项/解析中的公式写法：\( 行内 \)、\[ 独立成行 \]；题库开启 math 后也支持 $行内$、$$独立$$
const KATEX_BASE = 'assets/vendor/katex/';
let katexPromise = null;

export function loadKatex() {
  if (window.katex) return Promise.resolve(window.katex);
  if (!katexPromise) {
    katexPromise = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `${KATEX_BASE}katex.min.css`;
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = `${KATEX_BASE}katex.min.js`;
      s.onload = () => resolve(window.katex);
      s.onerror = () => { katexPromise = null; reject(new Error('公式渲染组件加载失败')); };
      document.head.appendChild(s);
    });
  }
  return katexPromise;
}

const OPTS = { throwOnError: true, strict: 'ignore', trust: false, maxSize: 10, maxExpand: 500 };

/** 把一个元素渲染成公式；失败时显示源码 */
export async function renderTex(el, tex, display = false) {
  const katex = await loadKatex();
  try {
    katex.render(tex, el, { ...OPTS, displayMode: display });
    el.classList.remove('tex-err');
    return true;
  } catch {
    el.textContent = tex;
    el.classList.add('tex-err');
    return false;
  }
}

/** 渲染容器中所有待排版的 .tex[data-tex] 节点 */
export function typeset(root = document) {
  const nodes = [...root.querySelectorAll('.tex[data-tex]:not([data-done])')];
  if (!nodes.length) return;
  nodes.forEach((n) => n.setAttribute('data-done', ''));
  loadKatex().then(() => nodes.forEach((n) => renderTex(n, n.dataset.tex, n.classList.contains('tex-block'))))
    .catch(() => {});
}

/** 自动排版：#app 里出现新公式节点就渲染（题目渲染代码无需关心 KaTeX 是否已加载） */
export function autoTypeset(root) {
  let pending = false;
  const run = () => { pending = false; typeset(root); };
  new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(run); } })
    .observe(root, { childList: true, subtree: true });
  typeset(root);
}

/* ---------------- 答案等价判断 ---------------- */

/** LaTeX 规范化：去掉排版性差异，便于字符串比较 */
export function normTex(s) {
  let t = String(s ?? '').normalize('NFKC').trim();
  t = t.replace(/^\$+|\$+$/g, '').replace(/^\\\(|\\\)$/g, '').replace(/^\\\[|\\\]$/g, '');
  t = t.replace(/\\(?:displaystyle|textstyle|left|right|bigl|bigr|Bigl|Bigr|big|Big|limits|nolimits)\b/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\(?:,|;|:|!|quad|qquad)|~/g, '')
    .replace(/\\(?:operatorname|mathrm|text|mathit)\{([^{}]*)\}/g, '$1')
    .replace(/\\cdot|\\times|×|·/g, '*')
    .replace(/\\div|÷/g, '/')
    .replace(/\\le(?:q)?\b|≤/g, '<=').replace(/\\ge(?:q)?\b|≥/g, '>=')
    .replace(/\\neq?\b|≠/g, '!=')
    .replace(/\\pi\b|π/g, 'pi')
    .replace(/\s+/g, '');
  // 单字符花括号：x^{2} → x^2
  for (let i = 0; i < 5; i++) {
    const n = t.replace(/([_^])\{([A-Za-z0-9])\}/g, '$1$2');
    if (n === t) break;
    t = n;
  }
  // 简单分数：\frac{1}{x} → 1/x，\frac{a+b}{2} → (a+b)/2
  for (let i = 0; i < 5; i++) {
    const n = t.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => `${/^[a-z0-9.]+$/i.test(a) ? a : `(${a})`}/${/^[a-z0-9.]+$/i.test(b) ? b : `(${b})`}`);
    if (n === t) break;
    t = n;
  }
  t = t.replace(/\\frac(\d)(\d)/g, '$1/$2');
  return t.replace(/\*/g, '').replace(/[。.]$/, '').toLowerCase();
}

/** 把常见 LaTeX 数值表达式求值（分数、根式、幂、π、e），不支持时返回 NaN */
export function texValue(s) {
  let t = String(s ?? '').normalize('NFKC').trim().replace(/^\$+|\$+$/g, '');
  t = t.replace(/\\(?:displaystyle|left|right|,|;|!)/g, '')
    .replace(/\\[dt]?frac\s*\{/g, '\\frac{')
    .replace(/\\cdot|\\times|×|·/g, '*').replace(/\\div|÷/g, '/')
    .replace(/\\pi|π/g, '(PI)').replace(/\s+/g, '');
  // 逐步把 \frac{a}{b} → ((a)/(b))、\sqrt[n]{a} → ((a)^(1/(n)))、\sqrt{a} → ((a)^(1/2))、{ } → ( )
  for (let i = 0; i < 20; i++) {
    const n = t
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, '(($2)^(1/($1)))')
      .replace(/\\sqrt\{([^{}]*)\}/g, '(($1)^(1/2))')
      .replace(/\\sqrt(\d)/g, '(($1)^(1/2))')
      .replace(/\^\{([^{}]*)\}/g, '^($1)');
    if (n === t) break;
    t = n;
  }
  t = t.replace(/\{/g, '(').replace(/\}/g, ')').replace(/PI/g, '#');
  if (/\\|[a-df-zA-Z]/.test(t)) return NaN; // 含未知变量或无法求值的命令
  t = t.replace(/e/g, '(E)').replace(/#/g, 'PI');
  if (!/^[\d.+\-*/^()PIE%]+$/.test(t)) return NaN;
  t = t.replace(/(\d)\(/g, '$1*(').replace(/\)(\d|\()/g, ')*$1').replace(/\)\(/g, ')*(')
    .replace(/(\d)(PI|E)/g, '$1*$2').replace(/(PI|E)(\d|\()/g, '$1*$2')
    .replace(/PI/g, 'Math.PI').replace(/\bE\b/g, 'Math.E').replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  try {
    // 只含数字与运算符，安全
    const v = Function(`"use strict";return (${t});`)();
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
}

/** 两个数学答案是否等价：先比规范化字符串，再比数值 */
export function texEqual(a, b) {
  if (normTex(a) === normTex(b)) return true;
  const x = texValue(a), y = texValue(b);
  if (Number.isNaN(x) || Number.isNaN(y)) return false;
  return Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
}
