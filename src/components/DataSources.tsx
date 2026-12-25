import type { DataSource } from '../types';
import type { FarmerText } from '../lib/i18n';
import { useLanguage } from '../lib/language';

const DEFAULT_SOURCES: {
  name: FarmerText;
  collection: string | null;
  url: string;
  detail: FarmerText;
}[] = [
  {
    name: 'sourceSentinelName',
    collection: 'COPERNICUS/S2_SR_HARMONIZED',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED',
    detail: 'sourceSentinelDetail',
  },
  {
    name: 'sourceChirpsName',
    collection: 'UCSB-CHC/CHIRPS/V3/DAILY_SAT',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT',
    detail: 'sourceChirpsDetail',
  },
  {
    name: 'sourceGaul1Name',
    collection: 'FAO/GAUL_SIMPLIFIED_500m/2025/level1',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1',
    detail: 'sourceGaul1Detail',
  },
  {
    name: 'sourceGaul2Name',
    collection: 'FAO/GAUL_SIMPLIFIED_500m/2025/level2',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2',
    detail: 'sourceGaul2Detail',
  },
  {
    name: 'sourceUnccdName',
    collection: null,
    url: 'https://www.unccd.int/resources/unccd-library/good-practice-guidance-sustainable-development-goal-sdg-indicator-1531',
    detail: 'sourceUnccdDetail',
  },
];

export default function DataSources({ sources }: { sources?: DataSource[] }) {
  const { t: tr } = useLanguage();
  const items = sources && sources.length ? sources : null;
  return (
    <section className="glass-panel sources-panel" aria-labelledby="sources-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{tr('dataNotes')}</span>
          <h2 id="sources-title">{tr('sourcesCredits')}</h2>
        </div>
      </div>
      <ul className="source-list">
        {items
          ? items.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
                {source.collection && <code>{source.collection}</code>}
                <p>{source.detail}</p>
              </li>
            ))
          : DEFAULT_SOURCES.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer">{tr(source.name)}</a>
                {source.collection && <code>{source.collection}</code>}
                <p>{tr(source.detail)}</p>
              </li>
            ))}
      </ul>
      <p className="panel-footnote">{tr('dataSourcesFootnote')}</p>
    </section>
  );
}
