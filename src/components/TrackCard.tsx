'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { usePlayer } from '@/context/PlayerContext';
import { formatNumber } from '@/lib/format';
import { canSeeAnalytics } from '@/lib/rules';
import { downloadUrl } from '@/lib/api/tracks';
import type { Track } from '@/types/domain';

const isEarlyAccessActive = (track: Track) => Boolean(track.isEarlyAccess || (track.releaseDateTime && new Date(track.releaseDateTime).getTime() > Date.now()));

export default function TrackCard({ track, queueIds = [], action }: { track: Track; queueIds?: string[]; action?: React.ReactNode }) {
  const { currentUser } = useAuth();
  const { playTrack, addToQueue } = usePlayer();
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleDownload = (event: React.MouseEvent) => {
    event.stopPropagation();
    window.location.assign(downloadUrl(track.id));
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setShowMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showAnalytics = currentUser ? canSeeAnalytics(currentUser.role, currentUser.subscription) : false;
  const isEarly = isEarlyAccessActive(track);
  const artist = { id: track.artistId, name: track.artistName || 'Unknown artist' };
  const album = track.albumId ? { id: track.albumId, title: track.albumTitle || 'Album' } : null;

  return (
    <div className="premium-track-card" onClick={() => void playTrack(track.id, queueIds)}>
      <div className="track-left-section">
        <div className="track-cover-wrapper">
          <img src={track.coverUrl || '/icons/icon-192.svg'} alt={track.title} className="track-cover" />
        </div>
        <div className="track-info">
          <strong className="track-title">{track.title}</strong>
          {isEarly && <span className="premium-card-early-badge"><i className="fas fa-bolt"></i> Early</span>}
          <div className="track-meta" onClick={(event) => event.stopPropagation()}>
            <Link href={`/artists/${artist.id}`} className="meta-link">{artist.name}</Link>
            {album && (
              <>
                <span className="meta-separator">•</span>
                <Link href={`/albums/${album.id}`} className="meta-link album-name-link">{album.title}</Link>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="track-right-section" onClick={(event) => event.stopPropagation()}>
        {showAnalytics && <span className="analytics-pill"><i className="fas fa-chart-line"></i> {formatNumber(track.listeners)}</span>}
        {(currentUser?.subscription === 'silver' || currentUser?.subscription === 'gold') && (
          <button className="download-btn-premium" onClick={handleDownload} title="Download audio" style={{ marginRight: 8 }}>
            <i className="fas fa-download"></i>
          </button>
        )}
        <div className="menu-container" ref={menuRef}>
          <button className="icon-btn" onClick={() => setShowMenu(!showMenu)} aria-label="Track actions">
            <i className="fas fa-ellipsis-v"></i>
          </button>
          {showMenu && (
            <div className="premium-dropdown-menu">
              <button onClick={() => { void playTrack(track.id, queueIds); setShowMenu(false); }}>Play</button>
              <button onClick={() => { addToQueue(track.id); setShowMenu(false); }}>Add to queue</button>
              {action}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
