import React, { useEffect, useState } from 'react';
import {
  Banknote,
  CalendarClock,
  Clock,
  PawPrint,
  Radio,
  Route,
  ShieldAlert,
  Star,
  Trophy,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { TripFilterRules, TripOffer } from '../types/driver';
import { triggerHaptic } from '../utils/uberSounds';
import { getEventSportLabel } from '../utils/ukRealism';

function renderServiceIcon(item: TripOffer, sizeClass = 'w-3 h-3') {
  if (item.isIntercity) return <Route className={sizeClass} />;
  if (item.serviceName === 'Uber Eats') return <Utensils className={sizeClass} />;
  if (item.serviceName === 'Uber Pet') return <PawPrint className={sizeClass} />;
  return <User className={`${sizeClass} fill-white`} />;
}

interface TripOfferModalProps {
  offer: TripOffer;
  tripFilter?: TripFilterRules;
  onAccept: (offer: TripOffer) => void;
  onDecline: (offer: TripOffer) => void;
  onMoveToRadarMatch?: (offer: TripOffer) => void;
  onRadarMatchFailed?: (offer: TripOffer) => void;
  initialMatchingId?: string | null;
  matchingSecLeft?: number;
  radarOffers?: TripOffer[];
  showRadarList?: boolean;
  radarRefreshSecLeft?: number;
  onDeclineRadarItem?: (offer: TripOffer) => void;
  onCloseRadarList?: () => void;
  isQueuedSmartDropoff?: boolean;
}

export const TripOfferModal: React.FC<TripOfferModalProps> = ({
  offer,
  tripFilter,
  onAccept,
  onDecline,
  onMoveToRadarMatch,
  onRadarMatchFailed: _onRadarMatchFailed,
  initialMatchingId = null,
  matchingSecLeft = 0,
  radarOffers = [],
  showRadarList = false,
  radarRefreshSecLeft = 60,
  onDeclineRadarItem,
  onCloseRadarList,
  isQueuedSmartDropoff = false,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(offer.expiresInSec);
  const matchingId = initialMatchingId;

  useEffect(() => {
    setSecondsLeft(offer.expiresInSec);
  }, [offer.id, offer.expiresInSec]);

  // Countdown for standalone incoming job card (paused while in radar list)
  useEffect(() => {
    if (showRadarList || matchingId !== null) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [offer.id, showRadarList, matchingId]);

  useEffect(() => {
    if (!showRadarList && matchingId === null && secondsLeft === 0) {
      onDecline(offer);
    }
  }, [secondsLeft, showRadarList, matchingId, offer, onDecline]);

  const progressPct = Math.max(0, (secondsLeft / offer.expiresInSec) * 100);

  const handleAction = (targetOffer: TripOffer) => {
    triggerHaptic('accept');
    // Smart Drop-Off queued jobs always accept straight into the next-trip queue
    if (isQueuedSmartDropoff) {
      onAccept(targetOffer);
      return;
    }
    // Trip Radar jobs collapse into the small Trip Radar pill while matching in the background
    if ((targetOffer.type === 'radar' || showRadarList) && onMoveToRadarMatch) {
      onMoveToRadarMatch(targetOffer);
      return;
    }
    // Regular Exclusive jobs accept immediately
    onAccept(targetOffer);
  };

  const renderRadarMatchCard = (
    item: TripOffer,
    dismissHandler: (target: TripOffer) => void,
    standaloneCountdownSec?: number
  ) => {
    const isEats = item.serviceName === 'Uber Eats';
    const isMatchingThis = matchingId === item.id;
    const totalMinutes = item.pickupMinutes + item.tripMinutes;
    const totalMiles = Number((item.pickupMiles + item.tripMiles).toFixed(1));
    const perMi = item.fare / Math.max(0.5, totalMiles);

    return (
      <div
        key={item.id}
        className={`rounded-2xl border bg-white dark:bg-[#141416] shadow-2xl overflow-hidden w-full transition-all ${
          isMatchingThis
            ? isEats
              ? 'border-[#06C167] ring-2 ring-[#06C167]/25'
              : 'border-black dark:border-white ring-2 ring-black/15 dark:ring-white/20'
            : 'border-black/10 dark:border-white/10'
        }`}
      >
        {/* Distinct Trip Radar Strip */}
        <div
          className={`px-4 py-2 flex items-center justify-between border-b text-[12px] font-bold ${
            isEats
              ? 'bg-[#EAF8F0] dark:bg-[#13261C] border-[#06C167]/20 text-[#05944F] dark:text-[#34D399]'
              : 'bg-[#F2F4F7] dark:bg-[#1D2028] border-black/5 dark:border-white/10 text-[#1F2937] dark:text-neutral-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isEats
                ? 'Trip Radar · Delivery Match'
                : item.eventVenue && item.eventSport
                ? `Trip Radar · ${getEventSportLabel(item.eventSport)} Event`
                : 'Trip Radar · Ride Match'}
            </span>
          </span>
          <span className="tabular-nums text-[#545454] dark:text-neutral-400">
            {isMatchingThis
              ? `Matching (${matchingSecLeft}s)`
              : standaloneCountdownSec !== undefined
              ? `${standaloneCountdownSec}s`
              : 'Shared offer'}
          </span>
        </div>

        {/* Countdown / Matching progress strip */}
        {(isMatchingThis || standaloneCountdownSec !== undefined) && (
          <div className="w-full h-1 bg-[#EEEEEE] dark:bg-white/10">
            <div
              className={`h-full transition-all duration-1000 ease-linear ${
                isEats ? 'bg-[#06C167]' : 'bg-black dark:bg-white'
              }`}
              style={{
                width: `${
                  isMatchingThis
                    ? Math.max(0, Math.min(100, (matchingSecLeft / 6) * 100))
                    : Math.max(0, ((standaloneCountdownSec ?? 0) / Math.max(1, item.expiresInSec)) * 100)
                }%`,
              }}
            />
          </div>
        )}

        <div className="p-4">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {isEats ? (
                  <span className="inline-flex items-center gap-1.5 bg-[#1F2937] dark:bg-neutral-700 text-white text-[12px] font-bold px-2.5 py-0.5 rounded-[6px] leading-tight">
                    <Utensils className="w-3 h-3" />
                    <span>Delivery</span>
                    {item.stopAddress && (
                      <span className="bg-white/20 px-1 rounded text-[11px]">2</span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-[#6B7280] dark:bg-neutral-600 text-white text-[12px] font-semibold px-2 py-0.5 rounded-[5px] leading-tight">
                    {renderServiceIcon(item, 'w-3 h-3')}
                    <span>{item.serviceName}</span>
                  </span>
                )}
                <span className="text-[12px] font-semibold text-[#545454] dark:text-neutral-400">
                  {isEats ? 'Fastest courier wins' : 'Sent to nearby drivers'}
                </span>
              </div>

              {/* Large Fare */}
              <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                <span className="text-[38px] leading-none font-extrabold tracking-tight text-black dark:text-white tabular-nums">
                  £{item.fare.toFixed(2)}
                </span>
                <span className="text-[12.5px] font-bold text-[#05944F] dark:text-[#34D399] tabular-nums">
                  £{perMi.toFixed(2)}/mi
                </span>
              </div>

              {/* Metadata line */}
              {isEats ? (
                <div className="mt-1 text-[13px] text-[#545454] dark:text-neutral-400 space-y-0.5">
                  <p>
                    Includes expected tip
                    {item.surgeBonus ? ` · +£${item.surgeBonus.toFixed(2)} surge` : ''}
                    {item.boostBonus ? ` · +£${item.boostBonus.toFixed(2)} Boost+` : ''}
                  </p>
                  {(item.eatsOrderCode || item.requiresAgeCheck) && (
                    <p className="text-[12px]">
                      {[
                        item.eatsOrderCode ?? null,
                        item.requiresAgeCheck ? 'Challenge 25 ID' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-[13.5px] font-semibold text-[#222222] dark:text-neutral-200 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-current text-black dark:text-white" />
                  <span>{item.rating.toFixed(2)}</span>
                  {item.paymentMethod === 'cash' && (
                    <span className="text-[12px] font-bold text-[#05944F]">· Cash Meter</span>
                  )}
                  {item.surgeBonus && (
                    <span className="text-[12px] font-medium text-[#7A1C79] dark:text-purple-300">
                      · +£{item.surgeBonus.toFixed(2)} surge
                    </span>
                  )}
                  {item.isIntercity && (
                    <span className="text-[12px] font-semibold text-[#7A1C79] dark:text-purple-300">
                      · Out of City
                    </span>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismissHandler(item)}
              className="w-11 h-11 rounded-xl bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 active:scale-95 flex items-center justify-center transition-all shrink-0"
              aria-label="Dismiss Trip Radar request"
            >
              <X className="w-5 h-5 text-black dark:text-white" />
            </button>
          </div>

          {/* Eats vs Ride Route Layout */}
          {isEats ? (
            <div className="border-t border-[#EAEAEA] dark:border-white/10 mt-3 pt-3 mb-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[14.5px] font-bold text-black dark:text-white tabular-nums">
                <Clock className="w-4 h-4 text-[#111111] dark:text-white shrink-0" />
                <span>
                  {totalMinutes} min ({totalMiles} mi) total
                </span>
              </div>
              <div className="flex items-stretch gap-3">
                <div className="flex flex-col items-center py-1.5 shrink-0">
                  <div className="w-2 h-2 rounded-full bg-black dark:bg-white" />
                  <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[16px]" />
                  <div className="w-2 h-2 bg-black dark:bg-white rounded-[1px]" />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5 text-[14px]">
                  <p className="font-semibold text-black dark:text-white truncate">
                    {item.merchantName ? `${item.merchantName} · ${item.pickupAddress}` : item.pickupAddress}
                  </p>
                  <p className="font-medium text-[#545454] dark:text-neutral-400 truncate">
                    {item.dropoffAddress}, {item.dropoffArea}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="border-t border-[#EAEAEA] dark:border-white/10 mt-3 pt-3 mb-4">
              <div className="flex items-stretch gap-3">
                <div className="flex flex-col items-center py-1.5 shrink-0">
                  <div className="w-2 h-2 rounded-full bg-black dark:bg-white" />
                  <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[22px]" />
                  {item.stopAddress && (
                    <>
                      <div className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                      <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[14px]" />
                    </>
                  )}
                  <div className="w-2 h-2 bg-black dark:bg-white rounded-[1px]" />
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <div>
                    <p className="text-[15px] font-semibold text-black dark:text-white leading-snug tabular-nums">
                      {item.pickupMinutes} mins ({item.pickupMiles} mi) away
                    </p>
                    <p className="text-[13.5px] text-[#545454] dark:text-neutral-400 truncate">
                      {item.pickupAddress}, {item.pickupArea}
                    </p>
                  </div>
                  {item.stopAddress && (
                    <p className="text-[13px] font-semibold text-[#B45309] dark:text-amber-300 truncate">
                      Stop 1 · {item.stopAddress}
                    </p>
                  )}
                  <div>
                    <p className="text-[15px] font-semibold text-black dark:text-white leading-snug tabular-nums">
                      {item.tripMinutes} mins ({item.tripMiles} mi) trip
                    </p>
                    <p className="text-[13.5px] text-[#545454] dark:text-neutral-400 truncate">
                      {item.dropoffAddress}, {item.dropoffArea}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Match CTA: Slate/Dark for Eats Match vs Matte Black for UberX Match */}
          <button
            type="button"
            disabled={isMatchingThis}
            onClick={() => handleAction(item)}
            className={`w-full h-12 rounded-xl text-[16px] font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-75 tabular-nums ${
              isEats
                ? 'bg-[#111827] hover:bg-black text-white dark:bg-[#06C167] dark:text-white'
                : 'bg-black hover:bg-neutral-800 text-white dark:bg-white dark:text-black'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>
              {isMatchingThis
                ? `Matching... (${matchingSecLeft}s)`
                : isEats
                ? `Match Delivery · £${item.fare.toFixed(2)}`
                : 'Match'}
            </span>
          </button>
        </div>
      </div>
    );
  };

  if (showRadarList) {
    return (
      <div className="bg-white dark:bg-[#141416] rounded-t-3xl lg:rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 p-4 max-h-[75vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[18px] font-bold text-black dark:text-white">Trip Radar</h3>
              <span className="text-[12px] font-semibold text-[#545454] dark:text-neutral-300 tabular-nums">
                · {matchingId ? `Matching (${matchingSecLeft}s)` : `Refreshes in ${radarRefreshSecLeft}s`}
              </span>
            </div>
            <p className="text-[13px] text-[#545454] dark:text-neutral-400">
              {matchingId
                ? 'Checking driver availability — hold tight for up to 6s...'
                : `${radarOffers.length} shared requests sent to nearby drivers & couriers`}
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseRadarList}
            className="w-11 h-11 rounded-xl bg-[#EEEEEE] dark:bg-white/10 flex items-center justify-center hover:bg-[#E2E2E2] dark:hover:bg-white/15 transition-colors"
            aria-label="Close Trip Radar"
          >
            <X className="w-5 h-5 text-black dark:text-white" />
          </button>
        </div>

        {radarOffers.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-[15px] font-bold text-black dark:text-white">No active Trip Radar offers</p>
            <p className="text-[13px] text-[#545454] dark:text-neutral-400 tabular-nums">
              Waiting for nearby rider & delivery demand...
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {radarOffers.map((item) =>
              renderRadarMatchCard(item, onDeclineRadarItem || onDecline)
            )}
          </div>
        )}
      </div>
    );
  }

  const isExclusive = isQueuedSmartDropoff || offer.type === 'exclusive';

  // Dedicated Live Uber Reserve Invitation Card (e.g. Event Pre-Booked Pickup)
  if (offer.isReserveOffer) {
    const totalMiles = Number((offer.pickupMiles + offer.tripMiles).toFixed(1));
    const perMi = offer.fare / Math.max(0.5, totalMiles);
    return (
      <div className="bg-white dark:bg-[#141416] rounded-2xl shadow-2xl border border-[#111827]/15 dark:border-white/15 overflow-hidden w-full">
        <div className="px-4 py-2.5 bg-[#111827] text-white flex items-center justify-between gap-2 text-[12px] font-bold">
          <span className="inline-flex items-center gap-1.5 truncate">
            <CalendarClock className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            <span className="truncate">
              Uber Reserve · {offer.reserveDayLabel ?? 'Today'}, {offer.reserveTimeLabel ?? 'Soon'}
            </span>
          </span>
          <span className="tabular-nums text-white/75 shrink-0">{secondsLeft}s</span>
        </div>

        <div className="w-full h-1 bg-[#EEEEEE] dark:bg-white/10">
          <div
            className="h-full bg-[#D97706] transition-all duration-1000 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {offer.eventVenue && offer.eventSport ? (
                <p className="text-[12px] font-bold text-[#D91B5C] dark:text-rose-400 truncate">
                  {getEventSportLabel(offer.eventSport)} Event ·{' '}
                  {offer.tripDirection === 'to_venue' ? 'Pre-event drop-off' : 'Post-match pickup'}
                </p>
              ) : (
                <p className="text-[12px] font-bold text-[#276EF1]">Pre-booked reservation</p>
              )}
              <p className="text-[14.5px] font-extrabold text-black dark:text-white mt-0.5 truncate">
                {offer.eventTitle || offer.serviceName}
              </p>

              <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-[40px] leading-none font-extrabold tracking-tight text-black dark:text-white tabular-nums">
                  £{offer.fare.toFixed(2)}
                </span>
                <span className="text-[13px] font-bold text-[#05944F] tabular-nums">
                  £{perMi.toFixed(2)}/mi
                </span>
              </div>

              <p className="mt-1.5 text-[12.5px] text-[#545454] dark:text-neutral-300 tabular-nums">
                {[
                  offer.reserveFee ? `+£${offer.reserveFee.toFixed(2)} reserve fee` : null,
                  offer.surgeBonus ? `+£${offer.surgeBonus.toFixed(0)} event surge` : null,
                  `${offer.reserveWaitIncludedMin ?? 15} min wait incl.`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDecline(offer)}
              className="w-11 h-11 rounded-xl bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 active:scale-95 flex items-center justify-center transition-all shrink-0"
              aria-label="Decline Reserve request"
            >
              <X className="w-5 h-5 text-black dark:text-white" />
            </button>
          </div>

          <div className="border-t border-[#EEEEEE] dark:border-white/10 mt-3 pt-3 mb-4">
            <div className="flex items-stretch gap-3">
              <div className="flex flex-col items-center py-1.5 shrink-0">
                <div className="w-2.5 h-2.5 rounded-[2px] bg-black dark:bg-white" />
                <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[18px]" />
                <div className="w-2.5 h-2.5 rounded-[2px] border-2 border-black dark:border-white" />
              </div>
              <div className="flex-1 min-w-0 space-y-2 text-[13.5px]">
                <div>
                  <p className="font-bold text-black dark:text-white truncate">
                    {offer.pickupAddress}
                  </p>
                  <p className="text-[12px] text-[#545454] dark:text-neutral-400 truncate tabular-nums">
                    {offer.pickupArea} · Online by {offer.reserveOnlineByLabel ?? '35 min before'}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-black dark:text-white truncate">
                    {offer.dropoffAddress}
                  </p>
                  <p className="text-[12px] text-[#545454] dark:text-neutral-400 truncate tabular-nums">
                    {offer.dropoffArea} · {offer.tripMinutes} min ({offer.tripMiles} mi)
                  </p>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('accept');
              onAccept(offer);
            }}
            className="w-full h-12 rounded-xl text-[15.5px] font-bold text-white bg-[#111827] hover:bg-black dark:bg-[#276EF1] dark:hover:bg-[#1E5CD4] transition-all active:scale-[0.98]"
          >
            Accept Reserve · Save to Schedule
          </button>
        </div>
      </div>
    );
  }

  // Standalone Trip Radar / Match card (distinct for Uber Eats vs UberX)
  if (!isExclusive) {
    return renderRadarMatchCard(offer, onDecline, secondsLeft);
  }

  // Normal Exclusive Uber Eats Delivery Card — modeled cleanly after the screenshot
  if (offer.serviceName === 'Uber Eats') {
    const totalMinutes = offer.pickupMinutes + offer.tripMinutes;
    const totalMiles = Number((offer.pickupMiles + offer.tripMiles).toFixed(1));
    const perMi = offer.fare / Math.max(0.5, totalMiles);

    return (
      <div className="bg-white dark:bg-[#141416] rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden w-full">
        {isQueuedSmartDropoff && (
          <div className="px-4 py-2 bg-[#064E3B] text-white flex items-center justify-between gap-2 text-[12px] font-bold">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Clock className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              <span className="truncate">Smart Drop-Off · Next delivery near drop-off</span>
            </span>
            <span className="tabular-nums text-white/80 shrink-0">{secondsLeft}s</span>
          </div>
        )}
        {/* Uber Eats Green Countdown Strip */}
        <div className="w-full h-1 bg-[#EEEEEE] dark:bg-white/10">
          <div
            className="h-full bg-[#06C167] transition-all duration-1000 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4">
          {/* Top Row: Green [Delivery] badge + unboxed Exclusive label + Top-right X */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 bg-[#06C167] text-white text-[13px] font-bold px-2.5 py-1 rounded-[7px] leading-tight">
                  <Utensils className="w-3.5 h-3.5" />
                  <span>Delivery</span>
                  {offer.stopAddress && (
                    <span className="bg-[#111111]/80 text-white text-[11px] font-extrabold px-1.5 py-0.5 rounded">
                      2
                    </span>
                  )}
                </span>
                <span className="text-[14px] font-semibold text-[#06C167] dark:text-[#34D399]">
                  {isQueuedSmartDropoff ? 'Smart Next' : 'Exclusive'}
                </span>
              </div>

              {/* Giant Fare Hero */}
              <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-[42px] leading-none font-extrabold tracking-tight text-black dark:text-white tabular-nums">
                  £{offer.fare.toFixed(2)}
                </span>
                <span className="text-[13px] font-semibold text-[#545454] dark:text-neutral-400 tabular-nums">
                  £{perMi.toFixed(2)}/mi
                </span>
              </div>

              {/* Clean Delivery Sub-lines matching screenshot */}
              <div className="mt-1.5 space-y-0.5 text-[13.5px] text-[#545454] dark:text-neutral-300">
                <p>
                  Includes expected tip
                  {offer.surgeBonus ? ` · +£${offer.surgeBonus.toFixed(2)} surge` : ''}
                  {offer.boostBonus ? ` · +£${offer.boostBonus.toFixed(2)} Boost+` : ''}
                </p>
                <p className="text-[12.5px] font-medium text-[#6B6B6B] dark:text-neutral-400 flex items-center gap-1.5 flex-wrap">
                  <span>{offer.eatsOrderCode || 'Standard bag collection'}</span>
                  {offer.merchantCategory === 'grocery' && <span>· Grocery Shop</span>}
                  {offer.merchantCategory === 'pharmacy' && <span>· Pharmacy</span>}
                  {offer.requiresAgeCheck && (
                    <span className="inline-flex items-center gap-1 text-[#E11900] dark:text-red-400 font-semibold">
                      · <ShieldAlert className="w-3.5 h-3.5 inline" /> Challenge 25 ID
                    </span>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDecline(offer)}
              className="w-11 h-11 rounded-xl bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 active:scale-95 flex items-center justify-center transition-all shrink-0"
              aria-label="Decline delivery request"
            >
              <X className="w-5 h-5 text-black dark:text-white" />
            </button>
          </div>

          {/* Total Time & Distance + Pickup/Dropoff Stops */}
          <div className="border-t border-[#EEEEEE] dark:border-white/10 mt-3 pt-3 mb-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[15px] font-bold text-black dark:text-white tabular-nums">
              <Clock className="w-4 h-4 text-black dark:text-white shrink-0" />
              <span>
                {totalMinutes} min ({totalMiles} mi) total
              </span>
            </div>

            <div className="flex items-stretch gap-3">
              <div className="flex flex-col items-center py-1.5 shrink-0">
                <div className="w-2 h-2 rounded-full bg-black dark:bg-white" />
                <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[16px]" />
                {offer.stopAddress && (
                  <>
                    <div className="w-2 h-2 rounded-full bg-[#06C167]" />
                    <div className="w-[1.5px] flex-1 bg-[#444444] dark:bg-white/45 my-1 min-h-[12px]" />
                  </>
                )}
                <div className="w-2 h-2 bg-black dark:bg-white rounded-[1px]" />
              </div>

              <div className="flex-1 min-w-0 space-y-1.5 text-[14px]">
                <p className="font-semibold text-black dark:text-white truncate">
                  {offer.merchantName
                    ? `${offer.merchantName} · ${offer.pickupAddress}`
                    : `${offer.pickupAddress}, ${offer.pickupArea}`}
                </p>
                {offer.stopAddress && (
                  <p className="font-semibold text-[#05944F] dark:text-[#34D399] truncate">
                    Order 2 · {offer.stopAddress}
                  </p>
                )}
                <p className="font-medium text-[#545454] dark:text-neutral-300 truncate">
                  {offer.dropoffAddress}, {offer.dropoffArea}
                </p>
              </div>
            </div>
          </div>

          {/* Vibrant Uber Eats Green Accept Button */}
          <button
            type="button"
            disabled={matchingId === offer.id}
            onClick={() => handleAction(offer)}
            className="w-full h-12 rounded-xl text-[16px] font-bold text-white bg-[#06C167] hover:bg-[#05AD5C] transition-all active:scale-[0.98] disabled:opacity-75 tabular-nums"
          >
            {matchingId === offer.id
              ? `Matching... (${matchingSecLeft}s)`
              : isQueuedSmartDropoff
              ? 'Accept Next Delivery'
              : 'Accept'}
          </button>
        </div>
      </div>
    );
  }

  // Normal Exclusive Ride Card (UberX / Comfort / UberXL / Uber Pet / Intercity)
  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden w-full">
      {isQueuedSmartDropoff && (
        <div className="px-4 py-2 bg-[#111827] text-white flex items-center justify-between gap-2 text-[12px] font-bold">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Clock className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
            <span className="truncate">Smart Drop-Off · Starts right after current trip</span>
          </span>
          <span className="tabular-nums text-white/80 shrink-0">{secondsLeft}s</span>
        </div>
      )}
      {offer.eventVenue && offer.eventSport && (
        <div className="px-4 py-2 bg-[#FDF2F6] dark:bg-[#2B141D] border-b border-[#D91B5C]/20 flex items-center justify-between gap-2 text-[12px] font-bold text-[#B9154D] dark:text-rose-300">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {getEventSportLabel(offer.eventSport)} Event Surge · {offer.eventVenue}
            </span>
          </span>
          {offer.surgeBonus && (
            <span className="tabular-nums shrink-0">+£{offer.surgeBonus.toFixed(0)}</span>
          )}
        </div>
      )}
      {/* Countdown Progress Strip */}
      <div className="w-full h-1 bg-[#EEEEEE] dark:bg-white/10">
        <div
          className={`h-full transition-all duration-1000 ease-linear ${
            offer.eventVenue ? 'bg-[#D91B5C]' : offer.isIntercity ? 'bg-[#7A1C79]' : 'bg-[#276EF1]'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 text-white text-[13px] font-semibold px-2.5 py-1 rounded-md ${
                offer.isIntercity ? 'bg-[#7A1C79]' : 'bg-black dark:bg-[#276EF1]'
              }`}
            >
              {renderServiceIcon(offer, 'w-3.5 h-3.5')}
              {offer.serviceName}
            </span>
            <span className="text-[13px] font-semibold text-[#276EF1] dark:text-[#7AB0FF]">
              {isQueuedSmartDropoff ? 'Smart Next' : 'Exclusive'}
            </span>
            {offer.paymentMethod === 'cash' && (
              <span className="inline-flex items-center gap-1 text-[#05944F] text-[12px] font-extrabold">
                <Banknote className="w-3.5 h-3.5" />
                Cash · Metered
              </span>
            )}
            {offer.isIntercity && (
              <span className="text-[12px] font-bold text-[#7A1C79] dark:text-purple-300">
                · Out of City
              </span>
            )}
            {(offer.tripMinutes >= 30 || offer.tripMiles >= 20) && (
              <span className="text-[12px] font-bold text-[#B45309] dark:text-amber-300">
                · Long Trip ({offer.tripMinutes}m)
              </span>
            )}
            {offer.stopAddress && (
              <span className="text-[12px] font-bold text-[#B45309] dark:text-amber-300">
                · Multi-Stop
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDecline(offer)}
            className="w-11 h-11 rounded-xl bg-[#EEEEEE] dark:bg-white/10 hover:bg-[#E2E2E2] dark:hover:bg-white/15 active:scale-95 flex items-center justify-center transition-all shrink-0"
            aria-label="Decline request"
          >
            <X className="w-5 h-5 text-black dark:text-white" />
          </button>
        </div>

        {/* Big Bold UK Fare + Upfront £/hr & £/mi Rate */}
        {(() => {
          const perMi = offer.fare / Math.max(0.5, offer.tripMiles + offer.pickupMiles);
          const perHr = (offer.fare / Math.max(1, offer.tripMinutes + offer.pickupMinutes)) * 60;
          const filterActive = Boolean(tripFilter?.enabled);
          const meetsFilter =
            !filterActive ||
            (offer.fare >= (tripFilter?.minFareGbp ?? 0) &&
              perMi >= (tripFilter?.minPerMileGbp ?? 0) &&
              offer.pickupMiles <= (tripFilter?.maxPickupMiles ?? 99) &&
              offer.rating >= (tripFilter?.minRiderRating ?? 0));
          return (
            <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-[40px] leading-tight font-extrabold tracking-tight text-black dark:text-white tabular-nums">
                £{offer.fare.toFixed(2)}
              </span>
              <span className="text-[13px] font-bold text-[#05944F] tabular-nums">
                £{perHr.toFixed(0)}/hr est.
              </span>
              <span
                className={`text-[13px] font-bold tabular-nums ${
                  filterActive && !meetsFilter
                    ? 'text-[#B45309] dark:text-amber-300'
                    : 'text-[#545454] dark:text-neutral-300'
                }`}
              >
                · £{perMi.toFixed(2)}/mi
                {filterActive ? (meetsFilter ? ' · Matches Target' : ' · Below Target') : ''}
              </span>
              {offer.surgeBonus && (
                <span className="text-[13px] font-semibold text-[#7A1C79] dark:text-[#E879F9] tabular-nums">
                  · +£{offer.surgeBonus.toFixed(2)} {offer.surgeLockedBonus ? 'locked surge' : 'surge'}
                </span>
              )}
              {offer.boostBonus && (
                <span className="text-[12.5px] font-bold text-[#276EF1] tabular-nums">
                  · +£{offer.boostBonus.toFixed(2)} Boost+
                </span>
              )}
            </div>
          );
        })()}

        {/* Rider Rating + UK Extras */}
        <div className="mt-1 mb-3 flex items-center gap-2 flex-wrap text-[13px]">
          <span className="inline-flex items-center gap-1 font-bold text-black dark:text-white tabular-nums">
            <Star className="w-3.5 h-3.5 fill-current" />
            {offer.rating.toFixed(2)}
          </span>
          {(offer.pinCode || offer.surchargeLabel || offer.intercityCorridor || offer.ulezStatus) && (
            <span className="text-[12.5px] font-medium text-[#545454] dark:text-neutral-400">
              ·{' '}
              {[
                offer.intercityCorridor ?? null,
                offer.surchargeLabel && offer.surchargeAmount
                  ? `${offer.surchargeLabel} £${offer.surchargeAmount.toFixed(2)}`
                  : null,
                offer.ulezStatus ? (offer.ulezStatus.includes('Exempt') ? 'ULEZ Exempt' : 'ULEZ Zone') : null,
                offer.pinCode ? 'PIN Verified' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>

        <div className="border-t border-[#EEEEEE] dark:border-white/10 pt-3 mb-4">
          {/* Vertical Route Timeline */}
          <div className="flex items-stretch gap-3">
            <div className="flex flex-col items-center py-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-black dark:bg-white shrink-0" />
              <div className="w-[2px] flex-1 bg-black dark:bg-white/50 my-1 min-h-[20px]" />
              {offer.stopAddress && (
                <>
                  <div className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0" />
                  <div className="w-[2px] flex-1 bg-black dark:bg-white/50 my-1 min-h-[16px]" />
                </>
              )}
              <div className="w-2.5 h-2.5 bg-black dark:bg-white shrink-0" />
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div>
                <p className="text-[15px] font-bold text-black dark:text-white leading-snug tabular-nums">
                  {offer.pickupMinutes} min ({offer.pickupMiles} mi) away
                </p>
                <p className="text-[13px] text-[#545454] dark:text-neutral-400 truncate">
                  {offer.pickupAddress} · {offer.pickupArea}
                </p>
              </div>
              {offer.stopAddress && (
                <div>
                  <p className="text-[13px] font-bold text-[#B45309] dark:text-amber-300 leading-snug">
                    Stop 1 · {offer.stopAddress}
                  </p>
                </div>
              )}
              <div>
                <p className="text-[15px] font-bold text-black dark:text-white leading-snug tabular-nums">
                  {offer.tripMinutes} min ({offer.tripMiles} mi) trip
                </p>
                <p className="text-[13px] text-[#545454] dark:text-neutral-400 truncate">
                  {offer.dropoffAddress} · {offer.dropoffArea}
                </p>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={matchingId === offer.id}
          onClick={() => handleAction(offer)}
          className="w-full h-12 rounded-xl text-[16px] font-bold text-white bg-[#276EF1] hover:bg-[#1E5CD4] transition-all active:scale-[0.98] disabled:opacity-75 tabular-nums"
        >
          {matchingId === offer.id
            ? `Matching... (${matchingSecLeft}s)`
            : isQueuedSmartDropoff
            ? offer.isIntercity
              ? 'Accept Next Intercity Ride'
              : 'Accept Next Trip'
            : offer.isIntercity
            ? 'Accept Intercity Ride'
            : 'Accept'}
        </button>
      </div>
    </div>
  );
};
