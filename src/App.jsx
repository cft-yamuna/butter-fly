import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import FlightCanvas from './FlightCanvas.jsx';
import butterflyMetadata from './butterflyMetadata.json';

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

const aboutPositions = [
  [2, 6, 8, -18], [12, -2, 10, 12], [25, 5, 8, -30], [37, -1, 10, 24], [50, 8, 7, -10], [63, -3, 10, 18], [75, 7, 8, -24], [88, -2, 10, 32], [100, 9, 8, -12],
  [-2, 24, 8, 24], [15, 22, 8, -18], [4, 37, 10, -30], [21, 40, 7, 23], [-3, 54, 9, 10], [18, 58, 9, -26], [2, 70, 8, 24], [24, 76, 8, -8],
  [104, 23, 9, -25], [86, 26, 8, 12], [99, 39, 9, 30], [79, 43, 7, -20], [103, 57, 8, 18], [85, 62, 8, -30], [98, 75, 9, 20], [75, 77, 8, -14],
  [5, 91, 9, 25], [17, 85, 10, -20], [29, 98, 8, 10], [42, 87, 9, -15], [54, 100, 10, 30], [67, 89, 8, -22], [80, 101, 9, 15], [93, 88, 10, -8],
  [34, 24, 7, 14], [66, 25, 7, -20], [31, 74, 7, 10], [69, 73, 7, 25]
];

function AboutMark() {
  return <svg viewBox="0 0 80 70" aria-hidden="true"><path d="M40 29C31 6 11 4 7 18c-4 15 8 23 26 21-17 4-20 18-9 24 9 5 16-5 16-17 0 12 7 22 16 17 11-6 8-20-9-24 18 2 30-6 26-21C69 4 49 6 40 29Z" fill="white"/><text x="40" y="45" textAnchor="middle" fontSize="13" fill="black">About</text></svg>;
}

function About({ index, butterflies, onBack, onNext }) {
  return <section id="about" className="scene about" aria-label={index < 0 ? 'About introduction' : `About slide ${index + 1} of 4`} onClick={event => { if (!event.target.closest('button')) onNext(); }}>
    <div className="about-butterflies" aria-hidden="true">
      {aboutPositions.map(([x, y, size, angle], position) => {
        const item = butterflies[position];
        return item && <img key={item.id} src={item.image} alt="" style={{
          left: `${x}%`,
          top: `${y}%`,
          width: `${size}vw`,
          '--angle': `${angle}deg`,
          '--drift-x': `${(position % 2 ? 1 : -1) * (3 + position % 4)}vw`,
          '--drift-y': `${2 + position % 5}vh`,
          '--duration': `${13 + position % 9}s`,
          animationDelay: `${-position * 1.7}s`
        }} />;
      })}
    </div>
    <div className={`about-copy${index < 0 ? ' about-copy-intro' : ''}`} key={index}>
      {index < 0 ? <h2>The Butterfly Garden</h2> : <p>{aboutSlides[index]}</p>}
    </div>
    <button className="about-back gallery-home" type="button" aria-label="Back to the gallery" onClick={onBack}>←</button>
    <div className="about-dots" aria-label={index < 0 ? 'Introduction' : `Slide ${index + 1} of 4`}>
      {aboutSlides.map((_, dot) => <span key={dot} className={dot === Math.max(index, 0) ? 'active' : ''} />)}
    </div>
    <div className="about-mark"><AboutMark /></div>
  </section>;
}

function Detail({ item, butterflies, onBack, onMove, onSelect, onAbout }) {
  const swipeStart = useRef(null);
  if (!item) return null;
  const info = materials[item.category];
  const peers = butterflies.filter(butterfly => butterfly.category === item.category);
  const selectedIndex = peers.findIndex(butterfly => butterfly.id === item.id);
  return <section id="detail" className="scene detail" aria-label="Butterfly detail">
    <div className="detail-main">
      <div className="detail-feature" onTouchStart={event => { swipeStart.current = event.touches[0].clientX; }} onTouchEnd={event => {
        if (swipeStart.current === null) return;
        const distance = event.changedTouches[0].clientX - swipeStart.current;
        if (Math.abs(distance) > 50) onMove(distance < 0 ? 1 : -1);
        swipeStart.current = null;
      }}>
        <div className="detail-art"><img id="detailWings" src={item.image} alt={`${item.name || 'Unnamed butterfly'}, made from ${info.label.toLowerCase()}`} /></div>
        <div className="detail-feature-caption">
          <button id="detailPrev" className="detail-step" type="button" aria-label="Previous butterfly" onClick={() => onMove(-1)}>&#x276e;</button>
          <div className="detail-story" key={item.id}>
            <h2 id="detailName">{item.name ? `${item.name} (${item.code})` : 'Name not provided'}</h2>
            <p id="detailDescription">{butterflyStories[item.code] || info.description}</p>
          </div>
          <button id="detailNext" className="detail-step" type="button" aria-label="Next butterfly" onClick={() => onMove(1)}>&#x276f;</button>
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
        <div className="detail-thumbnails" aria-label={`${info.label} butterflies`}>
          {peers.map(butterfly => <button key={butterfly.id} className="detail-thumbnail" type="button" aria-label={`View ${butterfly.name || 'unnamed butterfly'}`} aria-pressed={butterfly.id === item.id} onClick={() => onSelect(butterfly)}><img src={butterfly.image} alt="" /></button>)}
        </div>
      </div>
    </div>
    <div className="gallery-footer detail-footer">
      <button id="detailBack" className="gallery-home" type="button" aria-label="Back to the gallery" onClick={onBack}>&#x276e;</button>
      <div className="gallery-instructions">
        <span>Wave to Play and Discover <b aria-hidden="true">&#x2733;</b></span>
        <span>Tap for details <b aria-hidden="true">&#x261d;&#xfe0e;</b></span>
        <span>Swipe to Change <b aria-hidden="true">&#x261e;</b></span>
      </div>
      <button className="gallery-about" type="button" aria-label="About" onClick={onAbout}><AboutMark /></button>
    </div>
  </section>;
}

export default function App() {
  const [butterflies, setButterflies] = useState([]);
  const [error, setError] = useState('');
  const [scene, setScene] = useState('ambient');
  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryOrigins, setGalleryOrigins] = useState(null);
  const [aboutIndex, setAboutIndex] = useState(-1);
  const [selected, setSelected] = useState(null);
  const idleTimer = useRef();
  const galleryViewport = useRef(null);
  const gathered = useRef(false);
  const gatheringUntil = useRef(0);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const resetIdle = useCallback(() => {
    clearTimeout(idleTimer.current);
    if (sceneRef.current !== 'ambient') idleTimer.current = setTimeout(() => setScene('ambient'), 90000);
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
  }, [scene, resetIdle]);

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

  const startAbout = useCallback(() => {
    setAboutIndex(-1);
    show('about');
  }, [show]);

  const advanceAbout = useCallback(() => {
    if (aboutIndex < aboutSlides.length - 1) setAboutIndex(aboutIndex + 1);
    else show('gallery');
    resetIdle();
  }, [aboutIndex, show, resetIdle]);

  useEffect(() => {
    if (scene !== 'about') return;
    const delay = aboutIndex < 0 ? 1500 : aboutIndex === 0 ? 12000 : 9000;
    const timer = setTimeout(advanceAbout, delay);
    return () => clearTimeout(timer);
  }, [scene, aboutIndex, advanceAbout]);

  useEffect(() => {
    function keydown(event) {
      resetIdle();
      if (event.key === 'Escape') {
        if (scene === 'detail' || scene === 'about') show('gallery');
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
  }, [scene, show, scrollGallery, moveDetail, advanceAbout, resetIdle]);

  const explore = useCallback(({ items, origins }) => {
    setGalleryItems(items);
    setGalleryOrigins(origins);
    gathered.current = false;
    gatheringUntil.current = performance.now() + 1200;
    show('gallery');
  }, [show]);

  useLayoutEffect(() => {
    if (scene !== 'gallery' || !galleryOrigins || gathered.current) return;
    gathered.current = true;
    const scale = Math.sqrt(window.innerWidth * window.innerHeight / (1920 * 1080));
    const animations = Array.from(galleryViewport.current.querySelectorAll('.butterfly-tile')).map((tile, index) => {
      const origin = galleryOrigins[tile.dataset.butterflyId];
      if (!origin) return null;
      const rect = tile.getBoundingClientRect();
      const imageWidth = tile.querySelector('img').getBoundingClientRect().width || rect.width;
      const x = origin.x * window.innerWidth - rect.left - rect.width / 2;
      const y = origin.y * window.innerHeight - rect.top - rect.height / 2;
      const fromScale = Math.max(.7, Math.min(2.2, origin.size * scale / imageWidth));
      return tile.animate([
        { transform: `translate(${x}px, ${y}px) rotate(${origin.rotation}rad) scale(${fromScale})` },
        { transform: 'translate(0, 0) scale(1)' }
      ], { duration: 950 + index % 6 * 40, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
    return () => animations.forEach(animation => animation?.cancel());
  }, [scene, galleryOrigins]);

  function openDetail(item) {
    setSelected(item);
    show('detail');
  }

  return <main id="installation" className="installation" data-scene={scene}>
    <FlightCanvas butterflies={butterflies} active={scene === 'ambient'} onActivity={resetIdle} onExplore={explore} error={error} />
    {scene === 'gallery' && <section id="gallery" className="scene gallery" aria-label="Butterfly collection" onClickCapture={event => {
      if (performance.now() < gatheringUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
      <div className="gallery-stage">
        <div className="gallery-viewport" ref={galleryViewport}>
          <div id="galleryGrid" className="gallery-grid">
            {displayed.map(item => <button key={item.id} data-butterfly-id={item.id} type="button" className="butterfly-tile" aria-label={`${item.name || 'Unnamed butterfly'}, ${materials[item.category].label}`} onClick={() => openDetail(item)}><img src={item.image} alt="" /></button>)}
          </div>
        </div>
        <button id="pagePrev" className="gallery-arrow gallery-arrow-left" type="button" aria-label="Scroll left" onClick={() => scrollGallery(-1)}>❮</button>
        <button id="pageNext" className="gallery-arrow gallery-arrow-right" type="button" aria-label="Scroll right" onClick={() => scrollGallery(1)}>❯</button>
      </div>
      <div className="gallery-footer">
        <button id="galleryHome" className="gallery-home" type="button" aria-label="Back to flying butterflies" onClick={() => show('ambient')}>←</button>
        <div className="gallery-instructions">
          <span>Wave to Play and Discover <b aria-hidden="true">✣</b></span>
          <span>Tap for details <b aria-hidden="true">☝︎</b></span>
        </div>
        <button id="galleryAbout" className="gallery-about" type="button" aria-label="About" onClick={startAbout}><AboutMark /></button>
      </div>
    </section>}
    {scene === 'about' && <About index={aboutIndex} butterflies={displayed} onBack={() => show('gallery')} onNext={advanceAbout} />}
    {scene === 'detail' && <Detail item={selected} butterflies={butterflies} onBack={() => show('gallery')} onMove={moveDetail} onSelect={setSelected} onAbout={startAbout} />}
  </main>;
}
