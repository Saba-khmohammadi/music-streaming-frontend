export type UserRole = 'listener' | 'artist' | 'support' | 'admin';
export type SubscriptionTier = 'base' | 'silver' | 'gold';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type RepeatMode = 'off' | 'all' | 'one';
export type TicketStatus = 'open' | 'answered' | 'closed';
export type NotificationRole = UserRole | 'all';

export interface UserPreferences {
  notificationLimit: number;
  systemSound: 'soft' | 'classic' | 'off';
  language: 'fa' | 'en';
  privacyAccepted?: boolean;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role: UserRole;
  subscription: SubscriptionTier;
  birthDate?: string | null;
  gender?: string;
  avatarUrl?: string;
  followers: number;
  following: number;
  followedArtistIds?: string[];
  followedUserIds?: string[];
  dailyStreams: number;
  dailyStreamsDate?: string;
  verifiedArtist?: boolean;
  artistStatus?: VerificationStatus | null;
  artistId?: string | null;
  preferences: UserPreferences;
}

export interface ArtistSampleWork {
  id?: string;
  name: string;
  fileUrl?: string;
  downloadUrl?: string;
  mimeType?: string;
  size?: number;
  uploadedAt?: string;
}

export interface Artist {
  id: string;
  name: string;
  email?: string;
  bio: string;
  verified: boolean;
  status: VerificationStatus;
  avatarUrl: string;
  followers: number;
  monthlyListeners: number;
  monthlyStreams: number;
  sampleWorks: string[];
  sampleWorkFiles?: ArtistSampleWork[];
  sampleCount?: number;
  submittedAt?: string;
  rejectionReason?: string;
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName?: string;
  coverUrl: string;
  releaseDate: string;
  releaseDateTime?: string;
  isEarlyAccess?: boolean;
  genre: string;
  trackIds: string[];
  type: 'album' | 'single';
  listeners?: number;
  streams?: number;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName?: string;
  albumId?: string | null;
  albumTitle?: string | null;
  coverUrl: string;
  duration: number;
  releaseDate: string;
  releaseDateTime?: string;
  isEarlyAccess?: boolean;
  earlyAccessStartedAt?: string | null;
  listeners: number;
  streams: number;
  lyrics?: string;
  genre: string;
  collaborators?: string[];
  collaboratorNames?: string[];
  audioUrl?: string;
  publicationState?: 'draft' | 'published';
}

export interface Playlist {
  id: string;
  ownerId: string;
  title: string;
  coverUrl: string;
  trackIds: string[];
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  role?: NotificationRole;
  userId?: string;
  title: string;
  message: string;
  link?: string;
  type?: string;
  isRead: boolean;
  createdAt: string;
}

export interface TicketMessage {
  id?: string;
  from: 'user' | 'support';
  body: string;
  createdAt: string;
}

export interface Ticket {
  id: string;
  userId?: string;
  userName: string;
  subject: string;
  status: TicketStatus;
  createdAt: string;
  messages: TicketMessage[];
}

export interface AuditRow {
  id: string;
  artistId: string;
  artistName?: string;
  month: string;
  uniqueListeners: number;
  streams: number;
  reward: number;
  status: 'pending' | 'paid';
}

export interface SubscriptionPricing {
  silver: number;
  gold: number;
}

export interface SubscriptionPlan {
  code: SubscriptionTier;
  name: string;
  monthlyPrice: number;
  dailyStreamLimit: number | null;
  playlistLimit: number | null;
  canUploadAvatar: boolean;
  canDownload: boolean;
  canEarlyAccess: boolean;
  canAnalytics: boolean;
}

export interface CurrentSubscription {
  plan: SubscriptionPlan;
  startAt: string | null;
  endAt: string | null;
  status: string;
}

export interface PaymentTransaction {
  id: string;
  plan: SubscriptionTier;
  durationMonths: number;
  amount: number;
  gateway: string;
  authority: string;
  referenceId: string;
  status: 'pending' | 'successful' | 'failed' | 'cancelled';
  createdAt: string;
}

export interface ArtistReport {
  month: string;
  uniqueListeners: number;
  streams: number;
  reward: number;
  paymentStatus: 'pending' | 'paid';
  perTrack: Array<{ trackId: string; trackTitle: string; streams: number; uniqueListeners: number }>;
}

export interface SupportReport {
  pendingArtistCount: number;
  tickets: { open: number; answered: number; closed: number };
  subscriptionDistribution: Record<SubscriptionTier, number>;
  subscriptionRevenue: number;
  planPrices: Partial<Record<SubscriptionTier, number>>;
}

export interface AdminReport {
  month: string;
  subscriptionDistribution: Record<SubscriptionTier, number>;
  subscriptionRevenue: number;
  paymentCounts: Record<string, number>;
  payoutTotals: { pending: number; paid: number };
  planPrices: Partial<Record<SubscriptionTier, number>>;
}

export interface PlayerState {
  currentTrackId?: string;
  queue: string[];
  isPlaying: boolean;
  volume: number;
  progress: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
