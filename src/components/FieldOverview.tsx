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
  const temperature = analysis?.climate?.temperature_c ?? null;
  const humidity = analysis?.forecast?.current?.humidity_pct ?? null;
  const ph = analysis?.soil?.properties?.find((property) => property.name.toLowerCase().startsWith('ph'))?.value ?? null;
  return (
    <section className="glass-panel field-overview" aria-labelledby="field-overview-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Field overview</span>
          <h2 id="field-overview-title">Selected area</h2>
        </div>
        <span className="chip">{analysis ? (analysis.sample ? 'Sample' : 'Measured') : 'No analysis'}</span>
      </div>
      <div className="overview-grid">
        <Metric
          label="Relative Humidity"
          value={humidity === null ? '—' : formatNumber(humidity, 0)}
          unit="%"
          progress={humidity === null ? null : humidity / 100}
          unavailable={humidity === null ? 'No humidity context available' : undefined}
        />
        <Metric
          label="Surface Area"
          value={areaHa === null ? '—' : formatNumber(areaHa, 1)}
          unit="Ha"
          progress={areaShare}
          unavailable={areaHa === null ? 'Select an area' : undefined}
        />
        <Metric
          label="Avg Temperature"
          value={temperature === null ? '—' : formatNumber(temperature, 1)}
          unit="°C"
          progress={temperature === null ? null : (temperature + 10) / 60}
          unavailable={temperature === null ? 'No temperature context available' : undefined}
        />
        <Metric
          label="Acidity Index"
          value={ph === null ? '—' : formatNumber(ph, 1)}
          progress={ph === null ? null : ph / 14}
          unavailable={ph === null ? 'No soil pH context available' : undefined}
        />
      </div>
      <p className="panel-footnote">
        Surface area comes from the selected geometry. Temperature is ERA5-Land regional context,
        pH is modelled SoilGrids context, and humidity is a forecast — not parcel measurements.
      </p>
    </section>
  );
}
