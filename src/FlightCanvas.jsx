import { useEffect, useRef } from 'react';
import ButterflyScene from './ButterflyScene.js';

export default function FlightCanvas({ butterflies, active, onActivity, onExplore, error }) {
  const stageRef = useRef(null);
  const sceneRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const stage = stageRef.current;
    const scene = sceneRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const touches = new Map();
    let width = 0;
    let height = 0;
    let visualScale = 1;
    let frame;
    let lastFrame = 0;
    const shuffled = [...butterflies];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
    }
    const columns = Math.ceil(Math.sqrt(shuffled.length * window.innerWidth / window.innerHeight));
    const rows = Math.ceil(shuffled.length / columns);
    const flyers = shuffled.map((item, index) => {
      const image = new Image();
      image.src = item.image;
      return {
        image,
        id: item.id,
        x: (index % columns + .05 + Math.random() * .9) / columns,
        y: (Math.floor(index / columns) + .05 + Math.random() * .9) / rows,
        size: 95 + Math.random() * 95 + (index % 13 === 0 ? 45 : 0),
        angle: Math.random() * Math.PI * 2,
        driftSpeed: 16 + Math.random() * 28,
        turnBias: (Math.random() - .5) * .32,
        turnRate: .35 + Math.random() * .8,
        turnStrength: .16 + Math.random() * .28,
        phase: Math.random() * Math.PI * 2,
        wingPhase: Math.random() * Math.PI * 2,
        flapSpeed: 7 + Math.random() * 4,
        wingAsymmetry: .025 + Math.random() * .035,
        pitch: 18 + Math.random() * 14,
        tilt: (Math.random() - .5) * .35,
        depth: -55 + Math.random() * 110,
        bank: 0,
        opacity: .82 + Math.random() * .18,
        ix: 0,
        iy: 0,
        dragging: false,
        exciteUntil: 0
      };
    });
    const world = new ButterflyScene(stage, flyers);

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      visualScale = Math.sqrt(width * height / (1920 * 1080));
      world.resize(width, height);
    }

    function nudge(x, y, force = 120, except = null) {
      for (const flyer of flyers) {
        if (flyer === except || flyer.dragging) continue;
        const dx = flyer.x * width - x;
        const dy = flyer.y * height - y;
        const distance = Math.hypot(dx, dy);
        const radius = Math.max(120, 280 * visualScale);
        if (distance > radius) continue;
        const impulse = force * visualScale * (1 - distance / radius);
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
        const radius = Math.max(flyer.size * visualScale * .55, 30);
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
        for (const flyer of flyers) {
          const image = flyer.image;
          if (!image.complete || !image.naturalWidth) continue;
          const excited = time < flyer.exciteUntil || flyer.dragging;
          if (!reducedMotion.matches) {
            flyer.wingPhase += elapsed * flyer.flapSpeed * (excited ? 1.3 : 1);
          }
          if (!reducedMotion.matches && !flyer.dragging) {
            const turn = flyer.turnBias + Math.sin(seconds * flyer.turnRate + flyer.phase) * flyer.turnStrength;
            flyer.angle += turn * elapsed;
            const targetBank = Math.max(-.48, Math.min(.48, -turn * 1.45 + Math.sin(seconds * .7 + flyer.phase) * .07));
            flyer.bank += (targetBank - flyer.bank) * Math.min(1, elapsed * 3.5);
            flyer.x += (Math.cos(flyer.angle) * flyer.driftSpeed * visualScale / width + flyer.ix) * elapsed;
            flyer.y += (Math.sin(flyer.angle) * flyer.driftSpeed * visualScale / height + flyer.iy) * elapsed;
            const decay = Math.exp(-2.6 * elapsed);
            flyer.ix *= decay;
            flyer.iy *= decay;
            if (flyer.x > 1.04 || flyer.x < -.04) {
              flyer.x = Math.max(-.04, Math.min(1.04, flyer.x));
              flyer.angle = Math.PI - flyer.angle;
            }
            if (flyer.y > 1.06 || flyer.y < -.06) {
              flyer.y = Math.max(-.06, Math.min(1.06, flyer.y));
              flyer.angle = -flyer.angle;
            }
          }

          const ratio = image.naturalHeight / image.naturalWidth;
          const w = flyer.size * visualScale * (flyer.dragging ? 1.04 : 1);
          const h = w * ratio;
          flyer.renderedWidth = w;
          flyer.renderedHeight = h;

          const leftStroke = reducedMotion.matches ? 0 : (Math.sin(flyer.wingPhase - flyer.wingAsymmetry) + 1) / 2;
          const rightStroke = reducedMotion.matches ? 0 : (Math.sin(flyer.wingPhase + flyer.wingAsymmetry) + 1) / 2;
          flyer.leftFold = .06 + leftStroke * 1.28;
          flyer.rightFold = .06 + rightStroke * 1.28;
          flyer.feather = reducedMotion.matches ? 0 : Math.sin(flyer.wingPhase - .55) * 7;
          flyer.renderedBob = reducedMotion.matches || flyer.dragging ? 0
            : (Math.sin(flyer.wingPhase - .55) * 2.5 + Math.sin(seconds + flyer.phase) * 2) * visualScale;
          flyer.renderedPitch = flyer.pitch + (reducedMotion.matches ? 0 : Math.sin(flyer.wingPhase) * 3);
        }
        world.render(time);
      }
      frame = requestAnimationFrame(animate);
    }

    function pointerDown(event) {
      if (event.target.closest('button')) return;
      onActivity();
      const flyer = nearest(event.clientX, event.clientY);
      touches.set(event.pointerId, {
        flyer,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: flyer ? flyer.x * width - event.clientX : 0,
        offsetY: flyer ? flyer.y * height - event.clientY : 0,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        vx: 0,
        vy: 0
      });
      try { scene.setPointerCapture(event.pointerId); } catch { /* synthetic pointers have no active capture */ }
      if (flyer) {
        flyer.dragging = true;
        flyer.ix = 0;
        flyer.iy = 0;
        flyer.exciteUntil = performance.now() + 1000;
      } else nudge(event.clientX, event.clientY);
    }

    function pointerMove(event) {
      const touch = touches.get(event.pointerId);
      if (!touch) {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') nudge(event.clientX, event.clientY, 40);
        return;
      }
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
      if (activeRef.current && Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) < 12) {
        onExplore({
          items: shuffled,
          origins: Object.fromEntries(flyers.map(flyer => {
            const angle = flyer.angle + Math.PI / 2 + flyer.tilt;
            return [flyer.id, { x: flyer.x, y: flyer.y, size: flyer.size, rotation: Math.atan2(Math.sin(angle), Math.cos(angle)) }];
          }))
        });
      }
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
      world.dispose();
    };
  }, [butterflies, onActivity, onExplore]);

  return <section id="ambient" ref={sceneRef} className="scene ambient" aria-label="Butterfly Garden" hidden={!active}>
    <div id="flightCanvas" ref={stageRef} aria-hidden="true" />
    {error && <p id="ambientStatus" className="ambient-error" role="alert">{error}</p>}
  </section>;
}
