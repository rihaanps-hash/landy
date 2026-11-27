import type { Analysis } from '../types';
import { formatDate, formatNumber } from './format';

function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function safeFilePart(value: string): string {
  return value.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'selected_area';
}

export function downloadDataTable(analysis: Analysis): void {
  const header = [
    'label',
    'year',
    'month',
    'current_period',
    'ndvi',
    'evi',
    'ndvi_same_month_baseline',
    'evi_same_month_baseline',
    'usable_sentinel_observations',
    'valid_fraction',
    'scene_cloudy_pixel_percentage',
    'chirps_rainfall_mm',
    'rainfall_same_month_baseline_mm',
    'partial_month',
  ];
  const rows = analysis.measured.records.map((row) =>
    [
      row.label,
      row.year,
      row.month,
      row.is_current ? 'yes' : 'no',
      row.ndvi,
      row.evi,
      row.ndvi_baseline,
      row.evi_baseline,
      row.observations,
      row.valid_fraction,
      row.cloudy_pixel_percentage,
      row.rainfall_mm,
      row.rainfall_mm_baseline,
      row.partial_month ? 'yes' : 'no',
    ]
      .map((value) => (value === null || value === undefined ? '' : String(value)))
      .join(','),
  );
  download(
    `${safeFilePart(analysis.area.name)}_data.csv`,
    [header.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8',
  );
}

export function downloadReport(analysis: Analysis): void {
  const lines: string[] = [
    'LANDY — short analysis report',
    'Experimental exploration only. This report cannot confirm land degradation.',
    '',
    `Area: ${analysis.area.name}`,
    `Approximate area: ${formatNumber(analysis.area.area_ha)} ha`,
    `Requested period: ${analysis.range.requested.start} to ${analysis.range.requested.end}`,
    `Effective period: ${analysis.range.effective.start} to ${analysis.range.effective.end}`,
    `Generated: ${analysis.generated_at || 'not recorded'}`,
    '',
    'Measured indicators',
    `- Clear Sentinel-2 observations: ${analysis.measured.clear_observation_count}`,
    `- Latest usable image: ${formatDate(analysis.measured.latest_observation?.date)}`,
    `- Scene cloudy-pixel percentage (latest image): ${formatNumber(
      analysis.measured.latest_observation?.cloudy_pixel_percentage,
      1,
    )}%`,
    `- Cloud mask: ${analysis.measured.data_quality.mask}`,
    `- Rainfall context: CHIRPS v3 (${analysis.measured.rainfall_band}), about 5.6 km regional context`,
    '',
    'Monthly values (NDVI / EVI / rainfall mm)',
    ...analysis.measured.records
      .filter((row) => row.is_current)
      .map(
        (row) =>
          `- ${row.label}: NDVI ${formatNumber(row.ndvi, 3)} / EVI ${formatNumber(
            row.evi,
            3,
          )} / rainfall ${formatNumber(row.rainfall_mm, 1)} mm / observations ${row.observations}`,
      ),
    '',
    'Experimental signal (unvalidated)',
    `- Level: ${analysis.experimental.label}`,
    `- Model: ${analysis.experimental.model}`,
    `- Model explanation: ${analysis.experimental.explanation}`,
    `- Validation: ${analysis.experimental.validation}`,
    '',
    'Plain-language summary',
    analysis.explanation,
    '',
    'Review reminder',
    analysis.human_review_note,
    '',
    'Notes',
    ...analysis.range.notes.map((note) => `- ${note}`),
    '',
    'Data sources',
    ...analysis.data_sources.map((source) => `- ${source.name}: ${source.url}`),
  ];
  download(
    `${safeFilePart(analysis.area.name)}_report.txt`,
    lines.join('\n'),
    'text/plain;charset=utf-8',
  );
}
