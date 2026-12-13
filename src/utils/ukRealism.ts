import {
  BusyRestaurantPin,
  CompletedTrip,
  Coordinates,
  EatsMerchantCategory,
  EventPhase,
  EventSportType,
  ExpenseEntry,
  PeakTimeSlotId,
  PeakTimeWindow,
  SurgeZone,
  UKLiveEvent,
  UKWeatherCondition,
} from '../types/driver';
import { haversineMiles } from './localDispatch';
import { clampMapCoords, mapToLatLng, projectLatLngToMap, UK_AIRPORT_MAP_PINS } from './ukGeo';

export type UKDemandLevel = 'Peak Rush' | 'Night Surge' | 'Steady' | 'Quiet';

export interface UKDemandContext {
  activeSlotId: PeakTimeSlotId;
  activeSlotLabel: 'Morning' | 'Afternoon' | 'Evening' | 'Late Night';
  periodLabel: string;
  demandLevel: UKDemandLevel;
  dispatchMinSec: number;
  dispatchMaxSec: number;
  surgeMultiplier: number;
  isPeakBoostHours: boolean;
}

export const UK_PEAK_TIME_WINDOWS: PeakTimeWindow[] = [
  {
    id: 'morning',
    label: 'Morning',
    windowLabel: '07:00 – 10:00',
    demandLevel: 'Peak Rush',
    surgeMultiplier: 1.35,
    estHourlyRange: '£32–£44/hr',
    ridesFocus: 'Commuters, rail stations & airport drop-offs',
    eatsFocus: 'Breakfast & coffee · Pret, Greggs, McDonald’s',
    isPeak: true,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    windowLabel: '12:00 – 16:30',
    demandLevel: 'Steady',
    surgeMultiplier: 1.2,
    estHourlyRange: '£26–£35/hr',
    ridesFocus: 'Lunch errands, retail hubs & school/hospital runs',
    eatsFocus: 'Lunch rush · Nando’s, Wagamama, Itsu & Tesco',
    isPeak: false,
  },
  {
    id: 'evening',
    label: 'Evening',
    windowLabel: '16:30 – 21:00',
    demandLevel: 'Peak Rush',
    surgeMultiplier: 1.5,
    estHourlyRange: '£38–£52/hr',
    ridesFocus: 'After-work rush, Boost+ zones & dining districts',
    eatsFocus: 'Dinner peak · Dishoom, Five Guys & PizzaExpress',
    isPeak: true,
  },
  {
    id: 'late_night',
    label: 'Late Night',
    windowLabel: '22:00 – 03:30',
    demandLevel: 'Night Surge',
    surgeMultiplier: 1.6,
    estHourlyRange: '£36–£54/hr',
    ridesFocus: 'Nightlife, gigs & weekend economy surge',
    eatsFocus: 'Late takeaways · McDonald’s 24h, KFC & Wingstop',
    isPeak: true,
  },
];

export interface UKWeatherInfo {
  condition: UKWeatherCondition;
  surgeAdd: number;
  dispatchBoostSec: number;
  advisory: string;
}

export function getUKWeatherInfo(condition: UKWeatherCondition): UKWeatherInfo {
  switch (condition) {
    case 'Heavy Rain':
      return {
        condition,
        surgeAdd: 0.25,
        dispatchBoostSec: 2,
        advisory: 'Heavy rain across UK · Wet-road surge (+0.25x) & shorter dispatches active',
      };
    case 'Light Drizzle':
      return {
        condition,
        surgeAdd: 0.12,
        dispatchBoostSec: 1,
        advisory: 'Light UK drizzle · +0.12x rain demand uplift active',
      };
    case 'Thames Fog':
      return {
        condition,
        surgeAdd: 0.15,
        dispatchBoostSec: 1,
        advisory: 'Low-visibility mist · +0.15x demand boost & extra braking distance',
      };
    default:
      return {
        condition: 'Clear',
        surgeAdd: 0,
        dispatchBoostSec: 0,
        advisory: 'Clear dry UK road conditions',
      };
  }
}

export function computeUberProTier(
  proPoints: number,
  acceptanceRate: number,
  cancellationRate: number
): 'Diamond' | 'Platinum' | 'Gold' {
  if (proPoints >= 600 && acceptanceRate >= 85 && cancellationRate <= 4) {
    return 'Diamond';
  }
  if (proPoints >= 300 && acceptanceRate >= 80 && cancellationRate <= 6) {
    return 'Platinum';
  }
  return 'Gold';
}

export function getUKDemandContext(
  now: Date = new Date(),
  weather: UKWeatherCondition = 'Clear',
  overrideSlot: PeakTimeSlotId | 'auto' = 'auto'
): UKDemandContext {
  const hour = now.getHours();
  const minute = now.getMinutes();
  const timeFloat = hour + minute / 60;
  const isWeekend = now.getDay() === 5 || now.getDay() === 6;
  const weatherInfo = getUKWeatherInfo(weather);

  let activeSlotId: PeakTimeSlotId;
  if (overrideSlot !== 'auto') {
    activeSlotId = overrideSlot;
  } else if (timeFloat >= 4.0 && timeFloat < 12.0) {
    activeSlotId = 'morning';
  } else if (timeFloat >= 12.0 && timeFloat < 16.5) {
    activeSlotId = 'afternoon';
  } else if (timeFloat >= 16.5 && timeFloat < 21.5) {
    activeSlotId = 'evening';
  } else {
    activeSlotId = 'late_night';
  }

  let base: UKDemandContext;
  if (activeSlotId === 'morning') {
    const isMorningRush = overrideSlot === 'morning' || (timeFloat >= 6.5 && timeFloat < 10.25);
    base = {
      activeSlotId: 'morning',
      activeSlotLabel: 'Morning',
      periodLabel: isMorningRush ? 'Morning Commute Rush' : 'Mid-Morning Steady',
      demandLevel: isMorningRush ? 'Peak Rush' : 'Steady',
      dispatchMinSec: isMorningRush ? 5 : 8,
      dispatchMaxSec: isMorningRush ? 13 : 19,
      surgeMultiplier: isMorningRush ? 1.35 : 1.12,
      isPeakBoostHours: isMorningRush,
    };
  } else if (activeSlotId === 'afternoon') {
    const isLunchRush = overrideSlot === 'afternoon' || (timeFloat >= 12.0 && timeFloat < 14.5);
    base = {
      activeSlotId: 'afternoon',
      activeSlotLabel: 'Afternoon',
      periodLabel: isLunchRush ? 'Afternoon Lunch & Retail Peak' : 'Afternoon City Flow',
      demandLevel: isLunchRush ? 'Steady' : 'Steady',
      dispatchMinSec: isLunchRush ? 6 : 7,
      dispatchMaxSec: isLunchRush ? 15 : 18,
      surgeMultiplier: isLunchRush ? 1.2 : 1.12,
      isPeakBoostHours: false,
    };
  } else if (activeSlotId === 'evening') {
    base = {
      activeSlotId: 'evening',
      activeSlotLabel: 'Evening',
      periodLabel: 'Evening Peak & Boost+',
      demandLevel: 'Peak Rush',
      dispatchMinSec: 5,
      dispatchMaxSec: 12,
      surgeMultiplier: 1.5,
      isPeakBoostHours: true,
    };
  } else {
    base = {
      activeSlotId: 'late_night',
      activeSlotLabel: 'Late Night',
      periodLabel: isWeekend ? 'Weekend Night Economy' : 'Late Night Demand',
      demandLevel: 'Night Surge',
      dispatchMinSec: 5,
      dispatchMaxSec: 14,
      surgeMultiplier: isWeekend ? 1.65 : 1.5,
      isPeakBoostHours: true,
    };
  }

  return {
    ...base,
    dispatchMinSec: Math.max(4, base.dispatchMinSec - weatherInfo.dispatchBoostSec),
    dispatchMaxSec: Math.max(8, base.dispatchMaxSec - weatherInfo.dispatchBoostSec),
    surgeMultiplier: Number((base.surgeMultiplier + weatherInfo.surgeAdd).toFixed(2)),
  };
}

const EATS_RESTAURANTS_BY_SLOT: Record<
  PeakTimeSlotId,
  Array<{
    name: string;
    category: EatsMerchantCategory;
    busyTier: 'hot' | 'busy';
    estOrdersPerHr: number;
    avgPayoutGbp: number;
    prepWaitMin: number;
    peakNote: string;
  }>
> = {
  morning: [
    { name: 'Pret A Manger', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 16, avgPayoutGbp: 3.9, prepWaitMin: 2, peakNote: 'Morning coffee & pastry rush' },
    { name: 'Greggs', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 19, avgPayoutGbp: 3.4, prepWaitMin: 2, peakNote: 'Breakfast baps & hot drinks' },
    { name: "McDonald's", category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 21, avgPayoutGbp: 3.7, prepWaitMin: 3, peakNote: 'Breakfast McMuffin surge' },
    { name: 'Leon', category: 'restaurant', busyTier: 'busy', estOrdersPerHr: 11, avgPayoutGbp: 4.3, prepWaitMin: 3, peakNote: 'Commuter office orders' },
    { name: 'Tesco Express', category: 'grocery', busyTier: 'busy', estOrdersPerHr: 10, avgPayoutGbp: 4.8, prepWaitMin: 4, peakNote: 'Morning grocery top-ups' },
    { name: 'Boots Pharmacy', category: 'pharmacy', busyTier: 'busy', estOrdersPerHr: 8, avgPayoutGbp: 5.2, prepWaitMin: 3, peakNote: 'Rapid health & essentials' },
  ],
  afternoon: [
    { name: "Nando's", category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 15, avgPayoutGbp: 4.6, prepWaitMin: 4, peakNote: 'Afternoon lunch & peri-peri orders' },
    { name: 'Wagamama', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 14, avgPayoutGbp: 5.1, prepWaitMin: 4, peakNote: 'Busy kitchen hatch · Doubles likely' },
    { name: 'Itsu', category: 'restaurant', busyTier: 'busy', estOrdersPerHr: 12, avgPayoutGbp: 3.9, prepWaitMin: 2, peakNote: 'Quick lunch bag collection' },
    { name: 'Tortilla', category: 'restaurant', busyTier: 'busy', estOrdersPerHr: 11, avgPayoutGbp: 4.1, prepWaitMin: 2, peakNote: 'High street burrito rush' },
    { name: "Sainsbury's Local", category: 'grocery', busyTier: 'busy', estOrdersPerHr: 9, avgPayoutGbp: 4.7, prepWaitMin: 3, peakNote: 'Afternoon snack & grocery drops' },
    { name: 'Five Guys', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 13, avgPayoutGbp: 4.9, prepWaitMin: 5, peakNote: 'Fresh fries cooked on arrival' },
  ],
  evening: [
    { name: 'Dishoom', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 18, avgPayoutGbp: 6.4, prepWaitMin: 4, peakNote: 'Evening dinner hotspot · Occasional high tips' },
    { name: 'Wingstop UK', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 20, avgPayoutGbp: 5.5, prepWaitMin: 4, peakNote: 'Peak dinner orders · Stacked drops' },
    { name: 'Five Guys', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 17, avgPayoutGbp: 5.2, prepWaitMin: 5, peakNote: 'Steady double-order queue' },
    { name: "Nando's", category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 19, avgPayoutGbp: 4.9, prepWaitMin: 4, peakNote: 'Hot shelf full · Minimal wait' },
    { name: 'PizzaExpress', category: 'restaurant', busyTier: 'busy', estOrdersPerHr: 12, avgPayoutGbp: 5.4, prepWaitMin: 5, peakNote: 'Family dinner deliveries' },
    { name: 'Co-op Food', category: 'grocery', busyTier: 'busy', estOrdersPerHr: 11, avgPayoutGbp: 4.5, prepWaitMin: 3, peakNote: 'Evening meal-deal baskets' },
  ],
  late_night: [
    { name: "McDonald's", category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 24, avgPayoutGbp: 4.8, prepWaitMin: 4, peakNote: 'Late-night delivery bay #1 surging' },
    { name: 'KFC', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 18, avgPayoutGbp: 4.6, prepWaitMin: 4, peakNote: 'High-demand late bucket orders' },
    { name: 'Wingstop UK', category: 'restaurant', busyTier: 'hot', estOrdersPerHr: 16, avgPayoutGbp: 5.8, prepWaitMin: 5, peakNote: 'Late-night boost active' },
    { name: 'Franco Manca', category: 'restaurant', busyTier: 'busy', estOrdersPerHr: 11, avgPayoutGbp: 5.3, prepWaitMin: 4, peakNote: 'Late sourdough pizza runs' },
    { name: 'Asda Express', category: 'grocery', busyTier: 'busy', estOrdersPerHr: 10, avgPayoutGbp: 4.7, prepWaitMin: 3, peakNote: '24h forecourt night snacks' },
    { name: 'Morrisons Daily', category: 'grocery', busyTier: 'busy', estOrdersPerHr: 9, avgPayoutGbp: 4.4, prepWaitMin: 3, peakNote: 'Late essentials & chilled bags' },
  ],
};

export function getBusyEatsRestaurantsNear(
  driverCoords: Coordinates,
  slotId: PeakTimeSlotId,
  cityName: string
): BusyRestaurantPin[] {
  const ll = mapToLatLng(driverCoords);
  // Quantize anchor so pins stay fixed on local streets while cruising small distances
  const anchorLat = Math.round(ll.lat * 110) / 110;
  const anchorLng = Math.round(ll.lng * 80) / 80;
  const cosLat = Math.max(0.2, Math.cos((anchorLat * Math.PI) / 180));
  const catalog = EATS_RESTAURANTS_BY_SLOT[slotId] ?? EATS_RESTAURANTS_BY_SLOT.evening;
  const offsets: Array<{ miles: number; deg: number }> = [
    { miles: 0.38, deg: 35 },
    { miles: 0.62, deg: 145 },
    { miles: 0.54, deg: 240 },
    { miles: 0.85, deg: 310 },
    { miles: 1.15, deg: 85 },
    { miles: 1.32, deg: 195 },
  ];

  return catalog.map((item, idx) => {
    const off = offsets[idx % offsets.length];
    const rad = (off.deg * Math.PI) / 180;
    const lat = anchorLat + (off.miles * Math.cos(rad)) / 69.0;
    const lng = anchorLng + (off.miles * Math.sin(rad)) / (69.0 * cosLat);
    return {
      id: `eats-hotspot-${slotId}-${idx}-${cityName.toLowerCase().replace(/\s+/g, '-')}`,
      name: item.name,
      category: item.category,
      coords: clampMapCoords(projectLatLngToMap(lat, lng)),
      busyTier: item.busyTier,
      estOrdersPerHr: item.estOrdersPerHr,
      avgPayoutGbp: item.avgPayoutGbp,
      prepWaitMin: item.prepWaitMin,
      peakNote: `${cityName} · ${item.peakNote}`,
    };
  });
}

export interface UKZoneSurchargeResult {
  surchargeLabel?: string;
  surchargeAmount?: number;
  appliedLondonCC: boolean;
  isAirportZone: boolean;
  airportCode?: string;
  ulezStatus?: string;
  zoneExpenseCategory?: 'congestion' | 'toll';
  zoneExpenseLabel?: string;
  zoneExpenseAmount?: number;
}

export interface UKTaxiMeterRates {
  tariffLabel: 'Tariff 1 · Day' | 'Tariff 2 · Night & Weekend';
  flagFall: number;
  ratePerMile: number;
  waitPerMin: number;
}

export function getUKTaxiMeterRates(
  serviceName: string,
  now: Date = new Date()
): UKTaxiMeterRates {
  const hour = now.getHours();
  const day = now.getDay();
  const isNightOrWeekend = hour >= 22 || hour < 6 || day === 0 || day === 6;
  const premiumBoost =
    serviceName === 'UberXL' ? 1.25 : serviceName === 'Comfort' ? 1.12 : 1.0;

  return {
    tariffLabel: isNightOrWeekend ? 'Tariff 2 · Night & Weekend' : 'Tariff 1 · Day',
    flagFall: Number(((isNightOrWeekend ? 3.4 : 2.8) * premiumBoost).toFixed(2)),
    ratePerMile: Number(((isNightOrWeekend ? 2.15 : 1.75) * premiumBoost).toFixed(2)),
    waitPerMin: isNightOrWeekend ? 0.35 : 0.25,
  };
}

export function detectUKZoneSurcharge(
  pickupCoords: Coordinates,
  dropoffCoords: Coordinates,
  ccAlreadyPaidToday: boolean,
  isEV = false
): UKZoneSurchargeResult {
  const pickupLL = mapToLatLng(pickupCoords);
  const dropoffLL = mapToLatLng(dropoffCoords);
  const inGreaterLondon =
    haversineMiles(pickupLL.lat, pickupLL.lng, 51.5074, -0.1278) <= 13.5 ||
    haversineMiles(dropoffLL.lat, dropoffLL.lng, 51.5074, -0.1278) <= 13.5;
  const ulezStatus = inGreaterLondon
    ? isEV
      ? 'London ULEZ Exempt (Zero-Emission EV)'
      : 'London ULEZ Compliant (Euro 6 Hybrid)'
    : undefined;

  // Check Stansted (STN) & Luton (LTN) Airports
  const pStn = haversineMiles(pickupLL.lat, pickupLL.lng, 51.886, 0.2389);
  const dStn = haversineMiles(dropoffLL.lat, dropoffLL.lng, 51.886, 0.2389);
  if (pStn <= 2.4 || dStn <= 2.4) {
    return {
      surchargeLabel: 'Stansted (STN) Express Drop-off Fee',
      surchargeAmount: 7.0,
      appliedLondonCC: false,
      isAirportZone: true,
      airportCode: 'STN',
      ulezStatus,
    };
  }
  const pLtn = haversineMiles(pickupLL.lat, pickupLL.lng, 51.8763, -0.3717);
  const dLtn = haversineMiles(dropoffLL.lat, dropoffLL.lng, 51.8763, -0.3717);
  if (pLtn <= 2.4 || dLtn <= 2.4) {
    return {
      surchargeLabel: 'Luton (LTN) Priority Set-Down Fee',
      surchargeAmount: 5.0,
      appliedLondonCC: false,
      isAirportZone: true,
      airportCode: 'LTN',
      ulezStatus,
    };
  }

  // Check UK Airports
  for (const ap of UK_AIRPORT_MAP_PINS) {
    const apLL = mapToLatLng(ap.coords);
    const pDist = haversineMiles(pickupLL.lat, pickupLL.lng, apLL.lat, apLL.lng);
    const dDist = haversineMiles(dropoffLL.lat, dropoffLL.lng, apLL.lat, apLL.lng);
    if (pDist <= 2.2 || dDist <= 2.2) {
      const fee =
        ap.code === 'LGW'
          ? 6.0
          : ap.code === 'MAN'
          ? 4.5
          : 5.0;
      return {
        surchargeLabel: `${ap.name} Airport Terminal Fee`,
        surchargeAmount: fee,
        appliedLondonCC: false,
        isAirportZone: true,
        airportCode: ap.code,
        ulezStatus,
      };
    }
  }

  // Dartford Crossing (M25 / A282 Dart Charge) east of Greater London
  const pDart = haversineMiles(pickupLL.lat, pickupLL.lng, 51.465, 0.258);
  const dDart = haversineMiles(dropoffLL.lat, dropoffLL.lng, 51.465, 0.258);
  const crossesEastThames =
    (pickupLL.lng >= 0.08 || dropoffLL.lng >= 0.08) &&
    ((pickupLL.lat >= 51.472 && dropoffLL.lat <= 51.456) ||
      (dropoffLL.lat >= 51.472 && pickupLL.lat <= 51.456));
  if (pDart <= 3.2 || dDart <= 3.2 || crossesEastThames) {
    return {
      surchargeLabel: 'Dartford Crossing (Dart Charge)',
      surchargeAmount: 2.5,
      appliedLondonCC: false,
      isAirportZone: false,
      zoneExpenseCategory: 'toll',
      zoneExpenseLabel: 'Dartford Crossing (M25 A282) Toll',
      zoneExpenseAmount: 2.5,
    };
  }

  // Regional Clean Air Zones (Birmingham £8 / Bristol £9) when driving non-EV
  if (!isEV) {
    const pBham = haversineMiles(pickupLL.lat, pickupLL.lng, 52.481, -1.896);
    const dBham = haversineMiles(dropoffLL.lat, dropoffLL.lng, 52.481, -1.896);
    if (pBham <= 2.0 || dBham <= 2.0) {
      return {
        surchargeLabel: 'Birmingham Clean Air Zone (CAZ)',
        surchargeAmount: 8.0,
        appliedLondonCC: false,
        isAirportZone: false,
        zoneExpenseCategory: 'congestion',
        zoneExpenseLabel: 'Birmingham CAZ Class D Charge',
        zoneExpenseAmount: 8.0,
      };
    }
    const pBris = haversineMiles(pickupLL.lat, pickupLL.lng, 51.453, -2.592);
    const dBris = haversineMiles(dropoffLL.lat, dropoffLL.lng, 51.453, -2.592);
    if (pBris <= 2.0 || dBris <= 2.0) {
      return {
        surchargeLabel: 'Bristol Clean Air Zone (CAZ)',
        surchargeAmount: 9.0,
        appliedLondonCC: false,
        isAirportZone: false,
        zoneExpenseCategory: 'congestion',
        zoneExpenseLabel: 'Bristol CAZ Charge',
        zoneExpenseAmount: 9.0,
      };
    }
  }

  // Central London Congestion Charge ring (~1.85 mi from Charing Cross)
  const ccCenterLat = 51.509;
  const ccCenterLng = -0.128;
  const pCcDist = haversineMiles(pickupLL.lat, pickupLL.lng, ccCenterLat, ccCenterLng);
  const dCcDist = haversineMiles(dropoffLL.lat, dropoffLL.lng, ccCenterLat, ccCenterLng);
  if (pCcDist <= 1.85 || dCcDist <= 1.85) {
    if (!ccAlreadyPaidToday) {
      return {
        surchargeLabel: 'Central London CC Zone',
        surchargeAmount: 15.0,
        appliedLondonCC: true,
        isAirportZone: false,
        ulezStatus,
      };
    }
    return {
      surchargeLabel: 'London CC Covered Today',
      surchargeAmount: 1.0,
      appliedLondonCC: false,
      isAirportZone: false,
      ulezStatus,
    };
  }

  return {
    appliedLondonCC: false,
    isAirportZone: false,
    ulezStatus,
  };
}

export interface NearbyAirportQueue {
  code: string;
  name: string;
  coords: Coordinates;
  distanceMiles: number;
}

export function getNearbyAirportQueuePin(driverCoords: Coordinates): NearbyAirportQueue | null {
  const driverLL = mapToLatLng(driverCoords);
  let best: NearbyAirportQueue | null = null;
  for (const ap of UK_AIRPORT_MAP_PINS) {
    const apLL = mapToLatLng(ap.coords);
    const dist = haversineMiles(driverLL.lat, driverLL.lng, apLL.lat, apLL.lng);
    if (dist <= 3.0 && (!best || dist < best.distanceMiles)) {
      best = {
        code: ap.code,
        name: ap.name,
        coords: ap.coords,
        distanceMiles: Number(dist.toFixed(1)),
      };
    }
  }
  return best;
}

export function getStickySurgeAtCoords(
  driverCoords: Coordinates,
  surgeZones: SurgeZone[]
): { zoneLabel: string; bonusAmount: number } | null {
  let best: { zoneLabel: string; bonusAmount: number } | null = null;
  for (const zone of surgeZones) {
    if (zone.kind !== 'surge' && zone.kind !== 'event') continue;
    const distPx = Math.hypot(zone.coords.x - driverCoords.x, zone.coords.y - driverCoords.y);
    if (distPx <= Math.max(18, zone.radius * 0.85)) {
      const numeric =
        zone.kind === 'event' && typeof zone.eventSurgeGbp === 'number'
          ? zone.eventSurgeGbp
          : parseFloat(zone.label.replace(/[^0-9.]/g, ''));
      if (Number.isFinite(numeric) && numeric > 0) {
        if (!best || numeric > best.bonusAmount) {
          best = {
            zoneLabel: zone.label,
            bonusAmount: Number(numeric.toFixed(2)),
          };
        }
      }
    }
  }
  return best;
}

interface UKEventVenueTemplate {
  id: string;
  sport: EventSportType;
  title: string;
  venue: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  attendance: number;
  phase: EventPhase;
  timeLabel: string;
  kickoutMinutes: number;
  surgeMinGbp: number;
  surgeMaxGbp: number;
  surgeBonusGbp: number;
  surgeMultiplier: number;
  pickupZoneHint: string;
  reserveCount: number;
}

const UK_EVENT_VENUES: UKEventVenueTemplate[] = [
  {
    id: 'evt-emirates',
    sport: 'football',
    title: 'Premier League · Arsenal vs Chelsea',
    venue: 'Emirates Stadium',
    city: 'London',
    area: 'Holloway N7',
    lat: 51.5549,
    lng: -0.1084,
    attendance: 60700,
    phase: 'full_time_surge',
    timeLabel: 'Full-time kick-out · Next 12 min',
    kickoutMinutes: 12,
    surgeMinGbp: 10,
    surgeMaxGbp: 18,
    surgeBonusGbp: 14.0,
    surgeMultiplier: 1.9,
    pickupZoneHint: 'Matchday Zone B · Holloway Rd',
    reserveCount: 4,
  },
  {
    id: 'evt-lords',
    sport: 'cricket',
    title: 'The Hundred · London Spirit vs Oval Invincibles',
    venue: "Lord's Cricket Ground",
    city: 'London',
    area: "St John's Wood NW8",
    lat: 51.5294,
    lng: -0.1727,
    attendance: 31100,
    phase: 'live',
    timeLabel: 'Final overs · Stumps in 25 min',
    kickoutMinutes: 25,
    surgeMinGbp: 8,
    surgeMaxGbp: 14,
    surgeBonusGbp: 11.0,
    surgeMultiplier: 1.65,
    pickupZoneHint: 'North Gate PHV Bay · Wellington Rd',
    reserveCount: 3,
  },
  {
    id: 'evt-oval',
    sport: 'cricket',
    title: 'T20 Blast · Surrey vs Middlesex',
    venue: 'The Kia Oval',
    city: 'London',
    area: 'Kennington SE11',
    lat: 51.4837,
    lng: -0.1149,
    attendance: 27500,
    phase: 'pre_match',
    timeLabel: 'First ball in 40 min · Arrivals wave',
    kickoutMinutes: 40,
    surgeMinGbp: 7,
    surgeMaxGbp: 12,
    surgeBonusGbp: 9.0,
    surgeMultiplier: 1.5,
    pickupZoneHint: 'Harleyford St Pavilion Drop-off',
    reserveCount: 3,
  },
  {
    id: 'evt-wembley',
    sport: 'football',
    title: 'Cup Semi-Final · England Matchday',
    venue: 'Wembley Stadium',
    city: 'London',
    area: 'Wembley Park HA9',
    lat: 51.556,
    lng: -0.2795,
    attendance: 90000,
    phase: 'full_time_surge',
    timeLabel: 'Full-time surge · 90k dispersal',
    kickoutMinutes: 8,
    surgeMinGbp: 14,
    surgeMaxGbp: 24,
    surgeBonusGbp: 18.0,
    surgeMultiplier: 2.2,
    pickupZoneHint: 'Uber Red Zone · Pink Parking Deck',
    reserveCount: 4,
  },
  {
    id: 'evt-twickenham',
    sport: 'rugby',
    title: 'Six Nations · England vs Ireland',
    venue: 'Allianz Stadium Twickenham',
    city: 'London',
    area: 'Twickenham TW2',
    lat: 51.456,
    lng: -0.3415,
    attendance: 82000,
    phase: 'live',
    timeLabel: 'Second half · Full-time in 30 min',
    kickoutMinutes: 30,
    surgeMinGbp: 11,
    surgeMaxGbp: 19,
    surgeBonusGbp: 14.5,
    surgeMultiplier: 1.95,
    pickupZoneHint: 'Rugby Rd South Stand Rank',
    reserveCount: 3,
  },
  {
    id: 'evt-o2',
    sport: 'boxing',
    title: 'Championship Boxing · Main Event Fight Night',
    venue: 'The O2 Arena',
    city: 'London',
    area: 'Greenwich Peninsula SE10',
    lat: 51.503,
    lng: 0.0032,
    attendance: 20000,
    phase: 'full_time_surge',
    timeLabel: 'Final bell · Encore kick-out',
    kickoutMinutes: 10,
    surgeMinGbp: 11,
    surgeMaxGbp: 18,
    surgeBonusGbp: 15.0,
    surgeMultiplier: 1.9,
    pickupZoneHint: 'Uber Pick-up Zone · Car Park 1',
    reserveCount: 3,
  },
  {
    id: 'evt-wimbledon',
    sport: 'tennis',
    title: 'Centre Court · Evening Show Session',
    venue: 'All England Club Wimbledon',
    city: 'London',
    area: 'Wimbledon SW19',
    lat: 51.4343,
    lng: -0.2145,
    attendance: 15000,
    phase: 'pre_match',
    timeLabel: 'Evening gates closing in 35 min',
    kickoutMinutes: 35,
    surgeMinGbp: 9,
    surgeMaxGbp: 16,
    surgeBonusGbp: 12.0,
    surgeMultiplier: 1.75,
    pickupZoneHint: 'Church Rd Official PHV Zone',
    reserveCount: 3,
  },
  {
    id: 'evt-old-trafford',
    sport: 'football',
    title: 'Premier League · Man Utd vs Liverpool',
    venue: 'Old Trafford',
    city: 'Manchester',
    area: 'Trafford Park M16',
    lat: 53.4631,
    lng: -2.2913,
    attendance: 74300,
    phase: 'full_time_surge',
    timeLabel: 'Full-time kick-out · Next 14 min',
    kickoutMinutes: 14,
    surgeMinGbp: 11,
    surgeMaxGbp: 19,
    surgeBonusGbp: 15.0,
    surgeMultiplier: 2.0,
    pickupZoneHint: 'Wharfside Way Matchday Bay',
    reserveCount: 4,
  },
  {
    id: 'evt-ot-cricket',
    sport: 'cricket',
    title: 'Test Match · England vs Australia',
    venue: 'Emirates Old Trafford Cricket',
    city: 'Manchester',
    area: 'Stretford M16',
    lat: 53.4563,
    lng: -2.2869,
    attendance: 26000,
    phase: 'live',
    timeLabel: 'Evening session · Stumps in 28 min',
    kickoutMinutes: 28,
    surgeMinGbp: 8,
    surgeMaxGbp: 14,
    surgeBonusGbp: 10.5,
    surgeMultiplier: 1.65,
    pickupZoneHint: 'Talbot Rd Brian Statham Gate',
    reserveCount: 3,
  },
  {
    id: 'evt-cooplive',
    sport: 'concert',
    title: 'Arena World Tour · Sold-Out Concert',
    venue: 'Co-op Live Arena',
    city: 'Manchester',
    area: 'Etihad Campus M11',
    lat: 53.486,
    lng: -2.1992,
    attendance: 23500,
    phase: 'full_time_surge',
    timeLabel: 'Encore finishing · Next 15 min',
    kickoutMinutes: 15,
    surgeMinGbp: 10,
    surgeMaxGbp: 17,
    surgeBonusGbp: 13.5,
    surgeMultiplier: 1.85,
    pickupZoneHint: 'Alan Turing Way Green Zone',
    reserveCount: 3,
  },
  {
    id: 'evt-edgbaston',
    sport: 'cricket',
    title: 'Vitality Blast Finals Day · Cricket',
    venue: 'Edgbaston Stadium',
    city: 'Birmingham',
    area: 'Edgbaston B5',
    lat: 52.4558,
    lng: -1.9026,
    attendance: 25000,
    phase: 'full_time_surge',
    timeLabel: 'Final presentation · Dispersal active',
    kickoutMinutes: 10,
    surgeMinGbp: 9,
    surgeMaxGbp: 15,
    surgeBonusGbp: 12.0,
    surgeMultiplier: 1.75,
    pickupZoneHint: 'Pershore Rd Main Gate PHV Zone',
    reserveCount: 3,
  },
  {
    id: 'evt-villa-park',
    sport: 'football',
    title: 'Premier League · Aston Villa vs Newcastle',
    venue: 'Villa Park',
    city: 'Birmingham',
    area: 'Aston B6',
    lat: 52.5092,
    lng: -1.8848,
    attendance: 42600,
    phase: 'live',
    timeLabel: '80th minute · Kick-out in 18 min',
    kickoutMinutes: 18,
    surgeMinGbp: 9,
    surgeMaxGbp: 16,
    surgeBonusGbp: 12.5,
    surgeMultiplier: 1.8,
    pickupZoneHint: 'Trinity Rd Coach & Uber Bay',
    reserveCount: 3,
  },
  {
    id: 'evt-anfield',
    sport: 'football',
    title: 'Champions Night · Anfield Fixture',
    venue: 'Anfield Stadium',
    city: 'Liverpool',
    area: 'Anfield L4',
    lat: 53.4308,
    lng: -2.9608,
    attendance: 61200,
    phase: 'full_time_surge',
    timeLabel: 'Full-time surge · Next 12 min',
    kickoutMinutes: 12,
    surgeMinGbp: 10,
    surgeMaxGbp: 18,
    surgeBonusGbp: 14.0,
    surgeMultiplier: 1.9,
    pickupZoneHint: 'Uttings Ave Matchday Pickup',
    reserveCount: 3,
  },
  {
    id: 'evt-headingley',
    sport: 'cricket',
    title: 'ODI Series · Yorkshire vs India A',
    venue: 'Headingley Cricket Ground',
    city: 'Leeds',
    area: 'Headingley LS6',
    lat: 53.8177,
    lng: -1.5822,
    attendance: 18350,
    phase: 'live',
    timeLabel: 'Death overs · Finish in 22 min',
    kickoutMinutes: 22,
    surgeMinGbp: 7,
    surgeMaxGbp: 13,
    surgeBonusGbp: 9.5,
    surgeMultiplier: 1.6,
    pickupZoneHint: 'St Michael’s Ln Gate B',
    reserveCount: 3,
  },
  {
    id: 'evt-elland-road',
    sport: 'football',
    title: 'Matchday · Leeds United Under the Lights',
    venue: 'Elland Road',
    city: 'Leeds',
    area: 'Beeston LS11',
    lat: 53.7778,
    lng: -1.5721,
    attendance: 37600,
    phase: 'full_time_surge',
    timeLabel: 'Full-time kick-out · Next 15 min',
    kickoutMinutes: 15,
    surgeMinGbp: 8,
    surgeMaxGbp: 15,
    surgeBonusGbp: 11.5,
    surgeMultiplier: 1.75,
    pickupZoneHint: 'Lowfields Rd Designated Bay',
    reserveCount: 3,
  },
  {
    id: 'evt-trent-bridge',
    sport: 'cricket',
    title: 'County T20 · Notts Outlaws vs Bears',
    venue: 'Trent Bridge',
    city: 'Nottingham',
    area: 'West Bridgford NG2',
    lat: 52.9369,
    lng: -1.1322,
    attendance: 17500,
    phase: 'live',
    timeLabel: 'Final 5 overs · Stumps in 20 min',
    kickoutMinutes: 20,
    surgeMinGbp: 7,
    surgeMaxGbp: 12,
    surgeBonusGbp: 9.0,
    surgeMultiplier: 1.55,
    pickupZoneHint: 'Bridgford Rd Radcliffe Gate',
    reserveCount: 3,
  },
  {
    id: 'evt-principality',
    sport: 'rugby',
    title: 'Autumn Nations · Wales vs South Africa',
    venue: 'Principality Stadium',
    city: 'Cardiff',
    area: 'City Centre CF10',
    lat: 51.4782,
    lng: -3.1826,
    attendance: 73900,
    phase: 'full_time_surge',
    timeLabel: 'Full-time kick-out · Road closures active',
    kickoutMinutes: 10,
    surgeMinGbp: 10,
    surgeMaxGbp: 17,
    surgeBonusGbp: 13.5,
    surgeMultiplier: 1.85,
    pickupZoneHint: 'Central Square South Taxi Bay',
    reserveCount: 3,
  },
  {
    id: 'evt-murrayfield',
    sport: 'rugby',
    title: 'International Rugby · Scotland Home Test',
    venue: 'Scottish Gas Murrayfield',
    city: 'Edinburgh',
    area: 'Roseburn EH12',
    lat: 55.9422,
    lng: -3.2409,
    attendance: 67100,
    phase: 'live',
    timeLabel: 'Second half · Finish in 26 min',
    kickoutMinutes: 26,
    surgeMinGbp: 9,
    surgeMaxGbp: 16,
    surgeBonusGbp: 12.5,
    surgeMultiplier: 1.8,
    pickupZoneHint: 'Corstorphine Rd West Bay',
    reserveCount: 3,
  },
  {
    id: 'evt-ovo-hydro',
    sport: 'concert',
    title: 'Live Arena Concert · Headliner Night',
    venue: 'OVO Hydro',
    city: 'Glasgow',
    area: 'Finnieston G3',
    lat: 55.8602,
    lng: -4.2854,
    attendance: 14300,
    phase: 'full_time_surge',
    timeLabel: 'Show ending · Next 14 min',
    kickoutMinutes: 14,
    surgeMinGbp: 8,
    surgeMaxGbp: 14,
    surgeBonusGbp: 11.0,
    surgeMultiplier: 1.65,
    pickupZoneHint: 'Stobcross Rd Pick-up Loop',
    reserveCount: 3,
  },
];

export function getEventSportLabel(sport: EventSportType): string {
  switch (sport) {
    case 'football':
      return 'Football';
    case 'cricket':
      return 'Cricket';
    case 'rugby':
      return 'Rugby';
    case 'concert':
      return 'Concert';
    case 'boxing':
      return 'Boxing';
    case 'tennis':
      return 'Tennis';
  }
}

export function getEventPhaseLabel(phase: EventPhase): string {
  switch (phase) {
    case 'full_time_surge':
      return 'Kick-out surge';
    case 'live':
      return 'Ending soon';
    case 'pre_match':
      return 'Pre-event rush';
  }
}

function offsetLatLngLocal(lat: number, lng: number, miles: number, bearingDeg: number) {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (miles * Math.cos(rad)) / 69.0;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = (miles * Math.sin(rad)) / (69.0 * cosLat);
  return { lat: lat + dLat, lng: lng + dLng };
}

export function createNearbyCustomEvent(
  sport: EventSportType,
  driverCoords: Coordinates,
  localCity: string,
  seed = Date.now()
): UKLiveEvent {
  const ll = mapToLatLng(driverCoords);
  const cleanCity = (localCity || 'Local').split(',')[0].trim();
  const bearingMap: Record<EventSportType, number> = {
    football: 42,
    cricket: 138,
    concert: 225,
    boxing: 305,
    rugby: 88,
    tennis: 192,
  };
  const distMiles = Number((1.3 + ((seed % 7) * 0.22)).toFixed(1));
  const pos = offsetLatLngLocal(ll.lat, ll.lng, distMiles, (bearingMap[sport] + (seed % 35)) % 360);

  const presets: Record<
    EventSportType,
    { title: string; venue: string; attendance: number; surgeBonusGbp: number; mult: number; bay: string }
  > = {
    football: {
      title: `Matchday Fixture · ${cleanCity} FC Live`,
      venue: `${cleanCity} Stadium`,
      attendance: 38400,
      surgeBonusGbp: 14.0,
      mult: 1.9,
      bay: 'North Stand Matchday PHV Zone',
    },
    cricket: {
      title: `T20 Evening Match · ${cleanCity} Cricket`,
      venue: `${cleanCity} County Cricket Ground`,
      attendance: 21500,
      surgeBonusGbp: 11.5,
      mult: 1.7,
      bay: 'Pavilion Gate Uber Pick-up Bay',
    },
    rugby: {
      title: `Derby Match · ${cleanCity} Rugby`,
      venue: `${cleanCity} Rugby Ground`,
      attendance: 28900,
      surgeBonusGbp: 12.5,
      mult: 1.8,
      bay: 'West Terrace Express Rank',
    },
    concert: {
      title: `Sold-Out Arena Tour · ${cleanCity}`,
      venue: `${cleanCity} Live Arena`,
      attendance: 19200,
      surgeBonusGbp: 15.0,
      mult: 1.95,
      bay: 'Arena Plaza Zone A',
    },
    boxing: {
      title: `Title Fight Night · ${cleanCity} Boxing`,
      venue: `${cleanCity} Fight Arena`,
      attendance: 16400,
      surgeBonusGbp: 16.0,
      mult: 2.0,
      bay: 'Main Concourse Pick-up Loop',
    },
    tennis: {
      title: `Championship Evening Session`,
      venue: `${cleanCity} Tennis Centre`,
      attendance: 12800,
      surgeBonusGbp: 10.5,
      mult: 1.65,
      bay: 'South Court Official Drop-off',
    },
  };

  const p = presets[sport];
  return {
    id: `evt-live-${sport}-${seed}`,
    sport,
    title: p.title,
    venue: p.venue,
    city: cleanCity,
    area: `${cleanCity} Event Zone`,
    coords: clampMapCoords(projectLatLngToMap(pos.lat, pos.lng)),
    attendance: p.attendance,
    phase: 'full_time_surge',
    timeLabel: 'Full-time surge active now',
    kickoutMinutes: 10,
    surgeMinGbp: Math.max(6, p.surgeBonusGbp - 3),
    surgeMaxGbp: p.surgeBonusGbp + 5,
    surgeBonusGbp: p.surgeBonusGbp,
    surgeMultiplier: p.mult,
    pickupZoneHint: p.bay,
    reserveCount: 3,
    distanceMiles: distMiles,
    isCustom: true,
  };
}

export function getLiveUKEventsNear(
  driverCoords: Coordinates,
  localCity: string,
  customEvents: UKLiveEvent[] = []
): UKLiveEvent[] {
  const ll = mapToLatLng(driverCoords);
  const cleanCity = (localCity || 'London').split(',')[0].trim();

  const mappedCurated: UKLiveEvent[] = UK_EVENT_VENUES.map((v) => {
    const dist = Number(haversineMiles(ll.lat, ll.lng, v.lat, v.lng).toFixed(1));
    return {
      id: v.id,
      sport: v.sport,
      title: v.title,
      venue: v.venue,
      city: v.city,
      area: v.area,
      coords: clampMapCoords(projectLatLngToMap(v.lat, v.lng)),
      attendance: v.attendance,
      phase: v.phase,
      timeLabel: v.timeLabel,
      kickoutMinutes: v.kickoutMinutes,
      surgeMinGbp: v.surgeMinGbp,
      surgeMaxGbp: v.surgeMaxGbp,
      surgeBonusGbp: v.surgeBonusGbp,
      surgeMultiplier: v.surgeMultiplier,
      pickupZoneHint: v.pickupZoneHint,
      reserveCount: v.reserveCount,
      distanceMiles: dist,
    };
  }).sort((a, b) => (a.distanceMiles ?? 999) - (b.distanceMiles ?? 999));

  const mappedCustom = customEvents.map((ev) => {
    const evLL = mapToLatLng(ev.coords);
    return {
      ...ev,
      distanceMiles: Number(haversineMiles(ll.lat, ll.lng, evLL.lat, evLL.lng).toFixed(1)),
    };
  });

  // Ensure drivers outside major stadium cores still get realistic local football & cricket surges nearby
  const nearestCuratedDist = mappedCurated[0]?.distanceMiles ?? 999;
  const syntheticLocal: UKLiveEvent[] = [];
  if (nearestCuratedDist > 12) {
    const cityKey = cleanCity.toLowerCase().replace(/[^a-z0-9]/g, '') || 'local';
    if (!mappedCustom.some((e) => e.sport === 'football')) {
      const fb = createNearbyCustomEvent('football', driverCoords, cleanCity, 101);
      syntheticLocal.push({ ...fb, id: `evt-local-${cityKey}-football`, isCustom: false });
    }
    if (!mappedCustom.some((e) => e.sport === 'cricket')) {
      const cr = createNearbyCustomEvent('cricket', driverCoords, cleanCity, 202);
      syntheticLocal.push({
        ...cr,
        id: `evt-local-${cityKey}-cricket`,
        phase: 'live',
        timeLabel: 'Final overs · Stumps in 24 min',
        kickoutMinutes: 24,
        isCustom: false,
      });
    }
    if (!mappedCustom.some((e) => e.sport === 'concert')) {
      const cc = createNearbyCustomEvent('concert', driverCoords, cleanCity, 303);
      syntheticLocal.push({
        ...cc,
        id: `evt-local-${cityKey}-concert`,
        phase: 'pre_match',
        timeLabel: 'Doors closing in 35 min',
        kickoutMinutes: 35,
        isCustom: false,
      });
    }
  }

  return [...mappedCustom, ...syntheticLocal, ...mappedCurated];
}

export function buildEventSurgeZones(
  events: UKLiveEvent[],
  activeEventId: string | null
): SurgeZone[] {
  // Show active event + closest 10 events across the UK map so pins stay readable
  const selected: UKLiveEvent[] = [];
  const seen = new Set<string>();

  if (activeEventId) {
    const found = events.find((e) => e.id === activeEventId);
    if (found) {
      selected.push(found);
      seen.add(found.id);
    }
  }

  for (const ev of events) {
    if (seen.has(ev.id)) continue;
    if (selected.length >= 10) break;
    selected.push(ev);
    seen.add(ev.id);
  }

  return selected.map((ev) => ({
    id: `sz-${ev.id}`,
    label: `${getEventSportLabel(ev.sport)} +£${Math.round(ev.surgeBonusGbp)}`,
    kind: 'event',
    coords: ev.coords,
    intensity:
      ev.id === activeEventId || ev.phase === 'full_time_surge'
        ? 'high'
        : ev.phase === 'live'
        ? 'medium'
        : 'low',
    radius: ev.id === activeEventId ? 68 : ev.phase === 'full_time_surge' ? 56 : 44,
    eventId: ev.id,
    eventSport: ev.sport,
    eventSurgeGbp: ev.surgeBonusGbp,
    subtitle: `${ev.venue} · ${ev.timeLabel}`,
    isActiveEvent: ev.id === activeEventId,
  }));
}

export interface UKRapidCharger {
  id: string;
  network: string;
  name: string;
  powerKw: number;
  pricePerKwh: number;
  distanceMiles: number;
  estMinutes: number;
  estCostGbp: number;
  kwhAdded: number;
}

export function getNearbyUKChargers(
  driverCoords: Coordinates,
  currentBatteryPct: number
): UKRapidCharger[] {
  const missingPct = Math.max(10, 100 - currentBatteryPct);
  const kwhNeeded = Number(((missingPct / 100) * 68).toFixed(1));
  const cityHint = mapToLatLng(driverCoords).lat > 53 ? 'North' : 'City';

  const templates = [
    { id: 'chg-gridserve', network: 'Gridserve', name: `${cityHint} Electric Forecourt`, powerKw: 350, pricePerKwh: 0.79, distanceMiles: 1.4 },
    { id: 'chg-tesla', network: 'Tesla Supercharger', name: 'Open-to-All V4 Hub', powerKw: 250, pricePerKwh: 0.56, distanceMiles: 2.1 },
    { id: 'chg-bppulse', network: 'BP Pulse', name: 'High-Speed Taxi Bay', powerKw: 150, pricePerKwh: 0.75, distanceMiles: 0.8 },
    { id: 'chg-instavolt', network: 'InstaVolt', name: 'Retail Park Rapid Bay', powerKw: 160, pricePerKwh: 0.85, distanceMiles: 1.9 },
  ];

  return templates.map((t) => {
    const estCostGbp = Number((kwhNeeded * t.pricePerKwh).toFixed(2));
    const estMinutes = Math.max(8, Math.round((kwhNeeded / (t.powerKw * 0.48)) * 60));
    return {
      ...t,
      estCostGbp,
      estMinutes,
      kwhAdded: kwhNeeded,
    };
  });
}

export interface UKFuelStation {
  id: string;
  brand: string;
  name: string;
  fuelGrade: string;
  pricePerLitre: number;
  distanceMiles: number;
  litresNeeded: number;
  estCostGbp: number;
}

export function getUKFuelStations(
  driverCoords: Coordinates,
  currentRangePct: number
): UKFuelStation[] {
  const missingPct = Math.max(10, 100 - currentRangePct);
  const litresNeeded = Number(Math.max(8, (missingPct / 100) * 48).toFixed(1));
  const cityHint = mapToLatLng(driverCoords).lat > 53 ? 'North' : 'Greater London';

  const stations = [
    { id: 'fuel-shell', brand: 'Shell', name: `${cityHint} Express Forecourt`, fuelGrade: 'Unleaded E10', pricePerLitre: 1.46, distanceMiles: 0.7 },
    { id: 'fuel-bp', brand: 'BP', name: 'A40 Connect Service', fuelGrade: 'Ultimate E10', pricePerLitre: 1.49, distanceMiles: 1.2 },
    { id: 'fuel-tesco', brand: 'Tesco Extra', name: 'Superstore Petrol Bar', fuelGrade: 'Clubcard E10', pricePerLitre: 1.39, distanceMiles: 1.8 },
    { id: 'fuel-esso', brand: 'Esso', name: 'High Rd PHV Stop', fuelGrade: 'Synergy E10', pricePerLitre: 1.44, distanceMiles: 1.1 },
  ];

  return stations.map((s) => ({
    ...s,
    litresNeeded,
    estCostGbp: Number((litresNeeded * s.pricePerLitre).toFixed(2)),
  }));
}

export interface AirportTerminalBayInfo {
  airportCode: string;
  bayLocation: string;
  anprCode: string;
  passWindow: string;
  plate: string;
}

export function getAirportTerminalBay(
  pickupAreaOrAddress: string,
  surchargeLabel: string | undefined,
  licensePlate: string,
  tripId: string
): AirportTerminalBayInfo | null {
  const hay = `${pickupAreaOrAddress} ${surchargeLabel ?? ''}`.toLowerCase();
  let code = '';
  let bayLocation = '';

  if (hay.includes('heathrow') || hay.includes('lhr')) {
    code = 'LHR';
    bayLocation = 'Heathrow T5 Short Stay · Level 4, Row R, Bay 42';
  } else if (hay.includes('gatwick') || hay.includes('lgw')) {
    code = 'LGW';
    bayLocation = 'Gatwick South Car Park 3 · Level 2, PHV Zone B';
  } else if (hay.includes('manchester') || hay.includes('man')) {
    code = 'MAN';
    bayLocation = 'Manchester T2 West Multi-Storey · Express Pick-Up Bay 14';
  } else if (hay.includes('birmingham') || hay.includes('bhx')) {
    code = 'BHX';
    bayLocation = 'Birmingham Express Drop & Pick · Lane 3, Bay 08';
  } else if (hay.includes('stansted') || hay.includes('stn')) {
    code = 'STN';
    bayLocation = 'Stansted Express Set-Down & PHV Bay · Zone C';
  } else if (hay.includes('luton') || hay.includes('ltn')) {
    code = 'LTN';
    bayLocation = 'Luton Priority Pick-Up · Terminal Forecourt Bay 6';
  } else if (hay.includes('edinburgh') || hay.includes('edi')) {
    code = 'EDI';
    bayLocation = 'Edinburgh Pickup Zone · Multi-Storey Ground Row C';
  } else if (hay.includes('airport')) {
    code = 'UK-AP';
    bayLocation = 'Terminal Short-Stay PHV Bay · Level 1, Row B';
  } else {
    return null;
  }

  const suffix = tripId.replace(/[^0-9A-Z]/gi, '').slice(-4).toUpperCase() || '8492';
  return {
    airportCode: code,
    bayLocation,
    anprCode: `ANPR-${code}-${suffix}`,
    passWindow: '15-min Free Barrier Exit Pass Active',
    plate: licensePlate,
  };
}

function csvEscape(val: string | number | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildHMRCTaxCsvFile(params: {
  driverName: string;
  totalBusinessMiles: number;
  completedTrips: CompletedTrip[];
  expenses: ExpenseEntry[];
}): { file: File; filename: string; csvContent: string; taxReliefGbp: number; netProfitGbp: number } {
  const { driverName, totalBusinessMiles, completedTrips, expenses } = params;
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `HMRC-Uber-UK-Tax-Summary-${dateStr}.csv`;

  const grossTotal = completedTrips.reduce(
    (sum, t) => sum + t.fare + t.tip + (t.waitFee ?? 0) + (t.claimAmount ?? 0),
    0
  );
  const uberFeesTotal = completedTrips.reduce((sum, t) => sum + (t.uberFee ?? 0), 0);
  const expensesTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
  const taxReliefGbp = Number((totalBusinessMiles * 0.45).toFixed(2));
  const netProfitGbp = Number((grossTotal - uberFeesTotal - expensesTotal).toFixed(2));

  const lines: string[] = [
    `HMRC UK Self-Assessment Driver Summary (${dateStr})`,
    `Driver,${csvEscape(driverName)}`,
    `Total Business Miles,${totalBusinessMiles.toFixed(1)}`,
    `HMRC Simplified Mileage Relief (£0.45/mi),£${taxReliefGbp.toFixed(2)}`,
    `Gross Trip Earnings + Adjustments,£${grossTotal.toFixed(2)}`,
    `Uber Service Fees (25%),-£${uberFeesTotal.toFixed(2)}`,
    `Logged Charging / Tolls / CAZ Expenses,-£${expensesTotal.toFixed(2)}`,
    `Net Taxable Take-Home Before Allowance,£${netProfitGbp.toFixed(2)}`,
    '',
    'COMPLETED TRIPS',
    'Date,Completed At,Service,Rider,Pickup,Dropoff,Distance (mi),Fare (£),Tip (£),Wait Fee (£),Claims (£),Uber Fee (£),Net Payout (£),HMRC Relief (£)',
  ];

  for (const t of completedTrips) {
    const net =
      t.netPayout ?? Number((t.fare + t.tip + (t.waitFee ?? 0) - (t.uberFee ?? 0)).toFixed(2));
    lines.push(
      [
        csvEscape(t.dateKey ?? dateStr),
        csvEscape(t.completedAt),
        csvEscape(t.serviceName),
        csvEscape(t.riderName),
        csvEscape(t.pickupArea),
        csvEscape(t.dropoffArea),
        t.distanceMiles.toFixed(1),
        t.fare.toFixed(2),
        t.tip.toFixed(2),
        (t.waitFee ?? 0).toFixed(2),
        (t.claimAmount ?? 0).toFixed(2),
        (t.uberFee ?? 0).toFixed(2),
        net.toFixed(2),
        (t.distanceMiles * 0.45).toFixed(2),
      ].join(',')
    );
  }

  if (expenses.length > 0) {
    lines.push('', 'LOGGED EXPENSES', 'Date,Time,Category,Description,Amount (£)');
    for (const ex of expenses) {
      lines.push(
        [
          csvEscape(ex.dateKey),
          csvEscape(ex.timestamp),
          csvEscape(ex.category),
          csvEscape(ex.label),
          ex.amount.toFixed(2),
        ].join(',')
      );
    }
  }

  const csvContent = lines.join('\n');
  const file = new File([csvContent], filename, { type: 'text/csv;charset=utf-8' });
  return { file, filename, csvContent, taxReliefGbp, netProfitGbp };
}

export function downloadHMRCTaxCsv(params: {
  driverName: string;
  totalBusinessMiles: number;
  completedTrips: CompletedTrip[];
  expenses: ExpenseEntry[];
}): { ok: boolean; filename: string; taxReliefGbp: number; netProfitGbp: number } {
  const { file, filename, taxReliefGbp, netProfitGbp } = buildHMRCTaxCsvFile(params);
  try {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename, taxReliefGbp, netProfitGbp };
  } catch {
    return { ok: false, filename, taxReliefGbp, netProfitGbp };
  }
}
