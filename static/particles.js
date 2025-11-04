// particles.js - simple subtle moving glow blobs background
function initParticles(selector = '#background-canvas') {
  const el = document.querySelector(selector);
  if (!el) return;
  el.style.position = 'fixed'; el.style.inset = '0'; el.style.zIndex = '0'; el.style.pointerEvents = 'none';

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%'; canvas.style.height = '100%'; canvas.style.display = 'block';
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const blobs = [];
  const colors = ['rgba(77,208,225,0.06)', 'rgba(240,98,146,0.05)', 'rgba(125,200,255,0.04)'];

  for (let i=0;i<8;i++){
    blobs.push({
      x: Math.random()*canvas.width,
      y: Math.random()*canvas.height,
      r: 80 + Math.random()*180,
      vx: (Math.random()-0.5)*0.4,
      vy: (Math.random()-0.5)*0.4,
      c: colors[i % colors.length]
    });
  }

  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    blobs.forEach(b=>{
      b.x += b.vx; b.y += b.vy;
      if (b.x < -200) b.x = canvas.width + 200;
      if (b.x > canvas.width + 200) b.x = -200;
      if (b.y < -200) b.y = canvas.height + 200;
      if (b.y > canvas.height + 200) b.y = -200;
      const g = ctx.createRadialGradient(b.x,b.y,b.r*0.1,b.x,b.y,b.r);
      g.addColorStop(0, b.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
    });
    requestAnimationFrame(draw);
  }
  draw();
}
