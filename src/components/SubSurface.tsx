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
  return (
    <section className="glass-panel subsurface-panel" aria-labelledby="subsurface-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Sub-surface analysis</span>
          <h2 id="subsurface-title">Soil context</h2>
        </div>
      </div>
      <SoilMetric label="Phosphorus Level" note="No soil nutrient dataset is configured" />
      <SoilMetric label="Nitrogen Concentration" note="No soil nutrient dataset is configured" />
      <p className="panel-footnote">
        Values are intentionally blank. This prototype retrieves satellite reflectance and
        rainfall only; it does not estimate soil nutrients.
      </p>
    </section>
  );
}
