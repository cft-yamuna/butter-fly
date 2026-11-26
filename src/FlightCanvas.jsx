import { useEffect, useLayoutEffect, useRef } from 'react';
import ButterflyScene from './ButterflyScene.js';
import { advanceFlyer, createFlightProfile, gatheringSpots, scatterFlyers, updateChases } from './flightModel.js';
import { advanceLanding, afterTakeoffStep, assignTiles, beforeTakeoffStep, endLanding, startLanding, startTakeoff } from './flightLanding.js';

export default function FlightCanvas({ butterflies, active, explorable, scatterOrigins, landingSlots, onArrange, onLanded, onActivity, onExplore, error }) {
  const stageRef = useRef(null);
  const sceneRef = useRef(null);
  const flyersRef = useRef([]);
  const activeRef = useRef(active);
  const explorableRef = useRef(explorable);
  const landedRef = useRef(null);
  const arrangeRef = useRef(onArrange);
  activeRef.current = active;
  explorableRef.current = explorable;
  arrangeRef.current = onArrange;

  // Idle → gallery: the flying butterflies land on the gallery tiles in the 3D scene, then
  // the gallery takes over. Each takes a tile near where it is flying and the gallery is
  // arranged to match. Without slots, any landed butterflies take off again.
  useLayoutEffect(() => {
    const flyers = flyersRef.current;
    if (!landingSlots) {
      endLanding(flyers);
      landedRef.current = null;
      return;
    }
    if (!flyers.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onLanded();
      return;
    }
    const width = window.innerWidth;
    const height = window.innerHeight;
    const { order, targets } = assignTiles(flyers, landingSlots, { width, height });
    arrangeRef.current(order);
    startLanding(flyers, targets, {
      time: performance.now(),
      width,
      height,
      visualScale: Math.sqrt(width * height / (1920 * 1080))
    });
    landedRef.current = onLanded;
  }, [landingSlots, onLanded]);

  useLayoutEffect(() => {
    if (!active || !scatterOrigins || !flyersRef.current.length) return;
    const visualScale = Math.sqrt(window.innerWidth * window.innerHeight / (1920 * 1080));
    const origins = Object.fromEntries(Object.entries(scatterOrigins).map(([id, origin]) => [id, {
      ...origin,
      size: origin.size / visualScale
    }]));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    endLanding(flyersRef.current);
    scatterFlyers(flyersRef.current, origins, performance.now(), reduced);
    // Only butterflies sitting on a visible tile lift off from it; the rest fly in from the edge.
    if (!reduced) startTakeoff(flyersRef.current.filter(flyer => {
      const origin = origins[flyer.id];
      return origin && origin.x >= 0 && origin.x <= 1 && origin.y >= 0 && origin.y <= 1;
    }), performance.now());
  }, [active, scatterOrigins]);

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
    let avoid = null;
    let avoidCheckedAt = -Infinity;
    const chases = { nextAt: performance.now() + 6000, max: 2 };
    const shuffled = [...butterflies];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
    }
    // Uneven from the start: most begin bunched round the gathering spots, the rest
    // anywhere, so the pond shows clusters and open stretches rather than an even spread.
    const spots = gatheringSpots(performance.now());
    const aspect = window.innerHeight / window.innerWidth;
    const startAt = () => {
      if (Math.random() > .65) return { x: .05 + Math.random() * .9, y: .06 + Math.random() * .88 };
      const spot = spots[Math.floor(Math.random() * spots.length)];
      const scatter = spot.spread * .7;
      const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
      return {
        x: Math.min(.95, Math.max(.05, spot.x + gauss() * scatter * aspect)),
        y: Math.min(.94, Math.max(.06, spot.y + gauss() * scatter))
      };
    };
    const flyers = shuffled.map((item, index) => {
      const image = new Image();
      image.src = item.image;
      const baseSize = 76 + Math.random() * 76 + (index % 13 === 0 ? 36 : 0);
      const profile = createFlightProfile(Math.random, baseSize);
      const angle = Math.random() * Math.PI * 2;
      return {
        ...profile,
        image,
        id: item.id,
        ...startAt(),
        size: baseSize,
        baseSize,
        angle,
        heading: angle,
        vx: Math.cos(angle) * profile.cruiseSpeed,
        vy: Math.sin(angle) * profile.cruiseSpeed,
        depthVelocity: 0,
        wingPhase: Math.random() * Math.PI * 2,
        tilt: (Math.random() - .5) * .35,
        bank: 0,
        opacity: .82 + Math.random() * .18,
        ix: 0,
        iy: 0,
        dragging: false,
        exciteUntil: 0,
        idleHidden: false,
        hidden: false
      };
    });
    const world = new ButterflyScene(stage, flyers);
    flyersRef.current = flyers;

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      visualScale = Math.sqrt(width * height / (1920 * 1080));
      world.resize(width, height);
    }

    function nudge(x, y, force = 120, except = null) {
      for (const flyer of flyers) {
        if (flyer === except || flyer.dragging || flyer.hidden) continue;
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
        if (flyer.dragging || flyer.hidden || !flyer.image.complete || !flyer.image.naturalWidth) continue;
        const radius = Math.max(flyer.size * visualScale * (flyer.layerScale || 1) * .55, 30);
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
        const thinned = explorableRef.current;
        if (!thinned && time - avoidCheckedAt > 200) {
          avoidCheckedAt = time;
          const fact = document.querySelector('.wave-fact, .about-copy');
          const rect = fact?.getBoundingClientRect();
          const pad = 20 * visualScale;
          avoid = rect && rect.width ? { left: rect.left - pad, right: rect.right + pad, top: rect.top - pad, bottom: rect.bottom + pad } : null;
        } else if (thinned) avoid = null;
        for (const flyer of flyers) flyer.hidden = thinned && flyer.idleHidden;
        const visible = thinned ? flyers.filter(flyer => !flyer.hidden) : flyers;
        let landing = 0;
        let landed = 0;
        const step = {
          seconds,
          elapsed,
          width,
          height,
          visualScale,
          reducedMotion: reducedMotion.matches,
          layered: true,
          resting: true,
          avoid,
          time
        };
        updateChases(visible.filter(flyer => !flyer.landing && flyer.image.complete && flyer.image.naturalWidth), step, chases);
        for (const flyer of visible) {
          const image = flyer.image;
          if (flyer.landing) {
            landing++;
            if (!image.complete || !image.naturalWidth) {
              landed++;
              continue;
            }
            const ratio = image.naturalHeight / image.naturalWidth;
            if (flyer.landing.done || advanceLanding(flyer, { time, elapsed, width, height, visualScale })) landed++;
            flyer.renderedWidth = flyer.size * visualScale;
            flyer.renderedHeight = flyer.renderedWidth * ratio;
            continue;
          }
          if (!image.complete || !image.naturalWidth) continue;
          // After a wave the scatter starts each butterfly at its gallery-tile size;
          // ease it back to its idle-screen size so the flight looks the same as idle.
          if (flyer.size !== flyer.baseSize && !reducedMotion.matches) {
            flyer.size += (flyer.baseSize - flyer.size) * (1 - Math.exp(-1.2 * elapsed));
            if (Math.abs(flyer.baseSize - flyer.size) < .5) flyer.size = flyer.baseSize;
          }
          const ratio = image.naturalHeight / image.naturalWidth;
          const w = flyer.size * visualScale * (flyer.dragging ? 1.04 : 1);
          flyer.renderedWidth = w;
          flyer.renderedHeight = w * ratio;
          beforeTakeoffStep(flyer);
          advanceFlyer(flyer, visible, step);
          afterTakeoffStep(flyer, time, elapsed);
        }
        world.render(time);
        if (landing && landed === landing && landedRef.current) {
          const done = landedRef.current;
          landedRef.current = null;
          done();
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
      if (explorableRef.current && activeRef.current && Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) < 12) {
        onExplore({
          items: shuffled,
          origins: Object.fromEntries(flyers.filter(flyer => !flyer.hidden).map(flyer => {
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
      flyersRef.current = [];
      world.dispose();
    };
  }, [butterflies, onActivity, onExplore]);

  return <section id="ambient" ref={sceneRef} className="scene ambient" aria-label="Butterfly Garden" hidden={!active}>
    <div id="flightCanvas" ref={stageRef} aria-hidden="true" />
    {error && <p id="ambientStatus" className="ambient-error" role="alert">{error}</p>}
  </section>;
}
