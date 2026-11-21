# Discovery wave design

## Goal

Add the PDF's scattered sustainability-discovery sequence to the aligned butterfly gallery. A visitor waves across the gallery to scatter the butterflies and reveal one sustainability fact; each following wave reveals the next fact.

## Interaction

- A deliberate horizontal pointer gesture on empty gallery space activates discovery. It must travel at least 90 pixels and finish within 900 milliseconds, so ordinary taps and scrolls do not trigger it.
- The gesture is available for touch, pen, and mouse. Gallery controls and butterfly tiles retain their current actions.
- Discovery uses a black screen with continuously moving, widely scattered butterflies. The current fact fades in at a position that alternates around the open centre of the composition.
- A subsequent qualifying gesture advances to the next fact. The sequence wraps after the last fact.
- Back returns to the aligned gallery. About continues to work. The 90-second idle return still returns to ambient flight.

## Facts

The facts are shown in storyboard order from pages 46–51:

1. Zero Liquid Discharge: water is treated for secondary or tertiary reuse including flushing, HVAC, and gardening.
2. Net Zero: a roadmap to Net Zero value-chain GHG emissions by 2040 with an interim 2030 goal.
3. Waste and recycling: minimise single-use plastics, promote paperless operations, use energy-efficient technologies, and responsibly manage e-waste.
4. Indoor air quality: continuous certified monitoring for PM 2.5, PM 10, TVOC, CO2, temperature, and relative humidity, plus filtration upgrades.
5. Ultrafiltration and nano-filtration: six owned Wipro locations have ultrafiltration plants and their water is treated completely.
6. Renewable energy: approximately 94 million units procured in FY26, primarily solar and wind, with environmental safeguards at generation sites.

## Implementation shape

- Add a `discovery` scene to the existing React scene state.
- Extend the gallery stage with pointer gesture detection and use a callback to enter or advance discovery.
- Reuse the butterfly image manifest in a new lightweight scattered-flight component. It derives deterministic but varied positions from image index and continuously drifts them, rather than duplicating image data.
- Keep fact copy in `App.jsx` next to the existing About text. The discovery scene owns only its copy overlay, navigation controls, and accessibility label.

## Verification

- A click/tap on a butterfly opens its existing detail screen.
- A qualifying sweep from the gallery enters discovery and reveals fact 1.
- Six later qualifying sweeps reveal facts 2–6 then fact 1 again.
- Back returns to the gallery; About and keyboard Escape continue working.
- Browser checks cover pointer gestures, fact sequence, and a production build.
