import { expect, it } from 'vitest';
import { noteChannel, type Sightings, withSighting } from '../src/shared/channel-sighting.ts';
import { addChannel } from '../src/shared/stats-rules.ts';
import type { Impression } from '../src/shared/types.ts';

const ID = 'UCSJ4gkVC6NrvII8umztf0Ow';
const ICON = 'https://yt3.ggpht.com/a.jpg';
const tile = (over: Partial<Impression>): Impression => ({
  id: 'v',
  kind: 'video',
  surface: 'home',
  title: 't',
  channel: 'Lofi Girl',
  ...over,
});

it('keeps a channel’s id and avatar from tiles filed under it, and only well-formed ones', () => {
  const seen: Sightings = new Map();
  noteChannel(seen, tile({ icon: ICON, channelId: ID }), 'Lofi Girl');
  noteChannel(seen, tile({ channel: 'Other', channelId: ID }), 'Renamed'); // filed under another name
  noteChannel(seen, tile({ channel: 'Bad', channelId: 'UC123', icon: 'https://evil/x' }), 'Bad');
  expect([...seen]).toEqual([['Lofi Girl', { icon: ICON, id: ID }]]);
});

it('writes a channel row only when the id or avatar is new, keeping its counters', () => {
  const prev = addChannel(undefined, 'Lofi Girl', 1, { seen: 3, opened: 2 });
  const row = withSighting(prev, 'Lofi Girl', 9, { id: ID });
  expect(row).toMatchObject({ seen: 3, opened: 2, id: ID, icon: '', lastSeen: 1 });
  expect(withSighting(row, 'Lofi Girl', 9, { id: ID })).toBeUndefined();
  expect(withSighting(row, 'Lofi Girl', 9, { icon: ICON })).toMatchObject({ id: ID, icon: ICON });
  expect(withSighting(undefined, 'New', 9, { icon: ICON })).not.toHaveProperty('id');
});
