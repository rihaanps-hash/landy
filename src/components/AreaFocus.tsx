import { useState } from 'react';
import type { Analysis, SelectedArea } from '../types';
import { formatLocalDate, formatLocalNumber } from '../lib/i18n';
import { signalClass } from '../lib/format';
import { tileThumbnail } from '../lib/geo';
import { useLanguage } from '../lib/language';
import { AlertIcon, CloseIcon, MaximizeIcon } from './Icons';

interface Props {
  selectedArea: SelectedArea | null;
  analysis: Analysis | null;
}

export default function AreaFocus({ selectedArea, analysis }: Props) {
  const { language, t: tr } = useLanguage();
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
      alt={`${tr('latestClearPicture')} · ${selectedArea?.name || tr('selectedArea')}`}
      onError={() => setImageFailed(true)}
    />
  ) : (
    <div className="thumbnail-empty">
      {analysis ? tr('noTileAvailable') : tr('noTileRunCheck')}
    </div>
  );

  const latestDate = formatLocalDate(analysis?.measured.latest_observation?.date, language);

  return (
    <>
      <section className="glass-panel focus-panel" aria-labelledby="focus-title">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">{tr('areaFocusTitle')}</span>
            <h2 id="focus-title">{selectedArea?.name || tr('noAreaSelected')}</h2>
          </div>
          <span className={`chip ${signalClass(analysis?.experimental.level)}`}>
            {analysis?.experimental.label || tr('noSignal')}
          </span>
        </div>

        <dl className="focus-facts">
          <div><dt>{tr('plantingDate')}</dt><dd>{tr('notSupplied')}</dd></div>
          <div><dt>{tr('cropHealth')}</dt><dd>{tr('notMeasured')}</dd></div>
          <div><dt>{tr('latestClearPicture')}</dt><dd>{latestDate}</dd></div>
        </dl>

        <div className="thumbnail-wrap">
          {image}
          <button
            type="button"
            className="thumbnail-maximize"
            aria-label={tr('enlargePicture')}
            onClick={() => setExpanded(true)}
            disabled={!thumbnailUrl || imageFailed}
          >
            <MaximizeIcon width={16} height={16} />
          </button>
          <span className="thumbnail-caption">
            {analysis?.measured.data_quality.image_label || tr('latestClearPicture')}
          </span>
        </div>

        <div className="alert-box" role="note">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>{analysis ? (analysis.sample ? tr('sampleContext') : tr('measuredContext')) : tr('analysisNeeded')}</strong>
            <p>
              {analysis
                ? tr('signalOnly')
                : tr('needAreaAndCheck')}
            </p>
          </div>
        </div>
        <p className="panel-footnote">
          {tr('area')} {analysis ? `${formatLocalNumber(language, analysis.area.area_ha, 1)} ${tr('areaUnitShort')}` : tr('dateUnavailable')} ·
          {tr('areaOfInterestNote')}
        </p>
      </section>

      {expanded && thumbnailUrl && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={tr('enlargedPicture')}>
          <div className="modal-card">
            <div className="modal-head">
              <strong>{tr('enlargedPicture')} · {latestDate}</strong>
              <button type="button" className="icon-button" aria-label={tr('close')} onClick={() => setExpanded(false)}>
                <CloseIcon />
              </button>
            </div>
            <img src={thumbnailUrl} alt={tr('enlargedPicture')} />
            <p>{tr('notRealTime')}</p>
          </div>
        </div>
      )}
    </>
  );
}
