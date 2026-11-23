# Individual Butterfly Flight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every butterfly fly with an individual behavioral rhythm, path, viewing angle, depth, and wing cadence while preserving all existing interactions.

**Architecture:** Extract deterministic, framework-independent flight traits and simulation into `src/flightModel.js`, leaving React pointer handling in `FlightCanvas.jsx` and instanced Three.js rendering in `ButterflyScene.js`. Each flyer receives persistent personality traits and a changing powered/glide/hover state; the renderer consumes the resulting position and orientation without owning simulation state.

**Tech Stack:** JavaScript ES modules, React 19, Three.js 0.187, Node.js built-in `node:test`, Vite 7.

**Spec:** `docs/superpowers/specs/2026-11-23-individual-butterfly-flight-design.md`

## Global Constraints

- Preserve dragging, tapping, gallery transitions, reduced-motion support, and instanced rendering performance.
- Add no dependencies, visual assets, controls, or full flocking/aerodynamic simulation.
- Reduced-motion users keep stable wing poses and no autonomous flight.
- Keep all 143 butterflies responsive and all flight values finite and bounded.
- Do not change unrelated pre-existing modifications in `README.md`, `src/App.jsx`, or other plan documents.
- Do not commit or perform other git mutations unless the user explicitly requests them.

## Review Focus

- **Reduced-motion preference:** position, depth, and wing phase must remain unchanged; Task 2 adds a frozen-state test.
- **Dragging and release:** dragging must not integrate autonomous motion and release must retain pointer impulses; Task 3 browser-checks drag/tap behavior.
- **Coincident neighbors:** separation must not divide by zero or produce NaN; Task 2 tests identical positions.
- **Edges and depth range:** butterflies must turn back naturally and remain recoverable at extreme positions; Task 2 tests bounds and finite output.
- **Behavior transitions:** styles must not switch in lockstep or freeze wings at arbitrary poses; Task 1 tests independent traits and Task 2 tests bounded glide/hover poses.

---

### Task 1: Persistent Flight Personalities

**Files:**
- Create: `src/flightModel.js`
- Create: `src/flightModel.test.js`
- Modify: `package.json`

**Interfaces:**
- Produces: `createFlightProfile(random = Math.random)` returning a new profile object with `style`, `cruiseSpeed`, `maxSpeed`, `acceleration`, `agility`, `flapSpeed`, `wingAsymmetry`, `pitch`, `viewAngle`, `depth`, `depthRange`, `depthRate`, `depthPhase`, `poweredDuration`, `glideDuration`, `hoverDuration`, `mode`, `modeTime`, `phase`, `turnBias`, `turnRate`, and `turnStrength`.
- `style` is one of `wanderer`, `glider`, `darter`, or `hoverer`; `mode` is one of `powered`, `glide`, or `hover`.
- Consumes: no renderer, DOM, React, or image objects, so profiles are testable in Node.

- [ ] **Step 1: Add the test command and failing profile tests**

Add `"test": "node --test src/flightModel.test.js"` to `package.json`. In `src/flightModel.test.js`, import `test`/`assert` and `createFlightProfile`. Test a seeded sequence of at least 40 profiles and assert that all four styles occur, speeds and flap rates are not identical, gliders have longer glide durations than darters, and every numeric trait is finite.

- [ ] **Step 2: Run the tests to verify the interface is missing**

Run: `npm test`
Expected: FAIL because `src/flightModel.js` cannot be imported.

- [ ] **Step 3: Implement `createFlightProfile`**

Create style-specific ranges for speed, acceleration, agility, wing tempo, and powered/glide/hover durations. Select initial mode and remaining duration per profile rather than from global time. Give every profile independent turn/depth phases, a pitch of roughly `-10` to `38` degrees, a viewing angle of roughly `-0.4` to `0.4` radians, and an initial depth within `-150` to `150` screen-equivalent units. Keep randomness injectable for deterministic tests.

- [ ] **Step 4: Run the profile tests**

Run: `npm test`
Expected: PASS.

### Task 2: Independent Motion and Wing States

**Files:**
- Modify: `src/flightModel.js`
- Modify: `src/flightModel.test.js`

**Interfaces:**
- Consumes: profiles from `createFlightProfile()` plus existing flyer fields `x`, `y`, `angle`, `size`, `opacity`, `ix`, `iy`, `dragging`, and `exciteUntil`.
- Produces: `advanceFlyer(flyer, flyers, frame)` mutating one flyer in place.
- `frame` has exact fields `{ seconds, elapsed, width, height, visualScale, reducedMotion, time }`, with times in milliseconds except `seconds` and `elapsed`, which are in seconds.
- `advanceFlyer` maintains `vx`, `vy`, `depthVelocity`, `angle`, `bank`, `wingPhase`, `mode`, and `modeTime`, and writes renderer fields `leftFold`, `rightFold`, `feather`, `renderedBob`, `renderedPitch`, `renderedBank`, `renderedDepth`, and `renderedSpeed`.

- [ ] **Step 1: Write failing simulation tests**

Add focused `node:test` cases using plain flyer objects and a fixed frame:
- reduced motion leaves `x`, `y`, `depth`, and `wingPhase` unchanged and produces open, stationary wings;
- dragging leaves position/depth unchanged while excited wings continue;
- two coincident flyers receive finite, non-identical separation velocity;
- a powered flyer eventually changes position and advances its wing phase, while a glide-phase flyer uses a nearly still, shallow wing pose;
- hover mode produces a smaller displacement than powered flight over the same short interval;
- forced out-of-range positions/depth and large impulses are clamped to safe bounds and all output remains finite;
- two profiles advanced with the same inputs retain different positions, wing phases, and rendered orientations.

- [ ] **Step 2: Run the simulation tests to verify they fail**

Run: `npm test`
Expected: FAIL because `advanceFlyer` is not exported.

- [ ] **Step 3: Implement per-frame behavior in `advanceFlyer`**

Use elapsed-time integration with the existing maximum frame delta supplied by `FlightCanvas`. Count down `modeTime` independently and select the next mode from the flyer's style. Steer velocity toward style-specific targets with smooth acceleration, individual sinusoidal wandering, gentle vertical motion, and depth drift; use local neighbor separation only within a small radius, with a deterministic fallback for coincident positions. Steer away from screen margins before clamping as a fallback. Derive angle from actual velocity, smooth banking from turning, and combine base pitch/view angle with climb and wing motion. Advance wing phase only outside reduced motion, scale effort for excitement and behavior, ease gliders toward shallow open wings, and give hoverers faster, smaller strokes. Preserve and decay `ix`/`iy`; skip autonomous translation while dragging.

- [ ] **Step 4: Run all model tests**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Check model quality and scope**

Confirm that the module has no DOM/Three.js imports, uses no unbounded neighbor allocation in the animation loop, and does not alter gallery state or pointer callbacks.

### Task 3: Scene Integration and Browser Verification

**Files:**
- Modify: `src/FlightCanvas.jsx`
- Modify: `src/ButterflyScene.js`
- Modify: `src/flightModel.test.js` only if an integration-facing model regression is found

**Interfaces:**
- Consumes: `createFlightProfile()` and `advanceFlyer()` from Tasks 1–2.
- Preserves: `FlightCanvas({ butterflies, active, onActivity, onExplore, error })` and `ButterflyScene.render(time)` public interfaces.
- Produces: existing `origins` entries for gallery transitions, using the same `{ x, y, size, rotation }` shape.

- [ ] **Step 1: Integrate the model into `FlightCanvas.jsx`**

Spread one `createFlightProfile()` into each existing flyer, retain its image/layout/drag fields, and initialize velocity from its individual angle and cruise speed. Replace the shared steering, fixed-depth, and wing calculations in `animate` with `advanceFlyer(flyer, flyers, frame)` after computing image-derived rendered dimensions. Keep reduced-motion media-query handling, pointer nudges, nearest-flyer hit testing, drag release impulses, gallery origins, and cleanup unchanged except for compatibility with the model fields.

- [ ] **Step 2: Render individual orientation and depth in `ButterflyScene.js`**

Use `renderedDepth` instead of fixed `depth`, `renderedBank` for the root's local roll/view angle, and the model's `renderedPitch`. Retain the current atlas, instanced meshes, lighting, perspective scale, and body geometry. Do not allocate new Three.js objects per frame.

- [ ] **Step 3: Run automated verification**

Run: `npm test && npm run build`
Expected: all model tests PASS and Vite build completes without errors.

- [ ] **Step 4: Verify the live scene**

Open `http://127.0.0.1:5173/` in the browser (start `npm run dev` only if it is not running). Observe long enough to catch mode changes and confirm visibly different paths, speeds, hover/glide rhythms, viewing angles, and depth. Exercise mouse/touch dragging, release, tap-to-gallery, return-to-ambient, and reduced-motion emulation. Check desktop and a narrow viewport, console errors, and animation smoothness; inspect the DOM to confirm the WebGL canvas remains present and the gallery still opens.

- [ ] **Step 5: Review the final diff**

Run: `git diff -- src/FlightCanvas.jsx src/ButterflyScene.js src/flightModel.js src/flightModel.test.js package.json`
Expected: only the approved flight-model, integration, test, and test-script changes appear; unrelated existing modifications remain untouched.
