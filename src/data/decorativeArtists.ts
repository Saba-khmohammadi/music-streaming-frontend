import type { Artist } from '@/types/domain';

const svg = (label: string, a: string, b: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="600" rx="80" fill="url(#g)"/><circle cx="440" cy="130" r="70" fill="white" opacity=".16"/><circle cx="145" cy="455" r="110" fill="white" opacity=".12"/><path d="M250 205v180a54 54 0 1 1-28-48V170l170-34v175a54 54 0 1 1-28-48V188z" fill="white" opacity=".86"/><text x="300" y="535" text-anchor="middle" font-family="Arial" font-size="44" fill="white" font-weight="700">${label}</text></svg>`)}`;

/** Login-page artwork plus matching seeded demo artist credentials. */
export const decorativeArtists: Array<Pick<Artist, 'id' | 'name' | 'avatarUrl'> & { email: string }> = [
  { id: 'visual-arash', name: 'Arash Band', email: 'arash.artist@example.com', avatarUrl: svg('Arash', '#7c3aed', '#db2777') },
  { id: 'visual-nila', name: 'Nila Wave', email: 'nila.artist@example.com', avatarUrl: svg('Nila', '#06b6d4', '#1d4ed8') },
  { id: 'visual-sepehr', name: 'Sepehr Off', email: 'sepehr.artist@example.com', avatarUrl: svg('Sepehr', '#334155', '#64748b') },
];
