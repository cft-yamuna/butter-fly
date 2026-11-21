import { useEffect, useRef } from 'react';

export default function FlightCanvas({ butterflies, active, onActivity, onExplore, error }) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    const scene = sceneRef.current;
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const touches = new Map();
    let width = 0;
    let height = 0;
    let frame;
    let lastFrame = 0;
    const flyers = butterflies.filter((_, index) => index % 4 === 0).slice(0, 35).map((item, index) => {
      const image = new Image();
      image.src = item.image;
      return {
        image,
        x: Math.random() * 1.15,
        y: Math.random() * 1.1,
        size: (index % 8 === 0 ? 125 : 52) + Math.random() * 90,
        vx: (.004 + Math.random() * .009) * (index % 2 ? 1 : -1),
        vy: (Math.random() - .5) * .006,
        phase: Math.random() * Math.PI * 2,
        speed: 1.8 + Math.random() * 1.8,
        tilt: (Math.random() - .5) * .35,
        ix: 0,
        iy: 0,
        dragging: false,
        exciteUntil: 0
      };
    });

    function resize() {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    function nudge(x, y, force = 120, except = null) {
      for (const flyer of flyers) {
        if (flyer === except || flyer.dragging) continue;
        const dx = flyer.x * width - x;
        const dy = flyer.y * height - y;
        const distance = Math.hypot(dx, dy);
        if (distance > 280) continue;
        const impulse = force * (1 - distance / 280);
        const safeDistance = Math.max(distance, 1);
        flyer.ix = Math.max(-.15, Math.min(.15, flyer.ix + dx / safeDistance * impulse / width));
        flyer.iy = Math.max(-.15, Math.min(.15, flyer.iy + dy / safeDistance * impulse / height));
        flyer.exciteUntil = performance.now() + 1000;
      }
    }

    function nearest(x, y) {
      let chosen = null;
      let best = Infinity;
      for (const flyer of flyers) {
        if (flyer.dragging || !flyer.image.complete || !flyer.image.naturalWidth) continue;
        const radius = Math.max(flyer.size * .55, 58);
        const distance = Math.hypot(flyer.x * width - x, flyer.y * height - y) / radius;
        if (distance < 1.25 && distance < best) {
          chosen = flyer;
          best = distance;
        }
      }
      return chosen;
    }

    function animate(time) {
      const seconds = time / 1000;
      const elapsed = Math.min((time - lastFrame) / 1000 || 0, .05);
      lastFrame = time;
      if (activeRef.current) {
        ctx.clearRect(0, 0, width, height);
        for (const flyer of flyers) {
          const image = flyer.image;
          if (!image.complete || !image.naturalWidth) continue;
          if (!reducedMotion.matches && !flyer.dragging) {
            flyer.x += (flyer.vx + flyer.ix) * elapsed;
            flyer.y += (flyer.vy + flyer.iy) * elapsed;
            const decay = Math.exp(-2.6 * elapsed);
            flyer.ix *= decay;
            flyer.iy *= decay;
            if (flyer.x > 1.15) flyer.x = -.15;
            if (flyer.x < -.15) flyer.x = 1.15;
            if (flyer.y > 1.15) flyer.y = -.15;
            if (flyer.y < -.15) flyer.y = 1.15;
          }
          const ratio = image.naturalHeight / image.naturalWidth;
          const excited = time < flyer.exciteUntil || flyer.dragging;
          const flap = reducedMotion.matches ? 1 : .67 + .33 * Math.abs(Math.sin(seconds * flyer.speed + flyer.phase));
          const w = flyer.size * (flyer.dragging ? 1.04 : 1);
          const h = w * ratio;
          ctx.save();
          ctx.translate(flyer.x * width, flyer.y * height + (reducedMotion.matches || flyer.dragging ? 0 : Math.sin(seconds + flyer.phase) * 5));
          ctx.rotate(flyer.tilt);
          ctx.globalAlpha = excited ? .82 : .72;
          ctx.drawImage(image, 0, 0, image.naturalWidth / 2, image.naturalHeight, -w * flap / 2, -h / 2, w * flap / 2, h);
          ctx.drawImage(image, image.naturalWidth / 2, 0, image.naturalWidth / 2, image.naturalHeight, 0, -h / 2, w * flap / 2, h);
          ctx.restore();
        }
      }
      frame = requestAnimationFrame(animate);
    }

    function pointerDown(event) {
      if (event.target.closest('button')) return;
      onActivity();
      const flyer = nearest(event.clientX, event.clientY);
      touches.set(event.pointerId, {
        flyer,
        offsetX: flyer ? flyer.x * width - event.clientX : 0,
        offsetY: flyer ? flyer.y * height - event.clientY : 0,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        vx: 0,
        vy: 0
      });
      scene.setPointerCapture(event.pointerId);
      if (flyer) {
        flyer.dragging = true;
        flyer.ix = 0;
        flyer.iy = 0;
        flyer.exciteUntil = performance.now() + 1000;
      } else nudge(event.clientX, event.clientY);
    }

    function pointerMove(event) {
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      if (touch.flyer) {
        touch.flyer.x = (event.clientX + touch.offsetX) / width;
        touch.flyer.y = (event.clientY + touch.offsetY) / height;
        touch.flyer.exciteUntil = performance.now() + 1000;
        const elapsed = Math.max(event.timeStamp - touch.lastTime, 12);
        touch.vx = Math.max(-.12, Math.min(.12, (event.clientX - touch.lastX) / elapsed * 1000 / width * .4));
        touch.vy = Math.max(-.12, Math.min(.12, (event.clientY - touch.lastY) / elapsed * 1000 / height * .4));
        nudge(event.clientX, event.clientY, 35, touch.flyer);
      } else nudge(event.clientX, event.clientY, 65);
      touch.lastX = event.clientX;
      touch.lastY = event.clientY;
      touch.lastTime = event.timeStamp;
    }

    function pointerUp(event) {
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      if (touch.flyer) {
        touch.flyer.dragging = false;
        touch.flyer.ix = touch.vx;
        touch.flyer.iy = touch.vy || -.02;
        touch.flyer.exciteUntil = performance.now() + 900;
      }
      touches.delete(event.pointerId);
    }

    resize();
    window.addEventListener('resize', resize);
    scene.addEventListener('pointerdown', pointerDown);
    scene.addEventListener('pointermove', pointerMove);
    scene.addEventListener('pointerup', pointerUp);
    scene.addEventListener('pointercancel', pointerUp);
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      scene.removeEventListener('pointerdown', pointerDown);
      scene.removeEventListener('pointermove', pointerMove);
      scene.removeEventListener('pointerup', pointerUp);
      scene.removeEventListener('pointercancel', pointerUp);
    };
  }, [butterflies, onActivity]);

  return <>
    <canvas id="flightCanvas" ref={canvasRef} aria-hidden="true" hidden={!active} />
    <section id="ambient" ref={sceneRef} className="scene ambient" aria-label="Butterfly Garden" hidden={!active}>
      <h1>Butterfly Garden</h1>
      <p id="ambientStatus">{error || 'Touch and move the butterflies'}</p>
      <button id="exploreButton" className="ambient-explore" type="button" onClick={onExplore}>Explore butterflies <span aria-hidden="true">→</span></button>
    </section>
  </>;
}
