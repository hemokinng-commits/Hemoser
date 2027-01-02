import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Disc,
  Fuel,
  KeyRound,
  MapPin,
  Send,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { formatDialablePhone } from '../lib/geo';
import {
  formatPartInspectionSummary,
  mapPartToServiceType,
  SEVERITY_LABELS,
} from '../lib/truckParts';
import {
  SERVICE_TYPE_LABELS,
  type CreateRequestInput,
  type DriverLocation,
  type PartInspectionAttachment,
  type ServiceType,
} from '../types';

interface RoadsideRequestModalProps {
  open: boolean;
  driverLocation: DriverLocation | null;
  submitting: boolean;
  initialPartInspection?: PartInspectionAttachment | null;
  onClearPartInspection?: () => void;
  onClose: () => void;
  onSubmit: (input: CreateRequestInput) => Promise<void>;
}

const SERVICE_CARDS: Array<{ id: ServiceType; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'battery', icon: BatteryCharging },
  { id: 'tire', icon: Disc },
  { id: 'fuel', icon: Fuel },
  { id: 'towing', icon: Truck },
  { id: 'lockout', icon: KeyRound },
  { id: 'other', icon: Wrench },
];

function compressImageToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve(reader.result as string);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export const RoadsideRequestModal: React.FC<RoadsideRequestModalProps> = ({
  open,
  driverLocation,
  submitting,
  initialPartInspection,
  onClearPartInspection,
  onClose,
  onSubmit,
}) => {
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('tire');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [partInspection, setPartInspection] = useState<PartInspectionAttachment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      if (initialPartInspection) {
        setPartInspection(initialPartInspection);
        setServiceType(mapPartToServiceType(initialPartInspection.partId));
        setDescription(formatPartInspectionSummary(initialPartInspection));
        if (initialPartInspection.snapshotDataUrl) {
          setPhotoDataUrl(initialPartInspection.snapshotDataUrl);
          setPhotoName(`${initialPartInspection.partCode}-3D.jpg`);
        }
      } else {
        setPartInspection(null);
      }
    }
  }, [open, initialPartInspection]);

  if (!open) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح.');
      return;
    }
    const compressed = await compressImageToDataUrl(file);
    if (compressed) {
      setPhotoDataUrl(compressed);
      setPhotoName(file.name);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!driverLocation) {
      setError('يرجى تحديد موقعك أولاً عبر GPS أو إدخال المدينة/العنوان يدوياً.');
      return;
    }
    if (!driverName.trim()) {
      setError('يرجى إدخال اسم السائق.');
      return;
    }
    if (formatDialablePhone(driverPhone).replace(/\D/g, '').length < 7) {
      setError('يرجى إدخال رقم هاتف صحيح للتواصل معك.');
      return;
    }

    await onSubmit({
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      lat: driverLocation.lat,
      lng: driverLocation.lng,
      address: driverLocation.address,
      serviceType,
      description: description.trim() || `طلب مساعدة عاجل: ${SERVICE_TYPE_LABELS[serviceType]}`,
      vehicleInfo: vehicleInfo.trim() || undefined,
      photoDataUrl,
      partInspection,
    });

    setDescription('');
    setPhotoDataUrl(null);
    setPhotoName(null);
    setPartInspection(null);
    onClearPartInspection?.();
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
              <AlertTriangle className="w-5 h-5 text-[#F59E0B]" />
              <span>طلب مساعدة على الطريق</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              يتم تعيين أقرب مزود أو دسباتشر متاح تلقائياً وإرسال إشعار فوري له.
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
          {/* Auto-filled driver location */}
          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-[#F59E0B] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>موقعك الحالي (مُعبّأ تلقائياً)</span>
            </div>
            {driverLocation ? (
              <>
                <div className="text-xs sm:text-sm font-bold text-white leading-relaxed">
                  {driverLocation.address}
                </div>
                <div className="text-[11px] text-slate-400 font-mono" dir="ltr">
                  {driverLocation.lat.toFixed(6)}, {driverLocation.lng.toFixed(6)}
                </div>
              </>
            ) : (
              <div className="text-xs text-red-300 font-bold">
                لم يتم تحديد موقعك بعد. أغلق النموذج وحدد موقعك أو أدخل العنوان يدوياً.
              </div>
            )}
          </div>

          {/* Attached 3D Part Inspection Summary */}
          {partInspection && (
            <div className="bg-[#0F172A] border border-[#F59E0B]/70 rounded-xl p-3.5 flex items-start justify-between gap-3">
              <div className="space-y-1 text-xs">
                <div className="font-extrabold text-[#F59E0B]">
                  مرفق فحص قطعة 3D: {partInspection.partNameAr}
                </div>
                <div className="text-slate-300">
                  الكود: <span className="font-mono">{partInspection.partCode}</span> · موضع العطل:{' '}
                  <strong className="text-white">{partInspection.damagedZoneLabelAr}</strong> ·{' '}
                  {SEVERITY_LABELS[partInspection.severity]}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPartInspection(null);
                  onClearPartInspection?.();
                }}
                className="text-[11px] text-red-300 hover:text-red-200 font-bold shrink-0"
              >
                إزالة
              </button>
            </div>
          )}

          {/* Service type selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">نوع المشكلة *</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SERVICE_CARDS.map((item) => {
                const Icon = item.icon;
                const active = serviceType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setServiceType(item.id)}
                    className={`min-h-[46px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-colors ${
                      active
                        ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                        : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{SERVICE_TYPE_LABELS[item.id]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Driver info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">اسم السائق *</label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="الاسم الكامل"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">رقم الهاتف *</label>
              <input
                type="tel"
                required
                dir="ltr"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="+XX XXXXXXXXX"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm font-mono text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Vehicle info */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">بيانات المركبة (النوع / الموديل / رقم اللوحة)</label>
            <input
              type="text"
              value={vehicleInfo}
              onChange={(e) => setVehicleInfo(e.target.value)}
              placeholder="مثال: شاحنة / مقطورة / رقم اللوحة"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">وصف المشكلة</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="صف العطل وأي علامات مميزة للمساعدة في تجهيز المعدات المناسبة..."
              className="w-full p-3.5 rounded-xl bg-[#1E293B] border border-slate-700 focus:border-[#F59E0B] outline-none text-sm text-white placeholder:text-slate-500 resize-none"
            />
          </div>

          {/* Optional photo */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">صورة العطل (اختيارية)</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-2"
              >
                <Camera className="w-4 h-4 text-[#F59E0B]" />
                <span>{photoName ? 'تغيير الصورة' : 'التقاط أو رفع صورة'}</span>
              </button>
              {photoName && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoName(null);
                  }}
                  className="text-xs text-red-300 hover:text-red-200 font-bold"
                >
                  حذف الصورة ({photoName})
                </button>
              )}
            </div>
            {photoDataUrl && (
              <img
                src={photoDataUrl}
                alt="صورة العطل المرفقة"
                className="mt-2 h-28 w-auto rounded-xl border border-slate-700 object-cover"
              />
            )}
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
              className="sm:w-28 min-h-[48px] rounded-xl bg-[#1E293B] hover:bg-slate-700 text-xs font-bold text-white"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting || !driverLocation}
              className="flex-1 min-h-[48px] rounded-xl bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-60 text-[#0F172A] text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'جاري إرسال الطلب...' : 'إرسال طلب المساعدة الآن'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
