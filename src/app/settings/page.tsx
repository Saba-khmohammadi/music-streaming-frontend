'use client';

import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { checkout, currentSubscription, listPayments, listPlans, paymentStatus } from '@/lib/api/subscriptions';
import { formatCurrency } from '@/lib/format';
import { playSystemSound } from '@/lib/systemSound';
import { displaySubscriptionLabel, subscriptionLabels } from '@/lib/rules';
import type { CurrentSubscription, PaymentTransaction, SubscriptionPlan, SubscriptionTier } from '@/types/domain';

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, updatePreferences, deleteCurrentAccount, refreshSession } = useAuth();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(null);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [duration, setDuration] = useState<1 | 3 | 6 | 12>(1);
  const [savedMessage, setSavedMessage] = useState('');
  const [error, setError] = useState('');
  const [selectedSound, setSelectedSound] = useState<'soft' | 'classic' | 'off'>('soft');

  useEffect(() => {
    if (!currentUser) return;
    setSelectedSound(currentUser.preferences.systemSound);
    void Promise.all([listPlans(), currentSubscription(), listPayments()])
      .then(([nextPlans, nextSubscription, nextPayments]) => {
        setPlans(nextPlans);
        setSubscription(nextSubscription);
        setPayments(nextPayments);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load subscription information.'));
  }, [currentUser?.id, currentUser?.preferences.systemSound]);

  useEffect(() => {
    const transactionId = searchParams.get('transaction');
    const fallbackStatus = searchParams.get('status') || searchParams.get('payment');
    if (!transactionId) {
      if (fallbackStatus) setSavedMessage(`Payment result: ${fallbackStatus}.`);
      return;
    }
    void Promise.all([paymentStatus(transactionId), currentSubscription(), listPayments(), refreshSession()])
      .then(([transaction, nextSubscription, nextPayments]) => {
        setSavedMessage(`Payment result: ${transaction.status}.`);
        setSubscription(nextSubscription);
        setPayments(nextPayments);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not verify payment result.'));
  }, [refreshSession, searchParams]);

  if (!currentUser) return <AppShell><div /></AppShell>;
  const language = currentUser.preferences.language;
  const currentTier: SubscriptionTier = subscription?.plan.code ?? currentUser.subscription;
  const planByCode = (code: SubscriptionTier) => plans.find((plan) => plan.code === code);
  const canUpgrade = currentUser.role === 'listener' && currentTier !== 'gold';

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const nextLanguage = form.get('language') as 'fa' | 'en';
    try {
      await updatePreferences({
        notificationLimit: Number(form.get('notificationLimit')),
        systemSound: selectedSound,
        language: nextLanguage,
      });
      setSavedMessage(nextLanguage === 'fa' ? 'تنظیمات ذخیره شد و زبان برنامه تغییر کرد.' : 'Settings saved and synchronized.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save settings.');
    }
  };

  const handlePlan = async (tier: Exclude<SubscriptionTier, 'base'>) => {
    setError('');
    const allowed = currentTier === 'base' ? ['silver', 'gold'] : currentTier === 'silver' ? ['gold'] : [];
    if (!allowed.includes(tier)) {
      setError('Only an upgrade to a higher subscription plan is allowed.');
      return;
    }
    try {
      const result = await checkout(tier, duration);
      window.location.assign(result.redirectUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Checkout could not be started.');
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Delete the current account? This action cannot be undone.')) return;
    await deleteCurrentAccount();
    router.push('/login');
  };

  return (
    <AppShell>
      <PageHeader title="App Settings" description="Manage notification limits, system sound, language, account deletion, and subscription changes." />
      {savedMessage ? <div className="badge success" style={{ marginBottom: 16 }}>{savedMessage}</div> : null}
      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}

      <div className="grid cols-2">
        <section className="card">
          <h2>User preferences</h2>
          <form className="form" onSubmit={saveSettings} key={language}>
            <div className="form-row"><label className="label">Daily notification limit</label><input className="input" name="notificationLimit" type="number" defaultValue={currentUser.preferences.notificationLimit} min={0} max={100} /></div>
            <div className="form-row">
              <label className="label">System sound</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <select className="select" name="systemSound" value={selectedSound} onChange={(event) => setSelectedSound(event.target.value as typeof selectedSound)}>
                  <option value="soft">Soft</option><option value="classic">Classic</option><option value="off">Off</option>
                </select>
                <button className="btn" type="button" onClick={() => void playSystemSound(selectedSound)} disabled={selectedSound === 'off'}>Preview</button>
              </div>
            </div>
            <div className="form-row"><label className="label">Language</label><select className="select" name="language" defaultValue={language}><option value="fa">Persian / فارسی</option><option value="en">English</option></select></div>
            <button className="btn primary">Save Settings</button>
          </form>
        </section>

        <section className="card highlight">
          <h2>Current Subscription</h2>
          <p className="page-title" style={{ fontSize: 34 }}>{displaySubscriptionLabel(currentTier, language)}</p>
          <p className="muted">Status: {subscription?.status || 'active'}</p>
          <p className="muted">Expires: {subscription?.endAt ? new Date(subscription.endAt).toLocaleString() : 'No expiry'}</p>
          {canUpgrade ? (
            <button className="btn primary" onClick={() => setUpgradeOpen(true)}>
              {currentTier === 'silver' ? 'Upgrade to Gold' : 'Upgrade subscription'}
            </button>
          ) : (
            <div className="badge success" style={{ marginTop: 14 }}>{currentUser.role === 'listener' ? 'Gold is the highest available plan.' : 'Subscription purchases are available to listener accounts only.'}</div>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: 18 }}>
        <h2>Payment transactions</h2>
        {payments.length === 0 ? <p className="muted">No payment transaction has been created yet.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Date</th><th>Plan</th><th>Period</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
              <tbody>{payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{new Date(payment.createdAt).toLocaleString()}</td>
                  <td>{payment.plan}</td>
                  <td>{payment.durationMonths} month(s)</td>
                  <td>{formatCurrency(payment.amount)}</td>
                  <td><span className={`badge ${payment.status === 'successful' ? 'success' : payment.status === 'pending' ? 'warning' : 'danger'}`}>{payment.status}</span></td>
                  <td>{payment.referenceId || '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <h2>Delete Account</h2>
        <p className="muted">The backend safely deactivates the account and revokes access.</p>
        <button className="btn danger" onClick={() => void deleteAccount()}>Delete user account</button>
      </section>

      {upgradeOpen && canUpgrade ? (
        <Modal title={currentTier === 'silver' ? 'Upgrade to Gold' : 'Choose Subscription'} onClose={() => setUpgradeOpen(false)}>
          <div className="form-row" style={{ marginBottom: 14 }}>
            <label className="label">Billing period</label>
            <select className="select" value={duration} onChange={(event) => setDuration(Number(event.target.value) as typeof duration)}>
              <option value={1}>1 month</option>
              <option value={3}>3 months</option>
              <option value={6}>6 months</option>
              <option value={12}>12 months</option>
            </select>
          </div>
          <div className={`grid ${currentTier === 'base' ? 'cols-2' : ''}`}>
            {currentTier === 'base' ? (
              <button className="card" onClick={() => void handlePlan('silver')}>
                <h3>{subscriptionLabels.silver}</h3>
                <p className="muted">{formatCurrency((planByCode('silver')?.monthlyPrice ?? 0) * duration)} total, downloads and profile image</p>
              </button>
            ) : null}
            <button className="card highlight" onClick={() => void handlePlan('gold')}>
              <h3>{subscriptionLabels.gold}</h3>
              <p className="muted">{formatCurrency((planByCode('gold')?.monthlyPrice ?? 0) * duration)} total, early access and analytics</p>
            </button>
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}

export default function SettingsPage() {
  return <Suspense fallback={<main className="auth-page"><div className="card">Preparing settings…</div></main>}><SettingsContent /></Suspense>;
}
