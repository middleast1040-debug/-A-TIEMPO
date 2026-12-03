import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  ZoomIn,
  ZoomOut,
  Navigation,
  MapPin,
  Radio,
  Layers,
  Sparkles,
  Maximize2,
  AlertCircle,
} from 'lucide-react';
import { queryGtfsStops, queryGtfsRoutes, GtfsStop } from '../services/gtfsColombiaService';
// Corredores y centros por ciudad: datos compartidos con el contenedor
// MapLibre (src/data/corridors.ts) para que ambos mapas dibujen lo mismo.
import { CITY_CORRIDORS, CITY_DEFAULT_COORDS } from '../data/corridors';


interface TransitLeafletMapContainerProps {
  cityId?: string;
  cityName?: string;
  originStop?: string;
  destinationStop?: string;
  height?: string;
  showControls?: boolean;
  onOpenFullScreen?: () => void;
  selectedRouteId?: string;
}

export const TransitLeafletMapContainer: React.FC<TransitLeafletMapContainerProps> = ({
  cityId = 'bogota',
  cityName = 'Bogotá',
  originStop,
  destinationStop,
  height = '360px',
  showControls = true,
  onOpenFullScreen,
  selectedRouteId,
}) => {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [isLocating, setIsLocating] = useState(false);
  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Check if dark theme is currently active
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  // "Alta visibilidad" (2026-11-28, muestra aprobada): el mismo modo
  // del contenedor MapLibre, leído de la misma clave persistida, para
  // que el fallback Leaflet no pierda el modo si el mapa principal
  // falla. Solo se lee al montar: este contenedor solo se monta cuando
  // MapLibre falla, así que no necesita seguir el interruptor en vivo.
  // NOTA: Leaflet no tiene la línea de ruta del viaje (no hay capa
  // 'ruta' como en MapLibre), así que aquí no hay UNA línea amarilla
  // gruesa: los corredores van apagados en gris oscuro y las teselas
  // son oscuras. La ruta amarilla gruesa solo existe en MapLibre.
  const highVis = useMemo(() => {
    try {
      return (
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('duna_map_high_vis') === '1'
      );
    } catch {
      return false;
    }
  }, []);

  // GTFS stops for this city
  const cityStops = useMemo(() => queryGtfsStops(cityId), [cityId]);
  const corridors = CITY_CORRIDORS[cityId] || CITY_CORRIDORS.bogota;
  const initialCenter = CITY_DEFAULT_COORDS[cityId] || CITY_DEFAULT_COORDS.bogota;

  // Initialize or re-render map
  useEffect(() => {
    if (!mapElementRef.current) return;

    // Clean previous instance
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapElementRef.current, {
      center: initialCenter,
      zoom: cityId === 'bogota' ? 12 : 13,
      zoomControl: false,
      attributionControl: false,
    });

    mapInstanceRef.current = map;

    // Tiles: CartoDB Dark Matter (Dark) or CartoDB Positron (Light).
    // Alta visibilidad: siempre teselas oscuras, como el fondo casi
    // negro de la muestra aprobada.
    const tileUrl =
      isDark || highVis
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

    const tiles = L.tileLayer(tileUrl, {
      maxZoom: 19,
      subdomains: 'abcd',
    }).addTo(map);

    tileLayerRef.current = tiles;

    // Draw Transit Corridors. Alta visibilidad: la red va apagada en
    // gris oscuro (sin el color propio de cada corredor), para que
    // nada compita con la ruta del viaje.
    corridors.forEach((corr) => {
      L.polyline(corr.path, {
        color: highVis ? '#4A4A50' : corr.color,
        weight: highVis ? 4 : 5,
        opacity: highVis ? 0.8 : 0.85,
        lineCap: 'round',
        lineJoin: 'round',
      })
        .addTo(map)
        .bindPopup(`<b>Corredor:</b> ${corr.name}`);
    });

    // Render GTFS Stations as subtle high-tech pins
    cityStops.forEach((stop) => {
      const isOrigin = originStop && stop.stop_name.toLowerCase().includes(originStop.toLowerCase());
      const isDestination = destinationStop && stop.stop_name.toLowerCase().includes(destinationStop.toLowerCase());

      const pinColor = isOrigin ? '#0B4FFF' : isDestination ? '#0A1E4A' : '#0A1E4A';
      const pinSize = isOrigin || isDestination ? 14 : 9;

      const stationIcon = L.divIcon({
        className: 'custom-station-pin',
        html: `
          <div style="
            width: ${pinSize}px;
            height: ${pinSize}px;
            background-color: ${pinColor};
            border: 2px solid #ffffff;
            border-radius: 50%;
            box-shadow: 0 0 8px ${pinColor};
          "></div>
        `,
        iconSize: [pinSize, pinSize],
        iconAnchor: [pinSize / 2, pinSize / 2],
      });

      L.marker([stop.stop_lat, stop.stop_lon], { icon: stationIcon })
        .addTo(map)
        .bindPopup(`
          <div style="font-family: inherit; font-size: 12px; color: #0f172a; line-height: 1.4;">
            <strong style="color: #0A1E4A; font-size: 13px;">${stop.stop_name}</strong><br/>
            <span style="color: #64748b; font-size: 11px;">Código: ${stop.stop_code}</span><br/>
            ${stop.platform_code ? `<span style="color: #0B4FFF; font-weight: bold; font-size: 11px;">${stop.platform_code}</span><br/>` : ''}
            ${stop.wheelchair_boarding ? '<span style="color: #0A1E4A; font-size: 10px;">♿ Acceso accesible</span>' : ''}
          </div>
        `);
    });

    // If user coordinates already known, place marker
    if (userCoords) {
      placeUserMarker(map, userCoords[0], userCoords[1]);
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [cityId, isDark, highVis, corridors, cityStops, originStop, destinationStop]);

  // Place custom pulsing user marker
  const placeUserMarker = (map: L.Map, lat: number, lon: number, accuracy = 20) => {
    if (userMarkerRef.current) userMarkerRef.current.remove();
    if (accuracyCircleRef.current) accuracyCircleRef.current.remove();

    // Radar Wave Pulsing Icon
    const customUserIcon = L.divIcon({
      className: 'custom-user-gps-marker',
      html: `
        <div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 28px; height: 28px; border-radius: 50%; background-color: rgba(10, 30, 74, 0.35); animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="position: relative; width: 14px; height: 14px; border-radius: 50%; background-color: #0A1E4A; border: 2.5px solid #ffffff; box-shadow: 0 0 10px #0A1E4A;"></div>
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker([lat, lon], { icon: customUserIcon, zIndexOffset: 1000 }).addTo(map);
    marker.bindPopup(`<b>Tu ubicación actual</b><br/><span style="font-size: 11px; color: #64748b;">GPS del dispositivo</span>`);
    userMarkerRef.current = marker;

    // Accuracy circle
    const circle = L.circle([lat, lon], {
      radius: Math.min(accuracy, 120),
      color: '#0A1E4A',
      fillColor: '#0A1E4A',
      fillOpacity: 0.1,
      weight: 1,
    }).addTo(map);
    accuracyCircleRef.current = circle;
  };

  // Browser Geolocation API Handler
  const handleLocateMe = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setGeoError('Geolocalización no soportada en este navegador.');
      return;
    }

    setIsLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude, accuracy } = pos.coords;
        const coords: [number, number] = [latitude, longitude];
        setUserCoords(coords);

        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView(coords, 15, { animate: true });
          placeUserMarker(mapInstanceRef.current, latitude, longitude, accuracy);
        }
      },
      (err) => {
        setIsLocating(false);
        setGeoError('Activa los permisos de ubicación en tu navegador para ver tu posición.');
        setTimeout(() => setGeoError(null), 4000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomIn();
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) mapInstanceRef.current.zoomOut();
  };

  const handleRecenterCorridor = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(initialCenter, cityId === 'bogota' ? 12 : 13, { animate: true });
    }
  };

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-[#1E3570] bg-[#050F2A] shadow-md transition-all">
      {/* Map Target Canvas */}
      <div
        ref={mapElementRef}
        style={{ height }}
        className="w-full z-10 outline-none"
        aria-label={`Mapa interactivo de transporte de ${cityName}`}
      />

      {/* Map Floating HUD Overlay */}
      {showControls && (
        <>
          {/* Top Left: Tiles & System Badge */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 pointer-events-none">
            <div className="px-2.5 py-1 rounded-xl bg-white/90 dark:bg-[#050F2A]/90 backdrop-blur-md border border-slate-200 dark:border-[#1E3570] text-[11px] font-bold text-slate-800 dark:text-slate-200 shadow-sm flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#0A1E4A] animate-pulse" />
              <span>CartoDB {isDark || highVis ? 'Dark Matter' : 'Positron'}</span>
              <span className="text-[10px] text-slate-400 font-mono">· OSM</span>
              {highVis && <span className="text-[10px] font-bold text-[#FFC400]">· Alta visibilidad</span>}
            </div>
          </div>

          {/* Top Right: Actions (Locate, Fullscreen, Recenter) */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={isLocating}
              className={`p-2 rounded-xl bg-white/95 dark:bg-[#050F2A]/95 backdrop-blur-md border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-200 hover:text-[#0A1E4A] dark:hover:text-[#FFC400] shadow-md transition cursor-pointer active:scale-95 ${
                isLocating ? 'animate-pulse text-[#0A1E4A]' : ''
              }`}
              title="Mi ubicación actual (GPS)"
              aria-label="Localizar mi ubicación actual"
            >
              <Navigation className={`w-4 h-4 ${isLocating ? 'animate-spin' : ''}`} />
            </button>

            {onOpenFullScreen && (
              <button
                type="button"
                onClick={onOpenFullScreen}
                className="p-2 rounded-xl bg-white/95 dark:bg-[#050F2A]/95 backdrop-blur-md border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-200 hover:text-[#0A1E4A] dark:hover:text-[#FFC400] shadow-md transition cursor-pointer active:scale-95"
                title="Abrir en pantalla completa"
                aria-label="Pantalla completa"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Bottom Right: Zoom Controls */}
          <div className="absolute bottom-3 right-3 z-20 flex flex-col gap-1">
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-2 rounded-xl bg-white/95 dark:bg-[#050F2A]/95 backdrop-blur-md border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-200 hover:text-[#0A1E4A] shadow-md transition cursor-pointer active:scale-95"
              aria-label="Acercar mapa"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-2 rounded-xl bg-white/95 dark:bg-[#050F2A]/95 backdrop-blur-md border border-slate-200 dark:border-[#1E3570] text-slate-700 dark:text-slate-200 hover:text-[#0A1E4A] shadow-md transition cursor-pointer active:scale-95"
              aria-label="Alejar mapa"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom Left: Corridors Legend */}
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 flex-wrap pointer-events-none">
            {corridors.slice(0, 3).map((c) => (
              <span
                key={c.name}
                className="px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-sm border border-white/10 text-[10px] font-bold text-white flex items-center gap-1 shadow-2xs"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.name}</span>
              </span>
            ))}
          </div>
        </>
      )}

      {/* Geolocation Toast Notification if permission denied */}
      {geoError && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-xl bg-[#FFC400] text-slate-950 text-xs font-bold shadow-lg flex items-center gap-1.5 animate-in fade-in">
          <AlertCircle className="w-4 h-4" />
          <span>{geoError}</span>
        </div>
      )}
    </div>
  );
};
