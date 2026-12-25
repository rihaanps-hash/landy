import { useLanguage } from '../lib/language';

export default function NdviLegend() {
  const { t: tr } = useLanguage();
  const stops = [0, 0.23, 0.46, 0.69, 0.92];
  return (
    <section className="glass-panel legend-panel" aria-labelledby="legend-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('greennessScale')}</span>
          <h2 id="legend-title">{tr('greenness')}</h2>
        </div>
        <span className="chip chip-high">{tr('high')}</span>
      </div>
      <div className="legend-gradient" role="img" aria-label={tr('greennessScale')} />
      <div className="legend-scale">
        {stops.map((stop) => <span key={stop}>{stop.toFixed(2)}</span>)}
      </div>
      <p className="panel-footnote">{tr('legendNote')}</p>
    </section>
  );
}
