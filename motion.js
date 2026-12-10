/* ═════════════════════════════════════════════════════════════
   中华命理学计算系统 · 动效层 motion.js（v2.4）
   纯展示层：不读写任何计算结果，只读取已渲染的 DOM 与
   window._wxFieldData / chartState。去掉本文件，页面照常工作。

   1. 起盘仪式    罗盘减速 + 四柱干支滚动落印（每个命盘每会话一次，可点击跳过）
   2. 滚动渐显    卡片入场、步骤序号落印、子块错落浮现
   3. 数据生长    五行条 / 旺衰刻度从 0 生长，数值滚动
   4. 五行力场    相生粒子沿箭头流动并由母色渐变为子色，相克脉冲，用神光晕
   5. 运势曲线    朱砂笔锋自左向右描出曲线
   6. 当前大运    时间轴高亮并滚动到当前大运

   prefers-reduced-motion: reduce 时整体不启用；打印前恢复全部最终状态。
   ═════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  var root = document.documentElement;
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){}
  if (reduce) { root.classList.remove('mo-boot'); return; }
  root.classList.add('mo-on');

  var TGs = window.TG || ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  var DZs = window.DZ || ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var JQ  = ['立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑',
             '立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至','小寒','大寒'];
  function rnd(a){ return a[(Math.random()*a.length)|0]; }
  function ease(t){ return t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2; }

  /* ───────────── 1. 起盘仪式 ───────────── */
  var ritual = null;
  function svgLuopan(){
    var s = '<svg viewBox="-200 -200 400 400" class="mo-lp" aria-hidden="true">';
    s += '<circle r="196" class="mo-lp-edge"/><circle r="188" class="mo-lp-thin"/>';
    s += '<g class="mo-lp-r1">';
    for (var i=0;i<24;i++){
      var a = i*15, rad = (a-90)*Math.PI/180;
      s += '<text transform="translate('+(170*Math.cos(rad)).toFixed(1)+' '+(170*Math.sin(rad)).toFixed(1)+') rotate('+a+')" class="mo-lp-jq'+(i%6===3?' mj':'')+'">'+JQ[i]+'</text>';
    }
    s += '</g><circle r="154" class="mo-lp-thin"/><g class="mo-lp-r2">';
    for (var j=0;j<12;j++){
      var b = j*30, rb = (b-90)*Math.PI/180;
      s += '<text transform="translate('+(136*Math.cos(rb)).toFixed(1)+' '+(136*Math.sin(rb)).toFixed(1)+') rotate('+b+')" class="mo-lp-dz">'+DZs[(j+6)%12]+'</text>';
      var lb = (b-75)*Math.PI/180;
      s += '<line x1="'+(120*Math.cos(lb)).toFixed(1)+'" y1="'+(120*Math.sin(lb)).toFixed(1)+'" x2="'+(152*Math.cos(lb)).toFixed(1)+'" y2="'+(152*Math.sin(lb)).toFixed(1)+'" class="mo-lp-tick"/>';
    }
    s += '</g><circle r="118" class="mo-lp-thin"/><g class="mo-lp-r3">';
    for (var k=0;k<10;k++){
      var c = k*36, rc = (c-90)*Math.PI/180;
      s += '<text transform="translate('+(100*Math.cos(rc)).toFixed(1)+' '+(100*Math.sin(rc)).toFixed(1)+') rotate('+c+')" class="mo-lp-tg">'+TGs[k]+'</text>';
    }
    s += '</g><circle r="80" class="mo-lp-thin"/>';
    s += '<g class="mo-lp-taiji"><circle r="26" fill="#efe2c4"/><path d="M0,-26 A26,26 0 0,1 0,26 A13,13 0 0,1 0,0 A13,13 0 0,0 0,-26Z" fill="#1b1714"/><circle cy="-13" r="4.2" fill="#efe2c4"/><circle cy="13" r="4.2" fill="#1b1714"/></g>';
    s += '<line x1="0" y1="-198" x2="0" y2="-60" class="mo-lp-needle"/>';
    return s + '</svg>';
  }

  function buildRitual(){
    var el = document.createElement('div');
    el.id = 'mo-ritual';
    el.setAttribute('role','status');
    el.setAttribute('aria-label','正在排盘');
    var cols = '', labels = ['年柱','月柱','日柱','时柱'];
    for (var i=0;i<4;i++){
      cols += '<div class="mo-col'+(i===2?' mo-dm':'')+'"><div class="mo-lab">'+labels[i]+'</div>'+
              '<div class="mo-ch mo-t">'+rnd(TGs)+'</div><div class="mo-ch mo-b">'+rnd(DZs)+'</div></div>';
    }
    el.innerHTML = '<div class="mo-stage">'+svgLuopan()+
      '<div class="mo-cols">'+cols+'</div>'+
      '<div class="mo-cap">校真太阳时</div>'+
      '<div class="mo-skip">轻触跳过</div></div>';
    document.body.appendChild(el);
    return el;
  }

  function startRitual(){
    var el = buildRitual();
    var cells = el.querySelectorAll('.mo-ch');
    var spin = setInterval(function(){
      for (var i=0;i<cells.length;i++){
        if (cells[i].classList.contains('mo-lock')) continue;
        cells[i].textContent = cells[i].classList.contains('mo-t') ? rnd(TGs) : rnd(DZs);
      }
    }, 55);
    var timers = [], done = false;
    ritual = { el: el, finish: finish };

    function finish(){
      if (done) return; done = true;
      clearInterval(spin); timers.forEach(clearTimeout);
      try { sessionStorage.setItem('mo:'+location.search, '1'); } catch(e){}
      root.classList.remove('mo-boot');
      el.classList.add('mo-out');
      setTimeout(function(){ if (el.parentNode) el.parentNode.removeChild(el); }, 900);
      ritual = null;
      initReveal();
    }
    el.addEventListener('click', finish);
    document.addEventListener('keydown', function k(){ document.removeEventListener('keydown', k); finish(); });

    // 计算在 DOMContentLoaded 同步完成，此处读取已渲染的四柱
    return function lockIn(){
      var pillars = document.querySelectorAll('#res-steps .pillar');
      if (pillars.length < 4) { timers.push(setTimeout(finish, 400)); return; }
      var cap = el.querySelector('.mo-cap');
      var caps = ['定年柱 · 立春为界','定月柱 · 节气为界','定日柱 · 六十甲子','定时柱 · 五鼠遁'];
      var cols = el.querySelectorAll('.mo-col');
      for (var i=0;i<4;i++) (function(i){
        timers.push(setTimeout(function(){
          var pt = pillars[i].querySelector('.pt'), pb = pillars[i].querySelector('.pb');
          var tCell = cols[i].querySelector('.mo-t'), bCell = cols[i].querySelector('.mo-b');
          tCell.textContent = pt.firstChild.textContent.trim();
          bCell.textContent = pb.firstChild.textContent.trim();
          tCell.style.color = pt.style.color; bCell.style.color = pb.style.color;
          tCell.classList.add('mo-lock'); bCell.classList.add('mo-lock');
          cols[i].classList.add('mo-locked');
          cap.textContent = caps[i];
        }, 620 + i*330));
      })(i);
      timers.push(setTimeout(function(){ cap.textContent = '五行量化 · 取用神 · 排大运'; el.classList.add('mo-settled'); }, 620 + 4*330));
      timers.push(setTimeout(finish, 620 + 4*330 + 750));
    };
  }

  /* ───────────── 2 & 3. 滚动渐显 + 数据生长 ───────────── */
  var revealInited = false;
  function prepBars(scope){
    var bars = scope.querySelectorAll('.hb-fill,.gauge-fill');
    for (var i=0;i<bars.length;i++){
      var b = bars[i];
      if (b.dataset.moW !== undefined) continue;
      b.dataset.moW = b.style.width;
      b.style.transition = 'none';
      b.style.width = '0';
    }
    var vals = scope.querySelectorAll('.hb-val');
    for (var j=0;j<vals.length;j++){
      var v = vals[j], n = parseFloat(v.textContent);
      if (isFinite(n) && /^-?\d+(\.\d+)?$/.test(v.textContent.trim())) { v.dataset.moN = v.textContent.trim(); v.textContent = (0).toFixed(2); }
    }
  }
  function growBars(scope){
    var bars = scope.querySelectorAll('[data-mo-w]');
    for (var i=0;i<bars.length;i++) (function(b, i){
      b.style.transition = 'width .9s cubic-bezier(.2,.75,.25,1) '+Math.min(i*45, 500)+'ms';
      requestAnimationFrame(function(){ b.style.width = b.dataset.moW; b.removeAttribute('data-mo-w'); });
    })(bars[i], i);
    var vals = scope.querySelectorAll('[data-mo-n]');
    if (!vals.length) return;
    var t0 = performance.now(), D = 900;
    (function tick(now){
      var p = Math.min(1, (now - t0)/D), e = 1-Math.pow(1-p,3);
      for (var j=0;j<vals.length;j++){
        var target = parseFloat(vals[j].dataset.moN);
        vals[j].textContent = p < 1 ? (target*e).toFixed(2) : vals[j].dataset.moN;
      }
      if (p < 1) requestAnimationFrame(tick);
      else for (var k=0;k<vals.length;k++) vals[k].removeAttribute('data-mo-n');
    })(t0);
  }
  function restoreAll(){
    var bars = document.querySelectorAll('[data-mo-w]');
    for (var i=0;i<bars.length;i++){ bars[i].style.transition='none'; bars[i].style.width = bars[i].dataset.moW; bars[i].removeAttribute('data-mo-w'); }
    var vals = document.querySelectorAll('[data-mo-n]');
    for (var j=0;j<vals.length;j++){ vals[j].textContent = vals[j].dataset.moN; vals[j].removeAttribute('data-mo-n'); }
    var rv = document.querySelectorAll('.mo-reveal:not(.mo-in),.mo-blk:not(.mo-in)');
    for (var k=0;k<rv.length;k++) rv[k].classList.add('mo-in','mo-instant');
    if (sweep) { sweep.p = 1; if (window.drawChart) window.drawChart(); }
  }

  // 卡片很高（单节可达 5000px），所以按「块」逐个观察：卡片本体淡入，
  // 卡内每个子块进入视口时才浮现；同一批进入的块错落 70ms。
  function onBlock(el, k){
    el.style.setProperty('--mo-d', Math.min(k, 6));
    el.classList.add('mo-in');
    growBars(el);
    var pil = el.querySelectorAll('.pillar');
    for (var i=0;i<pil.length;i++) pil[i].style.setProperty('--mo-i', i);
    if (el.id === 'chart-container' || el.querySelector('#fortune-chart')) startSweep();
    var tl = el.classList.contains('luck-timeline') ? el : el.querySelector('.luck-timeline');
    if (tl) markCurrentLuck(tl);
  }

  function initReveal(){
    if (revealInited) return; revealInited = true;
    var cards = document.querySelectorAll('#res-steps > .card, #chart-container');
    if (!('IntersectionObserver' in window)) { restoreAll(); return; }
    var io = new IntersectionObserver(function(ents){
      var k = 0;
      ents.forEach(function(en){
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        if (en.target.classList.contains('mo-blk')) onBlock(en.target, k++);
        else en.target.classList.add('mo-in');
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    for (var i=0;i<cards.length;i++){
      var c = cards[i];
      c.classList.add('mo-reveal');
      io.observe(c);
      var sec = c.querySelector('.step-section');
      var kids = c.id === 'chart-container' ? [c] : (sec ? sec.children : c.children);
      for (var j=0;j<kids.length;j++){
        kids[j].classList.add('mo-blk');
        prepBars(kids[j]);
        io.observe(kids[j]);
      }
    }
    initForceFields();
  }

  /* ───────────── 4. 五行力场粒子 ───────────── */
  var fields = [], loopOn = false;
  var WXC = ['#2d8a4e','#d94f4f','#b8860b','#9a9a9a','#2e6bc5'];
  function hex2rgb(h){ return [parseInt(h.substr(1,2),16), parseInt(h.substr(3,2),16), parseInt(h.substr(5,2),16)]; }
  var WXRGB = WXC.map(hex2rgb);

  function makeField(baseId, data){
    var base = document.getElementById(baseId);
    if (!base || !data || !data.Vfinal) return;
    var host = base.parentNode;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var ov = document.createElement('canvas');
    ov.className = 'mo-field';
    host.appendChild(ov);

    var V = data.Vfinal, Vmax = Math.max.apply(null, V) || 1;
    var order = [1,2,3,4,0], cx = 260, cy = 265, R = 170, pts = [];
    for (var i=0;i<5;i++){
      var a = -Math.PI/2 + i*2*Math.PI/5;
      pts.push({ x: cx + R*Math.cos(a), y: cy + R*Math.sin(a), wx: order[i], r: 22 + V[order[i]]/Vmax*28 });
    }
    // 与 drawArrow 相同的起止点：源节点边缘 → 目标标准半径
    function seg(from, to){
      var dx = to.x-from.x, dy = to.y-from.y, d = Math.sqrt(dx*dx+dy*dy), ux = dx/d, uy = dy/d;
      var r1 = from.r + 4, r2 = 22 + 14 + 4;
      return { sx: from.x+ux*r1, sy: from.y+uy*r1, ex: to.x-ux*r2, ey: to.y-uy*r2, a: from.wx, b: to.wx };
    }
    var sheng = [], ke = [], parts = [];
    for (var s=0;s<5;s++){
      var g = seg(pts[s], pts[(s+1)%5]); g.k = V[pts[s].wx]/Vmax; sheng.push(g);
      var n = Math.round(2 + 7*g.k);
      for (var m=0;m<n;m++) parts.push({ e: g, t: m/n + Math.random()*0.08, v: 0.22 + 0.12*Math.random() });
      var kk = seg(pts[s], pts[(s+2)%5]); kk.k = V[pts[s].wx]/Vmax; kk.ph = Math.random(); ke.push(kk);
    }
    var god = (data.usefulGod && data.usefulGod.candidates && data.usefulGod.candidates.length) ? data.usefulGod.candidates[0].w : -1;
    var godPt = null; pts.forEach(function(p){ if (p.wx === god) godPt = p; });
    var f = { base: base, ov: ov, parts: parts, ke: ke, god: godPt, visible: false, last: 0 };
    fields.push(f);
    new IntersectionObserver(function(es){ f.visible = es[0].isIntersecting; if (f.visible) startLoop(); else clearField(f); }).observe(base);
  }
  function clearField(f){ var c = f.ov.getContext('2d'); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,f.ov.width,f.ov.height); }

  function drawField(f, now, dt){
    var b = f.base, ov = f.ov, dp = window.devicePixelRatio || 1;
    var w = b.clientWidth, h = b.clientHeight;
    if (!w) return;
    if (ov.width !== Math.round(w*dp) || ov.height !== Math.round(h*dp)){
      ov.width = Math.round(w*dp); ov.height = Math.round(h*dp);
    }
    ov.style.left = b.offsetLeft+'px'; ov.style.top = b.offsetTop+'px';
    ov.style.width = w+'px'; ov.style.height = h+'px';
    var c = ov.getContext('2d'), sx = w/520, sy = h/520;
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,ov.width,ov.height);
    c.setTransform(dp*sx,0,0,dp*sy,0,0);

    // 用神光晕
    if (f.god){
      var ph = (now/2200) % 1;
      c.beginPath(); c.arc(f.god.x, f.god.y, f.god.r*(1+ph*0.9), 0, Math.PI*2);
      c.strokeStyle = 'rgba(201,150,40,'+(0.55*(1-ph)).toFixed(3)+')'; c.lineWidth = 2; c.stroke();
    }
    // 相克脉冲：一段短划沿克线快速掠过
    for (var i=0;i<f.ke.length;i++){
      var k = f.ke[i], t = ((now/2600) + k.ph) % 1;
      if (t > 0.45) continue;
      var u = t/0.45, x0 = k.sx+(k.ex-k.sx)*u, y0 = k.sy+(k.ey-k.sy)*u, u2 = Math.max(0,u-0.12);
      c.beginPath(); c.moveTo(k.sx+(k.ex-k.sx)*u2, k.sy+(k.ey-k.sy)*u2); c.lineTo(x0, y0);
      c.strokeStyle = 'rgba(217,79,79,'+(0.15+0.45*k.k*Math.sin(Math.PI*u)).toFixed(3)+')';
      c.lineWidth = 1 + 2*k.k; c.lineCap = 'round'; c.stroke();
    }
    // 相生粒子：母色 → 子色
    for (var j=0;j<f.parts.length;j++){
      var p = f.parts[j], e = p.e;
      p.t += p.v*dt; if (p.t >= 1) p.t -= 1;
      var A = WXRGB[e.a], B = WXRGB[e.b], q = p.t;
      var x = e.sx+(e.ex-e.sx)*q, y = e.sy+(e.ey-e.sy)*q;
      var al = Math.sin(Math.PI*q) * (0.55 + 0.4*e.k);
      c.beginPath(); c.arc(x, y, 1.6 + 1.8*e.k, 0, Math.PI*2);
      c.fillStyle = 'rgba('+((A[0]+(B[0]-A[0])*q)|0)+','+((A[1]+(B[1]-A[1])*q)|0)+','+((A[2]+(B[2]-A[2])*q)|0)+','+al.toFixed(3)+')';
      c.fill();
    }
  }
  function startLoop(){
    if (loopOn) return; loopOn = true;
    var last = performance.now();
    (function frame(now){
      var dt = Math.min(0.05, (now-last)/1000); last = now;
      var any = false;
      for (var i=0;i<fields.length;i++) if (fields[i].visible){ any = true; drawField(fields[i], now, dt); }
      if (any && !document.hidden) requestAnimationFrame(frame); else loopOn = false;
    })(last);
  }
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) fields.some(function(f){ return f.visible; }) && startLoop(); });
  function initForceFields(){
    // drawWxForceField 在 runCalculation 末尾 50ms 后才执行
    setTimeout(function(){
      makeField('wxForceField', window._wxFieldData);
      makeField('wxForceFieldDY', window._wxFieldDataDY);
    }, 120);
  }

  /* ───────────── 5. 运势曲线描绘 ───────────── */
  var sweep = null;
  function hookChart(){
    if (typeof window.drawChart !== 'function' || !window.chartState) return;
    var orig = window.drawChart;
    window.drawChart = function(){
      var cs = window.chartState;
      if (!sweep || sweep.p >= 1 || !cs.ctx) return orig.apply(this, arguments);
      var g = cs.ctx, W = cs.W, H = cs.H, M = cs.margin, cW = W - M.l - M.r;
      var x = M.l + cW*ease(sweep.p);
      g.clearRect(0,0,W,H);
      g.save(); g.beginPath(); g.rect(0,0,x,H); g.clip();
      orig.apply(this, arguments);
      g.restore();
      // 朱砂笔锋
      var gr = g.createLinearGradient(x-26,0,x,0);
      gr.addColorStop(0,'rgba(178,58,46,0)'); gr.addColorStop(1,'rgba(178,58,46,.22)');
      g.fillStyle = gr; g.fillRect(x-26, M.t, 26, H-M.t-M.b);
      g.fillStyle = 'rgba(178,58,46,.85)'; g.fillRect(x-1, M.t, 2, H-M.t-M.b);
    };
    var c = document.getElementById('fortune-chart');
    if (c) c.addEventListener('mousemove', function(){ if (sweep && sweep.p < 1) sweep.p = 1; }, true);
  }
  function startSweep(){
    if (!window.chartState || !window.chartState.ctx || (sweep && sweep.started)) return;
    sweep = { p: 0, started: true };
    var t0 = performance.now(), D = 1700;
    (function tick(now){
      if (sweep.p >= 1){ window.drawChart(); return; }
      sweep.p = Math.min(1, (now - t0)/D);
      window.drawChart();
      requestAnimationFrame(tick);
    })(t0);
  }

  /* ───────────── 6. 当前大运 ───────────── */
  function markCurrentLuck(tl){
    var yr = new Date().getFullYear(), items = tl.querySelectorAll('.luck-item');
    for (var i=0;i<items.length;i++){
      var age = items[i].querySelector('.li-age');
      var m = age && age.innerHTML.split('<br>')[1];
      m = m && m.match(/(\d{4})\D+(\d{4})/);
      if (m && yr >= +m[1] && yr <= +m[2]){
        items[i].classList.add('mo-now');
        var it = items[i];
        setTimeout(function(){ tl.scrollTo({ left: it.offsetLeft - tl.clientWidth/2 + it.offsetWidth/2, behavior: 'smooth' }); }, 500);
        break;
      }
    }
  }

  /* ───────────── 启动 ───────────── */
  var lockIn = null;
  if (root.classList.contains('mo-boot') && document.body) lockIn = startRitual();
  else root.classList.remove('mo-boot');

  function boot(){
    hookChart();
    if (lockIn) lockIn(); else initReveal();
  }
  // runCalculation 挂在 window 的 DOMContentLoaded 上且先于本文件注册；
  // 同样挂在 window 上才能保证排在它之后（document 上的监听会先于 window 触发）
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.addEventListener('beforeprint', function(){ if (ritual) ritual.finish(); restoreAll(); });
})();
