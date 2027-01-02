export type ServiceType =
  | 'battery'
  | 'tire'
  | 'fuel'
  | 'towing'
  | 'lockout'
  | 'other';

export type RequestStatus =
  | 'new'
  | 'accepted'
  | 'en_route'
  | 'completed'
  | 'cancelled';

export type RadiusKm = 5 | 10 | 25 | 50;

export type ActiveTab = 'nearby' | 'part_inspector' | 'dispatcher' | 'driver_status';

export type PartSeverity = 'minor' | 'replace' | 'critical';

export interface PartInspectionAttachment {
  partId: string;
  partNameAr: string;
  partNameEn: string;
  partCode: string;
  categoryAr: string;
  isCustomSearch?: boolean;
  damagedZoneId: string;
  damagedZoneLabelAr: string;
  severity: PartSeverity;
  notes?: string;
  snapshotDataUrl?: string | null;
}

export type GeoStatus =
  | 'idle'
  | 'locating'
  | 'ready'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

export interface DriverLocation {
  lat: number;
  lng: number;
  address: string;
  source: 'gps' | 'manual';
  accuracyMeters?: number;
}

export interface GeocodedPlace {
  label: string;
  lat: number;
  lng: number;
}

export interface Workshop {
  id: string;
  slug?: string;
  name: string;
  address: string;
  phone: string;
  whatsapp?: string;
  lat: number;
  lng: number;
  services: string[];
  vehicleTypes: ('truck' | 'trailer' | 'light')[];
  available: boolean;
  openingHours?: string;
  diagnosticFee?: number;
  currencyCode?: string;
  rating?: number;
  reviewsCount?: number;
  source: 'supabase' | 'overpass' | 'local_registered';
  isDispatcher?: boolean;
  distanceKm?: number;
  etaMinutes?: number;
}

export interface RoadsideRequest {
  id: string;
  driverName: string;
  driverPhone: string;
  lat: number;
  lng: number;
  address: string;
  serviceType: ServiceType;
  description: string;
  vehicleInfo?: string;
  photoDataUrl?: string | null;
  partInspection?: PartInspectionAttachment | null;
  status: RequestStatus;
  createdAt: string;
  updatedAt?: string;
  assignedDispatcherId: string | null;
  assignedDispatcherName?: string | null;
  assignedTechnicianName?: string | null;
  assignedTechnicianPhone?: string | null;
  distanceKm?: number | null;
  etaMinutes?: number | null;
  rejectionReason?: string | null;
}

export interface CreateWorkshopInput {
  name: string;
  address: string;
  phone: string;
  whatsapp?: string;
  lat: number;
  lng: number;
  services: string[];
  vehicleTypes: ('truck' | 'trailer' | 'light')[];
  diagnosticFee?: number;
  currencyCode?: string;
  openingHours?: string;
}

export interface CreateRequestInput {
  driverName: string;
  driverPhone: string;
  lat: number;
  lng: number;
  address: string;
  serviceType: ServiceType;
  description: string;
  vehicleInfo?: string;
  photoDataUrl?: string | null;
  partInspection?: PartInspectionAttachment | null;
}

export interface DispatcherNotificationPayload {
  requestId: string;
  dispatcherId: string | null;
  dispatcherName?: string | null;
  dispatcherPhone?: string | null;
  driverName: string;
  driverPhone: string;
  serviceType: ServiceType;
  address: string;
  lat: number;
  lng: number;
  createdAt: string;
}

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  battery: 'بطارية',
  tire: 'إطار',
  fuel: 'وقود',
  towing: 'سحب / ونش',
  lockout: 'قفل',
  other: 'أخرى',
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  new: 'جديد',
  accepted: 'مقبول',
  en_route: 'في الطريق',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

export const RADIUS_OPTIONS: RadiusKm[] = [5, 10, 25, 50];
