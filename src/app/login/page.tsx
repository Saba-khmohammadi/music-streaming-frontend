'use client';

import { FormEvent, Suspense, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { saveMediaFile } from '@/lib/mediaStorage';
import { getCollection } from '@/lib/storage';
import type { Artist, ArtistSampleWork } from '@/types/domain';

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

function LoginContent() {
  const router = useRouter();
  const { login, registerListener, registerArtist } = useAuth();
  const [tab, setTab] = useState<'login' | 'listener' | 'artist' | 'reset'>('login');
  const [error, setError] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  
  // ✅ State با مقدار اولیه خالی و mounted guard
  const [artists, setArtists] = useState<Artist[]>([]);
  const [mounted, setMounted] = useState(false);

  // ✅ دریافت دیتا فقط در client
  useEffect(() => {
    setArtists(getCollection('artists') as Artist[]);
    setMounted(true);
  }, []);

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const ok = login(String(form.get('email')), String(form.get('password')));
    if (!ok) {
      setError('Invalid email or password. Use the sample accounts in the README.');
      return;
    }
    router.push('/home');
  };

  const handleListener = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const confirm = String(form.get('confirm'));
    if (password !== confirm) {
      setError('Password and confirmation do not match.');
      return;
    }
    if (form.get('privacy') !== 'on') {
      setError('You must accept the privacy policy.');
      return;
    }
    try {
      registerListener({
        displayName: String(form.get('displayName')),
        email: String(form.get('email')),
        password,
        birthDate: String(form.get('birthDate')),
        gender: String(form.get('gender')),
        privacyAccepted: true
      });
      router.push('/home');
    } catch (error) {
      setError(getErrorMessage(error));
    }
  };

  const handleArtist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const sampleFiles = form
      .getAll('sampleFiles')
      .filter((item): item is File => item instanceof File && Boolean(item.name));
    const sampleWorks = sampleFiles.map((file) => file.name);
    const biography = String(form.get('biography')).trim();

    if (!sampleWorks.length) {
      setError('Artist signup requires at least one MP3 sample file.');
      return;
    }

    if (!biography) {
      setError('Artist signup requires a biography.');
      return;
    }

    try {
      const sampleWorkFiles: ArtistSampleWork[] = await Promise.all(
        sampleFiles.map(async (file) => ({
          name: file.name,
          fileUrl: await saveMediaFile(file, 'audio'),
          mimeType: file.type,
          size: file.size
        }))
      );

      registerArtist({
        email: String(form.get('email')),
        password: String(form.get('password')),
        artistName: String(form.get('artistName')),
        biography,
        sampleWorks,
        sampleWorkFiles
      });
      router.push('/home');
    } catch (error) {
      setError(getErrorMessage(error));
    }
  };

  const handleReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('Password recovery link is mocked; no email will be sent.');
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

          {error ? <div className="card" style={{ borderColor: 'rgba(245,158,11,.4)', marginBottom: 14 }}>{error}</div> : null}

          {tab === 'login' ? (
            <form className="form" onSubmit={handleLogin}>
              <div className="form-row"><label className="label">Email</label><input className="input" name="email" type="email" defaultValue="gold@example.com" required /></div>
              <div className="form-row"><label className="label">Password</label><input className="input" name="password" type="password" defaultValue="gold123" required /></div>
              <button className="btn primary block">Enter the app</button>
              <button type="button" className="btn ghost block" onClick={() => setTab('reset')}>Forgot password</button>
              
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

              <button className="btn primary block">Sign up and enter</button>
            </form>
          ) : null}

          {tab === 'artist' ? (
            <form className="form" onSubmit={handleArtist}>
              <div className="form-row"><label className="label">Stage name</label><input className="input" name="artistName" required /></div>
              <div className="form-row"><label className="label">Email</label><input className="input" name="email" type="email" required /></div>
              <div className="form-row"><label className="label">Password</label><input className="input" name="password" type="password" required /></div>
              <div className="form-row">
                <label className="label">Sample MP3 file</label>
                <input className="input" name="sampleFiles" type="file" accept=".mp3,audio/mpeg" multiple />
                <small className="muted">Choose one or more MP3 samples from your computer. The mock frontend stores the selected MP3 files locally so support can download them for review.</small>
              </div>
              <div className="form-row"><label className="label">Biography</label><textarea className="textarea" name="biography" placeholder="Write a short artist biography that will be shown on your artist profile" required /></div>
              <button className="btn primary block">Submit artist account request</button>
              <p className="muted">After submission, the account will be marked as pending approval.</p>
            </form>
          ) : null}

          {tab === 'reset' ? (
            <form className="form" onSubmit={handleReset}>
              <div className="form-row"><label className="label">Account email</label><input className="input" name="email" type="email" required /></div>
              <button className="btn primary block">Get recovery link</button>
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
                This project stores data in your browser&apos;s <strong>LocalStorage</strong>. It does not send your data to an external server, cloud database, analytics provider, or advertising network. Because this is a frontend demo, do not use a real password or sensitive personal information.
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
                You can update your activity inside the app by following or unfollowing artists and changing your library actions. You can remove all stored demo data at any time by clearing this website&apos;s browser storage or site data.
              </p>
            </div>

            <div>
              <h4 style={{ margin: '0 0 4px 0', color: 'inherit', fontSize: '15px', fontWeight: 'bold' }}>6. Policy updates</h4>
              <p className="page-description" style={{ fontSize: '13px' }}>
                If this project adds real backend services, payments, messaging, analytics, or public uploads in the future, this policy should be updated before those features are used.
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