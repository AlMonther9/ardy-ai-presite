"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Plus, Minus, Crosshair } from "lucide-react";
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

interface LandingMapPreviewProps {
  field: FieldRecord | null;
  telemetry: FieldTelemetryResponse | null;
  activeLayer: MapLayerId;
  rasterMode: RasterRenderMode;
  lang: "en" | "ar";
}

export default function LandingMapPreview({
  field,
  telemetry,
  activeLayer,
  rasterMode,
  lang,
}: LandingMapPreviewProps) {
  const isAr = lang === "ar";
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const activeGeeTileUrl = useMemo(() => {
    if (!telemetry || activeLayer === "true_color") return null;
    const src =
      rasterMode === "raw" && telemetry.tileLayers.raw
        ? telemetry.tileLayers.raw
        : telemetry.tileLayers;
    switch (activeLayer) {
      case "sar_vv":
        return src.sarVvUrl ?? telemetry.tileLayers.sarVvUrl;
      case "vsm":
        return src.vsmUrl ?? telemetry.tileLayers.vsmUrl;
      case "ndvi":
        return src.ndviUrl ?? telemetry.tileLayers.ndviUrl;
      case "ndwi":
        return src.ndwiUrl ?? telemetry.tileLayers.ndwiUrl;
    }
  }, [telemetry, activeLayer, rasterMode]);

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
      scrollZoom: false,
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
        ],
      },
      center: field ? field.centroid : [32.726725, 26.14895],
      zoom: 14.6,
      maxZoom: 18.5,
      minZoom: 5,
    });

    const onStyleReady = () => {
      if (map.getSource("landing-field")) return;

      map.addSource("landing-field", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "landing-field-glow",
        type: "line",
        source: "landing-field",
        paint: {
          "line-color": "#c3db5f",
          "line-width": 8,
          "line-opacity": 0.26,
          "line-blur": 4,
        },
      });

      map.addLayer({
        id: "landing-field-outline",
        type: "line",
        source: "landing-field",
        paint: {
          "line-color": "#f9f4ee",
          "line-width": 2.4,
          "line-dasharray": [3, 2],
        },
      });

      setMapReady(true);
    };

    map.on("style.load", onStyleReady);
    map.on("load", onStyleReady);

    mapRef.current = map;
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync polygon, marker, and camera bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !field) return;

    const src = map.getSource("landing-field") as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { id: field.id },
            geometry: field.polygon,
          },
        ],
      });
    }

    markerRef.current?.remove();
    const el = document.createElement("div");
    el.className = "flex flex-col items-center pointer-events-none select-none";
    el.innerHTML = `
      <span style="
        display:inline-flex;align-items:center;justify-content:center;
        width:26px;height:26px;border-radius:9999px;
        background:#c3db5f;color:#00292d;border:1.5px solid #00292d;
        box-shadow:0 4px 16px rgba(0,0,0,0.45);font-size:11px;font-weight:700;
      ">✦</span>
      <span style="
        margin-top:4px;padding:3px 9px;border-radius:10px;
        background:rgba(15,19,18,0.66);backdrop-filter:blur(12px);
        border:1px solid rgba(195,219,95,0.60);color:#f9f4ee;
        font-size:11px;font-weight:600;white-space:nowrap;
        box-shadow:0 4px 14px rgba(0,0,0,0.4);
      ">${isAr ? field.nameAr : field.nameEn.split("(")[0].trim()}</span>
      <span style="
        margin-top:2px;color:rgba(249,244,238,0.9);font-size:10px;
        font-family:monospace;text-shadow:0 1px 6px rgba(0,0,0,0.95);
      ">${getCropLabel(field.cropType, lang)} • ${formatEgyptianAreaSqm(
        getExactPolygonAreaSqm(field.polygon, field.areaFeddans),
        lang,
        "compact"
      )}</span>
    `;
    markerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat(field.centroid)
      .addTo(map);

    const { bbox } = calculatePolygonMetrics(field.polygon);
    map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {
        padding: { top: 90, bottom: 135, left: 90, right: 90 },
        duration: 850,
        maxZoom: 15.1,
      }
    );
  }, [field, mapReady, isAr, lang]);

  // Sync live GEE tile layer (Smooth or Raw 10m)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const srcId = "landing-gee-raster";
    const layerId = "landing-gee-raster-layer";
    if (map.getLayer(layerId)) map.removeLayer(layerId);
    if (map.getSource(srcId)) map.removeSource(srcId);

    if (activeGeeTileUrl && activeLayer !== "true_color") {
      map.addSource(srcId, {
        type: "raster",
        tiles: [activeGeeTileUrl],
        tileSize: 256,
      });
      map.addLayer(
        {
          id: layerId,
          type: "raster",
          source: srcId,
          paint: {
            "raster-opacity": 0.86,
            "raster-resampling": rasterMode === "raw" ? "nearest" : "linear",
            "raster-fade-duration": 220,
          },
        },
        "landing-field-glow"
      );
    }
  }, [activeGeeTileUrl, activeLayer, rasterMode, mapReady]);

  const handleRecenter = () => {
    if (!mapRef.current || !field) return;
    const { bbox } = calculatePolygonMetrics(field.polygon);
    mapRef.current.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      { padding: { top: 90, bottom: 135, left: 90, right: 90 }, duration: 650, maxZoom: 15.1 }
    );
  };

  return (
    <div className="relative w-full h-full bg-[#0a0f0e]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Compact Top-Right-Under-Status Smoked-Glass Map Zoom Controls */}
      <div className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 flex-col gap-1.5">
        <button
          type="button"
          onClick={handleRecenter}
          title={isAr ? "توسيط الحقل" : "Recenter basin"}
          className="w-8 h-8 rounded-xl ardy-glass-pill text-cream hover:text-lime flex items-center justify-center transition-colors cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
        <div className="flex flex-col rounded-xl ardy-glass-pill overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="Zoom in map preview"
            className="w-8 h-8 text-cream hover:text-lime hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span className="h-px w-full bg-white/15" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="Zoom out map preview"
            className="w-8 h-8 text-cream hover:text-lime hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

