import React, { useState } from 'react';
import { Building2, Check, CheckCircle2, LocateFixed, MapPin, Truck, X } from 'lucide-react';
import { formatDialablePhone, isValidCoordinatePair, requestCurrentPosition, reverseGeocode } from '../lib/geo';
import type { CreateWorkshopInput, DriverLocation, Workshop } from '../types';
import { registerWorkshop } from '../services/workshopsService';

interface RegisterWorkshopModalProps {
  open: boolean;
  driverLocation: DriverLocation | null;
  onClose: () => void;
  onRegistered: (workshop: Workshop, persistedToRemote: boolean) => void;
}

const SERVICE_OPTIONS = [
  { id: 'tire', label: 'إطارات وبنشر' },
  { id: 'battery', label: 'بطارية وكهرباء' },
  { id: 'fuel', label: 'تزويد وقود' },
  { id: 'towing', label: 'سحب / ونش' },
  { id: 'lockout', label: 'فتح قفل' },
  { id: 'other', label: 'ميكانيكا وأخرى' },
];

const VEHICLE_OPTIONS: Array<{ id: 'truck' | 'trailer' | 'light'; label: string }> = [
  { id: 'truck', label: 'شاحنة ثقيلة' },
  { id: 'trailer', label: 'مقطورة / براد' },
  { id: 'light', label: 'مركبة خفيفة' },
];

export const RegisterWorkshopModal: React.FC<RegisterWorkshopModalProps> = ({
  open,
  driverLocation,
  onClose,
  onRegistered,
}) => {
  const [name, setName] = useState('');
  const [address, setAddress] = useState(driverLocation?.address || '');
  const [phone, setPhone] = useState('');
  const [lat, setLat] = useState(driverLocation ? driverLocation.lat.toFixed(6) : '');
  const [lng, setLng] = useState(driverLocation ? driverLocation.lng.toFixed(6) : '');
  const [services, setServices] = useState<string[]>(['tire', 'battery', 'towing']);
  const [vehicleTypes, setVehicleTypes] = useState<('truck' | 'trailer' | 'light')[]>(['truck', 'trailer']);
  const [diagnosticFee, setDiagnosticFee] = useState('');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [openingHours, setOpeningHours] = useState('24/7');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleService = (id: string) => {
    setServices((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleVehicle = (id: 'truck' | 'trailer' | 'light') => {
    setVehicleTypes((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleCaptureGps = async () => {
    setError(null);
    setGpsLoading(true);
    const result = await requestCurrentPosition();
    if (result.ok) {
      setLat(result.lat.toFixed(6));
      setLng(result.lng.toFixed(6));
      const resolved = await reverseGeocode(result.lat, result.lng);
      setAddress((prev) => prev.trim() || resolved);
    } else if (driverLocation) {
      setLat(driverLocation.lat.toFixed(6));
      setLng(driverLocation.lng.toFixed(6));
      setAddress((prev) => prev.trim() || driverLocation.address);
      setError('تم استخدام موقعك المحدد حالياً لأن المتصفح منع قراءة GPS جديدة.');
    } else {
      setError(result.message);
    }
    setGpsLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const digits = formatDialablePhone(phone).replace(/\D/g, '');
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);

    if (!trimmedName || digits.length < 7) {
      setError('يرجى إدخال اسم الورشة ورقم هاتف صحيح مع مفتاح الدولة.');
      return;
    }
    if (!lat.trim() || !lng.trim() || !isValidCoordinatePair(parsedLat, parsedLng)) {
      setError('يرجى إدخال إحداثيات صحيحة أو التقاط موقع الورشة عبر GPS.');
      return;
    }
    if (services.length === 0 || vehicleTypes.length === 0) {
      setError('يرجى اختيار خدمة واحدة ونوع مركبة واحد على الأقل.');
      return;
    }

    const input: CreateWorkshopInput = {
      name: trimmedName,
      address: address.trim() || `${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`,
      phone: phone.trim(),
      whatsapp: phone.trim(),
      lat: parsedLat,
      lng: parsedLng,
      services,
      vehicleTypes,
      diagnosticFee: diagnosticFee.trim() ? Number(diagnosticFee) : undefined,
      currencyCode,
      openingHours: openingHours.trim() || undefined,
    };

    setSubmitting(true);
    const result = await registerWorkshop(input);
    setSubmitting(false);

    onRegistered(result.workshop, result.persistedToRemote);
    setName('');
    setPhone('');
    setDiagnosticFee('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-3 sm:p-5"
      onClick={() => !submitting && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#111827] border border-[#F59E0B] rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#F59E0B]" />
              <span>سجّل ورشتك</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              ستظهر ورشتك فوراً على الخريطة ضمن نطاق السائقين القريبين وتستقبل طلبات المساعدة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 rounded-lg bg-[#1E293B] hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">اسم الورشة أو المركز *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اكتب اسم الورشة الرسمي"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">العنوان / المنطقة</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="الشارع أو الحي أو المدينة"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">رقم الهاتف / واتساب *</label>
              <input
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+XX XXXXXXXXX"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm font-mono text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Location capture */}
          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#F59E0B]" />
                <span>إحداثيات موقع الورشة *</span>
              </span>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="min-h-[38px] px-3.5 rounded-lg bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-60 text-[#0F172A] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{gpsLoading ? 'جاري الالتقاط...' : 'التقاط موقعي الحالي (GPS)'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">خط العرض (Lat)</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="0.000000"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">خط الطول (Lng)</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="0.000000"
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-xs font-mono text-white"
                />
              </div>
            </div>
          </div>

          {/* Services */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">الخدمات المقدمة *</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SERVICE_OPTIONS.map((svc) => {
                const active = services.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                        : 'bg-[#1E293B] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>{svc.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vehicle types */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">أنواع المركبات المدعومة *</label>
            <div className="grid grid-cols-3 gap-2">
              {VEHICLE_OPTIONS.map((v) => {
                const active = vehicleTypes.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVehicle(v.id)}
                    className={`min-h-[40px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                        : 'bg-[#1E293B] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 shrink-0" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">رسوم الكشف (اختياري)</label>
              <input
                type="number"
                min="0"
                step="any"
                dir="ltr"
                value={diagnosticFee}
                onChange={(e) => setDiagnosticFee(e.target.value)}
                placeholder="0"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">العملة</label>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-xs font-bold text-white"
              >
                <option value="YER">YER</option>
                <option value="SAR">SAR</option>
                <option value="AED">AED</option>
                <option value="EGP">EGP</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">ساعات العمل</label>
              <input
                type="text"
                dir="ltr"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="24/7"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-xs font-mono text-white"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-950/70 border border-red-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-red-200">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="sm:w-28 min-h-[46px] rounded-xl bg-[#1E293B] hover:bg-slate-700 text-xs font-bold text-white"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[46px] rounded-xl bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-60 text-[#0F172A] text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'جاري الحفظ...' : 'حفظ ونشر الورشة'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
