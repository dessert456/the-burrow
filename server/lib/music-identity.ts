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

/** The TIDAL share link a Sonos speaker plays natively (HA's Sonos share-link support). */
export const TIDAL_SHARE_URI = /^https:\/\/tidal\.com\/browse\/(track|album|playlist)\/([A-Za-z0-9-]{1,64})$/;

/** A well-formed media URI for a speaker: a Spotify URI, a TIDAL share link, or any Music Assistant item URI. */
export function isMediaUri(value: unknown): value is string {
  return typeof value === 'string' && (SPOTIFY_ID.test(value) || TIDAL_SHARE_URI.test(value) || PROVIDER_URI.test(value));
}

const SPOTIFY_ART = /^https:\/\/(?:(?:i|mosaic)\.scdn\.co|(?:pickasso|image-cdn-ak)\.spotifycdn\.com)\/[A-Za-z0-9/_-]+$/;
// TIDAL cover art, as MA reports it: resources.tidal.com/images/<uuid as path>/<W>x<H>.jpg
const TIDAL_ART = /^https:\/\/resources\.tidal\.com\/images\/[A-Za-z0-9/_-]{1,200}\/\d{2,4}x\d{2,4}\.(?:jpg|png)$/;
export function musicArtwork(url: unknown): string | null {
  return typeof url === 'string' && (SPOTIFY_ART.test(url) || TIDAL_ART.test(url)) ? url : null;
}
