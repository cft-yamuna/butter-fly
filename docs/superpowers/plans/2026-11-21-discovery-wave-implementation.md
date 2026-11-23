# Discovery Wave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a deliberate wave from the aligned gallery scatter butterflies into a looping sustainability-fact experience.

**Architecture:** `App.jsx` owns discovery index and the transition between gallery and discovery. A dedicated `DiscoveryCanvas` draws a stable, scattered subset of asset images with continuous motion and reports qualifying horizontal waves; the component is isolated from gallery and detail behavior. CSS provides the black scene, responsive fact overlay, and existing footer treatment.

**Tech Stack:** React 19, Canvas 2D, CSS, Vite, Playwright browser checks.

---

### Task 1: Create the scattered discovery canvas

**Files:**
- Create: `src/DiscoveryCanvas.jsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Build the isolated canvas component**

```jsx
export default function DiscoveryCanvas({ butterflies, active, onWave }) {
  // Load a varied subset of manifest images, position them around the viewport,
  // drift them continuously, and call onWave() for a >=90px horizontal movement
  // completed within 900ms. Ignore pointer gestures begun over a button.
}
```

- [ ] **Step 2: Add discovery scene styles**

```css
.discovery { overflow: hidden; background: #000; color: #fff; }
.discovery-copy { position: absolute; z-index: 2; max-width: min(38vw, 700px); }
.discovery-copy p { font-size: clamp(13px, 1.28vw, 25px); line-height: 1.45; }
```

- [ ] **Step 3: Verify canvas-only behavior in the browser**

Run: `npm run dev -- --port 5174 --strictPort`

Expected: the component renders only when active; butterflies remain in motion and a qualifying horizontal pointer sweep calls its callback once.

### Task 2: Integrate discovery state and storyboard facts

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Define the six facts adjacent to existing static content**

```jsx
const discoveryFacts = [
  'Wipro follows a Zero Liquid Discharge approach across most locations, whereby water is treated to secondary or tertiary quality and reused for contact purposes, including flushing, HVAC, and gardening.',
  'We have a detailed roadmap to become Net Zero on our value-chain GHG emissions by 2040, with an interim goal still 2030.',
  'Wipro promotes waste reduction and recycling through various measures, minimising the use of single-use plastics, promoting paperless operations, and adopting energy-efficient technologies. Wipro collaborates with authorized recycling partners to manage electronic waste responsibly.',
  'Indoor air quality: Continuous Air Quality monitoring system (PM 2.5, PM 10, TVOC, CO2, Temperature, RH) using certified sensors. Old campuses will also have improved air filtration and IAQ monitoring in place.',
  'Ultrafiltration and nano-filtration: Six of the Wipro-owned locations have installed ultrafiltration plants and water from these locations is being treated completely.',
  'Transition to renewable energy: In FY26, the Company procured approximately 94 million units of renewable energy, primarily from solar and wind sources, with no significant impact on forests or wildlife and adherence to environmental safeguards at generation sites.'
];
```

- [ ] **Step 2: Add scene state and handlers**

```jsx
const [discoveryIndex, setDiscoveryIndex] = useState(0);
const advanceDiscovery = useCallback(() => {
  setDiscoveryIndex(index => (index + 1) % discoveryFacts.length);
  resetIdle();
}, [resetIdle]);
```

Wire the gallery stage to enter discovery on its qualifying wave and render `DiscoveryCanvas` only for the discovery scene. The canvas wave handler calls `advanceDiscovery`; Back returns to gallery; About remains available. Extend Escape to return discovery to gallery.

- [ ] **Step 3: Protect existing gallery actions**

Keep each butterfly tile's click handler and gallery arrow button handlers unchanged. The wave listener must not fire when the target or its ancestor is a button.

- [ ] **Step 4: Verify storyboard order interactively**

Run a Playwright browser script that enters gallery, dispatches a qualifying sweep on empty stage, confirms discovery fact 1, dispatches six more sweeps, and confirms the final fact then wrap to fact 1. Also confirm a butterfly tile still opens `#detail`.

- [ ] **Step 5: Commit the feature**

```bash
git add src/App.jsx src/DiscoveryCanvas.jsx src/styles.css
git commit -m "add sustainability discovery wave"
```

### Task 3: Production verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Document the gallery wave interaction**

```markdown
Visitors can sweep across the aligned gallery to enter the sustainability discovery sequence. Each subsequent sweep advances to the next fact; Back returns to the gallery.
```

- [ ] **Step 2: Build and run structural checks**

Run: `npm run build && git diff --check`

Expected: Vite build succeeds and Git reports no whitespace errors.

- [ ] **Step 3: Commit documentation**

```bash
git add README.md
git commit -m "document discovery wave controls"
```
