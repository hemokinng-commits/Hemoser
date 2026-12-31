#!/usr/bin/env node
/**
 * TruckAid Global v3 — Final Launch-Ready VS Code & Vercel Project Generator
 * Stack: Next.js 15 (App Router) + TypeScript + Tailwind CSS + Supabase/PostGIS + PWA
 * Run: node build-project.js [optional-output-dir]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve(process.cwd(), process.argv[2] || 'truckaid-vscode');
const textFiles = {};
const binaryFiles = {};

// -----------------------------------------------------------------------------
// Pure Node PNG Generator (zero extra npm dependencies)
// -----------------------------------------------------------------------------

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function generateTruckIconPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = [15, 23, 42, 255];      // #0F172A
  const amber = [245, 158, 11, 255]; // #F59E0B
  const scale = maskable ? 0.66 : 0.86;
  const pad = (1 - scale) / 2;
  const rRound = maskable ? 0 : 0.22;

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      let color = bg;
      const bu = (u - pad) / scale;
      const bv = (v - pad) / scale;
      if (bu >= 0 && bu <= 1 && bv >= 0 && bv <= 1) {
        const dx = Math.max(0, Math.abs(bu - 0.5) - (0.5 - rRound));
        const dy = Math.max(0, Math.abs(bv - 0.5) - (0.5 - rRound));
        const inBadge =
          Math.hypot(dx, dy) <= (rRound || 0.001) ||
          (bu > rRound && bu < 1 - rRound) ||
          (bv > rRound && bv < 1 - rRound);
        if (inBadge) {
          color = amber;
          const inTrailer = bu >= 0.16 && bu <= 0.58 && bv >= 0.34 && bv <= 0.62;
          const inCab = bu >= 0.61 && bu <= 0.82 && bv >= 0.42 && bv <= 0.62;
          const inHood = bu >= 0.78 && bu <= 0.85 && bv >= 0.49 && bv <= 0.62;
          const w1 = Math.hypot(bu - 0.3, bv - 0.66) <= 0.08;
          const w2 = Math.hypot(bu - 0.72, bv - 0.66) <= 0.08;
          const w1h = Math.hypot(bu - 0.3, bv - 0.66) <= 0.036;
          const w2h = Math.hypot(bu - 0.72, bv - 0.66) <= 0.036;
          const crossV = bu >= 0.335 && bu <= 0.405 && bv >= 0.39 && bv <= 0.56;
          const crossH = bu >= 0.285 && bu <= 0.455 && bv >= 0.44 && bv <= 0.51;
          const cabWin = bu >= 0.66 && bu <= 0.77 && bv >= 0.45 && bv <= 0.52;
          if (inTrailer || inCab || inHood || w1 || w2) color = bg;
          if (crossV || crossH || w1h || w2h || cabWin) color = amber;
        }
      }
      const o = rowStart + 1 + x * 4;
      raw[o] = color[0];
      raw[o + 1] = color[1];
      raw[o + 2] = color[2];
      raw[o + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// -----------------------------------------------------------------------------
// 1. Project, Vercel & VS Code Configuration
// -----------------------------------------------------------------------------

textFiles['package.json'] = JSON.stringify(
  {
    name: 'truckaid-global',
    version: '3.0.0',
    private: true,
    scripts: {
      dev: 'next dev -p 3000',
      build: 'next build',
      start: 'next start -p 3000',
      lint: 'next lint',
      typecheck: 'tsc --noEmit',
    },
    dependencies: {
      '@supabase/supabase-js': '^2.48.1',
      clsx: '^2.1.1',
      'lucide-react': '^0.475.0',
      next: '^15.1.7',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
      'tailwind-merge': '^3.0.1',
      zod: '^3.24.2',
    },
    devDependencies: {
      '@types/node': '^22.13.4',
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

textFiles['vercel.json'] = JSON.stringify(
  {
    framework: 'nextjs',
    cleanUrls: true,
    headers: [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self)' },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          { key: 'Content-Type', value: 'application/manifest+json' },
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ],
  },
  null,
  2
);

textFiles['.env.example'] = `# Supabase / PostgreSQL + PostGIS
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Direct PostgreSQL Connection (optional)
DATABASE_URL=postgresql://truckaid_admin:YOUR_PASSWORD@localhost:5432/truckaid_global

# Map Provider ("osm" or "mapbox")
NEXT_PUBLIC_MAP_PROVIDER=osm
NEXT_PUBLIC_MAPBOX_TOKEN=

# Stripe Global Payments (sandbox works without live keys)
STRIPE_MODE=sandbox
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# Public Business Payment Display References (no secrets)
NEXT_PUBLIC_ZELLE_EMAIL=dispatch@truckaid-global.example
NEXT_PUBLIC_EFT_IBAN=
NEXT_PUBLIC_EFT_SWIFT=
`;

textFiles['.gitignore'] = `node_modules
.next
out
dist
.env
.env.local
.env*.local
.vercel
*.log
`;

textFiles['tsconfig.json'] = JSON.stringify(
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

textFiles['next.config.mjs'] = `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self)' },
        ],
      },
    ];
  },
};

export default nextConfig;
`;

textFiles['postcss.config.mjs'] = `export default { plugins: { tailwindcss: {}, autoprefixer: {} } };\n`;

textFiles['tailwind.config.ts'] = `import type { Config } from 'tailwindcss';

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

textFiles['.vscode/extensions.json'] = JSON.stringify(
  {
    recommendations: [
      'dbaeumer.vscode-eslint',
      'bradlc.vscode-tailwindcss',
      'ms-ossdata.vscode-postgresql',
      'esbenp.prettier-vscode',
    ],
  },
  null,
  2
);

textFiles['.vscode/settings.json'] = JSON.stringify(
  {
    'editor.formatOnSave': true,
    'typescript.tsdk': 'node_modules/typescript/lib',
    'tailwindCSS.experimental.classRegex': [],
  },
  null,
  2
);

// -----------------------------------------------------------------------------
// 2. PWA Assets (public/manifest.json + src/app/manifest.ts + icons + sw.js)
// -----------------------------------------------------------------------------

textFiles['public/manifest.json'] = JSON.stringify(
  {
    id: '/',
    name: 'TruckAid Global — تراك إيد العالمي',
    short_name: 'TruckAid',
    description: '24/7 global roadside assistance and dispatch platform exclusively for heavy trucks and trailers.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0F172A',
    theme_color: '#0F172A',
    categories: ['business', 'navigation', 'utilities'],
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  null,
  2
);

textFiles['src/app/manifest.ts'] = `import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'TruckAid Global — تراك إيد العالمي',
    short_name: 'TruckAid',
    description: '24/7 global roadside assistance and dispatch platform exclusively for heavy trucks and trailers.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0F172A',
    theme_color: '#0F172A',
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
`;

textFiles['public/icon.svg'] = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 36 36" fill="none">
  <rect width="36" height="36" rx="8" fill="#0F172A" />
  <rect x="2" y="2" width="32" height="32" rx="7" fill="#F59E0B" />
  <path d="M6.5 22.5V14C6.5 13.17 7.17 12.5 8 12.5H20.5V22.5H6.5Z" fill="#0F172A" />
  <path d="M21.5 15H26.4C27 15 27.55 15.36 27.8 15.92L29.5 19.5V22.5H21.5V15Z" fill="#0F172A" />
  <rect x="12" y="14.7" width="3" height="5.4" fill="#F59E0B" />
  <rect x="10.8" y="15.9" width="5.4" height="3" fill="#F59E0B" />
  <rect x="23" y="16.2" width="3.6" height="2.4" rx="0.5" fill="#F59E0B" />
  <circle cx="11.5" cy="23.8" r="2.7" fill="#0F172A" stroke="#F59E0B" stroke-width="1.5" />
  <circle cx="25.2" cy="23.8" r="2.7" fill="#0F172A" stroke="#F59E0B" stroke-width="1.5" />
</svg>
`;

textFiles['public/sw.js'] = `const CACHE_NAME = 'truckaid-global-v4';
const SHELL_ASSETS = ['/manifest.json', '/icon.svg', '/pwa-192x192.png', '/pwa-512x512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  // Network-first so fresh deployments show immediately
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then((res) => res || (request.mode === 'navigate' ? caches.match('/') : undefined)))
  );
});
`;

binaryFiles['public/pwa-192x192.png'] = generateTruckIconPng(192, false);
binaryFiles['public/pwa-512x512.png'] = generateTruckIconPng(512, false);
binaryFiles['public/pwa-maskable-512x512.png'] = generateTruckIconPng(512, true);
binaryFiles['public/apple-touch-icon.png'] = generateTruckIconPng(180, false);

// -----------------------------------------------------------------------------
// 3. Supabase / PostgreSQL + PostGIS Schema (supabase/schema.sql)
// -----------------------------------------------------------------------------

textFiles['supabase/schema.sql'] = `-- ============================================================================
-- TruckAid Global v3 — Supabase / PostgreSQL 16 + PostGIS Schema
-- Roles: driver | workshop | dispatcher
-- Faults: Truck/Tractor (6) + Trailer/Reefer (5)
-- Extra Fields: mile_marker | load_status | invoice_number | tax_amount | total_amount
-- Payments: card | zelle | eft | efs_comdata | cash
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('driver', 'workshop', 'dispatcher');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE city_code AS ENUM ('riyadh', 'rotterdam', 'dallas', 'global');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE asset_category AS ENUM ('truck', 'trailer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE load_status AS ENUM ('loaded', 'empty');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE request_status AS ENUM ('received', 'en_route', 'repairing', 'completed', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('card', 'zelle', 'eft', 'efs_comdata', 'cash');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  company_name TEXT,
  role user_role NOT NULL DEFAULT 'driver',
  preferred_lang VARCHAR(2) NOT NULL DEFAULT 'ar' CHECK (preferred_lang IN ('ar', 'en')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  city city_code NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  branch_ar TEXT NOT NULL,
  branch_en TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  rating NUMERIC(3,2) NOT NULL DEFAULT 5.00 CHECK (rating BETWEEN 0 AND 5),
  reviews_count INTEGER NOT NULL DEFAULT 0,
  diagnostic_fee NUMERIC(10,2) NOT NULL CHECK (diagnostic_fee >= 0),
  currency_code VARCHAR(3) NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  unit_plate TEXT NOT NULL,
  supported_categories TEXT[] NOT NULL DEFAULT ARRAY['truck','trailer']::TEXT[],
  supported_issues TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workshops_location_gist ON public.workshops USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_workshops_categories_gin ON public.workshops USING GIN (supported_categories);
CREATE INDEX IF NOT EXISTS idx_workshops_issues_gin ON public.workshops USING GIN (supported_issues);

CREATE TABLE IF NOT EXISTS public.service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT UNIQUE NOT NULL,
  invoice_number TEXT UNIQUE NOT NULL,
  city city_code NOT NULL,
  driver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  workshop_id UUID NOT NULL REFERENCES public.workshops(id) ON DELETE RESTRICT,
  assigned_by_dispatcher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  driver_name TEXT NOT NULL,
  driver_phone TEXT NOT NULL,
  asset_category asset_category NOT NULL,
  issue_code VARCHAR(32) NOT NULL CHECK (issue_code IN (
    'engine','truck_tires','electrical','air_brakes','cooling_system','towing',
    'reefer_units','axles_suspension','doors_hydraulics','trailer_tires','trailer_abs_lights'
  )),
  location_label TEXT NOT NULL,
  mile_marker TEXT,
  load_status load_status DEFAULT 'loaded',
  driver_location GEOGRAPHY(POINT, 4326) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  is_sos BOOLEAN NOT NULL DEFAULT FALSE,
  distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  eta_minutes INTEGER NOT NULL DEFAULT 15,
  diagnostic_fee NUMERIC(10,2) NOT NULL CHECK (diagnostic_fee >= 0),
  tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
  currency_code VARCHAR(3) NOT NULL,
  payment_method payment_method NOT NULL DEFAULT 'card',
  payment_reference TEXT,
  payment_receipt_url TEXT,
  status request_status NOT NULL DEFAULT 'received',
  rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
  rating_comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_location_gist ON public.service_requests USING GIST (driver_location);
CREATE INDEX IF NOT EXISTS idx_requests_city_status ON public.service_requests (city, status, created_at DESC);

-- Nearest Workshop RPC Function (PostGIS ST_DWithin + ST_Distance)
CREATE OR REPLACE FUNCTION public.find_nearest_workshops(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_radius_km DOUBLE PRECISION DEFAULT 150,
  p_category TEXT DEFAULT NULL,
  p_issue TEXT DEFAULT NULL,
  p_available_only BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id UUID,
  city city_code,
  name_ar TEXT,
  name_en TEXT,
  branch_ar TEXT,
  branch_en TEXT,
  is_available BOOLEAN,
  diagnostic_fee NUMERIC,
  currency_code VARCHAR,
  distance_km DOUBLE PRECISION
)
LANGUAGE sql STABLE AS $$
  SELECT
    w.id, w.city, w.name_ar, w.name_en, w.branch_ar, w.branch_en,
    w.is_available, w.diagnostic_fee, w.currency_code,
    ROUND((ST_Distance(w.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) / 1000.0)::numeric, 2)::double precision AS distance_km
  FROM public.workshops w
  WHERE ST_DWithin(w.location, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, p_radius_km * 1000)
    AND (p_category IS NULL OR p_category = ANY(w.supported_categories))
    AND (p_issue IS NULL OR p_issue = ANY(w.supported_issues))
    AND (NOT p_available_only OR w.is_available = TRUE)
  ORDER BY w.is_available DESC, distance_km ASC
  LIMIT 25;
$$;

-- Supabase Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (
  auth.uid() = id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dispatcher')
);

DROP POLICY IF EXISTS workshops_read_all ON public.workshops;
CREATE POLICY workshops_read_all ON public.workshops FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS workshops_update_owner ON public.workshops;
CREATE POLICY workshops_update_owner ON public.workshops FOR UPDATE USING (
  auth.uid() = owner_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dispatcher')
);

DROP POLICY IF EXISTS requests_select_role ON public.service_requests;
CREATE POLICY requests_select_role ON public.service_requests FOR SELECT USING (
  auth.uid() = driver_id
  OR EXISTS (SELECT 1 FROM public.workshops w WHERE w.id = workshop_id AND w.owner_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dispatcher')
);

DROP POLICY IF EXISTS requests_insert_driver ON public.service_requests;
CREATE POLICY requests_insert_driver ON public.service_requests FOR INSERT WITH CHECK (auth.uid() = driver_id);

DROP POLICY IF EXISTS requests_update_staff ON public.service_requests;
CREATE POLICY requests_update_staff ON public.service_requests FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.workshops w WHERE w.id = workshop_id AND w.owner_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dispatcher')
);

-- Seed Data (Riyadh, Rotterdam, Dallas)
INSERT INTO public.workshops (
  slug, city, name_ar, name_en, branch_ar, branch_en,
  is_available, rating, reviews_count, diagnostic_fee, currency_code,
  phone, whatsapp, unit_plate, supported_categories, supported_issues, location
) VALUES
('ruh-fleet-rescue', 'riyadh', 'الرياض لخدمات التريلات 24/7', 'Riyadh Heavy Fleet Rescue', 'مخرج 18 — الدائري الشرقي', 'Exit 18 — Eastern Ring', TRUE, 4.9, 312, 180, 'SAR', '+966554128890', '+966554128890', 'RUH-7421', ARRAY['truck','trailer'], ARRAY['engine','truck_tires','electrical','air_brakes','cooling_system','towing','trailer_tires','trailer_abs_lights'], ST_SetSRID(ST_MakePoint(46.8165, 24.6512), 4326)::geography),
('ruh-summit-reefer', 'riyadh', 'القمة لصيانة برادات النقل', 'Summit Reefer & Cooling Pro', 'الميناء الجاف — خريص', 'Dry Port — Khurais Rd', TRUE, 4.9, 179, 220, 'SAR', '+966567712093', '+966567712093', 'RUH-5812', ARRAY['trailer','truck'], ARRAY['reefer_units','doors_hydraulics','trailer_abs_lights','cooling_system','electrical'], ST_SetSRID(ST_MakePoint(46.7294, 24.6950), 4326)::geography),
('ruh-jazeera-tires', 'riyadh', 'الجزيرة لإطارات ومحاور المقطورات', 'Al-Jazeera Tires & Axles', 'الصناعية الثانية — طريق الخرج', '2nd Industrial — Al-Kharj Hwy', TRUE, 4.8, 248, 150, 'SAR', '+966509234411', '+966509234411', 'RUH-3094', ARRAY['truck','trailer'], ARRAY['truck_tires','air_brakes','towing','trailer_tires','axles_suspension','doors_hydraulics'], ST_SetSRID(ST_MakePoint(46.8510, 24.5520), 4326)::geography),
('rtm-europort', 'rotterdam', 'ميناء روتردام لإنقاذ الشاحنات', 'EuroPort Truck Rescue BV', 'A15 Exit 16 — Botlek', 'A15 Exit 16 — Botlek', TRUE, 4.9, 418, 95, 'EUR', '+31104923301', '+31104923301', 'NL-88-TRK', ARRAY['truck','trailer'], ARRAY['engine','truck_tires','air_brakes','electrical','towing','trailer_tires','trailer_abs_lights'], ST_SetSRID(ST_MakePoint(4.3168, 51.8831), 4326)::geography),
('rtm-maasvlakte', 'rotterdam', 'ماسلخت للتبريد والهيدروليك', 'Maasvlakte Thermo & Hydraulic', 'Waalhaven — Freight Dock 4', 'Waalhaven — Freight Dock 4', TRUE, 4.8, 205, 115, 'EUR', '+31108085520', '+31108085520', 'NL-42-CLD', ARRAY['trailer','truck'], ARRAY['reefer_units','doors_hydraulics','trailer_abs_lights','cooling_system','electrical'], ST_SetSRID(ST_MakePoint(4.4425, 51.9284), 4326)::geography),
('dfw-lonestar', 'dallas', 'لون ستار لإنقاذ الشاحنات', 'LoneStar Heavy Road Assist', 'I-35E Exit 422 — Oak Cliff', 'I-35E Exit 422 — Oak Cliff', TRUE, 4.9, 526, 110, 'USD', '+12145550194', '+12145550194', 'TX-491-HD', ARRAY['truck','trailer'], ARRAY['engine','truck_tires','air_brakes','electrical','cooling_system','towing','trailer_tires','trailer_abs_lights'], ST_SetSRID(ST_MakePoint(-96.8190, 32.7024), 4326)::geography),
('dfw-thermo', 'dallas', 'تكساس برادات التبريد 24/7', 'Texas Thermo Reefer Tech', 'I-30 Hub — Mesquite', 'I-30 Hub — Mesquite', TRUE, 4.8, 289, 135, 'USD', '+19725550148', '+19725550148', 'TX-802-RF', ARRAY['trailer','truck'], ARRAY['reefer_units','doors_hydraulics','trailer_abs_lights','cooling_system','electrical'], ST_SetSRID(ST_MakePoint(-96.6092, 32.7668), 4326)::geography)
ON CONFLICT (slug) DO NOTHING;
`;

// -----------------------------------------------------------------------------
// 4. Shared Types, Utils, Geo, Data & Hooks
// -----------------------------------------------------------------------------

textFiles['src/lib/utils.ts'] = `import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;

textFiles['src/lib/geo.ts'] = `export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export function inferRegionLabel(lat: number, lng: number, lang: 'ar' | 'en'): string {
  if (lat >= 24 && lat <= 25.2 && lng >= 46 && lng <= 47.4) return lang === 'ar' ? 'الرياض — السعودية' : 'Riyadh, Saudi Arabia';
  if (lat >= 51.6 && lat <= 52.2 && lng >= 3.8 && lng <= 4.9) return lang === 'ar' ? 'روتردام — هولندا' : 'Rotterdam, Netherlands';
  if (lat >= 32.3 && lat <= 33.1 && lng >= -97.4 && lng <= -96.2) return lang === 'ar' ? 'دالاس — تكساس' : 'Dallas, Texas';
  if (lat >= 29.8 && lat <= 30.3 && lng >= 31 && lng <= 31.6) return lang === 'ar' ? 'القاهرة — مصر' : 'Cairo, Egypt';
  if (lat >= 16 && lat <= 33 && lng >= 34 && lng <= 56) return lang === 'ar' ? 'الشرق الأوسط — محور النقل الدولي' : 'Middle East Freight Corridor';
  if (lat >= 35 && lat <= 60 && lng >= -10 && lng <= 25) return lang === 'ar' ? 'أوروبا — شبكة الطرق السريعة' : 'European Highway Network';
  if (lat >= 24 && lat <= 50 && lng >= -125 && lng <= -66) return lang === 'ar' ? 'أمريكا الشمالية — Interstate' : 'North America Interstate';
  return lang === 'ar' ? 'موقع عالمي مباشر (GPS)' : 'Global Live Coordinates';
}
`;

textFiles['src/types/index.ts'] = `export type Lang = 'ar' | 'en';
export type CityId = 'riyadh' | 'rotterdam' | 'dallas';
export type UserRole = 'driver' | 'workshop' | 'dispatcher';
export type AssetCategory = 'truck' | 'trailer';
export type LoadStatus = 'loaded' | 'empty';
export type TruckIssue = 'engine' | 'truck_tires' | 'electrical' | 'air_brakes' | 'cooling_system' | 'towing';
export type TrailerIssue = 'reefer_units' | 'axles_suspension' | 'doors_hydraulics' | 'trailer_tires' | 'trailer_abs_lights';
export type IssueCode = TruckIssue | TrailerIssue;
export type PaymentMethod = 'card' | 'zelle' | 'eft' | 'efs_comdata' | 'cash';
export type RequestStatus = 'received' | 'en_route' | 'repairing' | 'completed' | 'rejected';

export interface LocalizedText {
  ar: string;
  en: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  company?: string;
}

export interface CityConfig {
  id: CityId;
  name: LocalizedText;
  country: LocalizedText;
  shortCode: string;
  currencyCode: string;
  currencySymbol: LocalizedText;
  currencyAfter: boolean;
  distanceUnit: LocalizedText;
  taxRate: number;
  taxLabel: LocalizedText;
  defaultRoadLabel: LocalizedText;
  avgSpeedPerMin: number;
}

export interface Workshop {
  id: string;
  cityId: CityId;
  name: LocalizedText;
  branch: LocalizedText;
  verified: boolean;
  available: boolean;
  rating: number;
  reviews: number;
  diagnosticFee: number;
  phone: string;
  whatsapp: string;
  technician: LocalizedText;
  unitPlate: string;
  lat: number;
  lng: number;
  supportedCategories: AssetCategory[];
  supportedIssues: IssueCode[];
  isDynamicGpsUnit?: boolean;
}

export interface ServiceRequest {
  id: string;
  invoiceNumber: string;
  cityId: CityId;
  workshopId: string;
  driverName: string;
  driverPhone: string;
  assetCategory: AssetCategory;
  issueCode: IssueCode;
  locationLabel: string;
  mileMarker?: string;
  loadStatus?: LoadStatus;
  distanceUnits: number;
  etaMin: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  paymentReceiptName?: string | null;
  notes: string;
  diagnosticFee: number;
  isSos: boolean;
  status: RequestStatus;
  createdAt: string;
  assignedByDispatcher?: boolean;
}
`;

textFiles['src/lib/data.ts'] = `import type { CityConfig, CityId, IssueCode, Lang, PaymentMethod, ServiceRequest, TrailerIssue, TruckIssue, Workshop } from '@/types';

export const TRUCK_ISSUES: TruckIssue[] = ['engine', 'truck_tires', 'electrical', 'air_brakes', 'cooling_system', 'towing'];
export const TRAILER_ISSUES: TrailerIssue[] = ['reefer_units', 'axles_suspension', 'doors_hydraulics', 'trailer_tires', 'trailer_abs_lights'];
export const ALL_ISSUES: IssueCode[] = [...TRUCK_ISSUES, ...TRAILER_ISSUES];
export const PAYMENT_METHODS: PaymentMethod[] = ['card', 'zelle', 'eft', 'efs_comdata', 'cash'];

export const CITIES: Record<CityId, CityConfig> = {
  riyadh: {
    id: 'riyadh',
    name: { ar: 'الرياض', en: 'Riyadh' },
    country: { ar: 'السعودية', en: 'Saudi Arabia' },
    shortCode: 'RUH',
    currencyCode: 'SAR',
    currencySymbol: { ar: 'ر.س', en: 'SAR' },
    currencyAfter: true,
    distanceUnit: { ar: 'كم', en: 'km' },
    taxRate: 0.15,
    taxLabel: { ar: 'ضريبة القيمة المضافة (15%)', en: 'VAT (15%)' },
    defaultRoadLabel: { ar: 'الطريق الدائري الشرقي — مخرج 18', en: 'Eastern Ring Rd — Exit 18' },
    avgSpeedPerMin: 1.05,
  },
  rotterdam: {
    id: 'rotterdam',
    name: { ar: 'روتردام', en: 'Rotterdam' },
    country: { ar: 'هولندا', en: 'Netherlands' },
    shortCode: 'RTM',
    currencyCode: 'EUR',
    currencySymbol: { ar: '€', en: '€' },
    currencyAfter: false,
    distanceUnit: { ar: 'كم', en: 'km' },
    taxRate: 0.21,
    taxLabel: { ar: 'ضريبة القيمة المضافة (21% BTW)', en: 'VAT / BTW (21%)' },
    defaultRoadLabel: { ar: 'الطريق السريع A15 — ممر بوتلك', en: 'A15 Port Corridor — Botlek' },
    avgSpeedPerMin: 0.92,
  },
  dallas: {
    id: 'dallas',
    name: { ar: 'دالاس', en: 'Dallas' },
    country: { ar: 'أمريكا', en: 'United States' },
    shortCode: 'DFW',
    currencyCode: 'USD',
    currencySymbol: { ar: '$', en: '$' },
    currencyAfter: false,
    distanceUnit: { ar: 'ميل', en: 'mi' },
    taxRate: 0.0825,
    taxLabel: { ar: 'ضريبة الخدمة (8.25% TX Tax)', en: 'Service Tax (8.25% TX)' },
    defaultRoadLabel: { ar: 'الطريق السريع I-35E — تقاطع I-20', en: 'I-35E Freightway — Near I-20' },
    avgSpeedPerMin: 0.95,
  },
};

export function formatMoney(amount: number, city: CityConfig, lang: Lang): string {
  const sym = city.currencySymbol[lang];
  const val = amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return city.currencyAfter ? \`\${val} \${sym}\` : \`\${sym}\${val}\`;
}

export const INITIAL_WORKSHOPS: Workshop[] = [
  {
    id: 'ruh-1',
    cityId: 'riyadh',
    name: { ar: 'الرياض لخدمات التريلات 24/7', en: 'Riyadh Heavy Fleet Rescue' },
    branch: { ar: 'مخرج 18 — الدائري الشرقي', en: 'Exit 18 — Eastern Ring' },
    verified: true,
    available: true,
    rating: 4.9,
    reviews: 312,
    diagnosticFee: 180,
    phone: '+966 55 412 8890',
    whatsapp: '+966554128890',
    technician: { ar: 'فهد القحطاني', en: 'Fahad Al-Qahtani' },
    unitPlate: 'RUH-7421',
    lat: 24.6512,
    lng: 46.8165,
    supportedCategories: ['truck', 'trailer'],
    supportedIssues: ['engine', 'truck_tires', 'electrical', 'air_brakes', 'cooling_system', 'towing', 'trailer_tires', 'trailer_abs_lights'],
  },
  {
    id: 'ruh-2',
    cityId: 'riyadh',
    name: { ar: 'الجزيرة لإطارات ومحاور المقطورات', en: 'Al-Jazeera Tires & Axles' },
    branch: { ar: 'الصناعية الثانية — طريق الخرج', en: '2nd Industrial — Al-Kharj Hwy' },
    verified: true,
    available: true,
    rating: 4.8,
    reviews: 248,
    diagnosticFee: 150,
    phone: '+966 50 923 4411',
    whatsapp: '+966509234411',
    technician: { ar: 'سلطان العتيبي', en: 'Sultan Al-Otaibi' },
    unitPlate: 'RUH-3094',
    lat: 24.552,
    lng: 46.851,
    supportedCategories: ['truck', 'trailer'],
    supportedIssues: ['truck_tires', 'air_brakes', 'towing', 'trailer_tires', 'axles_suspension', 'doors_hydraulics'],
  },
  {
    id: 'ruh-3',
    cityId: 'riyadh',
    name: { ar: 'القمة لصيانة برادات النقل', en: 'Summit Reefer & Cooling Pro' },
    branch: { ar: 'الميناء الجاف — طريق خريص', en: 'Dry Port — Khurais Rd' },
    verified: true,
    available: true,
    rating: 4.9,
    reviews: 179,
    diagnosticFee: 220,
    phone: '+966 56 771 2093',
    whatsapp: '+966567712093',
    technician: { ar: 'طارق الشمري', en: 'Tariq Al-Shammari' },
    unitPlate: 'RUH-5812',
    lat: 24.695,
    lng: 46.7294,
    supportedCategories: ['trailer', 'truck'],
    supportedIssues: ['reefer_units', 'doors_hydraulics', 'trailer_abs_lights', 'cooling_system', 'electrical'],
  },
  {
    id: 'rtm-1',
    cityId: 'rotterdam',
    name: { ar: 'ميناء روتردام لإنقاذ الشاحنات', en: 'EuroPort Truck Rescue BV' },
    branch: { ar: 'تقاطع A15 — بوتلك', en: 'A15 Exit 16 — Botlek' },
    verified: true,
    available: true,
    rating: 4.9,
    reviews: 418,
    diagnosticFee: 95,
    phone: '+31 10 492 3301',
    whatsapp: '+31104923301',
    technician: { ar: 'بيتر فان ديك', en: 'Pieter van Dijk' },
    unitPlate: 'NL-88-TRK',
    lat: 51.8831,
    lng: 4.3168,
    supportedCategories: ['truck', 'trailer'],
    supportedIssues: ['engine', 'truck_tires', 'air_brakes', 'electrical', 'towing', 'trailer_tires', 'trailer_abs_lights'],
  },
  {
    id: 'rtm-2',
    cityId: 'rotterdam',
    name: { ar: 'ماسلخت للتبريد والهيدروليك', en: 'Maasvlakte Thermo & Hydraulic' },
    branch: { ar: 'والهافن — رصيف الشحن 4', en: 'Waalhaven — Freight Dock 4' },
    verified: true,
    available: true,
    rating: 4.8,
    reviews: 205,
    diagnosticFee: 115,
    phone: '+31 10 808 5520',
    whatsapp: '+31108085520',
    technician: { ar: 'لوكاس بيكر', en: 'Lukas Bakker' },
    unitPlate: 'NL-42-CLD',
    lat: 51.9284,
    lng: 4.4425,
    supportedCategories: ['trailer', 'truck'],
    supportedIssues: ['reefer_units', 'doors_hydraulics', 'trailer_abs_lights', 'cooling_system', 'electrical'],
  },
  {
    id: 'dfw-1',
    cityId: 'dallas',
    name: { ar: 'لون ستار لإنقاذ الشاحنات', en: 'LoneStar Heavy Road Assist' },
    branch: { ar: 'مخرج I-35E — أوك كليف', en: 'I-35E Exit 422 — Oak Cliff' },
    verified: true,
    available: true,
    rating: 4.9,
    reviews: 526,
    diagnosticFee: 110,
    phone: '+1 (214) 555-0194',
    whatsapp: '+12145550194',
    technician: { ar: 'ماركوس بروكس', en: 'Marcus Brooks' },
    unitPlate: 'TX-491-HD',
    lat: 32.7024,
    lng: -96.819,
    supportedCategories: ['truck', 'trailer'],
    supportedIssues: ['engine', 'truck_tires', 'air_brakes', 'electrical', 'cooling_system', 'towing', 'trailer_tires', 'trailer_abs_lights'],
  },
  {
    id: 'dfw-2',
    cityId: 'dallas',
    name: { ar: 'تكساس برادات التبريد 24/7', en: 'Texas Thermo Reefer Tech' },
    branch: { ar: 'تقاطع I-30 — ميسكيت', en: 'I-30 Hub — Mesquite' },
    verified: true,
    available: true,
    rating: 4.8,
    reviews: 289,
    diagnosticFee: 135,
    phone: '+1 (972) 555-0148',
    whatsapp: '+19725550148',
    technician: { ar: 'دانيال هيرنانديز', en: 'Daniel Hernandez' },
    unitPlate: 'TX-802-RF',
    lat: 32.7668,
    lng: -96.6092,
    supportedCategories: ['trailer', 'truck'],
    supportedIssues: ['reefer_units', 'doors_hydraulics', 'trailer_abs_lights', 'cooling_system', 'electrical'],
  },
];

export const INITIAL_REQUESTS: ServiceRequest[] = [
  {
    id: 'TA-8321',
    invoiceNumber: 'INV-TA-8321',
    cityId: 'riyadh',
    workshopId: 'ruh-3',
    driverName: 'محمد السبيعي',
    driverPhone: '+966 55 712 4099',
    assetCategory: 'trailer',
    issueCode: 'reefer_units',
    locationLabel: 'طريق خريص — تقاطع الفحص الدوري',
    mileMarker: 'Exit 24 / KM 19',
    loadStatus: 'loaded',
    distanceUnits: 7.8,
    etaMin: 15,
    paymentMethod: 'eft',
    paymentReference: 'WIRE-RUH-8321',
    notes: 'توقف وحدة التبريد والحمولة مجمدة (-18°C).',
    diagnosticFee: 220,
    isSos: true,
    status: 'received',
    createdAt: '13:18',
  },
  {
    id: 'TA-8315',
    invoiceNumber: 'INV-TA-8315',
    cityId: 'riyadh',
    workshopId: 'ruh-1',
    driverName: 'سعد الشهري',
    driverPhone: '+966 50 388 1240',
    assetCategory: 'truck',
    issueCode: 'air_brakes',
    locationLabel: 'طريق الخرج السريع — كم 14',
    mileMarker: 'KM 14 / Exit 18',
    loadStatus: 'loaded',
    distanceUnits: 5.2,
    etaMin: 11,
    paymentMethod: 'cash',
    notes: 'تسريب هواء واضح في خط الفرامل الخلفي.',
    diagnosticFee: 180,
    isSos: false,
    status: 'en_route',
    createdAt: '13:04',
  },
  {
    id: 'TA-4418',
    invoiceNumber: 'INV-TA-4418',
    cityId: 'rotterdam',
    workshopId: 'rtm-1',
    driverName: 'Daan Vermeulen',
    driverPhone: '+31 6 5820 3319',
    assetCategory: 'trailer',
    issueCode: 'axles_suspension',
    locationLabel: 'A15 West — Botlek Tunnel Exit',
    mileMarker: 'A15 Exit 16 / KM 42.3',
    loadStatus: 'empty',
    distanceUnits: 4.5,
    etaMin: 10,
    paymentMethod: 'card',
    notes: 'Airbag suspension leak on rear trailer axle.',
    diagnosticFee: 95,
    isSos: true,
    status: 'received',
    createdAt: '13:12',
  },
  {
    id: 'TA-2109',
    invoiceNumber: 'INV-TA-2109',
    cityId: 'dallas',
    workshopId: 'dfw-1',
    driverName: 'Carlos Mendez',
    driverPhone: '+1 (214) 555-0144',
    assetCategory: 'truck',
    issueCode: 'electrical',
    locationLabel: 'I-20 Eastbound — Mile 464',
    mileMarker: 'I-20 EB / Mile 464',
    loadStatus: 'loaded',
    distanceUnits: 5.9,
    etaMin: 12,
    paymentMethod: 'efs_comdata',
    paymentReference: 'COM-4491820',
    notes: 'Dead alternator & trailer ABS power drop.',
    diagnosticFee: 110,
    isSos: true,
    status: 'received',
    createdAt: '13:20',
  },
];

export function generateLocalWorkshopsAroundGps(lat: number, lng: number, hostCity: CityId): Workshop[] {
  return [
    {
      id: 'gps-rig-1',
      cityId: hostCity,
      name: { ar: 'وحدة إنقاذ تريلات سريعة (GPS قريب)', en: 'Rapid Mobile Heavy Rescue (Nearby)' },
      branch: { ar: 'نطاق الاستجابة السريعة — 4 كم', en: 'Priority GPS Sector — 4 km' },
      verified: true,
      available: true,
      rating: 4.9,
      reviews: 164,
      diagnosticFee: hostCity === 'riyadh' ? 175 : hostCity === 'rotterdam' ? 95 : 105,
      phone: '+1 (800) 555-0199',
      whatsapp: '+18005550199',
      technician: { ar: 'وحدة متنقلة #G-01', en: 'Mobile Unit #G-01' },
      unitPlate: 'GLB-247',
      lat: lat + 0.032,
      lng: lng + 0.028,
      supportedCategories: ['truck', 'trailer'],
      supportedIssues: ALL_ISSUES,
      isDynamicGpsUnit: true,
    },
    {
      id: 'gps-rig-2',
      cityId: hostCity,
      name: { ar: 'المركز المتنقل لإطارات وفرامل الشاحنات', en: 'Highway Tire & Air Brake Unit' },
      branch: { ar: 'تغطية فورية حول موقعك — 9 كم', en: 'Active GPS Corridor — 9 km' },
      verified: true,
      available: true,
      rating: 4.8,
      reviews: 92,
      diagnosticFee: hostCity === 'riyadh' ? 155 : hostCity === 'rotterdam' ? 88 : 95,
      phone: '+1 (800) 555-0142',
      whatsapp: '+18005550142',
      technician: { ar: 'وحدة متنقلة #G-02', en: 'Mobile Unit #G-02' },
      unitPlate: 'TRK-814',
      lat: lat - 0.055,
      lng: lng + 0.049,
      supportedCategories: ['truck', 'trailer'],
      supportedIssues: ['truck_tires', 'trailer_tires', 'air_brakes', 'axles_suspension', 'towing'],
      isDynamicGpsUnit: true,
    },
    {
      id: 'gps-rig-3',
      cityId: hostCity,
      name: { ar: 'فريق تبريد وهيدروليك المقطورات 24/7', en: 'Reefer & Trailer Tech Dispatch' },
      branch: { ar: 'قطاع التبريد العالمي — 14 كم', en: 'Reefer Support Sector — 14 km' },
      verified: true,
      available: true,
      rating: 4.9,
      reviews: 118,
      diagnosticFee: hostCity === 'riyadh' ? 210 : hostCity === 'rotterdam' ? 112 : 125,
      phone: '+1 (800) 555-0177',
      whatsapp: '+18005550177',
      technician: { ar: 'وحدة متنقلة #G-03', en: 'Mobile Unit #G-03' },
      unitPlate: 'RFR-509',
      lat: lat + 0.088,
      lng: lng - 0.072,
      supportedCategories: ['trailer', 'truck'],
      supportedIssues: ['reefer_units', 'doors_hydraulics', 'trailer_abs_lights', 'cooling_system', 'electrical'],
      isDynamicGpsUnit: true,
    },
  ];
}
`;

textFiles['src/hooks/usePWAInstall.ts'] = `'use client';

import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
`;

// -----------------------------------------------------------------------------
// 5. Components: PWAInstallButton, DigitalInvoiceModal, TruckAidPlatform
// -----------------------------------------------------------------------------

textFiles['src/components/PWAInstallButton.tsx'] = `'use client';

import { useState } from 'react';
import { Download, Share, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '@/hooks/usePWAInstall';
import type { Lang } from '@/types';

export function PWAInstallButton({ lang }: { lang: Lang }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
        className="min-h-[38px] px-3 rounded-lg bg-signal/15 border border-signal text-signal text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">
          {isInstallable
            ? lang === 'ar' ? 'تثبيت التطبيق' : 'Install App'
            : lang === 'ar' ? 'تثبيت على iOS' : 'Install on iOS'}
        </span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 no-print"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-deep border border-signal p-6 space-y-3 text-slate-100"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-signal">
              <Share className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تثبيت TruckAid على iPhone / iPad' : 'Install TruckAid on iPhone / iPad'}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {lang === 'ar'
                ? '1. اضغط على زر المشاركة (Share) في Safari.'
                : '1. Tap the Share button in the Safari toolbar.'}
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              {lang === 'ar'
                ? '2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                : '2. Scroll down and tap Add to Home Screen.'}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-signal text-charcoal text-xs font-extrabold"
            >
              {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Lang }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="no-print fixed bottom-16 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xl flex items-center gap-2">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{lang === 'ar' ? 'وضع عدم الاتصال — يتم استخدام البيانات المحفوظة.' : 'Offline Mode — Using cached app shell.'}</span>
    </div>
  );
}
`;

textFiles['src/components/DigitalInvoiceModal.tsx'] = `'use client';

import { Printer } from 'lucide-react';
import { formatMoney } from '@/lib/data';
import type { CityConfig, Lang, ServiceRequest, Workshop } from '@/types';

interface Props {
  lang: Lang;
  request: ServiceRequest;
  city: CityConfig;
  workshop?: Workshop;
  issueLabel: string;
  paymentLabel: string;
  onClose: () => void;
}

export function DigitalInvoiceModal({
  lang,
  request,
  city,
  workshop,
  issueLabel,
  paymentLabel,
  onClose,
}: Props) {
  const isAr = lang === 'ar';
  const subtotal = request.diagnosticFee;
  const tax = Number((subtotal * city.taxRate).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="printable-invoice"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white text-slate-900 rounded-2xl border-2 border-signal shadow-2xl overflow-hidden"
      >
        <div className="bg-charcoal text-white px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">
              {isAr ? 'فاتورة ضريبية / إيصال صيانة رقمي' : 'Digital Tax Invoice / Maintenance Receipt'}
            </h2>
            <p className="text-xs font-mono text-signal">{request.invoiceNumber} · #{request.id}</p>
          </div>
          <div className="text-end text-xs font-mono">
            <div>{new Date().toISOString().slice(0, 10)}</div>
            <div className="text-slate-400">{request.createdAt}</div>
          </div>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <span className="text-slate-600">
              {isAr ? 'صالحة للتقديم لشركات النقل والمحاسبة' : 'Carrier-ready receipt for fleet reimbursement'}
            </span>
            <span className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 font-bold">
              {isAr ? 'مُثبَت / قيد التحصيل' : 'Confirmed / Pending Settlement'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
              <div className="font-extrabold">{isAr ? 'بيانات السائق والمركبة' : 'Driver & Unit Details'}</div>
              <div className="font-bold">{request.driverName}</div>
              <div className="font-mono text-slate-600" dir="ltr">{request.driverPhone}</div>
              <div className="text-slate-600">{request.locationLabel}</div>
              {request.mileMarker && <div className="font-mono text-sky-700">{request.mileMarker}</div>}
              {request.loadStatus && (
                <div className="font-semibold text-amber-700">
                  {request.loadStatus === 'loaded' ? (isAr ? 'محمّل (Loaded)' : 'Loaded') : isAr ? 'فارغ (Empty)' : 'Empty'}
                </div>
              )}
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
              <div className="font-extrabold">{isAr ? 'الورشة المنفذة' : 'Assigned Workshop'}</div>
              <div className="font-bold">{workshop ? workshop.name[lang] : request.workshopId}</div>
              {workshop && (
                <div className="text-slate-600">
                  {workshop.technician[lang]} · <span className="font-mono">{workshop.unitPlate}</span>
                </div>
              )}
              {workshop && <div className="font-mono text-slate-600" dir="ltr">{workshop.phone}</div>}
              <div className="text-slate-600">{city.name[lang]} · {city.country[lang]}</div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-4 py-2 font-extrabold">
              {isAr ? 'تفاصيل الخدمة والرسوم' : 'Service & Fee Breakdown'}
            </div>
            <div className="p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <span>
                  {request.assetCategory === 'truck' ? (isAr ? 'رأس التريلا' : 'Truck / Tractor') : isAr ? 'المقطورة' : 'Trailer / Reefer'} — <strong>{issueLabel}</strong>
                </span>
                <span className="font-mono font-bold tabular-nums">{formatMoney(subtotal, city, lang)}</span>
              </div>
              <div className="flex justify-between gap-2 text-slate-600">
                <span>{city.taxLabel[lang]}</span>
                <span className="font-mono tabular-nums">{formatMoney(tax, city, lang)}</span>
              </div>
              <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 text-sm font-extrabold">
                <span>{isAr ? 'الإجمالي المستحق' : 'Total Due'}</span>
                <span className="font-mono text-amber-600 tabular-nums">{formatMoney(total, city, lang)}</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold">{paymentLabel}</div>
              {request.paymentReference && <div className="font-mono text-slate-600">Ref: {request.paymentReference}</div>}
              {request.paymentReceiptName && <div className="text-emerald-700">{request.paymentReceiptName}</div>}
            </div>
            <div className="text-end font-mono text-[11px] text-slate-500">
              <div>{isAr ? 'رمز التحقق' : 'Verify Ref'}</div>
              <div className="font-bold text-slate-800">{request.invoiceNumber}-{city.shortCode}</div>
            </div>
          </div>

          <div className="no-print grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] rounded-xl bg-signal hover:bg-amber-400 text-charcoal text-xs font-extrabold inline-flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>{isAr ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-charcoal text-white text-xs font-bold"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
`;

textFiles['src/components/TruckAidPlatform.tsx'] = `'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Globe,
  Info,
  LocateFixed,
  LogOut,
  MapPin,
  Package,
  Printer,
  Radar,
  ShieldCheck,
  Signpost,
  Truck,
  Upload,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { DigitalInvoiceModal } from '@/components/DigitalInvoiceModal';
import { OfflineIndicator, PWAInstallButton } from '@/components/PWAInstallButton';
import {
  CITIES,
  formatMoney,
  generateLocalWorkshopsAroundGps,
  INITIAL_REQUESTS,
  INITIAL_WORKSHOPS,
  PAYMENT_METHODS,
  TRAILER_ISSUES,
  TRUCK_ISSUES,
} from '@/lib/data';
import { haversineKm, inferRegionLabel } from '@/lib/geo';
import type {
  AssetCategory,
  AuthUser,
  CityId,
  IssueCode,
  Lang,
  LoadStatus,
  PaymentMethod,
  RequestStatus,
  ServiceRequest,
  UserRole,
  Workshop,
} from '@/types';

const ISSUE_LABELS: Record<IssueCode, { ar: string; en: string }> = {
  engine: { ar: 'محرك وميكانيكا', en: 'Engine & Mechanical' },
  truck_tires: { ar: 'إطارات رأس التريلا', en: 'Tractor Tires' },
  electrical: { ar: 'كهرباء وبطاريات', en: 'Electrical & Batteries' },
  air_brakes: { ar: 'فرامل وهواء', en: 'Air Brakes' },
  cooling_system: { ar: 'نظام التبريد', en: 'Engine Cooling' },
  towing: { ar: 'ونش سحب ثقيل', en: 'Heavy Towing' },
  reefer_units: { ar: 'وحدات التبريد (Reefer)', en: 'Reefer Units' },
  axles_suspension: { ar: 'محاور وتعليق', en: 'Axles & Suspension' },
  doors_hydraulics: { ar: 'أبواب وهيدروليك', en: 'Doors & Hydraulics' },
  trailer_tires: { ar: 'إطارات المقطورة', en: 'Trailer Tires' },
  trailer_abs_lights: { ar: 'إضاءة وABS المقطورة', en: 'Trailer Lights & ABS' },
};

const PAYMENT_LABELS: Record<PaymentMethod, { ar: string; en: string }> = {
  card: { ar: 'بطاقات بنكية (Stripe / Visa / MC)', en: 'Cards / Apple Pay (Stripe)' },
  zelle: { ar: 'التحويل الفوري (Zelle)', en: 'Zelle Instant Transfer' },
  eft: { ar: 'تحويل بنكي إلكتروني (EFT / Wire)', en: 'EFT / Wire Transfer' },
  efs_comdata: { ar: 'شيكات النقل (EFS / Comdata)', en: 'EFS / Comdata Check' },
  cash: { ar: 'الدفع المباشر للفني (Cash / POS)', en: 'Cash / On-Site POS' },
};

export default function TruckAidPlatform() {
  const [lang, setLang] = useState<Lang>('ar');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [authRole, setAuthRole] = useState<UserRole>('driver');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');

  const [cityId, setCityId] = useState<CityId>('riyadh');
  const [category, setCategory] = useState<AssetCategory>('truck');
  const [fault, setFault] = useState<IssueCode>('air_brakes');
  const [availableOnly, setAvailableOnly] = useState(false);

  const [workshops, setWorkshops] = useState<Workshop[]>(INITIAL_WORKSHOPS);
  const [requests, setRequests] = useState<ServiceRequest[]>(INITIAL_REQUESTS);
  const [gps, setGps] = useState<{ lat: number; lng: number; region: string; isGlobal: boolean; source?: 'gps' | 'ip' | 'manual' } | null>(null);
  const [gpsPickerOpen, setGpsPickerOpen] = useState(false);
  const [manualLat, setManualLat] = useState('30.0444');
  const [manualLng, setManualLng] = useState('31.2357');
  const [searchQ, setSearchQ] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchHits, setSearchHits] = useState<Array<{ label: string; lat: number; lng: number }>>([]);

  const [requestTarget, setRequestTarget] = useState<Workshop | null>(null);
  const [isSosDraft, setIsSosDraft] = useState(false);
  const [driverName, setDriverName] = useState('أحمد العتيبي');
  const [driverPhone, setDriverPhone] = useState('+966 55 304 9912');
  const [locationLabel, setLocationLabel] = useState(CITIES.riyadh.defaultRoadLabel.ar);
  const [mileMarker, setMileMarker] = useState('');
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('loaded');
  const [notes, setNotes] = useState('');
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const [payRef, setPayRef] = useState('');
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [dispatchPick, setDispatchPick] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const isAr = lang === 'ar';
  const city = CITIES[cityId];

  useEffect(() => {
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [isAr, lang]);

  useEffect(() => {
    setLocationLabel(gps ? \`\${gps.region} (\${gps.lat.toFixed(4)}, \${gps.lng.toFixed(4)})\` : city.defaultRoadLabel[lang]);
  }, [city.defaultRoadLabel, gps, lang]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const cityWorkshops = useMemo(() => {
    const list = gps?.isGlobal
      ? workshops.filter((w) => w.isDynamicGpsUnit)
      : workshops.filter((w) => w.cityId === cityId && !w.isDynamicGpsUnit);
    return list
      .map((w) => {
        const km = gps
          ? haversineKm(gps.lat, gps.lng, w.lat, w.lng)
          : haversineKm(
              cityId === 'riyadh' ? 24.6408 : cityId === 'rotterdam' ? 51.8985 : 32.7157,
              cityId === 'riyadh' ? 46.7728 : cityId === 'rotterdam' ? 4.3802 : -96.8342,
              w.lat,
              w.lng
            );
        const dist = cityId === 'dallas' && !gps?.isGlobal ? Number((km * 0.621371).toFixed(1)) : km;
        return { ...w, km, distanceUnits: dist, etaMin: Math.max(8, Math.round(km * 1.4 + 4)) };
      })
      .sort((a, b) => a.km - b.km);
  }, [cityId, gps, workshops]);

  const filteredWorkshops = useMemo(
    () =>
      cityWorkshops.filter((w) => {
        if (availableOnly && !w.available) return false;
        if (!w.supportedCategories.includes(category)) return false;
        return w.supportedIssues.includes(fault);
      }),
    [availableOnly, category, cityWorkshops, fault]
  );

  const visibleList = filteredWorkshops.length > 0 ? filteredWorkshops : cityWorkshops;
  const nearest = cityWorkshops[0];
  const cityRequests = requests.filter((r) => r.cityId === cityId);

  function applyCoords(lat: number, lng: number, customLabel?: string) {
    const base = workshops.filter((w) => !w.isDynamicGpsUnit);
    const ranked = base
      .map((w) => ({ w, km: haversineKm(lat, lng, w.lat, w.lng) }))
      .sort((a, b) => a.km - b.km);
    const closest = ranked[0];
    const region = customLabel?.trim() || inferRegionLabel(lat, lng, lang);

    if (closest.km <= 120) {
      setWorkshops(base);
      setCityId(closest.w.cityId);
      setGps({ lat, lng, region, isGlobal: false, source: 'manual' });
      setToast(isAr ? \`أقرب خدمة طريق: \${closest.w.name.ar} (\${closest.km} كم)\` : \`Nearest: \${closest.w.name.en} (\${closest.km} km)\`);
    } else {
      const generated = generateLocalWorkshopsAroundGps(lat, lng, closest.w.cityId);
      setWorkshops([...base, ...generated]);
      setCityId(closest.w.cityId);
      setGps({ lat, lng, region, isGlobal: true, source: 'manual' });
      setToast(isAr ? 'تم توليد 3 ورش متنقلة حول موقعك العالمي.' : '3 mobile rescue units mapped around your GPS.');
    }
  }

  async function resolveSmartFallback() {
    const providers = [
      async () => {
        const c = new AbortController();
        const t = window.setTimeout(() => c.abort(), 2400);
        const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: c.signal });
        window.clearTimeout(t);
        if (!res.ok) return null;
        const d = (await res.json()) as { latitude?: string; longitude?: string; city?: string; country?: string };
        const lat = Number(d.latitude);
        const lng = Number(d.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
        return { lat, lng, label: [d.city, d.country].filter(Boolean).join(', ') || undefined };
      },
      async () => {
        const c = new AbortController();
        const t = window.setTimeout(() => c.abort(), 2400);
        const res = await fetch('https://ipwho.is/', { signal: c.signal });
        window.clearTimeout(t);
        if (!res.ok) return null;
        const d = (await res.json()) as { success?: boolean; latitude?: number; longitude?: number; city?: string; country?: string };
        if (d.success === false) return null;
        const lat = Number(d.latitude);
        const lng = Number(d.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
        return { lat, lng, label: [d.city, d.country].filter(Boolean).join(', ') || undefined };
      },
    ];
    for (const run of providers) {
      try {
        const hit = await run();
        if (hit) {
          applyCoords(hit.lat, hit.lng, hit.label);
          setGps((prev) => (prev ? { ...prev, source: 'ip' } : prev));
          setToast(isAr ? 'تم تحديد الموقع التقريبي عبر الشبكة تلقائياً.' : 'Approximate location resolved via network.');
          return;
        }
      } catch {
        // try next provider
      }
    }
    const defaults: Record<CityId, { lat: number; lng: number }> = {
      riyadh: { lat: 24.6408, lng: 46.7728 },
      rotterdam: { lat: 51.8985, lng: 4.3802 },
      dallas: { lat: 32.7157, lng: -96.8342 },
    };
    const fb = defaults[cityId];
    setManualLat(String(fb.lat));
    setManualLng(String(fb.lng));
    applyCoords(fb.lat, fb.lng);
    setGpsPickerOpen(true);
  }

  function locateMe() {
    if (!navigator.geolocation) {
      void resolveSmartFallback();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        applyCoords(p.coords.latitude, p.coords.longitude);
        setGps((prev) => (prev ? { ...prev, source: 'gps' } : prev));
      },
      () => {
        void resolveSmartFallback();
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  }

  async function searchWorldPlace(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQ.trim();
    if (!q) return;
    setSearchBusy(true);
    try {
      const res = await fetch(\`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=\${encodeURIComponent(q)}&accept-language=\${lang}\`);
      if (res.ok) {
        const rows = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
        setSearchHits(rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng)));
      }
    } catch {
      setSearchHits([]);
    } finally {
      setSearchBusy(false);
    }
  }

  function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!requestTarget) return;
    const dist = cityWorkshops.find((w) => w.id === requestTarget.id)?.distanceUnits ?? 5.5;
    const eta = cityWorkshops.find((w) => w.id === requestTarget.id)?.etaMin ?? 14;
    const id = \`TA-\${Math.floor(8400 + Math.random() * 1500)}\`;
    const now = new Date();
    const order: ServiceRequest = {
      id,
      invoiceNumber: \`INV-\${id}\`,
      cityId,
      workshopId: requestTarget.id,
      driverName: driverName.trim() || 'Driver',
      driverPhone: driverPhone.trim() || '+966 55 000 0000',
      assetCategory: category,
      issueCode: fault,
      locationLabel: locationLabel.trim() || city.defaultRoadLabel[lang],
      mileMarker: mileMarker.trim() || undefined,
      loadStatus,
      distanceUnits: dist,
      etaMin: eta,
      paymentMethod: payment,
      paymentReference: payRef.trim() || undefined,
      paymentReceiptName: receiptName,
      notes: notes.trim(),
      diagnosticFee: requestTarget.diagnosticFee,
      isSos: isSosDraft,
      status: 'received',
      createdAt: \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}\`,
    };
    setRequests((prev) => [order, ...prev]);
    setRequestTarget(null);
    setPayRef('');
    setReceiptName(null);
    setInvoiceId(id);
    setToast(isAr ? \`تم إرسال الطلب #\${id} وإصدار الفاتورة الرقمية\` : \`Order #\${id} sent — Invoice ready\`);
  }

  function updateStatus(id: string, status: RequestStatus) {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
  }

  const activeInvoice = invoiceId ? requests.find((r) => r.id === invoiceId) || null : null;

  if (!user) {
    return (
      <div className="min-h-screen bg-charcoal text-slate-100 flex flex-col justify-between p-4 lg:p-8">
        <header className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="font-extrabold text-lg text-white">
            {isAr ? 'تراك إيد العالمي' : 'TruckAid Global'} <span className="text-signal text-xs">24/7</span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} />
            <Link href="/about" className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-signal" />
              <span>{isAr ? 'من نحن' : 'About Us'}</span>
            </Link>
            <button
              type="button"
              onClick={() => setLang(isAr ? 'en' : 'ar')}
              className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-signal" />
              <span>{isAr ? 'EN' : 'عربي'}</span>
            </button>
          </div>
        </header>

        <main className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 bg-deep border border-slate-800 rounded-2xl p-6 lg:p-8 space-y-5">
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white">
              {isAr ? 'بوابة الوصول لمنصة تراك إيد العالمي' : 'TruckAid Global Access Portal'}
            </h1>
            <p className="text-sm text-slate-400">
              {isAr ? 'دخول تجريبي سريع حسب الدور لاختبار المنصة فوراً.' : 'Quick demo login by role to explore immediately.'}
            </p>
            <div className="space-y-3">
              {([
                { id: 'driver', ar: 'سائق شاحنة (Driver)', en: 'Truck Driver', Icon: Truck },
                { id: 'workshop', ar: 'ورشة صيانة متنقلة (Workshop)', en: 'Mobile Workshop', Icon: Wrench },
                { id: 'dispatcher', ar: 'مسؤول عمليات (Dispatch)', en: 'Fleet Dispatcher', Icon: Radar },
              ] as const).map(({ id, ar, en, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setUser({ id: \`demo-\${id}\`, name: isAr ? ar : en, email: \`\${id}@truckaid.demo\`, role: id })}
                  className="w-full p-4 rounded-xl bg-panel border border-slate-700 hover:border-signal flex items-center gap-3 text-start"
                >
                  <div className="w-10 h-10 rounded-lg bg-signal/15 text-signal flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="font-extrabold text-sm text-white">{isAr ? ar : en}</div>
                </button>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 bg-panel border border-slate-700 rounded-2xl p-6 lg:p-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setUser({ id: \`usr-\${Date.now()}\`, name: authName || authEmail.split('@')[0] || 'User', email: authEmail, role: authRole });
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 bg-charcoal p-1 rounded-xl border border-slate-700">
                <button type="button" onClick={() => setAuthTab('login')} className={\`min-h-[38px] rounded-lg text-xs font-bold \${authTab === 'login' ? 'bg-signal text-charcoal' : 'text-slate-300'}\`}>
                  {isAr ? 'تسجيل الدخول' : 'Sign In'}
                </button>
                <button type="button" onClick={() => setAuthTab('signup')} className={\`min-h-[38px] rounded-lg text-xs font-bold \${authTab === 'signup' ? 'bg-signal text-charcoal' : 'text-slate-300'}\`}>
                  {isAr ? 'حساب جديد' : 'Sign Up'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['driver', 'workshop', 'dispatcher'] as UserRole[]).map((r) => (
                  <button key={r} type="button" onClick={() => setAuthRole(r)} className={\`min-h-[38px] rounded-lg border text-xs font-bold \${authRole === r ? 'bg-charcoal border-signal text-signal' : 'bg-charcoal/50 border-slate-700 text-slate-300'}\`}>
                    {r === 'driver' ? (isAr ? 'سائق' : 'Driver') : r === 'workshop' ? (isAr ? 'ورشة' : 'Workshop') : isAr ? 'دسباتش' : 'Dispatch'}
                  </button>
                ))}
              </div>
              {authTab === 'signup' && (
                <input type="text" required value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder={isAr ? 'الاسم الكامل' : 'Full Name'} className="w-full min-h-[42px] px-3 rounded-lg bg-charcoal border border-slate-700 text-sm text-white" />
              )}
              <input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="ops@truckaid.global" className="w-full min-h-[42px] px-3 rounded-lg bg-charcoal border border-slate-700 text-sm text-white" />
              <input type="password" required minLength={6} value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="••••••••" className="w-full min-h-[42px] px-3 rounded-lg bg-charcoal border border-slate-700 text-sm text-white" />
              <button type="submit" className="w-full min-h-[46px] rounded-xl bg-signal text-charcoal text-sm font-extrabold">
                {authTab === 'login' ? (isAr ? 'دخول للمنصة' : 'Sign In') : isAr ? 'إنشاء الحساب والدخول' : 'Create Account'}
              </button>
            </form>
          </section>
        </main>
        <OfflineIndicator lang={lang} />
        <footer className="text-center text-xs text-slate-500">TruckAid Global — Riyadh · Rotterdam · Dallas · Global Live GPS</footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-charcoal text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-deep/95 backdrop-blur px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="font-extrabold text-white">
            {isAr ? 'تراك إيد العالمي' : 'TruckAid Global'} <span className="text-xs text-signal ms-1">{user.role}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton lang={lang} />
            <button type="button" onClick={locateMe} className="min-h-[38px] px-3 rounded-lg bg-signal text-charcoal text-xs font-extrabold inline-flex items-center gap-1.5">
              <LocateFixed className="w-4 h-4" />
              <span>{isAr ? 'تحديد موقعي الحالي (Live GPS)' : 'Live GPS'}</span>
            </button>
            <Link href="/about" className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-signal" />
              <span>{isAr ? 'من نحن' : 'About'}</span>
            </Link>
            <button type="button" onClick={() => setLang(isAr ? 'en' : 'ar')} className="min-h-[38px] px-3 rounded-lg bg-panel border border-slate-700 text-xs font-bold">
              {isAr ? 'EN' : 'عربي'}
            </button>
            {user.role === 'driver' && nearest && (
              <button
                type="button"
                onClick={() => {
                  setIsSosDraft(true);
                  setRequestTarget(nearest);
                }}
                className="min-h-[38px] px-3 rounded-lg bg-red-600 border border-signal text-white text-xs font-extrabold inline-flex items-center gap-1"
              >
                <AlertTriangle className="w-4 h-4" />SOS
              </button>
            )}
            <button type="button" onClick={() => setUser(null)} aria-label="Sign out" className="min-h-[38px] px-2.5 rounded-lg bg-panel border border-slate-700">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto mt-2.5 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
          {(['riyadh', 'rotterdam', 'dallas'] as CityId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => {
                setGps(null);
                setWorkshops((prev) => prev.filter((w) => !w.isDynamicGpsUnit));
                setCityId(cid);
              }}
              className={\`min-h-[32px] px-3 rounded-md border text-xs font-semibold inline-flex items-center gap-1 \${cityId === cid && !gps ? 'bg-panel border-signal text-signal' : 'bg-charcoal border-slate-800 text-slate-300'}\`}
            >
              <MapPin className="w-3.5 h-3.5" />{CITIES[cid].name[lang]} · {CITIES[cid].currencyCode}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 lg:p-6 space-y-5">
        {gps && nearest && (
          <div className="rounded-xl border-2 border-emerald-500 bg-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-emerald-400">
                {isAr ? 'أقرب خدمة طريق لموقعك (Nearest Road Service)' : 'Nearest Road Service'}
              </div>
              <div className="text-base font-bold text-white">{nearest.name[lang]}</div>
              <div className="text-xs font-mono text-slate-300">
                {gps.region} · {nearest.km} km · {nearest.etaMin} min · {formatMoney(nearest.diagnosticFee, city, lang)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {user.role === 'driver' && (
                <button type="button" onClick={() => { setIsSosDraft(true); setRequestTarget(nearest); }} className="min-h-[40px] px-4 rounded-lg bg-signal text-charcoal text-xs font-extrabold">
                  {isAr ? 'طلب فوري' : 'Dispatch Now'}
                </button>
              )}
              <button type="button" onClick={() => setGpsPickerOpen(true)} className="min-h-[40px] px-3 rounded-lg bg-charcoal border border-signal/60 text-signal text-xs font-bold">
                {isAr ? 'تغيير الموقع' : 'Change Location'}
              </button>
            </div>
          </div>
        )}

        {user.role === 'driver' && (
          <div className="space-y-4">
            <section className="bg-deep border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold">{isAr ? 'تصنيف الأعطال (شاحنة مقابل مقطورة)' : 'Truck vs Trailer Fault Filter'}</span>
                <button type="button" onClick={() => setAvailableOnly((v) => !v)} className={\`px-3 py-1.5 rounded-md border text-xs font-bold \${availableOnly ? 'border-emerald-500 text-emerald-300 bg-emerald-500/10' : 'border-slate-700 text-slate-300'}\`}>
                  {isAr ? 'المتاحة الآن فقط' : 'Available Only'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['truck', 'trailer'] as AssetCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setFault(cat === 'truck' ? TRUCK_ISSUES[0] : TRAILER_ISSUES[0]);
                    }}
                    className={\`min-h-[42px] rounded-lg border text-xs font-extrabold \${category === cat ? 'bg-signal border-signal text-charcoal' : 'bg-panel border-slate-700'}\`}
                  >
                    {cat === 'truck' ? (isAr ? 'رأس التريلا (Truck)' : 'Truck / Tractor') : isAr ? 'المقطورات والبرادات (Trailer)' : 'Trailers / Reefers'}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(category === 'truck' ? TRUCK_ISSUES : TRAILER_ISSUES).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setFault(code)}
                    className={\`min-h-[36px] px-3 rounded-lg border text-xs font-semibold \${fault === code ? 'bg-signal text-charcoal border-signal' : 'bg-panel border-slate-700'}\`}
                  >
                    {ISSUE_LABELS[code][lang]}
                  </button>
                ))}
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleList.map((ws) => (
                <article key={ws.id} className="bg-panel border border-slate-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">{ws.name[lang]}</h3>
                      <p className="text-xs text-slate-400">{ws.branch[lang]}</p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1"><BadgeCheck className="w-3.5 h-3.5" />24/7</span>
                  </div>
                  <div className="flex justify-between text-xs font-mono border-t border-slate-700/70 pt-2">
                    <span>{ws.distanceUnits} {gps?.isGlobal ? 'km' : city.distanceUnit[lang]} · {ws.etaMin}m</span>
                    <span className="text-signal font-extrabold">{formatMoney(ws.diagnosticFee, city, lang)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSosDraft(false);
                      setRequestTarget(ws);
                    }}
                    className="w-full min-h-[42px] rounded-lg bg-signal text-charcoal text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Zap className="w-4 h-4" />{isAr ? 'طلب خدمة وإصدار فاتورة' : 'Request Service & Invoice'}
                  </button>
                </article>
              ))}
            </section>
          </div>
        )}

        {user.role === 'workshop' && (
          <section className="space-y-4">
            <h1 className="text-lg font-extrabold flex items-center gap-2"><Building2 className="w-5 h-5 text-signal" />{isAr ? 'لوحة تحكم الورشة' : 'Workshop Console'}</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cityRequests.map((req) => (
                <article key={req.id} className="bg-panel border border-slate-700 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="font-mono text-signal">#{req.id}</span>
                    <span>{req.status}</span>
                  </div>
                  <div className="text-sm font-bold text-white">{req.driverName}</div>
                  <div className="text-slate-300">{ISSUE_LABELS[req.issueCode][lang]} · {PAYMENT_LABELS[req.paymentMethod][lang]}</div>
                  <div className="flex flex-wrap gap-2">
                    {req.mileMarker && <span className="px-2 py-0.5 rounded bg-charcoal text-sky-300 font-mono">{req.mileMarker}</span>}
                    {req.loadStatus && <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">{req.loadStatus}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {req.status === 'received' && <button type="button" onClick={() => updateStatus(req.id, 'en_route')} className="flex-1 min-h-[38px] rounded-lg bg-emerald-600 text-white font-bold">{isAr ? 'قبول وتحرك' : 'Accept & Dispatch'}</button>}
                    {req.status === 'en_route' && <button type="button" onClick={() => updateStatus(req.id, 'repairing')} className="flex-1 min-h-[38px] rounded-lg bg-signal text-charcoal font-bold">{isAr ? 'بدء الإصلاح' : 'Start Repair'}</button>}
                    {req.status === 'repairing' && <button type="button" onClick={() => updateStatus(req.id, 'completed')} className="flex-1 min-h-[38px] rounded-lg bg-emerald-600 text-white font-bold">{isAr ? 'إتمام' : 'Complete'}</button>}
                    <button type="button" onClick={() => setInvoiceId(req.id)} className="min-h-[38px] px-3 rounded-lg bg-charcoal border border-signal text-signal font-bold inline-flex items-center gap-1">
                      <Printer className="w-3.5 h-3.5" />PDF
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {user.role === 'dispatcher' && (
          <section className="space-y-4">
            <h1 className="text-lg font-extrabold flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-signal" />{isAr ? 'مركز عمليات الدسباتش' : 'Fleet Dispatch Command'}</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cityRequests.map((req) => (
                <article key={req.id} className="bg-panel border border-slate-700 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span className="font-mono text-signal">#{req.id} {req.isSos ? '· SOS' : ''}</span>
                    <span>{req.status}</span>
                  </div>
                  <div className="text-sm font-bold text-white">{req.driverName} — {req.locationLabel}</div>
                  <select
                    value={dispatchPick[req.id] || req.workshopId}
                    onChange={(e) => setDispatchPick((p) => ({ ...p, [req.id]: e.target.value }))}
                    className="w-full min-h-[38px] px-2 rounded-lg bg-charcoal border border-slate-700 text-white"
                  >
                    {cityWorkshops.map((w) => <option key={w.id} value={w.id}>{w.name[lang]}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = dispatchPick[req.id] || nearest?.id || req.workshopId;
                        setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, workshopId: targetId, status: 'en_route', assignedByDispatcher: true } : r)));
                        setToast(isAr ? \`تم توجيه الوحدة إلى #\${req.id}\` : \`Rig assigned to #\${req.id}\`);
                      }}
                      className="flex-1 min-h-[38px] rounded-lg bg-signal text-charcoal font-extrabold"
                    >
                      {isAr ? 'توجيه الورشة المختارة' : 'Assign Selected Rig'}
                    </button>
                    <button type="button" onClick={() => setInvoiceId(req.id)} className="min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-600 text-white font-bold inline-flex items-center gap-1">
                      <Printer className="w-3.5 h-3.5" />PDF
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* REQUEST MODAL */}
      {requestTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto" onClick={() => setRequestTarget(null)}>
          <form onSubmit={submitOrder} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-deep border border-slate-700 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">{isAr ? 'طلب خدمة ودفع عالمي' : 'Service Request & Payment'}</h2>
              <button type="button" onClick={() => setRequestTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="rounded-lg bg-panel p-3 flex justify-between items-center text-xs">
              <span className="font-bold">{requestTarget.name[lang]}</span>
              <span className="font-mono font-extrabold text-signal">{formatMoney(requestTarget.diagnosticFee, city, lang)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder={isAr ? 'اسم السائق' : 'Driver Name'} className="min-h-[40px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs text-white" />
              <input required value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} placeholder={isAr ? 'رقم الجوال' : 'Phone'} className="min-h-[40px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs font-mono text-white" />
            </div>
            <input required value={locationLabel} onChange={(e) => setLocationLabel(e.target.value)} placeholder={isAr ? 'الموقع / أقرب مخرج' : 'Highway / Exit'} className="w-full min-h-[40px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs text-white" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-300 flex items-center gap-1"><Signpost className="w-3.5 h-3.5 text-signal" />{isAr ? 'رقم المخرج / علامة الكيلو أو الميل' : 'Highway Exit / Mile Marker'}</span>
                <input value={mileMarker} onChange={(e) => setMileMarker(e.target.value)} placeholder="Exit 18 / Mile 464" className="w-full min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs font-mono text-white" />
              </label>
              <div className="space-y-1">
                <span className="text-[11px] text-slate-300 flex items-center gap-1"><Package className="w-3.5 h-3.5 text-signal" />{isAr ? 'حالة الحمولة' : 'Load Status'}</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['loaded', 'empty'] as LoadStatus[]).map((ls) => (
                    <button key={ls} type="button" onClick={() => setLoadStatus(ls)} className={\`min-h-[38px] rounded-lg border text-xs font-bold \${loadStatus === ls ? 'bg-signal border-signal text-charcoal' : 'bg-charcoal border-slate-700 text-slate-300'}\`}>
                      {ls === 'loaded' ? (isAr ? 'محمّل' : 'Loaded') : isAr ? 'فارغ' : 'Empty'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={isAr ? 'تفاصيل العطل...' : 'Breakdown details...'} className="w-full p-2.5 rounded-lg bg-charcoal border border-slate-700 text-xs text-white" />

            <div className="space-y-1.5 pt-1 border-t border-slate-800">
              <div className="text-xs font-extrabold text-signal flex items-center gap-1.5"><Wallet className="w-4 h-4" />{isAr ? 'طريقة الدفع' : 'Payment Method'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button key={pm} type="button" onClick={() => setPayment(pm)} className={\`p-2.5 rounded-lg border text-start text-[11px] font-bold \${payment === pm ? 'bg-panel border-signal text-signal' : 'bg-charcoal border-slate-700'}\`}>
                    {PAYMENT_LABELS[pm][lang]}
                  </button>
                ))}
              </div>
              {payment === 'zelle' && (
                <div className="pt-1">
                  <input ref={receiptInputRef} type="file" accept="image/*,.pdf" onChange={(e) => setReceiptName(e.target.files?.[0]?.name || null)} className="hidden" />
                  <button type="button" onClick={() => receiptInputRef.current?.click()} className="w-full min-h-[36px] rounded-lg border border-dashed border-signal text-xs font-bold text-signal inline-flex items-center justify-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />{receiptName || (isAr ? 'رفع إيصال Zelle' : 'Upload Zelle Receipt')}
                  </button>
                </div>
              )}
              {(payment === 'eft' || payment === 'efs_comdata') && (
                <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder={payment === 'eft' ? (isAr ? 'رقم مرجع التحويل / PO#' : 'Wire Ref / PO#') : 'EFS / Comdata Check #'} className="w-full min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs font-mono text-white" />
              )}
            </div>

            <button type="submit" className="w-full min-h-[46px] rounded-xl bg-signal text-charcoal text-sm font-extrabold">
              {isAr ? 'تأكيد الطلب وإصدار الفاتورة الرقمية' : 'Confirm & Issue Digital Invoice'}
            </button>
          </form>
        </div>
      )}

      {/* DIGITAL TAX INVOICE / PRINTABLE RECEIPT */}
      {activeInvoice && (
        <DigitalInvoiceModal
          lang={lang}
          request={activeInvoice}
          city={CITIES[activeInvoice.cityId]}
          workshop={workshops.find((w) => w.id === activeInvoice.workshopId)}
          issueLabel={ISSUE_LABELS[activeInvoice.issueCode][lang]}
          paymentLabel={PAYMENT_LABELS[activeInvoice.paymentMethod][lang]}
          onClose={() => setInvoiceId(null)}
        />
      )}

      {/* QUICK GLOBAL LOCATION PICKER */}
      {gpsPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setGpsPickerOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-deep border border-signal rounded-2xl p-5 space-y-3 text-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">{isAr ? 'اختيار الموقع السريع أو إدخال إحداثيات' : 'Quick Location Picker'}</h3>
              <button type="button" onClick={() => setGpsPickerOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-xs text-amber-200 bg-signal/10 border border-signal/40 rounded-lg p-2.5">
              {isAr
                ? 'تم تفعيل موقع ذكي مؤقت لعدم توفر GPS المباشر هنا. ابحث عن أي مدينة أو طريق حول العالم أو أدخل الإحداثيات.'
                : 'Live GPS is restricted here — search any city, highway, or port worldwide or enter coordinates.'}
            </p>
            <form onSubmit={searchWorldPlace} className="space-y-2">
              <div className="flex gap-2">
                <input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder={isAr ? 'ابحث عن أي مدينة أو طريق حول العالم...' : 'Search any city or highway worldwide...'} className="flex-1 min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs text-white" />
                <button type="submit" disabled={searchBusy} className="min-h-[38px] px-3 rounded-lg bg-signal text-charcoal text-xs font-extrabold">{searchBusy ? '...' : isAr ? 'بحث' : 'Search'}</button>
              </div>
              {searchHits.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg bg-charcoal border border-slate-700 p-1.5">
                  {searchHits.map((h, i) => (
                    <button key={i} type="button" onClick={() => { applyCoords(h.lat, h.lng, h.label.split(',').slice(0, 3).join(',').trim()); setGpsPickerOpen(false); }} className="w-full text-start px-2.5 py-1.5 rounded bg-panel hover:border-signal border border-transparent text-[11px] text-white">
                      {h.label}
                    </button>
                  ))}
                </div>
              )}
            </form>
            <div className="grid grid-cols-2 gap-2">
              {[
                { ar: 'الرياض', en: 'Riyadh', lat: 24.6408, lng: 46.7728 },
                { ar: 'دبي', en: 'Dubai', lat: 25.2048, lng: 55.2708 },
                { ar: 'القاهرة', en: 'Cairo', lat: 30.0444, lng: 31.2357 },
                { ar: 'روتردام', en: 'Rotterdam', lat: 51.8985, lng: 4.3802 },
                { ar: 'لندن', en: 'London', lat: 51.5072, lng: -0.1276 },
                { ar: 'دالاس', en: 'Dallas', lat: 32.7157, lng: -96.8342 },
              ].map((c) => (
                <button
                  key={c.en}
                  type="button"
                  onClick={() => {
                    applyCoords(c.lat, c.lng);
                    setGpsPickerOpen(false);
                  }}
                  className="min-h-[38px] rounded-lg bg-panel border border-slate-700 hover:border-signal text-xs font-bold"
                >
                  {isAr ? c.ar : c.en}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const lat = Number(manualLat);
                const lng = Number(manualLng);
                if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
                  applyCoords(lat, lng);
                  setGpsPickerOpen(false);
                }
              }}
              className="space-y-2 pt-2 border-t border-slate-800"
            >
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="any" required value={manualLat} onChange={(e) => setManualLat(e.target.value)} placeholder="Lat" className="min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs font-mono text-white" dir="ltr" />
                <input type="number" step="any" required value={manualLng} onChange={(e) => setManualLng(e.target.value)} placeholder="Lng" className="min-h-[38px] px-3 rounded-lg bg-charcoal border border-slate-700 text-xs font-mono text-white" dir="ltr" />
              </div>
              <button type="submit" className="w-full min-h-[40px] rounded-lg bg-signal text-charcoal text-xs font-extrabold">
                {isAr ? 'تطبيق الإحداثيات' : 'Apply Coordinates'}
              </button>
            </form>
          </div>
        </div>
      )}

      <OfflineIndicator lang={lang} />

      {toast && (
        <div className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-panel border border-signal px-4 py-2.5 text-xs font-bold text-white shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-signal shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
`;

// -----------------------------------------------------------------------------
// 6. App Router Pages & Global Styles
// -----------------------------------------------------------------------------

textFiles['src/app/globals.css'] = `@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  background: #0f172a;
  color: #f1f5f9;
  font-family: 'Cairo', system-ui, sans-serif;
}

@media print {
  body {
    background: #ffffff !important;
    color: #0f172a !important;
  }
  body * {
    visibility: hidden;
  }
  #printable-invoice,
  #printable-invoice * {
    visibility: visible;
  }
  #printable-invoice {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: 100% !important;
    margin: 0 !important;
    border: none !important;
    box-shadow: none !important;
    border-radius: 0 !important;
  }
  .no-print {
    display: none !important;
  }
}
`;

textFiles['src/app/layout.tsx'] = `import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#0F172A',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'TruckAid Global — تراك إيد العالمي',
  description: 'Global 24/7 roadside assistance platform exclusively for heavy trucks and trailers.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'TruckAid',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="dark">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-charcoal text-slate-100 antialiased">{children}</body>
    </html>
  );
}
`;

textFiles['src/app/about/page.tsx'] = `import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-charcoal text-slate-100 px-4 py-12">
      <div className="max-w-4xl mx-auto space-y-8">
        <section className="bg-deep border border-slate-800 rounded-2xl p-8 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-signal">
            <ShieldCheck className="w-4 h-4" />
            <span>من نحن · About Us</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">TruckAid Global — تراك إيد العالمي</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            منصة عالمية ذكية مخصصة حصرياً للشاحنات الثقيلة (Trucks) والمقطورات والبرادات (Trailers & Reefers)، تربط السائقين وأساطيل النقل بأقرب ورش الصيانة المتنقلة الموثقة على مدار الساعة (24/7) عبر Live GPS وقاعدة بيانات PostGIS.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { t: 'استجابة فورية للطوارئ', d: 'زر SOS يربطك فوراً بأقرب وحدة صيانة متنقلة مع تحديد معرّف الطريق والمخرج وحالة الحمولة.' },
            { t: 'تصنيف دقيق للشاحنة والمقطورة', d: 'فصل كامل بين أعطال رأس التريلا (6 أعطال) والمقطورات/البرادات (5 أعطال).' },
            { t: 'مدفوعات قطاع النقل', d: 'Stripe، Zelle مع إرفاق الإيصال، EFT، شيكات EFS/Comdata، أو دفع مباشر للفني.' },
            { t: 'فاتورة ضريبية رقمية PDF', d: 'إيصال صيانة رسمي جاهز للطباعة والحفظ بصيغة PDF لتقديمه لشركات النقل.' },
          ].map((item) => (
            <div key={item.t} className="bg-panel border border-slate-700 rounded-xl p-5 space-y-1.5">
              <h2 className="text-sm font-extrabold text-signal">{item.t}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{item.d}</p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { n: '01', t: 'حدد موقعك ونوع العطل', d: 'فعّل Live GPS واكتب رقم المخرج/الميل ثم اختر عطل الشاحنة أو المقطورة.' },
            { n: '02', t: 'نربطك بأقرب ورشة موثقة', d: 'حساب المسافة الحقيقية (Haversine / PostGIS) وترشيح أقرب وحدة متاحة 24/7.' },
            { n: '03', t: 'ادفع واستلم فاتورتك الرقمية', d: 'أكمل الطلب بالطريقة المناسبة واطبع الإيصال الرقمي PDF فوراً.' },
          ].map((s) => (
            <div key={s.n} className="bg-deep border border-slate-800 rounded-xl p-5 space-y-2">
              <div className="text-2xl font-mono font-extrabold text-signal">{s.n}</div>
              <h3 className="text-base font-bold text-white">{s.t}</h3>
              <p className="text-xs text-slate-300">{s.d}</p>
            </div>
          ))}
        </section>

        <Link href="/" className="inline-flex min-h-[44px] px-5 rounded-xl bg-signal text-charcoal text-sm font-extrabold items-center">
          العودة للمنصة
        </Link>
      </div>
    </main>
  );
}
`;

textFiles['src/app/page.tsx'] = `import TruckAidPlatform from '@/components/TruckAidPlatform';

export default function HomePage() {
  return <TruckAidPlatform />;
}
`;

textFiles['README.md'] = `# TruckAid Global v3 — VS Code & Vercel Ready

## التشغيل المحلي في VS Code
\`\`\`bash
npm install
npm run dev
\`\`\`

## إعداد قاعدة البيانات (Supabase / PostgreSQL + PostGIS)
1. أنشئ مشروع Supabase جديد.
2. نفّذ محتوى الملف \`supabase/schema.sql\` داخل SQL Editor.
3. انسخ \`.env.example\` إلى \`.env.local\` وضع مفاتيح Supabase الخاصة بك.

## النشر على Vercel
1. ارفع المشروع إلى GitHub.
2. استورد المستودع في Vercel (ملف \`vercel.json\` جاهز تلقائياً).
3. أضف متغيرات البيئة من \`.env.example\` واضغط Deploy.

## دعم التطبيق (PWA)
يحتوي المشروع على \`public/manifest.json\` و\`src/app/manifest.ts\` و\`public/sw.js\` وأيقونات PNG حقيقية (\`192x192\`، \`512x512\`، \`maskable\`، \`apple-touch-icon.png\`) وزر تثبيت مباشر داخل الواجهة.
`;

// -----------------------------------------------------------------------------
// 7. Write All Files Safely
// -----------------------------------------------------------------------------

fs.mkdirSync(OUT_DIR, { recursive: true });
let count = 0;

for (const [rel, content] of Object.entries(textFiles)) {
  const full = path.resolve(OUT_DIR, rel);
  if (!full.startsWith(OUT_DIR + path.sep)) throw new Error(`Blocked unsafe path: ${rel}`);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
  count += 1;
}

for (const [rel, buf] of Object.entries(binaryFiles)) {
  const full = path.resolve(OUT_DIR, rel);
  if (!full.startsWith(OUT_DIR + path.sep)) throw new Error(`Blocked unsafe path: ${rel}`);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf);
  count += 1;
}

console.log(`\nTruckAid Global v3 VS Code + Vercel + PWA project built (${count} files) at:\n  ${OUT_DIR}\n`);
console.log(`Run:\n  cd ${path.basename(OUT_DIR)} && npm install && npm run dev\n`);
