# Aligned-Gallery Wave Scatter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a deliberate wave in the four-row gallery scatter the butterflies into free flight while preserving sustainability-fact discovery.

**Architecture:** Reuse the existing Three.js `FlightCanvas` in a new `discovery` scene. The aligned gallery supplies tile origins; a tested flight-model helper transfers visible butterflies to those origins, assigns off-screen butterflies safe scattered positions, and resumes the existing autonomous flight loop.

**Tech Stack:** React 19, Three.js, Node.js built-in test runner, Vite, CSS.

**Spec:** `docs/superpowers/specs/2026-11-23-aligned-wave-scatter-design.md`

## Global Constraints

- Reuse the existing pointer/touch wave input; do not add camera or hardware integration.
- Preserve existing artwork, fact copy, flight behavior, gallery controls, and reduced-motion behavior.
- Do not add dependencies or perform git mutations unless the user separately requests them.

## Review Focus

- Waves during the 1.2-second gather transition must remain ignored (Task 2 browser check).
- Off-screen gallery tiles must not produce invalid or permanently invisible flyers (Task 1 bounds test).
- Repeated waves in discovery must advance facts without restarting flight (Task 2 browser check).
- Back must restore the four-row gallery, while ambient clicks still open the gallery (Task 2 browser check).
- Touch gestures and reduced-motion preferences must remain safe (Task 1 finite-state test and Task 2 touch/reduced-motion checks).

---

### Task 1: Scatter Flight-Model Helper

**Files:**
- Modify: `src/flightModel.js`
- Test: `src/flightModel.test.js`

**Interfaces:**
- Produces: `scatterFlyers(flyers, origins, time)`, where `origins` maps butterfly IDs to `{ x, y, size }` in normalized screen coordinates and CSS pixels; it mutates the existing flyer objects and returns nothing.

- [ ] **Step 1: Write failing helper tests**

Add tests asserting that a visible origin transfers its `x`, `y`, and `size`; a missing/off-screen origin receives a deterministic fallback within normalized coordinates `0.08–0.92`; every flyer receives finite position/velocity values, a non-zero scatter velocity, and `exciteUntil > time`. Use the existing `makeFlyer` and seeded test style.

- [ ] **Step 2: Run the tests to verify the new cases fail**

Run: `npm test`
Expected: FAIL because `scatterFlyers` is not exported.

- [ ] **Step 3: Implement `scatterFlyers`**

Export the helper from `src/flightModel.js`. For each flyer, use an in-bounds supplied origin or a deterministic hash/index-based fallback; assign an outward varied angle and speed bounded by `maxSpeed`, clear dragging and residual impulses, and excite the flyer for the scatter transition. Do not change `advanceFlyer` or flight profiles.

- [ ] **Step 4: Run all model tests**

Run: `npm test`
Expected: all existing and new tests PASS.

### Task 2: Discovery Scene and Wave Integration

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/FlightCanvas.jsx`
- Modify: `src/styles.css`
- Modify: `README.md`
- Verify: `docs/superpowers/specs/2026-11-23-aligned-wave-scatter-design.md`

**Interfaces:**
- Consumes: `scatterFlyers(flyers, origins, time)` from Task 1.
- Produces: React scene name `discovery`; `FlightCanvas` props `{ active, explorable, scatterOrigins }`, with `scatterOrigins` using the Task 1 origin-map shape.

- [ ] **Step 1: Reproduce the missing behavior in the browser**

Run the Vite app, open the aligned gallery, and perform a qualifying mouse wave after gathering completes. Confirm the current defect: a fact appears but the grid does not scatter. Also confirm a wave during gathering is ignored.

- [ ] **Step 2: Transfer gallery origins and enter discovery**

In `App.jsx`, add scatter-origin state and change the existing wave callback so a wave in `gallery` measures `.butterfly-tile` rectangles, stores normalized center coordinates and pixel widths, enters `discovery`, and reveals the next fact. Waves already in `discovery` only advance the fact. Attach the existing pointer/touch handlers to the discovery scene and move the fact overlay there.

- [ ] **Step 3: Resume the existing flight canvas from those origins**

In `FlightCanvas.jsx`, retain the initialized flyers in a ref, add the `explorable` and `scatterOrigins` props, and apply `scatterFlyers` in a layout effect when discovery becomes active. Restrict click-to-explore to `explorable`; keep animation controlled by `active` so returning to the aligned gallery pauses and hides flight without rebuilding it.

- [ ] **Step 4: Add discovery presentation and navigation**

Render a transparent discovery overlay above the black flight canvas with the existing fact styling and gallery footer. Back returns to `gallery`; About and idle return retain their existing behavior. Update `README.md` to state that aligned-gallery waves scatter butterflies and reveal facts.

- [ ] **Step 5: Verify interaction and regressions in the browser**

Confirm: first post-gather wave scatters from the aligned positions and shows fact 1; later waves advance facts without restarting flight; Back restores four rows; About, butterfly detail, ambient click-to-gallery, touch waving, and 90-second idle behavior still work. With reduced motion enabled, confirm the scattered layout remains static and readable.

- [ ] **Step 6: Run automated verification**

Run: `npm test`
Expected: all tests PASS.

Run: `npm run build`
Expected: Vite production build completes successfully with no errors.
