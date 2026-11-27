import type { DataSource } from '../types';

const DEFAULT_SOURCES: DataSource[] = [
  {
    name: 'Sentinel-2 L2A surface reflectance (harmonized)',
    collection: 'COPERNICUS/S2_SR_HARMONIZED',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_S2_SR_HARMONIZED',
    detail: 'Cloud-masked true colour, NDVI and EVI from 2017 onward.',
  },
  {
    name: 'CHIRPS v3 daily rainfall',
    collection: 'UCSB-CHC/CHIRPS/V3/DAILY_SAT',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/UCSB-CHC_CHIRPS_V3_DAILY_SAT',
    detail: 'About 5.6 km regional rainfall context, not a parcel measurement.',
  },
  {
    name: 'FAO GAUL 2025 level 1 boundaries',
    collection: 'FAO/GAUL_SIMPLIFIED_500m/2025/level1',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level1',
    detail: 'Simplified 500 m state outlines; not property boundaries.',
  },
  {
    name: 'FAO GAUL 2025 level 2 boundaries',
    collection: 'FAO/GAUL_SIMPLIFIED_500m/2025/level2',
    url: 'https://developers.google.com/earth-engine/datasets/catalog/FAO_GAUL_SIMPLIFIED_500m_2025_level2',
    detail: 'Simplified 500 m district outlines; not property boundaries.',
  },
  {
    name: 'UNCCD SDG 15.3.1 land-degradation guidance',
    collection: null,
    url: 'https://www.unccd.int/resources/unccd-library/good-practice-guidance-sustainable-development-goal-sdg-indicator-1531',
    detail: 'Methodological background. This prototype is not an SDG 15.3.1 assessment.',
  },
];

export default function DataSources({ sources }: { sources?: DataSource[] }) {
  const items = sources && sources.length ? sources : DEFAULT_SOURCES;
  return (
    <section className="glass-panel sources-panel" aria-labelledby="sources-title">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Data notes</span>
          <h2 id="sources-title">Sources & credits</h2>
        </div>
      </div>
      <ul className="source-list">
        {items.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
            {source.collection && <code>{source.collection}</code>}
            <p>{source.detail}</p>
          </li>
        ))}
      </ul>
      <p className="panel-footnote">
        Satellite imagery is the latest available clear observation, not real-time imagery.
        Clouds and satellite revisit timing can delay a usable image. FAO GAUL boundaries are
        simplified and are not property boundaries; a drawn area is only an area of interest.
      </p>
    </section>
  );
}
