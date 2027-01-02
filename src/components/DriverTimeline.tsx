import React from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  PhoneCall,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { formatDialablePhone, formatWhatsappDigits } from '../lib/geo';
import {
  REQUEST_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type RequestStatus,
  type RoadsideRequest,
} from '../types';

interface DriverTimelineProps {
  requests: RoadsideRequest[];
  onCancelRequest: (requestId: string) => void;
  onCreateNew: () => void;
}

const TIMELINE_STEPS: Array<{ status: RequestStatus; label: string }> = [
  { status: 'new', label: 'جديد' },
  { status: 'accepted', label: 'مقبول' },
  { status: 'en_route', label: 'في الطريق' },
  { status: 'completed', label: 'مكتمل' },
];

const STATUS_INDEX: Record<RequestStatus, number> = {
  new: 0,
  accepted: 1,
  en_route: 2,
  completed: 3,
  cancelled: -1,
};

export const DriverTimeline: React.FC<DriverTimelineProps> = ({
  requests,
  onCancelRequest,
  onCreateNew,
}) => {
  if (requests.length === 0) {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-8 sm:p-12 text-center space-y-4">
        <Clock className="w-10 h-10 text-slate-500 mx-auto" />
        <h2 className="text-lg font-extrabold text-white">لا توجد طلبات مساعدة حالياً</h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
          عند إرسال طلب مساعدة على الطريق، ستظهر هنا حالة الطلب لحظياً مع اسم الفني ورقم هاتفه فور قبول الطلب.
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[46px] px-6 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-sm font-extrabold"
        >
          طلب مساعدة على الطريق
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">متابعة حالة الطلبات لحظياً</h2>
          <p className="text-xs text-slate-400 mt-0.5">يتم تحديث الحالة فور استجابة الدسباتشر أو الفني.</p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[42px] px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold"
        >
          + طلب جديد
        </button>
      </div>

      {requests.map((req) => {
        const currentStep = STATUS_INDEX[req.status];
        const isCancelled = req.status === 'cancelled';
        const showTechContact =
          req.status === 'accepted' || req.status === 'en_route' || req.status === 'completed';
        const techPhone = req.assignedTechnicianPhone || '';
        const dialHref = formatDialablePhone(techPhone);
        const waDigits = formatWhatsappDigits(techPhone);

        return (
          <article
            key={req.id}
            className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#F59E0B]" dir="ltr">
                    {req.id}
                  </span>
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs font-bold text-slate-200">
                    {SERVICE_TYPE_LABELS[req.serviceType]}
                  </span>
                </div>
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>{req.address}</span>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-lg text-xs font-extrabold ${
                  isCancelled
                    ? 'bg-red-950/70 text-red-300 border border-red-800'
                    : req.status === 'completed'
                    ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800'
                    : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/50'
                }`}
              >
                {REQUEST_STATUS_LABELS[req.status]}
              </span>
            </div>

            {/* Timeline */}
            {isCancelled ? (
              <div className="bg-red-950/40 border border-red-800/70 rounded-xl p-4 flex items-center gap-3 text-sm text-red-200 font-bold">
                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                <div>
                  <div>تم إلغاء / رفض هذا الطلب.</div>
                  {req.rejectionReason && (
                    <div className="text-xs text-red-300/90 mt-0.5 font-normal">
                      السبب: {req.rejectionReason}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {TIMELINE_STEPS.map((step, idx) => {
                  const done = idx <= currentStep;
                  const isCurrent = idx === currentStep;
                  return (
                    <div key={step.status} className="space-y-2 text-center">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          done ? 'bg-[#F59E0B]' : 'bg-slate-800'
                        }`}
                      />
                      <div
                        className={`text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 ${
                          isCurrent
                            ? 'text-[#F59E0B]'
                            : done
                            ? 'text-white'
                            : 'text-slate-500'
                        }`}
                      >
                        {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>{step.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Assigned technician details after acceptance */}
            {showTechContact && (req.assignedTechnicianName || techPhone) && (
              <div className="bg-[#0F172A] border border-emerald-700/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    <span>بيانات الفني المكلّف</span>
                  </div>
                  <div className="text-sm font-extrabold text-white">
                    {req.assignedTechnicianName || req.assignedDispatcherName || 'فريق الطوارئ'}
                  </div>
                  {techPhone && (
                    <div className="font-mono text-xs text-slate-300" dir="ltr">
                      {techPhone}
                    </div>
                  )}
                </div>

                {techPhone && (
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${dialHref}`}
                      className="min-h-[42px] px-4 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0F172A] text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>اتصال بالفني</span>
                    </a>
                    {waDigits && (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>واتساب</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Waiting hint */}
            {req.status === 'new' && (
              <div className="bg-[#1E293B]/80 border border-slate-700 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>
                    {req.assignedDispatcherName
                      ? `تم إرسال الطلب تلقائياً إلى: ${req.assignedDispatcherName}${
                          req.distanceKm !== null && req.distanceKm !== undefined ? ` (${req.distanceKm} كم)` : ''
                        }`
                      : 'بانتظار قبول الطلب من الدسباتشر المتاح.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCancelRequest(req.id)}
                  className="text-red-300 hover:text-red-200 font-bold"
                >
                  إلغاء الطلب
                </button>
              </div>
            )}

            {req.partInspection && (
              <div className="bg-[#0F172A] border border-amber-700/60 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                {req.partInspection.snapshotDataUrl && (
                  <img
                    src={req.partInspection.snapshotDataUrl}
                    alt={`لقطة 3D للقطعة ${req.partInspection.partNameAr}`}
                    className="h-20 w-28 object-cover rounded-lg border border-slate-700 shrink-0"
                  />
                )}
                <div className="space-y-1 text-xs">
                  <div className="font-extrabold text-[#F59E0B]">
                    القطعة المفحوصة 3D: {req.partInspection.partNameAr}
                  </div>
                  <div className="text-slate-300">
                    {req.partInspection.partCode} · موضع العطل:{' '}
                    <strong className="text-white">{req.partInspection.damagedZoneLabelAr}</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-800 pt-3">
              <span>{req.description}</span>
              {req.vehicleInfo && <span>المركبة: {req.vehicleInfo}</span>}
              <span className="font-mono" dir="ltr">
                {new Date(req.createdAt).toLocaleTimeString('ar-EG', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
};
