import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import FlightCanvas from './FlightCanvas.jsx';
import SettingsPage from './SettingsPage.jsx';
import butterflyMetadata from './butterflyMetadata.json';
import { readSettings, saveSettings } from './settings.js';

const materials = {
  yw: { label: 'Yarn Waste', description: 'Made from reclaimed cotton yarn waste, these butterflies transform discarded fibres into delicate forms, giving everyday textile waste a second life.' },
  hw: { label: 'Hosiery Waste', description: 'Made from reclaimed hosiery waste, these butterflies transform discarded knitwear into new forms while retaining the texture of the original material.' },
  pw: { label: 'Plastic Waste', description: 'Made from reclaimed plastic waste, these butterflies give discarded materials a new form and a second life.' },
  fw: { label: 'Fabric Waste', description: 'Made from reclaimed fabric offcuts, these butterflies turn leftover textiles into new forms and reveal the value in materials otherwise thrown away.' }
};

const butterflyStories = {
  'YW-02': 'A light and delicate butterfly, Mira transforms reclaimed cotton fibres into airy forms, revealing the quiet potential of everyday yarn waste.',
  'HW-01': 'A translucent butterfly, Leela reimagines reclaimed hosiery fibres into lightweight, layered forms, extending the life of an often overlooked textile waste stream.'
};

const aboutSlides = [
  "At Wipro, sustainability is woven into the way we design our campuses, operate our business, and contribute to a more resilient future. Through Eco-Eye, our organization-wide sustainability initiative launched in 2008, environmental responsibility has become part of everyday decisions. Today, our commitment extends to achieving Net Zero by 2040.",
  "You may have noticed butterflies through this gallery. They are a recurring symbol of Wipro's sustainability journey—reflecting our commitment to protecting biodiversity, embracing circularity, and creating spaces where people and nature can thrive together.",
  "Every butterfly in this installation has been crafted from reclaimed materials—transforming discarded fabric, yarn, hosiery, and plastic into new forms. It reflects a simple idea: sustainability begins by seeing value where others see waste.",
  "Environmental responsibility is built through many connected choices—from conserving water and energy to protecting biodiversity and giving materials a second life. Together, these choices help create lasting change."
];

const waveFacts = [
  { text: 'Wipro follows a Zero Liquid Discharge approach across most locations, whereby water is treated to secondary or tertiary quality and reused for non-contact purposes, including flushing, HVAC, and gardening.', position: { left: '12%', top: '48%', width: '36%' } },
  { text: 'We have a detailed roadmap to become Net Zero on our value-chain GHG emissions by 2040 with firm interim goals till 2030. Our plans envisage a multi-pronged approach around energy efficiency, renewable energy, green buildings, and scope-3 emission reduction.', position: { left: '54%', top: '27%', width: '36%' } },
  { text: 'Wipro promotes waste reduction and recycling through various measures such as minimizing the use of single-use plastics, promoting paperless operations, and adopting energy efficient technologies. Wipro collaborates with authorized recycling partners to manage electronic waste (e-waste) responsibly.', position: { left: '44%', top: '59%', width: '36%' } },
  { text: 'Indoor air quality: Continuous Air Quality monitoring system (PM 2.5, PM 10, TVOC, CO2, Temperature, RH) using certified sensors. Old campuses will also have improved air filtration and iAQ (Improved Air Quality) monitoring in place.', position: { left: '54%', top: '63%', width: '36%' } },
  { text: 'Ultrafiltration and nano-filtration: Six of the Wipro-owned locations have installed ultrafiltration where water from these locations is being treated completely.', position: { left: '29%', top: '14%', width: '36%' } },
  { text: 'Transition to renewable energy: In FY25, the Company procured approximately 94 million units of renewable energy, primarily from solar and wind sources, with no significant impact on forests or wildlife and adherence to environmental safeguards at generation sites.', position: { left: '12%', top: '45%', width: '36%' } }
];

// Match the tile's position and size when it takes off.
function measureTiles(viewport) {
  return Object.fromEntries(Array.from(viewport.querySelectorAll('.butterfly-tile')).map(tile => {
    const art = tile.querySelector('.gallery-butterfly');
    const box = art.getBoundingClientRect();
    const image = art.firstElementChild;
    const ratio = image.naturalWidth ? image.naturalHeight / image.naturalWidth : 1;
    return [tile.dataset.butterflyId, {
      x: (box.left + box.width / 2) / window.innerWidth,
      y: (box.top + box.height / 2) / window.innerHeight,
      size: Math.min(art.offsetWidth, art.offsetHeight / ratio)
    }];
  }));
}

// Every gallery tile's picture box in gallery order: centre (0–1 of the screen) and size (px).
// All tiles are the same size, so the boxes stay put whichever butterfly goes in them.
function measureSlots(viewport) {
  return Array.from(viewport.querySelectorAll('.gallery-butterfly'), art => {
    const box = art.getBoundingClientRect();
    return {
      id: art.parentElement.dataset.butterflyId,
      x: (box.left + box.width / 2) / window.innerWidth,
      y: (box.top + box.height / 2) / window.innerHeight,
      width: box.width,
      height: box.height
    };
  });
}

function GalleryButterfly({ item, onSelect }) {
  let seed = 2166136261;
  for (const char of item.id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const activity = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const delay = 1200 + (activity >>> 4) % 6700;

  return <button data-butterfly-id={item.id} type="button" className="butterfly-tile"
    aria-label={`${item.name || 'Unnamed butterfly'}, ${materials[item.category].label}`} onClick={onSelect}>
    <span className="gallery-butterfly" data-rest-delay={delay}>
      <img src={item.image} alt="" draggable="false" />
    </span>
  </button>;
}

function AboutMark() {
  return <img className="about-icon" src="/assets/icons/about.png" alt="" aria-hidden="true" draggable="false" />;
}

function BackIcon() {
  return <img className="back-icon" src="/assets/icons/back.png" alt="" aria-hidden="true" draggable="false" />;
}

function HintIcon({ name }) {
  return <img className="hint-icon" src={`/assets/icons/${name}.png`} alt="" aria-hidden="true" draggable="false" />;
}

function GalleryChevron({ flip }) {
  return <svg viewBox="0 0 107 153" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}><path d="M94.5 12.5 12.5 76.5l82 64" fill="none" stroke="#808080" strokeWidth="25" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function About({ index, onBack, onNext, inert }) {
  return <section id="about" className="scene about" inert={inert} aria-label={index < 0 ? 'About introduction' : `About slide ${index + 1} of 4`} onClick={event => { if (!event.target.closest('button')) onNext(); }}>
    <div className={`about-copy${index < 0 ? ' about-copy-intro' : ''}`} key={index}>
      {index < 0 ? <h2>The Butterfly Garden</h2> : <p>{aboutSlides[index]}</p>}
    </div>
    <button className="about-back gallery-home" type="button" aria-label="Back to the gallery" onClick={onBack}><BackIcon /></button>
    <div className="about-dots" aria-label={index < 0 ? 'Introduction' : `Slide ${index + 1} of 4`}>
      {aboutSlides.map((_, dot) => <span key={dot} className={dot === Math.max(index, 0) ? 'active' : ''} />)}
    </div>
    <div className="about-mark"><AboutMark /></div>
  </section>;
}

function Detail({ item, butterflies, onBack, onMove, onSelect, onAbout, inert }) {
  const swipeStart = useRef(null);
  const thumbnails = useRef(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const category = item?.category;
  const checkMoreBelow = useCallback(() => {
    const list = thumbnails.current;
    setMoreBelow(Boolean(list) && list.scrollTop + list.clientHeight < list.scrollHeight - 4);
  }, []);
  useEffect(() => {
    if (thumbnails.current) thumbnails.current.scrollTop = 0;
    checkMoreBelow();
    window.addEventListener('resize', checkMoreBelow);
    return () => window.removeEventListener('resize', checkMoreBelow);
  }, [category, checkMoreBelow]);
  if (!item) return null;
  const info = materials[item.category];
  const peers = butterflies.filter(butterfly => butterfly.category === item.category);
  const selectedIndex = peers.findIndex(butterfly => butterfly.id === item.id);
  return <section id="detail" className="scene detail" inert={inert} aria-label="Butterfly detail">
    <div className="detail-main">
      <div className="detail-feature" onTouchStart={event => { swipeStart.current = event.touches[0].clientX; }} onTouchEnd={event => {
        if (swipeStart.current === null) return;
        const distance = event.changedTouches[0].clientX - swipeStart.current;
        if (Math.abs(distance) > 50) onMove(distance < 0 ? 1 : -1);
        swipeStart.current = null;
      }}>
        <div className="detail-art" key={item.id}>
          <div className="detail-flap">
            <img id="detailWings" className="detail-wing detail-wing-left" src={item.image} alt={`${item.name || 'Unnamed butterfly'}, made from ${info.label.toLowerCase()}`} />
            <img className="detail-wing detail-wing-right" src={item.image} alt="" aria-hidden="true" />
          </div>
        </div>
        <div className="detail-feature-caption">
          <button id="detailPrev" className="detail-step" type="button" aria-label="Previous butterfly" onClick={() => onMove(-1)}><img src="/assets/icons/arrow-left.png" alt="" draggable="false" /></button>
          <div className="detail-story" key={item.id}>
            <h2 id="detailName">{item.name ? `${item.name} (${item.code})` : 'Name not provided'}</h2>
            <p id="detailDescription">{butterflyStories[item.code] || info.description}</p>
          </div>
          <button id="detailNext" className="detail-step" type="button" aria-label="Next butterfly" onClick={() => onMove(1)}><img src="/assets/icons/arrow-right.png" alt="" draggable="false" /></button>
        </div>
        <div className="detail-dots" aria-label={`Butterfly ${selectedIndex + 1} of ${peers.length}`}>
          {Array.from({ length: 4 }, (_, index) => <span key={index} className={index === selectedIndex % 4 ? 'active' : ''} />)}
        </div>
      </div>
      <div className="detail-collection">
        <div className="detail-materials">
          <div><span>Material type:</span><h3 id="detailMaterial">{info.label}</h3></div>
          <p>{info.description}</p>
        </div>
        <div className={`detail-thumbnails-wrap${moreBelow ? ' more-below' : ''}`}>
          <div className="detail-thumbnails" ref={thumbnails} onScroll={checkMoreBelow} aria-label={`${info.label} butterflies`}>
            {peers.map(butterfly => <button key={butterfly.id} className="detail-thumbnail" type="button" aria-label={`View ${butterfly.name || 'unnamed butterfly'}`} aria-pressed={butterfly.id === item.id} onClick={() => onSelect(butterfly)}><img src={butterfly.image} alt="" onLoad={checkMoreBelow} /></button>)}
          </div>
          <button className="detail-scroll-hint" type="button" tabIndex={moreBelow ? 0 : -1} aria-hidden={!moreBelow} onClick={() => thumbnails.current?.scrollBy({ top: thumbnails.current.clientHeight * .8, behavior: 'smooth' })}>
            <span>Scroll <b>down</b> to view all</span>
            <svg viewBox="0 0 16 9" aria-hidden="true"><path d="M1 1l7 7 7-7" /></svg>
          </button>
        </div>
      </div>
    </div>
    <div className="gallery-footer detail-footer">
      <button id="detailBack" className="gallery-home" type="button" aria-label="Back to the gallery" onClick={onBack}><BackIcon /></button>
      <div className="gallery-instructions">
        <span>Wave to Play and Discover <HintIcon name="wave" /></span>
        <span>Tap for details <HintIcon name="tap" /></span>
        <span>Swipe to Change <HintIcon name="swipe" /></span>
      </div>
      <button className="gallery-about" type="button" aria-label="About" onClick={onAbout}><AboutMark /></button>
    </div>
  </section>;
}

export default function App() {
  const [settings, setSettings] = useState(readSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(true);
  const [butterflies, setButterflies] = useState([]);
  const [error, setError] = useState('');
  const [scene, setScene] = useState('ambient');
  const [galleryItems, setGalleryItems] = useState([]);
  const [landing, setLanding] = useState(null); // null | 'flying'
  const [landingSlots, setLandingSlots] = useState(null);
  const [scatterOrigins, setScatterOrigins] = useState(null);
  const [aboutIndex, setAboutIndex] = useState(-1);
  const [selected, setSelected] = useState(null);
  const [factIndex, setFactIndex] = useState(-1);
  const idleTimer = useRef();
  const factTimer = useRef();
  const factCursor = useRef(-1);
  const galleryWave = useRef({});
  const swipeInput = useRef({ active: false, direction: null });
  const galleryViewport = useRef(null);
  const returnScroll = useRef(null);
  const gatheringUntil = useRef(0);
  const sceneRef = useRef(scene);
  const settingsOpenRef = useRef(settingsOpen);
  const settingsRef = useRef(settings);
  sceneRef.current = scene;
  settingsOpenRef.current = settingsOpen;
  settingsRef.current = settings;

  const changeSettings = useCallback(next => {
    setSettings(next);
    setSettingsSaved(saveSettings(next));
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    requestAnimationFrame(() => document.querySelector('.settings-entry')?.focus());
  }, []);

  const resetIdle = useCallback(() => {
    clearTimeout(idleTimer.current);
    if (sceneRef.current !== 'ambient' && !settingsOpenRef.current) idleTimer.current = setTimeout(() => setScene('ambient'), settingsRef.current.idleSeconds * 1000);
  }, []);

  useEffect(() => {
    if (new URLSearchParams(location.search).has('kiosk')) document.documentElement.classList.add('kiosk');
    let cancelled = false;
    fetch('/assets/manifest.json')
      .then(response => { if (!response.ok) throw new Error('Butterfly images could not be loaded'); return response.json(); })
      .then(items => {
        if (cancelled) return;
        setButterflies(items.map(item => ({ ...item, name: null, code: null, ...butterflyMetadata[item.id] })));
      })
      .catch(fetchError => { if (!cancelled) setError(fetchError.message); });
    return () => { cancelled = true; document.documentElement.classList.remove('kiosk'); };
  }, []);

  useEffect(() => {
    resetIdle();
    return () => clearTimeout(idleTimer.current);
  }, [scene, settingsOpen, resetIdle]);

  const displayed = galleryItems.length ? galleryItems : butterflies;

  const show = useCallback(nextScene => {
    sceneRef.current = nextScene;
    setScene(nextScene);
    resetIdle();
  }, [resetIdle]);

  const scrollGallery = useCallback(direction => {
    const viewport = galleryViewport.current;
    if (!viewport) return;
    const end = viewport.scrollWidth - viewport.clientWidth;
    const next = direction < 0 && viewport.scrollLeft < 10 ? end
      : direction > 0 && viewport.scrollLeft > end - 10 ? 0
        : viewport.scrollLeft + direction * viewport.clientWidth * .85;
    viewport.scrollTo({ left: next, behavior: 'smooth' });
    resetIdle();
  }, [resetIdle]);

  const moveDetail = useCallback(direction => {
    setSelected(current => {
      if (!current) return current;
      const peers = butterflies.filter(item => item.category === current.category);
      const index = peers.findIndex(item => item.id === current.id);
      return peers[(index + direction + peers.length) % peers.length];
    });
    resetIdle();
  }, [butterflies, resetIdle]);

  // Lay out the gallery behind the flight scene so each butterfly can settle into its tile.
  const gather = useCallback(() => {
    if (sceneRef.current !== 'discovery') returnScroll.current = null;
    clearTimeout(factTimer.current);
    setFactIndex(-1);
    setLandingSlots(null);
    setLanding('flying');
    gatheringUntil.current = Infinity;
    show('gallery');
  }, [show]);

  // Butterflies take off from exactly where (and how big) they sit on the gallery tiles.
  const takeOffFromGallery = useCallback(() => {
    const viewport = galleryViewport.current;
    setScatterOrigins(sceneRef.current === 'gallery' && viewport
      ? measureTiles(viewport)
      : null);
  }, []);

  const startAbout = useCallback(() => {
    setAboutIndex(-1);
    // From the gallery the butterflies lift off their tiles; from discovery they are
    // already flying and simply carry on.
    if (sceneRef.current !== 'discovery') takeOffFromGallery();
    show('about');
  }, [show, takeOffFromGallery]);

  const advanceAbout = useCallback(() => {
    if (aboutIndex < aboutSlides.length - 1) setAboutIndex(aboutIndex + 1);
    else gather();
    resetIdle();
  }, [aboutIndex, gather, resetIdle]);

  useEffect(() => {
    if (scene !== 'about' || settingsOpen) return;
    const delay = aboutIndex < 0 ? 1500 : aboutIndex === 0 ? 12000 : 9000;
    const timer = setTimeout(advanceAbout, delay);
    return () => clearTimeout(timer);
  }, [scene, settingsOpen, aboutIndex, advanceAbout]);

  useEffect(() => {
    function keydown(event) {
      resetIdle();
      if (settingsOpen) {
        if (event.key === 'Escape') closeSettings();
        return;
      }
      if (event.key === 'Escape') {
        if (scene === 'about') gather();
        else if (scene === 'detail') show('gallery');
        else if (scene !== 'ambient') show('ambient');
      } else if (event.key === 'ArrowLeft') {
        if (scene === 'detail') moveDetail(-1);
        else if (scene === 'gallery') scrollGallery(-1);
        else if (scene === 'about') setAboutIndex(current => current > 0 ? current - 1 : current);
      } else if (event.key === 'ArrowRight' || (scene === 'about' && (event.key === 'Enter' || event.key === ' '))) {
        if (scene === 'detail') moveDetail(1);
        else if (scene === 'gallery') scrollGallery(1);
        else if (scene === 'about') advanceAbout();
      }
    }
    document.addEventListener('keydown', keydown);
    document.addEventListener('pointerdown', resetIdle);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('pointerdown', resetIdle);
    };
  }, [scene, settingsOpen, show, gather, scrollGallery, moveDetail, advanceAbout, resetIdle, closeSettings]);

  const explore = useCallback(({ items }) => {
    setGalleryItems(items);
    gather();
  }, [gather]);

  // The gallery has no fixed order: while the butterflies land it is rearranged so each
  // tile holds the butterfly the flight scene sent to it (see assignTiles).
  const arrange = useCallback(order => {
    setGalleryItems(current => {
      const items = current.length ? current : butterflies;
      const byId = new Map(items.map(item => [item.id, item]));
      const placed = order.map(id => byId.get(id));
      const rest = items.filter(item => !placed.includes(item));
      return placed.map(item => item || rest.shift()).filter(Boolean).concat(rest);
    });
  }, [butterflies]);

  const settleTile = useCallback(id => {
    const art = galleryViewport.current?.querySelector(`[data-butterfly-id="${CSS.escape(id)}"] .gallery-butterfly`);
    if (art) art.dataset.landed = '';
  }, []);

  const landed = useCallback(() => {
    returnScroll.current = null;
    setLanding(null);
    setLandingSlots(null);
    gatheringUntil.current = 0;
  }, []);

  const wave = useCallback(() => {
    if (sceneRef.current === 'gallery' && galleryViewport.current) {
      returnScroll.current = galleryViewport.current.scrollLeft;
      takeOffFromGallery();
      show('discovery');
    }
    factCursor.current = (factCursor.current + 1) % waveFacts.length;
    setFactIndex(factCursor.current);
    resetIdle();
  }, [resetIdle, show, takeOffFromGallery]);

  // A wave is plain hand/pointer movement — no press or touch-down required.
  // It must go there and back: a big sweep in any direction (left/right, up/down,
  // diagonal) followed by a big sweep roughly opposite to it, all within WAVE_WINDOW_MS.
  // Each sweep must cover WAVE_MIN_STROKE of the screen's shorter side.
  const WAVE_WINDOW_MS = 1600;
  const WAVE_MIN_STROKE = .3;
  const WAVE_REVERSAL_COS = -.6; // second sweep within ~53° of exactly opposite

  function isBackAndForth(samples, minStroke) {
    const current = samples[samples.length - 1];
    for (let turn = 1; turn < samples.length - 1; turn++) {
      const pivot = samples[turn];
      const backX = current.x - pivot.x;
      const backY = current.y - pivot.y;
      const back = Math.hypot(backX, backY);
      if (back < minStroke) continue;
      for (let start = 0; start < turn; start++) {
        const outX = pivot.x - samples[start].x;
        const outY = pivot.y - samples[start].y;
        const out = Math.hypot(outX, outY);
        if (out < minStroke) continue;
        if ((outX * backX + outY * backY) / (out * back) < WAVE_REVERSAL_COS) return true;
      }
    }
    return false;
  }

  function galleryWaveTrack(x, y, id) {
    const now = performance.now();
    if (now < gatheringUntil.current) return;
    const trace = galleryWave.current;
    if (trace.id !== id || !trace.samples) {
      galleryWave.current = { lastWave: trace.lastWave, id, samples: [{ time: now, x, y }] };
      return;
    }
    const last = trace.samples[trace.samples.length - 1];
    if (Math.hypot(x - last.x, y - last.y) < 8) return;
    trace.samples = trace.samples.filter(sample => now - sample.time < WAVE_WINDOW_MS);
    trace.samples.push({ time: now, x, y });
    const minStroke = Math.min(window.innerWidth, window.innerHeight) * WAVE_MIN_STROKE;
    if (now - (trace.lastWave || 0) > 1400 && isBackAndForth(trace.samples, minStroke)) {
      trace.lastWave = now;
      trace.samples = [{ time: now, x, y }];
      wave();
    }
  }

  useEffect(() => {
    if (scene !== 'gallery' && scene !== 'discovery') {
      factCursor.current = -1;
      setFactIndex(-1);
    }
  }, [scene]);

  useEffect(() => {
    clearTimeout(factTimer.current);
    if (factIndex >= 0) factTimer.current = setTimeout(() => setFactIndex(-1), 9000);
    return () => clearTimeout(factTimer.current);
  }, [factIndex]);

  // The gallery opens on its second page, so off-screen butterflies sit on both sides of
  // the screen and transitions spread out left and right instead of all streaming right.
  // (Runs before the landing measurement below, which depends on the scroll position.)
  useLayoutEffect(() => {
    const viewport = galleryViewport.current;
    if (scene !== 'gallery' || !viewport) return;
    viewport.scrollLeft = returnScroll.current ?? Math.min(viewport.clientWidth, viewport.scrollWidth - viewport.clientWidth);
  }, [scene]);

  useLayoutEffect(() => {
    if (scene !== 'gallery' || landing !== 'flying' || landingSlots || !galleryViewport.current) return;
    setLandingSlots({ slots: measureSlots(galleryViewport.current), restore: returnScroll.current !== null });
  }, [scene, landing, landingSlots]);

  useEffect(() => {
    if (scene === 'gallery') return;
    setLanding(null);
    setLandingSlots(null);
    gatheringUntil.current = 0;
  }, [scene]);

  function openDetail(item) {
    setSelected(item);
    show('detail');
  }

  // Listen on the window so a wave works anywhere on screen — including over the
  // flying butterflies after a wave, where the overlay lets input through to them.
  const waveTrackRef = useRef(galleryWaveTrack);
  waveTrackRef.current = galleryWaveTrack;
  useEffect(() => {
    if (settingsOpen || (scene !== 'gallery' && scene !== 'discovery')) return;
    const pointerMove = event => {
      if (event.pointerType !== 'touch') waveTrackRef.current(event.clientX, event.clientY, event.pointerId);
    };
    const touchMove = event => {
      for (const touch of event.changedTouches) waveTrackRef.current(touch.clientX, touch.clientY, `touch-${touch.identifier}`);
    };
    window.addEventListener('pointermove', pointerMove);
    window.addEventListener('touchmove', touchMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('touchmove', touchMove);
    };
  }, [scene, settingsOpen]);

  return <main id="installation" className={`installation${settings.reducedMotion ? ' manual-reduced-motion' : ''}`} data-scene={scene} data-landing={landing || undefined} style={{ '--scene-dim': settings.brightness }}>
    <FlightCanvas butterflies={butterflies} settings={settings} inert={settingsOpen} active={!settingsOpen && (scene === 'ambient' || scene === 'gallery' || scene === 'discovery' || scene === 'about')} gallery={scene === 'gallery' ? galleryViewport : null} explorable={scene === 'ambient'} scatterOrigins={scene === 'discovery' || scene === 'about' ? scatterOrigins : null} swipeInput={swipeInput} landingSlots={landingSlots} onArrange={arrange} onSettleTile={settleTile} onLanded={landed} onActivity={resetIdle} onExplore={explore} error={error} />
    {scene === 'gallery' && <section id="gallery" className={`scene gallery${landing ? ` landing-${landing}` : ''}`} inert={settingsOpen} aria-label="Butterfly collection" onClickCapture={event => {
      if (performance.now() < gatheringUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
      <div className="gallery-stage">
        <div className="gallery-viewport" ref={galleryViewport}>
          <div id="galleryGrid" className="gallery-grid">
            {displayed.map(item => <GalleryButterfly key={item.id} item={item} onSelect={() => openDetail(item)} />)}
          </div>
        </div>
        <button id="pagePrev" className="gallery-arrow gallery-arrow-left" type="button" aria-label="Scroll left" onClick={() => scrollGallery(-1)}><GalleryChevron /></button>
        <button id="pageNext" className="gallery-arrow gallery-arrow-right" type="button" aria-label="Scroll right" onClick={() => scrollGallery(1)}><GalleryChevron flip /></button>
      </div>
      <div className="gallery-footer">
        <button id="galleryHome" className="gallery-home" type="button" aria-label="Back to flying butterflies" onClick={() => show('ambient')}><BackIcon /></button>
        <div className="gallery-instructions">
          <span>Wave to Play and Discover <HintIcon name="wave" /></span>
          <span>Tap for details <HintIcon name="tap" /></span>
        </div>
        <button id="galleryAbout" className="gallery-about" type="button" aria-label="About" onClick={startAbout}><AboutMark /></button>
      </div>
    </section>}
    {scene === 'discovery' && <section id="discovery" className="scene discovery" inert={settingsOpen} aria-label="Scattered butterfly discovery">
      {factIndex >= 0 && <div key={factIndex} className="wave-fact" style={waveFacts[factIndex].position}><p>{waveFacts[factIndex].text}</p></div>}
      <div className="gallery-footer discovery-footer">
        <button id="discoveryBack" className="gallery-home" type="button" aria-label="Back to aligned butterflies" onClick={gather}><BackIcon /></button>
        <div className="gallery-instructions">
          <span>Wave to Play and Discover <HintIcon name="wave" /></span>
        </div>
        <button id="discoveryAbout" className="gallery-about" type="button" aria-label="About" onClick={startAbout}><AboutMark /></button>
      </div>
    </section>}
    {scene === 'about' && <About index={aboutIndex} onBack={gather} onNext={advanceAbout} inert={settingsOpen} />}
    {scene === 'detail' && <Detail item={selected} butterflies={butterflies} onBack={() => show('gallery')} onMove={moveDetail} onSelect={setSelected} onAbout={startAbout} inert={settingsOpen} />}
    {!settingsOpen && <button className="settings-entry" type="button" onClick={() => setSettingsOpen(true)} aria-label="Open installation settings">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.1" /><path d="M10 1.8v2.1M10 16.1v2.1M1.8 10h2.1M16.1 10h2.1M4.2 4.2l1.5 1.5M14.3 14.3l1.5 1.5M15.8 4.2l-1.5 1.5M5.7 14.3l-1.5 1.5" /></svg>
      <span>Settings</span>
    </button>}
    {settingsOpen && <SettingsPage settings={settings} saved={settingsSaved} onChange={changeSettings} onClose={closeSettings} />}
  </main>;
}
