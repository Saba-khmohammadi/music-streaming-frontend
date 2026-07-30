'use client';

import { FormEvent, Suspense, useState } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { requestPasswordReset } from '@/lib/api/auth';
import { decorativeArtists } from '@/data/decorativeArtists';

const getErrorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

function LoginContent() {
  const router = useRouter();
  const { login, registerListener, registerArtist } = useAuth();
  const [tab, setTab] = useState<'login' | 'listener' | 'artist' | 'reset'>('login');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('gold@example.com');
  const [loginPassword, setLoginPassword] = useState('Password123!');
  const mounted = true;
  const artists = decorativeArtists;

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    const ok = await login(String(form.get('email')), String(form.get('password')));
    setBusy(false);
    if (ok) router.push('/home');
    else setError('Invalid email or password. Use a seeded demo account from the README.');
  };

  const handleListener = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const passwordConfirm = String(form.get('confirm'));
    if (password !== passwordConfirm) { setBusy(false); setError('Password and confirmation do not match.'); return; }
    if (form.get('privacy') !== 'on') { setBusy(false); setError('You must accept the privacy policy.'); return; }
    try {
      await registerListener({
        displayName: String(form.get('displayName')),
        email: String(form.get('email')),
        password,
        passwordConfirm,
        birthDate: String(form.get('birthDate')),
        gender: String(form.get('gender')),
        privacyAccepted: true,
      });
      router.push('/home');
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  };

  const handleArtist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const passwordConfirm = String(form.get('confirm'));
    const sampleWorks = form.getAll('sampleFiles').filter((item): item is File => item instanceof File && item.size > 0);
    if (password !== passwordConfirm) { setBusy(false); setError('Password and confirmation do not match.'); return; }
    if (!sampleWorks.length) { setBusy(false); setError('Artist signup requires at least one sample file.'); return; }
    try {
      const user = await registerArtist({
        artistName: String(form.get('artistName')),
        biography: String(form.get('biography')).trim(),
        email: String(form.get('email')),
        password,
        passwordConfirm,
        sampleWorks,
      });
      router.push(user.verifiedArtist ? '/artist/manage' : '/profile');
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await requestPasswordReset(String(form.get('email')));
      setNotice(result.detail);
      setTab('login');
    } catch (reason) { setError(getErrorMessage(reason)); }
    finally { setBusy(false); }
  };

  return (
    <main className="auth-page">
      <section className="auth-panel">
      <aside className="auth-hero premium-gradient-hero" style={{ padding: '20px' }}>
          <div className="hero-content-wrapper">
            
            
            <div className="hero-brand">
              
              <h1 className="hero-title">
                Music<br />Streaming<br />Service
              </h1>
            </div>

            {/* بخش دایره‌های رو هم افتاده (Glassmorphism) */}
            <div className="hero-community-box" hidden-mobile>
            <div className="avatar-pile">
              {/* ✅ فقط در client رندر کن */}
              {mounted && artists.slice(0, 4).map((artist) => (
                <img 
                  key={artist.id} 
                  src={artist.avatarUrl || '/default-artist.png'}
                  alt={artist.name} 
                  title={artist.name}
                />
              ))}
              {mounted && artists.length > 4 && (
                <div className="avatar-more">+{artists.length - 4}K</div>
              )}
            </div>
              <div className="community-text">
                <strong>Join the movement</strong>
                <span>Connect with top artists & listeners worldwide.</span>
              </div>
            </div>

          </div>
        </aside>
        <div className="auth-body">
        <div className="tabs">
            <button 
              className={`tab ${tab === 'login' ? 'active' : ''}`} 
              onClick={() => setTab('login')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '600' }}
            >
              <i className="fas fa-sign-in-alt" style={{ fontSize: '16px' }}></i>
              
            </button>
            
            <button 
              className={`tab ${tab === 'listener' ? 'active' : ''}`} 
              onClick={() => setTab('listener')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '600' }}
            >
              <i className="fas fa-headphones" style={{ fontSize: '16px' }}></i>
              
            </button>
            
            <button 
              className={`tab ${tab === 'artist' ? 'active' : ''}`} 
              onClick={() => setTab('artist')}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '600' }}
            >
              <i className="fas fa-microphone-alt" style={{ fontSize: '16px' }}></i>
              
            </button>
          </div>

          {notice ? <div className="card" style={{ borderColor: 'rgba(16,185,129,.45)', marginBottom: 14 }}>{notice}</div> : null}
          {error ? <div className="card" style={{ borderColor: 'rgba(245,158,11,.4)', marginBottom: 14 }}>{error}</div> : null}

          {tab === 'login' ? (
            <form className="form" onSubmit={handleLogin}>
              <div className="form-row"><label className="label">Email</label><input className="input" name="email" type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required /></div>
              <div className="form-row"><label className="label">Password</label><input className="input" name="password" type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} required /></div>
              <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Enter the app'}</button>
              <button type="button" className="btn ghost block" onClick={() => setTab('reset')}>Forgot password</button>
              <div className="card" style={{ marginTop: 12 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>Demo artist accounts</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="btn ghost" onClick={() => { setLoginEmail('artist@example.com'); setLoginPassword('Password123!'); }}>Aurora Lane</button>
                  {artists.map((artist) => (
                    <button key={artist.id} type="button" className="btn ghost" onClick={() => { setLoginEmail(artist.email); setLoginPassword('Password123!'); }}>
                      {artist.name}
                    </button>
                  ))}
                </div>
                <small className="muted" style={{ display: 'block', marginTop: 8 }}>All demo artist accounts use Password123! and can upload tracks.</small>
              </div>
            </form>
          ) : null}

          {tab === 'listener' ? (
            <form className="form" onSubmit={handleListener}>
              <div className="form-grid">
                <div className="form-row"><label className="label">Display name</label><input className="input" name="displayName" required /></div>
                <div className="form-row"><label className="label">Email</label><input className="input" name="email" type="email" required /></div>
                <div className="form-row"><label className="label">Password</label><input className="input" name="password" type="password" required /></div>
                <div className="form-row"><label className="label">Confirm password</label><input className="input" name="confirm" type="password" required /></div>
                <div className="form-row"><label className="label">Birth date</label><input className="input" name="birthDate" type="date" required /></div>
                <div className="form-row"><label className="label">Gender</label><select className="select" name="gender"><option>Female</option><option>Male</option><option>Prefer not to say</option></select></div>
              </div>

              <label className="muted" style={{ display: 'block', margin: '14px 0', cursor: 'pointer' }}>
                <input name="privacy" type="checkbox" style={{ marginRight: '6px' }} /> 
                I accept the{' '}
                <button 
                  type="button" 
                  onClick={() => setPrivacyOpen(true)} 
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#3b82f6', 
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    font: 'inherit',
                    display: 'inline'
                  }}
                >
                  Privacy Policy
                </button>.
              </label>

              <button className="btn primary block" disabled={busy}>{busy ? 'Creating account…' : 'Sign up and enter'}</button>
            </form>
          ) : null}

          {tab === 'artist' ? (
            <form className="form" onSubmit={handleArtist}>
              <div className="form-row"><label className="label">Stage name</label><input className="input" name="artistName" required /></div>
              <div className="form-row"><label className="label">Email</label><input className="input" name="email" type="email" required /></div>
              <div className="form-row"><label className="label">Password</label><input className="input" name="password" type="password" minLength={8} required /></div>
              <div className="form-row"><label className="label">Confirm password</label><input className="input" name="confirm" type="password" minLength={8} required /></div>
              <div className="form-row">
                <label className="label">Sample audio files</label>
                <input className="input" name="sampleFiles" type="file" accept=".mp3,.wav,.flac,audio/mpeg,audio/wav,audio/x-wav,audio/flac,audio/x-flac" multiple required />
                <small className="muted">Choose one or more MP3, WAV, or FLAC samples. They are uploaded securely to the Django backend for review.</small>
              </div>
              <div className="form-row"><label className="label">Biography</label><textarea className="textarea" name="biography" placeholder="Write a short artist biography that will be shown on your artist profile" required /></div>
              <button className="btn primary block" disabled={busy}>{busy ? 'Submitting…' : 'Submit artist account request'}</button>
              <p className="muted">Your account stays pending until an admin or support agent reviews the uploaded sample and approves or rejects the request.</p>
            </form>
          ) : null}

          {tab === 'reset' ? (
            <form className="form" onSubmit={handleReset}>
              <div className="form-row"><label className="label">Account email</label><input className="input" name="email" type="email" required /></div>
              <p className="muted">A new numeric password will be emailed to this address and immediately replace the current password.</p>
              <button className="btn primary block" disabled={busy}>{busy ? 'Sending…' : 'Email new password'}</button>
              <button type="button" className="btn ghost block" onClick={() => setTab('login')}>Back to login</button>
            </form>
          ) : null}
        </div>
      </section>
      {privacyOpen ? (
        <Modal title="Privacy Policy" onClose={() => setPrivacyOpen(false)}>
          <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '560px' }}>
            <p className="page-description" style={{ fontSize: '13px', margin: 0 }}>
              This policy explains how Music Streaming Service handles your account details, listening activity, artist profiles, and app preferences while you use this demo music platform.
            </p>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>1. Information we collect</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                We may store the details you add to the app, including your name, email address, password, birth date, gender, selected role, followed artists, playlists, library items, notifications, and artist sample files, sample file names, and biography.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>2. How we use information</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                Your information is used to personalize the app experience, keep you signed in, show your library and following list, display artist followers, manage artist account requests, and make the demo features work correctly.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>3. Storage and security</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                Account data is stored by the Django backend. Passwords are securely hashed and never returned to the browser. Uploaded media is protected by role, ownership, and subscription permissions.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>4. Sharing and visibility</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                Profile and artist information may be visible inside the app where the feature requires it, such as artist pages, follower counts, playlists, and dashboard sections. We do not sell, rent, or share your demo data with third parties.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>5. Your choices and control</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                You can update your activity inside the app by following or unfollowing artists and changing your library actions. You can update or delete your account from the profile and settings pages. Backend preferences are synchronized across devices.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>6. Policy updates</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                The service includes backend payments, support messaging, analytics, and protected uploads. This policy should be reviewed whenever those services change.
              </p>
            </div>
          </div>
        </Modal>
      ) : null}
    </main>
  );
}


export default function LoginPage() {
  return (
    <Suspense fallback={<main className="auth-page"><div className="card">Preparing...</div></main>}>
      <LoginContent />
    </Suspense>
  );
}
