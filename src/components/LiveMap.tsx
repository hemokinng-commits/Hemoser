import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { DriverLocation, RadiusKm, Workshop } from '../types';
import { formatDialablePhone } from '../lib/geo';

interface LiveMapProps {
  driverLocation: DriverLocation | null;
  radiusKm: RadiusKm;
  workshops: Workshop[];
  selectedWorkshopId: string | null;
  onSelectWorkshop: (id: string) => void;
}

function createDriverIcon(): L.DivIcon {
  return L.divIcon({
    className: 'truckaid-driver-marker',
    html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(245,158,11,0.35);animation:beacon-ring 2s ease-out infinite;"></span>
      <span style="width:18px;height:18px;border-radius:9999px;background:#F59E0B;border:3px solid #0F172A;box-shadow:0 0 12px rgba(245,158,11,0.9);"></span>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createWorkshopIcon(isSelected: boolean, available: boolean): L.DivIcon {
  const fill = isSelected ? '#F59E0B' : available ? '#10B981' : '#64748B';
  const ring = isSelected ? '#FFFFFF' : '#0F172A';
  const size = isSelected ? 30 : 24;
  return L.divIcon({
    className: 'truckaid-workshop-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${fill};border:3px solid ${ring};box-shadow:0 4px 12px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;color:#0F172A;font-weight:900;font-size:12px;">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const LiveMap: React.FC<LiveMapProps> = ({
  driverLocation,
  radiusKm,
  workshops,
  selectedWorkshopId,
  onSelectWorkshop,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once we have a real driver location
  useEffect(() => {
    if (!containerRef.current || !driverLocation) return;

    if (!mapRef.current) {
      const map = L.map(containerRef.current, {
        center: [driverLocation.lat, driverLocation.lng],
        zoom: 12,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      overlayLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      window.setTimeout(() => {
        map.invalidateSize();
      }, 150);
    }
  }, [driverLocation]);

  // Clean up map instance on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        overlayLayerRef.current = null;
      }
    };
  }, []);

  // Redraw driver marker, search radius circle, and workshop markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = overlayLayerRef.current;
    if (!map || !layer || !driverLocation) return;

    layer.clearLayers();

    // Radius circle
    const radiusCircle = L.circle([driverLocation.lat, driverLocation.lng], {
      radius: radiusKm * 1000,
      color: '#F59E0B',
      weight: 1.5,
      opacity: 0.75,
      fillColor: '#F59E0B',
      fillOpacity: 0.08,
      dashArray: '6 6',
    }).addTo(layer);

    // Driver marker
    const driverMarker = L.marker([driverLocation.lat, driverLocation.lng], {
      icon: createDriverIcon(),
      zIndexOffset: 1000,
    }).addTo(layer);

    driverMarker.bindPopup(
      `<div dir="rtl" style="font-family:Cairo,sans-serif;min-width:170px;text-align:right;color:#0F172A;">
        <div style="font-weight:800;font-size:13px;margin-bottom:2px;">موقعك الحالي</div>
        <div style="font-size:11px;color:#475569;">${escapeHtml(driverLocation.address)}</div>
      </div>`
    );

    const bounds = L.latLngBounds([driverLocation.lat, driverLocation.lng], [driverLocation.lat, driverLocation.lng]);
    bounds.extend(radiusCircle.getBounds());

    workshops.forEach((ws) => {
      const isSelected = ws.id === selectedWorkshopId;
      const marker = L.marker([ws.lat, ws.lng], {
        icon: createWorkshopIcon(isSelected, ws.available),
        zIndexOffset: isSelected ? 600 : 100,
      }).addTo(layer);

      const dial = formatDialablePhone(ws.phone);
      const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${ws.lat},${ws.lng}`;

      marker.bindPopup(
        `<div dir="rtl" style="font-family:Cairo,sans-serif;min-width:210px;text-align:right;color:#0F172A;line-height:1.5;">
          <div style="font-weight:800;font-size:13px;">${escapeHtml(ws.name)}</div>
          ${ws.address ? `<div style="font-size:11px;color:#475569;">${escapeHtml(ws.address)}</div>` : ''}
          <div style="font-size:11px;font-weight:700;margin-top:4px;color:#B45309;">
            ${ws.distanceKm !== undefined ? `${ws.distanceKm} كم` : ''}
            ${ws.etaMinutes !== undefined ? ` · ~${ws.etaMinutes} دقيقة` : ''}
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            ${
              dial
                ? `<a href="tel:${escapeHtml(dial)}" style="flex:1;background:#F59E0B;color:#0F172A;padding:5px 8px;border-radius:8px;font-size:11px;font-weight:800;text-align:center;text-decoration:none;">اتصال</a>`
                : ''
            }
            <a href="${escapeHtml(directionsUrl)}" target="_blank" rel="noopener noreferrer" style="flex:1;background:#0F172A;color:#FFFFFF;padding:5px 8px;border-radius:8px;font-size:11px;font-weight:700;text-align:center;text-decoration:none;">الاتجاهات</a>
          </div>
        </div>`
      );

      marker.on('click', () => {
        onSelectWorkshop(ws.id);
      });

      bounds.extend([ws.lat, ws.lng]);
    });

    if (workshops.length > 0) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    } else {
      map.fitBounds(radiusCircle.getBounds(), { padding: [20, 20], maxZoom: 13 });
    }
  }, [driverLocation, radiusKm, workshops, selectedWorkshopId, onSelectWorkshop]);

  if (!driverLocation) {
    return null;
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-700 bg-[#111827]">
      <div
        ref={containerRef}
        className="w-full h-[300px] sm:h-[380px] lg:h-[460px] truckaid-leaflet-map"
        aria-label="خريطة الورش القريبة من موقعك"
      />
      <div className="pointer-events-none absolute top-3 right-3 z-[400] bg-[#0F172A]/90 backdrop-blur border border-slate-700 rounded-xl px-3 py-1.5 text-[11px] font-bold text-slate-100 flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
        <span>نطاق البحث: {radiusKm} كم</span>
        <span className="text-slate-500">|</span>
        <span className="text-emerald-400">{workshops.length} ورشة</span>
      </div>
    </div>
  );
};
