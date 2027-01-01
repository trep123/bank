import * as auth from './auth.js?v=20261228b';
import * as store from './store.js?v=20261228b';
import { listBanks, getBank, isCorrect, typeCount, letter, fillAnswers } from './bank.js?v=20261228b';
import { autoTypeset, renderTex } from './mathtex.js?v=20261228a';
import './texinput.js?v=20261228c';
import { startParticles } from './login-fx.js?v=20261226a';
import {
  $, $$, esc, rich, richParas, texSpan, shuffle, fmtTime, fmtDuration, fmtDate, uid, toast, confirmDialog, icon, TYPE_LABEL,
} from './utils.js?v=20270102a';

const app = $('#app');
const ALL_TYPES = ['single', 'multiple', 'judge', 'fill', 'calc', 'essay'];
autoTypeset(app);

/* =========================================================
 * 手写作答：任何题目卡片里的 [data-ink] 按钮都会打开手写板，
 * 识别结果写回同卡片的作答框并触发 input 事件（视图逻辑无需感知手写）
 * ======================================================= */
let inkMod = null;
const loadInk = () => (inkMod ||= import('./inkpad.js?v=20261228c').catch((e) => { inkMod = null; throw e; }));
app.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-ink]');
  if (!btn) return;
  e.preventDefault();
  const card = btn.closest('.q-card');
  const field = card?.querySelector('[data-fill]');
  if (!field || field.disabled) return;
  const essay = field.matches('textarea');
  const qEl = card.querySelector('.q-text')?.cloneNode(true);
  qEl?.querySelectorAll('.tex[data-tex]').forEach((n) => n.replaceWith(` ${n.dataset.tex} `));
  const qText = qEl?.textContent.trim().replace(/\s+/g, ' ') || '';
  let pad;
  try { pad = await loadInk(); } catch { toast('手写组件加载失败，请检查网络后重试', 'error'); return; }
  pad.open({
    mode: btn.dataset.ink,
    title: essay ? '手写解题步骤' : field.matches('[data-calc]') ? '手写结果' : '手写答案',
    hint: qText.length > 60 ? `${qText.slice(0, 60)}…` : qText,
    multi: essay,
    initial: essay ? '' : field.value,
    preview: (el, v) => renderTex(el, v, true),
    onInsert(value, mode) {
      if (!field.isConnected) return;
      if (essay) {
        const line = mode === 'math' ? `$${value}$` : value;
        field.value = field.value.replace(/\s+$/, '') + (field.value.trim() ? '\n' : '') + line;
      } else {
        field.value = value;
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
    },
  });
});
// 计算题 / 解答题：输入时实时排版预览
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches?.('[data-calc]')) {
    const box = t.closest('.q-card')?.querySelector('[data-calc-preview]');
    if (box) box.innerHTML = calcPreview(t.value.trim());
  } else if (t.matches?.('[data-essay]')) {
    const box = t.closest('.q-card')?.querySelector('[data-essay-preview]');
    if (box) box.innerHTML = essayPreview(t.value);
  }
});
let cleanup = null; // 当前视图的清理函数（计时器、键盘监听等）
const onCleanup = (fn) => {
  const prev = cleanup;
  cleanup = () => { prev && prev(); fn(); };
};

/* =========================================================
 * 路由
 * ======================================================= */
const routes = [
  [/^#\/login$/, viewLogin, { public: true }],
  [/^#\/?$/, viewHome],
  [/^#\/practice\/([\w-]+)\/(seq|random|wrong|fav)(?:\/(single|multiple|judge|fill|calc|essay))?$/, viewPractice],
  [/^#\/recite\/([\w-]+)(?:\/(all|wrong|fav|todo))?(?:\/(single|multiple|judge|fill|calc|essay))?$/, viewRecite],
  [/^#\/exam\/([\w-]+)$/, viewExamSetup],
  [/^#\/exam\/([\w-]+)\/run$/, viewExamRun],
  [/^#\/result\/([\w-]+)$/, viewResult],
  [/^#\/history$/, viewHistory],
  [/^#\/videos\/([\w-]+)(?:\/(\d+))?$/, viewVideos],
];

async function router() {
  if (cleanup) { cleanup(); cleanup = null; }
  const hash = location.hash || '#/';
  for (const [re, fn, opt] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    const user = auth.current();
    if (!opt?.public && !user) return go('#/login');
    if (opt?.public && user) return go('#/');
    try {
      await fn(...m.slice(1).map((x) => (x == null ? undefined : decodeURIComponent(x))));
    } catch (e) {
      console.error(e);
      app.innerHTML = shell(`
        <div class="empty">
          <div class="empty-ico danger">${icon('alert')}</div>
          <h3>出错了</h3><p>${esc(e.message)}</p>
          <a class="btn btn-primary" href="#/">返回首页</a>
        </div>`);
      bindShell();
    }
    window.scrollTo(0, 0);
    return;
  }
  go('#/');
}
function go(hash) {
  if (location.hash === hash) router();
  else location.hash = hash;
}
window.addEventListener('hashchange', router);

/* =========================================================
 * 页面框架
 * ======================================================= */
function themeIcon() {
  return document.documentElement.dataset.theme === 'dark' ? icon('sun') : icon('moon');
}
function toggleTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  localStorage.setItem('qb:theme', t);
  $$('[data-theme-toggle]').forEach((b) => (b.innerHTML = themeIcon()));
}

function shell(content, { wide = false } = {}) {
  const u = auth.current();
  return `
  <header class="topbar">
    <div class="topbar-inner ${wide ? 'wide' : ''}">
      <a class="brand" href="#/">
        <span class="brand-logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 5h7l2 2 2-2h7v13h-7l-2 2-2-2H3zM12 7v13M6 9h3M6 12h3M15 9h3M15 12h3"/></svg></span><span class="brand-text"><strong>知序</strong><small>ZHIXU / QUESTION BANK</small></span>
      </a>
      <nav class="topnav">
        <a href="#/" class="${location.hash === '#/' || !location.hash ? 'active' : ''}">${icon('book')}<span>题库</span></a>
        <a href="#/history" class="${location.hash === '#/history' ? 'active' : ''}">${icon('history')}<span>考试记录</span></a>
      </nav>
      <div class="topbar-actions">
        <button class="icon-btn" data-theme-toggle title="切换主题">${themeIcon()}</button>
        <div class="user-menu">
          <button class="avatar" data-user-toggle title="${esc(u.name)}">${esc(u.name.slice(0, 1).toUpperCase())}</button>
          <div class="dropdown" data-user-dropdown>
            <div class="dropdown-head"><strong>${esc(u.name)}</strong><span>@${esc(u.username)}</span></div>
            <button class="dropdown-item" data-logout>${icon('logout')} 退出登录</button>
          </div>
        </div>
      </div>
    </div>
  </header>
  <main class="container ${wide ? 'wide' : ''}">${content}</main>
  <footer class="zx-foot ${wide ? 'wide' : ''}"><span>© ZHIXU · 知序题库</span><span>KNOWLEDGE INTO ACTION</span></footer>`;
}

function bindShell() {
  $$('[data-theme-toggle]').forEach((b) => b.addEventListener('click', toggleTheme));
  const tog = $('[data-user-toggle]');
  const dd = $('[data-user-dropdown]');
  if (tog && dd) {
    tog.addEventListener('click', (e) => { e.stopPropagation(); dd.classList.toggle('open'); });
    const close = () => dd.classList.remove('open');
    document.addEventListener('click', close);
    onCleanup(() => document.removeEventListener('click', close));
  }
  $('[data-logout]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '退出登录', message: '确定要退出当前账号吗？学习记录会保留在本设备上。', okText: '退出' });
    if (ok) { auth.logout(); go('#/login'); }
  });
}

/* =========================================================
 * 登录
 * ======================================================= */
async function viewLogin() {
  const SVG_USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/></svg>';
  const SVG_LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
  const SVG_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/><path class="eye-slash" d="M4 4l16 16" style="display:none"/></svg>';
  const SVG_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
  const SVG_BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 5h7l2 2 2-2h7v13h-7l-2 2-2-2H3zM12 7v13M6 9h3M6 12h3M15 9h3M15 12h3"/></svg>';
  const REMEMBER_KEY = 'qb:last-user';
  let lastUser = '';
  try { lastUser = localStorage.getItem(REMEMBER_KEY) || ''; } catch {}
  document.body.classList.add('zx-body');
  onCleanup(() => document.body.classList.remove('zx-body'));

  app.innerHTML = `
  <div class="zx-login">
    <div class="ambient" aria-hidden="true"></div><canvas id="particles" aria-hidden="true"></canvas>
    <div class="shell">
      <header class="top">
        <div class="brand"><div class="brand-mark" aria-hidden="true">${SVG_BOOK}</div><div><strong>知序</strong><small>ZHIXU / QUESTION BANK</small></div></div>
        <div class="top-note"><i></i> LEARNING SPACE / 01</div>
      </header>
      <main class="stage">
        <aside class="poetry" aria-label="题记">
          <div class="eyebrow">THE ART OF LEARNING</div>
          <h2>纸上得来终觉浅，<br>绝知此事要躬行。</h2>
          <cite>— 陆游 ·《冬夜读书示子聿》</cite>
          <p>以题为径，以思为灯。<br>让每一次练习，都成为认知的进阶。</p>
          <ol class="zx-features">
            <li tabindex="0" style="--i:0"><b>01</b><div><strong>顺序 · 随机练习</strong><span>作答即判，即时呈现答案与解析</span></div></li>
            <li tabindex="0" style="--i:1"><b>02</b><div><strong>模拟考试</strong><span>自定义题量与时长，倒计时自动交卷</span></div></li>
            <li tabindex="0" style="--i:2"><b>03</b><div><strong>错题本 · 收藏</strong><span>答错自动收录，答对自动移出</span></div></li>
            <li tabindex="0" style="--i:3"><b>04</b><div><strong>背题模式</strong><span>遮挡自测，标记掌握，按题型专项</span></div></li>
          </ol>
          <div class="num">01 / KNOWLEDGE INTO ACTION</div>
        </aside>
        <div class="card-wrap">
          <section class="card" aria-labelledby="login-title">
            <div class="card-label"><span>ACCOUNT / 账户入口</span><span>01 — ACCESS</span></div>
            <h1 id="login-title">欢迎回来</h1>
            <p class="intro">登录知序，继续你的学习进程。</p>
            <form id="login-form" novalidate>
              <div class="field"><label for="account">账号</label>
                <div class="control">${SVG_USER}<input id="account" name="username" autocomplete="username" placeholder="请输入账号" value="${esc(lastUser)}" required></div></div>
              <div class="field"><label for="password">密码</label>
                <div class="control">${SVG_LOCK}<input id="password" name="password" type="password" autocomplete="current-password" placeholder="请输入密码" required>
                  <button class="icon-button" id="toggle-password" type="button" aria-label="显示密码" aria-pressed="false">${SVG_EYE}</button></div></div>
              <div class="options">
                <label class="remember"><input type="checkbox" id="remember" name="remember">7 天内自动登录</label>
                <button type="button" class="text-button" id="forgot">忘记密码？</button>
              </div>
              <button class="submit" type="submit"><span class="submit-text">登 录</span>${SVG_ARROW}</button>
              <p id="status" class="status" role="status" aria-live="polite"></p>
            </form>
<div class="card-footer"><span>从一道题，到更广阔的世界。</span><button type="button" class="text-button" id="help">登录帮助</button></div>
          </section>
        </div>
        <aside class="right-poem" aria-label="积累与成长">
          <div class="vertical"><span>厚积而薄发</span><span>博观而约取</span></div>
          <div class="annotation">苏轼 · 稼说送张琥</div>
        </aside>
      </main>
      <footer class="bottom">
        <span>© ZHIXU · 知序题库</span>
        <div class="bottom-controls"><button type="button" class="motion" id="shape" aria-label="切换粒子形状">方形粒子</button><button type="button" class="motion" id="motion" aria-pressed="false">暂停动效</button></div>
      </footer>
    </div>
  </div>`;

  onCleanup(startParticles($('#particles'), $('#motion'), $('#shape')));
  // 01–04 特性条：悬停 3D 凸显。目标值由指针决定，requestAnimationFrame 里用指数平滑逼近，
  // 只写 CSS 变量（transform / opacity），全部在合成层完成，避免 transition 追赶导致的卡顿
  const feats = $('.zx-features');
  if (feats && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const items = [...feats.children].map((el) => {
      el.querySelector('b')?.setAttribute('data-n', el.querySelector('b').textContent);
      return { el, p: 0, d: 0, rx: 0, ry: 0, tp: 0, td: 0, trx: 0, try: 0 };
    });
    let active = null, raf = 0, last = 0;
    const setActive = (it) => {
      active = it;
      items.forEach((o) => { o.tp = o === it ? 1 : 0; o.td = it && o !== it ? 1 : 0; if (o !== it) { o.trx = 0; o.try = 0; } o.el.classList.toggle('on', o === it); });
      kick();
    };
    const step = (t) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000 || 0.016); last = t;
      const k = 1 - Math.exp(-dt * 11);
      let moving = false;
      for (const o of items) {
        for (const [c, g] of [['p', 'tp'], ['d', 'td'], ['rx', 'trx'], ['ry', 'try']]) {
          const diff = o[g] - o[c];
          if (Math.abs(diff) > 0.001) { o[c] += diff * k; moving = true; } else o[c] = o[g];
        }
        const st = o.el.style;
        st.setProperty('--p', o.p.toFixed(4)); st.setProperty('--d', o.d.toFixed(4));
        st.setProperty('--rx', `${o.rx.toFixed(3)}deg`); st.setProperty('--ry', `${o.ry.toFixed(3)}deg`);
      }
      raf = moving ? requestAnimationFrame(step) : 0;
      if (!moving) last = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    feats.addEventListener('pointermove', (e) => {
      const li = e.target.closest('li');
      const it = items.find((o) => o.el === li);
      if (!it) return;
      if (active !== it) setActive(it);
      const r = li.getBoundingClientRect();
      it.try = ((e.clientX - r.left) / r.width - 0.5) * 14;
      it.trx = -((e.clientY - r.top) / r.height - 0.5) * 18;
      kick();
    });
    feats.addEventListener('pointerleave', () => setActive(null));
    feats.addEventListener('focusin', (e) => setActive(items.find((o) => o.el === e.target) || null));
    feats.addEventListener('focusout', () => setActive(null));
    onCleanup(() => cancelAnimationFrame(raf));
  }

  const form = $('#login-form');
  const pw = $('#password');
  const user = $('#account');
  const status = $('#status');
  const say = (msg, err = false) => { status.textContent = msg; status.classList.toggle('error', err); };
  (lastUser ? pw : user).focus();

  $('#toggle-password').addEventListener('click', (e) => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    $('.eye-slash', e.currentTarget).style.display = show ? '' : 'none';
  });
  $('#forgot').addEventListener('click', () => {
    say('');
    status.innerHTML = '账号由管理员统一分配，忘记密码请<a class="admin-mail" href="mailto:cetrp@0x-z.cn?subject=%E7%9F%A5%E5%BA%8F%E9%A2%98%E5%BA%93%20%C2%B7%20%E9%87%8D%E7%BD%AE%E5%AF%86%E7%A0%81" title="cetrp@0x-z.cn">联系管理员</a>重置。';
  });
  $('#help').addEventListener('click', () => say('请输入管理员分配的账号和密码。勾选「7 天内自动登录」后，本设备 7 天内无需再次登录。'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('.submit', form);
    say('');
    btn.disabled = true;
    $('.submit-text', btn).textContent = '登录中…';
    try {
      const s = await auth.login(user.value, pw.value, $('#remember').checked);
      try { localStorage.setItem(REMEMBER_KEY, s.username); } catch {}
      toast(`欢迎，${s.name}`, 'success');
      go('#/');
    } catch (ex) {
      say(ex.message, true);
      const card = $('.card');
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      pw.select();
    } finally {
      btn.disabled = false;
      const t = $('.submit-text', btn);
      if (t) t.textContent = '登 录';
    }
  });
}

/* =========================================================
 * 首页：统计 + 题库列表
 * ======================================================= */
async function viewHome() {
  app.innerHTML = shell(`<div class="boot"><div class="spinner"></div></div>`);
  bindShell();
  const metas = await listBanks();
  await loadVideoIndex();
  const banks = await Promise.all(metas.map((m) => getBank(m.id).catch(() => null)));
  const d = store.load();
  const u = auth.current();
  const draft = store.loadDraft();

  let totalDone = 0, totalRight = 0, totalWrong = 0;
  banks.filter(Boolean).forEach((b) => {
    const st = store.bankState(d, b.id);
    const ans = Object.entries(st.answered).filter(([qid]) => b.qmap.has(qid));
    totalDone += ans.length;
    totalRight += ans.filter(([, a]) => a.correct).length;
    totalWrong += st.wrong.filter((q) => b.qmap.has(q)).length;
  });
  const acc = totalDone ? Math.round((totalRight / totalDone) * 100) : 0;
  const best = d.exams.length ? Math.max(...d.exams.map(pct)) : null;

  const hour = new Date().getHours();
  const greet = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

  const OPEN_KEY = `qb:open-banks:${u.username || u.name}`;
  const openSet = new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]'));
  const cards = banks.map((b, i) => {
    if (!b) return `<div class="bank-card"><p class="muted">题库「${esc(metas[i].title || metas[i].id)}」加载失败</p></div>`;
    const st = store.bankState(d, b.id);
    const total = b.questions.length;
    const done = Object.keys(st.answered).filter((q) => b.qmap.has(q)).length;
    const right = Object.entries(st.answered).filter(([q, a]) => b.qmap.has(q) && a.correct).length;
    const wrong = st.wrong.filter((q) => b.qmap.has(q)).length;
    const fav = st.fav.filter((q) => b.qmap.has(q)).length;
    const mastered = st.mastered.filter((q) => b.qmap.has(q)).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const tc = typeCount(b);
    const color = b.color || '#4f6bff';
    return `
    <article class="bank-card ${openSet.has(b.id) || (draft && draft.bankId === b.id) ? 'open' : ''}" style="--accent:${esc(color)}" data-bank="${esc(b.id)}">
      <button class="bank-head" data-toggle-bank aria-expanded="${openSet.has(b.id) ? 'true' : 'false'}">
        <span class="bank-no">${String(i + 1).padStart(2, '0')}</span>
        <span class="bank-icon ${(b.icon || '').length > 2 ? 'sm' : ''}">${esc(b.icon || b.title.slice(0, 1))}</span>
        <span class="bank-title"><h3>${esc(b.title)}</h3></span>
        ${draft && draft.bankId === b.id ? '<span class="bank-dot" title="有未完成的考试"></span>' : ''}
        <span class="bank-chev">${icon('down')}</span>
      </button>
      <div class="bank-body"><div class="bank-body-inner">
      <div class="bank-desc">
        <p title="${esc(b.description || '')}">${esc(shortDesc(b.description) || `共 ${total} 题`)}</p>
        <button class="icon-btn sm" data-reset="${esc(b.id)}" title="重置该题库的练习记录">${icon('refresh')}</button>
      </div>
      <div class="bank-tags">
        <span class="tag">共 ${total} 题</span>
        ${ALL_TYPES.filter((t) => tc[t]).map((t) => Object.keys(tc).filter((k) => tc[k]).length > 1
          ? `<a class="tag tag-link" href="#/practice/${esc(b.id)}/seq/${t}" title="${TYPE_SHORT[t]}专项练习">${TYPE_SHORT[t]} ${tc[t]}${icon('right')}</a>`
          : `<span class="tag">${TYPE_SHORT[t]} ${tc[t]}</span>`).join('')}
      </div>
      <div class="progress-block">
        <div class="progress-meta"><span>已练习 <b>${done}</b> / ${total}</span><span>${mastered ? `已掌握 <b>${mastered}</b> · ` : ''}正确率 <b>${done ? Math.round((right / done) * 100) : 0}%</b></span></div>
        <div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div>
      </div>
      ${draft && draft.bankId === b.id ? `<a class="resume-banner" href="#/exam/${esc(b.id)}/run">${icon('clock')} ${draft.endAt <= Date.now() ? '模拟考试时间已到，点击交卷查看成绩' : '有一场未完成的模拟考试，点击继续'}</a>` : ''}
      <div class="bank-actions">
        <a class="btn btn-primary" href="#/practice/${esc(b.id)}/seq">${icon('play')} ${st.pos > 0 ? '继续练习' : '顺序练习'}</a>
        <a class="btn btn-soft" href="#/practice/${esc(b.id)}/random">${icon('shuffle')} 随机</a>
        <a class="btn btn-soft" href="#/recite/${esc(b.id)}">${icon('book')} 背题</a>
        <a class="btn btn-soft" href="#/exam/${esc(b.id)}">${icon('clock')} 考试</a>
      </div>
      <div class="bank-links">
        <a href="#/practice/${esc(b.id)}/wrong" class="${wrong ? '' : 'disabled'}">${icon('target')} 错题本 <b>${wrong}</b></a>
        <a href="#/practice/${esc(b.id)}/fav" class="${fav ? '' : 'disabled'}">${icon('star')} 收藏 <b>${fav}</b></a>
        ${videoIndex[b.id]?.length ? `<a href="#/videos/${esc(b.id)}">${icon('play')} 精讲视频 <b>${videoIndex[b.id].length}</b></a>` : ''}
        ${b.exports ? `<a href="javascript:;" data-export="${esc(b.id)}">${icon('download')} 导出</a>` : ''}
      </div>
      </div></div>
    </article>`;
  }).join('');

  $('main').innerHTML = `
    <section class="hello">
      <div>
        <div class="zx-eyebrow">LEARNING SPACE / 学习空间</div>
        <h1>${greet}，${esc(u.name)}</h1>
        <p>${totalDone ? '以题为径，以思为灯。保持节奏，每天进步一点点。' : '从一个题库开始你的第一次练习吧。'}</p>
      </div>
      <div class="hello-poem"><div>厚积而薄发，博观而约取。</div><cite>— 苏轼 · 稼说送张琥</cite></div>
    </section>
    <section class="stats">
      <div class="stat"><div class="stat-ico c1">${icon('edit')}</div><div><span class="stat-no">01</span><span>累计练习</span><b>${totalDone}</b></div></div>
      <div class="stat"><div class="stat-ico c2">${icon('target')}</div><div><span class="stat-no">02</span><span>正确率</span><b>${acc}<small>%</small></b></div></div>
      <div class="stat"><div class="stat-ico c3">${icon('alert')}</div><div><span class="stat-no">03</span><span>待攻克错题</span><b>${totalWrong}</b></div></div>
      <div class="stat"><div class="stat-ico c4">${icon('trophy')}</div><div><span class="stat-no">04</span><span>考试最高分</span><b>${best ?? '—'}</b></div></div>
    </section>
    <div class="section-head"><div><div class="zx-eyebrow">LIBRARY / 题库</div><h2>我的题库</h2></div><span class="muted">${String(banks.filter(Boolean).length).padStart(2, '0')} BANKS</span></div>
    <section class="bank-grid">${cards || '<p class="muted">暂无题库，请用 tools/bankdb.py 导入到 data/bank.db。</p>'}</section>`;

  $$('[data-export]').forEach((el) => el.addEventListener('click', (e) => {
    e.preventDefault();
    const b = banks.find((x) => x && x.id === el.dataset.export);
    if (b) exportDialog(b);
  }));
  $$('[data-toggle-bank]').forEach((btn) => btn.addEventListener('click', () => {
    const card = btn.closest('.bank-card');
    const open = card.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    const id = card.dataset.bank;
    if (open) openSet.add(id); else openSet.delete(id);
    localStorage.setItem(OPEN_KEY, JSON.stringify([...openSet]));
  }));
  $$('.bank-links a.disabled').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast('这里还是空的', 'info'); }));
  $$('[data-reset]').forEach((btn) => btn.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '重置练习记录',
      message: '将清空该题库的练习进度、背题进度、错题本和收藏（考试记录保留）。此操作不可撤销。',
      okText: '重置', danger: true,
    });
    if (!ok) return;
    const dd = store.load();
    store.resetBank(dd, btn.dataset.reset);
    store.save(dd);
    toast('已重置', 'success');
    router();
  }));
}

/* =========================================================
 * 题目渲染（练习 / 考试 / 回顾共用）
 * ======================================================= */
/* ---------- 选项乱序 ----------
 * perm[j] = 第 j 个显示位置对应的原选项下标。作答/判分始终使用原题字母，
 * 仅显示字母与顺序改变，因此错题本、统计、解析不受影响。 */
const NO_SHUFFLE_RE = /以上|上述|都(?:对|不对|正确|错误|不正确)|全部(?:正确|错误)|all of the above|none of the above|both/i;
function canShuffle(q) {
  return (q.type === 'single' || q.type === 'multiple') && q.options?.length > 2 && !q.options.some((o) => NO_SHUFFLE_RE.test(o));
}
function makePerm(q) {
  if (!canShuffle(q)) return null;
  const idxs = q.options.map((_, i) => i);
  for (let n = 0; n < 5; n++) {
    const p = shuffle(idxs);
    if (p.some((v, i) => v !== i)) return p;
  }
  return null;
}
const dispLetter = (perm, k) => (perm ? letter(perm.indexOf(k.charCodeAt(0) - 65)) : k);
const toDisp = (perm, s) => (perm ? s.split('').map((c) => dispLetter(perm, c)).sort().join('') : s);

/* ---------- 作答框：填空 / 计算 / 解答（含手写入口） ---------- */
const INK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const inkBtn = (kind, label = '手写') => `<button type="button" class="ink-btn" data-ink="${kind}" title="${kind === 'math' ? '手写公式，自动转成 LaTeX' : '手写文字，自动识别'}">${INK_ICON}<span>${label}</span></button>`;
/** 解答题作答预览：每行一步，$…$ 为公式 */
function essayPreview(text) {
  const lines = String(text || '').split('\n').filter((l) => l.trim());
  if (!lines.length) return '<span class="muted">作答预览：逐行书写的步骤会在这里排版</span>';
  return lines.map((l, i) => `<div class="essay-line"><em>${i + 1}</em><div>${rich(l, true)}</div></div>`).join('');
}
const KIT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 7V4H6l6 8-6 8h12v-3"/></svg>';
const kitBtn = () => `<button type="button" class="ink-btn kit-btn" data-texkit-toggle title="公式快捷工具：常用符号、希腊字母、分式根式、积分求和、矩阵等，点一下插入">${KIT_ICON}<span>公式工具</span></button>`;
const kitHost = '<div class="texkit" data-texkit hidden></div>';
const texTip = '<span class="tex-tip">输入 <code>\\</code> 加命令（如 <code>\\del</code>）弹出补全，<kbd>Tab</kbd> 补全 / 跳到下一个空位</span>';
const calcPreview = (v) => (v ? texSpan(v, true) : '<span class="muted">结果预览</span>');
function answerBox(q, sel, revealed, ok) {
  const state = revealed ? (ok === true ? 'correct' : ok === false ? 'wrong' : 'pending') : '';
  if (q.type === 'essay') {
    return `
      <div class="essay-wrap ${state}">
        ${revealed ? '' : `<div class="essay-tools">${inkBtn('math', '手写公式')}${inkBtn('text', '手写文字')}${kitBtn()}<span class="essay-tip">一行一步 · 公式用 <code>$…$</code> 包裹，工具与补全会自动加上</span></div>${kitHost}`}
        ${revealed ? '' : `<textarea class="essay-input" data-fill data-essay rows="5" spellcheck="false" placeholder="写出解题步骤，每行一步。例如：\n设 $f(x)=x^2$\n则 $f'(x)=2x$">${esc(sel)}</textarea>`}
        <div class="essay-preview" data-essay-preview>${revealed && !sel ? '<span class="muted">未作答</span>' : essayPreview(sel)}</div>
      </div>`;
  }
  if (q.type === 'calc') {
    return `
      <div class="calc-wrap ${state}">
        <div class="calc-row">
          <span class="calc-label">答</span>
          <input class="fill-input calc-input" data-fill data-calc type="text" autocomplete="off" spellcheck="false" placeholder="输入最终结果（LaTeX），或点右侧手写" value="${esc(sel)}" ${revealed ? 'disabled' : ''} />
          ${revealed ? '' : inkBtn('math')}
        </div>
        ${revealed ? '' : `<div class="tex-bar">${kitBtn()}${texTip}</div>${kitHost}`}
        <div class="calc-preview" data-calc-preview>${calcPreview(sel)}</div>
      </div>`;
  }
  return `
      <div class="fill-wrap ${state} ${revealed ? '' : 'has-ink'}">
        <input class="fill-input" data-fill ${q.texFill ? 'data-calc' : ''} type="text" autocomplete="off" spellcheck="false" placeholder="${q.texFill ? '输入公式（LaTeX），或点右侧手写' : '在此输入答案，按 Enter 确认'}" value="${esc(sel)}" ${revealed ? 'disabled' : ''} />
        ${revealed ? '' : inkBtn(q.texFill ? 'math' : 'text')}
      </div>
      ${q.texFill && !revealed ? `<div class="tex-bar">${kitBtn()}${texTip}</div>${kitHost}<div class="calc-preview slim" data-calc-preview>${calcPreview(sel)}</div>` : ''}`;
}

function renderQuestion(q, { index, total, sel = '', revealed = false, fav = false, flagged = false, showFlag = false, showFav = true, recite = false, hidden = false, mastered = false, perm = null, grade = null }) {
  const multi = q.type === 'multiple';
  const fill = q.type === 'fill';
  const calc = q.type === 'calc';
  const essay = q.type === 'essay';
  const typed = fill || calc || essay;
  if (recite) return renderRecite(q, { index, total, fav, hidden, mastered });
  const opts = typed ? answerBox(q, sel, revealed, essay ? grade : (revealed ? isCorrect(q, sel) : null)) : (perm || q.options.map((_, i) => i)).map((i, j) => {
    const text = q.options[i];
    const k = letter(i);
    const chosen = sel.includes(k);
    const isAns = q.answer.includes(k);
    let cls = chosen ? 'selected' : '';
    let mark = '';
    if (revealed) {
      if (isAns && chosen) { cls = 'correct'; mark = icon('check'); }
      else if (isAns) { cls = 'missed'; mark = icon('check'); }
      else if (chosen) { cls = 'wrong'; mark = icon('x'); }
      else cls = 'dim';
    }
    return `
      <button class="opt ${cls} ${multi ? 'multi' : ''}" data-key="${k}" ${revealed ? 'disabled' : ''}>
        <span class="opt-key">${letter(j)}</span>
        <span class="opt-text">${rich(text, q.math)}</span>
        <span class="opt-mark">${mark}</span>
      </button>`;
  }).join('');
  const imgs = q.images?.length ? `<div class="q-images">${q.images.map((src) => `
      <button class="q-img" data-zoom="${esc(src)}" title="点击放大"><img src="${esc(src)}" alt="题目配图" loading="lazy" /></button>`).join('')}</div>` : '';
  const showAns = (v) => (q.type === 'judge' ? esc(q.options[v === 'A' ? 0 : 1]) : calc ? texSpan(v) : fill ? (q.texFill && !/^\s*\$/.test(v) ? texSpan(v) : q.math ? rich(v, true) : esc(v)) : toDisp(perm, v));

  let feedback = '';
  if (revealed && essay) {
    const g = grade;
    feedback = `
      <div class="feedback ${g === true ? 'ok' : g === false ? 'bad' : 'self'}">
        <div class="feedback-head">
          <span class="feedback-ico">${g === true ? icon('check') : g === false ? icon('x') : icon('edit')}</span>
          <strong>${g === true ? '自评：答对' : g === false ? '自评：未答对' : '对照参考答案，给自己判分'}</strong>
        </div>
        <div class="ref-answer"><div class="analysis-title">参考答案</div><div class="ref-body">${richParas(q.answer, true)}</div></div>
        ${g == null ? `<div class="self-grade">
          <button class="btn btn-ok-soft" data-self="1">${icon('check')}<span>我答对了</span></button>
          <button class="btn btn-bad-soft" data-self="0">${icon('x')}<span>没答对，加入错题</span></button>
        </div>` : ''}
        ${q.analysis ? `<div class="analysis"><div class="analysis-title">解析</div><div class="analysis-body">${richParas(q.analysis, true)}</div></div>` : ''}
      </div>`;
  } else if (revealed) {
    const ok = isCorrect(q, sel);
    const unanswered = !sel;
    feedback = `
      <div class="feedback ${ok ? 'ok' : 'bad'}">
        <div class="feedback-head">
          <span class="feedback-ico">${ok ? icon('check') : icon('x')}</span>
          <strong>${ok ? '回答正确' : unanswered ? '未作答' : '回答错误'}</strong>
          <span class="feedback-ans">正确答案 <b>${calc ? q.answers.map(showAns).join(' 或 ') : fill ? fillAnswers(q).slice(0, q.texFill ? 1 : 2).map(showAns).join(' 或 ') : showAns(q.answer)}</b>${sel && !ok && !essay ? `，你的答案 <b>${showAns(sel)}</b>` : ''}</span>
        </div>
        ${perm ? `<div class="perm-note">${icon('shuffle')} 选项已乱序，原题答案为 <b>${esc(q.answer)}</b>${q.analysis ? '，解析中的选项字母按原题顺序' : ''}</div>` : ''}
        ${q.analysis ? `<div class="analysis"><div class="analysis-title">解析</div><div class="analysis-body">${richParas(q.analysis, q.math)}</div></div>` : ''}
      </div>`;
  }

  return `
    <article class="q-card zx-frame" data-qid="${esc(q.id)}">
      <div class="q-meta">
        <span class="badge badge-${q.type}">${TYPE_LABEL[q.type] || '题目'}</span>
        <span class="q-no"><b>${index + 1}</b><span>/ ${total}</span></span>
        ${q.chapter ? `<span class="q-chapter">${esc(q.chapter)}</span>` : ''}
        <span class="q-spacer"></span>
        ${showFlag ? `<button class="chip-btn ${flagged ? 'on flag' : ''}" data-flag title="标记，稍后检查 (M)">${icon('flag')}<span>${flagged ? '已标记' : '标记'}</span></button>` : ''}
        ${showFav ? `<button class="chip-btn ${fav ? 'on fav' : ''}" data-fav title="收藏 (F)">${icon('star')}<span>${fav ? '已收藏' : '收藏'}</span></button>` : ''}
      </div>
      <div class="q-text">${rich(q.question, q.math)}</div>
      ${imgs}
      ${multi && !revealed ? '<div class="q-hint">多选题：选择所有正确选项后点击「提交答案」</div>' : ''}
      ${fill && !revealed ? `<div class="q-hint">填空题：不区分大小写，多余空格会被忽略${q.math ? '；公式答案按数学等价判断' : ''}，可点「手写」直接写</div>` : ''}
      ${calc && !revealed ? '<div class="q-hint">计算题：写出最终结果即可，按数学等价自动判分（如 \\frac{1}{2} 与 0.5 视为相同）</div>' : ''}
      ${essay && !revealed ? '<div class="q-hint">解答题：逐行写出解题过程，公式可手写识别；提交后对照参考答案自评</div>' : ''}
      <div class="options">${opts}</div>
      ${feedback}
    </article>`;
}

/** 背题模式：直接展示正确答案与解析（可遮挡） */
/** 去掉 $ 与空白后比较，用于合并显示上完全相同的写法（如 $3$ 与 3） */
const ansKey = (a) => String(a).replace(/\$/g, '').replace(/\\[dt]frac/g, '\\frac').replace(/\s+/g, '').toLowerCase();
function uniqAnswers(list) {
  const seen = new Set();
  return list.filter((a) => { const k = ansKey(a); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}
function reciteAnswerHTML(q) {
  const math = !!q.math;
  const show = (a) => (q.type === 'calc' || (q.texFill && !/^\s*\$/.test(a)) ? texSpan(a) : math ? rich(a, true) : esc(a));
  // 主答案若整体是一个公式，用 \displaystyle 放大（分数等不再挤成小字）
  const showMain = (a) => {
    const m = String(a).trim().match(/^\$([^$]+)\$$/);
    const tex = m ? m[1] : (q.type === 'calc' || (q.texFill && !/\$/.test(a))) ? String(a) : null;
    return tex != null ? texSpan(`\\displaystyle ${tex}`) : show(a);
  };
  if (q.type === 'essay') return `<div class="ra-essay">${richParas(q.answer, true)}</div>`;
  const all = uniqAnswers(q.type === 'calc' ? (q.answers || [q.answer]) : fillAnswers(q));
  const [main, ...alts] = all;
  // 非公式的多空填空（空格分隔），逐空编号显示
  const blanks = !math && q.type === 'fill' && /\S\s+\S/.test(main) ? main.trim().split(/\s+/) : null;
  const mainHTML = blanks
    ? `<div class="ra-blanks">${blanks.map((x, i) => `<span class="ra-blank"><i>${i + 1}</i>${esc(x)}</span>`).join('')}</div>`
    : `<div class="ra-main">${showMain(main)}</div>`;
  const altHTML = alts.length ? `
      <div class="ra-alts"><span class="ra-alts-label">也可写作</span><div class="ra-chips">${alts.map((a) => `<span class="ra-chip">${show(a)}</span>`).join('')}</div></div>` : '';
  return mainHTML + altHTML;
}
function renderRecite(q, { index, total, fav, hidden, mastered }) {
  const multi = q.type === 'multiple';
  const typed = q.type === 'fill' || q.type === 'calc' || q.type === 'essay';
  const opts = typed
    ? ''
    : q.options.map((text, i) => {
      const k = letter(i);
      const isAns = q.answer.includes(k);
      const cls = hidden ? '' : isAns ? 'correct' : 'dim';
      return `
      <div class="opt ${cls} ${multi ? 'multi' : ''}">
        <span class="opt-key">${k}</span>
        <span class="opt-text">${rich(text, q.math)}</span>
        <span class="opt-mark">${!hidden && isAns ? icon('check') : ''}</span>
      </div>`;
    }).join('');
  const imgs = q.images?.length ? `<div class="q-images">${q.images.map((src) => `
      <button class="q-img" data-zoom="${esc(src)}" title="点击放大"><img src="${esc(src)}" alt="题目配图" loading="lazy" /></button>`).join('')}</div>` : '';
  const choiceAns = q.type === 'judge' ? esc(q.options[q.answer === 'A' ? 0 : 1]) : esc(q.answer);
  const foot = hidden
    ? `<button class="reveal-btn" data-reveal>${icon('eye')}<span>显示答案</span><kbd>空格</kbd></button>`
    : `<div class="feedback recite ${typed ? 'recite-typed' : ''}">
        <div class="feedback-head">
          <span class="feedback-ico">${icon('book')}</span>
          <strong>${q.type === 'essay' ? '参考答案' : '答案'}</strong>
          ${typed ? '' : `<span class="feedback-ans"><b class="recite-ans">${choiceAns}</b></span>`}
        </div>
        ${typed ? `<div class="recite-answer">${reciteAnswerHTML(q)}</div>` : ''}
        ${q.analysis ? `<div class="analysis"><div class="analysis-title">解析</div><div class="analysis-body">${richParas(q.analysis, q.math)}</div></div>` : ''}
      </div>`;
  return `
    <article class="q-card zx-frame recite-card ${mastered ? 'is-mastered' : ''}" data-qid="${esc(q.id)}">
      <div class="q-meta">
        <span class="badge badge-${q.type}">${TYPE_LABEL[q.type] || '题目'}</span>
        <span class="q-no"><b>${index + 1}</b><span>/ ${total}</span></span>
        ${q.chapter ? `<span class="q-chapter">${esc(q.chapter)}</span>` : ''}
        <span class="q-spacer"></span>
        <button class="chip-btn ${mastered ? 'on ok' : ''}" data-master title="标记为已掌握 (S)">${icon('check')}<span>${mastered ? '已掌握' : '掌握'}</span></button>
        <button class="chip-btn ${fav ? 'on fav' : ''}" data-fav title="收藏 (F)">${icon('star')}<span>${fav ? '已收藏' : '收藏'}</span></button>
      </div>
      <div class="q-text">${rich(q.question, q.math)}</div>
      ${imgs}
      ${opts ? `<div class="options">${opts}</div>` : ''}
      ${foot}
    </article>`;
}


/* ---------- 左右滑动切题（跟手拖动 + 过渡动画） ---------- */
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** 新题目从切换方向滑入：dir=1 下一题（从右侧进入），-1 上一题 */
function slideIn(wrap, dir) {
  const card = wrap?.firstElementChild;
  if (!card || !dir || reduceMotion() || !card.animate) return;
  card.style.animation = 'none';
  card.animate(
    [{ transform: `translateX(${dir > 0 ? 56 : -56}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
}
/** 在题目区域绑定滑动：can(dir) 判断能否切换，move(dir) 执行切换（应调用 render + slideIn） */
function bindSwipe(wrap, { can, move }) {
  let x0 = 0, y0 = 0, t0 = 0, dx = 0, lock = null, card = null, busy = false;
  const W = () => wrap.clientWidth || window.innerWidth;
  const skip = (t) => t.closest?.('input, textarea, .q-img, .lightbox');
  const start = (e) => {
    if (busy || e.touches.length !== 1 || skip(e.target)) { lock = 'n'; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); dx = 0; lock = null;
    card = wrap.firstElementChild;
  };
  const moveH = (e) => {
    if (lock === 'n' || !card) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (lock === null) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      lock = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
      if (lock === 'x') { card.style.transition = 'none'; card.style.animation = 'none'; card.style.willChange = 'transform'; }
    }
    if (lock !== 'x') return;
    if (e.cancelable) e.preventDefault();
    dx = mx;
    const edge = !can(dx < 0 ? 1 : -1);
    const off = edge ? dx * 0.22 : dx; // 到头了：阻尼回弹
    card.style.transform = `translateX(${off}px) rotate(${off / W() * 3}deg)`;
    card.style.opacity = String(edge ? 1 : Math.max(0.35, 1 - Math.abs(off) / W() * 0.7));
  };
  const end = () => {
    if (lock !== 'x' || !card) { lock = null; return; }
    lock = null;
    const dir = dx < 0 ? 1 : -1;
    const fast = Math.abs(dx) > 40 && Date.now() - t0 < 260;
    const c = card; card = null;
    if ((Math.abs(dx) > Math.min(90, W() * 0.24) || fast) && can(dir)) {
      busy = true;
      c.style.transition = 'transform .2s cubic-bezier(.4,0,.6,1), opacity .2s';
      c.style.transform = `translateX(${-dir * W()}px) rotate(${-dir * 4}deg)`;
      c.style.opacity = '0';
      setTimeout(() => { busy = false; move(dir); }, 190);
    } else {
      c.style.transition = 'transform .3s cubic-bezier(.2,.9,.3,1.2), opacity .3s';
      c.style.transform = ''; c.style.opacity = '';
      setTimeout(() => { c.style.transition = ''; c.style.willChange = ''; }, 320);
    }
  };
  wrap.addEventListener('touchstart', start, { passive: true });
  wrap.addEventListener('touchmove', moveH, { passive: false });
  wrap.addEventListener('touchend', end, { passive: true });
  wrap.addEventListener('touchcancel', end, { passive: true });
}

const TYPE_SHORT = { single: '单选', multiple: '多选', judge: '判断', fill: '填空', calc: '计算', essay: '解答' };
/** 题型筛选标签：全部 / 单选 / 多选 / 判断（题库只有一种题型时不显示） */
function typeTabsHTML(bank, base, qtype, href, inline = false) {
  const kinds = ALL_TYPES.filter((t) => bank.questions.some((q) => q.type === t));
  if (kinds.length < 2) return '';
  const cnt = (t) => base.filter((q) => q.type === t).length;
  const tab = (t, label, n) => `<a class="tab ${(t || undefined) === qtype ? 'active' : ''} ${n ? '' : 'empty'}" href="${href(t)}">${label} <small>${n}</small></a>`;
  const html = `<div class="tabs">${tab('', '全部题型', base.length)}${kinds.map((t) => tab(t, TYPE_SHORT[t], cnt(t))).join('')}</div>`;
  return inline ? `<div class="tabs-gap"></div>${html}` : `<div class="recite-tabs type-tabs">${html}</div>`;
}

function sheetHTML(items, currentIdx, types = null) {
  // items: [{state:'correct'|'wrong'|'answered'|'', flagged}]；types: 与 items 对应的题型，用于按题型分组
  const cell = (it, i) => `
    <button class="sheet-cell ${it.state} ${i === currentIdx ? 'current' : ''} ${it.flagged ? 'flagged' : ''}" data-goto="${i}">${i + 1}</button>`;
  const kinds = types ? [...new Set(types)] : [];
  if (kinds.length < 2) return items.map(cell).join('');
  const order = { single: 0, multiple: 1, judge: 2, fill: 3, calc: 4, essay: 5 };
  kinds.sort((x, y) => (order[x] ?? 9) - (order[y] ?? 9));
  return kinds.map((t) => {
    const idxs = types.map((tp, i) => (tp === t ? i : -1)).filter((i) => i >= 0);
    const done = idxs.filter((i) => items[i].state).length;
    return `<div class="sheet-group" data-group="${t}"><span>${TYPE_LABEL[t] || t}</span><em>${done}/${idxs.length}</em></div>${idxs.map((i) => cell(items[i], i)).join('')}`;
  }).join('');
}

/** 统一的键盘快捷键绑定 */
function bindKeys(handler) {
  const fn = (e) => {
    if (e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('.modal-mask')) return;
    handler(e);
  };
  document.addEventListener('keydown', fn);
  onCleanup(() => document.removeEventListener('keydown', fn));
}

function keyToOption(e, q, perm = null) {
  if (!q.options?.length || q.type === 'fill' || q.type === 'calc' || q.type === 'essay') return null;
  const k = e.key.toUpperCase();
  let j = -1;
  if (/^[1-9]$/.test(k)) j = Number(k) - 1;
  else if (/^[A-J]$/.test(k)) j = k.charCodeAt(0) - 65;
  if (j < 0 || j >= q.options.length) return null;
  return letter(perm ? perm[j] : j);
}

/* 导出题库（docx / pdf，含答案与解析） */
function exportDialog(b) {
  const ex = b.exports;
  const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const file = (ext) => `${b.title.replace(/[\\/:*?"<>|\s]+/g, '_')}.${ext}`;
  const wrap = document.createElement('div');
  wrap.className = 'modal-mask';
  wrap.innerHTML = `
    <div class="modal export-modal" role="dialog" aria-modal="true">
      <h3 class="modal-title">导出题库</h3>
      <p class="muted export-sub">${esc(b.title)} · ${b.questions.length} 题，含答案与解析${b.questions.some((q) => q.images.length) ? '及配图' : ''}</p>
      <div class="export-opts">
        <a class="export-opt" href="${esc(ex.docx)}" download="${esc(file('docx'))}">
          <span class="export-ico doc">W</span>
          <span><b>Word 文档</b><small>.docx · ${size(ex.docxSize || 0)} · 可编辑</small></span>
          ${icon('download')}
        </a>
        <a class="export-opt" href="${esc(ex.pdf)}" download="${esc(file('pdf'))}">
          <span class="export-ico pdf">PDF</span>
          <span><b>PDF 文档</b><small>.pdf · ${size(ex.pdfSize || 0)} · 适合打印</small></span>
          ${icon('download')}
        </a>
      </div>
      <div class="modal-actions"><button class="btn btn-ghost" data-act="close">关闭</button></div>
    </div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  const close = () => { wrap.classList.remove('show'); document.removeEventListener('keydown', onKey, true); setTimeout(() => wrap.remove(), 200); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-act="close"]')) close();
    else if (e.target.closest('.export-opt')) { toast('开始下载…', 'success'); setTimeout(close, 300); }
  });
}

/* 禁止双指缩放 / 双击缩放（iOS Safari 会忽略 user-scalable=no） */
['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

/* 图片放大查看 */
function openLightbox(src) {
  const el = document.createElement('div');
  el.className = 'lightbox';
  el.innerHTML = `<img src="${esc(src)}" alt="" /><button class="icon-btn lightbox-close" title="关闭">${icon('x')}</button>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const close = () => { el.classList.remove('show'); document.removeEventListener('keydown', onKey, true); setTimeout(() => el.remove(), 200); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  el.addEventListener('click', close);
}
document.addEventListener('click', (e) => {
  const z = e.target.closest?.('[data-zoom]');
  if (z) openLightbox(z.dataset.zoom);
});

/* =========================================================
 * 练习模式
 * ======================================================= */
const MODE_NAME = { seq: '顺序练习', random: '随机练习', wrong: '错题本', fav: '我的收藏' };

async function viewPractice(bankId, mode, qtype) {
  const bank = await getBank(bankId);
  let d = store.load();
  let st = store.bankState(d, bankId);

  let base;
  if (mode === 'seq' || mode === 'random') base = bank.questions;
  else if (mode === 'wrong') base = st.wrong.map((id) => bank.qmap.get(id)).filter(Boolean);
  else base = st.fav.map((id) => bank.qmap.get(id)).filter(Boolean);
  let list = qtype ? base.filter((q) => q.type === qtype) : base;
  if (mode === 'random') list = shuffle(list);
  const typeTabs = typeTabsHTML(bank, base, qtype, (t) => `#/practice/${esc(bankId)}/${mode}${t ? `/${t}` : ''}`);

  if (!list.length && qtype && base.length) {
    app.innerHTML = shell(`
      <div class="quiz-top">
        <a class="icon-btn" href="#/" title="返回">${icon('back')}</a>
        <div class="quiz-title"><h2>${esc(bank.title)}</h2><span class="pill">${MODE_NAME[mode]} · ${TYPE_SHORT[qtype]}</span></div>
      </div>
      ${typeTabs}
      <div class="empty">
        <div class="empty-ico">${icon('book')}</div>
        <h3>这里没有${TYPE_LABEL[qtype]}</h3><p>换个题型看看吧。</p>
        <a class="btn btn-primary" href="#/practice/${esc(bankId)}/${mode}">查看全部题型</a>
      </div>`, { wide: true });
    bindShell();
    return;
  }
  if (!list.length) {
    app.innerHTML = shell(`
      <div class="empty">
        <div class="empty-ico">${mode === 'wrong' ? icon('trophy') : icon('star')}</div>
        <h3>${mode === 'wrong' ? '错题本是空的' : '还没有收藏题目'}</h3>
        <p>${mode === 'wrong' ? '太棒了！目前没有待攻克的错题。' : '练习时点击题目右上角的「收藏」即可加入这里。'}</p>
        <a class="btn btn-primary" href="#/practice/${esc(bankId)}/seq">去练习</a>
      </div>`);
    bindShell();
    return;
  }

  const session = list.map((q) => ({ sel: '', revealed: false, grade: null, perm: d.settings.shuffleOpts ? makePerm(q) : null }));
  // 解答题按自评判对错，其余按答案判分
  const right = (q, x) => (q.type === 'essay' ? x.grade === true : isCorrect(q, x.sel));
  st.typePos ||= {};
  const getPos = () => (qtype ? st.typePos[qtype] || 0 : st.pos);
  const setPos = (s, v) => { if (qtype) { s.typePos ||= {}; s.typePos[qtype] = v; } else s.pos = v; };
  let idx = mode === 'seq' ? Math.min(getPos(), list.length - 1) : 0;
  let sessionRight = 0, sessionDone = 0;

  app.innerHTML = shell(`
    <div class="quiz-top">
      <a class="icon-btn" href="#/" title="返回">${icon('back')}</a>
      <div class="quiz-title"><h2>${esc(bank.title)}</h2><span class="pill">${MODE_NAME[mode]}${qtype ? ` · ${TYPE_SHORT[qtype]}` : ''}</span></div>
      <div class="quiz-top-right">
        <label class="switch" title="打乱单选/多选题的选项顺序"><input type="checkbox" data-shuffleopts ${d.settings.shuffleOpts ? 'checked' : ''}/><span class="switch-track"></span><span class="switch-label">选项乱序</span></label>
        <label class="switch" title="答对后自动跳到下一题"><input type="checkbox" data-autonext ${d.settings.autoNext ? 'checked' : ''}/><span class="switch-track"></span><span class="switch-label">自动下一题</span></label>
      </div>
    </div>
    ${typeTabs}
    <div class="quiz-progress"><div class="progress thin"><div class="progress-bar" data-pbar></div></div><span data-ptext></span></div>
    <div class="quiz-layout">
      <section class="quiz-main">
        <div data-qwrap></div>
        <div class="quiz-nav">
          <button class="btn btn-ghost" data-prev>${icon('left')} 上一题</button>
          <button class="btn btn-primary btn-wide" data-primary></button>
          <button class="btn btn-ghost" data-next>下一题 ${icon('right')}</button>
        </div>
        <p class="swipe-tip">${icon('left')} 左右滑动切换题目 ${icon('right')}</p>
        <p class="kbd-tip">${icon('keyboard')} 快捷键：<kbd>A</kbd>–<kbd>D</kbd> 或 <kbd>1</kbd>–<kbd>4</kbd> 选择，<kbd>Enter</kbd> 提交 / 下一题，<kbd>←</kbd> <kbd>→</kbd> 切换，<kbd>F</kbd> 收藏</p>
      </section>
      <aside class="sheet" data-sheet>
        <div class="sheet-head"><h4>答题卡</h4><button class="icon-btn sm sheet-close" data-sheet-close>${icon('x')}</button></div>
        <div class="sheet-stats" data-sstats></div>
        <div class="sheet-grid" data-sgrid></div>
        <div class="sheet-legend">
          <span><i class="lg correct"></i>正确</span><span><i class="lg wrong"></i>错误</span><span><i class="lg"></i>未答</span>
        </div>
      </aside>
    </div>
    <button class="fab" data-sheet-open>${icon('grid')}<span>答题卡</span></button>
    <div class="sheet-mask" data-sheet-close></div>
  `, { wide: true });
  bindShell();

  const autoNextBox = $('[data-autonext]');
  autoNextBox.addEventListener('change', () => {
    d = store.load();
    d.settings.autoNext = autoNextBox.checked;
    store.save(d);
  });

  const shufBox = $('[data-shuffleopts]');
  shufBox.addEventListener('change', () => {
    d = store.load();
    d.settings.shuffleOpts = shufBox.checked;
    store.save(d);
    // 未作答的题目立即按新设置重排；已作答的保持不变
    list.forEach((q, i) => { if (!session[i].revealed && !session[i].sel) session[i].perm = shufBox.checked ? makePerm(q) : null; });
    toast(shufBox.checked ? '已开启选项乱序' : '已关闭选项乱序', 'info');
    render();
  });

  let autoTimer = null;
  onCleanup(() => clearTimeout(autoTimer));

  function render() {
    const q = list[idx];
    const s = session[idx];
    d = store.load();
    st = store.bankState(d, bankId);
    $('[data-qwrap]').innerHTML = renderQuestion(q, {
      index: idx, total: list.length, sel: s.sel, revealed: s.revealed, fav: st.fav.includes(q.id), perm: s.perm, grade: s.grade,
    });
    const primary = $('[data-primary]');
    if (s.revealed && q.type === 'essay' && s.grade == null) {
      primary.innerHTML = '请先自评';
      primary.disabled = true;
    } else if (s.revealed) {
      primary.innerHTML = idx < list.length - 1 ? `下一题 ${icon('right')}` : '完成练习';
      primary.disabled = false;
    } else {
      primary.innerHTML = q.type === 'essay' ? '提交，查看参考答案' : '提交答案';
      primary.disabled = !s.sel;
    }
    $('[data-prev]').disabled = idx === 0;
    $('[data-next]').disabled = idx === list.length - 1;

    const doneCount = session.filter((x, i) => x.revealed && (list[i].type !== 'essay' || x.grade != null)).length;
    $('[data-pbar]').style.width = `${((idx + 1) / list.length) * 100}%`;
    $('[data-ptext]').textContent = `${idx + 1} / ${list.length}`;
    $('[data-sgrid]').innerHTML = sheetHTML(
      session.map((x, i) => ({ state: x.revealed && (list[i].type !== 'essay' || x.grade != null) ? (right(list[i], x) ? 'correct' : 'wrong') : '' })), idx, list.map((x) => x.type)
    );
    $('[data-sstats]').innerHTML = `
      <div><b>${doneCount}</b><span>本次已答</span></div>
      <div><b class="ok">${sessionRight}</b><span>答对</span></div>
      <div><b class="bad">${sessionDone - sessionRight}</b><span>答错</span></div>`;
    $('.sheet-cell.current')?.scrollIntoView({ block: 'nearest' });

    if (mode === 'seq') {
      setPos(st, idx);
      store.save(d);
    }
    focusFill();
  }

  function focusFill() {
    const inp = $('[data-fill]');
    if (inp && !inp.disabled && window.matchMedia('(pointer: fine)').matches) inp.focus();
  }
  app.addEventListener('input', onInput);
  onCleanup(() => app.removeEventListener('input', onInput));
  function onInput(e) {
    if (!e.target.matches('[data-fill]')) return;
    session[idx].sel = e.target.value.trim();
    $('[data-primary]').disabled = !session[idx].sel;
  }
  app.addEventListener('keydown', onFillKey);
  onCleanup(() => app.removeEventListener('keydown', onFillKey));
  function onFillKey(e) {
    if (!e.target.matches('[data-fill]') || e.key !== 'Enter' || e.isComposing) return;
    if (e.target.matches('textarea') && !(e.ctrlKey || e.metaKey)) return; // 解答题：Enter 换行，Ctrl+Enter 提交
    e.preventDefault();
    submit();
  }

  function choose(k) {
    const q = list[idx];
    const s = session[idx];
    if (s.revealed) return;
    if (q.type === 'multiple') {
      s.sel = s.sel.includes(k) ? s.sel.replace(k, '') : (s.sel + k).split('').sort().join('');
      render();
    } else {
      s.sel = k;
      submit();
    }
  }

  function submit() {
    const q = list[idx];
    const s = session[idx];
    if (s.revealed || !s.sel) return;
    s.revealed = true;
    if (q.type === 'essay') { render(); $('.feedback')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const ok = isCorrect(q, s.sel);
    sessionDone++;
    if (ok) sessionRight++;
    d = store.load();
    store.recordAnswer(d, bankId, q.id, s.sel, ok, { fromWrongBook: mode === 'wrong' });
    store.save(d);
    render();
    if (!ok) $('.feedback')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (ok && autoNextBox.checked && idx < list.length - 1) {
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => { if (session[idx] === s) move(1); }, 750);
    }
  }

  /** 解答题自评 */
  function selfGrade(ok) {
    const q = list[idx];
    const s = session[idx];
    if (q.type !== 'essay' || !s.revealed || s.grade != null) return;
    s.grade = ok;
    sessionDone++;
    if (ok) sessionRight++;
    d = store.load();
    store.recordAnswer(d, bankId, q.id, s.sel, ok, { fromWrongBook: mode === 'wrong' });
    store.save(d);
    toast(ok ? '已记为答对' : '已加入错题本', ok ? 'success' : 'info', 1200);
    render();
  }

  function move(delta) {
    const n = idx + delta;
    if (n < 0 || n >= list.length) return;
    clearTimeout(autoTimer);
    idx = n;
    render();
    slideIn($('[data-qwrap]'), delta);
    closeSheet();
  }
  bindSwipe($('[data-qwrap]'), { can: (dir) => idx + dir >= 0 && idx + dir < list.length, move });

  async function finish() {
    const msg = `本次共作答 <b>${sessionDone}</b> 题，答对 <b>${sessionRight}</b> 题${sessionDone ? `，正确率 <b>${Math.round((sessionRight / sessionDone) * 100)}%</b>` : ''}。`;
    if (mode === 'seq') { d = store.load(); setPos(store.bankState(d, bankId), 0); store.save(d); }
    await confirmDialog({ title: '练习完成 🎉', message: msg, okText: '返回首页', cancelText: '' });
    go('#/');
  }

  const openSheet = () => document.body.classList.add('sheet-open');
  const closeSheet = () => document.body.classList.remove('sheet-open');

  app.addEventListener('click', onClick);
  onCleanup(() => { app.removeEventListener('click', onClick); closeSheet(); });
  function onClick(e) {
    const t = e.target;
    const opt = t.closest('.opt');
    if (opt && !opt.disabled) return choose(opt.dataset.key);
    const sg = t.closest('[data-self]');
    if (sg) return selfGrade(sg.dataset.self === '1');
    if (t.closest('[data-primary]')) {
      if (session[idx].revealed) return idx < list.length - 1 ? move(1) : finish();
      return submit();
    }
    if (t.closest('[data-prev]')) return move(-1);
    if (t.closest('[data-next]')) return move(1);
    const g = t.closest('[data-goto]');
    if (g) { idx = Number(g.dataset.goto); clearTimeout(autoTimer); render(); closeSheet(); return; }
    if (t.closest('[data-fav]')) return fav();
    if (t.closest('[data-sheet-open]')) return openSheet();
    if (t.closest('[data-sheet-close]')) return closeSheet();
  }

  function fav() {
    d = store.load();
    const on = store.toggleFav(d, bankId, list[idx].id);
    store.save(d);
    toast(on ? '已加入收藏' : '已取消收藏', on ? 'success' : 'info', 1200);
    render();
  }

  bindKeys((e) => {
    const q = list[idx];
    if (e.key === 'ArrowLeft') return move(-1);
    if (e.key === 'ArrowRight') return move(1);
    if (e.key === 'Enter') {
      e.preventDefault();
      if (session[idx].revealed && q.type === 'essay' && session[idx].grade == null) return;
      if (session[idx].revealed) return idx < list.length - 1 ? move(1) : finish();
      return submit();
    }
    if (e.key.toLowerCase() === 'f') return fav();
    const k = keyToOption(e, q, session[idx].perm);
    if (k) choose(k);
  });

  render();
}

/* =========================================================
 * 背题模式
 * ======================================================= */
const RECITE_SCOPE = { all: '全部', todo: '未掌握', wrong: '错题', fav: '收藏' };

async function viewRecite(bankId, scope = 'all', qtype) {
  const bank = await getBank(bankId);
  let d = store.load();
  let st = store.bankState(d, bankId);
  const mastered = new Set(st.mastered.filter((id) => bank.qmap.has(id)));

  const pick = (sc) => {
    if (sc === 'wrong') return st.wrong.map((id) => bank.qmap.get(id)).filter(Boolean);
    if (sc === 'fav') return st.fav.map((id) => bank.qmap.get(id)).filter(Boolean);
    if (sc === 'todo') return bank.questions.filter((q) => !mastered.has(q.id));
    return bank.questions;
  };
  const byType = (arr) => (qtype ? arr.filter((q) => q.type === qtype) : arr);
  const list = byType(pick(scope));
  const counts = Object.fromEntries(Object.keys(RECITE_SCOPE).map((k) => [k, byType(pick(k)).length]));
  const tsuf = qtype ? `/${qtype}` : '';

  const tabs = Object.entries(RECITE_SCOPE).map(([k, v]) =>
    `<a class="tab ${k === scope ? 'active' : ''}" href="#/recite/${esc(bankId)}/${k}${tsuf}">${v} ${counts[k]}</a>`).join('')
;
  const ttabs = typeTabsHTML(bank, pick(scope), qtype, (t) => `#/recite/${esc(bankId)}/${scope}${t ? `/${t}` : ''}`, true);

  if (!list.length) {
    app.innerHTML = shell(`
      <div class="quiz-top">
        <a class="icon-btn" href="#/" title="返回">${icon('back')}</a>
        <div class="quiz-title"><h2>${esc(bank.title)}</h2><span class="pill">背题模式${qtype ? ` · ${TYPE_SHORT[qtype]}` : ''}</span></div>
      </div>
      <div class="recite-tabs"><div class="tabs">${tabs}</div>${ttabs}</div>
      <div class="empty">
        <div class="empty-ico">${icon(scope === 'todo' ? 'trophy' : 'book')}</div>
        <h3>${scope === 'todo' ? '全部掌握了！' : '这里还是空的'}</h3>
        <p>${scope === 'todo' ? '这个题库的题目都已标记为掌握，可以去模拟考试检验一下。' : '换个范围看看吧。'}</p>
        <a class="btn btn-primary" href="#/recite/${esc(bankId)}/all">背全部题目</a>
      </div>`, { wide: true });
    bindShell();
    return;
  }

  const posKey = qtype ? `${scope}:${qtype}` : `${scope}`;
  let idx = Math.min(st.recitePos[posKey] || 0, list.length - 1);
  const peeked = new Set(); // 遮挡模式下已翻开的题

  app.innerHTML = shell(`
    <div class="quiz-top">
      <a class="icon-btn" href="#/" title="返回">${icon('back')}</a>
      <div class="quiz-title"><h2>${esc(bank.title)}</h2><span class="pill">背题模式${qtype ? ` · ${TYPE_SHORT[qtype]}` : ''}</span></div>
      <div class="quiz-top-right">
        <label class="switch" title="先遮住答案，自己回忆后再翻开"><input type="checkbox" data-hide ${d.settings.reciteHide ? 'checked' : ''}/><span class="switch-track"></span><span class="switch-label">遮住答案</span></label>
      </div>
    </div>
    <div class="recite-tabs"><div class="tabs">${tabs}</div>${ttabs}</div>
    <div class="quiz-progress"><div class="progress thin"><div class="progress-bar" data-pbar></div></div><span data-ptext></span></div>
    <div class="quiz-layout">
      <section class="quiz-main">
        <div data-qwrap></div>
        <div class="quiz-nav">
          <button class="btn btn-ghost" data-prev>${icon('left')} 上一题</button>
          <button class="btn btn-primary btn-wide" data-primary></button>
          <button class="btn btn-ghost" data-next>下一题 ${icon('right')}</button>
        </div>
        <p class="swipe-tip">${icon('left')} 左右滑动切换题目 ${icon('right')}</p>
        <p class="kbd-tip">${icon('keyboard')} 快捷键：<kbd>←</kbd> <kbd>→</kbd> 切换，<kbd>空格</kbd> 显示答案 / 下一题，<kbd>S</kbd> 掌握，<kbd>F</kbd> 收藏，<kbd>H</kbd> 遮住答案</p>
      </section>
      <aside class="sheet" data-sheet>
        <div class="sheet-head"><h4>题目导航</h4><button class="icon-btn sm sheet-close" data-sheet-close>${icon('x')}</button></div>
        <div class="sheet-stats" data-sstats></div>
        <div class="sheet-grid" data-sgrid></div>
        <div class="sheet-legend">
          <span><i class="lg correct"></i>已掌握</span><span><i class="lg"></i>未掌握</span>
        </div>
      </aside>
    </div>
    <button class="fab" data-sheet-open>${icon('grid')}<span>导航</span></button>
    <div class="sheet-mask" data-sheet-close></div>
  `, { wide: true });
  bindShell();

  const hideBox = $('[data-hide]');
  const isHidden = () => hideBox.checked && !peeked.has(list[idx].id);
  hideBox.addEventListener('change', () => {
    d = store.load(); d.settings.reciteHide = hideBox.checked; store.save(d);
    peeked.clear(); render();
  });

  function render() {
    const q = list[idx];
    d = store.load();
    st = store.bankState(d, bankId);
    const hidden = isHidden();
    $('[data-qwrap]').innerHTML = renderQuestion(q, {
      index: idx, total: list.length, recite: true, hidden, fav: st.fav.includes(q.id), mastered: mastered.has(q.id),
    });
    const primary = $('[data-primary]');
    primary.innerHTML = hidden ? `${icon('eye')} 显示答案` : idx < list.length - 1 ? `下一题 ${icon('right')}` : '背完了';
    $('[data-prev]').disabled = idx === 0;
    $('[data-next]').disabled = idx === list.length - 1;
    $('[data-pbar]').style.width = `${((idx + 1) / list.length) * 100}%`;
    $('[data-ptext]').textContent = `${idx + 1} / ${list.length}`;
    $('[data-sgrid]').innerHTML = sheetHTML(list.map((x) => ({ state: mastered.has(x.id) ? 'correct' : '' })), idx, list.map((x) => x.type));
    const m = list.filter((x) => mastered.has(x.id)).length;
    $('[data-sstats]').innerHTML = `
      <div><b>${list.length}</b><span>本组题目</span></div>
      <div><b class="ok">${m}</b><span>已掌握</span></div>
      <div><b>${list.length - m}</b><span>未掌握</span></div>`;
    $('.sheet-cell.current')?.scrollIntoView({ block: 'nearest' });
    st.recitePos[posKey] = idx;
    store.save(d);
  }

  function move(delta) {
    const n = idx + delta;
    if (n < 0 || n >= list.length) return;
    idx = n;
    render();
    slideIn($('[data-qwrap]'), delta);
    closeSheet();
  }
  bindSwipe($('[data-qwrap]'), { can: (dir) => idx + dir >= 0 && idx + dir < list.length, move });
  function reveal() { peeked.add(list[idx].id); render(); }
  async function finish() {
    d = store.load(); store.bankState(d, bankId).recitePos[posKey] = 0; store.save(d);
    const m = list.filter((x) => mastered.has(x.id)).length;
    const ok = await confirmDialog({
      title: '本组背完了 🎉',
      message: `共 <b>${list.length}</b> 题，已掌握 <b>${m}</b> 题。趁热做一套模拟考试检验一下？`,
      okText: '去模拟考试', cancelText: '返回首页',
    });
    go(ok ? `#/exam/${bankId}` : '#/');
  }
  function primaryAct() {
    if (isHidden()) return reveal();
    return idx < list.length - 1 ? move(1) : finish();
  }
  function toggleMaster() {
    const id = list[idx].id;
    d = store.load();
    const s2 = store.bankState(d, bankId);
    if (mastered.has(id)) { mastered.delete(id); s2.mastered = s2.mastered.filter((x) => x !== id); }
    else { mastered.add(id); if (!s2.mastered.includes(id)) s2.mastered.push(id); }
    store.save(d);
    const on = mastered.has(id);
    toast(on ? '已标记为掌握' : '已取消掌握', on ? 'success' : 'info', 1000);
    render();
  }
  function fav() {
    d = store.load();
    const on = store.toggleFav(d, bankId, list[idx].id);
    store.save(d);
    toast(on ? '已加入收藏' : '已取消收藏', on ? 'success' : 'info', 1000);
    render();
  }

  const openSheet = () => document.body.classList.add('sheet-open');
  const closeSheet = () => document.body.classList.remove('sheet-open');


  app.addEventListener('click', onClick);
  onCleanup(() => { app.removeEventListener('click', onClick); closeSheet(); });
  function onClick(e) {
    const t = e.target;
    if (t.closest('[data-reveal]')) return reveal();
    if (t.closest('[data-primary]')) return primaryAct();
    if (t.closest('[data-prev]')) return move(-1);
    if (t.closest('[data-next]')) return move(1);
    const g = t.closest('[data-goto]');
    if (g) { idx = Number(g.dataset.goto); render(); closeSheet(); return; }
    if (t.closest('[data-master]')) return toggleMaster();
    if (t.closest('[data-fav]')) return fav();
    if (t.closest('[data-sheet-open]')) return openSheet();
    if (t.closest('[data-sheet-close]')) return closeSheet();
    if (isHidden() && t.closest('.recite-card .options')) return reveal();
  }

  bindKeys((e) => {
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowLeft') return move(-1);
    if (e.key === 'ArrowRight') return move(1);
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); return primaryAct(); }
    if (k === 's') return toggleMaster();
    if (k === 'f') return fav();
    if (k === 'h') { hideBox.checked = !hideBox.checked; hideBox.dispatchEvent(new Event('change')); }
  });

  render();
}

/* =========================================================
 * 模拟考试：设置页
 * ======================================================= */
// 题库简介去掉与题型标签重复的「共 N 题：单选…」前缀
const shortDesc = (s = '') => s.replace(/^\s*共\s*\d+\s*题\s*[：:][^，,。；;]*[，,。；;]?\s*/, '').trim();
// 成绩百分比（旧记录 score 即百分制）
const pct = (e) => e.percent ?? e.score;
// 解答题需要自评，暂不进入模拟考试
const EXAM_TYPES = ['single', 'multiple', 'judge', 'fill', 'calc'];
const cfgKey = (bankId) => `qb:exam-cfg:${auth.current()?.username || 'guest'}:${bankId}`;
// 按题库题型比例把 n 道题分配到各题型（最大余数法）
function allocate(n, tc) {
  const types = EXAM_TYPES.filter((t) => tc[t]);
  const all = types.reduce((s, t) => s + tc[t], 0);
  n = Math.min(n, all);
  const raw = types.map((t) => ({ t, v: (n * tc[t]) / all }));
  const out = {};
  raw.forEach((r) => (out[r.t] = Math.min(tc[r.t], Math.floor(r.v))));
  let left = n - Object.values(out).reduce((s, v) => s + v, 0);
  raw.sort((x, y) => (y.v % 1) - (x.v % 1));
  while (left > 0) {
    let moved = false;
    for (const r of raw) { if (left > 0 && out[r.t] < tc[r.t]) { out[r.t]++; left--; moved = true; } }
    if (!moved) break;
  }
  return out;
}
const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== '' ? Number(v) : d);
const r1 = (v) => Math.round(v * 10) / 10;

async function viewExamSetup(bankId) {
  const bank = await getBank(bankId);
  const draft = store.loadDraft();
  const total = bank.questions.length;
  const tc = typeCount(bank);
  const types = EXAM_TYPES.filter((t) => tc[t]);

  // 默认配置：按比例分配默认题量；分值取题库权重；百分制
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(cfgKey(bankId))); } catch { cfg = null; }
  const defAlloc = allocate(Math.min(bank.exam.count, total), tc);
  const init = {
    counts: Object.fromEntries(types.map((t) => [t, Math.min(tc[t], num(cfg?.counts?.[t], defAlloc[t] || 0))])),
    scores: Object.fromEntries(types.map((t) => [t, num(cfg?.scores?.[t], bank.scores[t] ?? 1)])),
    duration: num(cfg?.duration, bank.exam.duration),
    normalize: cfg ? cfg.normalize !== false : true,
    pass: num(cfg?.pass, bank.exam.passScore),
    shuffleOpts: cfg?.shuffleOpts ?? !!store.load().settings.shuffleOpts,
  };

  app.innerHTML = shell(`
    <div class="quiz-top">
      <a class="icon-btn" href="#/" title="返回">${icon('back')}</a>
      <div class="quiz-title"><h2>模拟考试</h2><span class="pill">${esc(bank.title)}</span></div>
    </div>
    <div class="exam-setup">
      ${draft ? `
      <div class="resume-card">
        <div>${icon('clock')}</div>
        <div><strong>${draft.endAt <= Date.now() ? '有一场考试时间已到' : '你有一场未完成的考试'}</strong><span>${esc(draft.bankTitle)} · ${draft.endAt <= Date.now() ? '点击交卷查看成绩' : `剩余 ${fmtTime(Math.max(0, draft.endAt - Date.now()) / 1000)}`}</span></div>
        <button class="btn btn-ghost" type="button" data-discard>放弃</button>
        <a class="btn btn-primary" href="#/exam/${esc(draft.bankId)}/run">${draft.endAt <= Date.now() ? '交卷' : '继续考试'}</a>
      </div>` : ''}
      <form class="setup-card" novalidate>
        <div class="setup-head">
          <h3>考试设置</h3>
          <div class="quick-alloc">
            <span>快速分配</span>
            <input type="number" name="quick" min="1" max="${total}" value="${Math.min(bank.exam.count, total)}" inputmode="numeric">
            <span>题</span>
            <button class="btn btn-soft btn-sm" type="button" data-alloc>按比例</button>
          </div>
        </div>
        <div class="type-table">
          <div class="tt-row tt-head"><span>题型</span><span>抽题数</span><span>每题分值</span><span>小计</span></div>
          ${types.map((t) => `
          <div class="tt-row" data-type="${t}">
            <span class="tt-name">${TYPE_LABEL[t]}<small>题库 ${tc[t]} 题</small></span>
            <span class="tt-in"><input type="number" name="c_${t}" min="0" max="${tc[t]}" step="1" value="${init.counts[t]}" inputmode="numeric"><button type="button" class="tt-all" data-all="${t}" title="全部">全</button></span>
            <span class="tt-in"><input type="number" name="s_${t}" min="0" step="0.5" value="${init.scores[t]}" inputmode="decimal"><em>分</em></span>
            <span class="tt-sub" data-sub="${t}"></span>
          </div>`).join('')}
          <div class="tt-row tt-foot"><span>合计</span><span data-tcount></span><span></span><span data-tscore></span></div>
        </div>
        <div class="setup-grid">
          <label class="field"><span class="field-label">考试时长（分钟）</span>
            <input type="number" name="duration" min="1" max="600" step="1" value="${init.duration}" inputmode="numeric"></label>
          <label class="field"><span class="field-label">计分方式</span>
            <select name="normalize">
              <option value="1" ${init.normalize ? 'selected' : ''}>折算为百分制</option>
              <option value="0" ${init.normalize ? '' : 'selected'}>按实际总分</option>
            </select></label>
          <label class="field"><span class="field-label" data-pass-label>及格分数</span>
            <input type="number" name="pass" min="0" step="0.5" value="${init.pass}" inputmode="decimal"></label>
        </div>
        <label class="setup-toggle">
          <span><b>选项乱序</b><small>打乱单选/多选题的选项顺序（含「以上都对」等选项的题保持原序）</small></span>
          <span class="switch"><input type="checkbox" name="shuffleOpts" ${init.shuffleOpts ? 'checked' : ''}/><span class="switch-track"></span></span>
        </label>
        <ul class="rules">
          <li>${icon('shuffle')} 按上表题量从各题型中随机抽题，试卷按 ${types.map((t) => TYPE_LABEL[t].slice(0, 2)).join(' → ')} 排列</li>
          <li>${icon('target')} <span data-score-rule></span>；多选题须全部选对才得分</li>
          <li>${icon('clock')} 时间到自动交卷；中途刷新或关闭页面可继续作答</li>
          <li>${icon('flag')} 可标记不确定的题目，交卷前在答题卡中快速定位</li>
        </ul>
        <button class="btn btn-primary btn-lg btn-block" type="submit" data-start>${icon('play')} 开始考试</button>
      </form>
    </div>`);
  bindShell();

  const form = $('.setup-card');
  const F = form.elements;
  const read = () => {
    const counts = {}, scores = {};
    types.forEach((t) => {
      counts[t] = Math.max(0, Math.min(tc[t], Math.floor(num(F[`c_${t}`].value))));
      scores[t] = Math.max(0, num(F[`s_${t}`].value));
    });
    return {
      counts, scores,
      duration: Math.max(1, Math.min(600, Math.floor(num(F.duration.value, bank.exam.duration)))),
      normalize: F.normalize.value === '1',
      pass: Math.max(0, num(F.pass.value)),
      shuffleOpts: F.shuffleOpts.checked,
    };
  };
  let lastNorm = init.normalize;
  function update() {
    const c = read();
    let n = 0, full = 0;
    types.forEach((t) => {
      const sub = r1(c.counts[t] * c.scores[t]);
      n += c.counts[t]; full += sub;
      $(`[data-sub="${t}"]`).textContent = c.counts[t] ? `${sub} 分` : '—';
      $(`.tt-row[data-type="${t}"]`).classList.toggle('off', !c.counts[t]);
    });
    full = r1(full);
    // 切换计分方式时把及格线在百分制与实际分之间换算
    if (c.normalize !== lastNorm && full > 0) {
      F.pass.value = c.normalize ? Math.round((c.pass / full) * 100) : r1((c.pass / 100) * full);
      lastNorm = c.normalize;
    }
    $('[data-tcount]').textContent = `${n} 题`;
    $('[data-tscore]').textContent = `${full} 分`;
    $('[data-pass-label]').textContent = c.normalize ? '及格分数（百分制）' : `及格分数（满分 ${full}）`;
    $('[data-score-rule]').textContent = c.normalize
      ? `卷面 ${full} 分，按得分比例折算为百分制`
      : `按实际得分计分，满分 ${full} 分`;
    $('[data-start]').disabled = !n;
    return { c, n, full };
  }
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('click', (e) => {
    const all = e.target.closest('[data-all]');
    if (all) { const t = all.dataset.all; F[`c_${t}`].value = tc[t]; update(); return; }
    if (e.target.closest('[data-alloc]')) {
      const al = allocate(Math.max(1, Math.floor(num(F.quick.value, 1))), tc);
      types.forEach((t) => (F[`c_${t}`].value = al[t] || 0));
      update();
    }
  });
  update();

  $('[data-discard]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '放弃考试', message: '将删除这场未完成的考试，不计入考试记录。确定吗？', okText: '放弃', danger: true });
    if (!ok) return;
    store.clearDraft();
    toast('已放弃该考试', 'success');
    router();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { c, n, full } = update();
    if (!n) return toast('请至少设置 1 道题', 'warning');
    if (!(full > 0)) return toast('总分须大于 0，请设置题目分值', 'warning');
    const maxPass = c.normalize ? 100 : full;
    if (c.pass > maxPass) return toast(`及格分数不能超过 ${maxPass} 分`, 'warning');
    if (draft) {
      const ok = await confirmDialog({ title: '开始新考试', message: '开始新考试将放弃当前未完成的考试，确定继续吗？', okText: '开始新考试', danger: true });
      if (!ok) return;
    }
    localStorage.setItem(cfgKey(bankId), JSON.stringify(c));
    const picked = [];
    types.forEach((t) => picked.push(...shuffle(bank.questions.filter((q) => q.type === t)).slice(0, c.counts[t])));
    store.saveDraft({
      id: uid(),
      bankId,
      bankTitle: bank.title,
      qids: picked.map((q) => q.id),
      perms: c.shuffleOpts ? Object.fromEntries(picked.map((q) => [q.id, makePerm(q)]).filter(([, p]) => p)) : {},
      answers: {},
      flags: [],
      idx: 0,
      startAt: Date.now(),
      endAt: Date.now() + c.duration * 60000,
      durationMin: c.duration,
      scores: c.scores,
      normalize: c.normalize,
      fullScore: full,
      passScore: c.pass,
    });
    go(`#/exam/${bankId}/run`);
  });
}

/* =========================================================
 * 模拟考试：答题
 * ======================================================= */
async function viewExamRun(bankId) {
  const draft = store.loadDraft();
  if (!draft || draft.bankId !== bankId) return go(`#/exam/${bankId}`);
  const bank = await getBank(bankId);
  const list = draft.qids.map((id) => bank.qmap.get(id)).filter(Boolean);
  if (!list.length) { store.clearDraft(); return go(`#/exam/${bankId}`); }
  let idx = Math.min(draft.idx || 0, list.length - 1);
  let submitted = false;

  app.innerHTML = `
  <header class="exam-bar">
    <div class="exam-bar-inner">
      <button class="icon-btn" data-exit title="退出（进度会保留）">${icon('back')}</button>
      <div class="exam-bar-title"><strong>${esc(bank.title)}</strong><span>模拟考试 · ${list.length} 题</span></div>
      <div class="timer" data-timer>${icon('clock')}<span></span></div>
      <button class="btn btn-primary" data-submit>交卷</button>
    </div>
    <div class="progress thin flat"><div class="progress-bar" data-pbar></div></div>
  </header>
  <main class="container wide">
    <div class="quiz-layout exam">
      <section class="quiz-main">
        <div data-qwrap></div>
        <div class="quiz-nav">
          <button class="btn btn-ghost" data-prev>${icon('left')} 上一题</button>
          <button class="btn btn-primary btn-wide" data-next-main>下一题 ${icon('right')}</button>
          <button class="btn btn-ghost" data-next>下一题 ${icon('right')}</button>
        </div>
        <p class="swipe-tip">${icon('left')} 左右滑动切换题目 ${icon('right')}</p>
        <p class="kbd-tip">${icon('keyboard')} 快捷键：<kbd>A</kbd>–<kbd>D</kbd> 选择，<kbd>←</kbd> <kbd>→</kbd> 切换，<kbd>M</kbd> 标记</p>
      </section>
      <aside class="sheet" data-sheet>
        <div class="sheet-head"><h4>答题卡</h4><button class="icon-btn sm sheet-close" data-sheet-close>${icon('x')}</button></div>
        <div class="sheet-stats" data-sstats></div>
        <div class="sheet-grid" data-sgrid></div>
        <div class="sheet-legend">
          <span><i class="lg answered"></i>已答</span><span><i class="lg"></i>未答</span><span><i class="lg flagged"></i>标记</span>
        </div>
        <button class="btn btn-primary btn-block" data-submit>交卷</button>
      </aside>
    </div>
    <button class="fab" data-sheet-open>${icon('grid')}<span>答题卡</span></button>
    <div class="sheet-mask" data-sheet-close></div>
  </main>`;

  const persist = () => { if (submitted) return; draft.idx = idx; store.saveDraft(draft); };

  function render() {
    const q = list[idx];
    $('[data-qwrap]').innerHTML = renderQuestion(q, {
      index: idx, total: list.length, sel: draft.answers[q.id] || '',
      showFlag: true, flagged: draft.flags.includes(q.id), showFav: false, perm: draft.perms?.[q.id] || null,
    });
    $('[data-prev]').disabled = idx === 0;
    $('[data-next]').disabled = idx === list.length - 1;
    const nm = $('[data-next-main]');
    nm.innerHTML = idx === list.length - 1 ? '检查并交卷' : `下一题 ${icon('right')}`;
    renderSide();
    const inp = $('[data-fill]');
    if (inp && window.matchMedia('(pointer: fine)').matches) inp.focus();
  }

  function renderSide() {
    const answered = list.filter((x) => draft.answers[x.id]).length;
    $('[data-pbar]').style.width = `${(answered / list.length) * 100}%`;
    $('[data-sgrid]').innerHTML = sheetHTML(
      list.map((x) => ({ state: draft.answers[x.id] ? 'answered' : '', flagged: draft.flags.includes(x.id) })), idx, list.map((x) => x.type)
    );
    $('[data-sstats]').innerHTML = `
      <div><b>${answered}</b><span>已答</span></div>
      <div><b>${list.length - answered}</b><span>未答</span></div>
      <div><b class="warn">${draft.flags.length}</b><span>标记</span></div>`;
    $('.sheet-cell.current')?.scrollIntoView({ block: 'nearest' });
    persist();
  }

  app.addEventListener('input', onInput);
  onCleanup(() => app.removeEventListener('input', onInput));
  function onInput(e) {
    if (!e.target.matches('[data-fill]')) return;
    const v = e.target.value.trim();
    if (v) draft.answers[list[idx].id] = v; else delete draft.answers[list[idx].id];
    renderSide();
  }
  app.addEventListener('keydown', onFillKey);
  onCleanup(() => app.removeEventListener('keydown', onFillKey));
  function onFillKey(e) {
    if (!e.target.matches('[data-fill]') || e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (idx < list.length - 1) move(1);
  }

  function choose(k) {
    const q = list[idx];
    const cur = draft.answers[q.id] || '';
    if (q.type === 'multiple') {
      const n = cur.includes(k) ? cur.replace(k, '') : (cur + k).split('').sort().join('');
      if (n) draft.answers[q.id] = n; else delete draft.answers[q.id];
    } else {
      draft.answers[q.id] = k;
    }
    render();
  }

  function move(delta) {
    const n = idx + delta;
    if (n < 0 || n >= list.length) return;
    idx = n;
    render();
    slideIn($('[data-qwrap]'), delta);
    document.body.classList.remove('sheet-open');
  }
  bindSwipe($('[data-qwrap]'), { can: (dir) => idx + dir >= 0 && idx + dir < list.length, move });

  function toggleFlag() {
    const id = list[idx].id;
    draft.flags = draft.flags.includes(id) ? draft.flags.filter((x) => x !== id) : [...draft.flags, id];
    render();
  }

  // 计时
  const timerEl = $('[data-timer]');
  function tick() {
    const left = (draft.endAt - Date.now()) / 1000;
    $('span', timerEl).textContent = fmtTime(left);
    timerEl.classList.toggle('warn', left <= 300);
    timerEl.classList.toggle('danger', left <= 60);
    if (left <= 0 && !submitted) {
      toast('考试时间到，已自动交卷', 'warning', 3000);
      grade();
    }
  }
  const timer = setInterval(tick, 1000);
  onCleanup(() => clearInterval(timer));
  tick();

  async function trySubmit() {
    const un = list.filter((x) => !draft.answers[x.id]).length;
    const fl = draft.flags.length;
    let msg = '交卷后将无法修改答案。';
    if (un) msg = `还有 <b class="bad">${un}</b> 题未作答，${msg}`;
    if (fl) msg += `<br>你标记了 <b>${fl}</b> 道题待检查。`;
    const ok = await confirmDialog({ title: '确认交卷', message: msg, okText: '确认交卷', cancelText: '继续答题' });
    if (ok) grade();
  }

  function grade() {
    if (submitted) return;
    submitted = true;
    clearInterval(timer);
    const d = store.load();
    let earned = 0, full = 0, correct = 0;
    const byType = {};
    const items = list.map((q) => {
      const sel = draft.answers[q.id] || '';
      const ok = isCorrect(q, sel);
      const w = draft.scores?.[q.type] ?? bank.scores[q.type] ?? 1;
      full += w;
      if (ok) { earned += w; correct++; }
      byType[q.type] ||= { total: 0, correct: 0 };
      byType[q.type].total++;
      if (ok) byType[q.type].correct++;
      if (sel) store.recordAnswer(d, bankId, q.id, sel, ok);
      else {
        const st = store.bankState(d, bankId);
        if (!st.wrong.includes(q.id)) st.wrong.push(q.id);
      }
      return { qid: q.id, sel, ok, ...(draft.perms?.[q.id] ? { perm: draft.perms[q.id] } : {}) };
    });
    const percent = full ? Math.round((earned / full) * 100) : 0;
    const normalize = draft.normalize !== false;
    const score = normalize ? percent : Math.round(earned * 10) / 10;
    const record = {
      id: draft.id,
      bankId,
      bankTitle: bank.title,
      at: Date.now(),
      used: Math.min(Date.now(), draft.endAt) - draft.startAt,
      durationMin: draft.durationMin,
      total: list.length,
      correct,
      answered: items.filter((x) => x.sel).length,
      score,
      percent,
      normalize,
      earned: Math.round(earned * 10) / 10,
      fullScore: Math.round(full * 10) / 10,
      passScore: draft.passScore,
      pass: score >= draft.passScore,
      byType,
      items,
    };
    store.addExam(d, record);
    store.save(d);
    store.clearDraft();
    go(`#/result/${record.id}`);
  }

  async function exit() {
    const ok = await confirmDialog({
      title: '暂时离开', message: '答题进度会自动保存，<b>但计时不会暂停</b>。确定离开吗？', okText: '离开', cancelText: '继续答题',
    });
    if (ok) go('#/');
  }

  if (submitted) return; // 进入时已超时：已自动交卷并跳转到成绩页，不再渲染/保存草稿

  app.addEventListener('click', onClick);
  onCleanup(() => { app.removeEventListener('click', onClick); document.body.classList.remove('sheet-open'); });
  function onClick(e) {
    const t = e.target;
    const opt = t.closest('.opt');
    if (opt) return choose(opt.dataset.key);
    if (t.closest('[data-prev]')) return move(-1);
    if (t.closest('[data-next]')) return move(1);
    if (t.closest('[data-next-main]')) return idx === list.length - 1 ? trySubmit() : move(1);
    const g = t.closest('[data-goto]');
    if (g) { idx = Number(g.dataset.goto); render(); document.body.classList.remove('sheet-open'); return; }
    if (t.closest('[data-flag]')) return toggleFlag();
    if (t.closest('[data-submit]')) return trySubmit();
    if (t.closest('[data-exit]')) return exit();
    if (t.closest('[data-sheet-open]')) return document.body.classList.add('sheet-open');
    if (t.closest('[data-sheet-close]')) return document.body.classList.remove('sheet-open');
  }

  bindKeys((e) => {
    if (e.key === 'ArrowLeft') return move(-1);
    if (e.key === 'ArrowRight') return move(1);
    if (e.key.toLowerCase() === 'm') return toggleFlag();
    const k = keyToOption(e, list[idx], draft.perms?.[list[idx].id] || null);
    if (k) choose(k);
  });

  render();
}

/* =========================================================
 * 考试结果 / 回顾
 * ======================================================= */
async function viewResult(recordId) {
  const d = store.load();
  const r = d.exams.find((x) => x.id === recordId);
  if (!r) throw new Error('找不到该考试记录');
  const bank = await getBank(r.bankId);
  const R = 54, C = 2 * Math.PI * R;
  const color = r.pass ? 'var(--success)' : 'var(--danger)';
  const wrongCount = r.items.filter((x) => x.sel && !x.ok).length;
  const unCount = r.items.filter((x) => !x.sel).length;

  const typeRows = Object.entries(r.byType).map(([t, v]) => {
    const p = v.total ? Math.round((v.correct / v.total) * 100) : 0;
    return `<div class="type-row"><span>${TYPE_LABEL[t] || t}</span>
      <div class="progress"><div class="progress-bar" style="width:${p}%"></div></div>
      <b>${v.correct}/${v.total}</b></div>`;
  }).join('');

  app.innerHTML = shell(`
    <div class="quiz-top">
      <a class="icon-btn" href="#/history" title="返回">${icon('back')}</a>
      <div class="quiz-title"><h2>考试结果</h2><span class="pill">${esc(r.bankTitle)}</span></div>
    </div>
    <section class="result-hero ${r.pass ? 'pass' : 'fail'}">
      <div class="score-ring">
        <svg viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="${R}" class="ring-bg"/>
          <circle cx="60" cy="60" r="${R}" class="ring-fg" style="stroke:${color};stroke-dasharray:${C};stroke-dashoffset:${C}" data-ring="${C * (1 - pct(r) / 100)}"/>
        </svg>
        <div class="score-text"><b>${r.score}</b><span>${r.normalize === false ? `/ ${r.fullScore} 分` : '分'}</span></div>
      </div>
      <div class="result-info">
        <span class="result-badge">${r.pass ? `${icon('trophy')} 通过考试` : `${icon('alert')} 未通过`}</span>
        <h3>${r.pass ? '表现很棒，继续保持！' : `距离及格（${r.passScore} 分）还差 ${Math.round((r.passScore - r.score) * 10) / 10} 分`}</h3>
        <div class="result-stats">
          <div><b class="ok">${r.correct}</b><span>答对</span></div>
          <div><b class="bad">${wrongCount}</b><span>答错</span></div>
          <div><b>${unCount}</b><span>未答</span></div>
          <div><b>${fmtDuration(r.used / 1000)}</b><span>用时</span></div>
        </div>
        <div class="type-rows">${typeRows}</div>
        <div class="result-actions">
          <a class="btn btn-primary" href="#/exam/${esc(r.bankId)}">${icon('refresh')} 再考一次</a>
          <a class="btn btn-soft" href="#/practice/${esc(r.bankId)}/wrong">${icon('target')} 练习错题</a>
          <a class="btn btn-ghost" href="#/">返回首页</a>
        </div>
      </div>
    </section>
    <div class="section-head">
      <h2>答题回顾</h2>
      <div class="tabs" data-tabs>
        <button class="tab active" data-filter="all">全部 ${r.items.length}</button>
        <button class="tab" data-filter="wrong">错题 ${wrongCount}</button>
        <button class="tab" data-filter="un">未答 ${unCount}</button>
        <button class="tab" data-filter="ok">答对 ${r.correct}</button>
      </div>
    </div>
    <section class="review-list" data-review></section>`);
  bindShell();

  requestAnimationFrame(() => setTimeout(() => {
    const ring = $('[data-ring]');
    if (ring) ring.style.strokeDashoffset = ring.dataset.ring;
  }, 60));

  function renderList(filter) {
    const st = store.bankState(store.load(), r.bankId);
    const html = r.items.map((it, i) => ({ it, i })).filter(({ it }) =>
      filter === 'all' || (filter === 'wrong' && it.sel && !it.ok) || (filter === 'un' && !it.sel) || (filter === 'ok' && it.ok)
    ).map(({ it, i }) => {
      const q = bank.qmap.get(it.qid);
      if (!q) return '';
      return renderQuestion(q, { index: i, total: r.items.length, sel: it.sel, revealed: true, fav: st.fav.includes(q.id), perm: it.perm || null });
    }).join('');
    $('[data-review]').innerHTML = html || '<div class="empty small"><p>这里没有题目</p></div>';
  }
  renderList('all');

  $('[data-tabs]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    $$('.tab', e.currentTarget).forEach((x) => x.classList.toggle('active', x === b));
    renderList(b.dataset.filter);
  });
  $('[data-review]').addEventListener('click', (e) => {
    const f = e.target.closest('[data-fav]');
    if (!f) return;
    const qid = f.closest('.q-card').dataset.qid;
    const dd = store.load();
    const on = store.toggleFav(dd, r.bankId, qid);
    store.save(dd);
    f.classList.toggle('on', on);
    f.classList.toggle('fav', on);
    $('span', f).textContent = on ? '已收藏' : '收藏';
    toast(on ? '已加入收藏' : '已取消收藏', on ? 'success' : 'info', 1200);
  });
}

/* =========================================================
 * 考试记录
 * ======================================================= */
async function viewHistory() {
  const d = store.load();
  const ex = d.exams;
  const avg = ex.length ? Math.round(ex.reduce((s, e) => s + pct(e), 0) / ex.length) : 0;
  const passRate = ex.length ? Math.round((ex.filter((e) => e.pass).length / ex.length) * 100) : 0;
  const recent = ex.slice(0, 12).reverse();

  const chart = recent.length > 1 ? (() => {
    const W = 600, H = 160, P = 24;
    const step = (W - P * 2) / (recent.length - 1);
    const pts = recent.map((e, i) => [P + i * step, H - P - (pct(e) / 100) * (H - P * 2)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const area = `${line} L${pts[pts.length - 1][0]},${H - P} L${pts[0][0]},${H - P} Z`;
    const passY = H - P - (60 / 100) * (H - P * 2);
    return `
      <div class="chart-card">
        <div class="chart-head"><h4>最近成绩走势</h4><span class="muted">最近 ${recent.length} 次</span></div>
        <svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="none">
          <defs><linearGradient id="g1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".25"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs>
          <line x1="${P}" x2="${W - P}" y1="${passY}" y2="${passY}" class="chart-pass"/>
          <path d="${area}" fill="url(#g1)"/>
          <path d="${line}" class="chart-line"/>
          ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" class="chart-dot ${recent[i].pass ? '' : 'fail'}"><title>${recent[i].score} 分${recent[i].normalize === false ? `（${pct(recent[i])}%）` : ''}</title></circle>`).join('')}
        </svg>
      </div>`;
  })() : '';

  app.innerHTML = shell(`
    <section class="hello"><div><h1>考试记录</h1><p class="muted">回顾每一次模拟考试的表现</p></div></section>
    <section class="stats">
      <div class="stat"><div class="stat-ico c1">${icon('edit')}</div><div><span>考试次数</span><b>${ex.length}</b></div></div>
      <div class="stat"><div class="stat-ico c2">${icon('target')}</div><div><span>平均分</span><b>${ex.length ? avg : '—'}</b></div></div>
      <div class="stat"><div class="stat-ico c4">${icon('trophy')}</div><div><span>最高分</span><b>${ex.length ? Math.max(...ex.map(pct)) : '—'}</b></div></div>
      <div class="stat"><div class="stat-ico c3">${icon('check')}</div><div><span>通过率</span><b>${ex.length ? passRate : '—'}<small>${ex.length ? '%' : ''}</small></b></div></div>
    </section>
    ${chart}
    ${ex.length ? `
    <div class="history-list">
      ${ex.map((e) => `
        <a class="history-item" href="#/result/${esc(e.id)}">
          <div class="h-score ${e.pass ? 'pass' : 'fail'}">${e.score}${e.normalize === false ? `<small>/${e.fullScore}</small>` : ''}</div>
          <div class="h-main"><strong>${esc(e.bankTitle)}</strong><span>${fmtDate(e.at)} · ${e.total} 题 · 用时 ${fmtDuration(e.used / 1000)}</span></div>
          <span class="h-tag ${e.pass ? 'pass' : 'fail'}">${e.pass ? '通过' : '未通过'}</span>
          ${icon('right', 'h-arrow')}
        </a>`).join('')}
    </div>` : `
    <div class="empty">
      <div class="empty-ico">${icon('clock')}</div>
      <h3>还没有考试记录</h3><p>完成一次模拟考试后，成绩会出现在这里。</p>
      <a class="btn btn-primary" href="#/">去选择题库</a>
    </div>`}`);
  bindShell();
}

router();


/* =========================================================
 * 精讲视频（data/videos/index.json：{ 题库id: [{title, file, duration, toc:[{t, title}]}] }）
 * ======================================================= */
let videoIndex = {};
let videoIndexLoaded = false;
async function loadVideoIndex() {
  if (videoIndexLoaded) return videoIndex;
  try {
    const r = await fetch('data/videos/index.json?v=' + Math.floor(Date.now() / 3.6e6), { cache: 'no-cache' });
    if (r.ok) videoIndex = await r.json();
  } catch { /* 没有视频清单时忽略 */ }
  videoIndexLoaded = true;
  return videoIndex;
}
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

async function viewVideos(bankId, n) {
  await loadVideoIndex();
  const list = videoIndex[bankId] || [];
  const bank = await getBank(bankId).catch(() => null);
  let idx = Math.min(Math.max(parseInt(n || '1', 10) - 1, 0), Math.max(list.length - 1, 0));
  const posKey = `zx:video:${bankId}`;
  const saved = (() => { try { return JSON.parse(localStorage.getItem(posKey) || '{}'); } catch { return {}; } })();
  const v = list[idx];
  app.innerHTML = shell(`
    <section class="hello"><div>
      <div class="zx-eyebrow">VIDEO / 精讲视频</div>
      <h1>${esc(bank?.title || bankId)}</h1>
      <p class="muted">按章精讲考点 · 积分/微分/变换转换逐步推导 · 可倍速、点目录跳转</p>
    </div></section>
    ${v ? `
    <div class="vd-tabs tabs">${list.map((x, i) => `<a class="tab ${i === idx ? 'active' : ''}" href="#/videos/${esc(bankId)}/${i + 1}">${esc(x.short || x.title)}</a>`).join('')}</div>
    <section class="vd-card zx-frame">
      <video class="vd-player" controls playsinline preload="metadata" src="${esc(v.file)}"></video>
      <div class="vd-bar">
        <strong class="vd-title">${esc(v.title)}</strong>
        <span class="muted">${v.duration ? mmss(v.duration) : ''}</span>
        <span class="q-spacer"></span>
        <div class="vd-rates">${[1, 1.25, 1.5, 2].map((r) => `<button class="chip-btn" data-rate="${r}">${r}×</button>`).join('')}</div>
      </div>
      ${v.toc?.length ? `<div class="vd-toc"><div class="analysis-title">目录</div>${v.toc.map((c) => `
        <button class="vd-toc-item" data-t="${c.t}"><span class="vd-time">${mmss(c.t)}</span><span>${rich(c.title, true)}</span></button>`).join('')}</div>` : ''}
    </section>
    <div class="vd-nav">
      ${idx > 0 ? `<a class="btn btn-soft" href="#/videos/${esc(bankId)}/${idx}">${icon('left')} 上一章</a>` : '<span></span>'}
      <a class="btn btn-soft" href="#/recite/${esc(bankId)}">${icon('book')} 去背题</a>
      ${idx < list.length - 1 ? `<a class="btn btn-primary" href="#/videos/${esc(bankId)}/${idx + 2}">下一章 ${icon('right')}</a>` : '<span></span>'}
    </div>` : `<div class="empty"><div class="empty-ico">${icon('play')}</div><h3>暂无精讲视频</h3><p><a href="#/">返回首页</a></p></div>`}
  `);
  bindShell();
  if (!v) return;
  const video = $('.vd-player');
  const rate = parseFloat(localStorage.getItem('zx:video:rate') || '1');
  const setRate = (r) => {
    video.playbackRate = r; localStorage.setItem('zx:video:rate', String(r));
    $$('[data-rate]').forEach((b) => b.classList.toggle('on', parseFloat(b.dataset.rate) === r));
  };
  setRate(rate);
  const resume = saved[v.file];
  video.addEventListener('loadedmetadata', () => { if (resume && resume < video.duration - 5) video.currentTime = resume; video.playbackRate = parseFloat(localStorage.getItem('zx:video:rate') || '1'); }, { once: true });
  const items = $$('.vd-toc-item');
  const mark = () => {
    let cur = -1; items.forEach((b, i) => { if (video.currentTime + 0.5 >= parseFloat(b.dataset.t)) cur = i; });
    items.forEach((b, i) => b.classList.toggle('on', i === cur));
  };
  let lastSave = 0;
  video.addEventListener('timeupdate', () => {
    mark();
    if (Date.now() - lastSave > 3000) {
      lastSave = Date.now(); saved[v.file] = video.currentTime;
      try { localStorage.setItem(posKey, JSON.stringify(saved)); } catch { /* ignore */ }
    }
  });
  const onClick = (e) => {
    const t = e.target.closest('[data-t],[data-rate]');
    if (!t) return;
    if (t.dataset.rate) return setRate(parseFloat(t.dataset.rate));
    video.currentTime = parseFloat(t.dataset.t); video.play().catch(() => {});
    video.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  app.addEventListener('click', onClick);
  onCleanup(() => {
    app.removeEventListener('click', onClick); try { saved[v.file] = video.currentTime; localStorage.setItem(posKey, JSON.stringify(saved)); } catch { /* ignore */ } video.pause(); });
}
