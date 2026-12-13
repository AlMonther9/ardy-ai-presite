"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Feature, Polygon } from "geojson";
import {
  Layers,
  Pencil,
  Undo2,
  Check,
  X,
  Compass,
  Eye,
  Satellite,
  LocateFixed,
} from "lucide-react";
import type {
  FieldRecord,
  FieldTelemetryResponse,
  MapLayerId,
  RasterRenderMode,
} from "@/types/telemetry";
import { calculatePolygonMetrics, ensureClosedPolygon } from "@/lib/geo";
import {
  formatEgyptianAreaFromHectares,
  formatEgyptianAreaSqm,
} from "@/lib/egypt-agronomy";
import {
  buildUserLocationGeoJson,
  getGeolocationErrorMessage,
} from "@/lib/map-geolocation";

interface FieldMapCanvasProps {
  fields: FieldRecord[];
  selectedField: FieldRecord | null;
  telemetry: FieldTelemetryResponse | null;
  loadingAnalysis: boolean;
  activeLayer: MapLayerId;
  onLayerChange: (layer: MapLayerId) => void;
  onSelectField: (field: FieldRecord) => void;
  isDrawing: boolean;
  onStartDraw: () => void;
  onCancelDraw: () => void;
  onCompletePolygon: (polygon: Polygon) => void;
  lang: "en" | "ar";
}

const EGYPT_JUMP_BASINS = [
  { label: "Toshka", lng: 31.526, lat: 22.979, zoom: 14 },
  { label: "Qena Basin", lng: 32.726, lat: 26.159, zoom: 14.5 },
  { label: "Nile Delta", lng: 30.942, lat: 31.118, zoom: 14 },
  { label: "Fayoum", lng: 30.842, lat: 29.312, zoom: 13.5 },
  { label: "East Owainat", lng: 28.724, lat: 22.585, zoom: 13 },
];

export default function FieldMapCanvas({
  fields,
  selectedField,
  telemetry,
  loadingAnalysis,
  activeLayer,
  onLayerChange,
  onSelectField,
  isDrawing,
  onStartDraw,
  onCancelDraw,
  onCompletePolygon,
  lang,
}: FieldMapCanvasProps) {
  const isAr = lang === "ar";
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [drawCoords, setDrawCoords] = useState<[number, number][]>([]);
  const [hoverCoord, setHoverCoord] = useState<[number, number] | null>(null);
  const [rasterMode, setRasterMode] = useState<RasterRenderMode>("smooth");
  const [layerOpacity, setLayerOpacity] = useState<number>(0.86);
  const [showPlaceLabels, setShowPlaceLabels] = useState<boolean>(true);
  const [locating, setLocating] = useState<boolean>(false);
  const [userLocation, setUserLocation] = useState<{
    lng: number;
    lat: number;
    accuracy: number;
  } | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const isDrawingRef = useRef(isDrawing);
  isDrawingRef.current = isDrawing;
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const onSelectFieldRef = useRef(onSelectField);
  onSelectFieldRef.current = onSelectField;

  // Live area preview while drawing a new farm polygon
  const draftMetrics = useMemo(() => {
    if (drawCoords.length < 3) return null;
    try {
      return calculatePolygonMetrics(ensureClosedPolygon(drawCoords));
    } catch {
      return null;
    }
  }, [drawCoords]);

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

  const layerLegend = useMemo(() => {
    switch (activeLayer) {
      case "true_color":
        return {
          titleEn: "ESRI High-Resolution Satellite Basemap • True Color",
          titleAr: "صورة فضائية عالية الدقة • الألوان الحقيقية",
          gradient: "linear-gradient(90deg, #9c7b53 0%, #4c8240 55%, #1c5c63 100%)",
          min: "Arid Sand",
          max: "Irrigated Crop",
        };
      case "sar_vv":
        return {
          titleEn: "Sentinel-1 C-Band SAR (5.405 GHz) • σ⁰_VV Backscatter",
          titleAr: "رادار Sentinel-1 (٥.٤٠٥ جيجاهرتز) • التشتت الخلفي σ⁰_VV",
          gradient: "linear-gradient(90deg, #051b1f 0%, #3c756f 48%, #c2d6c8 76%, #c3db5f 100%)",
          min: "-22 dB (Dry/Smooth)",
          max: "-5 dB (Wet/Rough)",
        };
      case "vsm": {
        const vsmMin = telemetry
          ? Math.max(0.05, Number((telemetry.agronomy.pwpThreshold - 0.04).toFixed(2)))
          : 0.14;
        const vsmMax = telemetry
          ? Math.min(0.48, Number(telemetry.agronomy.fieldCapacity.toFixed(2)))
          : 0.4;
        return {
          titleEn: "Volumetric Soil Moisture (mᵥ) • WCM 10m Root-Zone Inversion",
          titleAr: "الرطوبة الحجمية للتربة (mᵥ) • دقة ١٠ أمتار",
          gradient:
            "linear-gradient(90deg, #d94826 0%, #eb8a3e 20%, #e8cf58 40%, #74c476 62%, #1d91a8 82%, #0077b6 100%)",
          min: `${vsmMin.toFixed(2)} m³/m³ (Dry / PWP)`,
          max: `${vsmMax.toFixed(2)} m³/m³ (Wet / FC)`,
        };
      }
      case "ndvi":
        return {
          titleEn: "Sentinel-2 Optical Fusion • Canopy Vigor (NDVI B8/B4)",
          titleAr: "المستشعر الضوئي Sentinel-2 • كثافة الغطاء الخضري NDVI",
          gradient: "linear-gradient(90deg, #9b3d2c 0%, #d99b43 32%, #c3db5f 64%, #1b7a3d 100%)",
          min: "0.00 (Bare Soil)",
          max: "0.85 (Dense Canopy)",
        };
      case "ndwi":
        return {
          titleEn: "Sentinel-2 Canopy Water Stress • NDWI (B8/B11)",
          titleAr: "مؤشر الإجهاد المائي للأوراق • NDWI",
          gradient: "linear-gradient(90deg, #c95d3e 0%, #e2b254 30%, #c2d6c8 55%, #0096c7 100%)",
          min: "-0.35 (Water Stress)",
          max: "+0.55 (Hydrated)",
        };
    }
  }, [activeLayer, telemetry]);

  // Reset drawing state whenever drawing mode closes
  useEffect(() => {
    if (!isDrawing) {
      setDrawCoords([]);
      setHoverCoord(null);
    }
  }, [isDrawing]);

  // 1. Initialize MapLibre GL map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Point MapLibre GL v6 Web Workers to the bundled worker module so Turbopack/Next.js resolves it cleanly
    if (typeof window !== "undefined" && !maplibregl.config.WORKER_URL) {
      maplibregl.config.WORKER_URL = new URL(
        "maplibre-gl/dist/maplibre-gl-worker.mjs",
        import.meta.url
      ).toString();
    }

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          "esri-satellite": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "Imagery © Esri, Maxar, Earthstar Geographics | Copernicus Sentinel-1/2",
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
            paint: { "raster-opacity": 0.72 },
          },
        ],
      },
      center: selectedField ? selectedField.centroid : [31.526, 22.979],
      zoom: 13.8,
      maxZoom: 19,
      minZoom: 4.5,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-right");

    map.on("load", () => {
      // Source & layers for saved farm fields
      map.addSource("ardy-fields", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "ardy-fields-fill",
        type: "fill",
        source: "ardy-fields",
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

      map.addLayer({
        id: "ardy-fields-outline",
        type: "line",
        source: "ardy-fields",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["get", "selected"], false],
            "#c3db5f",
            "#c2d6c8",
          ],
          "line-width": [
            "case",
            ["boolean", ["get", "selected"], false],
            3.2,
            1.8,
          ],
          "line-dasharray": [3, 1.5],
        },
      });

      // Interactive polygon draw source & layers
      map.addSource("ardy-draw-draft", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "ardy-draw-fill",
        type: "fill",
        source: "ardy-draw-draft",
        filter: ["==", "$type", "Polygon"],
        paint: {
          "fill-color": "#c3db5f",
          "fill-opacity": 0.25,
        },
      });

      map.addLayer({
        id: "ardy-draw-line",
        type: "line",
        source: "ardy-draw-draft",
        filter: ["in", "$type", "LineString", "Polygon"],
        paint: {
          "line-color": "#c3db5f",
          "line-width": 2.6,
          "line-dasharray": [2, 2],
        },
      });

      map.addLayer({
        id: "ardy-draw-points",
        type: "circle",
        source: "ardy-draw-draft",
        filter: ["==", "$type", "Point"],
        paint: {
          "circle-radius": 6,
          "circle-color": "#c3db5f",
          "circle-stroke-color": "#00292d",
          "circle-stroke-width": 2.5,
        },
      });

      // User current-location source & crisp flat ARDY indicator layers (zero pulsing)
      map.addSource("ardy-user-location", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "ardy-user-location-accuracy",
        type: "fill",
        source: "ardy-user-location",
        filter: ["==", ["get", "kind"], "accuracy"],
        paint: {
          "fill-color": "#3c756f",
          "fill-opacity": 0.18,
        },
      });

      map.addLayer({
        id: "ardy-user-location-accuracy-outline",
        type: "line",
        source: "ardy-user-location",
        filter: ["==", ["get", "kind"], "accuracy"],
        paint: {
          "line-color": "#c3db5f",
          "line-width": 1.5,
          "line-opacity": 0.75,
        },
      });

      map.addLayer({
        id: "ardy-user-location-dot",
        type: "circle",
        source: "ardy-user-location",
        filter: ["==", ["get", "kind"], "point"],
        paint: {
          "circle-radius": 7,
          "circle-color": "#c3db5f",
          "circle-stroke-color": "#00292d",
          "circle-stroke-width": 3,
        },
      });

      // Click handler: either drops a draw vertex or selects an existing saved field
      map.on("click", (e) => {
        if (isDrawingRef.current) {
          const coord: [number, number] = [
            Number(e.lngLat.lng.toFixed(6)),
            Number(e.lngLat.lat.toFixed(6)),
          ];
          setDrawCoords((prev) => [...prev, coord]);
          return;
        }

        const hits = map.queryRenderedFeatures(e.point, { layers: ["ardy-fields-fill"] });
        if (hits.length > 0) {
          const hitId = hits[0].properties?.id;
          const found = fieldsRef.current.find((f) => f.id === hitId);
          if (found) onSelectFieldRef.current(found);
        }
      });

      map.on("mousemove", (e) => {
        if (isDrawingRef.current) {
          setHoverCoord([e.lngLat.lng, e.lngLat.lat]);
          map.getCanvas().style.cursor = "crosshair";
          return;
        }
        const hits = map.queryRenderedFeatures(e.point, { layers: ["ardy-fields-fill"] });
        map.getCanvas().style.cursor = hits.length > 0 ? "pointer" : "";
      });

      setMapReady(true);
    });

    // Gracefully absorb transient GEE tile 503/429 responses so MapLibre doesn't trigger uncaught console errors
    map.on("error", (ev) => {
      const err = ev?.error as { status?: number; url?: string; message?: string } | undefined;
      const errUrl = err?.url || err?.message || "";
      const sourceId = (ev as { sourceId?: string }).sourceId;
      if (errUrl.includes("earthengine.googleapis.com") || sourceId === "ardy-gee-raster") {
        console.warn(`[ARDY Map] Transient GEE tile notice (${err?.status ?? "network"})`);
      }
    });

    mapRef.current = map;
    return () => {
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Toggle ESRI Place Labels visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer("esri-labels-layer")) {
      map.setLayoutProperty(
        "esri-labels-layer",
        "visibility",
        showPlaceLabels ? "visible" : "none"
      );
    }
  }, [showPlaceLabels, mapReady]);

  // 3. Sync saved fields GeoJSON & smoothly fly to selected field
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const src = map.getSource("ardy-fields") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: "FeatureCollection",
        features: fields.map((f) => ({
          type: "Feature",
          properties: {
            id: f.id,
            name: f.nameEn,
            selected: f.id === selectedField?.id,
          },
          geometry: f.polygon,
        })),
      });
    }
  }, [fields, selectedField, mapReady]);

  // Smooth fitBounds when switching selectedField
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedField || isDrawing) return;

    const { bbox } = calculatePolygonMetrics(selectedField.polygon);
    map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      { padding: { top: 90, bottom: 130, left: 70, right: 70 }, duration: 950, maxZoom: 15.6 }
    );
  }, [selectedField?.id, mapReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4. Sync Live GEE XYZ Raster Tiles (Real Copernicus pixels only — zero synthetic fallback grids)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const geeSourceId = "ardy-gee-raster";
    const geeLayerId = "ardy-gee-raster-layer";

    // Remove previous GEE tile layer/source cleanly
    if (map.getLayer(geeLayerId)) map.removeLayer(geeLayerId);
    if (map.getSource(geeSourceId)) map.removeSource(geeSourceId);

    if (activeGeeTileUrl && activeLayer !== "true_color") {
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
            "raster-fade-duration": 200,
          },
        },
        "ardy-fields-outline"
      );
    }
  }, [activeGeeTileUrl, activeLayer, rasterMode, layerOpacity, mapReady, selectedField]);

  // 5. Sync interactive polygon draft overlay while drawing
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const draftSrc = map.getSource("ardy-draw-draft") as maplibregl.GeoJSONSource | undefined;
    if (!draftSrc) return;

    const features: Feature[] = [];
    drawCoords.forEach((coord) => {
      features.push({
        type: "Feature",
        properties: {},
        geometry: { type: "Point", coordinates: coord },
      });
    });

    const previewCoords =
      isDrawing && hoverCoord && drawCoords.length > 0
        ? [...drawCoords, hoverCoord]
        : drawCoords;

    if (previewCoords.length >= 2) {
      features.push({
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates:
            previewCoords.length >= 3
              ? [...previewCoords, previewCoords[0]]
              : previewCoords,
        },
      });
    }

    if (previewCoords.length >= 3) {
      features.push({
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [[...previewCoords, previewCoords[0]]],
        },
      });
    }

    draftSrc.setData({ type: "FeatureCollection", features });
  }, [drawCoords, hoverCoord, isDrawing, mapReady]);

  const handleFinishDraw = () => {
    if (drawCoords.length < 3) return;
    const polygon = ensureClosedPolygon(drawCoords);
    onCompletePolygon(polygon);
  };

  const flyToEgyptBasin = (lng: number, lat: number, zoom: number) => {
    mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 1100 });
  };

  // Sync user GPS marker + accuracy halo onto MapLibre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !userLocation) return;
    const src = map.getSource("ardy-user-location") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(
        buildUserLocationGeoJson(userLocation.lng, userLocation.lat, userLocation.accuracy)
      );
    }
  }, [userLocation, mapReady]);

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

  useEffect(() => {
    if (!locationNotice) return;
    const t = window.setTimeout(() => setLocationNotice(null), 5500);
    return () => window.clearTimeout(t);
  }, [locationNotice]);

  return (
    <div className="relative w-full h-[520px] sm:h-[620px] rounded-[28px] overflow-hidden bg-[#0a0f0e] border border-pine/15 shadow-2xl">
      {/* Live MapLibre GL Canvas */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Top-Left HUD Bar: Draw Controls & Egypt Quick Jump */}
      <div className="absolute top-3.5 left-3.5 right-14 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        {!isDrawing ? (
          <button
            type="button"
            onClick={onStartDraw}
            className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-lime hover:bg-cream text-pine font-semibold text-xs shadow-sm transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isAr ? "رسم حقل جديد على الخريطة" : "+ Draw New Field"}</span>
          </button>
        ) : (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 ardy-glass-floating border-lime/50 rounded-2xl px-3.5 py-2 text-xs text-cream">
            <span className="font-mono text-lime font-bold">
              {isAr ? "وضع الرسم:" : "DRAW AOI:"}
            </span>
            <span className="text-cream/85">
              {drawCoords.length < 3
                ? isAr
                  ? `انقر على الخريطة (${drawCoords.length}/3 نقاط على الأقل)`
                  : `Click farmland (${drawCoords.length}/3+ vertices)`
                : draftMetrics
                ? `${drawCoords.length} ${isAr ? "نقاط" : "pts"} • ${formatEgyptianAreaSqm(
                    draftMetrics.areaSqMeters,
                    lang,
                    "full"
                  )}`
                : `${drawCoords.length} ${isAr ? "نقاط" : "pts"}`}
            </span>
            <div className="flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={() => setDrawCoords((prev) => prev.slice(0, -1))}
                disabled={drawCoords.length === 0}
                className="p-1.5 rounded-lg bg-white/10 text-cream hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                title="Undo last vertex"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFinishDraw}
                disabled={drawCoords.length < 3}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-lime text-pine font-bold disabled:opacity-40 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isAr ? "إنهاء وحفظ" : "Complete"}</span>
              </button>
              <button
                type="button"
                onClick={onCancelDraw}
                className="p-1.5 rounded-lg bg-red-500/20 text-red-200 hover:bg-red-500/35 cursor-pointer"
                title="Cancel drawing"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Quick Egypt Basin Jump Chips */}
        <div className="pointer-events-auto hidden md:flex items-center gap-1 ardy-glass-pill rounded-xl p-1 text-[11px] font-mono">
          <Compass className="w-3.5 h-3.5 text-lime mx-1.5 shrink-0" />
          {EGYPT_JUMP_BASINS.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => flyToEgyptBasin(b.lng, b.lat, b.zoom)}
              className="px-2 py-1 rounded-lg text-cream/85 hover:bg-white/[0.12] hover:text-lime transition-colors cursor-pointer"
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* My Current Location */}
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
            userLocation
              ? "bg-lime text-pine font-semibold"
              : "ardy-glass-pill text-cream hover:text-lime"
          }`}
          title={isAr ? "تحديد موقعي الحالي على الخريطة" : "Show my current location"}
        >
          <LocateFixed className="w-3.5 h-3.5" />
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

        {/* Toggle Labels */}
        <button
          type="button"
          onClick={() => setShowPlaceLabels((v) => !v)}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-[11px] font-mono transition-colors cursor-pointer ardy-glass-pill ${
            showPlaceLabels ? "text-cream" : "text-cream/55"
          }`}
          title="Toggle geographic place labels"
        >
          <Eye className="w-3.5 h-3.5 text-lime" />
          <span className="hidden sm:inline">{isAr ? "الأسماء" : "Labels"}</span>
        </button>
      </div>

      {/* Geolocation Error / Status Notice */}
      {locationNotice && (
        <div
          role="status"
          className="absolute top-16 left-3.5 z-20 max-w-sm rounded-xl ardy-glass-floating border-lime/40 px-3.5 py-2 text-xs text-cream flex items-center gap-2"
        >
          <LocateFixed className="w-3.5 h-3.5 text-lime shrink-0" />
          <span>{locationNotice}</span>
        </div>
      )}

      {/* Loading Analysis Overlay Badge (Graceful Shimmer Skeleton Pill) */}
      {loadingAnalysis && (
        <div className="ardy-skeleton-dark absolute top-16 left-3.5 z-20 inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl ardy-glass-pill text-lime font-mono text-xs">
          <span className="ardy-skel-bar h-2 w-7 rounded-full inline-block" aria-hidden="true" />
          <span>
            {isAr
              ? "جاري تحليل بيانات Sentinel-1/2..."
              : "Querying Copernicus Sentinel-1 & 2..."}
          </span>
        </div>
      )}

      {/* Telemetry Overlay Badge (Top-Right under Zoom Controls) */}
      {telemetry && selectedField && !isDrawing && (
        <div className="hidden lg:block absolute top-28 right-3.5 z-10 ardy-glass-floating rounded-2xl p-3.5 text-cream font-mono text-[11px] w-60 space-y-1.5">
          <div className="flex items-center justify-between border-b border-white/[0.10] pb-1.5">
            <span className="text-lime font-bold flex items-center gap-1.5">
              <Satellite className="w-3.5 h-3.5" />
              {telemetry.metadata.source === "gee_live"
                ? activeGeeTileUrl
                  ? "SENTINEL-1/2 LIVE"
                  : "COPERNICUS LIVE"
                : "FEED OFFLINE"}
            </span>
            <span className="text-cream/65">Orbit {telemetry.metadata.orbitNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-cream/70">σ⁰_VV / VH:</span>
            <span className="text-lime font-bold">
              {telemetry.radar.sigma0_vv_db} / {telemetry.radar.sigma0_vh_db} dB
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-cream/70">VSM mᵥ:</span>
            <span className="text-cream font-bold">{telemetry.agronomy.vsm_m3m3} m³/m³</span>
          </div>
          <div className="flex justify-between">
            <span className="text-cream/70">S2 NDVI / NDWI:</span>
            <span className="text-cream font-bold">
              {telemetry.optical.ndvi} / {telemetry.optical.ndwi}
            </span>
          </div>
          <div className="flex justify-between pt-1 border-t border-white/[0.10] text-[10px] text-cream/65">
            <span>Pass: {telemetry.metadata.s1PassDate}</span>
            <span>
              {formatEgyptianAreaFromHectares(telemetry.metadata.areaHectares, lang, "compact")}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Floating Layer Bar + Legend + Opacity */}
      <div className="absolute bottom-3.5 left-3.5 right-3.5 z-10 flex flex-col xl:flex-row items-stretch xl:items-end justify-between gap-2.5 pointer-events-none">
        <div className="flex flex-col gap-2 pointer-events-auto max-w-full">
          {/* Dynamic Color Legend */}
          <div className="ardy-glass-pill rounded-xl px-3.5 py-2 max-w-xl">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="text-[10px] sm:text-[11px] font-mono text-lime font-bold uppercase tracking-wide truncate">
                {isAr ? layerLegend.titleAr : layerLegend.titleEn}
              </span>
              {activeLayer !== "true_color" && (
                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex items-center gap-0.5 rounded-lg bg-white/[0.06] p-0.5 text-[10px] font-mono">
                    <button
                      type="button"
                      onClick={() => setRasterMode("smooth")}
                      className={`px-1.5 py-0.5 rounded-md cursor-pointer ${
                        rasterMode === "smooth"
                          ? "bg-white/[0.16] text-lime font-bold"
                          : "text-cream/65 hover:text-cream"
                      }`}
                    >
                      Smooth
                    </button>
                    <button
                      type="button"
                      onClick={() => setRasterMode("raw")}
                      className={`px-1.5 py-0.5 rounded-md cursor-pointer ${
                        rasterMode === "raw"
                          ? "bg-white/[0.16] text-lime font-bold"
                          : "text-cream/65 hover:text-cream"
                      }`}
                    >
                      10m Raw
                    </button>
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] font-mono text-cream/80 shrink-0">
                    <span>{Math.round(layerOpacity * 100)}%</span>
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={layerOpacity}
                      onChange={(e) => setLayerOpacity(parseFloat(e.target.value))}
                      className="w-16 h-1.5 accent-lime cursor-pointer"
                      aria-label="Raster overlay opacity"
                    />
                  </label>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 text-[9px] sm:text-[10px] font-mono text-cream/80">
              <span className="shrink-0">{layerLegend.min}</span>
              <div
                className="h-2 flex-1 rounded-full border border-white/15"
                style={{ background: layerLegend.gradient }}
              />
              <span className="shrink-0">{layerLegend.max}</span>
            </div>
          </div>

          {/* 5 Satellite Layer Pills */}
          <div className="ardy-glass-pill rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto max-w-full">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 text-[11px] font-mono text-cream/65 uppercase shrink-0">
              <Layers className="w-3.5 h-3.5 text-lime" />
              {isAr ? "الطبقة:" : "Layer:"}
            </span>
            {(
              [
                { id: "true_color", en: "True Color", ar: "صورة حقيقية" },
                { id: "sar_vv", en: "SAR σ⁰ VV", ar: "رادار σ⁰ VV" },
                { id: "vsm", en: "VSM mᵥ", ar: "الرطوبة mᵥ" },
                { id: "ndvi", en: "S2 NDVI", ar: "الغطاء NDVI" },
                { id: "ndwi", en: "S2 NDWI", ar: "الإجهاد NDWI" },
              ] as const
            ).map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={() => onLayerChange(layer.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  activeLayer === layer.id
                    ? "bg-lime text-pine font-bold shadow-xs"
                    : "bg-white/[0.06] text-cream/85 hover:bg-white/[0.14]"
                }`}
              >
                {isAr ? layer.ar : layer.en}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

