import type { Analysis, SelectedArea } from '../types';
import { formatLocalNumber } from '../lib/i18n';
import { useLanguage } from '../lib/language';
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
  const { language, t: tr } = useLanguage();
  const areaHa = analysis?.area.area_ha ?? (selectedArea ? approximateAreaHa(selectedArea.geometry) : null);
  const temperature = analysis?.climate?.temperature_c ?? null;
  const humidity = analysis?.forecast?.current?.humidity_pct ?? null;
  const ph = analysis?.soil?.properties?.find((property) => property.name.toLowerCase().startsWith('ph'))?.value ?? null;
  const num = (value: number, digits: number) => formatLocalNumber(language, value, digits);
  return (
    <section className="glass-panel field-overview" aria-labelledby="field-overview-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('fieldOverview')}</span>
          <h2 id="field-overview-title">{tr('selectedArea')}</h2>
        </div>
        <span className="chip">{analysis ? (analysis.sample ? tr('chipSample') : tr('chipMeasured')) : tr('chipNotChecked')}</span>
      </div>
      <div className="overview-grid">
        <Metric
          label={tr('humidityShort')}
          value={humidity === null ? '—' : num(humidity, 0)}
          unit="%"
          progress={humidity === null ? null : humidity / 100}
          unavailable={humidity === null ? tr('noHumidityContext') : undefined}
        />
        <Metric
          label={tr('area')}
          value={areaHa === null ? '—' : num(areaHa, 1)}
          unit={tr('areaUnitShort')}
          progress={areaShare}
          unavailable={areaHa === null ? tr('chooseFirst') : undefined}
        />
        <Metric
          label={tr('temperatureShort')}
          value={temperature === null ? '—' : num(temperature, 1)}
          unit="°C"
          progress={temperature === null ? null : (temperature + 10) / 60}
          unavailable={temperature === null ? tr('noTemperatureContext') : undefined}
        />
        <Metric
          label={tr('soilAcidity')}
          value={ph === null ? '—' : num(ph, 1)}
          progress={ph === null ? null : ph / 14}
          unavailable={ph === null ? tr('noSoilPhContext') : undefined}
        />
      </div>
      <p className="panel-footnote">{tr('areaFootnote')}</p>
    </section>
  );
}
