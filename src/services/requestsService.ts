import { estimateEtaMinutes, haversineKm } from '../lib/geo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  CreateRequestInput,
  RequestStatus,
  RoadsideRequest,
  Workshop,
} from '../types';
import { notifyDispatcher } from './notificationsService';

const LOCAL_REQUESTS_KEY = 'truckaid_roadside_requests_v2';
const BROADCAST_CHANNEL_NAME = 'truckaid_requests_realtime';

const getBroadcastChannel = (): BroadcastChannel | null => {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  } catch {
    return null;
  }
};

function readLocalRequests(): RoadsideRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RoadsideRequest[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRequests(items: RoadsideRequest[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(items));
  } catch {
    // Handle storage quota gracefully
  }
}

const LOCAL_EVENT_NAME = 'truckaid_requests_event';

function emitLocalBroadcast(event: { type: 'created' | 'updated'; request: RoadsideRequest }): void {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(LOCAL_EVENT_NAME, { detail: event }));
    } catch {
      // Ignore event errors
    }
  }
  const channel = getBroadcastChannel();
  if (!channel) return;
  try {
    channel.postMessage(event);
    channel.close();
  } catch {
    // Ignore channel errors
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mapDbRowToRequest(row: Record<string, unknown>): RoadsideRequest | null {
  const id = String(row.order_code || row.id || '');
  if (!id) return null;

  const statusRaw = String(row.status || 'new');
  const statusMap: Record<string, RequestStatus> = {
    new: 'new',
    received: 'new',
    accepted: 'accepted',
    en_route: 'en_route',
    repairing: 'en_route',
    completed: 'completed',
    cancelled: 'cancelled',
    rejected: 'cancelled',
  };

  let lat = Number(row.lat ?? 0);
  let lng = Number(row.lng ?? 0);
  if ((!lat && !lng) && typeof row.driver_location === 'string') {
    const m = row.driver_location.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (m) {
      lng = Number(m[1]);
      lat = Number(m[2]);
    }
  }

  let partInspection: RoadsideRequest['partInspection'] = null;
  if (row.part_inspection && typeof row.part_inspection === 'object') {
    partInspection = row.part_inspection as RoadsideRequest['partInspection'];
  } else if (typeof row.part_inspection === 'string') {
    try {
      partInspection = JSON.parse(row.part_inspection) as RoadsideRequest['partInspection'];
    } catch {
      partInspection = null;
    }
  }

  return {
    id,
    driverName: String(row.driver_name || ''),
    driverPhone: String(row.driver_phone || ''),
    lat,
    lng,
    address: String(row.location_label || row.address || ''),
    serviceType: (row.service_type || row.issue_code || 'other') as RoadsideRequest['serviceType'],
    description: String(row.notes || row.description || ''),
    vehicleInfo: row.vehicle_info ? String(row.vehicle_info) : undefined,
    photoDataUrl: typeof row.photo_url === 'string' ? row.photo_url : null,
    partInspection,
    status: statusMap[statusRaw] || 'new',
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
    assignedDispatcherId: row.assigned_dispatcher_id
      ? String(row.assigned_dispatcher_id)
      : row.workshop_id
      ? String(row.workshop_id)
      : null,
    assignedDispatcherName: row.assigned_dispatcher_name ? String(row.assigned_dispatcher_name) : null,
    assignedTechnicianName: row.technician_name ? String(row.technician_name) : null,
    assignedTechnicianPhone: row.technician_phone ? String(row.technician_phone) : null,
    distanceKm: Number.isFinite(Number(row.distance_km)) ? Number(row.distance_km) : null,
    etaMinutes: Number.isFinite(Number(row.eta_minutes)) ? Number(row.eta_minutes) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
  };
}

export async function getAllRequests(): Promise<RoadsideRequest[]> {
  const local = readLocalRequests();

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('service_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (!error && Array.isArray(data)) {
        const remote = data
          .map((row) => mapDbRowToRequest(row as Record<string, unknown>))
          .filter((r): r is RoadsideRequest => r !== null);

        const merged = new Map<string, RoadsideRequest>();
        remote.forEach((r) => merged.set(r.id, r));
        local.forEach((r) => {
          if (!merged.has(r.id)) merged.set(r.id, r);
        });
        return Array.from(merged.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
    } catch (err) {
      console.warn('Supabase getAllRequests warning:', err);
    }
  }

  return local.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function assignNearestDispatcher(
  lat: number,
  lng: number,
  availableWorkshops: Workshop[]
): { dispatcher: Workshop | null; distanceKm: number | null; etaMinutes: number | null } {
  const candidates = availableWorkshops.filter((w) => w.available);
  if (candidates.length === 0) {
    return { dispatcher: null, distanceKm: null, etaMinutes: null };
  }

  const ranked = candidates
    .map((ws) => ({
      ws,
      km: haversineKm(lat, lng, ws.lat, ws.lng),
    }))
    .sort((a, b) => a.km - b.km);

  const best = ranked[0];
  return {
    dispatcher: best.ws,
    distanceKm: best.km,
    etaMinutes: estimateEtaMinutes(best.km),
  };
}

export async function createRoadsideRequest(
  input: CreateRequestInput,
  availableWorkshops: Workshop[]
): Promise<{
  request: RoadsideRequest;
  notificationSummary: string;
  persistedRemote: boolean;
  remoteError?: string;
}> {
  const { dispatcher, distanceKm, etaMinutes } = assignNearestDispatcher(
    input.lat,
    input.lng,
    availableWorkshops
  );

  const requestId = `REQ-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
  const nowIso = new Date().toISOString();

  const request: RoadsideRequest = {
    id: requestId,
    driverName: input.driverName.trim(),
    driverPhone: input.driverPhone.trim(),
    lat: input.lat,
    lng: input.lng,
    address: input.address.trim(),
    serviceType: input.serviceType,
    description: input.description.trim(),
    vehicleInfo: input.vehicleInfo?.trim() || undefined,
    photoDataUrl: input.photoDataUrl || null,
    partInspection: input.partInspection || null,
    status: 'new',
    createdAt: nowIso,
    updatedAt: nowIso,
    assignedDispatcherId: dispatcher?.id || null,
    assignedDispatcherName: dispatcher?.name || null,
    assignedTechnicianName: null,
    assignedTechnicianPhone: dispatcher?.phone || null,
    distanceKm,
    etaMinutes,
  };

  // Persist locally immediately so UI updates with zero latency & survives refresh
  const existing = readLocalRequests();
  writeLocalRequests([request, ...existing.filter((r) => r.id !== request.id)]);
  emitLocalBroadcast({ type: 'created', request });

  let persistedRemote = false;
  let remoteError: string | undefined;

  if (isSupabaseConfigured && supabase) {
    try {
      const basePayload: Record<string, unknown> = {
        order_code: request.id,
        driver_name: request.driverName,
        driver_phone: request.driverPhone,
        location_label: request.address,
        driver_location: `SRID=4326;POINT(${request.lng} ${request.lat})`,
        service_type: request.serviceType,
        notes: request.description,
        vehicle_info: request.vehicleInfo || null,
        photo_url: request.photoDataUrl || null,
        part_inspection: request.partInspection || null,
        distance_km: request.distanceKm ?? 0,
        eta_minutes: request.etaMinutes ?? 15,
        status: request.status,
      };
      if (dispatcher && UUID_REGEX.test(dispatcher.id)) {
        basePayload.workshop_id = dispatcher.id;
      }

      const { error } = await supabase.from('service_requests').insert(basePayload);
      if (!error) {
        persistedRemote = true;
      } else {
        const msg = error.message || '';
        const looksLikeSchemaMismatch =
          /column|enum|invalid input value|null value|not-null|constraint/i.test(msg);

        if (looksLikeSchemaMismatch) {
          // Minimal compatible retry without newer optional columns
          const minimalPayload: Record<string, unknown> = {
            order_code: request.id,
            driver_name: request.driverName,
            driver_phone: request.driverPhone,
            location_label: request.address,
            driver_location: `SRID=4326;POINT(${request.lng} ${request.lat})`,
            notes: request.description,
            photo_url: request.photoDataUrl || null,
            distance_km: request.distanceKm ?? 0,
            eta_minutes: request.etaMinutes ?? 15,
            status: request.status,
          };
          if (dispatcher && UUID_REGEX.test(dispatcher.id)) {
            minimalPayload.workshop_id = dispatcher.id;
          }

          const retryMinimal = await supabase.from('service_requests').insert(minimalPayload);
          if (!retryMinimal.error) {
            persistedRemote = true;
          } else {
            // Legacy schema fallback (e.g., enum status='received' & required legacy columns)
            const cityGuess = request.address.split(',')[0]?.trim() || request.address;
            const legacyPayload: Record<string, unknown> = {
              order_code: request.id,
              invoice_number: `INV-${request.id.replace(/^REQ-/, '')}`,
              driver_name: request.driverName,
              driver_phone: request.driverPhone,
              city: cityGuess,
              location_label: request.address,
              driver_location: `SRID=4326;POINT(${request.lng} ${request.lat})`,
              asset_category: 'truck',
              issue_code: request.serviceType,
              notes: request.description,
              photo_url: request.photoDataUrl || null,
              diagnostic_fee: dispatcher?.diagnosticFee ?? 0,
              currency_code: dispatcher?.currencyCode || 'USD',
              distance_km: request.distanceKm ?? 0,
              eta_minutes: request.etaMinutes ?? 15,
              status: 'received',
            };
            if (dispatcher && UUID_REGEX.test(dispatcher.id)) {
              legacyPayload.workshop_id = dispatcher.id;
            }

            const retryLegacy = await supabase.from('service_requests').insert(legacyPayload);
            if (!retryLegacy.error) {
              persistedRemote = true;
            } else {
              remoteError = retryLegacy.error.message || retryMinimal.error.message || msg;
              console.warn('Supabase insert request legacy fallback warning:', remoteError);
            }
          }
        } else {
          remoteError = msg;
          console.warn('Supabase insert request warning:', msg);
        }
      }
    } catch (err) {
      remoteError = err instanceof Error ? err.message : 'Supabase insert error';
      console.warn('Supabase insert request error:', err);
    }
  }

  // Trigger instant dispatcher notification hook (in-app + optional EmailJS/Webhook)
  const notification = await notifyDispatcher({
    requestId: request.id,
    dispatcherId: request.assignedDispatcherId,
    dispatcherName: request.assignedDispatcherName,
    dispatcherPhone: dispatcher?.phone || null,
    driverName: request.driverName,
    driverPhone: request.driverPhone,
    serviceType: request.serviceType,
    address: request.address,
    lat: request.lat,
    lng: request.lng,
    createdAt: request.createdAt,
  });

  return {
    request,
    notificationSummary: notification.channelHint,
    persistedRemote,
    remoteError,
  };
}

export async function updateRoadsideRequestStatus(
  requestId: string,
  status: RequestStatus,
  meta?: {
    technicianName?: string;
    technicianPhone?: string;
    rejectionReason?: string;
  },
  fallbackRequest?: RoadsideRequest
): Promise<RoadsideRequest | null> {
  const existing = readLocalRequests();
  const baseItem = existing.find((item) => item.id === requestId) || fallbackRequest || null;
  let updated: RoadsideRequest | null = null;
  const nowIso = new Date().toISOString();

  if (baseItem) {
    updated = {
      ...baseItem,
      status,
      updatedAt: nowIso,
      assignedTechnicianName:
        meta?.technicianName !== undefined
          ? meta.technicianName.trim() || baseItem.assignedTechnicianName
          : baseItem.assignedTechnicianName,
      assignedTechnicianPhone:
        meta?.technicianPhone !== undefined
          ? meta.technicianPhone.trim() || baseItem.assignedTechnicianPhone
          : baseItem.assignedTechnicianPhone,
      rejectionReason:
        meta?.rejectionReason !== undefined
          ? meta.rejectionReason.trim() || null
          : baseItem.rejectionReason,
    };

    const next = existing.some((item) => item.id === requestId)
      ? existing.map((item) => (item.id === requestId ? updated! : item))
      : [updated, ...existing];

    writeLocalRequests(next);
    emitLocalBroadcast({ type: 'updated', request: updated });
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const matchCol = UUID_REGEX.test(requestId) ? 'id' : 'order_code';
      const richUpdates: Record<string, unknown> = {
        status,
        updated_at: nowIso,
      };
      if (meta?.technicianName !== undefined) richUpdates.technician_name = meta.technicianName.trim() || null;
      if (meta?.technicianPhone !== undefined) richUpdates.technician_phone = meta.technicianPhone.trim() || null;
      if (meta?.rejectionReason !== undefined) richUpdates.rejection_reason = meta.rejectionReason.trim() || null;

      const { error } = await supabase
        .from('service_requests')
        .update(richUpdates)
        .eq(matchCol, requestId);

      if (error) {
        const legacyStatusMap: Record<RequestStatus, string> = {
          new: 'received',
          accepted: 'en_route',
          en_route: 'en_route',
          completed: 'completed',
          cancelled: 'rejected',
        };
        const needsLegacyStatus = /enum|invalid input value/i.test(error.message || '');
        const fallbackUpdates: Record<string, unknown> = {
          status: needsLegacyStatus ? legacyStatusMap[status] : status,
          updated_at: nowIso,
        };
        const retry = await supabase
          .from('service_requests')
          .update(fallbackUpdates)
          .eq(matchCol, requestId);
        if (retry.error) {
          console.warn('Supabase status update warning:', retry.error.message);
        }
      }
    } catch (err) {
      console.warn('Supabase status update warning:', err);
    }
  }

  return updated;
}

export function subscribeToRequests(
  onUpdate: (event?: { type: 'created' | 'updated'; request?: RoadsideRequest }) => void
): () => void {
  const cleanups: Array<() => void> = [];

  // 0) Same-tab real-time event (BroadcastChannel & storage do NOT fire in the originating tab)
  const onLocalEvent = (e: Event) => {
    const custom = e as CustomEvent<{ type: 'created' | 'updated'; request: RoadsideRequest }>;
    if (custom.detail) {
      onUpdate(custom.detail);
    }
  };
  window.addEventListener(LOCAL_EVENT_NAME, onLocalEvent);
  cleanups.push(() => window.removeEventListener(LOCAL_EVENT_NAME, onLocalEvent));

  // 1) Cross-tab real-time channel (works immediately even without a backend!)
  const channel = getBroadcastChannel();
  if (channel) {
    channel.onmessage = (e: MessageEvent<{ type: 'created' | 'updated'; request: RoadsideRequest }>) => {
      onUpdate(e.data);
    };
    cleanups.push(() => {
      try {
        channel.close();
      } catch {
        // Ignore close errors
      }
    });
  }

  // 2) Fallback storage event for older browsers
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_REQUESTS_KEY) {
      onUpdate();
    }
  };
  window.addEventListener('storage', onStorage);
  cleanups.push(() => window.removeEventListener('storage', onStorage));

  // 3) Supabase Realtime postgres_changes when configured
  if (isSupabaseConfigured && supabase) {
    const rtChannel = supabase
      .channel('truckaid-service-requests-rt')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'service_requests' },
        (payload) => {
          const mapped = payload.new
            ? mapDbRowToRequest(payload.new as Record<string, unknown>)
            : null;
          onUpdate({
            type: payload.eventType === 'INSERT' ? 'created' : 'updated',
            request: mapped || undefined,
          });
        }
      )
      .subscribe();

    cleanups.push(() => {
      void supabase?.removeChannel(rtChannel);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
