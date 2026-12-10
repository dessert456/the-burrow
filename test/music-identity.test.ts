import { expect, test } from 'bun:test';
import { isMediaUri, musicArtwork, musicIdType, normalizeMusicId, providerItemId } from '../server/lib/music-identity.ts';

const TIDAL = 'tidal--VyWXrLc6';
const SPOTIFY = 'spotify--sample';

test('Spotify providers keep the legacy ids exactly as before', () => {
  expect(musicIdType('spotify:track:1234567890123456789012', SPOTIFY)).toBe('track');
  expect(musicIdType('library://playlist/16', SPOTIFY)).toBe('playlist');
  expect(musicIdType('library://track/16', SPOTIFY)).toBeNull();
  expect(musicIdType(`${SPOTIFY}://track/1234567890123456789012`, SPOTIFY)).toBeNull();
  expect(normalizeMusicId(`${SPOTIFY}://album/1234567890123456789012`, SPOTIFY)).toBe('spotify:album:1234567890123456789012');
  expect(normalizeMusicId('spotify--other://album/1234567890123456789012', SPOTIFY)).toBeNull();
  expect(normalizeMusicId(`${TIDAL}://track/123456`, SPOTIFY)).toBeNull();
  expect(providerItemId('track', '1234567890123456789012', SPOTIFY)).toBe('spotify:track:1234567890123456789012');
  expect(providerItemId('track', '123456', SPOTIFY)).toBeNull();
});

test('a non-Spotify provider accepts its own URIs and numeric library items', () => {
  expect(musicIdType(`${TIDAL}://track/123456`, TIDAL)).toBe('track');
  expect(musicIdType(`${TIDAL}://playlist/0d5165ae-81e8-4a43-9e5b-2c5d7ac7a1d4`, TIDAL)).toBe('playlist');
  expect(musicIdType('library://album/42', TIDAL)).toBe('album');
  expect(normalizeMusicId(`${TIDAL}://artist/987`, TIDAL)).toBe(`${TIDAL}://artist/987`);
  expect(providerItemId('album', '555', TIDAL)).toBe(`${TIDAL}://album/555`);
  // Other providers, malformed ids and other media types stay refused.
  for (const id of ['tidal--other://track/1', `${TIDAL}://episode/1`, `${TIDAL}://track/a/b`, `${TIDAL}://track/`, 'library://track/0', 'library://track/abc', `${TIDAL}://track/1 2`])
    expect(musicIdType(id, TIDAL)).toBeNull();
  expect(providerItemId('track', '../x?y', TIDAL)).toBeNull();
});

test('speaker media URIs accept Spotify and any well-formed MA URI only', () => {
  for (const uri of ['spotify:track:1234567890123456789012', 'spotify:playlist:1234567890123456789012', 'tidal://track/123', `${TIDAL}://playlist/abc-123`, 'library://track/42'])
    expect(isMediaUri(uri)).toBe(true);
  for (const uri of [42, '', 'spotify:track:short', 'http://evil.example/track/1', 'http://track/1', 'https://playlist/1', 'file://track/1','tidal://track/1?x=1', 'TIDAL://track/1', 'tidal://show/1', 'tidal://track/' + 'a'.repeat(129)])
    expect(isMediaUri(uri)).toBe(false);
});

test('TIDAL share links are speaker media; other https links are not', () => {
  for (const uri of ['https://tidal.com/browse/track/123456', 'https://tidal.com/browse/playlist/0d5165ae-81e8-4a43-9e5b-2c5d7ac7a1d4'])
    expect(isMediaUri(uri)).toBe(true);
  for (const uri of ['https://tidal.com/browse/track/1?x=1', 'https://tidal.com.evil.example/browse/track/1', 'http://tidal.com/browse/track/1', 'https://tidal.com/browse/video/1'])
    expect(isMediaUri(uri)).toBe(false);
});

test('album art accepts Spotify and TIDAL cover images only', () => {
  const tidal = 'https://resources.tidal.com/images/3a7b1c2d/4e5f/6789/abcd/ef0123456789/750x750.jpg';
  expect(musicArtwork(tidal)).toBe(tidal);
  expect(musicArtwork('https://i.scdn.co/image/fixture')).toBe('https://i.scdn.co/image/fixture');
  for (const url of ['https://resources.tidal.com/images/../x/750x750.jpg', 'https://resources.tidal.com.evil.example/images/a/750x750.jpg', 'http://resources.tidal.com/images/a/750x750.jpg', 'https://resources.tidal.com/images/a/750x750.svg', 'https://example.com/a.jpg'])
    expect(musicArtwork(url)).toBeNull();
});
