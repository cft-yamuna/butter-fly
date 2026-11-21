import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FlightCanvas from './FlightCanvas.jsx';

const materials = {
  yw: { label: 'Yarn waste', short: 'Yarn', description: 'Reclaimed yarn and leftover fibres are brought together in a new form.' },
  hw: { label: 'Hosiery waste', short: 'Hosiery', description: 'Discarded knitted hosiery finds a second life as a butterfly.' },
  pw: { label: 'Plastic waste', short: 'Plastic', description: 'Everyday plastic waste is reshaped into something made to be noticed.' },
  fw: { label: 'Fabric waste', short: 'Fabric', description: 'Fabric offcuts become the wings of a new creation.' }
};

function mixedItems(butterflies) {
  const groups = Object.keys(materials).map(category => butterflies.filter(item => item.category === category));
  const mixed = [];
  while (mixed.length < butterflies.length) {
    for (const group of groups) if (group.length) mixed.push(group.shift());
  }
  return mixed;
}

function Detail({ item, onBack, onMove }) {
  const stageRef = useRef(null);
  const wingsRef = useRef(null);

  useEffect(() => {
    if (!item) return;
    let cancelled = false;
    const image = new Image();
    function fit() {
      if (cancelled || !image.naturalWidth) return;
      const stage = stageRef.current;
      const wings = wingsRef.current;
      if (!stage || !wings) return;
      const scale = Math.min(stage.clientWidth * .76 / image.naturalWidth, stage.clientHeight * .78 / image.naturalHeight);
      wings.style.width = `${Math.round(image.naturalWidth * scale)}px`;
      wings.style.height = `${Math.round(image.naturalHeight * scale)}px`;
    }
    image.onload = fit;
    image.src = item.image;
    if (image.complete) fit();
    window.addEventListener('resize', fit);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', fit);
    };
  }, [item]);

  if (!item) return null;
  const info = materials[item.category];
  const wingStyle = { backgroundImage: `url("${item.image}")` };
  return <section id="detail" className="scene detail" aria-label="Butterfly detail">
    <button id="detailBack" className="detail-back" type="button" onClick={onBack}>← All butterflies</button>
    <div className="detail-art" ref={stageRef}>
      <div id="detailWings" className="detail-wings" ref={wingsRef} role="img" aria-label={`${item.name}, made from ${info.label.toLowerCase()}`}>
        <div className="wing wing-left" style={wingStyle} />
        <div className="wing wing-right" style={wingStyle} />
      </div>
    </div>
    <div className="detail-story" key={item.id}>
      <span id="detailMaterial" className="detail-material">{info.label}</span>
      <h2 id="detailName">{item.featured ? item.name : 'Butterfly'}</h2>
      <p id="detailDescription">{info.description}</p>
    </div>
    <div className="detail-controls">
      <button id="detailPrev" type="button" aria-label="Previous butterfly" onClick={() => onMove(-1)}>←</button>
      <button id="detailNext" type="button" aria-label="Next butterfly" onClick={() => onMove(1)}>→</button>
    </div>
  </section>;
}

export default function App() {
  const [butterflies, setButterflies] = useState([]);
  const [error, setError] = useState('');
  const [scene, setScene] = useState('ambient');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [pageSize, setPageSize] = useState(() => window.innerWidth <= 700 ? 6 : 8);
  const idleTimer = useRef();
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
      .then(items => { if (!cancelled) setButterflies(items); })
      .catch(fetchError => { if (!cancelled) setError(fetchError.message); });
    return () => { cancelled = true; document.documentElement.classList.remove('kiosk'); };
  }, []);

  useEffect(() => {
    const resize = () => setPageSize(window.innerWidth <= 700 ? 6 : 8);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    resetIdle();
    return () => clearTimeout(idleTimer.current);
  }, [scene, resetIdle]);

  const filtered = useMemo(() => filter === 'all' ? mixedItems(butterflies) : butterflies.filter(item => item.category === filter), [butterflies, filter]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const visible = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const show = useCallback(nextScene => {
    sceneRef.current = nextScene;
    setScene(nextScene);
    resetIdle();
  }, [resetIdle]);

  const movePage = useCallback(direction => {
    setPage(current => Math.max(0, Math.min(pages - 1, current + direction)));
    resetIdle();
  }, [pages, resetIdle]);

  const moveDetail = useCallback(direction => {
    setSelected(current => {
      if (!current) return current;
      const peers = butterflies.filter(item => item.category === current.category);
      const index = peers.findIndex(item => item.id === current.id);
      return peers[(index + direction + peers.length) % peers.length];
    });
    resetIdle();
  }, [butterflies, resetIdle]);

  useEffect(() => {
    function keydown(event) {
      resetIdle();
      if (event.key === 'Escape') {
        if (scene === 'detail') show('gallery');
        else if (scene !== 'ambient') show('ambient');
      } else if (event.key === 'ArrowLeft') {
        if (scene === 'detail') moveDetail(-1);
        else if (scene === 'gallery') movePage(-1);
      } else if (event.key === 'ArrowRight') {
        if (scene === 'detail') moveDetail(1);
        else if (scene === 'gallery') movePage(1);
      }
    }
    document.addEventListener('keydown', keydown);
    document.addEventListener('pointerdown', resetIdle);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('pointerdown', resetIdle);
    };
  }, [scene, show, movePage, moveDetail, resetIdle]);

  function explore() {
    setFilter('all');
    setPage(0);
    show('gallery');
  }

  function chooseFilter(category) {
    if (category === filter) return;
    setFilter(category);
    setPage(0);
    resetIdle();
  }

  function openDetail(item) {
    setSelected(item);
    show('detail');
  }

  return <main id="installation" className="installation" data-scene={scene}>
    <FlightCanvas butterflies={butterflies} active={scene === 'ambient'} onActivity={resetIdle} onExplore={explore} error={error} />
    {scene === 'gallery' && <section id="gallery" className="scene gallery" aria-label="Butterfly collection">
      <aside className="gallery-panel">
        <div className="gallery-identity">Butterfly Garden</div>
        <div className="gallery-intro"><h2 id="galleryTitle">{filter === 'all' ? 'All butterflies' : materials[filter].label}</h2><p>Touch a butterfly to explore its story.</p></div>
        <p className="filter-heading">Explore by material</p>
        <nav id="filters" className="filters" aria-label="Material filters">
          {[['all', 'All'], ...Object.entries(materials).map(([key, value]) => [key, value.short])].map(([key, label]) =>
            <button key={key} type="button" aria-selected={filter === key} onClick={() => chooseFilter(key)}>{label}</button>
          )}
        </nav>
        <div className="gallery-links"><button id="galleryHome" type="button" aria-label="Return to the garden" onClick={() => show('ambient')}>Back to garden <span aria-hidden="true">←</span></button></div>
      </aside>
      <div className="gallery-display">
        <div id="galleryGrid" className="gallery-grid" key={`${filter}-${safePage}`}>
          {visible.map((item, index) => <button key={item.id} type="button" className="butterfly-tile" style={{ '--delay': `${Math.min(index, 20) * 17}ms` }} aria-label={`${item.name}, ${materials[item.category].label}`} onClick={() => openDetail(item)}><img src={item.image} alt="" /></button>)}
        </div>
        <div className="gallery-navigation">
          <div id="pageDots" className="page-dots" aria-label={`Page ${safePage + 1} of ${pages}`}>{Array.from({ length: pages }, (_, index) => <span key={index} className={index === safePage ? 'active' : ''} />)}</div>
          <div className="page-controls">
            <button id="pagePrev" type="button" aria-label="Previous page" disabled={safePage === 0} onClick={() => movePage(-1)}>←</button>
            <button id="pageNext" type="button" aria-label="Next page" disabled={safePage === pages - 1} onClick={() => movePage(1)}>→</button>
          </div>
        </div>
      </div>
    </section>}
    {scene === 'detail' && <Detail item={selected} onBack={() => show('gallery')} onMove={moveDetail} />}
  </main>;
}
