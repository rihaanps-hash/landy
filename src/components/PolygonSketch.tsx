import type { PolygonGeometry } from '../types';

function rings(geometry: PolygonGeometry): number[][][] {
  return geometry.type === 'MultiPolygon' ? geometry.coordinates.map((polygon) => polygon[0]) : [geometry.coordinates[0]];
}

export default function PolygonSketch({ geometry }: { geometry: PolygonGeometry }) {
  const allRings = rings(geometry);
  const points = allRings.flat();
  if (points.length === 0) return null;

  const lons = points.map((point) => point[0]);
  const lats = points.map((point) => point[1]);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const width = 340;
  const height = 200;
  const padding = 18;
  const spanX = maxLon - minLon || 1e-6;
  const spanY = maxLat - minLat || 1e-6;

  function project([lon, lat]: number[]): [number, number] {
    const x = padding + ((lon - minLon) / spanX) * (width - padding * 2);
    const y = height - padding - ((lat - minLat) / spanY) * (height - padding * 2);
    return [x, y];
  }

  const centerX = (minLon + maxLon) / 2;
  const centerY = (minLat + maxLat) / 2;
  const [cx, cy] = project([centerX, centerY]);

  return (
    <svg className="parcel-sketch" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Parcel boundary sketch">
      <defs>
        <pattern id="parcel-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="rgba(7,59,44,.10)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="#eef4f0" rx="10" />
      <rect width={width} height={height} fill="url(#parcel-grid)" rx="10" />
      {allRings.map((ring, index) => (
        <polygon
          key={index}
          points={ring.map((point) => project(point).join(',')).join(' ')}
          fill="rgba(11,93,69,.16)"
          stroke="#0b5d45"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ))}
      <circle cx={cx} cy={cy} r="4" fill="#e67e22" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}
