import React from 'react';
import { Banknote, CalendarClock, Home, Mail, Menu } from 'lucide-react';
import { MainTab } from '../types/driver';

interface BottomNavProps {
  activeTab: MainTab;
  unreadInboxCount: number;
  scheduledReserveCount?: number;
  onChangeTab: (tab: MainTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  unreadInboxCount,
  scheduledReserveCount = 0,
  onChangeTab,
}) => {
  const items: Array<{
    id: MainTab;
    label: string;
    icon: (active: boolean) => React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'home',
      label: 'Home',
      icon: (active) => (
        <Home
          className={`w-[22px] h-[22px] ${
            active
              ? 'text-black dark:text-white fill-black dark:fill-white'
              : 'text-[#6B6B6B] dark:text-neutral-400'
          }`}
        />
      ),
    },
    {
      id: 'reserve',
      label: 'Reserve',
      badge: scheduledReserveCount,
      icon: (active) => (
        <CalendarClock
          className={`w-[22px] h-[22px] ${
            active
              ? 'text-black dark:text-white stroke-[2.5]'
              : 'text-[#6B6B6B] dark:text-neutral-400'
          }`}
        />
      ),
    },
    {
      id: 'earnings',
      label: 'Earnings',
      icon: (active) => (
        <Banknote
          className={`w-[22px] h-[22px] ${
            active
              ? 'text-black dark:text-white stroke-[2.4]'
              : 'text-[#6B6B6B] dark:text-neutral-400'
          }`}
        />
      ),
    },
    {
      id: 'inbox',
      label: 'Inbox',
      badge: unreadInboxCount,
      icon: (active) => (
        <Mail
          className={`w-[22px] h-[22px] ${
            active
              ? 'text-black dark:text-white fill-black/15 dark:fill-white/20 stroke-[2.4]'
              : 'text-[#6B6B6B] dark:text-neutral-400'
          }`}
        />
      ),
    },
    {
      id: 'menu',
      label: 'Menu',
      icon: (active) => (
        <Menu
          className={`w-[22px] h-[22px] ${
            active
              ? 'text-black dark:text-white stroke-[2.6]'
              : 'text-[#6B6B6B] dark:text-neutral-400'
          }`}
        />
      ),
    },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="w-full bg-white/92 dark:bg-[#121318]/92 backdrop-blur-xl border-t border-black/6 dark:border-white/8 grid grid-cols-5 h-[62px] shrink-0 z-30"
    >
      {items.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChangeTab(item.id)}
            className="relative flex flex-col items-center justify-center gap-1 min-h-[44px] focus:outline-none active:scale-95 transition-all"
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-7 h-[2.5px] rounded-full bg-black dark:bg-[#276EF1]"
              />
            )}
            <div className="relative">
              {item.icon(active)}
              {item.badge && item.badge > 0 ? (
                <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#276EF1] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none shadow-xs">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              ) : null}
            </div>
            <span
              className={`text-[10.5px] leading-none tracking-tight whitespace-nowrap ${
                active
                  ? 'font-bold text-black dark:text-white'
                  : 'font-medium text-[#6B6B6B] dark:text-neutral-400'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
