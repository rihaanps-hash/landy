import type { Analysis, SelectedArea } from '../types';
import { formatNumber } from '../lib/format';
import { approximateAreaHa } from '../lib/geo';

interface Props {
  analysis: Analysis | null;
  selectedArea: SelectedArea | null;
  areaShare: number | null;
}

interface MetricProps {
  label: string;
  value: string;
  unit?: string;
  progress?: number | null;
  unavailable?: string;
}

function Metric({ label, value, unit, progress, unavailable }: MetricProps) {
  const width = progress === null || progress === undefined ? 0 : Math.max(0, Math.min(100, progress * 100));
  return (
    <div className={`metric-box ${unavailable ? 'is-unavailable' : ''}`} tabIndex={0}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">
        {value} {unit && <small>{unit}</small>}
      </span>
      <div
        className={`meter ${unavailable ? 'meter-empty' : ''}`}
        role="progressbar"
        aria-label={label}
        aria-valuenow={unavailable || progress === null || progress === undefined ? undefined : Math.round(width)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${width}%` }} />
      </div>
      {unavailable && <span className="metric-note">{unavailable}</span>}
    </div>
  );
}

export default function FieldOverview({ analysis, selectedArea, areaShare }: Props) {
  const areaHa = analysis?.area.area_ha ?? (selectedArea ? approximateAreaHa(selectedArea.geometry) : null);
  return (
    <section className="glass-panel field-overview" aria-labelledby="field-overview-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Field overview</span>
          <h2 id="field-overview-title">Selected area</h2>
        </div>
        <span className="chip">{analysis ? 'Measured' : 'No analysis'}</span>
      </div>
      <div className="overview-grid">
        <Metric label="Relative Humidity" value="—" unit="%" unavailable="No humidity dataset configured" />
        <Metric
          label="Surface Area"
          value={areaHa === null ? '—' : formatNumber(areaHa, 1)}
          unit="Ha"
          progress={areaShare}
          unavailable={areaShare === null ? 'Select an area' : undefined}
        />
        <Metric label="Avg Temperature" value="—" unit="°C" unavailable="No temperature dataset configured" />
        <Metric label="Acidity Index" value="—" unavailable="No soil pH dataset configured" />
      </div>
      <p className="panel-footnote">
        Only surface area is derived from the selected geometry. Other values are not retrieved
        by this prototype and are never estimated.
      </p>
    </section>
  );
}
