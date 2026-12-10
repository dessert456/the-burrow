import { afterEach, expect, test } from 'bun:test';
import { houseFixture } from './music-ha.test.ts';
import { configureMapMusic, musicBrowse, musicCommand, musicStatus } from '../server/modules/map/music.ts';

const VOICE = 'media_player.living_room_home_assistant_voice_0a174f';
const saved = process.env.BURROW_MUSIC_SPEAKERS;
afterEach(() => { if (saved === undefined) delete process.env.BURROW_MUSIC_SPEAKERS; else process.env.BURROW_MUSIC_SPEAKERS = saved; configureMapMusic(null); });

test('a configured Music Assistant player pairs with itself; Sonos speakers still pair by RINCON identifier', async () => {
  const f = houseFixture();
  process.env.BURROW_MUSIC_SPEAKERS = `${f.sonos[0]},${VOICE},media_player.unknown_speaker`;
  f.entities.push({ entity_id: VOICE, device_id: 'voice', platform: 'music_assistant' });
  f.devices.push({ id: 'voice', identifiers: [['esphome', 'voice-0a174f']] });
  f.states.set(VOICE, { entity_id: VOICE, state: 'idle', attributes: {} });
  await f.client.start();
  try {
    const players = await f.client.musicPlayers(true);
    expect(players.get(f.sonos[0]!)).toBe('media_player.kitchen_2');
    expect(players.get(VOICE)).toBe(VOICE);
    expect(players.has('media_player.unknown_speaker')).toBe(false);
    expect(f.client.isMusicAssistantRoom(VOICE)).toBe(true);
    expect(f.client.isMusicAssistantRoom(f.sonos[0]!)).toBe(false);
    await f.client.sonosQueue(VOICE);
    await f.client.sonosQueue(f.sonos[0]!).catch(() => undefined);
    await f.client.musicService(VOICE, 'media_player', 'volume_set', { volume_level: 0.4 });
    expect(f.calls.map(c => [c.path, c.body.entity_id])).toEqual([
      ['/api/services/music_assistant/get_queue', VOICE],
      ['/api/services/sonos/get_queue', f.sonos[0]],
      ['/api/services/media_player/volume_set', VOICE],
    ]);
  } finally { f.client.stop(); }
});

function maHouse() {
  const states = new Map<string, any>([[VOICE, { entity_id: VOICE, state: 'idle', attributes: { group_members: [] } }]]);
  let queue: any = { items: 0, current_index: 0, current_item: null, next_item: null };
  const calls: string[] = [];
  const musicService = async (id: string, domain: string, service: string, data: any = {}) => {
    calls.push(`${domain}.${service} ${data.media_id ?? ''}`.trim());
    if (service === 'get_queue') return { service_response: { [id]: structuredClone(queue) } };
    if (service === 'play_media') {
      queue = { items: 1, current_index: 0, current_item: { queue_item_id: 'q1', media_item: { uri: data.media_id, name: 'Kitchen Song' } }, next_item: null };
      Object.assign(states.get(id), { state: 'playing' }); states.get(id).attributes.media_title = 'Kitchen Song';
    }
    return [];
  };
  const client = {
    getSync: () => ({ mode: 'push', fresh: true, last_success: null }),
    getState: (id: string) => states.get(id),
    observeEntities: async (ids: string[]) => ids.map(id => states.get(id)),
    musicPlayers: async () => new Map([[VOICE, VOICE]]),
    isMusicAssistantRoom: (id: string) => id === VOICE,
    reserveCommands: () => null,
    musicService,
    sonosQueue: (id: string) => musicService(id, 'music_assistant', 'get_queue'),
    sonosService: async (id: string, service: string) => {
      calls.push(`media_player.${service}`);
      if (service === 'media_pause') states.get(id).state = 'paused';
      if (service === 'media_play') states.get(id).state = 'playing';
    },
    musicCatalogue: async () => ({ service_response: { tracks: [{ uri: 'tidal--VyWXrLc6://track/123456', media_type: 'track', name: 'Kitchen Song', artists: [] }], playlists: [] } }),
  } as any;
  return { client, calls, states };
}

test('the Map plays, pauses and confirms on a Music Assistant room through Music Assistant', async () => {
  process.env.BURROW_MUSIC_SPEAKERS = VOICE;
  configureMapMusic({ entry: 'entry', provider: 'tidal--VyWXrLc6', verified: true, resolverUrl: 'http://ma.local:8095', resolverToken: 'token' });
  const h = maHouse(); const devices = [{ entity_id: VOICE, state: 'idle' }];
  const { items } = await musicBrowse(h.client, 'nora', new URL('http://x/?q=kitchen'), true);
  expect(items.map(i => i.title)).toEqual(['Kitchen Song']);
  const status = musicStatus(h.client, devices);
  expect(status.available).toBe(true);
  const played = await musicCommand(h.client, 'nora', devices, { entity_id: VOICE, target: 'room', selection: items[0]!.selection, topology: status.topology }, true);
  expect(played).toMatchObject({ ok: true, outcome: 'confirmed' });
  expect(h.calls).toContain('music_assistant.play_media tidal--VyWXrLc6://track/123456');
  expect(h.calls.some(c => c.startsWith('media_player.play_media'))).toBe(false);
  const paused = await musicCommand(h.client, 'nora', devices, { entity_id: VOICE, action: 'pause', topology: musicStatus(h.client, devices).topology }, false);
  expect(paused).toMatchObject({ ok: true, outcome: 'confirmed' });
  expect(h.states.get(VOICE).state).toBe('paused');
});

test('Music Assistant confirmation: titles match across case, spacing and version suffixes; waits back off to about 10 s', async () => {
  const { sameTitle, MA_CONFIRM_DELAYS_MS, SONOS_CONFIRM_DELAYS_MS } = await import('../server/modules/music/commands.ts');
  for (const [a, b] of [['Kitchen Song', 'kitchen song'], ['Kitchen  Song ', 'Kitchen Song'], ['Kitchen Song (Remastered 2011)', 'Kitchen Song'], ['Kitchen Song [Live]', 'Kitchen Song - Radio Edit'], ['Ｋｉｔｃｈｅｎ Song', 'Kitchen Song']])
    expect(sameTitle(a, b)).toBe(true);
  for (const [a, b] of [['Kitchen Song', 'Garden Song'], ['Kitchen Song', null], [undefined, 'Kitchen Song'], ['Kitchen Song Part 2', 'Kitchen Song']])
    expect(sameTitle(a, b)).toBe(false);
  // Only a bracketed or " - " suffix is a version: a title that is all brackets still compares whole.
  expect(sameTitle('(Untitled)', '(untitled)')).toBe(true);
  expect(SONOS_CONFIRM_DELAYS_MS).toEqual([0, 400, 400, 400, 400, 400]);
  const total = MA_CONFIRM_DELAYS_MS.reduce((sum, ms) => sum + ms, 0);
  expect(total).toBeGreaterThanOrEqual(9000); expect(total).toBeLessThanOrEqual(10_000);
});
