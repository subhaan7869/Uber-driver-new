import React from 'react';
import { Banknote, CheckCircle2, Clock, Route, TrendingUp, X } from 'lucide-react';
import { formatOnlineTimer } from '../utils/timeFormat';

export interface ShiftSummaryData {
  durationSec: number;
  tripsCompleted: number;
  grossEarned: number;
  milesDriven: number;
  estCosts: number;
  netProfit: number;
  acceptanceRate: number;
  cancellationRate: number;
  city: string;
}

interface ShiftSummaryModalProps {
  summary: ShiftSummaryData;
  onViewEarnings: () => void;
  onClose: () => void;
}

export const ShiftSummaryModal: React.FC<ShiftSummaryModalProps> = ({
  summary,
  onViewEarnings,
  onClose,
}) => {
  const durationLabel = formatOnlineTimer(summary.durationSec);
  const perHour =
    summary.durationSec >= 60
      ? summary.grossEarned / (summary.durationSec / 3600)
      : summary.grossEarned;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shift-summary-title"
    >
      <div className="bg-white/96 dark:bg-[#14151A]/96 backdrop-blur-xl w-full sm:max-w-[420px] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(20px,env(safe-area-inset-bottom,20px))] shadow-2xl border border-black/8 dark:border-white/10">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#05944F]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Shift ended · {summary.city}</span>
            </div>
            <h3
              id="shift-summary-title"
              className="text-[22px] font-extrabold tracking-tight text-black dark:text-white mt-0.5"
            >
              Shift Summary
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-full bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 flex items-center justify-center shrink-0 transition-colors"
            aria-label="Close shift summary"
          >
            <X className="w-5 h-5 text-black dark:text-white" />
          </button>
        </div>

        {/* Hero Net & Gross */}
        <div className="rounded-2xl bg-[#F6F7F9] dark:bg-white/5 border border-black/6 dark:border-white/8 p-4 mb-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-[#545454] dark:text-neutral-400">
                Session Earnings
              </p>
              <p className="text-[34px] font-extrabold tracking-tight text-black dark:text-white tabular-nums leading-tight mt-0.5">
                £{summary.grossEarned.toFixed(2)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-semibold text-[#545454] dark:text-neutral-400">
                Est. Net Profit
              </p>
              <p className="text-[20px] font-extrabold text-[#05944F] tabular-nums leading-tight mt-0.5">
                £{summary.netProfit.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-black/6 dark:border-white/8 flex items-center justify-between text-[12px] text-[#545454] dark:text-neutral-400 tabular-nums">
            <span>Est. fuel / energy: −£{summary.estCosts.toFixed(2)}</span>
            <span>Rate: £{perHour.toFixed(2)}/hr</span>
          </div>
        </div>

        {/* 3 Clean Metrics */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="rounded-2xl bg-[#F6F7F9] dark:bg-white/5 border border-black/6 dark:border-white/8 p-3">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#545454] dark:text-neutral-400">
              <Clock className="w-3.5 h-3.5" />
              <span>Online</span>
            </div>
            <p className="text-[16px] font-extrabold text-black dark:text-white tabular-nums mt-1">
              {durationLabel}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F6F7F9] dark:bg-white/5 border border-black/6 dark:border-white/8 p-3">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#545454] dark:text-neutral-400">
              <Banknote className="w-3.5 h-3.5" />
              <span>Trips</span>
            </div>
            <p className="text-[16px] font-extrabold text-black dark:text-white tabular-nums mt-1">
              {summary.tripsCompleted}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F6F7F9] dark:bg-white/5 border border-black/6 dark:border-white/8 p-3">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#545454] dark:text-neutral-400">
              <Route className="w-3.5 h-3.5" />
              <span>Distance</span>
            </div>
            <p className="text-[16px] font-extrabold text-black dark:text-white tabular-nums mt-1">
              {summary.milesDriven.toFixed(1)} mi
            </p>
          </div>
        </div>

        <p className="text-[12px] text-[#545454] dark:text-neutral-400 text-center tabular-nums mb-4">
          Acceptance {summary.acceptanceRate}% · Cancellation {summary.cancellationRate}%
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onViewEarnings}
            className="min-h-[46px] rounded-xl bg-[#F3F3F3] dark:bg-white/10 hover:bg-[#E5E5E5] dark:hover:bg-white/15 text-[13.5px] font-bold text-black dark:text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <TrendingUp className="w-4 h-4" />
            <span>View Earnings</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-xl bg-black dark:bg-[#276EF1] hover:bg-neutral-800 dark:hover:bg-[#1E5CD4] text-[13.5px] font-bold text-white flex items-center justify-center transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
