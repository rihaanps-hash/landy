import { useLanguage } from '../lib/language';

function SoilMetric({ label, note }: { label: string; note: string }) {
  return (
    <div className="soil-metric">
      <div className="soil-metric-head">
        <span>{label}</span>
        <span className="muted">—</span>
      </div>
      <div className="meter meter-empty" aria-hidden="true">
        <span style={{ width: '0%' }} />
      </div>
      <span className="metric-note">{note}</span>
    </div>
  );
}

export default function SubSurface() {
  const { t: tr } = useLanguage();
  return (
    <section className="glass-panel subsurface-panel" aria-labelledby="subsurface-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('soilNutrientsTitle')}</span>
          <h2 id="subsurface-title">{tr('soilCard')}</h2>
        </div>
      </div>
      <SoilMetric label={tr('phosphorus')} note={tr('noNutrientDataset')} />
      <SoilMetric label={tr('nitrogen')} note={tr('noNutrientDataset')} />
      <p className="panel-footnote">{tr('soilBlankNote')}</p>
    </section>
  );
}
