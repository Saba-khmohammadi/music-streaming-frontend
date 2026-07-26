'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { deleteNotification, listNotifications, markAllRead, markRead as markReadApi } from '@/lib/api/notifications';
import { formatDate } from '@/lib/format';
import type { AppNotification } from '@/types/domain';

export default function NotificationsPage() {
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    try { setNotifications(await listNotifications()); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load notifications.'); }
  };

  useEffect(() => { void load(); }, []);
  if (!currentUser) return <AppShell><div /></AppShell>;

  const markRead = async (id: string) => {
    try {
      const updated = await markReadApi(id);
      setNotifications((items) => items.map((item) => item.id === updated.id ? updated : item));
      window.dispatchEvent(new Event('notifications-refresh'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not mark notification.'); }
  };

  const deleteItem = async (id: string) => {
    try {
      await deleteNotification(id);
      setNotifications((items) => items.filter((item) => item.id !== id));
      window.dispatchEvent(new Event('notifications-refresh'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not delete notification.'); }
  };

  const readAll = async () => {
    try {
      await markAllRead();
      setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
      window.dispatchEvent(new Event('notifications-refresh'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update notifications.'); }
  };

  return (
    <AppShell>
      <PageHeader
        title="Notifications"
        description="Unread notifications are highlighted, with actions to read all, delete, and navigate directly."
        actions={<button className="btn-interactive approve" style={{ height: 40, padding: '0 16px', fontSize: 13 }} onClick={() => void readAll()}><i className="fas fa-check-double"></i> Read all notifications</button>}
      />
      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}
      {!notifications.length ? (
        <EmptyState title="No notifications" description="This section will update when a new notification arrives." />
      ) : (
        <div className="grid" style={{ gap: 14 }}>
          {notifications.map((item) => (
            <article key={item.id} className={`premium-notification-card ${item.isRead ? 'read' : 'unread'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ color: '#fff', fontSize: 16 }}>{item.title}</strong>
                    <span className={`notif-status-tag ${item.isRead ? 'read' : 'unread'}`}>{item.isRead ? 'Read' : 'Unread'}</span>
                  </div>
                  <p className="muted" style={{ margin: '8px 0 12px 0', fontSize: 14, lineHeight: 1.6 }}>{item.message}</p>
                  <small className="muted" style={{ fontSize: 12, opacity: 0.5 }}>{formatDate(item.createdAt)}</small>
                </div>
                <div className="notif-action-cluster" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {item.link ? <Link className="notif-mini-btn view" href={item.link} title="View Details"><i className="fas fa-external-link-alt"></i></Link> : null}
                  {!item.isRead ? <button className="notif-mini-btn check" onClick={() => void markRead(item.id)} title="Mark as Read"><i className="fas fa-check"></i></button> : null}
                  <button className="notif-mini-btn delete" onClick={() => void deleteItem(item.id)} title="Delete Notification"><i className="fas fa-trash-alt"></i></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
