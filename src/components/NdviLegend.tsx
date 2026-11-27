export default function NdviLegend() {
  const stops = [0, 0.23, 0.46, 0.69, 0.92];
  return (
    <section className="glass-panel legend-panel" aria-labelledby="legend-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">NDVI legend</span>
          <h2 id="legend-title">Vegetation index scale</h2>
        </div>
        <span className="chip chip-high">HIGH</span>
      </div>
      <div className="legend-gradient" role="img" aria-label="NDVI colour scale from 0 to 0.92, high values at the green end" />
      <div className="legend-scale">
        {stops.map((stop) => <span key={stop}>{stop.toFixed(2)}</span>)}
      </div>
      <p className="panel-footnote">Derived index scale for exploration. Not a crop health diagnosis.</p>
    </section>
  );
}
