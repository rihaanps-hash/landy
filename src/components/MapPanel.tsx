import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import L from 'leaflet';

import type { Analysis, Boundaries, LayerName, SelectedArea } from '../types';
import { approximateAreaHa, centroid } from '../lib/geo';
import { formatDate } from '../lib/format';
import { CloseIcon } from './Icons';

interface MapPanelProps {
  boundaries: Boundaries | null;
  selectedArea: SelectedArea | null;
  onSelectArea: (area: SelectedArea) => void;
  onClearArea: () => void;
  analysis: Analysis | null;
  activeLayer: LayerName;
  externalMapRef: MutableRefObject<L.Map | null>;
  onNotice: (message: string) => void;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character,
  );
}

export default function MapPanel({
  boundaries,
  selectedArea,
  onSelectArea,
  onClearArea,
  analysis,
  activeLayer,
  externalMapRef,
  onNotice,
}: MapPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const contextRef = useRef<L.LayerGroup | null>(null);
  const areaRef = useRef<L.LayerGroup | null>(null);
  const drawRef = useRef<L.LayerGroup | null>(null);
  const eeLayerRef = useRef<L.TileLayer | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  const drawingRef = useRef(false);
  const draftRef = useRef<[number, number][]>([]);

  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<[number, number][]>([]);

  useEffect(() => {
    drawingRef.current = drawing;
  }, [drawing]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [17.7, 78.9],
      zoom: 7,
      zoomControl: false,
      preferCanvas: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    contextRef.current = L.layerGroup().addTo(map);
    areaRef.current = L.layerGroup().addTo(map);
    drawRef.current = L.layerGroup().addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      if (!drawingRef.current) return;
      const point: [number, number] = [event.latlng.lat, event.latlng.lng];
      const next = [...draftRef.current, point];
      draftRef.current = next;
      setDraft(next);
    });

    mapRef.current = map;
    externalMapRef.current = map;
    const timeout = window.setTimeout(() => map.invalidateSize(), 120);
    return () => {
      window.clearTimeout(timeout);
      map.remove();
      mapRef.current = null;
      externalMapRef.current = null;
    };
  }, [externalMapRef]);

  useEffect(() => {
    const group = contextRef.current;
    if (!group) return;
    group.clearLayers();
    if (!boundaries) return;
    L.geoJSON(boundaries.neighbours as unknown as GeoJSON.GeoJsonObject, {
      style: { color: '#6b7280', weight: 1, opacity: 0.45, fillOpacity: 0 },
      interactive: false,
    }).addTo(group);
    L.geoJSON(boundaries.state.geometry as GeoJSON.GeoJsonObject, {
      style: { color: '#2d6a4f', weight: 2, opacity: 0.9, fillOpacity: 0.02 },
      interactive: false,
    }).addTo(group);
  }, [boundaries]);

  useEffect(() => {
    const group = areaRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    if (pinRef.current) {
      pinRef.current.remove();
      pinRef.current = null;
    }
    if (!selectedArea) return;

    const layer = L.geoJSON(selectedArea.geometry as GeoJSON.GeoJsonObject, {
      style: { color: '#0b5d45', weight: 3, opacity: 1, fillColor: '#0b5d45', fillOpacity: 0.12 },
    }).addTo(group);
    map.fitBounds(layer.getBounds(), { padding: [60, 60], maxZoom: 13 });

    const [lat, lon] = centroid(selectedArea.geometry);
    const latest = analysis?.measured.latest_observation?.date;
    const popupHtml = [
      `<strong>${latest ? 'Field analytics' : 'Selected area'}</strong>`,
      `<span>${escapeHtml(selectedArea.name)} · ${approximateAreaHa(selectedArea.geometry).toLocaleString(undefined, { maximumFractionDigits: 1 })} ha</span>`,
      latest
        ? `<span>Latest available clear observation: ${escapeHtml(formatDate(latest))}</span>`
        : '<span>No analysis yet — run an analysis to retrieve imagery.</span>',
      '<small>Status reflects the latest available observation, not real-time imagery.</small>',
    ].join('<br/>');

    const marker = L.marker([lat, lon], {
      icon: L.divIcon({
        className: 'monitor-marker',
        html: '<span class="monitor-ring"></span><span class="monitor-core"></span>',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      }),
    })
      .bindPopup(popupHtml)
      .addTo(group);
    pinRef.current = marker;
  }, [selectedArea, analysis]);

  useEffect(() => {
    const group = drawRef.current;
    if (!group) return;
    group.clearLayers();
    if (!drawing || draft.length === 0) return;
    L.polyline(draft, { color: '#0b5d45', weight: 2, dashArray: '5 5' }).addTo(group);
    draft.forEach(([lat, lon]) =>
      L.circleMarker([lat, lon], {
        radius: 4,
        color: '#ffffff',
        weight: 2,
        fillColor: '#0b5d45',
        fillOpacity: 1,
      }).addTo(group),
    );
  }, [draft, drawing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (eeLayerRef.current) {
      eeLayerRef.current.remove();
      eeLayerRef.current = null;
    }
    const layer = analysis?.map_layers[activeLayer];
    if (!layer) return;
    eeLayerRef.current = L.tileLayer(layer.url, {
      maxZoom: 18,
      opacity: activeLayer === 'true_color' ? 1 : 0.78,
      attribution: layer.attribution,
    }).addTo(map);
    eeLayerRef.current.bringToFront();
  }, [analysis, activeLayer]);

  function finishDrawing(): void {
    if (draft.length < 3) {
      onNotice('Add at least three corners before finishing the area.');
      return;
    }
    const ring = [...draft, draft[0]];
    onSelectArea({
      name: 'Drawn area',
      source: 'drawn',
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
    setDrawing(false);
    setDraft([]);
  }

  function cancelDrawing(): void {
    setDrawing(false);
    setDraft([]);
  }

  return (
    <section className="map-stage" aria-label="Satellite map workspace">
      <div ref={containerRef} className="map-canvas" />
      <div className="map-grid" aria-hidden="true" />

      <div className="map-toolbar">
        <label className="district-picker">
          <span>District</span>
          <select
            value={selectedArea?.source === 'district' ? selectedArea.name : ''}
            disabled={!boundaries}
            onChange={(event) => {
              const district = boundaries?.districts.find((item) => item.name === event.target.value);
              if (!district) return;
              onSelectArea({
                name: district.name,
                source: 'district',
                geometry: district.geometry as SelectedArea['geometry'],
              });
            }}
          >
            <option value="">{boundaries ? 'Select a district…' : 'Loading boundaries…'}</option>
            {boundaries?.districts.map((district) => (
              <option key={district.name} value={district.name}>{district.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={`map-tool ${drawing ? 'is-active' : ''}`}
          onClick={() => {
            setDrawing((value) => !value);
            setDraft([]);
          }}
        >
          {drawing ? 'Cancel drawing' : 'Draw area'}
        </button>
        <button type="button" className="map-tool" onClick={onClearArea} disabled={!selectedArea}>
          Clear area
        </button>
        <span className="map-tool-hint">
          {drawing
            ? `Click the map to add corners (${draft.length} added)`
            : selectedArea
              ? `${selectedArea.name} · ${approximateAreaHa(selectedArea.geometry).toLocaleString(undefined, { maximumFractionDigits: 1 })} ha`
              : 'Select a district or draw an area'}
        </span>
      </div>

      {drawing && (
        <div className="draw-actions">
          <button type="button" className="primary-button" onClick={finishDrawing}>
            Finish area
          </button>
          <button type="button" className="icon-button" aria-label="Cancel drawing" onClick={cancelDrawing}>
            <CloseIcon />
          </button>
        </div>
      )}
    </section>
  );
}
