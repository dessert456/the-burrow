export type MusicIdType = 'track' | 'album' | 'artist' | 'playlist';

/** The Music Assistant provider instance Burrow plays from, e.g. `spotify--abc` or `tidal--VyWXrLc6`. */
export function musicProvider(): string {
  return process.env.BURROW_MUSIC_ASSISTANT_PROVIDER ?? 'spotify--sample';
}

/** Spotify providers keep the legacy `spotify:<type>:<22 chars>` ids, exactly as before. */
export function isSpotifyProvider(provider = musicProvider()): boolean {
  return /^spotify(?:--|$)/.test(provider);
}

/** MA provider domain of an instance id: `tidal--VyWXrLc6` → `tidal`. */
export function providerDomain(provider = musicProvider()): string {
  return provider.split('--')[0]!;
}

const SPOTIFY_ID = /^spotify:(track|album|artist|playlist):[A-Za-z0-9]{22}$/;
// `<provider instance or domain>://<type>/<item id>`, as Music Assistant writes its URIs.
// Network URL schemes are never provider names: a speaker would fetch them.
const PROVIDER_URI = /^(?!(?:https?|ftp|file|rtsp|smb|ws|wss)(?:--|:))([a-z0-9_]+(?:--[A-Za-z0-9_]+)?):\/\/(track|album|artist|playlist)\/([A-Za-z0-9._~-]{1,128})$/;
const ITEM_ID = /^[A-Za-z0-9._~-]{1,128}$/;

/**
 * The type of a stored/playable music id, or null when Burrow does not accept it.
 * Always accepted: legacy Spotify ids and numeric MA library playlists.
 * With a non-Spotify provider configured, also that provider's own URIs and numeric
 * MA library items (MA reports library URIs for tracks saved in the library).
 */
export function musicIdType(id: unknown, provider = musicProvider()): MusicIdType | null {
  if (typeof id !== 'string') return null;
  const spotify = SPOTIFY_ID.exec(id);
  if (spotify) return spotify[1] as MusicIdType;
  const library = /^library:\/\/playlist\/([1-9][0-9]{0,15})$/.exec(id);
  if (library) return Number.isSafeInteger(Number(library[1])) ? 'playlist' : null;
  if (isSpotifyProvider(provider)) return null;
  const match = PROVIDER_URI.exec(id);
  if (!match) return null;
  if (match[1] === provider) return match[2] as MusicIdType;
  if (match[1] === 'library' && /^[1-9][0-9]{0,15}$/.test(match[3]!) && Number.isSafeInteger(Number(match[3]))) return match[2] as MusicIdType;
  return null;
}

export function normalizeMusicId(uri: unknown, provider = musicProvider()): string | null {
  if (musicIdType(uri, provider)) return uri as string;
  if (typeof uri !== 'string' || !isSpotifyProvider(provider)) return null;
  const match = /^([^:]+):\/\/(track|album|artist|playlist)\/([A-Za-z0-9]{22})$/.exec(uri);
  return match && match[1] === provider ? `spotify:${match[2]}:${match[3]}` : null;
}

/** The id for a provider mapping's item id, in the form `normalizeMusicId` produces. */
export function providerItemId(type: MusicIdType, itemId: unknown, provider = musicProvider()): string | null {
  if (typeof itemId !== 'string') return null;
  if (isSpotifyProvider(provider)) return /^[A-Za-z0-9]{22}$/.test(itemId) ? `spotify:${type}:${itemId}` : null;
  return ITEM_ID.test(itemId) ? `${provider}://${type}/${itemId}` : null;
}

/** A well-formed media URI for a speaker: a Spotify URI or any Music Assistant item URI. */
export function isMediaUri(value: unknown): value is string {
  return typeof value === 'string' && (SPOTIFY_ID.test(value) || PROVIDER_URI.test(value));
}

export function musicArtwork(url: unknown): string | null {
  return typeof url === 'string' && /^https:\/\/(?:(?:i|mosaic)\.scdn\.co|(?:pickasso|image-cdn-ak)\.spotifycdn\.com)\/[A-Za-z0-9/_-]+$/.test(url) ? url : null;
}
