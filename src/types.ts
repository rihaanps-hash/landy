export type PolygonGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface EeStatus {
  configured: boolean;
  authenticated: boolean;
  project_set: boolean;
  project_id: string | null;
  credentials_file_present: boolean;
  service_account_configured?: boolean;
  message: string;
  setup_steps: string[];
  datasets?: string[];
  mode?: 'live' | 'sample';
  sample_data?: boolean;
  storage?: string;
  auth?: 'supabase' | 'local';
  auth_required?: boolean;
  supabase_url?: string;
  supabase_anon_key?: string;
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
  source: 'district' | 'state' | 'drawn' | 'search' | 'parcel';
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
  category?: string;
  optional?: boolean;
}

export interface Confidence {
  label: 'none' | 'low' | 'medium' | 'high';
  score: number;
  basis: string;
}

export interface ImageryObservation {
  date: string;
  cloudy_pixel_percentage: number | null;
  valid_fraction: number | null;
}

export interface ImagerySection {
  available: boolean;
  latest_date: string | null;
  latest_valid_fraction?: number | null;
  cloud_percentage?: number | null;
  usable_image_count?: number;
  observation_dates?: string[];
  observations?: ImageryObservation[];
  gaps?: { month: string; reason: string }[];
  confidence?: Confidence;
  layers?: Record<string, MapLayer>;
  image_label?: string;
  mask?: string;
  is_new_since?: boolean;
  previous_image_date?: string | null;
  note?: string;
}

export interface ComparisonSection {
  available: boolean;
  before_date: string | null;
  after_date: string | null;
  before_layer: string | null;
  after_layer: string | null;
  before_thumbnail?: string | null;
  after_thumbnail?: string | null;
  before_observations?: number;
  after_observations?: number;
  before_period?: { start: string; end: string };
  after_period?: { start: string; end: string };
  note?: string;
}

export interface LandcoverChange {
  class_name: string;
  from_fraction: number;
  to_fraction: number;
  delta: number;
  area_ha: number;
}

export interface LandcoverSection {
  available: boolean;
  sample?: boolean;
  classes?: { code: number; name: string; fraction: number; area_ha: number; probability_mean: number | null }[];
  change?: LandcoverChange[];
  period?: string;
  note?: string;
}

export interface ClimateSection {
  available: boolean;
  sample?: boolean;
  temperature_c?: number | null;
  soil_moisture?: number | null;
  days?: number;
  note?: string;
}

export interface ForestSection {
  available: boolean;
  sample?: boolean;
  treecover_2000_fraction?: number | null;
  loss_area_ha?: number | null;
  gain_area_ha?: number | null;
  loss_events?: { year: number; area_ha: number }[];
  note?: string;
}

export interface FireSection {
  available: boolean;
  sample?: boolean;
  count?: number;
  latest_date?: string | null;
  confidence?: number | null;
  buffer_km?: number;
  note?: string;
}

export interface SoilProperty {
  name: string;
  value: number;
  unit: string;
  raw?: number;
}

export interface SoilSection {
  available: boolean;
  sample?: boolean;
  source?: string;
  properties?: SoilProperty[];
  note?: string;
}

export interface TerrainSection {
  available: boolean;
  sample?: boolean;
  elevation_m?: number | null;
  slope_deg?: number | null;
  note?: string;
}

export interface ForecastSection {
  available: boolean;
  sample?: boolean;
  source?: string;
  attribution?: string;
  current?: {
    temperature_c: number | null;
    humidity_pct: number | null;
    wind_kmh: number | null;
    uv_index: number | null;
    precipitation_mm: number | null;
  };
  daily?: { date: string; tmax: number | null; tmin: number | null; rain_mm: number | null }[];
  note?: string;
}

export interface AlertsSection {
  available: boolean;
  sample?: boolean;
  configured?: boolean;
  source?: string;
  count?: number;
  items?: { date: string; type: string; area_ha: number; confidence: string; note: string }[];
  note?: string;
}

export interface NewImagerySection {
  is_new: boolean;
  previous_image_date: string | null;
  latest_date: string | null;
  checked_at?: string;
  note: string;
  sample?: boolean;
}

export interface RainfallSection {
  available: boolean;
  sample?: boolean;
  band?: string;
  latest_month?: string | null;
  monthly?: { label: string; mm: number }[];
  note?: string;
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
  mode?: 'live' | 'sample';
  sample?: boolean;
  sample_notice?: string | null;
  parcel_id?: string | null;
  imagery?: ImagerySection;
  comparison?: ComparisonSection;
  landcover?: LandcoverSection;
  rainfall?: RainfallSection;
  climate?: ClimateSection;
  forest?: ForestSection;
  fire?: FireSection;
  soil?: SoilSection;
  terrain?: TerrainSection;
  forecast?: ForecastSection;
  alerts?: AlertsSection;
  confidence?: Confidence;
  new_imagery?: NewImagerySection;
  parcel?: Parcel;
}

export interface Parcel {
  id: string;
  name: string;
  geometry: PolygonGeometry;
  area_ha: number;
  centroid: { lat: number | null; lon: number | null };
  notes: string;
  source: string;
  last_image_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotebookEntry {
  id: string;
  parcel_id: string;
  entry_date: string;
  kind: string;
  note: string;
  alert_ref: string | null;
  created_at: string;
}

export interface PhotoRecord {
  id: string;
  parcel_id: string;
  entry_id: string | null;
  kind: string;
  filename: string;
  original_name: string | null;
  mime: string;
  caption: string;
  taken_date: string | null;
  created_at: string;
  url: string;
}

export interface SoilEntry {
  id: string;
  parcel_id: string;
  source: string;
  entry_date: string | null;
  values: Record<string, unknown>;
  notes: string;
  created_at: string;
}

export interface RestorationEntry {
  id: string;
  action_id: string;
  entry_date: string;
  note: string;
  photo_id: string | null;
  created_at: string;
}

export interface RestorationAction {
  id: string;
  parcel_id: string;
  title: string;
  action_type: string;
  start_date: string;
  target: string;
  notes: string;
  status: string;
  created_at: string;
  entries: RestorationEntry[];
}

export interface ReportPayload {
  title: string;
  created_at: string;
  mode: 'live' | 'sample';
  sample: boolean;
  parcel: {
    id: string;
    name: string;
    geometry: PolygonGeometry;
    area_ha: number;
    centroid: { lat: number | null; lon: number | null };
    notes: string;
  };
  observation: {
    latest_image_date: string | null;
    period: { start: string; end: string } | null;
    confidence: Confidence | Record<string, never>;
    observation_dates: string[];
    cloud_percentage: number | null;
    gaps: { month: string; reason: string }[];
  };
  before_after: ComparisonSection;
  land_cover: LandcoverSection;
  estimated_affected_area_ha: number;
  alerts: AlertsSection;
  field_notes: NotebookEntry[];
  photos: PhotoRecord[];
  soil: SoilEntry[];
  restoration: RestorationAction[];
  signal_explanation: string | null;
  data_sources: DataSource[];
  disclaimer: string;
}

export interface ReportSummary {
  id: string;
  parcel_id: string;
  token: string;
  title: string;
  payload: ReportPayload;
  created_at: string;
}

export type SidebarView =
  | 'dashboard'
  | 'profile'
  | 'layers'
  | 'analysis'
  | 'history'
  | 'parcels'
  | 'notebook'
  | 'reports'
  | 'restoration'
  | 'settings';
export type LayerName = 'true_color' | 'ndvi' | 'evi' | 'anomaly';
