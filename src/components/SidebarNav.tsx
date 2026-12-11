import React from 'react';
import { JORDAN_AVATAR } from '../data/events';
import { MediaImage } from './MediaImage';

export type NavTab = 'discover' | 'schedule' | 'payments' | 'cart' | 'profile';

interface SidebarNavProps {
  activeTab: NavTab;
  cartCount: number;
  userCity: string;
  userName?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (tab: NavTab) => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  cartCount,
  userCity,
  userName,
  mobileOpen,
  onCloseMobile,
  onNavigate,
}) => {
  const displayName = userName?.trim() || 'Aarav';
  const navItems: { id: NavTab; label: string; icon: string }[] = [
    { id: 'discover', label: 'Discover', icon: 'explore' },
    { id: 'schedule', label: 'Schedule', icon: 'calendar_month' },
    { id: 'payments', label: 'Payments', icon: 'receipt_long' },
    { id: 'cart', label: 'Cart', icon: 'shopping_bag' },
    { id: 'profile', label: 'Profile', icon: 'person' },
  ];

  const handleSelect = (tab: NavTab) => {
    onNavigate(tab);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="w-60 h-full bg-surface border-r border-line flex flex-col justify-between p-6">
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => handleSelect('discover')}
            className="flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            <span
              className="material-symbols-outlined text-[24px] text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              confirmation_number
            </span>
            <span className="font-headline text-headline-sm text-ink tracking-tight whitespace-nowrap shrink-0">
              TicketWave
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden w-8 h-8 rounded bg-surface-2 text-ink-2 hover:text-ink flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="px-4 font-label text-label-md text-ink-2 uppercase tracking-wider">
            Navigate
          </span>
          <nav aria-label="Main menu">
            <ul className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-4 px-4 py-2 rounded transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        isActive
                          ? 'bg-primary-soft text-on-primary-soft'
                          : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-4 min-w-0">
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            isActive ? 'text-primary' : ''
                          }`}
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <span className="font-label text-label-lg whitespace-nowrap shrink-0">
                          {item.label}
                        </span>
                      </span>
                      {item.id === 'cart' && cartCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-label text-label-md tabular-nums shrink-0">
                          {cartCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>

      <button
        type="button"
        onClick={() => handleSelect('profile')}
        className="pt-4 border-t border-line flex items-center gap-2.5 px-2 text-left hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      >
        <MediaImage
          src={JORDAN_AVATAR}
          alt={displayName}
          fallbackIcon="person"
          className="w-9 h-9 rounded-full object-cover border border-line shrink-0"
        />
        <div className="flex flex-col min-w-0">
          <span className="font-label text-label-lg text-ink truncate">{displayName}</span>
          <span className="font-body text-body-sm text-ink-2 truncate">{userCity}</span>
        </div>
      </button>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0 min-h-screen sticky top-0 self-start h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
};
