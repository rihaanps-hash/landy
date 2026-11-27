import type { PolygonGeometry } from '../types';

const EARTH_RADIUS_M = 6_371_008.8;

function ringAreaHa(ring: number[][]): number {
  let total = 0;
  for (let index = 0; index < ring.length - 1; index += 1) {
    const [lon1, lat1] = ring[index];
    const [lon2, lat2] = ring[index + 1];
    total +=
      ((lon2 - lon1) * Math.PI) / 180 *
      (2 + Math.sin((lat1 * Math.PI) / 180) + Math.sin((lat2 * Math.PI) / 180));
  }
  return Math.abs((total * EARTH_RADIUS_M ** 2) / 2) / 10_000;
}

export function approximateAreaHa(geometry: PolygonGeometry): number {
  const polygons =
    geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  return polygons.reduce((sum, polygon) => sum + ringAreaHa(polygon[0]), 0);
}

export function centroid(geometry: PolygonGeometry): [number, number] {
  const ring = geometry.type === 'MultiPolygon' ? geometry.coordinates[0][0] : geometry.coordinates[0];
  const lon = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
  const lat = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  return [lat, lon];
}

export function pointBox(lat: number, lon: number, offset = 0.02): PolygonGeometry {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [lon - offset, lat - offset],
        [lon + offset, lat - offset],
        [lon + offset, lat + offset],
        [lon - offset, lat + offset],
        [lon - offset, lat - offset],
      ],
    ],
  };
}

/** Pick one real XYZ tile from an Earth Engine tile template for a thumbnail. */
export function tileThumbnail(url: string, lat: number, lon: number, zoom = 10): string {
  const count = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * count);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * count);
  return url
    .replace('{z}', String(zoom))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
}

export function parseCoordinateInput(value: string): [number, number] | null {
  const text = value.trim();
  if (!text) return null;
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -85 || lat > 85 || lon < -180 || lon > 180) return null;
  return [lat, lon];
}
