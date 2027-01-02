-- ============================================================================
-- TruckAid Global — Complete Supabase Database Schema (PostgreSQL + PostGIS)
-- انسخ هذا الكود بالكامل وشغّله في: Supabase Dashboard -> SQL Editor -> Run
-- يدعم:
--   1. جدول الورش ومزودي الخدمة (workshops) مع البحث الجغرافي PostGIS
--   2. جدول طلبات المساعدة على الطريق (service_requests) متوافق مع التطبيق
--   3. عمود فحص القطعة ثلاثية الأبعاد (part_inspection JSONB)
--   4. سجل تحديثات حالة الطلب (request_events)
--   5. المزامنة اللحظية (Supabase Realtime)
--   6. سياسات الأمان (RLS) للعمل الفوري والتطوير، مع تنبيهات الإنتاج
-- ============================================================================

-- 1) تفعيل الإضافات الأساسية
create extension if not exists "pgcrypto";
create extension if not exists "postgis";

-- 2) دالة تحديث updated_at تلقائياً
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

-- 3) جدول الورش ومزودي خدمة الطريق (workshops)
create table if not exists public.workshops (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name_ar text not null,
  name_en text not null,
  branch_ar text default '',
  branch_en text default '',
  phone text not null default '',
  whatsapp text default '',
  unit_plate text default '',
  opening_hours text default '24/7',
  verified boolean not null default true,
  is_available boolean not null default true,
  diagnostic_fee numeric(10, 2) not null default 0,
  currency_code text not null default 'SAR',
  rating numeric(3, 2) not null default 0,
  reviews_count integer not null default 0,
  supported_categories text[] not null default array['truck', 'trailer']::text[],
  supported_issues text[] not null default array['tire', 'battery', 'fuel', 'towing', 'other']::text[],
  location geography(Point, 4326) not null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_workshops_location_gist
  on public.workshops using gist (location);

create index if not exists idx_workshops_available
  on public.workshops (is_available);

drop trigger if exists trg_workshops_updated_at on public.workshops;
create trigger trg_workshops_updated_at
  before update on public.workshops
  for each row execute function public.set_updated_at();

-- 4) جدول طلبات المساعدة على الطريق (service_requests)
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  workshop_id uuid references public.workshops(id) on delete set null,
  assigned_dispatcher_id text,
  assigned_dispatcher_name text,
  driver_name text not null,
  driver_phone text not null,
  location_label text not null default '',
  driver_location geography(Point, 4326) not null,
  service_type text not null default 'other'
    check (service_type in ('battery', 'tire', 'fuel', 'towing', 'lockout', 'other')),
  vehicle_info text,
  notes text default '',
  photo_url text,
  -- بيانات فحص القطعة التالفة 3D (اسم القطعة، الكود، منطقة العطل، الخطورة، لقطة 3D)
  part_inspection jsonb,
  distance_km numeric(8, 2) not null default 0,
  eta_minutes integer not null default 15,
  status text not null default 'new'
    check (status in ('new', 'accepted', 'en_route', 'completed', 'cancelled')),
  technician_name text,
  technician_phone text,
  rejection_reason text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- ترقية آمنة في حال كان الجدول موجوداً مسبقاً بدون عمود part_inspection
alter table public.service_requests
  add column if not exists part_inspection jsonb;

alter table public.service_requests
  add column if not exists assigned_dispatcher_id text;

alter table public.service_requests
  add column if not exists assigned_dispatcher_name text;

create index if not exists idx_service_requests_status
  on public.service_requests (status, created_at desc);

create index if not exists idx_service_requests_workshop_id
  on public.service_requests (workshop_id);

create index if not exists idx_service_requests_location_gist
  on public.service_requests using gist (driver_location);

drop trigger if exists trg_service_requests_updated_at on public.service_requests;
create trigger trg_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.set_updated_at();

-- 5) جدول سجل تغييرات الحالة (request_events) - اختياري للتدقيق والمتابعة
create table if not exists public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  status text not null,
  note text,
  actor text default 'system',
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_request_events_request_id
  on public.request_events (request_id, created_at desc);

-- 6) دالة بحث سريعة عن أقرب الورش داخل نطاق معين بالكيلومتر (RPC اختياري)
create or replace function public.find_nearby_workshops(
  driver_lat double precision,
  driver_lng double precision,
  radius_km double precision default 25
)
returns table (
  id uuid,
  slug text,
  name_ar text,
  name_en text,
  branch_ar text,
  phone text,
  whatsapp text,
  is_available boolean,
  diagnostic_fee numeric,
  currency_code text,
  rating numeric,
  reviews_count integer,
  lat double precision,
  lng double precision,
  distance_km double precision
)
language sql
stable
as $$
  select
    w.id,
    w.slug,
    w.name_ar,
    w.name_en,
    w.branch_ar,
    w.phone,
    w.whatsapp,
    w.is_available,
    w.diagnostic_fee,
    w.currency_code,
    w.rating,
    w.reviews_count,
    st_y(w.location::geometry) as lat,
    st_x(w.location::geometry) as lng,
    round((st_distance(w.location, st_setsrid(st_makepoint(driver_lng, driver_lat), 4326)::geography) / 1000.0)::numeric, 2)::double precision as distance_km
  from public.workshops w
  where st_dwithin(
    w.location,
    st_setsrid(st_makepoint(driver_lng, driver_lat), 4326)::geography,
    radius_km * 1000
  )
  order by distance_km asc
  limit 60;
$$;

-- 7) تفعيل Row Level Security (RLS)
alter table public.workshops enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_events enable row level security;

-- سياسات القراءة والكتابة للتطبيق العام (عدّلها لاحقاً لتقييد التحديث للمشرفين المسجلين عبر Auth)
drop policy if exists "Public read workshops" on public.workshops;
create policy "Public read workshops"
  on public.workshops for select
  using (true);

drop policy if exists "Public insert workshops" on public.workshops;
create policy "Public insert workshops"
  on public.workshops for insert
  with check (true);

drop policy if exists "Public read service_requests" on public.service_requests;
create policy "Public read service_requests"
  on public.service_requests for select
  using (true);

drop policy if exists "Public insert service_requests" on public.service_requests;
create policy "Public insert service_requests"
  on public.service_requests for insert
  with check (true);

drop policy if exists "Public update service_requests" on public.service_requests;
create policy "Public update service_requests"
  on public.service_requests for update
  using (true)
  with check (true);

drop policy if exists "Public read request_events" on public.request_events;
create policy "Public read request_events"
  on public.request_events for select
  using (true);

drop policy if exists "Public insert request_events" on public.request_events;
create policy "Public insert request_events"
  on public.request_events for insert
  with check (true);

-- 8) تفعيل المزامنة اللحظية (Supabase Realtime)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'service_requests'
  ) then
    alter publication supabase_realtime add table public.service_requests;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'workshops'
  ) then
    alter publication supabase_realtime add table public.workshops;
  end if;
end $$;
