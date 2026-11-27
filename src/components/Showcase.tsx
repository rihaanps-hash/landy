import DataSources from './DataSources';
import type { EeStatus } from '../types';

const STEPS = [
  { n: 1, title: 'Select an area', text: 'Choose a Telangana district or draw an area of interest on the map.' },
  { n: 2, title: 'Retrieve observations', text: 'Request real Sentinel-2 level-2A surface reflectance scenes from Earth Engine.' },
  { n: 3, title: 'Filter & compare season', text: 'Mask clouds and shadows, then compare the same calendar months across years.' },
  { n: 4, title: 'Review rainfall', text: 'Add CHIRPS monthly rainfall as regional context for the same period.' },
  { n: 5, title: 'Experimental anomaly', text: 'Score unusual vegetation and rainfall patterns with an unvalidated Isolation Forest.' },
  { n: 6, title: 'Human review', text: 'A person checks the land with local knowledge before any decision.' },
];

export default function Showcase({ status, onOpenDashboard }: { status: EeStatus | null; onOpenDashboard: () => void }) {
  return (
    <div className="showcase">
      <section className="showcase-hero glass-panel">
        <span className="eyebrow">LANDY · early-warning prototype</span>
        <h1>LANDY</h1>
        <p className="showcase-lede">
          A local exploration tool for viewing live satellite evidence over Telangana. It combines
          real satellite observations and regional rainfall into measured trends and one clearly
          separated experimental anomaly signal.
        </p>
        <p className="showcase-warning">
          This prototype cannot confirm land degradation. It is for exploration and learning only;
          field checks and local knowledge are required before decisions.
        </p>
        <div className="showcase-actions">
          <button type="button" className="primary-button" onClick={onOpenDashboard}>
            Open dashboard
          </button>
          <span className="muted">
            {status?.configured
              ? 'Earth Engine connected locally'
              : 'Earth Engine setup required — see README.md'}
          </span>
        </div>
      </section>

      <section className="glass-panel" aria-labelledby="workflow-title">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Monitoring process</span>
            <h2 id="workflow-title">A cycle from observation to human review</h2>
          </div>
        </div>
        <p className="cycle-line">
          Select an area → retrieve observations → filter clouds &amp; compare the same season →
          review rainfall → calculate an experimental anomaly → prompt a human review → repeat
        </p>
        <ol className="workflow-cycle">
          {STEPS.map((step) => (
            <li key={step.n}>
              <span className="step-number">{String(step.n).padStart(2, '0')}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="panel-footnote">
          The cycle returns to area selection: a field check may lead to a closer look or a new
          area of interest. Camera, video and upload features are not part of this prototype.
        </p>
      </section>

      <section className="showcase-grid">
        <div className="glass-panel">
          <div className="panel-heading"><div><span className="eyebrow">Limits</span><h2>What the signal is not</h2></div></div>
          <ul className="plain-list">
            <li>Not a confirmed degraded / not-degraded diagnosis.</li>
            <li>Not a probability, accuracy score or validated model for Telangana.</li>
            <li>Not a parcel-level rainfall or soil measurement.</li>
            <li>Not real-time imagery — only the latest usable clear observation.</li>
          </ul>
        </div>
        <DataSources />
      </section>
    </div>
  );
}
