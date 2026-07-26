'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { formatDate } from '@/lib/format';
import { addTicketMessage, createTicket as createTicketApi, listTickets } from '@/lib/api/tickets';
import type { Ticket, UserPreferences } from '@/types/domain';

type Language = UserPreferences['language'];

const statusLabels: Record<Language, Record<Ticket['status'], string>> = {
  fa: { open: 'باز', answered: 'پاسخ داده شده', closed: 'بسته شده' },
  en: { open: 'Open', answered: 'Answered', closed: 'Closed' },
};

const supportText = {
  fa: {
    title: 'چت پشتیبانی', description: 'از این بخش می‌توانید به پشتیبان پیام بدهید و پاسخ‌های ارسال‌شده را ببینید.', newTicket: 'شروع گفت‌وگوی جدید',
    subject: 'موضوع پیام', subjectPlaceholder: 'مثلاً مشکل اشتراک، پخش آهنگ یا حساب هنرمند', message: 'متن پیام', messagePlaceholder: 'پیام خود را برای پشتیبانی بنویسید...',
    create: 'ارسال پیام به پشتیبان', conversations: 'گفت‌وگوهای من', noTicketsTitle: 'هنوز پیامی برای پشتیبان ارسال نکرده‌اید', noTicketsDescription: 'اولین پیام را از فرم سمت چپ ارسال کنید.',
    selectedChat: 'جزئیات گفت‌وگو', chooseTicket: 'یک گفت‌وگو را انتخاب کنید', chooseTicketDescription: 'برای دیدن پیام‌ها و پاسخ‌ها روی یکی از تیکت‌ها کلیک کنید.',
    support: 'پشتیبان', you: 'شما', status: 'وضعیت', reply: 'پاسخ/پیام جدید', replyPlaceholder: 'ادامه گفت‌وگو را اینجا بنویسید...', sendReply: 'ارسال پیام',
    closedNotice: 'این گفت‌وگو بسته شده است. برای موضوع جدید، تیکت جدید بسازید.',
  },
  en: {
    title: 'Support Chat', description: 'Send a message to support and view replies from the support team in one place.', newTicket: 'Start a new conversation',
    subject: 'Subject', subjectPlaceholder: 'For example: subscription, playback, or artist account issue', message: 'Message', messagePlaceholder: 'Write your message to support...',
    create: 'Send message to support', conversations: 'My conversations', noTicketsTitle: 'You have not sent any support messages yet', noTicketsDescription: 'Use the form on the left to send your first message.',
    selectedChat: 'Conversation details', chooseTicket: 'Select a conversation', chooseTicketDescription: 'Click one of your tickets to view messages and replies.',
    support: 'Support', you: 'You', status: 'Status', reply: 'Reply / new message', replyPlaceholder: 'Continue the conversation here...', sendReply: 'Send message',
    closedNotice: 'This conversation is closed. Create a new ticket for a new topic.',
  },
} satisfies Record<Language, Record<string, string>>;

export default function SupportPage() {
  const { currentUser } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [createdNotice, setCreatedNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void listTickets().then(setTickets).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load tickets.'));
  }, []);

  const language = currentUser?.preferences.language ?? 'en';
  const t = supportText[language];
  const statusLabel = statusLabels[language];
  const myTickets = useMemo(() => tickets, [tickets]);
  const selectedTicket = myTickets.find((ticket) => ticket.id === selectedTicketId) ?? myTickets[0];

  if (!currentUser) return <AppShell><div /></AppShell>;

  const createTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subject = String(form.get('subject') ?? '').trim();
    const body = String(form.get('message') ?? '').trim();
    if (!subject || !body) return;
    try {
      const created = await createTicketApi(subject, body);
      setTickets((items) => [created, ...items]);
      setSelectedTicketId(created.id);
      setCreatedNotice(subject);
      event.currentTarget.reset();
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create ticket.'); }
  };

  const sendMessage = async () => {
    const body = reply.trim();
    if (!selectedTicket || !body || selectedTicket.status === 'closed') return;
    try {
      const updated = await addTicketMessage(selectedTicket.id, body);
      setTickets((items) => items.map((ticket) => ticket.id === updated.id ? updated : ticket));
      setReply('');
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send message.'); }
  };

  return (
    <AppShell>
      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}
      {/* هدر صفحه با ساختار تراز شده */}
      <div className="verification-header-zone" style={{ marginBottom: '28px' }}>
        <h1 className="page-title" style={{ fontWeight: 800, letterSpacing: '-1px' }}>{t.title}</h1>
        <p className="muted" style={{ margin: '4px 0 0 0', fontSize: '14px', opacity: 0.6 }}>{t.description}</p>
      </div>

      {/* 🌟 اعمال گرید اختصاصی پشتیبانی برای مهار تداخل موبایل */}
      <div className="grid cols-2 premium-support-grid">
        
        {/* باکس سمت چپ: فرم ارسال پیام */}
        <section className="card premium-support-card">
          <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>{t.newTicket}</h2>
          <form className="form" onSubmit={createTicket}>
            <div className="form-row" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label className="label premium-label">{t.subject}</label>
              <input className="input premium-glass-input" name="subject" placeholder={t.subjectPlaceholder} required />
            </div>
            <div className="form-row" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <label className="label premium-label">{t.message}</label>
              <textarea className="textarea premium-glass-textarea" name="message" placeholder={t.messagePlaceholder} required />
            </div>
            
            {/* 🌟 استفاده از دکمه نئونی و لوکس جدیدمان */}
            <button className="premium-action-submit-btn" type="submit" style={{ marginTop: '8px', width: '100%' }}>
              <i className="fas fa-paper-plane"></i> {t.create}
            </button>
            {createdNotice ? <span className="badge success" style={{ marginTop: '10px', display: 'inline-block' }}>{createdNotice}</span> : null}
          </form>
        </section>

        {/* باکس سمت راست: لیست مکالمات */}
        <section className="card premium-support-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#fff', margin: 0 }}>{t.conversations}</h2>
            <span className="badge" style={{ background: 'rgba(6, 182, 212, 0.1)', borderColor: 'rgba(6, 182, 212, 0.2)', color: '#22d3ee', fontVariantNumeric: 'tabular-nums' }}>{myTickets.length}</span>
          </div>

          {!myTickets.length ? (
            <div className="premium-empty-inside-box">
              <div className="empty-icon-glow" style={{ width: '48px', height: '48px', fontSize: '18px', marginBottom: '14px' }}>
                <i className="fas fa-comments"></i>
              </div>
              <strong style={{ color: '#fff', fontSize: '15px', display: 'block', marginBottom: '4px' }}>{t.noTicketsTitle}</strong>
              <p className="muted" style={{ margin: 0, fontSize: '12.5px' }}>{t.noTicketsDescription}</p>
            </div>
          ) : (
            <div className="dashboard-menu">
              {myTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  className={`dashboard-menu-item ${selectedTicket?.id === ticket.id ? 'active' : ''}`}
                  type="button"
                  onClick={() => setSelectedTicketId(ticket.id)}
                >
                  <span>{ticket.subject}</span>
                  <small>{ticket.id} · {formatDate(ticket.createdAt)} · {statusLabel[ticket.status]}</small>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* بخش پایینی: نمایش جزئیات چت */}
      <section className="card premium-support-card" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>{t.selectedChat}</h2>
        {selectedTicket ? (
          <div className="chatbox">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '16px' }}>
              <div>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 700 }}>{selectedTicket.subject}</h3>
                <p className="muted" style={{ margin: 0, fontSize: '13px' }}>{selectedTicket.id} · {formatDate(selectedTicket.createdAt)}</p>
              </div>
              {/* بج وضعیت نقطه درخشان ادمین */}
              <span className={`ticket-status-dot ${selectedTicket.status === 'closed' ? 'closed' : 'open'}`}>
                {statusLabel[selectedTicket.status]}
              </span>
            </div>

            {/* حباب‌های مدرن چت‌باکس */}
            <div className="chat-messages">
              {selectedTicket.messages.map((message, index) => (
                <div className={`chat-message-bubble ${message.from === 'support' ? 'support' : 'user'}`} key={`${message.createdAt}-${index}`}>
                  <div className="bubble-meta">
                    <strong>{message.from === 'support' ? t.support : t.you}</strong>
                    <small>{formatDate(message.createdAt)}</small>
                  </div>
                  <p style={{ marginTop: '6px' }}>{message.body}</p>
                </div>
              ))}
            </div>

            {selectedTicket.status === 'closed' ? (
              <span className="badge warning" style={{ width: '100%', justifyContent: 'center', padding: '10px' }}>{t.closedNotice}</span>
            ) : (
              <div className="form-row" style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                <label className="label premium-label">{t.reply}</label>
                <textarea className="textarea premium-glass-textarea" style={{ minHeight: '100px' }} value={reply} onChange={(event) => setReply(event.target.value)} placeholder={t.replyPlaceholder} />
                
                <button className="premium-action-submit-btn" type="button" disabled={!reply.trim()} onClick={() => void sendMessage()} style={{ alignSelf: 'flex-end', minWidth: '160px' }}>
                  <i className="fas fa-paper-plane"></i> {t.sendReply}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="premium-empty-inside-box">
            <div className="empty-icon-glow" style={{ width: '48px', height: '48px', fontSize: '18px', marginBottom: '14px' }}>
              <i className="fas fa-comment-alt"></i>
            </div>
            <strong style={{ color: '#fff', fontSize: '15px', display: 'block', marginBottom: '4px' }}>{t.chooseTicket}</strong>
            <p className="muted" style={{ margin: 0, fontSize: '12.5px' }}>{t.chooseTicketDescription}</p>
          </div>
        )}
      </section>
    </AppShell>
  );
}
