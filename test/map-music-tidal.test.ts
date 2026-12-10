import { afterEach, expect, test } from 'bun:test';
import { configureMapMusic, musicBrowse, musicStatus } from '../server/modules/map/music.ts';

const TIDAL = 'tidal--VyWXrLc6';
afterEach(() => configureMapMusic(null));

function catalogue(tracks: unknown[], playlists: unknown[] = []) {
  return { musicCatalogue: async () => ({ service_response: { tracks, playlists } }), isMusicAssistantRoom: () => false } as any;
}

test('Map search plays TIDAL items directly and resolves library items through their TIDAL mapping', async () => {
  const asked: string[] = [];
  configureMapMusic({ entry: 'entry', provider: TIDAL, verified: true, resolverUrl: 'http://ma.local:8095', resolverToken: 'token',
    fetch: (async (_url: unknown, init: RequestInit) => {
      const uri = JSON.parse(String(init.body)).args.uri as string; asked.push(uri);
      return new Response(JSON.stringify({ media_type: 'track', uri, provider_mappings: [{ provider_domain: 'tidal', provider_instance: TIDAL, item_id: '777', available: true }] }));
    }) as typeof fetch });
  const result = await musicBrowse(catalogue([
    { uri: `${TIDAL}://track/123456`, media_type: 'track', name: 'Direct song', artists: [{ name: 'A' }] },
    { uri: 'library://track/42', media_type: 'track', name: 'Library song', artists: [] },
    { uri: 'spotify--x://track/1234567890123456789012', media_type: 'track', name: 'Other provider', artists: [] },
  ], [{ uri: `${TIDAL}://playlist/0d5165ae-81e8-4a43-9e5b-2c5d7ac7a1d4`, media_type: 'playlist', name: 'Family mix', artists: [] }]),
  'actor', new URL('http://x/?q=song'), true);
  expect(result.items.map(i => i.title)).toEqual(['Direct song', 'Library song', 'Family mix']);
  expect(asked).toEqual(['library://track/42']);
});

test('Map music says which providers its speakers can play', () => {
  configureMapMusic({ entry: 'entry', provider: 'ytmusic--abc', verified: true, resolverUrl: 'http://ma.local:8095', resolverToken: 'token' });
  expect(musicStatus(undefined, []).message).toBe('Map speakers can play Spotify or TIDAL music only.');
});
