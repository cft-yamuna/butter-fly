# Individual Butterfly Flight Design

## Intent
Make the garden feel like a collection of living butterflies rather than one animation repeated with different textures. Each butterfly should have an identifiable pace, direction, flight style, and response to movement around it.

## Goals
- Give butterflies distinct cruising, wandering, gliding, darting, and hovering behavior.
- Derive heading, banking, pitch, and wing effort from each butterfly's actual motion.
- Add independent depth movement with coherent perspective and parallax.
- Vary wing bursts, glide pauses, asymmetry, body bob, scale, speed, agility, and reactions.
- Add gentle local separation so butterflies do not routinely overlap, without coordinated flock motion.
- Preserve dragging, tapping, gallery transitions, reduced-motion support, and instanced rendering performance.

## Non-goals
- No full aerodynamic or flocking simulation.
- No new dependencies, visual assets, controls, or changes to the gallery/detail experience.
- No synchronized swarm behavior or large camera movement.

## Constraints
- Build on the existing React, Three.js, and instanced-mesh implementation.
- Keep the 143-butterfly scene responsive on the existing kiosk target.
- Reduced-motion users keep stable wing poses and no autonomous flight.
- Existing pointer interactions and gallery origin calculations remain compatible.

## Approaches
1. **More parameter randomization:** cheapest, but retains the shared steering pattern and does not solve the perceived sameness.
2. **Behavior-based individual flight (selected):** persistent behavioral traits plus changing glide/flap/hover states and motion-linked orientation. Provides visible individuality without a heavy physics engine.
3. **Full flocking physics:** richer interactions, but unnecessary complexity and a risk of making the group move uniformly.

## Implementation Direction
Extend each flyer with stable personality traits and a small set of changing flight states. Update velocity with individual wandering, climbing, depth, impulse, and local-separation forces. Couple forward speed, orientation, banking, wingbeat effort, and vertical bob to those states. Render true three-axis orientation and perspective depth in `ButterflyScene`, while keeping all simulation and interaction state in `FlightCanvas`.

## Verification
Run the production build and inspect the live scene at desktop and smaller viewport sizes. Confirm visibly different paths and tempos, functional drag/tap/gallery transitions, reduced-motion behavior, bounded positions and depth, and no browser console errors or obvious performance regression.
