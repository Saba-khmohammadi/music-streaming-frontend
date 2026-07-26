'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { formatDate, formatNumber } from '@/lib/format';
import type { Album, Artist } from '@/types/domain';
import { canSeeAnalytics } from '@/lib/rules';

const isEarlyAccessActive = (album: Album) => Boolean(album.isEarlyAccess || (album.releaseDateTime && new Date(album.releaseDateTime).getTime() > Date.now()));

export default function AlbumCard({ album, artist }: { album: Album; artist?: Artist }) {
  const { currentUser } = useAuth();
  const streams = album.streams ?? 0;
  const listeners = album.listeners ?? 0;
  const isEarly = isEarlyAccessActive(album);

  return (
    <Link
      className={`premium-album-card-item ${isEarly ? 'early-access-highlight' : ''}`}
      href={`/albums/${album.id}`}
    >
      <div className="card-cover-wrapper">
        <img className="premium-card-cover" src={album.coverUrl || '/icons/icon-192.svg'} alt={album.title} />
        <div className="card-badge-overlay">
          <span className="premium-card-badge">{album.type === 'album' ? 'Album' : 'Single'}</span>
          {isEarly && (
            <span className="premium-card-early-badge">
              <i className="fas fa-bolt"></i> Early
            </span>
          )}
        </div>
      </div>

      <div className="card-content-premium">
        <h3 className="premium-card-title truncate">{album.title}</h3>
        <p className="premium-card-subtitle truncate">
          {artist?.name ?? album.artistName ?? 'Unknown artist'} <span className="meta-dot">·</span> {formatDate(album.releaseDate)}
        </p>

        {currentUser && canSeeAnalytics(currentUser.role, currentUser.subscription) && (
          <div className="premium-card-analytics">
            <i className="fas fa-headphones-alt"></i>
            <span>{formatNumber(listeners)}</span>
            <span className="analytics-pipe">|</span>
            <i className="fas fa-play"></i>
            <span>{formatNumber(streams)}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
