// 登录页粒子背景（复刻自「知序」登录页模板），返回清理函数
export function startParticles(canvas, motionBtn, shapeBtn) {
  const ctx = canvas.getContext('2d');
  if (!ctx) { motionBtn.disabled = true; shapeBtn.disabled = true; return () => {}; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, circle = false, w = 0, h = 0, dpr = 1, points = [], ripples = [], raf = 0;
  const pointer = { x: -1000, y: -1000, active: false };
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

  function resize() {
    w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const step = w < 600 ? 18 : 19;
    points = [];
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) points.push({ x, y, rnd: hash(x, y), scale: 0, dx: 0, dy: 0 });
    if (paused) draw(0, true);
  }

  function draw(now, still = false) {
    ctx.clearRect(0, 0, w, h);
    const t = now / 1000;
    for (const p of points) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y, dist = Math.hypot(dx, dy);
      const f = (!still && pointer.active) ? Math.pow(Math.max(0, 1 - dist / 150), 1.7) : 0;
      let wave = 0;
      if (!still) {
        for (const r of ripples) {
          const age = now - r.start, rr = age * 0.43, d = Math.hypot(p.x - r.x, p.y - r.y);
          wave = Math.max(wave, Math.exp(-Math.pow((d - rr) / 23, 2)) * Math.max(0, 1 - age / 850) * 0.82);
        }
      }
      const target = Math.max(f, wave);
      p.scale = still ? 0 : p.scale + (target - p.scale) * 0.15;
      const shift = f * 12;
      p.dx = still ? 0 : p.dx + ((dist > 0 ? dx / dist * shift : 0) - p.dx) * 0.13;
      p.dy = still ? 0 : p.dy + ((dist > 0 ? dy / dist * shift : 0) - p.dy) * 0.13;
      const pulse = still ? 0 : Math.sin(t * 0.85 + p.rnd * 26) * 0.035;
      const alpha = Math.min(0.95, 0.12 + p.rnd * 0.18 + pulse + p.scale * 0.66);
      const size = (p.rnd > 0.94 ? 3 : 1.65 + p.rnd * 0.65) + p.scale * 5.7;
      ctx.fillStyle = `rgba(${Math.round(77 + p.scale * 78)},${Math.round(132 + p.scale * 111)},${Math.round(154 + p.scale * 78)},${alpha})`;
      const px = p.x + p.dx, py = p.y + p.dy;
      if (circle) { ctx.beginPath(); ctx.arc(px, py, size / 2, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(px - size / 2, py - size / 2, size, size);
      if (p.scale > 0.48) {
        ctx.strokeStyle = `rgba(110,239,225,${p.scale * 0.19})`;
        const ring = size + 4;
        if (circle) { ctx.beginPath(); ctx.arc(px, py, ring / 2, 0, Math.PI * 2); ctx.stroke(); } else ctx.strokeRect(px - ring / 2, py - ring / 2, ring, ring);
      }
    }
    ripples = ripples.filter((r) => now - r.start < 850);
  }

  function loop(now) { if (paused) return; draw(now); raf = requestAnimationFrame(loop); }
  function setPaused(v) {
    paused = v;
    motionBtn.setAttribute('aria-pressed', String(v));
    motionBtn.textContent = v ? '开启动效' : '暂停动效';
    cancelAnimationFrame(raf); ripples = [];
    if (v) draw(0, true); else raf = requestAnimationFrame(loop);
  }

  const blocked = (e) => e.target.closest && e.target.closest('.card, .top, .bottom');
  const onMove = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = e.pointerType !== 'touch' && !blocked(e); };
  const onLeave = () => { pointer.active = false; };
  const onDown = (e) => {
    if (!paused && !blocked(e)) ripples.push({ x: e.clientX, y: e.clientY, start: performance.now() });
    if (ripples.length > 5) ripples.shift();
  };
  const onMotion = () => setPaused(!paused);
  const onShape = () => { circle = !circle; shapeBtn.textContent = circle ? '圆形粒子' : '方形粒子'; if (paused) draw(0, true); };
  const onReduced = (e) => setPaused(e.matches);
  const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden && !paused) raf = requestAnimationFrame(loop); };

  addEventListener('resize', resize, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  addEventListener('blur', onLeave);
  document.documentElement.addEventListener('pointerleave', onLeave);
  motionBtn.addEventListener('click', onMotion);
  shapeBtn.addEventListener('click', onShape);
  reduced.addEventListener?.('change', onReduced);
  document.addEventListener('visibilitychange', onVis);
  resize(); setPaused(paused);

  return () => {
    cancelAnimationFrame(raf); paused = true;
    removeEventListener('resize', resize);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown);
    removeEventListener('blur', onLeave);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    reduced.removeEventListener?.('change', onReduced);
    document.removeEventListener('visibilitychange', onVis);
  };
}
