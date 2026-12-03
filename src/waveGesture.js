export const WAVE_WINDOW_MS = 1600;
const MIN_VIEWPORT_FRACTION = .6;
const MIN_SAMPLE_DISTANCE = 8;
const SWEEP_PAUSE_MS = 300;
const WAVE_REVERSAL_COS = -.6;
const SWEEP_CONTINUATION_COS = .6;

// Match the gesture backward from the current pointer position.
function findSweepStart(samples, end, minStroke, remaining, nextStroke, completedStroke) {
  let match = -1;
  let longest = 0;
  for (let start = remaining - 1; start < end; start++) {
    const x = samples[end].x - samples[start].x;
    const y = samples[end].y - samples[start].y;
    if (Math.abs(x) < minStroke.x && Math.abs(y) < minStroke.y) continue;
    const length = Math.hypot(x, y);
    if (length <= longest) continue;
    if (nextStroke) {
      const cosine = (x * nextStroke.x + y * nextStroke.y) / (length * nextStroke.length);
      if (cosine >= WAVE_REVERSAL_COS) continue;
    }
    if (completedStroke) {
      const cosine = (x * completedStroke.x + y * completedStroke.y) / (length * completedStroke.length);
      if (cosine >= SWEEP_CONTINUATION_COS) continue;
    }
    if (remaining > 1 && findSweepStart(samples, start, minStroke, remaining - 1, { x, y, length }) < 0) continue;
    if (nextStroke) return start;
    // Use the full final sweep so the gust begins at the turn.
    match = start;
    longest = length;
  }
  return match;
}

export function trackWave(trace, sample, viewport, count) {
  if (trace.id !== sample.id || !trace.samples) {
    trace.id = sample.id;
    trace.samples = [sample];
    trace.completedStroke = null;
    return null;
  }

  const last = trace.samples[trace.samples.length - 1];
  if (Math.hypot(sample.x - last.x, sample.y - last.y) < MIN_SAMPLE_DISTANCE) return null;
  // Continuing the same stroke counts once. A pause or a new direction starts another.
  if (trace.completedStroke && sample.time - last.time > SWEEP_PAUSE_MS) {
    trace.completedStroke = null;
    trace.samples = [last];
  }
  const samples = trace.samples.filter(point => sample.time - point.time < WAVE_WINDOW_MS);
  samples.push(sample);
  trace.samples = samples;

  const minStroke = { x: viewport.width * MIN_VIEWPORT_FRACTION, y: viewport.height * MIN_VIEWPORT_FRACTION };
  const start = findSweepStart(samples, samples.length - 1, minStroke, count, null, trace.completedStroke);
  if (start < 0) return null;
  const from = samples[start];
  const x = sample.x - from.x;
  const y = sample.y - from.y;
  trace.completedStroke = { x, y, length: Math.hypot(x, y) };
  trace.samples = [sample];
  return { from, to: sample };
}
