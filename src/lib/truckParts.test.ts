import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPartInspectionSummary,
  getPartById,
  mapPartToServiceType,
  resolvePartForSearch,
  searchTruckParts,
  TRUCK_PARTS_CATALOG,
} from './truckParts';

test('catalog contains 12 distinct heavy truck parts with valid zones', () => {
  assert.equal(TRUCK_PARTS_CATALOG.length, 12);
  const ids = new Set(TRUCK_PARTS_CATALOG.map((p) => p.id));
  assert.equal(ids.size, 12);
  for (const part of TRUCK_PARTS_CATALOG) {
    assert.ok(part.zones.length >= 3, `Part ${part.id} must have at least 3 inspectable zones`);
  }
});

test('searchTruckParts matches Arabic variations and English keywords', () => {
  assert.equal(searchTruckParts('إطار')[0]?.id, 'tire_wheel');
  assert.equal(searchTruckParts('كفر بنشر')[0]?.id, 'tire_wheel');
  assert.equal(searchTruckParts('تيربو')[0]?.id, 'turbocharger');
  assert.equal(searchTruckParts('turbo')[0]?.id, 'turbocharger');
  assert.equal(searchTruckParts('بطارية 24')[0]?.id, 'battery_bank');
  assert.equal(searchTruckParts('brake chamber')[0]?.id, 'brake_chamber');
  assert.equal(searchTruckParts('رديتر')[0]?.id, 'radiator');
});

test('resolvePartForSearch falls back gracefully for any unlisted custom part name', () => {
  const custom = resolvePartForSearch('كمبيوتر الكابينة xyz');
  assert.equal(custom.isCustomSearch, true);
  assert.equal(custom.displayNameAr, 'كمبيوتر الكابينة xyz');
  assert.equal(custom.part.id, 'alternator');

  const known = resolvePartForSearch('دينامو');
  assert.equal(known.isCustomSearch, false);
  assert.equal(known.part.id, 'alternator');
});

test('mapPartToServiceType returns matching roadside service type', () => {
  assert.equal(mapPartToServiceType('tire_wheel'), 'tire');
  assert.equal(mapPartToServiceType('battery_bank'), 'battery');
  assert.equal(mapPartToServiceType('fuel_filter'), 'fuel');
  assert.equal(mapPartToServiceType('clutch_kit'), 'towing');
  assert.equal(getPartById('nonexistent').id, 'tire_wheel');
});

test('formatPartInspectionSummary produces clear bilingual-safe dispatch text', () => {
  const summary = formatPartInspectionSummary({
    partId: 'tire_wheel',
    partNameAr: 'إطار وجنط الشاحنة الثقيل',
    partNameEn: 'Heavy Truck Tire & Wheel Hub',
    partCode: 'WHL-315-80R22',
    categoryAr: 'الإطارات والمحاور',
    damagedZoneId: 'sidewall',
    damagedZoneLabelAr: 'الجدار الجانبي',
    severity: 'critical',
    notes: 'تمزق كامل بعد الكيلو 45',
  });
  assert.ok(summary.includes('إطار وجنط الشاحنة الثقيل'));
  assert.ok(summary.includes('WHL-315-80R22'));
  assert.ok(summary.includes('الجدار الجانبي'));
  assert.ok(summary.includes('طارئ'));
  assert.ok(summary.includes('تمزق كامل بعد الكيلو 45'));
});
