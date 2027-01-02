import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Inbox,
  MapPin,
  Navigation,
  PhoneCall,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatDialablePhone } from '../lib/geo';
import {
  REQUEST_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type RequestStatus,
  type RoadsideRequest,
} from '../types';

interface DispatcherInboxProps {
  requests: RoadsideRequest[];
  onUpdateStatus: (
    requestId: string,
    status: RequestStatus,
    meta?: { technicianName?: string; technicianPhone?: string; rejectionReason?: string }
  ) => Promise<void>;
}

type FilterMode = 'all' | 'new' | 'active' | 'done';

export const DispatcherInbox: React.FC<DispatcherInboxProps> = ({
  requests,
  onUpdateStatus,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [techNameMap, setTechNameMap] = useState<Record<string, string>>({});
  const [techPhoneMap, setTechPhoneMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const newCount = requests.filter((r) => r.status === 'new').length;
  const activeCount = requests.filter((r) => r.status === 'accepted' || r.status === 'en_route').length;

  const filtered = requests.filter((r) => {
    if (filter === 'new') return r.status === 'new';
    if (filter === 'active') return r.status === 'accepted' || r.status === 'en_route';
    if (filter === 'done') return r.status === 'completed' || r.status === 'cancelled';
    return true;
  });

  const handleAction = async (
    requestId: string,
    status: RequestStatus,
    meta?: { technicianName?: string; technicianPhone?: string; rejectionReason?: string }
  ) => {
    setBusyId(requestId);
    await onUpdateStatus(requestId, status, meta);
    setBusyId(null);
  };

  return (
    <div className="space-y-5">
      {/* Header summary */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#F59E0B]" />
            <span>صندوق الدسباتشر</span>
            {newCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-red-600 text-white text-xs font-extrabold tabular-nums">
                {newCount} جديد
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400">
            تتحدث قائمة الطلبات لحظياً مع إمكانية القبول أو الرفض وإرسال بيانات الفني للسائق مباشرة.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="bg-[#1E293B] border border-slate-700 rounded-xl px-3.5 py-2 text-center">
            <div className="text-slate-400">طلبات جديدة</div>
            <div className="text-lg font-extrabold text-[#F59E0B] tabular-nums">{newCount}</div>
          </div>
          <div className="bg-[#1E293B] border border-slate-700 rounded-xl px-3.5 py-2 text-center">
            <div className="text-slate-400">قيد التنفيذ</div>
            <div className="text-lg font-extrabold text-emerald-400 tabular-nums">{activeCount}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `الكل (${requests.length})` },
            { id: 'new', label: `جديد (${newCount})` },
            { id: 'active', label: `نشط (${activeCount})` },
            { id: 'done', label: 'مكتمل / ملغي' },
          ] as Array<{ id: FilterMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold border transition-colors ${
              filter === tab.id
                ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0F172A]'
                : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Empty state */}
      {filtered.length === 0 ? (
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Bell className="w-9 h-9 text-slate-600 mx-auto" />
          <p className="text-sm font-extrabold text-white">لا توجد طلبات في هذا التصنيف حالياً</p>
          <p className="text-xs text-slate-400">
            عندما يرسل أي سائق طلب مساعدة على الطريق سيظهر هنا فوراً مع إشعار صوتي وتنبيه.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((req) => {
            const dialDriver = formatDialablePhone(req.driverPhone);
            const mapUrl = `https://www.google.com/maps/dir/?api=1&destination=${req.lat},${req.lng}`;
            const isBusy = busyId === req.id;

            return (
              <article
                key={req.id}
                className={`bg-[#111827] rounded-2xl p-5 border space-y-4 ${
                  req.status === 'new' ? 'border-[#F59E0B]' : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#F59E0B]" dir="ltr">
                        {req.id}
                      </span>
                      <span className="text-xs font-extrabold text-white bg-[#1E293B] border border-slate-700 px-2 py-0.5 rounded-md">
                        {SERVICE_TYPE_LABELS[req.serviceType]}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-white mt-1.5">{req.driverName}</h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <a
                        href={`tel:${dialDriver}`}
                        dir="ltr"
                        className="font-mono text-xs font-bold text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{req.driverPhone}</span>
                      </a>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap ${
                      req.status === 'new'
                        ? 'bg-red-600 text-white'
                        : req.status === 'completed'
                        ? 'bg-emerald-900/70 text-emerald-300'
                        : req.status === 'cancelled'
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                    }`}
                  >
                    {REQUEST_STATUS_LABELS[req.status]}
                  </span>
                </div>

                <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="text-slate-200 flex items-start gap-1.5">
                    <MapPin className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <span>{req.address}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-mono" dir="ltr">
                      {req.lat.toFixed(5)}, {req.lng.toFixed(5)}
                    </span>
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-400 hover:underline font-bold inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>فتح في الخريطة</span>
                    </a>
                  </div>
                  {req.distanceKm !== null && req.distanceKm !== undefined && (
                    <div className="text-[11px] text-emerald-400 font-bold">
                      المسافة من أقرب مزود ({req.assignedDispatcherName || 'غير محدد'}): {req.distanceKm} كم
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{req.description}</p>
                {req.partInspection && (
                  <div className="bg-[#0F172A] border border-amber-700/60 rounded-xl p-3 space-y-1 text-xs">
                    <div className="font-extrabold text-[#F59E0B]">
                      تقرير قطعة 3D: {req.partInspection.partNameAr} ({req.partInspection.partCode})
                    </div>
                    <div className="text-slate-300">
                      موضع العطل: <strong className="text-white">{req.partInspection.damagedZoneLabelAr}</strong>
                      {' · '}
                      الخطورة:{' '}
                      <strong className={req.partInspection.severity === 'critical' ? 'text-red-400' : 'text-amber-300'}>
                        {req.partInspection.severity === 'critical'
                          ? 'طارئ جداً'
                          : req.partInspection.severity === 'replace'
                          ? 'استبدال'
                          : 'فحص بسيط'}
                      </strong>
                    </div>
                  </div>
                )}
                {req.vehicleInfo && (
                  <div className="text-xs text-slate-400">بيانات المركبة: <span className="text-slate-200 font-bold">{req.vehicleInfo}</span></div>
                )}

                {(req.photoDataUrl || req.partInspection?.snapshotDataUrl) && (
                  <img
                    src={req.photoDataUrl || req.partInspection?.snapshotDataUrl || ''}
                    alt={req.partInspection ? `لقطة 3D للقطعة ${req.partInspection.partNameAr}` : 'صورة العطل'}
                    className="h-36 w-full object-cover rounded-xl border border-slate-700"
                  />
                )}

                {/* Accept / Reject Controls */}
                {req.status === 'new' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={techNameMap[req.id] || ''}
                        onChange={(e) => setTechNameMap((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="اسم الفني المكلّف (يظهر للسائق)"
                        className="min-h-[40px] px-3 rounded-lg bg-[#1E293B] border border-slate-700 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#F59E0B]"
                      />
                      <input
                        type="tel"
                        dir="ltr"
                        value={techPhoneMap[req.id] || ''}
                        onChange={(e) => setTechPhoneMap((p) => ({ ...p, [req.id]: e.target.value }))}
                        placeholder="هاتف الفني"
                        className="min-h-[40px] px-3 rounded-lg bg-[#1E293B] border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleAction(req.id, 'accepted', {
                            technicianName: techNameMap[req.id] || req.assignedDispatcherName || 'فريق الطوارئ',
                            technicianPhone: techPhoneMap[req.id] || req.assignedTechnicianPhone || '',
                          })
                        }
                        className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>قبول الطلب</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleAction(req.id, 'cancelled', {
                            rejectionReason: 'تم رفض الطلب من الدسباتشر لعدم توفر فريق حالياً.',
                          })
                        }
                        className="min-h-[44px] rounded-xl bg-red-950/70 hover:bg-red-900 border border-red-800 disabled:opacity-60 text-red-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Active status transitions */}
                {req.status === 'accepted' && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(req.id, 'en_route')}
                      className="min-h-[44px] rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Truck className="w-4 h-4" />
                      <span>الفني في الطريق</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(req.id, 'cancelled')}
                      className="min-h-[44px] rounded-xl bg-[#1E293B] hover:bg-slate-700 text-red-300 text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                )}

                {req.status === 'en_route' && (
                  <div className="pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(req.id, 'completed')}
                      className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>تأكيد إتمام الخدمة (مكتمل)</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
