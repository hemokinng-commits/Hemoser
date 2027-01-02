import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Box,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  PhoneCall,
  Plus,
  Search,
  Star,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { DispatcherInbox } from './components/DispatcherInbox';
import { DriverTimeline } from './components/DriverTimeline';
import { LiveMap } from './components/LiveMap';
import { PartInspector3D } from './components/PartInspector3D';
import { RegisterWorkshopModal } from './components/RegisterWorkshopModal';
import { RoadsideRequestModal } from './components/RoadsideRequestModal';
import {
  formatDialablePhone,
  formatWhatsappDigits,
  geocodeAddress,
  requestCurrentPosition,
  reverseGeocode,
} from './lib/geo';
import { playDispatchAlertTone } from './services/notificationsService';
import {
  createRoadsideRequest,
  getAllRequests,
  subscribeToRequests,
  updateRoadsideRequestStatus,
} from './services/requestsService';
import { findNearbyWorkshops } from './services/workshopsService';
import {
  RADIUS_OPTIONS,
  SERVICE_TYPE_LABELS,
  type ActiveTab,
  type CreateRequestInput,
  type DriverLocation,
  type GeoStatus,
  type GeocodedPlace,
  type PartInspectionAttachment,
  type RadiusKm,
  type RequestStatus,
  type RoadsideRequest,
  type ServiceType,
  type Workshop,
} from './types';

const SOURCE_LABELS: Record<Workshop['source'], string> = {
  supabase: 'موثّقة',
  local_registered: 'مسجّلة',
  overpass: 'OpenStreetMap',
};

function BrandLogo() {
  return (
    <div className="w-9 h-9 rounded-xl bg-[#F59E0B] text-[#0F172A] flex items-center justify-center shrink-0">
      <Truck className="w-5 h-5" />
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('nearby');

  // Real Driver Location State (zero hardcoded coordinates)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle');
  const [geoMessage, setGeoMessage] = useState<string>('');
  const [driverLocation, setDriverLocation] = useState<DriverLocation | null>(null);

  // Manual Address Fallback Search
  const [manualQuery, setManualQuery] = useState('');
  const [manualSearching, setManualSearching] = useState(false);
  const [manualResults, setManualResults] = useState<GeocodedPlace[]>([]);
  const [manualError, setManualError] = useState<string | null>(null);

  // Nearby Workshops State
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(25);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [workshopsLoading, setWorkshopsLoading] = useState(false);
  const [workshopsError, setWorkshopsError] = useState<string | null>(null);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<string | null>(null);
  const workshopsAbortRef = useRef<AbortController | null>(null);

  // Requests & Realtime State
  const [requests, setRequests] = useState<RoadsideRequest[]>([]);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [pendingPartInspection, setPendingPartInspection] =
    useState<PartInspectionAttachment | null>(null);

  // Toast Feedback & Persistent Dispatcher Alert
  const [toast, setToast] = useState<string | null>(null);
  const [unseenAlert, setUnseenAlert] = useState<RoadsideRequest | null>(null);
  const alertedIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Enforce Arabic RTL layout cleanly
  useEffect(() => {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
    document.title = 'تراك إيد العالمي — أقرب ورشة ومساعدة على الطريق';
  }, []);

  // Load requests & subscribe to real-time updates (Supabase Realtime + BroadcastChannel + same-tab events)
  const refreshRequests = useCallback(async () => {
    const list = await getAllRequests();
    setRequests(list);
  }, []);

  useEffect(() => {
    void refreshRequests();
    const unsubscribe = subscribeToRequests((event) => {
      void refreshRequests();
      if (event?.type === 'created' && event.request) {
        const req = event.request;
        if (alertedIdsRef.current.has(req.id)) return;
        alertedIdsRef.current.add(req.id);
        playDispatchAlertTone();
        setUnseenAlert(req);
        showToast(
          `إشعار فوري للدسباتشر: طلب جديد (${SERVICE_TYPE_LABELS[req.serviceType]}) من ${req.driverName}`
        );
      }
    });
    return unsubscribe;
  }, [refreshRequests, showToast]);

  // Locate driver automatically on app start with enableHighAccuracy
  const locateDriver = useCallback(async () => {
    setGeoStatus('locating');
    setGeoMessage('جاري تحديد موقعك بدقة عبر GPS...');
    setManualError(null);

    const pos = await requestCurrentPosition();
    if (!pos.ok) {
      setGeoStatus(pos.reason);
      setGeoMessage(pos.message);
      return;
    }

    setDriverLocation({
      lat: pos.lat,
      lng: pos.lng,
      address: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`,
      source: 'gps',
      accuracyMeters: pos.accuracyMeters,
    });
    setGeoStatus('ready');
    setGeoMessage('');

    const resolvedAddress = await reverseGeocode(pos.lat, pos.lng);
    setDriverLocation((prev) =>
      prev && prev.lat === pos.lat && prev.lng === pos.lng
        ? { ...prev, address: resolvedAddress }
        : prev
    );
  }, []);

  useEffect(() => {
    void locateDriver();
  }, [locateDriver]);

  // Fetch & sort nearby real workshops whenever location or radius changes
  const loadNearbyWorkshops = useCallback(async (loc: DriverLocation, radius: RadiusKm) => {
    workshopsAbortRef.current?.abort();
    const controller = new AbortController();
    workshopsAbortRef.current = controller;

    setWorkshopsLoading(true);
    setWorkshopsError(null);

    const result = await findNearbyWorkshops(loc.lat, loc.lng, radius, controller.signal);
    if (controller.signal.aborted) return;

    setWorkshops(result.workshops);
    setWorkshopsError(result.networkError || null);
    setSelectedWorkshopId((prev) =>
      prev && result.workshops.some((w) => w.id === prev)
        ? prev
        : result.workshops[0]?.id || null
    );
    setWorkshopsLoading(false);
  }, []);

  useEffect(() => {
    if (!driverLocation) return;
    void loadNearbyWorkshops(driverLocation, radiusKm);
    return () => {
      workshopsAbortRef.current?.abort();
    };
  }, [driverLocation, radiusKm, loadNearbyWorkshops]);

  const handleManualAddressSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = manualQuery.trim();
    if (query.length < 2) {
      setManualError('يرجى إدخال اسم المدينة أو العنوان أو الإحداثيات.');
      return;
    }

    setManualSearching(true);
    setManualError(null);
    setManualResults([]);

    try {
      const results = await geocodeAddress(query);
      if (results.length === 0) {
        setManualError('لم يتم العثور على نتائج مطابقة. جرّب صياغة أخرى أو أدخل الإحداثيات بصيغة lat, lng.');
      } else {
        setManualResults(results);
      }
    } catch {
      setManualError('حدث خطأ في الشبكة أثناء البحث عن العنوان. تحقق من اتصالك وأعد المحاولة.');
    } finally {
      setManualSearching(false);
    }
  };

  const handleSelectManualPlace = (place: GeocodedPlace) => {
    setDriverLocation({
      lat: place.lat,
      lng: place.lng,
      address: place.label,
      source: 'manual',
    });
    setGeoStatus('ready');
    setGeoMessage('');
    setManualResults([]);
    setActiveTab('nearby');
    showToast('تم اعتماد موقعك والبحث عن أقرب الورش المتاحة.');
  };

  const handleCreateRequest = async (input: CreateRequestInput) => {
    setRequestSubmitting(true);
    try {
      const { request, notificationSummary } = await createRoadsideRequest(input, workshops);
      setRequests((prev) => [request, ...prev.filter((r) => r.id !== request.id)]);
      setRequestModalOpen(false);
      setActiveTab('driver_status');
      showToast(
        `تم إرسال الطلب ${request.id} — ${notificationSummary}`
      );
    } finally {
      setRequestSubmitting(false);
    }
  };

  const handleUpdateRequestStatus = async (
    requestId: string,
    status: RequestStatus,
    meta?: { technicianName?: string; technicianPhone?: string; rejectionReason?: string }
  ) => {
    const existingItem = requests.find((r) => r.id === requestId);
    const updated = await updateRoadsideRequestStatus(requestId, status, meta, existingItem);
    if (updated) {
      setRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
      showToast(`تم تحديث حالة الطلب ${requestId}.`);
    }
  };

  const handleWorkshopRegistered = (workshop: Workshop, persistedToRemote: boolean) => {
    if (driverLocation) {
      void loadNearbyWorkshops(driverLocation, radiusKm);
    } else {
      setWorkshops((prev) => [workshop, ...prev]);
    }
    showToast(
      persistedToRemote
        ? 'تم تسجيل ورشتك ونشرها على الخريطة في قاعدة البيانات.'
        : 'تم تسجيل ورشتك محلياً وظهرت فوراً على الخريطة.'
    );
  };

  const newRequestsCount = requests.filter((r) => r.status === 'new').length;
  const driverActiveCount = requests.filter(
    (r) => r.status === 'new' || r.status === 'accepted' || r.status === 'en_route'
  ).length;

  return (
    <div dir="rtl" className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-[900] bg-[#111827]/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('nearby')}
            className="flex items-center gap-2.5 text-right"
          >
            <BrandLogo />
            <div>
              <div className="text-base sm:text-lg font-extrabold text-white leading-tight">
                تراك إيد العالمي
              </div>
              <div className="text-[11px] text-[#F59E0B] font-semibold">
                المساعدة الفورية على الطريق
              </div>
            </div>
          </button>

          <nav className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('nearby')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'nearby'
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>الورش القريبة</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('part_inspector')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'part_inspector'
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Box className="w-4 h-4" />
              <span>فحص القطعة 3D</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('driver_status')}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors ${
                activeTab === 'driver_status'
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>حالة طلبي</span>
              {driverActiveCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold tabular-nums">
                  {driverActiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('dispatcher');
                setUnseenAlert(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors ${
                activeTab === 'dispatcher'
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Inbox className="w-4 h-4" />
              <span>صندوق الدسباتشر</span>
              {newRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-extrabold tabular-nums">
                  {newRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setRegisterModalOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-[#F59E0B]/60 text-[#F59E0B] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">سجّل ورشتك</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Persistent New-Request Dispatcher Alert Banner */}
      {unseenAlert && activeTab !== 'dispatcher' && (
        <div
          role="alert"
          className="bg-red-950/95 border-b border-red-600/80 text-white sticky top-[65px] z-[880] shadow-lg"
        >
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                <BellRing className="w-4 h-4" />
              </span>
              <div className="min-w-0 text-xs sm:text-sm">
                <div className="font-extrabold text-amber-300">
                  طلب مساعدة جديد في صندوق الدسباتشر ({SERVICE_TYPE_LABELS[unseenAlert.serviceType]})
                </div>
                <div className="text-slate-200 truncate">
                  السائق: <strong className="text-white">{unseenAlert.driverName}</strong>
                  {unseenAlert.address ? ` — ${unseenAlert.address}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dispatcher');
                  setUnseenAlert(null);
                }}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>فتح صندوق الدسباتشر</span>
              </button>
              <button
                type="button"
                onClick={() => setUnseenAlert(null)}
                aria-label="إغلاق التنبيه"
                className="w-9 h-9 rounded-lg bg-red-900/70 hover:bg-red-800 text-red-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 py-5 flex-1 space-y-5 pb-24 sm:pb-8">
        {/* Location Status & Prominent Request Assistance CTA (shown on Nearby tab) */}
        {activeTab === 'nearby' && (
        <section className="bg-[#111827] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-white">
                  الورش القريبة مني الآن
                </h1>
                {geoStatus === 'locating' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري تحديد موقعك...</span>
                  </span>
                )}
              </div>

              {driverLocation ? (
                <p className="text-xs sm:text-sm text-slate-300 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{driverLocation.address}</strong>
                    <span className="text-slate-400 font-mono text-[11px] ms-2" dir="ltr">
                      ({driverLocation.lat.toFixed(5)}, {driverLocation.lng.toFixed(5)})
                    </span>
                  </span>
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-slate-400">
                  {geoMessage || 'اسمح للمتصفح بتحديد موقعك أو أدخل مدينتك يدوياً للعثور على أقرب ورشة.'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void locateDriver()}
                disabled={geoStatus === 'locating'}
                className="min-h-[44px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-700 disabled:opacity-60 border border-slate-600 text-white text-xs font-extrabold inline-flex items-center gap-2"
              >
                <LocateFixed className="w-4 h-4 text-[#F59E0B]" />
                <span>{geoStatus === 'locating' ? 'جاري التحديد...' : 'تحديث موقعي (GPS)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRequestModalOpen(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-sm font-extrabold inline-flex items-center gap-2 shadow-lg shadow-amber-500/20"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>طلب مساعدة على الطريق</span>
              </button>
            </div>
          </div>

          {/* Geolocation Error + Manual City/Address Fallback */}
          {(geoStatus === 'denied' ||
            geoStatus === 'unavailable' ||
            geoStatus === 'timeout' ||
            geoStatus === 'unsupported' ||
            !driverLocation) && (
            <div className="bg-[#0F172A] border border-amber-700/60 rounded-xl p-4 space-y-3">
              {geoStatus !== 'locating' && geoMessage && (
                <p className="text-xs sm:text-sm font-bold text-amber-200">{geoMessage}</p>
              )}
              <form onSubmit={handleManualAddressSearch} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="أدخل اسم المدينة أو العنوان يدوياً (أو الإحداثيات lat, lng)"
                    className="w-full min-h-[44px] pr-10 pl-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={manualSearching}
                  className="min-h-[44px] px-5 rounded-xl bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-60 text-[#0F172A] text-xs font-extrabold whitespace-nowrap"
                >
                  {manualSearching ? 'جاري البحث...' : 'تحديد الموقع'}
                </button>
              </form>

              {manualError && (
                <p className="text-xs font-bold text-red-300">{manualError}</p>
              )}

              {manualResults.length > 0 && (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {manualResults.map((place, idx) => (
                    <button
                      key={`${place.lat}-${place.lng}-${idx}`}
                      type="button"
                      onClick={() => handleSelectManualPlace(place)}
                      className="w-full text-right px-3.5 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 flex items-center justify-between gap-2"
                    >
                      <span className="line-clamp-2">{place.label}</span>
                      <span className="text-[11px] text-[#F59E0B] font-bold shrink-0">اختيار</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick manual change bar when already located */}
          {driverLocation && activeTab === 'nearby' && (
            <form onSubmit={handleManualAddressSearch} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800/80">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="تغيير الموقع يدوياً: ابحث عن مدينة أو عنوان..."
                  className="w-full min-h-[40px] pr-10 pl-3 rounded-xl bg-[#0F172A] border border-slate-800 focus:border-[#F59E0B] outline-none text-xs text-white placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                disabled={manualSearching}
                className="min-h-[40px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 whitespace-nowrap"
              >
                {manualSearching ? 'جاري البحث...' : 'بحث عن موقع آخر'}
              </button>
            </form>
          )}
          {driverLocation && manualResults.length > 0 && activeTab === 'nearby' && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {manualResults.map((place, idx) => (
                <button
                  key={`${place.lat}-${place.lng}-${idx}`}
                  type="button"
                  onClick={() => handleSelectManualPlace(place)}
                  className="w-full text-right px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 flex items-center justify-between gap-2"
                >
                  <span className="line-clamp-1">{place.label}</span>
                  <span className="text-[11px] text-[#F59E0B] font-bold shrink-0">اختيار</span>
                </button>
              ))}
            </div>
          )}
          {driverLocation && manualError && activeTab === 'nearby' && (
            <p className="text-xs font-bold text-red-300">{manualError}</p>
          )}
        </section>
        )}

        {/* Active View */}
        {activeTab === 'nearby' && (
          <div className="space-y-4">
            {/* Radius Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-400">نطاق البحث:</span>
                {RADIUS_OPTIONS.map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRadiusKm(km)}
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold border transition-colors ${
                      radiusKm === km
                        ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                        : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {km} كم
                  </button>
                ))}
              </div>

              <div className="text-xs text-slate-400">
                {workshopsLoading ? (
                  <span className="inline-flex items-center gap-1.5 text-[#F59E0B] font-bold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري البحث عن الورش القريبة...</span>
                  </span>
                ) : driverLocation ? (
                  <span>
                    النتائج مرتبة حسب الأقرب: <strong className="text-white">{workshops.length}</strong>
                  </span>
                ) : null}
              </div>
            </div>

            {/* Map + Sorted Nearby Workshops List */}
            {!driverLocation ? (
              <div className="bg-[#111827] border border-slate-800 rounded-2xl p-10 text-center space-y-3">
                <LocateFixed className="w-10 h-10 text-[#F59E0B] mx-auto" />
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  بانتظار تحديد موقعك لعرض أقرب الورش
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                  يعتمد التطبيق على موقعك الحقيقي فقط لحساب المسافات وعرض الورش القريبة دون أي مواقع افتراضية أو بيانات تجريبية.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7">
                  <LiveMap
                    driverLocation={driverLocation}
                    radiusKm={radiusKm}
                    workshops={workshops}
                    selectedWorkshopId={selectedWorkshopId}
                    onSelectWorkshop={setSelectedWorkshopId}
                  />
                </div>

                <section className="lg:col-span-5 space-y-3">
                  {workshopsError && workshops.length > 0 && (
                    <div className="bg-amber-950/60 border border-amber-700 rounded-xl p-3 text-xs font-bold text-amber-200 flex items-center justify-between gap-2">
                      <span>{workshopsError}</span>
                      <button
                        type="button"
                        onClick={() => void loadNearbyWorkshops(driverLocation, radiusKm)}
                        className="px-3 py-1 rounded-lg bg-[#F59E0B] text-[#0F172A] font-extrabold shrink-0"
                      >
                        إعادة المحاولة
                      </button>
                    </div>
                  )}

                  {workshopsLoading ? (
                    <div className="bg-[#111827] border border-slate-800 rounded-2xl p-8 text-center space-y-2">
                      <Loader2 className="w-7 h-7 text-[#F59E0B] animate-spin mx-auto" />
                      <p className="text-sm font-bold text-white">جاري البحث عن الورش القريبة منك...</p>
                    </div>
                  ) : workshopsError && workshops.length === 0 ? (
                    <div className="bg-[#111827] border border-red-800/80 rounded-2xl p-7 text-center space-y-3">
                      <AlertTriangle className="w-9 h-9 text-red-400 mx-auto" />
                      <h3 className="text-base font-extrabold text-white">
                        فشل الاتصال بمصدر البيانات
                      </h3>
                      <p className="text-xs text-red-200/90 leading-relaxed">
                        {workshopsError}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        باقي التطبيق يعمل بشكل طبيعي. يمكنك إعادة المحاولة، أو إرسال طلب مساعدة على الطريق، أو تسجيل ورشتك لتظهر مباشرة على الخريطة.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void loadNearbyWorkshops(driverLocation, radiusKm)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold"
                        >
                          إعادة المحاولة
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegisterModalOpen(true)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white"
                        >
                          سجّل ورشتك هنا
                        </button>
                      </div>
                    </div>
                  ) : workshops.length === 0 ? (
                    <div className="bg-[#111827] border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                      <Wrench className="w-9 h-9 text-slate-600 mx-auto" />
                      <h3 className="text-base font-extrabold text-white">
                        لا توجد ورش متاحة ضمن نطاق {radiusKm} كم
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        يمكنك توسيع نطاق البحث إلى 50 كم، أو إرسال طلب مساعدة على الطريق ليصل للدسباتشر المختص، أو تسجيل ورشتك لتظهر هنا فوراً.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {radiusKm < 50 && (
                          <button
                            type="button"
                            onClick={() => setRadiusKm(50)}
                            className="min-h-[40px] px-4 rounded-xl bg-[#1E293B] border border-slate-600 text-xs font-bold text-white"
                          >
                            توسيع النطاق إلى 50 كم
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setRegisterModalOpen(true)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#F59E0B] text-[#0F172A] text-xs font-extrabold"
                        >
                          سجّل ورشتك هنا
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[520px] lg:overflow-y-auto pl-0.5">
                      {workshops.map((ws) => {
                        const dial = formatDialablePhone(ws.phone);
                        const waDigits = formatWhatsappDigits(ws.whatsapp || ws.phone);
                        const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${ws.lat},${ws.lng}`;
                        const isSelected = selectedWorkshopId === ws.id;
                        const waMsg = `مرحباً، أحتاج مساعدة على الطريق. موقعي الحالي: ${driverLocation.address} (${driverLocation.lat.toFixed(5)}, ${driverLocation.lng.toFixed(5)})`;

                        return (
                          <article
                            key={ws.id}
                            onClick={() => setSelectedWorkshopId(ws.id)}
                            className={`bg-[#111827] rounded-2xl p-4 border cursor-pointer space-y-3 transition-colors ${
                              isSelected
                                ? 'border-[#F59E0B]'
                                : 'border-slate-800 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-extrabold text-white leading-snug">
                                  {ws.name}
                                </h3>
                                {ws.address && (
                                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                                    {ws.address}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
                                  ws.available
                                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {ws.openingHours?.toLowerCase().includes('24/7')
                                  ? '24/7'
                                  : ws.available
                                  ? 'متاح'
                                  : 'مشغول'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <span className="font-bold text-[#F59E0B]">
                                {SOURCE_LABELS[ws.source]}
                              </span>
                              {ws.rating !== undefined && (
                                <span className="text-slate-300 font-mono inline-flex items-center gap-1">
                                  <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                                  {ws.rating.toFixed(1)}
                                  {ws.reviewsCount ? ` (${ws.reviewsCount})` : ''}
                                </span>
                              )}
                              {ws.openingHours && !ws.openingHours.toLowerCase().includes('24/7') && (
                                <span className="text-slate-400 font-mono" dir="ltr">
                                  {ws.openingHours}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-xs">
                              <div>
                                <div className="text-[11px] text-slate-400">المسافة</div>
                                <div className="text-sm font-extrabold text-white font-mono tabular-nums">
                                  {ws.distanceKm !== undefined ? `${ws.distanceKm} كم` : '—'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-400">الوصول المتوقع</div>
                                <div className="text-sm font-extrabold text-white font-mono tabular-nums">
                                  {ws.etaMinutes !== undefined ? `${ws.etaMinutes} د` : '—'}
                                </div>
                              </div>
                              <div className="text-left">
                                <div className="text-[11px] text-slate-400">رسوم الكشف</div>
                                <div className="text-sm font-extrabold text-[#F59E0B] font-mono tabular-nums">
                                  {ws.diagnosticFee !== undefined
                                    ? `${ws.diagnosticFee.toLocaleString('en-US')} ${ws.currencyCode || ''}`
                                    : 'غير محددة'}
                                </div>
                              </div>
                            </div>

                            {ws.phone && (
                              <div
                                className="bg-[#0F172A] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span className="text-slate-400">الهاتف:</span>
                                <a
                                  href={`tel:${dial}`}
                                  dir="ltr"
                                  className="font-mono font-bold text-white hover:text-[#F59E0B]"
                                >
                                  {ws.phone}
                                </a>
                              </div>
                            )}

                            <div
                              className="grid grid-cols-3 gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {dial ? (
                                <a
                                  href={`tel:${dial}`}
                                  className="min-h-[40px] px-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white inline-flex items-center justify-center gap-1"
                                >
                                  <PhoneCall className="w-3.5 h-3.5 text-[#F59E0B]" />
                                  <span>اتصال</span>
                                </a>
                              ) : (
                                <span className="min-h-[40px] px-2 rounded-xl bg-[#0F172A]/60 border border-slate-800 text-[11px] font-semibold text-slate-500 inline-flex items-center justify-center">
                                  لا يوجد رقم
                                </span>
                              )}

                              {waDigits ? (
                                <a
                                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[40px] px-2 rounded-xl bg-[#0F172A] hover:bg-emerald-950 border border-emerald-800 text-xs font-bold text-emerald-300 inline-flex items-center justify-center gap-1"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>واتساب</span>
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setRequestModalOpen(true)}
                                  className="min-h-[40px] px-2 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>طلب مساعدة</span>
                                </button>
                              )}

                              <a
                                href={directionsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[40px] px-2 rounded-xl bg-sky-950/60 hover:bg-sky-900/70 border border-sky-800 text-xs font-bold text-sky-300 inline-flex items-center justify-center gap-1"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                <span>الاتجاهات</span>
                              </a>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {activeTab === 'part_inspector' && (
          <PartInspector3D
            driverLocation={driverLocation}
            nearestWorkshop={workshops[0] || null}
            onSendToRoadside={(attachment) => {
              setPendingPartInspection(attachment);
              setRequestModalOpen(true);
            }}
          />
        )}

        {activeTab === 'driver_status' && (
          <DriverTimeline
            requests={requests}
            onCancelRequest={(id) => void handleUpdateRequestStatus(id, 'cancelled')}
            onCreateNew={() => setRequestModalOpen(true)}
          />
        )}

        {activeTab === 'dispatcher' && (
          <DispatcherInbox
            requests={requests}
            onUpdateStatus={handleUpdateRequestStatus}
          />
        )}
      </main>

      {/* Mobile Sticky Bottom CTA */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-[850] bg-[#111827]/95 backdrop-blur border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={() => setRequestModalOpen(true)}
          className="w-full min-h-[48px] rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg"
        >
          <AlertTriangle className="w-4 h-4" />
          <span>طلب مساعدة على الطريق</span>
        </button>
      </div>

      {/* Modals */}
      <RoadsideRequestModal
        open={requestModalOpen}
        driverLocation={driverLocation}
        submitting={requestSubmitting}
        initialPartInspection={pendingPartInspection}
        onClearPartInspection={() => setPendingPartInspection(null)}
        onClose={() => {
          setRequestModalOpen(false);
        }}
        onSubmit={handleCreateRequest}
      />

      <RegisterWorkshopModal
        open={registerModalOpen}
        driverLocation={driverLocation}
        onClose={() => setRegisterModalOpen(false)}
        onRegistered={handleWorkshopRegistered}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[1300] max-w-[92vw] bg-[#1E293B] border border-[#F59E0B] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
