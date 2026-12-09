import { useState } from 'react';
import type { Analysis, SelectedArea } from '../types';
import { formatDate, formatNumber, signalClass } from '../lib/format';
import { tileThumbnail } from '../lib/geo';
import { AlertIcon, CloseIcon, MaximizeIcon } from './Icons';

interface Props {
  selectedArea: SelectedArea | null;
  analysis: Analysis | null;
}

export default function AreaFocus({ selectedArea, analysis }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [lat, lon] = analysis
    ? [analysis.area.centroid.lat, analysis.area.centroid.lon]
    : selectedArea
      ? (() => {
          const ring =
            selectedArea.geometry.type === 'MultiPolygon'
              ? selectedArea.geometry.coordinates[0][0]
              : selectedArea.geometry.coordinates[0];
          const n = ring.length - 1 || 1;
          return [
            ring.reduce((sum, point) => sum + point[1], 0) / n,
            ring.reduce((sum, point) => sum + point[0], 0) / n,
          ];
        })()
      : [17.385, 78.4867];

  const thumbnailUrl = analysis?.map_layers.true_color?.url
    ? tileThumbnail(analysis.map_layers.true_color.url, lat, lon, 10)
    : null;

  const image = thumbnailUrl && !imageFailed ? (
    <img
      src={thumbnailUrl}
      alt={`Latest available Sentinel-2 true-colour tile near ${selectedArea?.name || 'the selected area'}`}
      onError={() => setImageFailed(true)}
    />
  ) : (
    <div className="thumbnail-empty">
      {analysis ? 'No imagery tile is available for this result' : 'No imagery yet — run an analysis'}
    </div>
  );

  return (
    <>
      <section className="glass-panel focus-panel" aria-labelledby="focus-title">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Area focus</span>
            <h2 id="focus-title">{selectedArea?.name || 'No area selected'}</h2>
          </div>
          <span className={`chip ${signalClass(analysis?.experimental.level)}`}>
            {analysis?.experimental.label || 'No signal'}
          </span>
        </div>

        <dl className="focus-facts">
          <div><dt>Planting date</dt><dd>Not supplied</dd></div>
          <div><dt>Crop health status</dt><dd>Not measured</dd></div>
          <div><dt>Latest image</dt><dd>{formatDate(analysis?.measured.latest_observation?.date)}</dd></div>
        </dl>

        <div className="thumbnail-wrap">
          {image}
          <button
            type="button"
            className="thumbnail-maximize"
            aria-label="Maximize satellite thumbnail"
            onClick={() => setExpanded(true)}
            disabled={!thumbnailUrl || imageFailed}
          >
            <MaximizeIcon width={16} height={16} />
          </button>
          <span className="thumbnail-caption">
            {analysis?.measured.data_quality.image_label || 'Latest available observation'}
          </span>
        </div>

        <div className="alert-box" role="note">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>{analysis ? (analysis.sample ? 'Sample context' : 'Measured context') : 'Analysis needed'}</strong>
            <p>
              {analysis
                ? analysis.explanation.slice(0, 260) + (analysis.explanation.length > 260 ? '…' : '')
                : 'Select an area and run an analysis. No agronomy insight is shown without live data.'}
            </p>
          </div>
        </div>
        <p className="panel-footnote">
          Area {analysis ? `${formatNumber(analysis.area.area_ha, 1)} ha` : 'not calculated'} ·
          Drawn areas are areas of interest, not official land records.
        </p>
      </section>

      {expanded && thumbnailUrl && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Satellite thumbnail">
          <div className="modal-card">
            <div className="modal-head">
              <strong>Latest available observation · {formatDate(analysis?.measured.latest_observation?.date)}</strong>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setExpanded(false)}>
                <CloseIcon />
              </button>
            </div>
            <img src={thumbnailUrl} alt="Enlarged Sentinel-2 true-colour tile" />
            <p>Sentinel-2 L2A via Google Earth Engine · not real-time imagery.</p>
          </div>
        </div>
      )}
    </>
  );
}
