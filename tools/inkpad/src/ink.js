const defaultInk = '#1c2939'
export const blank = () => ({lines:[], example:-1})

function bounds(lines) {
  let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity
  for(const {points,width} of lines) {
    const m=width/2
    for(const [x,y] of points){
      l=Math.min(l,x-m); r=Math.max(r,x+m)
      t=Math.min(t,y-m); b=Math.max(b,y+m)
    }
  }
  return {x:l,y:t,w:r-l,h:b-t}
}

export function example(sample, index) {
  const lines = sample.strokes.map(points => ({ points, color:defaultInk, width:sample.width || 4.7 }))
  const {x,y,w,h} = bounds(lines)
  const s = Math.min(590/w, 230/h, 2)
  for(const line of lines) {
    line.points = line.points.map(([a,b])=>[(a-x-w/2)*s,(b-y-h/2)*s])
    line.width *= s
  }
  return { lines, example:index }
}

function paint(ctx, {points, color, width}, black=false) {
  ctx.strokeStyle = ctx.fillStyle = black ? '#000' : color
  ctx.lineJoin = ctx.lineCap = 'round'
  const [sx,sy]=points[0]
  if(points.length===1) {
    ctx.beginPath()
    ctx.arc(sx,sy,width/2,0,Math.PI*2)
    ctx.fill()
    return
  }
  let px=sx,py=sy
  let i=1
  ctx.lineWidth=width
  ctx.beginPath()
  ctx.moveTo(sx,sy)
  for(;i<points.length;i++){
    const [x,y,pressure]=points[i]
    const a=(x+px)*0.5,b=(y+py)*0.5
    ctx.quadraticCurveTo(px,py,a,b)
    if(!black && (pressure || i<4 || i>points.length-4 || i%4===0)){
      const taper = Math.min(1,.56+Math.min(i,points.length-i)*.145)
      ctx.lineWidth = width*taper*(pressure ? .55+pressure*.9 : .98+.075*Math.sin(i*.28+sx))
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(a,b)
    }
    px=x; py=y
  }
  ctx.lineTo(px,py)
  ctx.stroke()
}

// Rasterize only the ink, independently of the visible paper, zoom, and pixel density.
export function raster(lines, black=true) {
  const {x,y,w,h}=bounds(lines)
  const pad = Math.max(4, Math.min(w,h)*.055)
  const scale = Math.min(3, 1800/(Math.max(w,h)+2*pad))
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil((w+2*pad)*scale)
  canvas.height=Math.ceil((h+2*pad)*scale)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.scale(scale,scale)
  ctx.translate(pad-x,pad-y)
  for(const line of lines) paint(ctx,line,black)
  return canvas
}

function hit({points,width},x,y,radius){
  let [px,py]=points[0]
  for(const [a,b] of points) {
    const dx=a-px,dy=b-py
    const u=Math.max(0,Math.min(1,((x-px)*dx+(y-py)*dy)/(dx*dx+dy*dy||1)))
    if((px+u*dx-x)**2+(py+u*dy-y)**2 < (radius+width/2)**2) return true
    px=a;py=b
  }
  return false
}

export function createBoard(canvas, callbacks) {
  const ctx=canvas.getContext('2d')
  let w,h,dpr,scale=1,ink=blank(),draft=null,pointer=null
  let back=[], forward=[]
  const tools={eraser:false, width:4.5, color:defaultInk}
  const render = () => {
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    ctx.translate(w/2,h/2)
    ctx.scale(scale,scale)
    for(const line of (draft||ink).lines) paint(ctx,line)
  }
  function fit(){
    scale=Math.min(w/1000,h/490)
    if(ink.lines.length){
      const {x,y,w:bw,h:bh}=bounds(ink.lines)
      scale=Math.min(scale, w/(2*Math.max(-x,x+bw)), h/(2*Math.max(-y,y+bh)))
    }
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight
    dpr=Math.min(devicePixelRatio||1,3)
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    if(w && h){fit(); render()}
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  function update(next){
    ink=next
    draft=pointer=null
    render()
    callbacks.change()
  }
  function commit(next){
    if(ink.lines.length || next.lines.length) back.push(ink)
    if(back.length>120) back.shift()
    forward=[]
    update(next)
  }

  function draw(e){
    const rect=canvas.getBoundingClientRect()
    const x=(Math.min(w,Math.max(0,e.clientX-rect.left))-w/2)/scale
    const y=(Math.min(h,Math.max(0,e.clientY-rect.top))-h/2)/scale
    const point=[x,y]
    if(e.pointerType==='pen' && e.pressure>0) point.push(e.pressure)
    if(draft.eraser){
      draft.lines=draft.lines.filter(line=>!hit(line,x,y,11/scale))
    } else {
      const points=draft.lines.at(-1).points
      const last=points.at(-1)
      if(!last || Math.hypot(last[0]-x,last[1]-y)*scale>.65) points.push(point)
    }
  }
  canvas.addEventListener('pointerdown', e=>{
    if(pointer!==null || (e.button!==0 && e.button!==5)) return
    e.preventDefault()
    const eraser=tools.eraser || e.button===5
    pointer=e.pointerId
    canvas.setPointerCapture(pointer)
    const lines=ink.example>=0 && !eraser ? [] : [...ink.lines]
    if(!eraser) lines.push({points:[],width:tools.width/scale,color:tools.color})
    draft={lines,eraser}
    callbacks.start()
    draw(e)
    render()
  })
  canvas.addEventListener('pointermove', e=>{
    if(e.pointerId!==pointer) return
    const batch=e.getCoalescedEvents?.()
    for(const item of batch?.length ? batch : [e]) draw(item)
    render()
  })
  function finish(e){
    if(e.pointerId!==pointer) return
    if(e.type==='pointerup') draw(e)
    if(draft.eraser && draft.lines.length===ink.lines.length) update(ink)
    else commit({lines:draft.lines,example:-1})
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,finish)
  canvas.addEventListener('contextmenu',e=>e.preventDefault())

  return {
    get ink(){return ink},
    get canUndo(){return back.length>0},
    get canRedo(){return forward.length>0},
    tools,
    undo(){if(back.length){forward.push(ink);update(back.pop())}},
    redo(){if(forward.length){back.push(ink);update(forward.pop())}},
    clear(){commit(blank())},
    replace(next){commit(next);fit();render()},
    save(){return {ink,back,forward}},
    restore(state){back=state.back;forward=state.forward;update(state.ink);fit();render()}
  }
}
