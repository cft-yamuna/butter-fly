const STORAGE_KEY = 'butterfly-garden-settings';

export const DEFAULT_SETTINGS = Object.freeze({
  ambientMotion: 'free-flight',
  handMode: 'wind',
  flightSpeed: 1,
  wingBeat: 1,
  gustStrength: 1,
  waveSweeps: 2,
  alignedBreathing: 'all',
  breathingSpeed: 1,
  brightness: .9,
  reducedMotion: false,
  idleSeconds: 90
});

const ranges = {
  flightSpeed: [.5, 1.5],
  wingBeat: [.5, 1.5],
  gustStrength: [.5, 1.5],
  breathingSpeed: [.5, 1.5],
  brightness: [.6, 1.2],
  idleSeconds: [30, 300]
};

function validSettings(value) {
  const result = { ...DEFAULT_SETTINGS };
  if (!value || typeof value !== 'object') return result;
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (typeof value[key] === 'number' && Number.isFinite(value[key]) && value[key] >= min && value[key] <= max) result[key] = value[key];
  }
  if (value.ambientMotion === 'monarch-clusters') result.ambientMotion = value.ambientMotion;
  if (value.handMode === 'wind' || value.handMode === 'repel') result.handMode = value.handMode;
  if (value.waveSweeps === 2 || value.waveSweeps === 3) result.waveSweeps = value.waveSweeps;
  if (['all', 'some', 'none'].includes(value.alignedBreathing)) result.alignedBreathing = value.alignedBreathing;
  if (typeof value.reducedMotion === 'boolean') result.reducedMotion = value.reducedMotion;
  return result;
}

export function readSettings(storage = globalThis.localStorage) {
  try {
    return validSettings(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(validSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

export function applyFlightSettings(flyer, settings) {
  flyer.flightBase ??= {
    cruiseSpeed: flyer.cruiseSpeed,
    maxSpeed: flyer.maxSpeed,
    acceleration: flyer.acceleration,
    beatHz: flyer.beatHz
  };
  const previousSpeed = flyer.cruiseSpeed / flyer.flightBase.cruiseSpeed;
  const ratio = settings.flightSpeed / previousSpeed;
  flyer.cruiseSpeed = flyer.flightBase.cruiseSpeed * settings.flightSpeed;
  flyer.maxSpeed = flyer.flightBase.maxSpeed * settings.flightSpeed;
  flyer.acceleration = flyer.flightBase.acceleration * settings.flightSpeed;
  flyer.beatHz = flyer.flightBase.beatHz * settings.wingBeat;
  flyer.vx *= ratio;
  flyer.vy *= ratio;
  if (Number.isFinite(flyer.airspeed)) flyer.airspeed *= ratio;
}
