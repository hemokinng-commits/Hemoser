import { estimateEtaMinutes, formatWhatsappDigits, haversineKm, isValidCoordinatePair } from '../lib/geo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CreateWorkshopInput, RadiusKm, Workshop } from '../types';

const LOCAL_WORKSHOPS_KEY = 'truckaid_registered_workshops_v1';
const OVERPASS_TIMEOUT_MS = 25000;
const DEFAULT_OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function getOverpassMirrors(): string[] {
  const custom = (import.meta.env.VITE_OVERPASS_API_URL as string | undefined)
    ?.trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '');
  if (custom && /^https?:\/\//i.test(custom)) {
    return [custom, ...DEFAULT_OVERPASS_MIRRORS.filter((u) => u !== custom)];
  }
  return DEFAULT_OVERPASS_MIRRORS;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function readLocalRegisteredWorkshops(): Workshop[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_WORKSHOPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Workshop[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRegisteredWorkshops(items: Workshop[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_WORKSHOPS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function parsePostGisLocation(raw: unknown, row: Record<string, unknown>): { lat: number; lng: number } | null {
  const latDirect = typeof row.lat === 'number' ? row.lat : Number(row.latitude);
  const lngDirect = typeof row.lng === 'number' ? row.lng : Number(row.longitude);
  if (isValidCoordinatePair(latDirect, lngDirect) && (latDirect !== 0 || lngDirect !== 0)) {
    return { lat: latDirect, lng: lngDirect };
  }

  if (raw && typeof raw === 'object' && Array.isArray((raw as { coordinates?: unknown[] }).coordinates)) {
    const coords = (raw as { coordinates: unknown[] }).coordinates;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (isValidCoordinatePair(lat, lng)) return { lat, lng };
  }

  if (typeof raw === 'string') {
    const match = raw.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (match) {
      const lng = Number(match[1]);
      const lat = Number(match[2]);
      if (isValidCoordinatePair(lat, lng)) return { lat, lng };
    }
  }

  return null;
}

function mapSupabaseWorkshopRow(row: Record<string, unknown>): Workshop | null {
  const coords = parsePostGisLocation(row.location, row);
  if (!coords) return null;

  const id = String(row.id || row.slug || '');
  if (!id) return null;

  const name = String(row.name_ar || row.name_en || row.name || '').trim();
  if (!name) return null;

  const phone = String(row.phone || '').trim();
  const whatsappRaw = String(row.whatsapp || phone).trim();
  const address = String(row.branch_ar || row.branch_en || row.address || '').trim();
  const services = Array.isArray(row.supported_issues)
    ? row.supported_issues.map((v) => String(v))
    : Array.isArray(row.services)
    ? row.services.map((v) => String(v))
    : [];
  const vehicleTypesRaw = Array.isArray(row.supported_categories)
    ? row.supported_categories
    : Array.isArray(row.vehicle_types)
    ? row.vehicle_types
    : ['truck'];
  const vehicleTypes = vehicleTypesRaw.filter(
    (v): v is 'truck' | 'trailer' | 'light' => v === 'truck' || v === 'trailer' || v === 'light'
  );

  return {
    id,
    slug: typeof row.slug === 'string' ? row.slug : undefined,
    name,
    address,
    phone,
    whatsapp: formatWhatsappDigits(whatsappRaw) || undefined,
    lat: coords.lat,
    lng: coords.lng,
    services,
    vehicleTypes: vehicleTypes.length > 0 ? vehicleTypes : ['truck'],
    available: row.is_available !== undefined ? Boolean(row.is_available) : row.available !== false,
    openingHours: typeof row.opening_hours === 'string' ? row.opening_hours : undefined,
    diagnosticFee: Number.isFinite(Number(row.diagnostic_fee)) ? Number(row.diagnostic_fee) : undefined,
    currencyCode: typeof row.currency_code === 'string' ? row.currency_code : undefined,
    rating: Number.isFinite(Number(row.rating)) && Number(row.rating) > 0 ? Number(row.rating) : undefined,
    reviewsCount: Number.isFinite(Number(row.reviews_count)) && Number(row.reviews_count) > 0 ? Number(row.reviews_count) : undefined,
    source: 'supabase',
    isDispatcher: true,
  };
}

export async function fetchSupabaseWorkshops(): Promise<Workshop[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from('workshops').select('*');
    if (error || !Array.isArray(data)) {
      if (error) console.warn('Supabase workshops fetch warning:', error.message);
      return [];
    }
    return data
      .map((row) => mapSupabaseWorkshopRow(row as Record<string, unknown>))
      .filter((w): w is Workshop => w !== null);
  } catch (err) {
    console.warn('Supabase workshops fetch error:', err);
    return [];
  }
}

export async function fetchOverpassWorkshops(
  lat: number,
  lng: number,
  radiusKm: RadiusKm,
  signal?: AbortSignal
): Promise<{ workshops: Workshop[]; error?: string }> {
  const radiusMeters = Math.round(radiusKm * 1000);
  const query = `[out:json][timeout:25];(nwr["shop"="car_repair"](around:${radiusMeters},${lat},${lng});nwr["shop"="tyres"](around:${radiusMeters},${lat},${lng});nwr["shop"="truck_repair"](around:${radiusMeters},${lat},${lng});nwr["amenity"="fuel"](around:${radiusMeters},${lat},${lng});nwr["shop"="car"](around:${radiusMeters},${lat},${lng}););out center;`;

  const mirrors = getOverpassMirrors();
  const mirrorErrors: string[] = [];

  for (const mirrorUrl of mirrors) {
    if (signal?.aborted) {
      return { workshops: [] };
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, OVERPASS_TIMEOUT_MS);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort);

    let host = mirrorUrl;
    try {
      host = new URL(mirrorUrl).hostname;
    } catch {
      // Keep full URL string
    }

    try {
      const response = await fetch(mirrorUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      if (!response.ok) {
        mirrorErrors.push(`${host} (HTTP ${response.status})`);
        continue;
      }

      const payload = (await response.json()) as { elements?: OverpassElement[] };
      const elements = Array.isArray(payload.elements) ? payload.elements : [];

      const workshops: Workshop[] = elements
        .map((el): Workshop | null => {
          const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
          const elLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
          if (elLat === undefined || elLng === undefined || !isValidCoordinatePair(elLat, elLng)) {
            return null;
          }
          const tags = el.tags || {};
          const shopType = String(tags.shop || '').toLowerCase();
          const amenityType = String(tags.amenity || '').toLowerCase();

          const rawName = (tags['name:ar'] || tags.name || tags['name:en'] || tags.brand || '').trim();
          const defaultName =
            shopType === 'tyres'
              ? 'مركز إطارات وبنشر'
              : shopType === 'truck_repair'
              ? 'ورشة صيانة شاحنات'
              : amenityType === 'fuel'
              ? 'محطة وقود وخدمات طريق'
              : shopType === 'car'
              ? 'مركز خدمات سيارات'
              : 'ورشة صيانة وإصلاح مركبات';

          const addressParts = [
            tags['addr:street'],
            tags['addr:suburb'],
            tags['addr:city'],
            tags['addr:country'],
          ].filter(Boolean);

          const phone = (tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '').trim();
          const whatsapp = formatWhatsappDigits(tags['contact:whatsapp'] || phone);
          const services: string[] = [];
          if (shopType === 'tyres') services.push('tire');
          else if (shopType === 'truck_repair') services.push('tire', 'towing', 'other');
          else if (amenityType === 'fuel') services.push('fuel');
          else services.push('other');

          const vehicleTypes: ('truck' | 'trailer' | 'light')[] =
            shopType === 'truck_repair' || shopType === 'tyres'
              ? ['truck', 'trailer']
              : ['light', 'truck'];

          return {
            id: `osm-${el.type}-${el.id}`,
            slug: `osm-${el.type}-${el.id}`,
            name: rawName || defaultName,
            address: addressParts.join('، ') || '',
            phone,
            whatsapp: whatsapp || undefined,
            lat: elLat,
            lng: elLng,
            services,
            vehicleTypes,
            available: true,
            openingHours: tags.opening_hours?.trim() || undefined,
            source: 'overpass',
            isDispatcher: false,
          };
        })
        .filter((w): w is Workshop => w !== null);

      return { workshops };
    } catch (err) {
      if (signal?.aborted) {
        return { workshops: [] };
      }
      if (timedOut) {
        mirrorErrors.push(`${host} (انتهت المهلة 25ث)`);
      } else {
        const msg = err instanceof Error ? err.message : 'خطأ شبكة';
        mirrorErrors.push(`${host} (${msg})`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  return {
    workshops: [],
    error: `تعذّر الاتصال بجميع سيرفرات خريطة الورش (${mirrors.length} سيرفرات): ${mirrorErrors.join(' · ')}`,
  };
}

export interface NearbyWorkshopsResult {
  workshops: Workshop[];
  networkError?: string;
  usedSources: string[];
}

export async function findNearbyWorkshops(
  driverLat: number,
  driverLng: number,
  radiusKm: RadiusKm,
  signal?: AbortSignal
): Promise<NearbyWorkshopsResult> {
  const [dbList, osmResult] = await Promise.all([
    fetchSupabaseWorkshops(),
    fetchOverpassWorkshops(driverLat, driverLng, radiusKm, signal),
  ]);
  const localList = readLocalRegisteredWorkshops();

  const usedSources: string[] = [];
  if (dbList.length > 0) usedSources.push('Supabase');
  if (localList.length > 0) usedSources.push('سجل محلي');
  if (osmResult.workshops.length > 0) usedSources.push('OpenStreetMap');

  // Deduplicate preferring Supabase -> Local registered -> Overpass
  const mergedMap = new Map<string, Workshop>();
  const addUnique = (item: Workshop) => {
    const key = item.slug || item.id;
    if (!mergedMap.has(key)) {
      mergedMap.set(key, item);
    }
  };

  dbList.forEach(addUnique);
  localList.forEach(addUnique);
  osmResult.workshops.forEach(addUnique);

  const withinRadius = Array.from(mergedMap.values())
    .map((w) => {
      const distanceKm = haversineKm(driverLat, driverLng, w.lat, w.lng);
      return {
        ...w,
        distanceKm,
        etaMinutes: estimateEtaMinutes(distanceKm),
      };
    })
    .filter((w) => w.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 60);

  return {
    workshops: withinRadius,
    networkError: osmResult.error && withinRadius.length === 0 ? osmResult.error : undefined,
    usedSources,
  };
}

export async function registerWorkshop(
  input: CreateWorkshopInput
): Promise<{ workshop: Workshop; persistedToRemote: boolean; error?: string }> {
  const slug = `reg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const cleanPhone = input.phone.trim();
  const cleanWhatsapp = formatWhatsappDigits(input.whatsapp || cleanPhone);

  const localWorkshop: Workshop = {
    id: slug,
    slug,
    name: input.name.trim(),
    address: input.address.trim(),
    phone: cleanPhone,
    whatsapp: cleanWhatsapp || undefined,
    lat: input.lat,
    lng: input.lng,
    services: input.services,
    vehicleTypes: input.vehicleTypes,
    available: true,
    openingHours: input.openingHours?.trim() || undefined,
    diagnosticFee: input.diagnosticFee,
    currencyCode: input.currencyCode,
    source: 'local_registered',
    isDispatcher: true,
  };

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('workshops')
        .insert({
          slug,
          name_ar: localWorkshop.name,
          name_en: localWorkshop.name,
          branch_ar: localWorkshop.address,
          branch_en: localWorkshop.address,
          verified: true,
          is_available: true,
          diagnostic_fee: localWorkshop.diagnosticFee ?? 0,
          currency_code: localWorkshop.currencyCode || 'USD',
          phone: localWorkshop.phone,
          whatsapp: localWorkshop.whatsapp || '',
          unit_plate: `REG-${String(Date.now()).slice(-4)}`,
          supported_categories: localWorkshop.vehicleTypes.filter((v) => v === 'truck' || v === 'trailer'),
          supported_issues: localWorkshop.services,
          location: `SRID=4326;POINT(${localWorkshop.lng} ${localWorkshop.lat})`,
        })
        .select('*')
        .single();

      if (!error && data) {
        const mapped = mapSupabaseWorkshopRow(data as Record<string, unknown>);
        if (mapped) {
          return { workshop: mapped, persistedToRemote: true };
        }
      }
      if (error) {
        console.warn('Supabase registerWorkshop warning:', error.message);
      }
    } catch (err) {
      console.warn('Supabase registerWorkshop error:', err);
    }
  }

  // Persist locally so the workshop remains available after reload without a backend
  const existing = readLocalRegisteredWorkshops();
  writeLocalRegisteredWorkshops([localWorkshop, ...existing]);
  return {
    workshop: localWorkshop,
    persistedToRemote: false,
    error: isSupabaseConfigured ? 'تم الحفظ محلياً مؤقتاً لتعذّر الوصول إلى الخادم.' : undefined,
  };
}
