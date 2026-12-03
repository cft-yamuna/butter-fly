import { useEffect, useLayoutEffect, useRef } from 'react';
import ButterflyScene from './ButterflyScene.js';
import { advanceFlyer, advanceGalleryRest, advanceRoosts, applyWind, createFlightProfile, gatheringSpots, repelFromPointer, scatterFlyers, startleAt, updateChases } from './flightModel.js';
import { advanceLanding, afterTakeoffStep, assignTiles, beforeTakeoffStep, endLanding, startLanding, startTakeoff } from './flightLanding.js';
import { applyFlightSettings } from './settings.js';

export default function FlightCanvas({ butterflies, settings, inert, active, gallery, explorable, scatterOrigins, waveStroke, landingSlots, onArrange, onSettleTile, onLanded, onActivity, onExplore, error }) {
  const stageRef = useRef(null);
  const sceneRef = useRef(null);
  const flyersRef = useRef([]);
  const activeRef = useRef(active);
  const explorableRef = useRef(explorable);
  const landedRef = useRef(null);
  const arrangeRef = useRef(onArrange);
  const galleryRef = useRef(null);
  const settingsRef = useRef(settings);
  const scatteredOriginsRef = useRef(null);
  activeRef.current = active;
  explorableRef.current = explorable;
  arrangeRef.current = onArrange;
  galleryRef.current = { viewportRef: gallery, landingSlots };
  settingsRef.current = settings;

  useEffect(() => {
    for (const flyer of flyersRef.current) applyFlightSettings(flyer, settings);
  }, [settings.flightSpeed, settings.wingBeat]);

  useEffect(() => {
    for (const flyer of flyersRef.current) {
      flyer.windX = flyer.windY = flyer.windDriftX = flyer.windDriftY = 0;
      flyer.ix = flyer.iy = 0;
    }
  }, [settings.handMode]);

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
    if (!flyers.length || settingsRef.current.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onLanded();
      return;
    }
    const width = window.innerWidth;
    const height = window.innerHeight;
    const { slots, restore } = landingSlots;
    const { order, targets } = assignTiles(flyers, slots, { width, height }, restore);
    if (!restore) arrangeRef.current(order);
    startLanding(flyers, targets, {
      time: performance.now(),
      width,
      height,
      visualScale: Math.sqrt(width * height / (1920 * 1080))
    });
    landedRef.current = onLanded;
  }, [landingSlots, onLanded]);

  useLayoutEffect(() => {
    if (!scatterOrigins) {
      scatteredOriginsRef.current = null;
      return;
    }
    if (!active || scatteredOriginsRef.current === scatterOrigins || !flyersRef.current.length) return;
    scatteredOriginsRef.current = scatterOrigins;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const visualScale = Math.sqrt(width * height / (1920 * 1080));
    const origins = Object.fromEntries(Object.entries(scatterOrigins).map(([id, origin]) => [id, {
      ...origin,
      size: origin.size / visualScale
    }]));
    const reduced = settingsRef.current.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const time = performance.now();
    for (const flyer of flyersRef.current) {
      const origin = origins[flyer.id];
      if (flyer.galleryBreathing && origin) {
        origin.folds = [flyer.leftFold, flyer.rightFold];
        origin.pitch = flyer.renderedPitch;
      }
      flyer.galleryBreathing = false;
    }
    endLanding(flyersRef.current);
    scatterFlyers(flyersRef.current, origins, time, reduced);
    // Only butterflies sitting on a visible tile lift off from it; the rest fly in from the edge.
    if (!reduced) startTakeoff(flyersRef.current.filter(flyer => {
      const origin = origins[flyer.id];
      return origin && origin.x >= 0 && origin.x <= 1 && origin.y >= 0 && origin.y <= 1;
    }), time, origins);
  }, [active, scatterOrigins]);

  // The first gust runs after the aligned flyers have been placed at their tile origins.
  useLayoutEffect(() => {
    const { gustStrength, reducedMotion } = settingsRef.current;
    if (!waveStroke || reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    applyWind(flyersRef.current, waveStroke.from, waveStroke.to, {
      time: performance.now(), width, height, gustStrength,
      visualScale: Math.sqrt(width * height / (1920 * 1080))
    }, { wave: true });
  }, [waveStroke]);

  useEffect(() => {
    const stage = stageRef.current;
    const scene = sceneRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const touches = new Map();
    const hoverPositions = new Map();
    let width = 0;
    let height = 0;
    let visualScale = 1;
    let frame;
    let lastFrame = 0;
    let avoid = null;
    let avoidCheckedAt = -Infinity;
    let galleryLayout = null;
    const chases = { nextAt: performance.now() + 6000, max: 2 };
    const roosts = { nextAt: 0, site: 0 };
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
      const flyer = {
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
        windX: 0,
        windY: 0,
        windDriftX: 0,
        windDriftY: 0,
        dragging: false,
        exciteUntil: 0,
        idleHidden: false,
        hidden: false
      };
      applyFlightSettings(flyer, settingsRef.current);
      return flyer;
    });
    const world = new ButterflyScene(stage, flyers);
    flyersRef.current = flyers;

    function resize() {
      if (galleryLayout) galleryLayout.slots = undefined;
      width = window.innerWidth;
      height = window.innerHeight;
      visualScale = Math.sqrt(width * height / (1920 * 1080));
      world.resize(width, height);
    }

    function galleryTiles() {
      const { viewportRef, landingSlots: slots } = galleryRef.current;
      const viewport = viewportRef?.current;
      if (!viewport) {
        galleryLayout = null;
        return null;
      }
      const scroll = viewport.scrollLeft;
      if (galleryLayout?.viewport === viewport && galleryLayout.slots === slots) {
        galleryLayout.scroll = scroll;
        return galleryLayout;
      }
      const previous = galleryLayout?.tiles;
      const tiles = new Map();
      for (const art of viewport.querySelectorAll('[data-rest-delay]')) {
        const id = art.parentElement.dataset.butterflyId;
        const box = art.getBoundingClientRect();
        const old = previous?.get(id);
        const tile = old?.art === art ? old : { art, breathesInSomeMode: art.hasAttribute('data-breathes-in-some-mode') };
        Object.assign(tile, { x: box.left + box.width / 2 + scroll, y: box.top + box.height / 2,
          width: art.offsetWidth, height: art.offsetHeight });
        tiles.set(id, tile);
      }
      galleryLayout = { viewport, slots, tiles, scroll };
      return galleryLayout;
    }

    function drawRestingTile(flyer, gallery, step) {
      flyer.hidden = true;
      flyer.galleryBreathing = false;
      const tile = gallery?.tiles.get(flyer.id);
      if (!tile) return;
      const { art, width: tileWidth, height: tileHeight } = tile;
      const x = tile.x - gallery.scroll;
      tile.readyAt ??= step.time + Number(art.dataset.restDelay);
      const shouldBreathe = !step.reducedMotion && (step.alignedBreathing === 'all'
        || (step.alignedBreathing === 'some' && tile.breathesInSomeMode));
      if (!shouldBreathe) tile.perch = null;
      if (!shouldBreathe || x < tileWidth / 2 || x > width - tileWidth / 2 || step.time < tile.readyAt
        || !flyer.image.complete || !flyer.image.naturalWidth) {
        if (art.hasAttribute('data-canvas')) delete art.dataset.canvas;
        return;
      }
      const ratio = flyer.image.naturalHeight / flyer.image.naturalWidth;
      const drawnWidth = Math.min(tileWidth, tileHeight / ratio);
      flyer.hidden = false;
      flyer.galleryBreathing = true;
      flyer.x = x / width;
      flyer.y = tile.y / height;
      flyer.angle = -Math.PI / 2;
      flyer.heading = flyer.angle;
      flyer.tilt = 0;
      flyer.renderedLayer = 0;
      flyer.layerScale = 1;
      flyer.depth = 0;
      flyer.renderedWidth = drawnWidth;
      flyer.renderedHeight = drawnWidth * ratio;
      flyer.size = drawnWidth / visualScale;
      flyer.opacity = 1;
      tile.perch = advanceGalleryRest(flyer, step, tile.perch);
      if (!art.hasAttribute('data-canvas')) art.dataset.canvas = '';
    }

    function animate() {
      // Use the same clock as pointer input even when the frame callback runs late.
      const time = performance.now();
      const seconds = time / 1000;
      const elapsed = Math.min((time - lastFrame) / 1000 || 0, .05);
      lastFrame = time;
      if (activeRef.current) {
        const { ambientMotion, alignedBreathing, breathingSpeed, gustStrength, reducedMotion: manualReducedMotion } = settingsRef.current;
        const reduce = reducedMotion.matches || manualReducedMotion;
        const gallery = galleryTiles();
        const thinned = explorableRef.current;
        if (!thinned && time - avoidCheckedAt > 200) {
          avoidCheckedAt = time;
          const copy = document.querySelector('.wave-fact, .about-copy');
          const rect = copy?.getBoundingClientRect();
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
          reducedMotion: reduce,
          gustStrength,
          alignedBreathing,
          breathingSpeed,
          layered: true,
          resting: true,
          roosting: thinned && ambientMotion === 'monarch-clusters',
          avoid,
          time
        };
        if (!gallery) {
          const flying = visible.filter(flyer => !flyer.landing && flyer.image.complete && flyer.image.naturalWidth);
          advanceRoosts(flying, step, roosts);
          updateChases(flying, step, chases);
        } else if (roosts.nextAt) {
          advanceRoosts([], step, roosts);
        }
        for (const flyer of visible) {
          const image = flyer.image;
          if (flyer.landing) {
            landing++;
            if (flyer.landing.handedOff || flyer.landing.done
              || advanceLanding(flyer, { time, elapsed, width, height, visualScale })) {
              if (!flyer.landing.handedOff) onSettleTile(flyer.id);
              flyer.landing.handedOff = true;
              drawRestingTile(flyer, gallery, step);
              landed++;
              continue;
            }
            if (!image.complete || !image.naturalWidth) continue;
            const ratio = image.naturalHeight / image.naturalWidth;
            flyer.renderedWidth = flyer.size * visualScale;
            flyer.renderedHeight = flyer.renderedWidth * ratio;
            continue;
          }
          if (gallery) {
            drawRestingTile(flyer, gallery, step);
            continue;
          }
          flyer.galleryBreathing = false;
          if (!image.complete || !image.naturalWidth) continue;
          // After a wave the scatter starts each butterfly at its gallery-tile size;
          // ease it back to its idle-screen size so the flight looks the same as idle.
          if (flyer.size !== flyer.baseSize && !reduce && (!flyer.takeoff || time >= flyer.takeoff.start)) {
            flyer.size += (flyer.baseSize - flyer.size) * (1 - Math.exp(-1.2 * elapsed));
            if (Math.abs(flyer.baseSize - flyer.size) < .5) flyer.size = flyer.baseSize;
          }
          const ratio = image.naturalHeight / image.naturalWidth;
          const w = flyer.size * visualScale * (flyer.dragging ? 1.04 : 1);
          flyer.renderedWidth = w;
          flyer.renderedHeight = w * ratio;
          beforeTakeoffStep(flyer, time);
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
      const startled = activeRef.current && explorableRef.current && !(reducedMotion.matches || settingsRef.current.reducedMotion)
        ? startleAt(flyers, { x: event.clientX, y: event.clientY },
          { time: performance.now(), width, height, visualScale })
        : null;
      if (activeRef.current && explorableRef.current && settingsRef.current.handMode === 'repel'
        && !(reducedMotion.matches || settingsRef.current.reducedMotion) && !startled) {
        repelFromPointer(flyers, { x: event.clientX, y: event.clientY },
          { time: performance.now(), width, height, visualScale, handStrength: settingsRef.current.gustStrength });
      }
      touches.set(event.pointerId, {
        startX: event.clientX,
        startY: event.clientY,
        startled: Boolean(startled)
      });
      hoverPositions.set(event.pointerId, { x: event.clientX, y: event.clientY, time: event.timeStamp });
      try { scene.setPointerCapture(event.pointerId); } catch { /* synthetic pointers have no active capture */ }
    }

    function pointerMove(event) {
      const previous = hoverPositions.get(event.pointerId);
      const current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
      hoverPositions.set(event.pointerId, current);
      if (!activeRef.current || !explorableRef.current) return;
      if (!(reducedMotion.matches || settingsRef.current.reducedMotion)
        && (touches.has(event.pointerId) || event.pointerType !== 'touch')) {
        if (settingsRef.current.handMode === 'repel') {
          repelFromPointer(flyers, current, { time: performance.now(), width, height, visualScale, handStrength: settingsRef.current.gustStrength },
            touches.has(event.pointerId) ? 65 : 40);
        } else if (previous) {
          applyWind(flyers, previous, current, { time: performance.now(), width, height, visualScale, gustStrength: settingsRef.current.gustStrength });
        }
      }
    }

    function pointerUp(event) {
      hoverPositions.delete(event.pointerId);
      const touch = touches.get(event.pointerId);
      if (!touch) return;
      touches.delete(event.pointerId);
      if (!touch.startled && event.type === 'pointerup' && explorableRef.current && activeRef.current
        && Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) < 12) {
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
    window.addEventListener('pointermove', pointerMove);
    scene.addEventListener('pointerup', pointerUp);
    scene.addEventListener('pointercancel', pointerUp);
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      scene.removeEventListener('pointerdown', pointerDown);
      window.removeEventListener('pointermove', pointerMove);
      scene.removeEventListener('pointerup', pointerUp);
      scene.removeEventListener('pointercancel', pointerUp);
      flyersRef.current = [];
      world.dispose();
    };
  }, [butterflies, onActivity, onExplore, onSettleTile]);

  return <section id="ambient" ref={sceneRef} className="scene ambient" inert={inert} aria-label="Butterfly Garden" hidden={!active}>
    <div id="flightCanvas" ref={stageRef} aria-hidden="true" />
    {error && <p id="ambientStatus" className="ambient-error" role="alert">{error}</p>}
  </section>;
}
