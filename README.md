# تراك إيد العالمي — TruckAid Global

منصة عربية (RTL) متجاوبة مع الجوال لمساعدة السائقين على الطريق والعثور على أقرب ورشة حقيقية حول موقع السائق مباشرة، مع طلب مساعدة فوري وصندوق دسباتشر لحظي.

## المزايا الأساسية
- **بدون بيانات تجريبية أو مواقع ثابتة:** لا توجد أي أسماء مدن أو إحداثيات أو قوائم ورش وهمية في الكود.
- **تحديد الموقع الفعلي:** طلب إذن GPS عبر `navigator.geolocation.getCurrentPosition` مع `enableHighAccuracy: true`، وعرض حالة "جاري تحديد موقعك..."، وبديل بحث يدوي عن المدينة أو العنوان عند رفض الإذن أو فشل الإشارة.
- **خريطة حقيقية ونتائج مرتبة:** خريطة **Leaflet + OpenStreetMap** تعرض موقع السائق ونطاق البحث (`5 / 10 / 25 / 50 كم`)، مع حساب المسافة بمعادلة **Haversine** وترتيب الورش تصاعدياً حسب الأقرب مع الوقت المتوقع للوصول (ETA).
- **طلب مساعدة على الطريق:** نموذج كامل (بطارية، إطار، وقود، سحب/ونش، قفل، أخرى، وصف، صورة اختيارية، وبيانات المركبة) يملأ موقع السائق تلقائياً ويعيّن الطلب لأقرب مزود/دسباتشر متاح.
- **صندوق الدسباتشر (Inbox) لحظي:** شارة عدد للطلبات الجديدة، قبول/رفض، إرسال اسم الفني ورقم هاتفه، وتغيير الحالة (`جديد → مقبول → في الطريق → مكتمل / ملغي`) مع تحديث فوري في **Timeline السائق**.
- **تسجيل الورش:** نموذج "سجّل ورشتك" يضيف الورش الحقيقية عبر GPS ويحفظها في قاعدة البيانات أو محلياً.

## التشغيل محلياً في VS Code

```bash
npm install
cp .env.example .env
npm run dev
```

سيعمل التطبيق على:
`http://localhost:3000`

### أوامر إضافية
- `npm run lint` — فحص TypeScript (`tsc --noEmit`).
- `npm run build` — بناء نسخة الإنتاج داخل مجلد `dist/`.
- `npm run preview` — معاينة نسخة الإنتاج محلياً.

## طبقة البيانات والإشعارات (قابلة للاستبدال)
- **`src/services/workshopsService.ts`:** تجلب الورش المسجّلة من Supabase (إن تم إعداد المتغيرات) والورش الحقيقية القريبة من OpenStreetMap Overpass API، مع حفظ الورش المسجّلة يدوياً.
- **`src/services/requestsService.ts`:** تحفظ الطلبات وتفعّل المزامنة اللحظية عبر **Supabase Realtime** (عند توفر `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY`)، وتستخدم تلقائياً `localStorage` + `BroadcastChannel` للتحديث اللحظي بين التبويبات عند العمل بدون باكند.
- **`src/services/notificationsService.ts`:** مكان ربط الإشعارات الفورية للدسباتشر:
  - **EmailJS:** عبر متغيرات `VITE_EMAILJS_SERVICE_ID` و`VITE_EMAILJS_TEMPLATE_ID` و`VITE_EMAILJS_PUBLIC_KEY`.
  - **SMS / WhatsApp / Webhook:** عبر متغير `VITE_DISPATCH_WEBHOOK_URL`.

## هيكل الملفات الرئيسية
```text
src/
  App.tsx                          # الصفحة الرئيسية (الورش القريبة، شريط التنقل، حالة الموقع)
  types.ts                         # أنواع البيانات والـ Status labels
  index.css                        # Tailwind + تنسيق Leaflet الداكن
  lib/
    geo.ts                         # Geolocation, Haversine, ETA, Reverse/Forward Geocoding
    supabase.ts                    # عميل Supabase الآمن (يقرأ متغيرات البيئة فقط)
  services/
    workshopsService.ts            # طبقة بيانات الورش (Supabase + Overpass + Local)
    requestsService.ts             # طبقة الطلبات والتعيين التلقائي والتحديث اللحظي
    notificationsService.ts        # طبقة الإشعارات (EmailJS / SMS / Webhook / Audio)
  components/
    LiveMap.tsx                    # خريطة Leaflet + OpenStreetMap التفاعلية
    RoadsideRequestModal.tsx       # نموذج طلب المساعدة على الطريق
    DriverTimeline.tsx             # متابعة حالة طلب السائق لحظياً + بيانات الفني
    DispatcherInbox.tsx            # صندوق الدسباتشر (Inbox) وإدارة الطلبات
    RegisterWorkshopModal.tsx      # نموذج تسجيل ورشة جديدة
```
