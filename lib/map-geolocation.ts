import type { FeatureCollection, Point, Polygon } from "geojson";

/**
 * Generates a geodesic circular GeoJSON Polygon around [lng, lat]
 * to visualize GPS accuracy radius on MapLibre without pulsing animations.
 */
export function buildUserLocationGeoJson(
  lng: number,
  lat: number,
  accuracyMeters: number
): FeatureCollection<Point | Polygon> {
  const clampedRadius = Math.max(12, Math.min(2500, accuracyMeters || 35));
  const steps = 48;
  const earthRadius = 6378137;
  const latRad = (lat * Math.PI) / 180;
  const ring: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    const dLat = (clampedRadius * Math.cos(theta)) / earthRadius;
    const dLng = (clampedRadius * Math.sin(theta)) / (earthRadius * Math.cos(latRad));
    ring.push([lng + (dLng * 180) / Math.PI, lat + (dLat * 180) / Math.PI]);
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { kind: "accuracy" },
        geometry: {
          type: "Polygon",
          coordinates: [ring],
        },
      },
      {
        type: "Feature",
        properties: { kind: "point" },
        geometry: {
          type: "Point",
          coordinates: [lng, lat],
        },
      },
    ],
  };
}

export function getGeolocationErrorMessage(
  err: GeolocationPositionError | null,
  lang: "en" | "ar"
): string {
  const isAr = lang === "ar";
  if (!err) {
    return isAr
      ? "متصفحك لا يدعم تحديد الموقع الجغرافي."
      : "Geolocation is not supported by this browser.";
  }
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return isAr
        ? "تم رفض إذن الموقع — يرجى تفعيل الموقع الجغرافي من إعدادات المتصفح."
        : "Location access was denied — enable location permission in your browser.";
    case err.POSITION_UNAVAILABLE:
      return isAr
        ? "تعذّر تحديد موقعك الحالي حالياً. تأكد من تفعيل خدمة الموقع (GPS)."
        : "Your current location is unavailable right now. Check GPS / network services.";
    case err.TIMEOUT:
      return isAr
        ? "انتهت مهلة تحديد الموقع. حاول مرة أخرى."
        : "Location request timed out. Please try again.";
    default:
      return isAr
        ? "تعذّر قراءة موقعك الحالي."
        : "Unable to determine your current location.";
  }
}

