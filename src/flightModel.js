const STYLE_TRAITS = {
  wanderer: {
    cruise: [20, 38], maxSpeed: [58, 78], acceleration: [38, 58], agility: [1.2, 1.9],
    flap: [7.5, 10.5], powered: [1.8, 3.8], glide: [.5, 1.5], hover: [.4, 1]
  },
  glider: {
    cruise: [16, 30], maxSpeed: [48, 66], acceleration: [28, 44], agility: [.8, 1.3],
    flap: [6.5, 8.5], powered: [1.4, 2.8], glide: [2.8, 5.2], hover: [.6, 1.4]
  },
  darter: {
    cruise: [42, 70], maxSpeed: [95, 125], acceleration: [80, 120], agility: [2.6, 3.8],
    flap: [10, 14], powered: [.45, 1.2], glide: [.25, .75], hover: [.15, .45]
  },
  hoverer: {
    cruise: [10, 24], maxSpeed: [42, 60], acceleration: [42, 66], agility: [1.6, 2.5],
    flap: [9, 13], powered: [.8, 1.8], glide: [.4, 1], hover: [1.4, 3.2]
  }
};

function range(random, min, max) {
  return min + random() * (max - min);
}

function initialMode(style, random) {
  const value = random();
  if (style === 'glider') return value < .58 ? 'glide' : value < .9 ? 'powered' : 'hover';
  if (style === 'hoverer') return value < .55 ? 'hover' : value < .9 ? 'powered' : 'glide';
  if (style === 'darter') return value < .78 ? 'powered' : value < .94 ? 'glide' : 'hover';
  return value < .58 ? 'powered' : value < .84 ? 'glide' : 'hover';
}

export function createFlightProfile(random = Math.random) {
  const styles = Object.keys(STYLE_TRAITS);
  const style = styles[Math.floor(random() * styles.length)];
  const traits = STYLE_TRAITS[style];
  const poweredDuration = range(random, ...traits.powered);
  const glideDuration = range(random, ...traits.glide);
  const hoverDuration = range(random, ...traits.hover);
  const mode = initialMode(style, random);
  const modeDuration = mode === 'powered' ? poweredDuration : mode === 'glide' ? glideDuration : hoverDuration;

  return {
    style,
    cruiseSpeed: range(random, ...traits.cruise),
    maxSpeed: range(random, ...traits.maxSpeed),
    acceleration: range(random, ...traits.acceleration),
    agility: range(random, ...traits.agility),
    flapSpeed: range(random, ...traits.flap),
    wingAsymmetry: range(random, .018, .075),
    pitch: range(random, -10, 38),
    viewAngle: range(random, -.4, .4),
    depth: range(random, -150, 150),
    depthRange: range(random, 30, 130),
    depthRate: range(random, .08, .26),
    depthPhase: range(random, 0, Math.PI * 2),
    poweredDuration,
    glideDuration,
    hoverDuration,
    mode,
    modeTime: modeDuration * range(random, .55, 1.35),
    phase: range(random, 0, Math.PI * 2),
    turnBias: range(random, -.2, .2),
    turnRate: range(random, .25, .9),
    turnStrength: range(random, .18, .53),
    ...createLayerTraits(random)
  };
}

// Pond depth: far butterflies sit well behind the screen plane, near ones in front of it.
// layerOffset is a fraction of the camera distance (negative = farther away).
function createLayerTraits(random) {
  const pick = random();
  const layerOffset = pick < .35 ? range(random, -1.35, -.9)
    : pick < .8 ? range(random, -.45, 0)
    : range(random, .12, .3);
  return {
    layerOffset,
    sideViewer: random() < .5 ? 1 : 0,
    layerMix: 0,
    side: 0,
    layerScale: 1
  };
}

// Which pond band a butterfly belongs to: 0 far, 1 mid, 2 near.
function layerBand(flyer) {
  const offset = flyer.layerOffset || 0;
  return offset < -.7 ? 0 : offset < .06 ? 1 : 2;
}

const LAYER_EASE = 1.4;
const SIDE_EASE = 1.1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hashId(id) {
  const text = String(id || 'flyer');
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  return hash;
}

export function scatterFlyers(flyers, origins, time, reducedMotion = false) {
  flyers.forEach((flyer, index) => {
    const origin = origins[flyer.id];
    const hasVisibleOrigin = !reducedMotion && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      && origin.x >= 0 && origin.x <= 1 && origin.y >= 0 && origin.y <= 1;
    const seed = hashId(flyer.id);
    // Tiles scrolled off the side of the gallery: those butterflies fly in from just past
    // that edge of the screen rather than appearing out of nowhere.
    const offSide = !reducedMotion && !hasVisibleOrigin && origin && Number.isFinite(origin.x) && Number.isFinite(origin.y)
      ? (origin.x > 1 ? 1 : origin.x < 0 ? -1 : 0) : 0;
    if (hasVisibleOrigin) {
      flyer.x = origin.x;
      flyer.y = origin.y;
    } else if (offSide) {
      flyer.x = offSide > 0 ? 1.04 : -.04;
      flyer.y = .08 + ((seed % 1013) / 1013 + index * .41421356237) % 1 * .84;
    } else {
      flyer.x = .08 + ((seed % 1009) / 1009 + index * .61803398875) % 1 * .84;
      flyer.y = .08 + ((Math.floor(seed / 1009) % 1013) / 1013 + index * .41421356237) % 1 * .84;
    }
    if (origin && Number.isFinite(origin.size) && origin.size > 0) flyer.size = origin.size;

    const spread = ((seed >>> 7) % 997) / 997;
    const angle = offSide ? (offSide > 0 ? Math.PI : 0) + (spread - .5) * 1.1
      : (seed + index * 977) * 2.399963229728653;
    const speed = Math.min(flyer.maxSpeed, Math.max(1, flyer.cruiseSpeed * (offSide ? .8 + spread * .9 : 1.45)));
    flyer.angle = angle;
    flyer.vx = Math.cos(angle) * speed;
    flyer.vy = Math.sin(angle) * speed;
    flyer.ix = 0;
    flyer.iy = 0;
    flyer.dragging = false;
    flyer.exciteUntil = time + 1200;
  });
}

// Keeps butterflies out of a screen rectangle (pixels), e.g. the text of a fact.
// A butterfly overlapping the zone is pushed out through the nearest on-screen edge
// with a growing impulse (so it visibly flies away); one just outside is steered off.
// Returns a unit-ish steering vector for the caller's acceleration.
function avoidZone(flyer, frame, screenX, screenY, elapsed) {
  const zone = frame.avoid;
  const halfW = (flyer.renderedWidth || flyer.size * frame.visualScale) / 2;
  const halfH = (flyer.renderedHeight || flyer.size * frame.visualScale) / 2;
  const left = zone.left - halfW;
  const right = zone.right + halfW;
  const top = zone.top - halfH;
  const bottom = zone.bottom + halfH;
  const buffer = 70 * frame.visualScale;

  if (screenX > left && screenX < right && screenY > top && screenY < bottom) {
    const edgeRoom = Math.max(50, halfW);
    const exits = [
      { distance: screenX - left, x: -1, y: 0, fits: left > edgeRoom },
      { distance: right - screenX, x: 1, y: 0, fits: right < frame.width - edgeRoom },
      { distance: screenY - top, x: 0, y: -1, fits: top > edgeRoom },
      { distance: bottom - screenY, x: 0, y: 1, fits: bottom < frame.height - edgeRoom }
    ];
    const exit = exits.reduce((best, candidate) => {
      const cost = candidate.distance + (candidate.fits ? 0 : 1e6);
      return cost < best.cost ? { ...candidate, cost } : best;
    }, { cost: Infinity });
    flyer.ix += exit.x * .9 * elapsed;
    flyer.iy += exit.y * .9 * elapsed;
    flyer.exciteUntil = Math.max(flyer.exciteUntil, frame.time + 600);
    return { x: exit.x, y: exit.y };
  }

  const nearestX = clamp(screenX, left, right);
  const nearestY = clamp(screenY, top, bottom);
  const dx = screenX - nearestX;
  const dy = screenY - nearestY;
  const distance = Math.hypot(dx, dy);
  if (distance >= buffer || distance < .001) return { x: 0, y: 0 };
  const strength = 1 - distance / buffer;
  return { x: dx / distance * strength, y: dy / distance * strength };
}

function selectNextMode(flyer, seconds) {
  const variation = Math.sin(seconds * 1.73 + flyer.phase);
  if (flyer.style === 'glider') {
    if (flyer.mode === 'powered') return 'glide';
    if (flyer.mode === 'glide') return variation > .55 ? 'hover' : 'powered';
    return 'glide';
  }
  if (flyer.style === 'darter') {
    if (flyer.mode === 'powered') return variation > .35 ? 'hover' : 'glide';
    return 'powered';
  }
  if (flyer.style === 'hoverer') {
    if (flyer.mode === 'hover') return variation > .45 ? 'glide' : 'powered';
    return 'hover';
  }
  if (flyer.mode === 'powered') return variation > .3 ? 'hover' : 'glide';
  return 'powered';
}

function resetModeTimer(flyer, seconds) {
  const duration = flyer.mode === 'powered' ? flyer.poweredDuration
    : flyer.mode === 'glide' ? flyer.glideDuration : flyer.hoverDuration;
  flyer.modeTime = duration * (.78 + (Math.sin(seconds * 2.17 + flyer.phase) + 1) * .22);
}

function updateLayer(flyer, frame) {
  const blend = target => 1 - Math.exp(-target * Math.max(0, frame.elapsed));
  const layered = Boolean(frame.layered);
  const mixTarget = layered ? 1 : 0;
  const sideTarget = layered && flyer.sideViewer ? 1 : 0;
  flyer.layerMix = Number.isFinite(flyer.layerMix) ? flyer.layerMix + (mixTarget - flyer.layerMix) * blend(LAYER_EASE) : mixTarget;
  flyer.side = Number.isFinite(flyer.side) ? flyer.side + (sideTarget - flyer.side) * blend(SIDE_EASE) : sideTarget;
  if (frame.reducedMotion) {
    flyer.layerMix = mixTarget;
    flyer.side = sideTarget;
  }
  const offset = (flyer.layerOffset || 0) * flyer.layerMix;
  flyer.layerScale = 1 / (1 - offset);
  flyer.renderedLayer = offset;
}

// Roll the body onto its side so the folded wings face the camera with their tips pointing up.
function sideRoll(flyer) {
  const heading = flyer.angle + (flyer.tilt || 0);
  const upward = clamp(-Math.cos(heading) * 3, -1, 1);
  return flyer.side * upward * Math.PI / 2;
}

function updateWings(flyer, frame, excited) {
  const elapsed = frame.elapsed;
  const side = flyer.side || 0;
  const gliding = flyer.mode === 'glide' && !excited;
  const hovering = flyer.mode === 'hover';

  // Wings never stop: a glide is a slower, shallower flap rather than held-still wings.
  const tempo = flyer.flapSpeed * (hovering ? 1.18 : flyer.style === 'darter' ? 1.12 : 1)
    * (excited ? 1.28 : 1) * (gliding ? .62 : 1);
  flyer.wingPhase += elapsed * tempo;
  const leftStroke = (Math.sin(flyer.wingPhase - flyer.wingAsymmetry) + 1) / 2;
  const rightStroke = (Math.sin(flyer.wingPhase + flyer.wingAsymmetry) + 1) / 2;
  const flatAmplitude = hovering ? .82 : flyer.style === 'glider' ? 1.08 : 1.28;
  // Seen side-on, wings sweep from nearly open up to clapped together over the back.
  const sideAmplitude = hovering ? 1.05 : 1.32;
  const amplitude = (flatAmplitude + (sideAmplitude - flatAmplitude) * side) * (gliding ? .72 : 1);
  const base = .06 + (.2 - .06) * side;
  const leftTarget = base + leftStroke * amplitude;
  const rightTarget = base + rightStroke * amplitude;
  const featherTarget = Math.sin(flyer.wingPhase - .55) * (hovering ? 4 : gliding ? 5 : 7);

  const blend = 1 - Math.exp(-14 * elapsed);
  flyer.leftFold = Number.isFinite(flyer.leftFold) ? flyer.leftFold + (leftTarget - flyer.leftFold) * blend : leftTarget;
  flyer.rightFold = Number.isFinite(flyer.rightFold) ? flyer.rightFold + (rightTarget - flyer.rightFold) * blend : rightTarget;
  flyer.feather = Number.isFinite(flyer.feather) ? flyer.feather + (featherTarget - flyer.feather) * blend : featherTarget;

  flyer.renderedBob = flyer.dragging ? 0
    : (Math.sin(flyer.wingPhase - .55) * (hovering ? 1.2 : gliding ? 1.6 : 2.5) + Math.sin(frame.seconds + flyer.phase) * 2) * frame.visualScale;
  const climb = clamp(-flyer.vy / flyer.maxSpeed * 18, -16, 16);
  const depthPitch = clamp(flyer.depthVelocity * .04, -5, 5);
  flyer.renderedPitch = flyer.pitch + climb + depthPitch + Math.sin(flyer.wingPhase) * (gliding ? 2 : 3);
}

export function advanceFlyer(flyer, flyers, frame) {
  updateLayer(flyer, frame);
  if (frame.reducedMotion) {
    flyer.leftFold = .06 + flyer.side * 1.2;
    flyer.rightFold = .06 + flyer.side * 1.2;
    flyer.feather = 0;
    flyer.renderedBob = 0;
    flyer.renderedPitch = flyer.pitch;
    flyer.renderedBank = (flyer.viewAngle + flyer.bank) * (1 - flyer.side) + sideRoll(flyer);
    flyer.renderedDepth = flyer.depth;
    flyer.renderedSpeed = 0;
    return;
  }

  const elapsed = Math.max(0, frame.elapsed);
  const excited = frame.time < flyer.exciteUntil || flyer.dragging;

  if (!flyer.dragging) {
    flyer.modeTime -= elapsed;
    if (flyer.modeTime <= 0) {
      flyer.mode = selectNextMode(flyer, frame.seconds);
      resetModeTimer(flyer, frame.seconds);
    }

    const previousAngle = flyer.angle;
    const hoverFactor = flyer.mode === 'hover' ? .32 : 1;
    const turn = (flyer.turnBias + Math.sin(frame.seconds * flyer.turnRate + flyer.phase) * flyer.turnStrength
      + Math.sin(frame.seconds * .37 + flyer.phase * 2) * .08) * hoverFactor;
    flyer.angle += turn * elapsed;

    let targetSpeed = flyer.cruiseSpeed;
    if (flyer.mode === 'glide') targetSpeed *= .78;
    if (flyer.mode === 'hover') targetSpeed *= .12;
    if (flyer.style === 'darter' && flyer.mode === 'powered') targetSpeed *= 1.25;
    if (excited) targetSpeed *= 1.3;
    targetSpeed = Math.min(targetSpeed, flyer.maxSpeed);

    const lift = Math.sin(frame.seconds * (.45 + flyer.depthRate) + flyer.phase * 1.7)
      * flyer.cruiseSpeed * (flyer.mode === 'hover' ? .22 : .12);
    let ax = (Math.cos(flyer.angle) * targetSpeed - flyer.vx) * flyer.agility;
    let ay = (Math.sin(flyer.angle) * targetSpeed + lift - flyer.vy) * flyer.agility;
    const maxAcceleration = flyer.acceleration * (excited ? 1.55 : 1);

    // In the layered pond, butterflies sharing a band keep a clear gap: a strong
    // repulsion that is not capped by normal steering, plus a hard push if they touch.
    const layered = frame.layered;
    const band = layered ? layerBand(flyer) : 0;
    let sx = 0;
    let sy = 0;
    let pushX = 0;
    let pushY = 0;
    for (const other of flyers) {
      if (other === flyer) continue;
      const dx = (flyer.x - other.x) * frame.width;
      const dy = (flyer.y - other.y) * frame.height;
      let radius;
      let contact = 0;
      if (layered) {
        if (layerBand(other) !== band) continue;
        // Apparent wingspans on screen; centres closer than half their sum would touch.
        const reach = (flyer.size * (flyer.layerScale || 1) + other.size * (other.layerScale || 1)) * frame.visualScale;
        contact = reach * .52;
        radius = reach * 1.05;
      } else {
        if (Math.abs(flyer.depth - other.depth) > 85) continue;
        if (Math.abs((flyer.renderedLayer || 0) - (other.renderedLayer || 0)) > .12) continue;
        radius = clamp((flyer.size + other.size) * .32 * frame.visualScale, 38, 135);
      }
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared >= radius * radius) continue;

      let nx = dx;
      let ny = dy;
      let distance = Math.sqrt(distanceSquared);
      if (distance < .001) {
        const separationAngle = hashId(flyer.id) * 2.399963229728653;
        nx = Math.cos(separationAngle);
        ny = Math.sin(separationAngle);
        distance = 1;
      }
      const closeness = 1 - Math.min(distance, radius) / radius;
      if (layered) {
        const force = closeness * closeness * maxAcceleration * 4;
        sx += nx / distance * force;
        sy += ny / distance * force;
        // Each butterfly resolves half the overlap; its partner does the other half.
        if (distance < contact) {
          const overlap = (contact - distance) * .5;
          pushX += nx / distance * overlap;
          pushY += ny / distance * overlap;
        }
      } else {
        const force = closeness * maxAcceleration * 1.35;
        ax += nx / distance * force;
        ay += ny / distance * force;
      }
    }

    const margin = Math.max(50, flyer.size * .45 * frame.visualScale);
    const screenX = flyer.x * frame.width;
    const screenY = flyer.y * frame.height;
    if (screenX < margin) ax += (1 - screenX / margin) * maxAcceleration * 1.8;
    else if (screenX > frame.width - margin) ax -= (1 - (frame.width - screenX) / margin) * maxAcceleration * 1.8;
    if (screenY < margin) ay += (1 - screenY / margin) * maxAcceleration * 1.8;
    else if (screenY > frame.height - margin) ay -= (1 - (frame.height - screenY) / margin) * maxAcceleration * 1.8;

    if (frame.avoid) {
      const steer = avoidZone(flyer, frame, screenX, screenY, elapsed);
      ax += steer.x * maxAcceleration * 2.5;
      ay += steer.y * maxAcceleration * 2.5;
    }

    const accelerationMagnitude = Math.hypot(ax, ay);
    if (accelerationMagnitude > maxAcceleration) {
      ax = ax / accelerationMagnitude * maxAcceleration;
      ay = ay / accelerationMagnitude * maxAcceleration;
    }
    flyer.vx += (ax + sx) * elapsed;
    flyer.vy += (ay + sy) * elapsed;
    if (pushX || pushY) {
      // Ease contacts apart (capped per second) so first entering the pond doesn't snap.
      const pushLength = Math.hypot(pushX, pushY);
      const pushLimit = 260 * frame.visualScale * elapsed;
      const pushScale = pushLength > pushLimit ? pushLimit / pushLength : 1;
      flyer.x += pushX * pushScale / frame.width;
      flyer.y += pushY * pushScale / frame.height;
    }
    const speed = Math.hypot(flyer.vx, flyer.vy);
    if (speed > flyer.maxSpeed) {
      flyer.vx = flyer.vx / speed * flyer.maxSpeed;
      flyer.vy = flyer.vy / speed * flyer.maxSpeed;
    }

    flyer.ix = clamp(flyer.ix, -.15, .15);
    flyer.iy = clamp(flyer.iy, -.15, .15);
    // Parallax: distant butterflies cross the screen more slowly, near ones faster.
    const parallax = flyer.layerScale || 1;
    flyer.x += (flyer.vx * frame.visualScale * parallax / frame.width + flyer.ix) * elapsed;
    flyer.y += (flyer.vy * frame.visualScale * parallax / frame.height + flyer.iy) * elapsed;
    const decay = Math.exp(-2.6 * elapsed);
    flyer.ix *= decay;
    flyer.iy *= decay;

    const depthTarget = Math.sin(frame.seconds * flyer.depthRate + flyer.depthPhase) * flyer.depthRange;
    flyer.depthVelocity += ((depthTarget - flyer.depth) * .8 - flyer.depthVelocity * 1.6) * elapsed;
    flyer.depth += flyer.depthVelocity * elapsed * (flyer.mode === 'hover' ? .45 : 1);
    if (flyer.depth < -150 || flyer.depth > 150) {
      flyer.depth = clamp(flyer.depth, -150, 150);
      flyer.depthVelocity *= -.35;
    }

    if (flyer.x < -.04 || flyer.x > 1.04) {
      flyer.x = clamp(flyer.x, -.04, 1.04);
      flyer.vx = (flyer.x === -.04 ? Math.abs(flyer.vx) : -Math.abs(flyer.vx)) * .45;
    }
    if (flyer.y < -.06 || flyer.y > 1.06) {
      flyer.y = clamp(flyer.y, -.06, 1.06);
      flyer.vy = (flyer.y === -.06 ? Math.abs(flyer.vy) : -Math.abs(flyer.vy)) * .45;
    }

    const motionX = flyer.vx * frame.visualScale + flyer.ix * frame.width;
    const motionY = flyer.vy * frame.visualScale + flyer.iy * frame.height;
    if (Math.hypot(motionX, motionY) > .5) flyer.angle = Math.atan2(motionY, motionX);
    const angleChange = Math.atan2(Math.sin(flyer.angle - previousAngle), Math.cos(flyer.angle - previousAngle));
    const turnVelocity = angleChange / Math.max(elapsed, .001);
    const targetBank = clamp(-turnVelocity * .16 - turn * .35, -.72, .72);
    flyer.bank += (targetBank - flyer.bank) * (1 - Math.exp(-4 * elapsed));
    flyer.renderedSpeed = Math.hypot(motionX, motionY);
  }

  updateWings(flyer, frame, excited);
  flyer.renderedBank = (flyer.bank + flyer.viewAngle) * (1 - flyer.side * .75) + sideRoll(flyer);
  flyer.renderedDepth = flyer.depth;
}
