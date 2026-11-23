# Aligned-gallery wave scatter design

## Intent

Match the storyboard sequence: butterflies begin in four aligned rows, then a visitor's wave makes them scatter into free flight. The existing sustainability-fact discovery remains part of the wave interaction.

## Goals

- A deliberate wave works while the aligned gallery is displayed, after its gather transition finishes.
- The first wave transitions the aligned collection into continuously moving, scattered butterflies.
- The first and subsequent waves reveal sustainability facts in the existing order.
- Back from the scattered view restores the aligned gallery; existing detail, About, and idle behavior continue to work.

## Non-goals

- Changing butterfly artwork, fact copy, flight behavior, or unrelated gallery controls.
- Adding camera or body-tracking hardware integration; the existing pointer/touch wave input remains the interaction mechanism.

## Approaches

1. **Reuse the existing Three.js flight scene (selected).** Add a scattered-gallery state that exposes the current flight canvas and positions its butterflies from the aligned tiles before resuming flight. This keeps movement consistent with the ambient scene and avoids a second animation engine.
2. **Animate the DOM gallery tiles.** This would keep the implementation local to the gallery, but would duplicate flight behavior and produce a different visual style from the existing installation.

## Implementation shape

- Extend React scene state with a scattered/discovery view while retaining the gallery as the aligned state.
- On the first qualifying gallery wave, capture each visible tile's position and size, transfer those origins to the existing flight scene, hide the aligned collection, and resume autonomous flight.
- Keep fact advancement on qualifying waves; ignore wave input during the initial gather transition as it does today.
- Provide navigation back to the aligned gallery and preserve detail, About, keyboard, touch, and 90-second idle behavior.
- Respect reduced-motion preferences through the existing flight model.

## Verification

- A wave in the aligned gallery produces scattered butterflies and the first fact.
- Further waves advance facts without rebuilding the collection.
- Returning to the gallery restores four aligned rows.
- Butterfly taps, About, Back, touch input, and idle return still work.
- Automated tests and a production build pass; browser verification covers the transition and controls.
