import DataSources from './DataSources';
import type { EeStatus } from '../types';
import { useLanguage } from '../lib/language';
import type { FarmerText } from '../lib/i18n';

const STEPS: { title: FarmerText; text: FarmerText }[] = [
  { title: 'navParcels', text: 'step1Text' },
  { title: 'satellitePictures', text: 'step2Text' },
  { title: 'beforeAfter', text: 'step3Text' },
  { title: 'rain', text: 'step4Text' },
  { title: 'experimentalSignalTitle', text: 'step5Text' },
  { title: 'step6Title', text: 'step6Text' },
];

export default function Showcase({ status, onOpenDashboard }: { status: EeStatus | null; onOpenDashboard: () => void }) {
  const { t: tr } = useLanguage();
  return (
    <div className="showcase">
      <section className="showcase-hero glass-panel">
        <span className="eyebrow">{tr('aboutEyebrow')}</span>
        <h1>LANDY</h1>
        <p className="showcase-lede">{tr('aboutLede')}</p>
        <p className="showcase-warning">{tr('aboutWarning')}</p>
        <div className="showcase-actions">
          <button type="button" className="primary-button" onClick={onOpenDashboard}>
            {tr('openMapButton')}
          </button>
          <span className="muted">
            {status?.configured ? tr('serverConnected') : tr('sampleBannerDetail')}
          </span>
        </div>
      </section>

      <section className="glass-panel" aria-labelledby="workflow-title">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">{tr('howItWorksTitle')}</span>
            <h2 id="workflow-title">{tr('howItWorksTitle')}</h2>
          </div>
        </div>
        <p className="cycle-line">{tr('cycleLine')}</p>
        <ol className="workflow-cycle">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span className="step-number">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{tr(step.title)}</h3>
                <p>{tr(step.text)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="panel-footnote">{tr('cycleFootnote')}</p>
      </section>

      <section className="showcase-grid">
        <div className="glass-panel">
          <div className="panel-heading"><div><span className="eyebrow">{tr('limitsTitle')}</span><h2>{tr('limitsHeading')}</h2></div></div>
          <ul className="plain-list">
            <li>{tr('limit1')}</li>
            <li>{tr('limit2')}</li>
            <li>{tr('limit3')}</li>
            <li>{tr('limit4')}</li>
          </ul>
        </div>
        <DataSources />
      </section>
    </div>
  );
}
