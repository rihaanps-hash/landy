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

/** A [lat, lon] point inside the largest polygon of the geometry. */
export function centroid(geometry: PolygonGeometry): [number, number] {
  const polygons =
    geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  const polygon = polygons.reduce((best, item) =>
    ringAreaHa(item[0]) > ringAreaHa(best[0]) ? item : best,
  );
  const outer = polygon[0];

  // Area-weighted centroid, computed relative to the first point for precision.
  const [x0, y0] = outer[0];
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  outer.forEach((point, index) => {
    const next = outer[(index + 1) % outer.length];
    const [ax, ay] = [point[0] - x0, point[1] - y0];
    const [bx, by] = [next[0] - x0, next[1] - y0];
    const cross = ax * by - bx * ay;
    twiceArea += cross;
    cx += (ax + bx) * cross;
    cy += (ay + by) * cross;
  });
  let lon = twiceArea ? x0 + cx / (3 * twiceArea) : x0;
  const lat = twiceArea ? y0 + cy / (3 * twiceArea) : y0;

  // A concave shape's centroid can fall outside it. If so, move along the same
  // latitude to the middle of the widest part of the polygon.
  const crossings: number[] = [];
  for (const ring of polygon) {
    ring.forEach((point, index) => {
      const [x1, y1] = point;
      const [x2, y2] = ring[(index + 1) % ring.length];
      if (y1 > lat !== y2 > lat) crossings.push(x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1));
    });
  }
  crossings.sort((a, b) => a - b);
  let inside = false;
  let widest: [number, number] | null = null;
  for (let index = 0; index + 1 < crossings.length; index += 2) {
    const [left, right] = [crossings[index], crossings[index + 1]];
    if (left < lon && lon < right) inside = true;
    if (!widest || right - left > widest[1] - widest[0]) widest = [left, right];
  }
  if (!inside && widest) lon = (widest[0] + widest[1]) / 2;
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
