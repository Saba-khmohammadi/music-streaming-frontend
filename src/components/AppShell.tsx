'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { navItemsForRole } from '@/lib/rules';
import { playSystemSound, registerSystemSoundUnlock } from '@/lib/systemSound';
import { listNotifications } from '@/lib/api/notifications';
import type { AppNotification } from '@/types/domain';
import MiniPlayer from './MiniPlayer';
import RequireAuth from './RequireAuth';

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
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const previousVisibleUnreadIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser) return;
    registerSystemSoundUnlock();
    let cancelled = false;

    const refreshNotifications = async () => {
      try {
        const nextNotifications = await listNotifications();
        if (cancelled) return;
        const unreadItems = nextNotifications.filter((item) => !item.isRead);
        const nextVisibleUnreadIds = new Set(unreadItems.map((item) => item.id));
        const newUnreadItems = unreadItems.filter((item) => !previousVisibleUnreadIds.current.has(item.id));
        const hasNewVisibleUnread = newUnreadItems.length > 0;
        setNotifications(nextNotifications);
        if (hasNewVisibleUnread) void playSystemSound(currentUser.preferences.systemSound);
        if (newUnreadItems.some((item) => item.type === 'verification')) {
          window.dispatchEvent(new Event('verification-requests-refresh'));
        }
        previousVisibleUnreadIds.current = nextVisibleUnreadIds;
      } catch {
        // The page itself shows API errors; notification polling stays non-blocking.
      }
    };

    void refreshNotifications();
    const timer = window.setInterval(refreshNotifications, 20000);
    const handleRefresh = () => void refreshNotifications();
    window.addEventListener('notifications-refresh', handleRefresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('notifications-refresh', handleRefresh);
    };
  }, [currentUser?.id, currentUser?.preferences.systemSound]);

  if (!currentUser) return null;

  const unreadNotifications = notifications.some((item) => !item.isRead);
  const language = currentUser.preferences.language;
  const navItems = navItemsForRole(currentUser.role, language).filter(
    (item) =>
      item.href !== '/profile' &&
      item.href !== '/settings' &&
      (item.href !== '/artist/manage' || Boolean(currentUser.verifiedArtist))
  );

  const handleLogout = async () => {
    await logout();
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
                        router.push(`/dashboard?section=${sub.id}`);
                        window.dispatchEvent(new CustomEvent('change-admin-section', { detail: sub.id }));
                        setOpen(false);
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
              <img src={currentUser.avatarUrl || '/icons/icon-192.svg'} alt="profile" className="avatar-img" />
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