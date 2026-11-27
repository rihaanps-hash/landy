export type PolygonGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface EeStatus {
  configured: boolean;
  authenticated: boolean;
  project_set: boolean;
  project_id: string | null;
  credentials_file_present: boolean;
  message: string;
  setup_steps: string[];
  datasets?: string[];
}

export interface District {
  name: string;
  properties: Record<string, string>;
  geometry: unknown;
}

export interface Boundaries {
  state: { name: string; field: string; geometry: unknown };
  districts: District[];
  neighbours: unknown[];
  discovered: Record<string, string | null>;
  notes: string[];
  sources: { level1: string; level2: string };
}

export interface SelectedArea {
  name: string;
  geometry: PolygonGeometry;
  source: 'district' | 'state' | 'drawn' | 'search';
}

export interface MonthlyRecord {
  year: number;
  month: number;
  label: string;
  is_current: boolean;
  ndvi: number | null;
  evi: number | null;
  observations: number;
  valid_fraction: number | null;
  cloudy_pixel_percentage: number | null;
  rainfall_mm: number | null;
  rainfall_days: number;
  partial_month: boolean;
  ndvi_z: number | null;
  evi_z: number | null;
  rainfall_z: number | null;
  ndvi_baseline: number | null;
  evi_baseline: number | null;
  rainfall_mm_baseline?: number | null;
  trend_slope: number | null;
}

export interface MapLayer {
  url: string;
  attribution: string;
}

export interface DataSource {
  name: string;
  collection: string | null;
  url: string;
  detail: string;
}

export interface Analysis {
  area: {
    name: string;
    geometry: PolygonGeometry;
    area_ha: number;
    centroid: { lat: number; lon: number };
    sampling_scale_m: number;
  };
  range: {
    requested: { start: string; end: string };
    effective: { start: string; end: string };
    notes: string[];
  };
  map_layers: Record<string, MapLayer>;
  measured: {
    records: MonthlyRecord[];
    season_months: number[];
    clear_observation_count: number;
    latest_observation: {
      date: string;
      cloudy_pixel_percentage: number | null;
      valid_fraction: number | null;
    } | null;
    data_quality: {
      min_valid_fraction: number;
      mask: string;
      anomaly_baseline_note: string;
      layer_errors: Record<string, string>;
      image_label: string;
      usable_image_count: number;
    };
    rainfall_band: string;
    rainfall_available_bands: string[];
  };
  experimental: {
    label: string;
    level: 'low' | 'watch' | 'elevated' | 'insufficient';
    model: string;
    note: string;
    features: string[];
    historical_rows: number;
    current_rows: number;
    explanation: string;
    mean_anomaly_score?: number;
    thresholds?: { watch: number; elevated: number };
    threshold_note?: string;
    validation: string;
    evidence: { label: string; value: number | null; unit: string }[];
  };
  explanation: string;
  human_review_note: string;
  data_sources: DataSource[];
  generated_at: string | null;
}

export type SidebarView = 'dashboard' | 'layers' | 'analysis' | 'history' | 'settings';
export type LayerName = 'true_color' | 'ndvi' | 'evi' | 'anomaly';
