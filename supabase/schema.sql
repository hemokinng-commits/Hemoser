-- ============================================================================
-- TruckAid Global — Fully Type-Safe & Upgrade-Safe Supabase Schema
-- يتوافق تلقائياً سواء كان عمود id في الجداول القديمة من نوع uuid أو text
-- انسخ هذا الكود بالكامل وشغّله في: Supabase Dashboard -> SQL Editor -> Run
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
  slug text unique,
  name_ar text not null default '',
  name_en text not null default '',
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
  location geography(Point, 4326),
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.workshops add column if not exists slug text;
alter table public.workshops add column if not exists name_ar text default '';
alter table public.workshops add column if not exists name_en text default '';
alter table public.workshops add column if not exists branch_ar text default '';
alter table public.workshops add column if not exists branch_en text default '';
alter table public.workshops add column if not exists phone text default '';
alter table public.workshops add column if not exists whatsapp text default '';
alter table public.workshops add column if not exists unit_plate text default '';
alter table public.workshops add column if not exists opening_hours text default '24/7';
alter table public.workshops add column if not exists verified boolean not null default true;
alter table public.workshops add column if not exists is_available boolean not null default true;
alter table public.workshops add column if not exists diagnostic_fee numeric(10, 2) not null default 0;
alter table public.workshops add column if not exists currency_code text not null default 'SAR';
alter table public.workshops add column if not exists rating numeric(3, 2) not null default 0;
alter table public.workshops add column if not exists reviews_count integer not null default 0;
alter table public.workshops add column if not exists supported_categories text[] not null default array['truck', 'trailer']::text[];
alter table public.workshops add column if not exists supported_issues text[] not null default array['tire', 'battery', 'fuel', 'towing', 'other']::text[];
alter table public.workshops add column if not exists location geography(Point, 4326);
alter table public.workshops add column if not exists created_at timestamptz not null default timezone('utc'::text, now());
alter table public.workshops add column if not exists updated_at timestamptz not null default timezone('utc'::text, now());

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'workshops' and column_name = 'available'
  ) then
    execute 'update public.workshops set is_available = coalesce(available, true) where is_available is null';
  end if;
end $$;

create index if not exists idx_workshops_location_gist on public.workshops using gist (location);
create index if not exists idx_workshops_available on public.workshops (is_available);

drop trigger if exists trg_workshops_updated_at on public.workshops;
create trigger trg_workshops_updated_at
  before update on public.workshops
  for each row execute function public.set_updated_at();

-- 4) جدول طلبات المساعدة على الطريق (service_requests)
-- ملاحظة: ننشئ workshop_id بدون قيد أجنبي صلب لتجنب تعارض uuid مع text في الجداول القديمة
create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  workshop_id text,
  assigned_dispatcher_id text,
  assigned_dispatcher_name text,
  driver_name text not null,
  driver_phone text not null,
  location_label text not null default '',
  driver_location geography(Point, 4326),
  service_type text not null default 'other',
  vehicle_info text,
  notes text default '',
  photo_url text,
  part_inspection jsonb,
  distance_km numeric(8, 2) not null default 0,
  eta_minutes integer not null default 15,
  status text not null default 'new',
  technician_name text,
  technician_phone text,
  rejection_reason text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.service_requests add column if not exists workshop_id text;
alter table public.service_requests add column if not exists assigned_dispatcher_id text;
alter table public.service_requests add column if not exists assigned_dispatcher_name text;
alter table public.service_requests add column if not exists location_label text default '';
alter table public.service_requests add column if not exists driver_location geography(Point, 4326);
alter table public.service_requests add column if not exists service_type text default 'other';
alter table public.service_requests add column if not exists vehicle_info text;
alter table public.service_requests add column if not exists notes text default '';
alter table public.service_requests add column if not exists photo_url text;
alter table public.service_requests add column if not exists part_inspection jsonb;
alter table public.service_requests add column if not exists distance_km numeric(8, 2) default 0;
alter table public.service_requests add column if not exists eta_minutes integer default 15;
alter table public.service_requests add column if not exists technician_name text;
alter table public.service_requests add column if not exists technician_phone text;
alter table public.service_requests add column if not exists rejection_reason text;
alter table public.service_requests add column if not exists created_at timestamptz not null default timezone('utc'::text, now());
alter table public.service_requests add column if not exists updated_at timestamptz not null default timezone('utc'::text, now());

-- ربط المفتاح الأجنبي فقط إذا تطابق نوعا العمودين (workshops.id و service_requests.workshop_id)
do $$
declare
  w_type text;
  sr_type text;
begin
  select data_type into w_type from information_schema.columns
    where table_schema = 'public' and table_name = 'workshops' and column_name = 'id';
  select data_type into sr_type from information_schema.columns
    where table_schema = 'public' and table_name = 'service_requests' and column_name = 'workshop_id';

  if w_type = sr_type and not exists (
    select 1 from pg_constraint where conname = 'service_requests_workshop_id_fkey'
  ) then
    execute 'alter table public.service_requests add constraint service_requests_workshop_id_fkey foreign key (workshop_id) references public.workshops(id) on delete set null';
  end if;
end $$;

create index if not exists idx_service_requests_status on public.service_requests (status, created_at desc);
create index if not exists idx_service_requests_workshop_id on public.service_requests (workshop_id);
create index if not exists idx_service_requests_location_gist on public.service_requests using gist (driver_location);

drop trigger if exists trg_service_requests_updated_at on public.service_requests;
create trigger trg_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.set_updated_at();

-- 5) جدول سجل تغييرات الحالة (request_events) متوافق مع uuid أو text
create table if not exists public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  status text not null,
  note text,
  actor text default 'system',
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_request_events_request_id on public.request_events (request_id, created_at desc);

-- 6) دالة البحث الجغرافي عن أقرب الورش (id بصيغة text ليتوافق مع أي نوع قديم)
drop function if exists public.find_nearby_workshops(double precision, double precision, double precision);
create or replace function public.find_nearby_workshops(
  driver_lat double precision,
  driver_lng double precision,
  radius_km double precision default 25
)
returns table (
  id text,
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
    w.id::text as id,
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
  where w.location is not null
    and st_dwithin(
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

drop policy if exists "Public read workshops" on public.workshops;
create policy "Public read workshops" on public.workshops for select using (true);
drop policy if exists "Public insert workshops" on public.workshops;
create policy "Public insert workshops" on public.workshops for insert with check (true);

drop policy if exists "Public read service_requests" on public.service_requests;
create policy "Public read service_requests" on public.service_requests for select using (true);
drop policy if exists "Public insert service_requests" on public.service_requests;
create policy "Public insert service_requests" on public.service_requests for insert with check (true);
drop policy if exists "Public update service_requests" on public.service_requests;
create policy "Public update service_requests" on public.service_requests for update using (true) with check (true);

drop policy if exists "Public read request_events" on public.request_events;
create policy "Public read request_events" on public.request_events for select using (true);
drop policy if exists "Public insert request_events" on public.request_events;
create policy "Public insert request_events" on public.request_events for insert with check (true);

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
