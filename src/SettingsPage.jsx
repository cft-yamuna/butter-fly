import { useEffect, useRef } from 'react';
import { DEFAULT_SETTINGS } from './settings.js';

function RangeControl({ id, label, description, value, min, max, step, display, disabled, onChange }) {
  const progress = `${(value - min) / (max - min) * 100}%`;
  return <div className="settings-control">
    <div className="settings-control-heading">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{display}</output>
    </div>
    <p id={`${id}-description`}>{description}</p>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      style={{ '--range-progress': progress }} aria-describedby={`${id}-description`}
      onChange={event => onChange(Number(event.target.value))} />
    <div className="settings-range-ends"><span>{min === 30 ? '30 sec' : 'Less'}</span><span>{max === 300 ? '5 min' : 'More'}</span></div>
  </div>;
}

function idleLabel(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes ? `${minutes}m${remainder ? ` ${remainder}s` : ''}` : `${seconds}s`;
}

export default function SettingsPage({ settings, saved, onChange, onClose }) {
  const closeButton = useRef(null);
  useEffect(() => closeButton.current?.focus(), []);
  const change = (key, value) => onChange({ ...settings, [key]: value });
  return <section className="settings-page" role="dialog" aria-modal="true" aria-label="Installation settings">
    <div className="settings-shell">
      <header className="settings-header">
        <div className="settings-brand"><span className="settings-brand-mark">✳</span><span>BUTTERFLY GARDEN <span className="settings-brand-divider">/</span> INSTALLATION SETTINGS</span></div>
        <button className="settings-close" ref={closeButton} type="button" onClick={onClose} aria-label="Close settings"><span aria-hidden="true">×</span> Close settings</button>
      </header>
      <div className="settings-body">
        <aside className="settings-intro">
          <div>
            <p className="settings-eyebrow">THE GARDEN, YOUR WAY <span>01 / 02</span></p>
            <h1>Shape the<br /><em>garden.</em></h1>
            <p className="settings-intro-copy">Tune how the butterflies move, respond, and appear on screen. Changes are ready when you return to the installation.</p>
          </div>
          <div className="settings-specimen" aria-hidden="true">
            <span className="settings-specimen-index">FIG. 01 <span>—</span> RECLAIMED MATERIALS</span>
            <img src="/assets/butterflies/yw-rubi.webp" alt="" />
            <span className="settings-specimen-caption">A little movement changes everything.</span>
          </div>
        </aside>
        <div className="settings-sections">
          <section className="settings-group" aria-labelledby="motion-heading">
            <div className="settings-group-title"><span>01</span><div><h2 id="motion-heading">Movement & interaction</h2><p>Set the pace and response of the living scene.</p></div></div>
            <div className="settings-controls-grid">
              <fieldset className="settings-mode-control" aria-describedby="ambient-motion-description">
                <legend>Ambient motion</legend>
                <p id="ambient-motion-description">Choose how butterflies move in the garden before you explore.</p>
                <div className="settings-mode-options">
                  <label className={settings.ambientMotion === 'free-flight' ? 'selected' : ''}>
                    <input type="radio" name="ambient-motion" value="free-flight" checked={settings.ambientMotion === 'free-flight'} onChange={() => change('ambientMotion', 'free-flight')} />
                    <strong>Free flight</strong><span>Drift, glide, and rest independently.</span>
                  </label>
                  <label className={settings.ambientMotion === 'monarch-clusters' ? 'selected' : ''}>
                    <input type="radio" name="ambient-motion" value="monarch-clusters" checked={settings.ambientMotion === 'monarch-clusters'} onChange={() => change('ambientMotion', 'monarch-clusters')} />
                    <strong>Monarch clusters</strong><span>Rest with gently moving wings, then take off in a ripple.</span>
                  </label>
                </div>
              </fieldset>
              <RangeControl id="flight-speed" label="Flight speed" description="How quickly butterflies travel across the screen." value={settings.flightSpeed} min={.5} max={1.5} step={.1} display={`${settings.flightSpeed.toFixed(1)}×`} onChange={value => change('flightSpeed', value)} />
              <RangeControl id="wing-beat" label="Wing beat" description="The tempo of their wing animation." value={settings.wingBeat} min={.5} max={1.5} step={.1} display={`${settings.wingBeat.toFixed(1)}×`} onChange={value => change('wingBeat', value)} />
              <fieldset className="settings-mode-control" aria-describedby="hand-response-description">
                <legend>Hand response</legend>
                <p id="hand-response-description">Choose how flying butterflies react to hand movement.</p>
                <div className="settings-mode-options">
                  <label className={settings.handMode === 'wind' ? 'selected' : ''}>
                    <input type="radio" name="hand-mode" value="wind" checked={settings.handMode === 'wind'} onChange={() => change('handMode', 'wind')} />
                    <strong>Wind</strong><span>Resist the gust, then drift with it.</span>
                  </label>
                  <label className={settings.handMode === 'repel' ? 'selected' : ''}>
                    <input type="radio" name="hand-mode" value="repel" checked={settings.handMode === 'repel'} onChange={() => change('handMode', 'repel')} />
                    <strong>Repel</strong><span>Move away from the hand.</span>
                  </label>
                </div>
              </fieldset>
              <RangeControl id="gust-strength" label="Hand effect strength" description={settings.handMode === 'repel' ? 'How strongly butterflies move away from the hand.' : 'How strongly a hand movement carries nearby butterflies.'} value={settings.gustStrength} min={.5} max={1.5} step={.1} display={`${settings.gustStrength.toFixed(1)}×`} onChange={value => change('gustStrength', value)} />
              <div className="settings-control settings-toggle-control">
                <div className="settings-control-heading"><label htmlFor="reduce-motion">Reduce motion</label><input id="reduce-motion" type="checkbox" checked={settings.reducedMotion} onChange={event => change('reducedMotion', event.target.checked)} /></div>
                <p>Hold the butterflies still and minimize transitions. The device’s reduced motion preference is also respected.</p>
              </div>
              <fieldset className="settings-mode-control" aria-describedby="wave-sweeps-description">
                <legend>Wave to Play trigger</legend>
                <p id="wave-sweeps-description">Choose how many wide, alternating sweeps start discovery. Sweep across at least 60% of the screen. One wide sweep reveals each next fact.</p>
                <div className="settings-mode-options">
                  {[2, 3].map(count => <label key={count} className={settings.waveSweeps === count ? 'selected' : ''}>
                    <input type="radio" name="wave-sweeps" value={count} checked={settings.waveSweeps === count} onChange={() => change('waveSweeps', count)} />
                    <strong>{count} sweeps</strong><span>{count === 2 ? 'There and back.' : 'There, back, and there again.'}</span>
                  </label>)}
                </div>
              </fieldset>
              <fieldset className="settings-mode-control" aria-describedby="aligned-breathing-description">
                <legend>Aligned breathing</legend>
                <p id="aligned-breathing-description">Choose which butterflies gently move their wings when aligned. Some animates about half.</p>
                <div className="settings-mode-options settings-breathing-options">
                  {['All', 'Some', 'None'].map(label => {
                    const mode = label.toLowerCase();
                    return <label key={mode} className={settings.alignedBreathing === mode ? 'selected' : ''}>
                      <input type="radio" name="aligned-breathing" value={mode} checked={settings.alignedBreathing === mode} onChange={() => change('alignedBreathing', mode)} />
                      <strong>{label}</strong>
                    </label>;
                  })}
                </div>
              </fieldset>
              <RangeControl id="breathing-speed" label="Breathing speed" description="How quickly aligned butterflies open and close their wings." value={settings.breathingSpeed} min={.5} max={1.5} step={.1} display={`${settings.breathingSpeed.toFixed(1)}×`} disabled={settings.alignedBreathing === 'none'} onChange={value => change('breathingSpeed', value)} />
            </div>
          </section>
          <section className="settings-group" aria-labelledby="display-heading">
            <div className="settings-group-title"><span>02</span><div><h2 id="display-heading">Display & timing</h2><p>Adapt the garden to its surroundings.</p></div></div>
            <div className="settings-controls-grid">
              <RangeControl id="brightness" label="Scene brightness" description="Lighten or dim the butterflies across the installation." value={settings.brightness} min={.6} max={1.2} step={.05} display={`${Math.round(settings.brightness * 100)}%`} onChange={value => change('brightness', value)} />
              <RangeControl id="idle-time" label="Return to garden" description="Time without interaction before the installation returns to the flying scene." value={settings.idleSeconds} min={30} max={300} step={15} display={idleLabel(settings.idleSeconds)} onChange={value => change('idleSeconds', value)} />
            </div>
          </section>
        </div>
      </div>
      <footer className="settings-footer">
        <p role="status">{saved ? 'Saved automatically on this device.' : 'Changes apply for this session. This device could not save them.'}</p>
        <button type="button" onClick={() => onChange({ ...DEFAULT_SETTINGS })}>Reset to defaults <span aria-hidden="true">↗</span></button>
      </footer>
    </div>
  </section>;
}
