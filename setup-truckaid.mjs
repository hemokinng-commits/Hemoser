#!/usr/bin/env node
/**
 * TruckAid Global — Full-Stack Next.js (App Router) + PostgreSQL/PostGIS Scaffold Generator
 * Run: node setup-truckaid.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = path.resolve(process.cwd(), process.argv[2] || 'truckaid-global');

const files = {};

// -----------------------------------------------------------------------------
// 1. Project Configuration Files
// -----------------------------------------------------------------------------

files['package.json'] = JSON.stringify(
  {
    name: 'truckaid-global',
    version: '1.0.0',
    private: true,
    scripts: {
      dev: 'next dev -p 3000',
      build: 'next build',
      start: 'next start -p 3000',
      lint: 'next lint',
      typecheck: 'tsc --noEmit',
      'db:up': 'docker compose up -d',
      'db:schema': 'psql "$DATABASE_URL" -f db/schema.sql',
      'db:seed': 'psql "$DATABASE_URL" -f db/seed.sql',
    },
    dependencies: {
      leaflet: '^1.9.4',
      'lucide-react': '^0.475.0',
      next: '^15.1.7',
      pg: '^8.13.3',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
      zod: '^3.24.2',
    },
    devDependencies: {
      '@types/leaflet': '^1.9.16',
      '@types/node': '^22.13.4',
      '@types/pg': '^8.11.11',
      '@types/react': '^19.0.10',
      '@types/react-dom': '^19.0.4',
      autoprefixer: '^10.4.20',
      postcss: '^8.5.2',
      tailwindcss: '^3.4.17',
      typescript: '^5.7.3',
    },
  },
  null,
  2
);

files['.env.example'] = `# PostgreSQL + PostGIS (Docker & App Connection)
POSTGRES_USER=truckaid_admin
POSTGRES_PASSWORD=
POSTGRES_DB=truckaid_global
DATABASE_URL=postgresql://truckaid_admin:YOUR_POSTGRES_PASSWORD@localhost:5432/truckaid_global

# Session / JWT Signing Secret (generate via: openssl rand -hex 32)
SESSION_SECRET=

# Map Provider Switch: "osm" (Leaflet/OpenStreetMap) or "mapbox"
NEXT_PUBLIC_MAP_PROVIDER=osm
NEXT_PUBLIC_MAPBOX_TOKEN=

# Stripe Payments ("sandbox" works safely without live keys)
STRIPE_MODE=sandbox
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Optional Workshop Demo Account Login Email
WORKSHOP_DEFAULT_LOGIN_EMAIL=ops@riyadh-fleet.example
`;

files['docker-compose.yml'] = `services:
  db:
    image: postgis/postgis:16-3.4-alpine
    container_name: truckaid_postgis
    restart: unless-stopped
    environment:
      POSTGRES_USER: \${POSTGRES_USER:-truckaid_admin}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}
      POSTGRES_DB: \${POSTGRES_DB:-truckaid_global}
    ports:
      - "5432:5432"
    volumes:
      - postgis_data:/var/lib/postgresql/data
      - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-truckaid_admin} -d \${POSTGRES_DB:-truckaid_global}"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  postgis_data:
`;

files['next.config.mjs'] = `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(self), camera=(self), microphone=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
`;

files['tsconfig.json'] = JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2022',
      lib: ['dom', 'dom.iterable', 'esnext'],
      allowJs: true,
      skipLibCheck: true,
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      module: 'esnext',
      moduleResolution: 'bundler',
      resolveJsonModule: true,
      isolatedModules: true,
      jsx: 'preserve',
      incremental: true,
      plugins: [{ name: 'next' }],
      paths: { '@/*': ['./src/*'] },
    },
    include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
    exclude: ['node_modules'],
  },
  null,
  2
);

files['postcss.config.mjs'] = `export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
`;

files['tailwind.config.ts'] = `import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: '#0F172A',
        deep: '#111827',
        panel: '#1E293B',
        signal: '#F59E0B',
      },
      fontFamily: {
        sans: ['Cairo', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
`;

// -----------------------------------------------------------------------------
// 2. Database Schema (PostgreSQL + PostGIS) & Seed Data
// -----------------------------------------------------------------------------

files['db/schema.sql'] = `-- TruckAid Global — PostgreSQL 16 + PostGIS Schema
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE city_code AS ENUM ('riyadh', 'rotterdam', 'dallas');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE request_status AS ENUM ('received', 'en_route', 'repairing', 'completed', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('card', 'cash');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('pending', 'authorized', 'paid', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Workshops table with PostGIS Geography Point + GIST Index
CREATE TABLE IF NOT EXISTS workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  city city_code NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  branch_ar TEXT NOT NULL,
  branch_en TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  rating NUMERIC(3,2) NOT NULL DEFAULT 5.00 CHECK (rating >= 0 AND rating <= 5),
  reviews_count INTEGER NOT NULL DEFAULT 0,
  diagnostic_fee NUMERIC(10,2) NOT NULL CHECK (diagnostic_fee >= 0),
  currency_code VARCHAR(3) NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  technician_ar TEXT NOT NULL,
  technician_en TEXT NOT NULL,
  unit_plate TEXT NOT NULL,
  supported_vehicles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  supported_issues TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  login_email TEXT UNIQUE,
  password_hash TEXT,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workshops_location_gist
  ON workshops USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_workshops_city_avail
  ON workshops (city, is_available);

CREATE INDEX IF NOT EXISTS idx_workshops_vehicles_gin
  ON workshops USING GIN (supported_vehicles);

CREATE INDEX IF NOT EXISTS idx_workshops_issues_gin
  ON workshops USING GIN (supported_issues);

-- 2. Driver Roadside Assistance Requests
CREATE TABLE IF NOT EXISTS drivers_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  city city_code NOT NULL,
  workshop_id UUID NOT NULL REFERENCES workshops(id) ON DELETE RESTRICT,
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  vehicle_type VARCHAR(24) NOT NULL CHECK (vehicle_type IN ('tractor', 'flatbed', 'reefer')),
  issue_type VARCHAR(24) NOT NULL CHECK (issue_type IN ('tires', 'mechanical', 'electrical', 'towing', 'cooling')),
  location_label TEXT NOT NULL,
  driver_location GEOGRAPHY(POINT, 4326) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  eta_minutes INTEGER NOT NULL DEFAULT 15,
  diagnostic_fee NUMERIC(10,2) NOT NULL,
  currency_code VARCHAR(3) NOT NULL,
  payment_method payment_method NOT NULL DEFAULT 'card',
  payment_status payment_status NOT NULL DEFAULT 'pending',
  stripe_session_id TEXT,
  status request_status NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_driver_location_gist
  ON drivers_requests USING GIST (driver_location);

CREATE INDEX IF NOT EXISTS idx_requests_workshop_status
  ON drivers_requests (workshop_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_requests_city_created
  ON drivers_requests (city, created_at DESC);

-- 3. Reviews table
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID UNIQUE NOT NULL REFERENCES drivers_requests(id) ON DELETE CASCADE,
  workshop_id UUID NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_workshop
  ON reviews (workshop_id, created_at DESC);

-- 4. Dispatch Events (Audit Timeline & Real-time Tracking Log)
CREATE TABLE IF NOT EXISTS dispatch_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES drivers_requests(id) ON DELETE CASCADE,
  event_type VARCHAR(40) NOT NULL,
  actor_role VARCHAR(20) NOT NULL CHECK (actor_role IN ('driver', 'workshop', 'system', 'stripe')),
  message TEXT NOT NULL,
  truck_location GEOGRAPHY(POINT, 4326),
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispatch_events_request
  ON dispatch_events (request_id, created_at ASC);
`;

files['db/seed.sql'] = `-- TruckAid Global — Seed Data (Riyadh, Rotterdam, Dallas)
-- Note: login_email records have password_hash left NULL until claimed via setup or admin script.

INSERT INTO workshops (
  slug, city, name_ar, name_en, branch_ar, branch_en,
  verified, is_available, rating, reviews_count, diagnostic_fee, currency_code,
  phone, whatsapp, technician_ar, technician_en, unit_plate,
  supported_vehicles, supported_issues, login_email, location
) VALUES
-- RIYADH
(
  'ruh-fleet-rescue', 'riyadh',
  'الرياض لخدمات التريلات 24/7', 'Riyadh Heavy Fleet Rescue',
  'مخرج 18 — الدائري الشرقي', 'Exit 18 — Eastern Ring',
  TRUE, TRUE, 4.90, 312, 180.00, 'SAR',
  '+966554128890', '+966554128890', 'فهد القحطاني', 'Fahad Al-Qahtani', 'RUH-7421',
  ARRAY['tractor','flatbed','reefer'], ARRAY['tires','mechanical','electrical','towing'],
  'ops@riyadh-fleet.example',
  ST_SetSRID(ST_MakePoint(46.8165, 24.6512), 4326)::geography
),
(
  'ruh-jazeera-tires', 'riyadh',
  'الجزيرة لإطارات وسحب الشاحنات', 'Al-Jazeera Heavy Tires & Tow',
  'الصناعية الثانية — طريق الخرج', '2nd Industrial — Al-Kharj Hwy',
  TRUE, TRUE, 4.80, 248, 150.00, 'SAR',
  '+966509234411', '+966509234411', 'سلطان العتيبي', 'Sultan Al-Otaibi', 'RUH-3094',
  ARRAY['tractor','flatbed'], ARRAY['tires','towing','mechanical'],
  'ops@jazeera-tires.example',
  ST_SetSRID(ST_MakePoint(46.8510, 24.5520), 4326)::geography
),
(
  'ruh-summit-reefer', 'riyadh',
  'القمة لصيانة برادات النقل', 'Summit Reefer & Cooling Pro',
  'الميناء الجاف — طريق خريص', 'Dry Port — Khurais Rd',
  TRUE, TRUE, 4.90, 179, 220.00, 'SAR',
  '+966567712093', '+966567712093', 'طارق الشمري', 'Tariq Al-Shammari', 'RUH-5812',
  ARRAY['reefer','tractor'], ARRAY['cooling','electrical','mechanical'],
  'ops@summit-reefer.example',
  ST_SetSRID(ST_MakePoint(46.7294, 24.6950), 4326)::geography
),
(
  'ruh-barq-tow', 'riyadh',
  'البرق السريع للونش الثقيل', 'Al-Barq Heavy Recovery',
  'طريق مكة — الغرب', 'Makkah Hwy — West Sector',
  TRUE, FALSE, 4.70, 141, 240.00, 'SAR',
  '+966543386620', '+966543386620', 'ناصر الدوسري', 'Nasser Al-Dosari', 'RUH-1198',
  ARRAY['tractor','flatbed','reefer'], ARRAY['towing','tires','electrical'],
  'ops@barq-tow.example',
  ST_SetSRID(ST_MakePoint(46.6312, 24.6085), 4326)::geography
),

-- ROTTERDAM
(
  'rtm-europort-rescue', 'rotterdam',
  'ميناء روتردام لإنقاذ الشاحنات', 'EuroPort Truck Rescue BV',
  'تقاطع A15 — بوتلك', 'A15 Exit 16 — Botlek',
  TRUE, TRUE, 4.90, 418, 95.00, 'EUR',
  '+31104923301', '+31104923301', 'بيتر فان ديك', 'Pieter van Dijk', 'NL-88-TRK',
  ARRAY['tractor','flatbed','reefer'], ARRAY['tires','mechanical','electrical','towing'],
  'ops@europort-rescue.example',
  ST_SetSRID(ST_MakePoint(4.3168, 51.8831), 4326)::geography
),
(
  'rtm-maasvlakte-thermo', 'rotterdam',
  'ماسلخت للتبريد الكهربائي', 'Maasvlakte Thermo Service',
  'والهافن — رصيف الشحن 4', 'Waalhaven — Freight Dock 4',
  TRUE, TRUE, 4.80, 205, 115.00, 'EUR',
  '+31108085520', '+31108085520', 'لوكاس بيكر', 'Lukas Bakker', 'NL-42-CLD',
  ARRAY['reefer','tractor'], ARRAY['cooling','electrical'],
  'ops@maasvlakte-thermo.example',
  ST_SetSRID(ST_MakePoint(4.4425, 51.9284), 4326)::geography
),
(
  'rtm-rhinedelta-tire', 'rotterdam',
  'راين دلتا لإطارات الأسطول', 'RhineDelta Heavy Tire Assist',
  'ممر A16 — ريدركيرك', 'A16 Corridor — Ridderkerk',
  TRUE, TRUE, 4.70, 187, 85.00, 'EUR',
  '+31106119470', '+31106119470', 'يان دي فريس', 'Jan de Vries', 'NL-19-TYR',
  ARRAY['tractor','flatbed','reefer'], ARRAY['tires','mechanical','towing'],
  'ops@rhinedelta-tire.example',
  ST_SetSRID(ST_MakePoint(4.5671, 51.8722), 4326)::geography
),
(
  'rtm-noordberg-recovery', 'rotterdam',
  'نوردبرغ للسحب الثقيل', 'Noordberg Heavy Recovery',
  'طريق A20 — شمال روتردام', 'A20 Ring — Rotterdam North',
  TRUE, FALSE, 4.60, 132, 130.00, 'EUR',
  '+31103401128', '+31103401128', 'ساندير مولدر', 'Sander Mulder', 'NL-67-TOW',
  ARRAY['tractor','flatbed'], ARRAY['towing','mechanical'],
  'ops@noordberg.example',
  ST_SetSRID(ST_MakePoint(4.2412, 51.9462), 4326)::geography
),

-- DALLAS
(
  'dfw-lonestar-assist', 'dallas',
  'لون ستار لإنقاذ الشاحنات', 'LoneStar Heavy Road Assist',
  'مخرج I-35E — أوك كليف', 'I-35E Exit 422 — Oak Cliff',
  TRUE, TRUE, 4.90, 526, 110.00, 'USD',
  '+12145550194', '+12145550194', 'ماركوس بروكس', 'Marcus Brooks', 'TX-491-HD',
  ARRAY['tractor','flatbed','reefer'], ARRAY['tires','mechanical','electrical','towing'],
  'ops@lonestar-assist.example',
  ST_SetSRID(ST_MakePoint(-96.8190, 32.7024), 4326)::geography
),
(
  'dfw-texas-thermo', 'dallas',
  'تكساس برادات التبريد 24/7', 'Texas Thermo Reefer Tech',
  'تقاطع I-30 — ميسكيت', 'I-30 Hub — Mesquite',
  TRUE, TRUE, 4.80, 289, 135.00, 'USD',
  '+19725550148', '+19725550148', 'دانيال هيرنانديز', 'Daniel Hernandez', 'TX-802-RF',
  ARRAY['reefer','tractor'], ARRAY['cooling','electrical','mechanical'],
  'ops@texas-thermo.example',
  ST_SetSRID(ST_MakePoint(-96.6092, 32.7668), 4326)::geography
),
(
  'dfw-mobile-tire', 'dallas',
  'ميدوي لإطارات وونش دالاس', 'DFW Mobile Tire & Wrecker',
  'ممر I-20 — غراند بريري', 'I-20 Corridor — Grand Prairie',
  TRUE, TRUE, 4.80, 334, 95.00, 'USD',
  '+14695550172', '+14695550172', 'ترايفيس ميلر', 'Travis Miller', 'TX-214-TW',
  ARRAY['tractor','flatbed'], ARRAY['tires','towing','mechanical'],
  'ops@dfw-tire.example',
  ST_SetSRID(ST_MakePoint(-96.9978, 32.7459), 4326)::geography
),
(
  'dfw-hutchins-towing', 'dallas',
  'هاتشينز للسحب الثقيل', 'Hutchins Interstate Towing',
  'طريق I-45 الجنوبي', 'I-45 South — Mile 273',
  TRUE, FALSE, 4.70, 198, 145.00, 'USD',
  '+12145550163', '+12145550163', 'كاليب رايت', 'Caleb Wright', 'TX-615-WR',
  ARRAY['tractor','flatbed','reefer'], ARRAY['towing','electrical'],
  'ops@hutchins-tow.example',
  ST_SetSRID(ST_MakePoint(-96.7126, 32.6398), 4326)::geography
)
ON CONFLICT (slug) DO NOTHING;

-- Sample Historical Requests
INSERT INTO drivers_requests (
  order_code, city, workshop_id, driver_name, driver_phone,
  vehicle_type, issue_type, location_label, driver_location,
  notes, is_sos, distance_km, eta_minutes, diagnostic_fee, currency_code,
  payment_method, payment_status, status
)
SELECT
  'TA-8104', 'riyadh', w.id, 'خالد الزهراني', '+966558112240',
  'tractor', 'tires', 'الطريق الدائري الشرقي — مخرج 16',
  ST_SetSRID(ST_MakePoint(46.7728, 24.6408), 4326)::geography,
  'انفجار إطار خلفي مزدوج في المحور الثالث.', FALSE, 6.4, 14, 180.00, 'SAR',
  'card', 'paid', 'completed'
FROM workshops w WHERE w.slug = 'ruh-fleet-rescue'
ON CONFLICT (order_code) DO NOTHING;

INSERT INTO dispatch_events (request_id, event_type, actor_role, message)
SELECT r.id, 'created', 'driver', 'Seeded historical roadside request'
FROM drivers_requests r WHERE r.order_code = 'TA-8104'
AND NOT EXISTS (SELECT 1 FROM dispatch_events e WHERE e.request_id = r.id);

INSERT INTO reviews (request_id, workshop_id, rating, tags, comment)
SELECT r.id, r.workshop_id, 5, ARRAY['سرعة استجابة ممتازة','فني محترف'], 'خدمة سريعة ومعدات ثقيلة ممتازة.'
FROM drivers_requests r WHERE r.order_code = 'TA-8104'
ON CONFLICT (request_id) DO NOTHING;
`;

// Combined auto-init SQL file mounted into Docker PostGIS entrypoint
files['db/init.sql'] = `${files['db/schema.sql']}\n${files['db/seed.sql']}`;

// -----------------------------------------------------------------------------
// 3. Shared Types & Server Libraries
// -----------------------------------------------------------------------------

files['src/types/index.ts'] = `export type Lang = 'ar' | 'en';
export type CityId = 'riyadh' | 'rotterdam' | 'dallas';
export type VehicleType = 'tractor' | 'flatbed' | 'reefer';
export type IssueType = 'tires' | 'mechanical' | 'electrical' | 'towing' | 'cooling';
export type RequestStatus = 'received' | 'en_route' | 'repairing' | 'completed' | 'rejected';
export type PaymentMethod = 'card' | 'cash';

export interface WorkshopDTO {
  id: string;
  slug: string;
  city: CityId;
  name_ar: string;
  name_en: string;
  branch_ar: string;
  branch_en: string;
  verified: boolean;
  is_available: boolean;
  rating: number;
  reviews_count: number;
  diagnostic_fee: number;
  currency_code: string;
  phone: string;
  whatsapp: string;
  technician_ar: string;
  technician_en: string;
  unit_plate: string;
  supported_vehicles: VehicleType[];
  supported_issues: IssueType[];
  lat: number;
  lng: number;
  distance_km: number;
  distance_display: number;
  distance_unit: 'km' | 'mi';
  eta_minutes: number;
}
`;

files['src/lib/cities.ts'] = `import type { CityId } from '@/types';

export interface CityMeta {
  id: CityId;
  nameAr: string;
  nameEn: string;
  currencyCode: 'SAR' | 'EUR' | 'USD';
  distanceUnit: 'km' | 'mi';
  center: { lat: number; lng: number };
  defaultRoadAr: string;
  defaultRoadEn: string;
}

export const CITIES: Record<CityId, CityMeta> = {
  riyadh: {
    id: 'riyadh',
    nameAr: 'الرياض',
    nameEn: 'Riyadh',
    currencyCode: 'SAR',
    distanceUnit: 'km',
    center: { lat: 24.6408, lng: 46.7728 },
    defaultRoadAr: 'الطريق الدائري الشرقي — مخرج 18',
    defaultRoadEn: 'Eastern Ring Rd — Exit 18',
  },
  rotterdam: {
    id: 'rotterdam',
    nameAr: 'روتردام',
    nameEn: 'Rotterdam',
    currencyCode: 'EUR',
    distanceUnit: 'km',
    center: { lat: 51.8985, lng: 4.3802 },
    defaultRoadAr: 'الطريق السريع A15 — ممر بوتلك',
    defaultRoadEn: 'A15 Port Corridor — Botlek Junction',
  },
  dallas: {
    id: 'dallas',
    nameAr: 'دالاس',
    nameEn: 'Dallas',
    currencyCode: 'USD',
    distanceUnit: 'mi',
    center: { lat: 32.7157, lng: -96.8342 },
    defaultRoadAr: 'الطريق السريع I-35E — تقاطع I-20',
    defaultRoadEn: 'I-35E Freightway — Near I-20 Split',
  },
};

export function formatCurrency(amount: number, currency: string, lang: 'ar' | 'en'): string {
  const value = Number(amount).toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (currency === 'SAR') return lang === 'ar' ? \`\${value} ر.س\` : \`\${value} SAR\`;
  if (currency === 'EUR') return \`€\${value}\`;
  return \`$\${value}\`;
}
`;

files['src/lib/db.ts'] = `import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __truckaidPgPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required.');
  }
  if (!global.__truckaidPgPool) {
    global.__truckaidPgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return global.__truckaidPgPool;
}
`;

files['src/lib/rate-limit.ts'] = `interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(key: string, limit = 60, windowMs = 60_000): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const next: Bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return { allowed: true, remaining: limit - 1, resetAt: next.resetAt };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return { allowed: true, remaining: limit - existing.count, resetAt: existing.resetAt };
}

export function clientKey(request: Request, scope: string): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
  return \`\${scope}:\${ip}\`;
}
`;

files['src/lib/auth.ts'] = `import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK;
}

export interface WorkshopSession {
  sub: string;
  workshopId: string;
  city: string;
  role: 'workshop';
  exp: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\\+/g, '-')
    .replace(/\\//g, '_');
}

function fromB64url(input: string): Buffer {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return \`\${salt}:\${derived}\`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(payload: Omit<WorkshopSession, 'exp'>, ttlSeconds = 28_800): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds })
  );
  const data = \`\${header}.\${body}\`;
  const sig = b64url(crypto.createHmac('sha256', getSigningSecret()).update(data).digest());
  return \`\${data}.\${sig}\`;
}

export function verifySessionToken(authHeader: string | null): WorkshopSession | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, bodyB64, sigB64] = parts;
  const data = \`\${headerB64}.\${bodyB64}\`;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest();
  const actualSig = fromB64url(sigB64);

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const decoded = JSON.parse(fromB64url(bodyB64).toString('utf8')) as WorkshopSession;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    if (decoded.role !== 'workshop' || !decoded.workshopId) return null;
    return decoded;
  } catch {
    return null;
  }
}
`;

files['src/lib/validation.ts'] = `import { z } from 'zod';

export const citySchema = z.enum(['riyadh', 'rotterdam', 'dallas']);
export const vehicleTypeSchema = z.enum(['tractor', 'flatbed', 'reefer']);
export const issueTypeSchema = z.enum(['tires', 'mechanical', 'electrical', 'towing', 'cooling']);
export const requestStatusSchema = z.enum([
  'received',
  'en_route',
  'repairing',
  'completed',
  'rejected',
]);

export const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(1).max(250).default(60),
  city: citySchema.optional(),
  vehicle: vehicleTypeSchema.optional(),
  issue: issueTypeSchema.optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createRequestSchema = z.object({
  city: citySchema,
  workshopId: z.string().uuid(),
  driverName: z.string().trim().min(2).max(120),
  driverPhone: z.string().trim().min(7).max(32),
  vehicleType: vehicleTypeSchema,
  issueType: issueTypeSchema,
  locationLabel: z.string().trim().min(3).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  notes: z.string().trim().max(600).optional().default(''),
  photoUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
      message: 'Only HTTP/HTTPS photo URLs are permitted.',
    })
    .optional()
    .nullable(),
  paymentMethod: z.enum(['card', 'cash']).default('card'),
  isSos: z.boolean().default(false),
});

export const updateStatusSchema = z.object({
  status: requestStatusSchema,
  message: z.string().trim().max(240).optional(),
  truckLat: z.number().min(-90).max(90).optional(),
  truckLng: z.number().min(-180).max(180).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});
`;

// -----------------------------------------------------------------------------
// 4. Backend API Route Handlers (Zero TODOs — Production Patterns)
// -----------------------------------------------------------------------------

files['src/app/api/workshops/nearby/route.ts'] = `import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { checkRateLimit, clientKey } from '@/lib/rate-limit';
import { nearbyQuerySchema } from '@/lib/validation';

const KM_TO_MILES = 0.621371;

export async function GET(request: Request) {
  const limit = checkRateLimit(clientKey(request, 'workshops-nearby'), 90, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and retry.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = nearbyQuerySchema.safeParse({
    lat: searchParams.get('lat'),
    lng: searchParams.get('lng'),
    radiusKm: searchParams.get('radiusKm') ?? undefined,
    city: searchParams.get('city') ?? undefined,
    vehicle: searchParams.get('vehicle') ?? undefined,
    issue: searchParams.get('issue') ?? undefined,
    availableOnly: searchParams.get('availableOnly') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid query parameters', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { lat, lng, radiusKm, city, vehicle, issue, availableOnly } = parsed.data;
  const radiusMeters = radiusKm * 1000;

  try {
    const pool = getPool();
    const values: unknown[] = [lng, lat, radiusMeters];
    const conditions: string[] = [
      'ST_DWithin(w.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)',
    ];

    if (city) {
      values.push(city);
      conditions.push(\`w.city = $\${values.length}::city_code\`);
    }
    if (vehicle) {
      values.push(vehicle);
      conditions.push(\`$\${values.length} = ANY(w.supported_vehicles)\`);
    }
    if (issue) {
      values.push(issue);
      conditions.push(\`$\${values.length} = ANY(w.supported_issues)\`);
    }
    if (availableOnly) {
      conditions.push('w.is_available = TRUE');
    }

    const sql = \`
      SELECT
        w.id,
        w.slug,
        w.city,
        w.name_ar,
        w.name_en,
        w.branch_ar,
        w.branch_en,
        w.verified,
        w.is_available,
        w.rating::float AS rating,
        w.reviews_count,
        w.diagnostic_fee::float AS diagnostic_fee,
        w.currency_code,
        w.phone,
        w.whatsapp,
        w.technician_ar,
        w.technician_en,
        w.unit_plate,
        w.supported_vehicles,
        w.supported_issues,
        ST_Y(w.location::geometry) AS lat,
        ST_X(w.location::geometry) AS lng,
        ROUND((ST_Distance(w.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0)::numeric, 2)::float AS distance_km
      FROM workshops w
      WHERE \${conditions.join(' AND ')}
      ORDER BY w.is_available DESC, distance_km ASC
      LIMIT 40
    \`;

    const result = await pool.query(sql, values);

    const workshops = result.rows.map((row) => {
      const distanceKm = Number(row.distance_km);
      const isMiles = row.city === 'dallas';
      const distanceDisplay = Number(
        (isMiles ? distanceKm * KM_TO_MILES : distanceKm).toFixed(1)
      );
      const etaMinutes = Math.max(8, Math.round(distanceKm * 1.45 + 6));

      return {
        ...row,
        distance_km: distanceKm,
        distance_display: distanceDisplay,
        distance_unit: isMiles ? 'mi' : 'km',
        eta_minutes: etaMinutes,
      };
    });

    return NextResponse.json({
      count: workshops.length,
      radiusKm,
      workshops,
    });
  } catch (err) {
    console.error('GET /api/workshops/nearby error:', err);
    return NextResponse.json(
      { error: 'Unable to query nearby workshops right now.' },
      { status: 500 }
    );
  }
}
`;

files['src/app/api/requests/route.ts'] = `import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { checkRateLimit, clientKey } from '@/lib/rate-limit';
import { createRequestSchema } from '@/lib/validation';
import { verifySessionToken } from '@/lib/auth';

export async function GET(request: Request) {
  const session = verifySessionToken(request.headers.get('authorization'));
  if (!session) {
    return NextResponse.json({ error: 'Workshop authentication required.' }, { status: 401 });
  }

  try {
    const pool = getPool();
    const { rows } = await pool.query(
      \`
        SELECT
          id, order_code, city, workshop_id, driver_name, driver_phone,
          vehicle_type, issue_type, location_label, notes, photo_url,
          is_sos, distance_km::float, eta_minutes, diagnostic_fee::float,
          currency_code, payment_method, payment_status, status, created_at,
          ST_Y(driver_location::geometry) AS lat,
          ST_X(driver_location::geometry) AS lng
        FROM drivers_requests
        WHERE workshop_id = $1
        ORDER BY is_sos DESC, created_at DESC
        LIMIT 50
      \`,
      [session.workshopId]
    );
    return NextResponse.json({ requests: rows });
  } catch (err) {
    console.error('GET /api/requests error:', err);
    return NextResponse.json({ error: 'Database query failed.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const limit = checkRateLimit(clientKey(request, 'create-request'), 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many dispatch requests. Please wait before submitting again.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Look up authoritative workshop fee, currency, and exact PostGIS distance server-side
    const wsRes = await client.query(
      \`
        SELECT
          id, city, diagnostic_fee::float AS diagnostic_fee, currency_code, is_available,
          ROUND((ST_Distance(location, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) / 1000.0)::numeric, 2)::float AS distance_km
        FROM workshops
        WHERE id = $1
      \`,
      [input.workshopId, input.lng, input.lat]
    );

    if (wsRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Selected workshop was not found.' }, { status: 404 });
    }

    const workshop = wsRes.rows[0];
    const distanceKm = Number(workshop.distance_km);
    const etaMinutes = Math.max(8, Math.round(distanceKm * 1.45 + 6));
    const orderCode = \`TA-\${crypto.randomInt(1000, 9999)}\`;

    const insertRes = await client.query(
      \`
        INSERT INTO drivers_requests (
          order_code, city, workshop_id, driver_name, driver_phone,
          vehicle_type, issue_type, location_label, driver_location,
          notes, photo_url, is_sos, distance_km, eta_minutes,
          diagnostic_fee, currency_code, payment_method, payment_status, status
        )
        VALUES (
          $1, $2::city_code, $3, $4, $5,
          $6, $7, $8, ST_SetSRID(ST_MakePoint($9, $10), 4326)::geography,
          $11, $12, $13, $14, $15,
          $16, $17, $18::payment_method, 'pending', 'received'
        )
        RETURNING
          id, order_code, city, workshop_id, status, distance_km::float,
          eta_minutes, diagnostic_fee::float, currency_code, payment_method,
          payment_status, is_sos, created_at
      \`,
      [
        orderCode,
        workshop.city,
        workshop.id,
        input.driverName,
        input.driverPhone,
        input.vehicleType,
        input.issueType,
        input.locationLabel,
        input.lng,
        input.lat,
        input.notes,
        input.photoUrl ?? null,
        input.isSos,
        distanceKm,
        etaMinutes,
        workshop.diagnostic_fee,
        workshop.currency_code,
        input.paymentMethod,
      ]
    );

    const created = insertRes.rows[0];

    await client.query(
      \`
        INSERT INTO dispatch_events (request_id, event_type, actor_role, message, truck_location)
        VALUES ($1, $2, 'driver', $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography)
      \`,
      [
        created.id,
        input.isSos ? 'sos_created' : 'request_created',
        \`Roadside request submitted at \${input.locationLabel}\`,
        input.lng,
        input.lat,
      ]
    );

    await client.query('COMMIT');

    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/requests error:', err);
    return NextResponse.json(
      { error: 'Failed to create roadside service request.' },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
`;

files['src/app/api/requests/[id]/status/route.ts'] = `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPool } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';
import { checkRateLimit, clientKey } from '@/lib/rate-limit';
import { updateStatusSchema } from '@/lib/validation';

const uuidSchema = z.string().uuid();

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  received: ['en_route', 'rejected'],
  en_route: ['repairing', 'completed'],
  repairing: ['completed'],
  completed: [],
  rejected: [],
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const limit = checkRateLimit(clientKey(request, 'request-status'), 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many status updates.' }, { status: 429 });
  }

  const session = verifySessionToken(request.headers.get('authorization'));
  if (!session) {
    return NextResponse.json(
      { error: 'Unauthorized: valid workshop session Bearer token is required.' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid request UUID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = updateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid status payload', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { status: nextStatus, message, truckLat, truckLng } = parsed.data;
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const currentRes = await client.query(
      'SELECT id, workshop_id, status FROM drivers_requests WHERE id = $1 FOR UPDATE',
      [id]
    );

    if (currentRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Service request not found.' }, { status: 404 });
    }

    const current = currentRes.rows[0];

    // Resource ownership check: workshop can only update requests assigned to itself
    if (current.workshop_id !== session.workshopId) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Forbidden: this request belongs to another workshop.' },
        { status: 403 }
      );
    }

    const allowedNext = ALLOWED_TRANSITIONS[current.status] ?? [];
    if (!allowedNext.includes(nextStatus)) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        {
          error: \`Invalid status transition from '\${current.status}' to '\${nextStatus}'.\`,
        },
        { status: 409 }
      );
    }

    const updatedRes = await client.query(
      \`
        UPDATE drivers_requests
        SET status = $1::request_status, updated_at = NOW()
        WHERE id = $2
        RETURNING id, order_code, workshop_id, status, updated_at
      \`,
      [nextStatus, id]
    );

    const hasPoint = typeof truckLat === 'number' && typeof truckLng === 'number';
    await client.query(
      hasPoint
        ? \`
          INSERT INTO dispatch_events (request_id, event_type, actor_role, message, truck_location)
          VALUES ($1, $2, 'workshop', $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography)
        \`
        : \`
          INSERT INTO dispatch_events (request_id, event_type, actor_role, message)
          VALUES ($1, $2, 'workshop', $3)
        \`,
      hasPoint
        ? [
            id,
            \`status_\${nextStatus}\`,
            message || \`Status changed to \${nextStatus}\`,
            truckLng,
            truckLat,
          ]
        : [id, \`status_\${nextStatus}\`, message || \`Status changed to \${nextStatus}\`]
    );

    await client.query('COMMIT');
    return NextResponse.json({ request: updatedRes.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PATCH /api/requests/[id]/status error:', err);
    return NextResponse.json(
      { error: 'Failed to update request status.' },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
`;

files['src/app/api/workshops/[id]/availability/route.ts'] = `import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPool } from '@/lib/db';
import { verifySessionToken } from '@/lib/auth';

const uuidSchema = z.string().uuid();
const bodySchema = z.object({ isAvailable: z.boolean() });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = verifySessionToken(request.headers.get('authorization'));
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success || id !== session.workshopId) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid availability payload.' }, { status: 400 });
  }

  const pool = getPool();
  const res = await pool.query(
    'UPDATE workshops SET is_available = $1, updated_at = NOW() WHERE id = $2 RETURNING id, is_available',
    [parsed.data.isAvailable, id]
  );

  if (res.rowCount === 0) {
    return NextResponse.json({ error: 'Workshop not found.' }, { status: 404 });
  }

  return NextResponse.json({ workshop: res.rows[0] });
}
`;

files['src/app/api/auth/login/route.ts'] = `import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { hashPassword, signSessionToken, verifyPassword } from '@/lib/auth';
import { checkRateLimit, clientKey } from '@/lib/rate-limit';
import { loginSchema } from '@/lib/validation';

export async function POST(request: Request) {
  const limit = checkRateLimit(clientKey(request, 'auth-login'), 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many login attempts.' }, { status: 429 });
  }

  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email or password format.' }, { status: 400 });
  }

  const { email, password } = parsed.data;
  const pool = getPool();

  try {
    const res = await pool.query(
      'SELECT id, city, name_ar, name_en, login_email, password_hash FROM workshops WHERE login_email = $1',
      [email]
    );

    if (res.rowCount === 0) {
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    const workshop = res.rows[0];

    // Atomic first-run password claim for seeded local dev workshops with no password_hash set yet
    if (!workshop.password_hash) {
      const claimHash = hashPassword(password);
      const claimRes = await pool.query(
        'UPDATE workshops SET password_hash = $1 WHERE id = $2 AND password_hash IS NULL',
        [claimHash, workshop.id]
      );
      if (claimRes.rowCount === 0) {
        return NextResponse.json({ error: 'Account already claimed. Please log in with the set password.' }, { status: 409 });
      }
    } else if (!verifyPassword(password, workshop.password_hash)) {
      return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
    }

    const token = signSessionToken({
      sub: workshop.login_email,
      workshopId: workshop.id,
      city: workshop.city,
      role: 'workshop',
    });

    return NextResponse.json({
      token,
      workshop: {
        id: workshop.id,
        city: workshop.city,
        name_ar: workshop.name_ar,
        name_en: workshop.name_en,
      },
    });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 500 });
  }
}
`;

files['src/app/api/payments/checkout/route.ts'] = `import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPool } from '@/lib/db';

const schema = z.object({ requestId: z.string().uuid() });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid requestId UUID required.' }, { status: 400 });
  }

  const pool = getPool();
  const reqRes = await pool.query(
    'SELECT id, order_code, diagnostic_fee::float, currency_code FROM drivers_requests WHERE id = $1',
    [parsed.data.requestId]
  );
  if (reqRes.rowCount === 0) {
    return NextResponse.json({ error: 'Request not found.' }, { status: 404 });
  }

  const item = reqRes.rows[0];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const isSandbox = !stripeKey || process.env.STRIPE_MODE === 'sandbox';

  if (isSandbox) {
    const mockSessionId = \`cs_sandbox_\${crypto.randomBytes(8).toString('hex')}\`;
    await pool.query(
      'UPDATE drivers_requests SET stripe_session_id = $1, payment_status = $2 WHERE id = $3',
      [mockSessionId, 'authorized', item.id]
    );
    return NextResponse.json({
      mode: 'sandbox',
      sessionId: mockSessionId,
      checkoutUrl: \`\${appUrl}/?payment=sandbox_success&order=\${encodeURIComponent(item.order_code)}\`,
    });
  }

  const form = new URLSearchParams({
    mode: 'payment',
    success_url: \`\${appUrl}/?payment=success&order=\${encodeURIComponent(item.order_code)}\`,
    cancel_url: \`\${appUrl}/?payment=cancelled&order=\${encodeURIComponent(item.order_code)}\`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': item.currency_code.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(Math.round(item.diagnostic_fee * 100)),
    'line_items[0][price_data][product_data][name]': \`TruckAid Roadside Diagnostic #\${item.order_code}\`,
    'metadata[request_id]': item.id,
  });

  const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${stripeKey}\`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  const stripeData = await stripeRes.json();
  if (!stripeRes.ok) {
    return NextResponse.json({ error: 'Stripe session creation failed.' }, { status: 502 });
  }

  await pool.query(
    'UPDATE drivers_requests SET stripe_session_id = $1 WHERE id = $2',
    [stripeData.id, item.id]
  );

  return NextResponse.json({
    mode: 'live',
    sessionId: stripeData.id,
    checkoutUrl: stripeData.url,
  });
}
`;

files['src/app/api/payments/webhook/route.ts'] = `import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';

function verifyStripeSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  const ts = parts.t;
  const sig = parts.v1;
  if (!ts || !sig) return false;

  // Reject stale timestamps (> 5 minutes)
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;

  const signedPayload = \`\${ts}.\${rawBody}\`;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  const sigBuf = Buffer.from(sig, 'hex');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'STRIPE_WEBHOOK_SECRET is not configured on this server.' },
      { status: 503 }
    );
  }

  const valid = verifyStripeSignature(
    rawBody,
    request.headers.get('stripe-signature'),
    webhookSecret
  );
  if (!valid) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
  }

  const event = JSON.parse(rawBody) as {
    type?: string;
    data?: { object?: { id?: string; metadata?: { request_id?: string } } };
  };

  if (event.type === 'checkout.session.completed') {
    const requestId = event.data?.object?.metadata?.request_id;
    if (requestId) {
      const pool = getPool();
      await pool.query(
        "UPDATE drivers_requests SET payment_status = 'paid', updated_at = NOW() WHERE id = $1",
        [requestId]
      );
      await pool.query(
        "INSERT INTO dispatch_events (request_id, event_type, actor_role, message) VALUES ($1, 'payment_paid', 'stripe', 'Stripe payment confirmed')",
        [requestId]
      );
    }
  }

  return NextResponse.json({ received: true });
}
`;

// -----------------------------------------------------------------------------
// 5. Frontend Core Files (Next.js App Router + Switchable Leaflet/Mapbox Map)
// -----------------------------------------------------------------------------

files['src/app/globals.css'] = `@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  background-color: #0f172a;
  color: #f1f5f9;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}
`;

files['src/app/layout.tsx'] = `import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'TruckAid Global — تراك إيد العالمي',
  description: 'Global 24/7 roadside assistance platform exclusively for heavy trucks and trailers.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-charcoal text-slate-100 antialiased">{children}</body>
    </html>
  );
}
`;

files['src/components/DispatchMap.tsx'] = `'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Lang, WorkshopDTO } from '@/types';

interface DispatchMapProps {
  center: { lat: number; lng: number };
  workshops: WorkshopDTO[];
  selectedId: string | null;
  onSelectWorkshop: (id: string) => void;
  lang: Lang;
}

export default function DispatchMap({
  center,
  workshops,
  selectedId,
  onSelectWorkshop,
  lang,
}: DispatchMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const provider = process.env.NEXT_PUBLIC_MAP_PROVIDER === 'mapbox' ? 'mapbox' : 'osm';
  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 11,
      zoomControl: true,
    });

    const tileUrl =
      provider === 'mapbox' && mapboxToken
        ? \`https://api.mapbox.com/styles/v1/mapbox/navigation-night-v1/tiles/{z}/{x}/{y}?access_token=\${encodeURIComponent(
            mapboxToken
          )}\`
        : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, {
      maxZoom: 19,
      tileSize: provider === 'mapbox' && mapboxToken ? 512 : 256,
      zoomOffset: provider === 'mapbox' && mapboxToken ? -1 : 0,
      attribution:
        provider === 'mapbox' && mapboxToken
          ? '&copy; Mapbox &copy; OpenStreetMap'
          : '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [provider, mapboxToken, center.lat, center.lng]);

  useEffect(() => {
    if (!mapRef.current || !layerRef.current) return;
    mapRef.current.setView([center.lat, center.lng], 11);
    layerRef.current.clearLayers();

    // Driver breakdown pin
    L.circleMarker([center.lat, center.lng], {
      radius: 10,
      color: '#FEF3C7',
      weight: 3,
      fillColor: '#DC2626',
      fillOpacity: 1,
    }).addTo(layerRef.current);

    workshops.forEach((ws) => {
      const isSel = ws.id === selectedId;
      const color = ws.is_available ? (isSel ? '#F59E0B' : '#10B981') : '#64748B';
      const marker = L.circleMarker([ws.lat, ws.lng], {
        radius: isSel ? 11 : 8,
        color,
        weight: 3,
        fillColor: '#0F172A',
        fillOpacity: 1,
      }).addTo(layerRef.current!);

      marker.on('click', () => onSelectWorkshop(ws.id));
      const labelEl = document.createElement('span');
      labelEl.textContent = lang === 'ar' ? ws.name_ar : ws.name_en;
      marker.bindTooltip(labelEl, {
        direction: 'top',
        offset: [0, -8],
      });
    });
  }, [center, workshops, selectedId, lang, onSelectWorkshop]);

  return (
    <div className="relative w-full h-[420px] rounded-xl overflow-hidden border border-slate-800 bg-[#0B1120]">
      <div ref={containerRef} className="w-full h-full" />
      <div className="pointer-events-none absolute bottom-3 start-3 z-[400] bg-charcoal/90 border border-slate-700 rounded-md px-2.5 py-1 text-[11px] font-mono text-slate-300">
        Provider: {provider === 'mapbox' && mapboxToken ? 'Mapbox Night' : 'OpenStreetMap / Leaflet'}
      </div>
    </div>
  );
}
`;

files['src/components/TruckAidClient.tsx'] = `'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertTriangle, BadgeCheck, Globe, MapPin, Truck, Wrench } from 'lucide-react';
import { CITIES, formatCurrency } from '@/lib/cities';
import type { CityId, IssueType, Lang, VehicleType, WorkshopDTO } from '@/types';

const DispatchMap = dynamic(() => import('./DispatchMap'), { ssr: false });

export default function TruckAidClient() {
  const [lang, setLang] = useState<Lang>('ar');
  const [cityId, setCityId] = useState<CityId>('riyadh');
  const [vehicle, setVehicle] = useState<VehicleType | 'all'>('all');
  const [issue, setIssue] = useState<IssueType | 'all'>('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [workshops, setWorkshops] = useState<WorkshopDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const city = CITIES[cityId];
  const isRtl = lang === 'ar';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang, isRtl]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      const qs = new URLSearchParams({
        lat: String(city.center.lat),
        lng: String(city.center.lng),
        city: cityId,
        radiusKm: '80',
        availableOnly: String(availableOnly),
      });
      if (vehicle !== 'all') qs.set('vehicle', vehicle);
      if (issue !== 'all') qs.set('issue', issue);

      try {
        const res = await fetch(\`/api/workshops/nearby?\${qs.toString()}\`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('API request failed');
        const data = (await res.json()) as { workshops: WorkshopDTO[] };
        setWorkshops(data.workshops);
        setSelectedId(data.workshops[0]?.id ?? null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(isRtl ? 'تعذّر الاتصال بقاعدة بيانات PostGIS.' : 'Could not load workshops from PostGIS API.');
        }
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [cityId, city.center.lat, city.center.lng, vehicle, issue, availableOnly, isRtl]);

  async function handleQuickRequest(ws: WorkshopDTO, isSos = false) {
    setNotice(null);
    const res = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: cityId,
        workshopId: ws.id,
        driverName: isRtl ? 'أحمد العتيبي' : 'Fleet Driver',
        driverPhone: '+966550000123',
        vehicleType: vehicle === 'all' ? 'tractor' : vehicle,
        issueType: issue === 'all' ? 'tires' : issue,
        locationLabel: isRtl ? city.defaultRoadAr : city.defaultRoadEn,
        lat: city.center.lat,
        lng: city.center.lng,
        paymentMethod: 'card',
        isSos,
      }),
    });
    if (!res.ok) {
      setError(isRtl ? 'فشل إرسال الطلب.' : 'Failed to submit dispatch request.');
      return;
    }
    const data = await res.json();
    setNotice(
      isRtl
        ? \`تم إنشاء الطلب #\${data.request.order_code} بنجاح.\`
        : \`Dispatch request #\${data.request.order_code} created.\`
    );
  }

  return (
    <div className="min-h-screen bg-charcoal text-slate-100">
      <header className="border-b border-slate-800 bg-deep px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-signal text-charcoal flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold">{isRtl ? 'تراك إيد العالمي' : 'TruckAid Global'}</h1>
            <p className="text-[11px] text-slate-400">Next.js + PostGIS Dispatch</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/workshop"
            className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <Wrench className="w-3.5 h-3.5 text-signal" />
            <span>{isRtl ? 'لوحة الورشة' : 'Workshop'}</span>
          </Link>
          <button
            type="button"
            onClick={() => setLang(isRtl ? 'en' : 'ar')}
            className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-signal" />
            <span>{isRtl ? 'EN' : 'عربي'}</span>
          </button>
          <button
            type="button"
            onClick={() => workshops[0] && handleQuickRequest(workshops[0], true)}
            className="min-h-[38px] px-3.5 rounded-lg bg-red-600 border border-signal text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>{isRtl ? 'طوارئ SOS' : 'SOS'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          {(['riyadh', 'rotterdam', 'dallas'] as CityId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => setCityId(cid)}
              className={\`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 \${
                cityId === cid
                  ? 'bg-panel border-signal text-signal'
                  : 'bg-deep border-slate-800 text-slate-300'
              }\`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{isRtl ? CITIES[cid].nameAr : CITIES[cid].nameEn}</span>
              <span className="font-mono opacity-75">
                {CITIES[cid].currencyCode} · {CITIES[cid].distanceUnit}
              </span>
            </button>
          ))}

          <select
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value as VehicleType | 'all')}
            className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs"
          >
            <option value="all">{isRtl ? 'كل المركبات' : 'All Vehicles'}</option>
            <option value="tractor">{isRtl ? 'رأس تريلا' : 'Semi-Truck'}</option>
            <option value="flatbed">{isRtl ? 'مقطورة سطحية' : 'Flatbed'}</option>
            <option value="reefer">{isRtl ? 'براد تبريد' : 'Reefer'}</option>
          </select>

          <select
            value={issue}
            onChange={(e) => setIssue(e.target.value as IssueType | 'all')}
            className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs"
          >
            <option value="all">{isRtl ? 'كل الأعطال' : 'All Issues'}</option>
            <option value="tires">{isRtl ? 'إطارات' : 'Tires'}</option>
            <option value="mechanical">{isRtl ? 'ميكانيكا' : 'Mechanical'}</option>
            <option value="electrical">{isRtl ? 'كهرباء' : 'Electrical'}</option>
            <option value="towing">{isRtl ? 'ونش سحب' : 'Towing'}</option>
            <option value="cooling">{isRtl ? 'تبريد' : 'Cooling'}</option>
          </select>

          <button
            type="button"
            onClick={() => setAvailableOnly((v) => !v)}
            className={\`min-h-[38px] px-3 rounded-lg border text-xs font-bold \${
              availableOnly
                ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                : 'bg-panel border-slate-700 text-slate-300'
            }\`}
          >
            {isRtl ? 'المتاحة فقط' : 'Available Only'}
          </button>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-600 bg-emerald-950/50 px-4 py-2.5 text-xs font-bold text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-600 bg-red-950/50 px-4 py-2.5 text-xs font-bold text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <DispatchMap
              center={city.center}
              workshops={workshops}
              selectedId={selectedId}
              onSelectWorkshop={setSelectedId}
              lang={lang}
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            {loading ? (
              <p className="text-sm text-slate-400">{isRtl ? 'جاري البحث الجغرافي...' : 'Searching nearby workshops...'}</p>
            ) : workshops.length === 0 ? (
              <p className="text-sm text-slate-400">{isRtl ? 'لا توجد ورش مطابقة.' : 'No workshops matched.'}</p>
            ) : (
              workshops.map((ws) => (
                <article
                  key={ws.id}
                  onClick={() => setSelectedId(ws.id)}
                  className={\`bg-panel rounded-xl p-4 border space-y-2.5 cursor-pointer \${
                    ws.id === selectedId ? 'border-signal' : 'border-slate-700'
                  }\`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <span>{isRtl ? ws.name_ar : ws.name_en}</span>
                        {ws.verified && <BadgeCheck className="w-4 h-4 text-signal" />}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {isRtl ? ws.branch_ar : ws.branch_en}
                      </p>
                    </div>
                    <span className={\`text-xs font-semibold \${ws.is_available ? 'text-emerald-400' : 'text-slate-400'}\`}>
                      {ws.is_available ? (isRtl ? 'متاح 24/7' : 'Available') : (isRtl ? 'مشغول' : 'Busy')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-2 border-t border-slate-700/70">
                    <span>{ws.distance_display} {ws.distance_unit} · {ws.eta_minutes}m</span>
                    <span className="text-signal font-bold">
                      {formatCurrency(ws.diagnostic_fee, ws.currency_code, lang)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleQuickRequest(ws, false);
                    }}
                    className="w-full min-h-[40px] rounded-lg bg-signal text-charcoal text-xs font-extrabold"
                  >
                    {isRtl ? 'طلب خدمة الآن' : 'Dispatch Service'}
                  </button>
                </article>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
`;

files['src/app/page.tsx'] = `import TruckAidClient from '@/components/TruckAidClient';

export default function HomePage() {
  return <TruckAidClient />;
}
`;

files['src/components/WorkshopConsole.tsx'] = `'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Building2, Check, X, Wrench, ArrowLeft } from 'lucide-react';

interface IncomingRequest {
  id: string;
  order_code: string;
  driver_name: string;
  driver_phone: string;
  vehicle_type: string;
  issue_type: string;
  location_label: string;
  diagnostic_fee: number;
  currency_code: string;
  status: 'received' | 'en_route' | 'repairing' | 'completed' | 'rejected';
  is_sos: boolean;
}

export default function WorkshopConsole() {
  // Token kept strictly in React memory (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [workshopName, setWorkshopName] = useState<string>('');
  const [workshopId, setWorkshopId] = useState<string>('');
  const [isAvailable, setIsAvailable] = useState<boolean>(true);
  const [email, setEmail] = useState('ops@riyadh-fleet.example');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [requests, setRequests] = useState<IncomingRequest[]>([]);

  const loadRequests = useCallback(async (bearer: string) => {
    const res = await fetch('/api/requests', {
      headers: { Authorization: \`Bearer \${bearer}\` },
    });
    if (res.ok) {
      const data = (await res.json()) as { requests: IncomingRequest[] };
      setRequests(data.requests);
    }
  }, []);

  useEffect(() => {
    if (token) loadRequests(token);
  }, [token, loadRequests]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Login failed');
      return;
    }
    setToken(data.token);
    setWorkshopName(data.workshop.name_ar);
    setWorkshopId(data.workshop.id);
  }

  async function toggleAvailability() {
    if (!token || !workshopId) return;
    const next = !isAvailable;
    const res = await fetch(\`/api/workshops/\${workshopId}/availability\`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: \`Bearer \${token}\`,
      },
      body: JSON.stringify({ isAvailable: next }),
    });
    if (res.ok) setIsAvailable(next);
  }

  async function updateStatus(id: string, status: IncomingRequest['status']) {
    if (!token) return;
    const res = await fetch(\`/api/requests/\${id}/status\`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: \`Bearer \${token}\`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadRequests(token);
    }
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-charcoal text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-deep border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-signal" />
            <h1 className="text-lg font-extrabold">دخول لوحة تحكم الورشة</h1>
          </div>
          <p className="text-xs text-slate-400">
            في التشغيل المحلي الأول، أدخل كلمة مرور (8 أحرف فأكثر) لتفعيل الحساب التجريبي للورشة.
          </p>
          {authError && (
            <div className="text-xs text-red-400 bg-red-950/50 border border-red-700 rounded-lg p-2.5">
              {authError}
            </div>
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg bg-charcoal border border-slate-700 text-sm"
            placeholder="ops@riyadh-fleet.example"
          />
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-lg bg-charcoal border border-slate-700 text-sm"
            placeholder="Password (min 8 chars)"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-lg bg-signal text-charcoal text-sm font-extrabold"
          >
            تسجيل الدخول
          </button>
          <Link href="/" className="block text-center text-xs text-slate-400 hover:text-white">
            العودة لواجهة السائق
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-charcoal text-slate-100 p-4 lg:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="bg-deep border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/" className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 mb-1">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>واجهة السائق</span>
            </Link>
            <h1 className="text-lg font-extrabold">{workshopName}</h1>
          </div>
          <button
            type="button"
            onClick={toggleAvailability}
            className={\`min-h-[42px] px-4 rounded-lg text-xs font-extrabold border \${
              isAvailable
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-panel border-slate-600 text-slate-300'
            }\`}
          >
            {isAvailable ? 'متاح 24/7' : 'مشغول حالياً'}
          </button>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.length === 0 ? (
            <p className="text-sm text-slate-400">لا توجد طلبات واردة حالياً.</p>
          ) : (
            requests.map((req) => (
              <article
                key={req.id}
                className="bg-panel border border-slate-700 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-signal font-bold">#{req.order_code}</span>
                  <span className="text-xs text-slate-300">{req.status}</span>
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">{req.driver_name}</h2>
                  <p className="text-xs text-slate-400">{req.location_label}</p>
                </div>
                <div className="flex items-center gap-2">
                  {req.status === 'received' && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateStatus(req.id, 'en_route')}
                        className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                      >
                        <Check className="w-4 h-4" />
                        <span>قبول وانطلاق</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStatus(req.id, 'rejected')}
                        className="min-h-[40px] px-4 rounded-lg bg-charcoal border border-red-600 text-red-400 text-xs font-bold flex items-center gap-1"
                      >
                        <X className="w-4 h-4" />
                        <span>رفض</span>
                      </button>
                    </>
                  )}
                  {req.status === 'en_route' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(req.id, 'repairing')}
                      className="flex-1 min-h-[40px] rounded-lg bg-signal text-charcoal text-xs font-extrabold flex items-center justify-center gap-1"
                    >
                      <Wrench className="w-4 h-4" />
                      <span>بدء الإصلاح</span>
                    </button>
                  )}
                  {req.status === 'repairing' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(req.id, 'completed')}
                      className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 text-white text-xs font-extrabold"
                    >
                      إتمام الإصلاح
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
`;

files['src/app/workshop/page.tsx'] = `import WorkshopConsole from '@/components/WorkshopConsole';

export default function WorkshopPage() {
  return <WorkshopConsole />;
}
`;

// -----------------------------------------------------------------------------
// 6. Write all directories & files safely inside ROOT_DIR
// -----------------------------------------------------------------------------

fs.mkdirSync(ROOT_DIR, { recursive: true });

let count = 0;
for (const [relativePath, content] of Object.entries(files)) {
  const targetPath = path.resolve(ROOT_DIR, relativePath);
  if (!targetPath.startsWith(ROOT_DIR + path.sep)) {
    throw new Error(`Refusing to write outside target directory: ${relativePath}`);
  }
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, content, 'utf8');
  count += 1;
}

console.log(`\nTruckAid Global scaffold generated successfully (${count} files) at:`);
console.log(`  ${ROOT_DIR}\n`);
console.log('Next steps:');
console.log(`  1. cd ${path.basename(ROOT_DIR)}`);
console.log('  2. cp .env.example .env && ln -sfn .env .env.local');
console.log('  3. Set POSTGRES_PASSWORD and DATABASE_URL in .env');
console.log('  4. docker compose up -d   # starts truckaid_postgis and loads db/init.sql');
console.log('  5. npm install && npm run dev');
console.log('  6. Open http://localhost:3000\n');
