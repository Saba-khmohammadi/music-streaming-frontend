'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { navItemsForRole } from '@/lib/rules';
import { getCollection } from '@/lib/storage';
import { syncExpiredEarlyAccess } from '@/lib/earlyAccess';
import { processReleaseNotifications } from '@/lib/releaseNotifications';
import { playSystemSound, registerSystemSoundUnlock } from '@/lib/systemSound';
import type { AppNotification, User } from '@/types/domain';
import MiniPlayer from './MiniPlayer';
import RequireAuth from './RequireAuth';

const isNotificationVisibleForUser = (item: AppNotification, user: User) => {
  if (item.userId) return item.userId === user.id;
  return item.role === 'all' || item.role === user.role;
};

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <Shell>{children}</Shell>
    </RequireAuth>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { currentUser, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => getCollection('notifications') as AppNotification[]);
  const previousVisibleUnreadIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser) return;

    registerSystemSoundUnlock();

    const syncReleasesAndNotifications = () => {
      syncExpiredEarlyAccess();
      processReleaseNotifications();
    };

    const getVisibleUnreadIds = (items: AppNotification[]) =>
      new Set(
        items
          .filter((item) => isNotificationVisibleForUser(item, currentUser))
          .filter((item) => !item.isRead)
          .map((item) => item.id),
      );

    previousVisibleUnreadIds.current = getVisibleUnreadIds(getCollection('notifications') as AppNotification[]);

    const handleNotificationUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (detail?.key && detail.key !== 'notifications' && detail.key !== 'reset') return;

      const nextNotifications = getCollection('notifications') as AppNotification[];
      const nextVisibleUnreadIds = getVisibleUnreadIds(nextNotifications);
      const hasNewVisibleUnread = Array.from(nextVisibleUnreadIds).some(
        (id) => !previousVisibleUnreadIds.current.has(id),
      );

      setNotifications(nextNotifications);
      previousVisibleUnreadIds.current = nextVisibleUnreadIds;

      if (hasNewVisibleUnread) {
        void playSystemSound(currentUser.preferences.systemSound);
      }
    };

    window.addEventListener('storage-update', handleNotificationUpdate);
    syncReleasesAndNotifications();
    const releaseTimer = window.setInterval(syncReleasesAndNotifications, 1000);

    return () => {
      window.clearInterval(releaseTimer);
      window.removeEventListener('storage-update', handleNotificationUpdate);
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.preferences.systemSound]);

  if (!currentUser) return null;

  const isVisibleNotification = (item: AppNotification) => isNotificationVisibleForUser(item, currentUser);

  const unreadNotifications = notifications.some((item) => !item.isRead && isVisibleNotification(item));
  const language = currentUser.preferences.language;
  const navItems = navItemsForRole(currentUser.role, language).filter(
    (item) => item.href !== '/profile' && item.href !== '/settings'
  );

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  

  const Nav = () => {
    // Admin and support both see the same dashboard sections. The dashboard page controls which actions each role can perform.
    const adminSubItems = [
      { id: 'verification', label: language === 'fa' ? 'درخواست‌های تایید' : 'Verification requests' },
      { id: 'tickets', label: language === 'fa' ? 'تیکت‌های پشتیبانی' : 'Support tickets' },
      { id: 'audit', label: language === 'fa' ? 'حسابرسی' : 'Audit' },
      { id: 'pricing', label: language === 'fa' ? 'اشتراک‌ها و گزارش‌ها' : 'Subscriptions and reports' },
    ];

    return (
      
      <nav className="premium-nav-list">
        {navItems.map((item) => {
          const isNotifications = item.href === '/notifications';

          if (isNotifications && (currentUser.role === 'admin' || currentUser.role === 'support')) {
            return null;
          }

          const isAdminMenu = item.href === '/dashboard' || item.href === '/admin'; 
          const isActive = pathname.startsWith(item.href);

          const displayLabel = item.label;

          return (
            <div key={item.href} className="nav-item-group" style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
              <Link 
                href={item.href} 
                className={`premium-nav-link ${isActive ? 'active' : ''}`} 
                onClick={() => {
                  setOpen(false);
                  if (isAdminMenu) {
                    setIsAdminMenuOpen(!isAdminMenuOpen); 
                  }
                }}
              >
                <span className="nav-label-wrapper" style={{ display: 'flex', alignItems: 'center', width: '100%', justifyContent: 'space-between' }}>
                  <span className="nav-text">{displayLabel}</span>
                  {isNotifications && unreadNotifications ? <span className="notif-dot-glow" /> : null}
                  
                  {isAdminMenu && (
                    <i className={`fas fa-chevron-${isAdminMenuOpen ? 'up' : 'down'}`} style={{ fontSize: '10px', opacity: 0.5 }}></i>
                  )}
                </span>
              </Link>

              {isAdminMenu && isAdminMenuOpen && (
                <div className="sidebar-sub-menu">
                  {adminSubItems.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('change-admin-section', { detail: sub.id }));
                        router.push('/dashboard');
                      }}
                      className="sidebar-sub-item"
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="premium-app-layout">
      <aside className={`sidebar ${open ? 'mobile-show' : ''}`}>
        <div className="brand-zone">
          <div className="brand-logo-glow">
            <i className="fas fa-music"></i>
          </div>
          <span className="brand-text">MusicStream</span>
        </div>
        <Nav />
      </aside>

      <main className="main-area">
        <header className="premium-topbar">
          <button className="mobile-toggle-btn" onClick={() => setOpen(!open)}>
            <i className={`fas ${open ? 'fa-times' : 'fa-bars'}`}></i>
          </button>
          <div style={{ flexGrow: 1 }} />
          <div className="topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '40px' }}></div>
          <button 
            className="btn ghost" 
            onClick={() => router.push('/support')} 
            title="Support"
            style={{ 
              padding: '0', 
              borderRadius: '50%', 
              width: '42px', 
              height: '42px', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            }}
          >
            <i className="fas fa-headset"></i> 
          </button>
          <div className="profile-menu-container">
            <button 
              className="user-profile-pill" 
              onClick={() => setIsProfileOpen(!isProfileOpen)}
            >
              <img src={currentUser.avatarUrl} alt="profile" className="avatar-img" />
              <span className="user-name">{currentUser.displayName}</span>
              <i className={`fas fa-chevron-${isProfileOpen ? 'up' : 'down'} profile-chevron`}></i>
            </button>

            {isProfileOpen && (
              <div className="profile-dropdown-glass" onClick={() => setIsProfileOpen(false)}>
                <Link href="/profile" className="dropdown-item">
                  <i className="fas fa-user"></i> {language === 'fa' ? 'پروفایل' : 'Profile'}
                </Link>
                <Link href="/settings" className="dropdown-item">
                  <i className="fas fa-cog"></i> {language === 'fa' ? 'تنظیمات' : 'Settings'}
                </Link>
                
                <div className="dropdown-divider"></div>
                
                <button onClick={handleLogout} className="dropdown-item danger">
                  <i className="fas fa-sign-out-alt"></i> {language === 'fa' ? 'خروج' : 'Log out'}
                </button>
              </div>
            )}
          </div>
        </header>

        {open && <div className="mobile-nav-backdrop" onClick={() => setOpen(false)} />}
        <div className="content-area">{children}</div>
      </main>
      <MiniPlayer />
    </div>
  );
}