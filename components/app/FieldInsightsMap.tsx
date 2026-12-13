"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Plus, Minus, Crosshair, Layers, LocateFixed } from "lucide-react";
import type {
  FieldRecord,
  FieldTelemetryResponse,
  MapLayerId,
  RasterRenderMode,
} from "@/types/telemetry";
import { calculatePolygonMetrics } from "@/lib/geo";
import {
  formatEgyptianAreaSqm,
  getCropLabel,
  getExactPolygonAreaSqm,
} from "@/lib/egypt-agronomy";
import {
  buildUserLocationGeoJson,
  getGeolocationErrorMessage,
} from "@/lib/map-geolocation";

interface FieldInsightsMapProps {
  fields: FieldRecord[];
  selectedField: FieldRecord | null;
  telemetry: FieldTelemetryResponse | null;
  activeLayer: MapLayerId;
  rasterMode?: RasterRenderMode;
  layerOpacity: number;
  onSelectField: (field: FieldRecord) => void;
  onToggleInspector?: () => void;
  onTileTokenExpired?: () => void;
  lang: "en" | "ar";
}

export default function FieldInsightsMap({
  fields,
  selectedField,
  telemetry,
  activeLayer,
  rasterMode = "smooth",
  layerOpacity,
  onSelectField,
  onToggleInspector,
  onTileTokenExpired,
  lang,
}: FieldInsightsMapProps) {
  const isAr = lang === "ar";
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [locating, setLocating] = useState(false);
  const [userLocation, setUserLocation] = useState<{
    lng: number;
    lat: number;
    accuracy: number;
  } | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const onSelectFieldRef = useRef(onSelectField);
  onSelectFieldRef.current = onSelectField;
  const onToggleInspectorRef = useRef(onToggleInspector);
  onToggleInspectorRef.current = onToggleInspector;
  const onTileTokenExpiredRef = useRef(onTileTokenExpired);
  onTileTokenExpiredRef.current = onTileTokenExpired;
  const refreshedTokenUrlRef = useRef<string | null>(null);
  const activeGeeTileUrlRef = useRef<string | null>(null);
  const selectedIdRef = useRef(selectedField?.id);
  selectedIdRef.current = selectedField?.id;

  const activeGeeTileUrl = useMemo(() => {
    if (!telemetry || activeLayer === "true_color") return null;
    const source = rasterMode === "raw" && telemetry.tileLayers.raw
      ? telemetry.tileLayers.raw
      : telemetry.tileLayers;
    switch (activeLayer) {
      case "sar_vv":
        return source.sarVvUrl ?? telemetry.tileLayers.sarVvUrl;
      case "vsm":
        return source.vsmUrl ?? telemetry.tileLayers.vsmUrl;
      case "ndvi":
        return source.ndviUrl ?? telemetry.tileLayers.ndviUrl;
      case "ndwi":
        return source.ndwiUrl ?? telemetry.tileLayers.ndwiUrl;
    }
  }, [telemetry, activeLayer, rasterMode]);
  activeGeeTileUrlRef.current = activeGeeTileUrl;

  // 1. Mount full-bleed MapLibre GL satellite canvas
  useEffect(() => {
    if (!containerRef.current) return;

    if (typeof window !== "undefined" && !maplibregl.config.WORKER_URL) {
      maplibregl.config.WORKER_URL = new URL(
        "maplibre-gl/dist/maplibre-gl-worker.mjs",
        import.meta.url
      ).toString();
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          "esri-satellite": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
          },
          "esri-labels": {
            type: "raster",
            tiles: [
              "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
          },
        },
        layers: [
          {
            id: "esri-satellite-layer",
            type: "raster",
            source: "esri-satellite",
            minzoom: 0,
            maxzoom: 19,
            paint: {
              "raster-saturation": 0.24,
              "raster-contrast": 0.16,
              "raster-brightness-min": 0.03,
              "raster-brightness-max": 0.98,
              "raster-resampling": "linear",
            },
          },
          {
            id: "esri-labels-layer",
            type: "raster",
            source: "esri-labels",
            minzoom: 0,
            maxzoom: 19,
            layout: { visibility: "none" },
            paint: { "raster-opacity": 0.72 },
          },
        ],
      },
      center: selectedField ? selectedField.centroid : [32.7258, 26.1589],
      zoom: 14.5,
      maxZoom: 19,
      minZoom: 5,
    });

    map.on("load", () => {
      map.addSource("insights-fields", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "insights-fields-fill",
        type: "fill",
        source: "insights-fields",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#c3db5f",
            "#0b1210",
          ],
          "fill-opacity": [
            "case",
            ["boolean", ["get", "selected"], false],
            0.0,
            0.18,
          ],
        },
      });

      // Outer subtle glow for selected field
      map.addLayer({
        id: "insights-fields-glow",
        type: "line",
        source: "insights-fields",
        filter: ["==", ["get", "selected"], true],
        paint: {
          "line-color": "#c3db5f",
          "line-width": 8,
          "line-opacity": 0.25,
          "line-blur": 4,
        },
      });

      map.addLayer({
        id: "insights-fields-outline",
        type: "line",
        source: "insights-fields",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#f9f4ee",
            "rgba(249, 244, 238, 0.55)",
          ],
          "line-width": [
            "case",
            ["boolean", ["get", "selected"], false],
            2.6,
            1.4,
          ],
          "line-dasharray": [3, 2],
        },
      });

      // User current-location source & crisp flat ARDY indicator layers (zero pulsing)
      map.addSource("insights-user-location", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "insights-user-location-accuracy",
        type: "fill",
        source: "insights-user-location",
        filter: ["==", ["get", "kind"], "accuracy"],
        paint: {
          "fill-color": "#3c756f",
          "fill-opacity": 0.2,
        },
      });

      map.addLayer({
        id: "insights-user-location-accuracy-outline",
        type: "line",
        source: "insights-user-location",
        filter: ["==", ["get", "kind"], "accuracy"],
        paint: {
          "line-color": "#c3db5f",
          "line-width": 1.5,
          "line-opacity": 0.78,
        },
      });

      map.addLayer({
        id: "insights-user-location-dot",
        type: "circle",
        source: "insights-user-location",
        filter: ["==", ["get", "kind"], "point"],
        paint: {
          "circle-radius": 7,
          "circle-color": "#c3db5f",
          "circle-stroke-color": "#00292d",
          "circle-stroke-width": 3,
        },
      });

      map.on("click", "insights-fields-fill", (e) => {
        const hitId = e.features?.[0]?.properties?.id;
        if (!hitId) return;
        if (hitId === selectedIdRef.current) {
          onToggleInspectorRef.current?.();
          return;
        }
        const found = fieldsRef.current.find((f) => f.id === hitId);
        if (found) onSelectFieldRef.current(found);
      });

      map.on("mouseenter", "insights-fields-fill", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "insights-fields-fill", () => {
        map.getCanvas().style.cursor = "";
      });

      setMapReady(true);
    });

    // Gracefully absorb transient GEE tile 503/429 bursts and auto-refresh expired GEE map tokens
    map.on("error", (ev) => {
      const err = ev?.error as { status?: number; url?: string; message?: string } | undefined;
      const errUrl = err?.url || err?.message || "";
      const sourceId = (ev as { sourceId?: string }).sourceId;
      const isGeeTile = errUrl.includes("earthengine.googleapis.com") || sourceId === "insights-gee-raster";
      if (!isGeeTile) return;

      const status = err?.status;
      // Expired GEE map token (400/403/404) -> transparently refresh once for this URL
      if ((status === 400 || status === 403 || status === 404) && activeGeeTileUrlRef.current) {
        if (refreshedTokenUrlRef.current !== activeGeeTileUrlRef.current) {
          refreshedTokenUrlRef.current = activeGeeTileUrlRef.current;
          onTileTokenExpiredRef.current?.();
        }
      }
      // Transient 503/429 GEE tile hiccup is non-fatal; keep console clean in Next.js dev overlay
      console.warn(`[ARDY Map] Transient GEE tile notice (${status ?? "network"})`);
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Toggle geographic labels
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !map.getLayer("esri-labels-layer")) return;
    map.setLayoutProperty(
      "esri-labels-layer",
      "visibility",
      showLabels ? "visible" : "none"
    );
  }, [showLabels, mapReady]);

  // 3. Sync field polygons + clean parcel centroid labels (matching reference map aesthetic)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const src = map.getSource("insights-fields") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: "FeatureCollection",
        features: fields.map((f) => ({
          type: "Feature",
          properties: {
            id: f.id,
            name: isAr ? f.nameAr : f.nameEn,
            selected: f.id === selectedField?.id,
          },
          geometry: f.polygon,
        })),
      });
    }

    // Refresh HTML parcel centroid markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = fields.map((f) => {
      const isSelected = f.id === selectedField?.id;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "group flex flex-col items-center cursor-pointer focus:outline-none";
      el.innerHTML = `
        <span style="
          display:inline-flex;align-items:center;justify-content:center;
          width:${isSelected ? "28px" : "22px"};height:${isSelected ? "28px" : "22px"};
          border-radius:9999px;
          background:${isSelected ? "#c3db5f" : "rgba(15,19,18,0.68)"};
          color:${isSelected ? "#00292d" : "#f9f4ee"};
          border:1.5px solid ${isSelected ? "#00292d" : "rgba(255,255,255,0.28)"};
          backdrop-filter:blur(10px);
          box-shadow:0 4px 16px rgba(0,0,0,0.45);
          font-size:11px;font-weight:700;
        ">${isSelected ? "✦" : "•"}</span>
        <span style="
          margin-top:4px;padding:3px 9px;border-radius:10px;
          background:rgba(15,19,18,0.60);backdrop-filter:blur(12px);
          border:1px solid ${isSelected ? "rgba(195,219,95,0.65)" : "rgba(255,255,255,0.18)"};
          color:#f9f4ee;font-size:11px;font-weight:600;white-space:nowrap;
          box-shadow:0 4px 14px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.1);
        ">${isAr ? f.nameAr : f.nameEn.split("(")[0].trim()}</span>
        <span style="
          margin-top:2px;color:rgba(249,244,238,0.88);font-size:10px;
          font-family:monospace;text-shadow:0 1px 6px rgba(0,0,0,0.95);
        ">${getCropLabel(f.cropType, lang)} • ${formatEgyptianAreaSqm(
          getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
          lang,
          "compact"
        )}</span>
      `;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (isSelected) {
          onToggleInspectorRef.current?.();
        } else {
          onSelectFieldRef.current(f);
        }
      });

      return new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat(f.centroid)
        .addTo(map);
    });
  }, [fields, selectedField, mapReady, isAr, lang]);

  // 4. Smoothly fit bounds onto the active field centered in the open window between floating glass cards
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedField) return;

    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
    const { bbox } = calculatePolygonMetrics(selectedField.polygon);
    map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {
        padding: isDesktop
          ? { top: 145, bottom: 90, left: 375, right: 475 }
          : { top: 120, bottom: 110, left: 60, right: 60 },
        duration: 950,
        maxZoom: 15.2,
      }
    );
  }, [selectedField?.id, mapReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // 5. Render Live Google Earth Engine 10m XYZ PNG Raster Tiles (Real pixels only — zero synthetic grids)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const geeSourceId = "insights-gee-raster";
    const geeLayerId = "insights-gee-raster-layer";

    if (map.getLayer(geeLayerId)) map.removeLayer(geeLayerId);
    if (map.getSource(geeSourceId)) map.removeSource(geeSourceId);

    if (activeGeeTileUrl && activeLayer !== "true_color") {
      // Constrain tile fetches to the active parcel bbox & cap native zoom at 15 (10m Sentinel resolution)
      // to eliminate zoom-16+ GEE 503 burst throttling while smoothly over-zooming in WebGL.
      const fieldBounds = selectedField
        ? calculatePolygonMetrics(selectedField.polygon).bbox
        : undefined;
      map.addSource(geeSourceId, {
        type: "raster",
        tiles: [activeGeeTileUrl],
        tileSize: 256,
        minzoom: 8,
        maxzoom: 15,
        ...(fieldBounds ? { bounds: fieldBounds } : {}),
      });
      map.addLayer(
        {
          id: geeLayerId,
          type: "raster",
          source: geeSourceId,
          paint: {
            "raster-opacity": layerOpacity,
            "raster-resampling": rasterMode === "raw" ? "nearest" : "linear",
            "raster-fade-duration": 220,
          },
        },
        "insights-fields-glow"
      );
    }
  }, [activeGeeTileUrl, activeLayer, rasterMode, layerOpacity, mapReady, selectedField]);

  // Sync user GPS marker + accuracy halo onto MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !userLocation) return;
    const src = map.getSource("insights-user-location") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(
        buildUserLocationGeoJson(userLocation.lng, userLocation.lat, userLocation.accuracy)
      );
    }
  }, [userLocation, mapReady]);

  useEffect(() => {
    if (!locationNotice) return;
    const t = window.setTimeout(() => setLocationNotice(null), 5500);
    return () => window.clearTimeout(t);
  }, [locationNotice]);

  const handleLocateMe = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationNotice(getGeolocationErrorMessage(null, lang));
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lng = pos.coords.longitude;
        const lat = pos.coords.latitude;
        const accuracy = pos.coords.accuracy;
        setUserLocation({ lng, lat, accuracy });
        setLocating(false);
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 15.5, duration: 1100 });
      },
      (err) => {
        setLocating(false);
        setLocationNotice(getGeolocationErrorMessage(err, lang));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleRecenter = () => {
    if (!mapRef.current || !selectedField) return;
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
    const { bbox } = calculatePolygonMetrics(selectedField.polygon);
    mapRef.current.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {
        padding: isDesktop
          ? { top: 145, bottom: 90, left: 375, right: 475 }
          : 90,
        duration: 700,
        maxZoom: 15.2,
      }
    );
  };

  return (
    <div className="relative w-full h-full bg-[#0a0f0e]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Geolocation Error / Status Notice */}
      {locationNotice && (
        <div
          role="status"
          className="absolute bottom-16 left-4 z-20 max-w-xs rounded-xl ardy-glass-floating border-lime/40 px-3.5 py-2 text-xs text-cream flex items-center gap-2"
        >
          <LocateFixed className="w-3.5 h-3.5 text-lime shrink-0" />
          <span>{locationNotice}</span>
        </div>
      )}

      {/* Bottom-Left Compact Frosted Glass Map Controls */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          title={isAr ? "تحديد موقعي الحالي" : "Show my current location"}
          aria-label={isAr ? "تحديد موقعي الحالي" : "Show my current location"}
          className={`h-9 px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
            userLocation
              ? "bg-lime text-pine font-semibold"
              : "ardy-glass-pill text-cream hover:text-lime hover:border-lime/55"
          }`}
        >
          <LocateFixed className="w-4 h-4" />
          <span className="hidden sm:inline">
            {locating
              ? isAr
                ? "جاري التحديد..."
                : "Locating..."
              : isAr
              ? "موقعي"
              : "My location"}
          </span>
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          title={isAr ? "توسيط الحقل" : "Recenter on field"}
          className="w-9 h-9 rounded-xl ardy-glass-pill text-cream hover:text-lime hover:border-lime/55 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Crosshair className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          title={isAr ? "إظهار/إخفاء أسماء المناطق" : "Toggle regional labels"}
          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            showLabels
              ? "bg-lime text-pine border border-lime shadow-lg"
              : "ardy-glass-pill text-cream hover:text-lime"
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        <div className="inline-flex items-center rounded-xl ardy-glass-pill overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="Zoom in"
            className="w-9 h-9 text-cream hover:text-lime hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <span className="w-px h-5 bg-white/15" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="Zoom out"
            className="w-9 h-9 text-cream hover:text-lime hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

