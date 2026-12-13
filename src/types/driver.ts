export type MainTab = 'home' | 'hub' | 'trips' | 'reserve' | 'earnings' | 'inbox' | 'menu';

export type DriverOnlineStatus = 'offline' | 'online';

export type TripStage =
  | 'idle'
  | 'pickup'
  | 'waiting'
  | 'enroute'
  | 'stop_wait'
  | 'dropoff_arrived'
  | 'completed';

export type OfferType = 'exclusive' | 'radar';

export interface Coordinates {
  x: number; // 0 - 1000 map space
  y: number; // 0 - 1000 map space
}

export type NavManeuverKind =
  | 'turn-left'
  | 'turn-right'
  | 'roundabout'
  | 'merge'
  | 'straight'
  | 'arrive';

export interface RouteStep {
  id: string;
  maneuver: NavManeuverKind;
  instruction: string;
  streetName: string;
  distanceMeters: number;
  speedLimitMph: 20 | 30 | 50 | 70;
  waypointIndex: number;
  lanes?: Array<{
    direction: 'left' | 'straight' | 'right';
    recommended: boolean;
  }>;
}

export interface ComputedRoute {
  polyline: Coordinates[];
  steps: RouteStep[];
  totalDistanceMeters: number;
  totalDurationSec: number;
  source: 'osrm' | 'uk-corridor';
}

export type NavRoadStopKind = 'traffic_light' | 'stop_sign' | 'roadworks' | 'zebra_crossing';

export type TrafficLightPhase = 'red' | 'amber' | 'green';

export interface NavRoadStop {
  id: string;
  kind: NavRoadStopKind;
  label: string;
  detail: string;
  progress: number;
  coords: Coordinates;
  holdDurationSec: number;
  slowRadius: number;
}

export type PaymentMethod = 'card' | 'cash';

export type EatsMerchantCategory = 'restaurant' | 'grocery' | 'pharmacy';

export interface InsurancePolicyInfo {
  insurer: string;
  policyNumber: string;
  coverType:
    | 'Hire & Reward Comprehensive'
    | 'Hire & Reward Third Party Fire & Theft'
    | 'Pay-As-You-Go PHV';
  weeklyPremiumGbp: number;
  excessGbp: number;
  validUntil: string;
  daysRemaining: number;
  includesPublicLiability5M: boolean;
  status: 'active' | 'expiring_soon' | 'lapsed';
}

export interface PayoutRecord {
  id: string;
  amount: number;
  fee: number;
  netAmount: number;
  method: 'instant' | 'bank';
  destinationLabel: string;
  reference: string;
  timestamp: string;
  dateKey: string;
}

export interface TripFilterRules {
  enabled: boolean;
  minFareGbp: number;
  minPerMileGbp: number;
  maxPickupMiles: number;
  minRiderRating: number;
  autoDeclineBelowTarget: boolean;
}

export interface DriverCostSettings {
  fuelOrKwhPerMileGbp: number;
  weeklyInsuranceGbp: number;
  weeklyVehicleCostGbp: number;
}

export interface ComplianceDoc {
  id: string;
  title: string;
  subtitle: string;
  daysRemaining: number;
  status: 'verified' | 'expiring_soon' | 'expired';
}

export interface DriverAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  tier: 'Diamond' | 'Platinum' | 'Gold';
  proPoints: number;
  rating: number;
  acceptanceRate: number;
  cancellationRate: number;
  vehicle: string;
  vehicleColor: string;
  licensePlate: string;
  phvBadge: string;
  city: string;
  lastFaceVerifiedAt: number | null;
  drivingMinutesUsedToday: number;
  batteryPct?: number;
  isEV?: boolean;
  complianceDocs?: ComplianceDoc[];
  insurancePolicy?: InsurancePolicyInfo;
  restLockedUntil?: number | null;
}

export type UKWeatherCondition = 'Clear' | 'Light Drizzle' | 'Heavy Rain' | 'Thames Fog';

export interface ComplimentCounts {
  greatConversation: number;
  spotlessCar: number;
  expertNavigation: number;
  aboveAndBeyond: number;
}

export interface TripOffer {
  id: string;
  type: OfferType;
  serviceName: string; // e.g. 'UberX', 'Comfort', 'UberXL', 'Intercity'
  fare: number;
  rating: number;
  riderName: string;
  riderTrips: number;
  pickupMinutes: number;
  pickupMiles: number;
  pickupAddress: string;
  pickupArea: string;
  tripMinutes: number;
  tripMiles: number;
  dropoffAddress: string;
  dropoffArea: string;
  pickupCoords: Coordinates;
  dropoffCoords: Coordinates;
  surgeBonus?: number;
  pinCode?: string;
  surchargeLabel?: string;
  surchargeAmount?: number;
  ulezStatus?: string;
  isIntercity?: boolean;
  intercityCorridor?: string;
  stopAddress?: string;
  stopCoords?: Coordinates;
  riderNote?: string;
  eatsOrderCode?: string;
  merchantName?: string;
  merchantCategory?: EatsMerchantCategory;
  eatsItems?: string[];
  requiresAgeCheck?: boolean;
  paymentMethod?: PaymentMethod;
  isMeteredFare?: boolean;
  meterStartFare?: number;
  meterRatePerMile?: number;
  meterWaitPerMin?: number;
  boostBonus?: number;
  surgeLockedBonus?: number;
  isAirportPickup?: boolean;
  airportCode?: string;
  airportBayHint?: string;
  anprPassCode?: string;
  inLondonCC?: boolean;
  trafficDelayMin?: number;
  eventId?: string;
  eventTitle?: string;
  eventSport?: EventSportType;
  eventVenue?: string;
  isReserveOffer?: boolean;
  reserveDayLabel?: string;
  reserveTimeLabel?: string;
  reserveOnlineByLabel?: string;
  reserveFee?: number;
  reserveWaitIncludedMin?: number;
  reserveScheduledAtMs?: number;
  tripDirection?: 'to_venue' | 'from_venue';
  expiresInSec: number;
}

export type EventSportType = 'football' | 'cricket' | 'rugby' | 'concert' | 'boxing' | 'tennis';

export type EventPhase = 'pre_match' | 'live' | 'full_time_surge';

export interface UKLiveEvent {
  id: string;
  sport: EventSportType;
  title: string;
  venue: string;
  city: string;
  area: string;
  coords: Coordinates;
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
  distanceMiles?: number;
  isCustom?: boolean;
}

export type ReserveCategory = 'local' | 'airport' | 'executive' | 'event';

export interface ReserveTrip {
  id: string;
  category: ReserveCategory;
  serviceName: 'Reserve · UberX' | 'Reserve · Comfort' | 'Reserve · Executive' | 'Reserve · UberXL';
  scheduledAtMs: number;
  dayLabel: string; // e.g. 'Today' | 'Tomorrow'
  timeLabel: string; // e.g. '15:30'
  onlineByLabel: string; // e.g. '14:50' (40m before pickup)
  estimatedFare: number;
  reserveFee: number;
  rating: number;
  riderName: string;
  riderTrips: number;
  pickupMinutes: number;
  pickupMiles: number;
  pickupAddress: string;
  pickupArea: string;
  dropoffAddress: string;
  dropoffArea: string;
  tripMiles: number;
  tripMinutes: number;
  pickupCoords: Coordinates;
  dropoffCoords: Coordinates;
  flightNumber?: string;
  waitIncludedMin: number;
  pinCode?: string;
  riderNote?: string;
  eventId?: string;
  eventTitle?: string;
  eventSport?: EventSportType;
  eventVenue?: string;
  eventSurgeBonus?: number;
  pickupZoneHint?: string;
  tripDirection?: 'to_venue' | 'from_venue';
  status: 'available' | 'scheduled';
}

export type MapReportCategory =
  | 'traffic'
  | 'crash'
  | 'roadwork'
  | 'road_closed'
  | 'police'
  | 'lane_closure';

export interface MapReportPin {
  id: string;
  category: MapReportCategory;
  label: string;
  coords: Coordinates;
  reportedAt: string;
}

export interface SurgeZone {
  id: string;
  label: string;
  kind: 'surge' | 'wait' | 'busy' | 'event';
  coords: Coordinates;
  intensity: 'high' | 'medium' | 'low';
  radius: number;
  eventId?: string;
  eventSport?: EventSportType;
  eventSurgeGbp?: number;
  subtitle?: string;
  isActiveEvent?: boolean;
}

export interface BusySoonZone {
  id: string;
  area: string;
  city: string;
  minutesUntilBusy: number;
  expectedBoost: string;
  reason: string;
  coords: Coordinates;
}

export type PeakTimeSlotId = 'morning' | 'afternoon' | 'evening' | 'late_night';

export interface PeakTimeWindow {
  id: PeakTimeSlotId;
  label: 'Morning' | 'Afternoon' | 'Evening' | 'Late Night';
  windowLabel: string;
  demandLevel: 'Peak Rush' | 'Steady' | 'Night Surge';
  surgeMultiplier: number;
  estHourlyRange: string;
  ridesFocus: string;
  eatsFocus: string;
  isPeak: boolean;
}

export interface BusyRestaurantPin {
  id: string;
  name: string;
  category: EatsMerchantCategory;
  coords: Coordinates;
  busyTier: 'hot' | 'busy';
  estOrdersPerHr: number;
  avgPayoutGbp: number;
  prepWaitMin: number;
  peakNote: string;
}

export type NavProvider = 'uber' | 'google' | 'waze' | 'apple';

export interface CompletedTrip {
  id: string;
  riderName: string;
  serviceName: string;
  fare: number;
  tip: number;
  waitFee?: number;
  surchargeAmount?: number;
  surchargeLabel?: string;
  uberFee?: number;
  netPayout?: number;
  boostBonus?: number;
  tollOrZoneFee?: number;
  cancellationFee?: boolean;
  distanceMiles: number;
  durationMin: number;
  pickupArea: string;
  dropoffArea: string;
  completedAt: string;
  dateKey?: string;
  isIntercity?: boolean;
  isNoShowFee?: boolean;
  paymentMethod?: PaymentMethod;
  isMeteredFare?: boolean;
  meteredFare?: number;
  merchantName?: string;
  merchantCategory?: EatsMerchantCategory;
  tags?: string[];
  claimFiled?: 'valeting' | 'fare_review';
  claimAmount?: number;
  claimIncidentLabel?: string;
  claimPhotoName?: string;
  claimNotes?: string;
  peakPeriod?: boolean;
}

export interface ExpenseEntry {
  id: string;
  label: string;
  category: 'charging' | 'fuel' | 'congestion' | 'toll';
  amount: number;
  kwhOrLitres?: number;
  dateKey: string;
  timestamp: string;
}

export type TripActivityStatus = 'accepted' | 'declined' | 'radar_lost';

export interface TripActivityEntry {
  id: string;
  offerId: string;
  serviceName: string;
  offerType: 'exclusive' | 'radar' | 'reserve' | 'queued';
  status: TripActivityStatus;
  fare: number;
  pickupArea: string;
  dropoffArea: string;
  timestamp: string;
  dateKey: string;
}

export interface TripStats {
  totalReceived: number;
  accepted: number;
  declined: number;
  radarLost: number;
  history: TripActivityEntry[];
}

export interface InboxMessage {
  id: string;
  sender: 'agent' | 'driver';
  text: string;
  timestamp: string;
}

export interface InboxThread {
  id: string;
  tab: 'notifications' | 'support';
  title: string;
  preview: string;
  timeAgo: string;
  statusText?: string;
  unread: boolean;
  iconType: 'chat' | 'mail' | 'doc' | 'promo';
  messages: InboxMessage[];
  lostItemReturn?: {
    tripId: string;
    riderName: string;
    itemLabel: string;
    feeAmount: number;
    returned: boolean;
  };
}

export interface DestinationConfig {
  active: boolean;
  destinationName: string;
  destinationAddress: string;
  routeType: 'flexible' | 'faster';
  arriveBy: string;
  coords: Coordinates;
}

export interface DriverPreferences {
  uberX: boolean;
  uberXL: boolean;
  comfort: boolean;
  uberPet: boolean;
  deliveries: boolean;
  intercity: boolean;
  autoAccept: boolean;
  stopNewRequests: boolean;
  speedLimitAlerts: boolean;
  shareTripStatus: boolean;
  recordAudio: boolean;
  soundEffects: boolean;
  vibrationEnabled?: boolean;
  notificationsEnabled: boolean;
  backgroundAppRefresh: boolean;
  nightMode: boolean;
  voiceNavigation: boolean;
  showTrafficLayer: boolean;
  showUKZones: boolean;
  speedCameraWarnings: boolean;
  showBusySoonZones: boolean;
  navProvider: NavProvider;
  dailyGoalGbp: number;
  weeklyGoalGbp: number;
  rushNav: boolean;
  floatingDotAlertMode: 'dot' | 'card';
  areaPreference?: 'all' | 'central' | 'east' | 'west' | 'local';
  carBluetoothMedia?: boolean;
  acceptCashJobs?: boolean;
  voiceCommandsEnabled?: boolean;
  nightShieldEnabled?: boolean;
  tripFilter?: TripFilterRules;
  costSettings?: DriverCostSettings;
}
