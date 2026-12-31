import { SERVICE_TYPE_LABELS, type DispatcherNotificationPayload } from '../types';

/**
 * Dispatcher Notification Layer (Replaceable)
 *
 * 1) In-App Realtime: Triggered automatically via Supabase Realtime or BroadcastChannel
 *    inside src/services/requestsService.ts.
 * 2) EmailJS Integration (optional, zero hardcoded keys):
 *    Configure VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, VITE_EMAILJS_PUBLIC_KEY
 *    in your .env file to send email alerts to dispatchers immediately on new requests.
 * 3) SMS / Custom Webhook Integration (optional):
 *    Configure VITE_DISPATCH_WEBHOOK_URL in your .env file to forward JSON payloads
 *    to Twilio Serverless, WhatsApp Business API, Zapier, Make, or your own backend.
 */

const EMAILJS_SERVICE_ID = (import.meta.env.VITE_EMAILJS_SERVICE_ID as string | undefined)?.trim() || '';
const EMAILJS_TEMPLATE_ID = (import.meta.env.VITE_EMAILJS_TEMPLATE_ID as string | undefined)?.trim() || '';
const EMAILJS_PUBLIC_KEY = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY as string | undefined)?.trim() || '';
const DISPATCH_WEBHOOK_URL = (import.meta.env.VITE_DISPATCH_WEBHOOK_URL as string | undefined)?.trim() || '';

export interface NotificationResult {
  inApp: boolean;
  emailSent: boolean;
  webhookSent: boolean;
  browserNotification: boolean;
  channelHint: string;
}

export function playDispatchAlertTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(660, ctx.currentTime);
    oscillator.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.36);
  } catch {
    // Browser autoplay policies may block sound before user interaction.
  }
}

export async function notifyDispatcher(
  payload: DispatcherNotificationPayload
): Promise<NotificationResult> {
  let emailSent = false;
  let webhookSent = false;
  let browserNotification = false;

  const summary = `طلب مساعدة جديد (${SERVICE_TYPE_LABELS[payload.serviceType]}) — السائق: ${payload.driverName} — الموقع: ${payload.address}`;

  // Optional browser notification (if user already granted permission)
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('طلب مساعدة على الطريق', {
        body: summary,
        tag: payload.requestId,
      });
      browserNotification = true;
    } catch {
      browserNotification = false;
    }
  }

  // Optional EmailJS API notification (no SDK bloat required)
  if (EMAILJS_SERVICE_ID && EMAILJS_TEMPLATE_ID && EMAILJS_PUBLIC_KEY) {
    try {
      const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: EMAILJS_SERVICE_ID,
          template_id: EMAILJS_TEMPLATE_ID,
          user_id: EMAILJS_PUBLIC_KEY,
          template_params: {
            request_id: payload.requestId,
            dispatcher_name: payload.dispatcherName || 'الدسباتشر المختص',
            dispatcher_phone: payload.dispatcherPhone || '',
            driver_name: payload.driverName,
            driver_phone: payload.driverPhone,
            service_type: SERVICE_TYPE_LABELS[payload.serviceType],
            address: payload.address,
            coordinates: `${payload.lat.toFixed(5)}, ${payload.lng.toFixed(5)}`,
            created_at: payload.createdAt,
          },
        }),
      });
      emailSent = response.ok;
    } catch (err) {
      console.warn('EmailJS notification failed:', err);
    }
  }

  // Optional SMS / Webhook endpoint (Twilio, WhatsApp Cloud API, Make, etc.)
  if (DISPATCH_WEBHOOK_URL) {
    try {
      const response = await fetch(DISPATCH_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'roadside_request_created',
          message: summary,
          ...payload,
        }),
      });
      webhookSent = response.ok;
    } catch (err) {
      console.warn('Dispatch webhook notification failed:', err);
    }
  }

  const channels: string[] = ['تنبيه لحظي في صندوق الدسباتشر'];
  if (emailSent) channels.push('بريد إلكتروني (EmailJS)');
  if (webhookSent) channels.push('رسالة / Webhook');

  return {
    inApp: true,
    emailSent,
    webhookSent,
    browserNotification,
    channelHint: channels.join(' + '),
  };
}
