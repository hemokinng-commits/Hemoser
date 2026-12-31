import type { GeocodedPlace } from '../types';

const NOMINATIM_BASE = (
  (import.meta.env.VITE_GEOCODING_API_URL as string | undefined)?.trim() ||
  'https://nominatim.openstreetmap.org'
).replace(/\/+$/, '');

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

export function estimateEtaMinutes(distanceKm: number): number {
  // Average urban/highway roadside response speed ~42 km/h + 5 min dispatch prep
  return Math.max(5, Math.round((Math.max(0, distanceKm) / 42) * 60 + 5));
}

export function formatDialablePhone(raw: string | undefined | null): string {
  const value = String(raw || '').trim();
  const hasPlus = value.startsWith('+');
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function formatWhatsappDigits(raw: string | undefined | null): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return digits;
}

export function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export interface GeolocationResult {
  ok: true;
  lat: number;
  lng: number;
  accuracyMeters: number;
}

export interface GeolocationFailure {
  ok: false;
  reason: 'denied' | 'unavailable' | 'timeout' | 'unsupported';
  message: string;
}

export function requestCurrentPosition(): Promise<GeolocationResult | GeolocationFailure> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        reason: 'unsupported',
        message: 'المتصفح الحالي لا يدعم خدمة تحديد الموقع (GPS). يرجى إدخال المدينة أو العنوان يدوياً.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          ok: true,
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Math.round(position.coords.accuracy || 0),
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          resolve({
            ok: false,
            reason: 'denied',
            message: 'تم رفض إذن الوصول إلى الموقع. يمكنك إدخال مدينتك أو عنوانك يدوياً أدناه للبحث عن أقرب ورشة.',
          });
        } else if (error.code === error.TIMEOUT) {
          resolve({
            ok: false,
            reason: 'timeout',
            message: 'انتهت مهلة قراءة إشارة الموقع (GPS). أعد المحاولة أو أدخل العنوان يدوياً.',
          });
        } else {
          resolve({
            ok: false,
            reason: 'unavailable',
            message: 'تعذّر قراءة إحداثيات جهازك حالياً. يرجى إدخال المدينة أو العنوان يدوياً.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}

export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<string> {
  const fallbackLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&accept-language=ar`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return fallbackLabel;

    const data = (await response.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        suburb?: string;
        neighbourhood?: string;
        city?: string;
        town?: string;
        village?: string;
        state?: string;
        country?: string;
      };
    };

    const addr = data.address;
    const parts = [
      addr?.road,
      addr?.suburb || addr?.neighbourhood,
      addr?.city || addr?.town || addr?.village || addr?.state,
      addr?.country,
    ].filter(Boolean);

    if (parts.length > 0) {
      return parts.join('، ');
    }
    return data.display_name?.trim() || fallbackLabel;
  } catch {
    return fallbackLabel;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function geocodeAddress(query: string, signal?: AbortSignal): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Allow direct manual coordinate entry: "lat, lng"
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[,،\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (isValidCoordinatePair(lat, lng)) {
      const label = await reverseGeocode(lat, lng, signal);
      return [{ label, lat, lng }];
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const url = `${NOMINATIM_BASE}/search?format=jsonv2&limit=6&accept-language=ar&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error('تعذّر الاتصال بخدمة البحث عن العناوين.');
    }

    const rows = (await response.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;

    return rows
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!isValidCoordinatePair(lat, lng) || !item.display_name) return null;
        return { label: item.display_name, lat, lng };
      })
      .filter((p): p is GeocodedPlace => p !== null);
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onAbort);
  }
}
