// What tiles show of a channel beyond its name: its avatar and YouTube's id for it (`youtube/extract.ts`), kept on
// the channel's row (`background/stats-repo.ts` offer) so lists draw the avatar and open the channel's own page.
import { addChannel, isAvatarUrl } from './stats-rules.ts';
import type { ChannelStat, Impression } from './types.ts';

/** A channel id as YouTube writes it. */
export const isChannelId = (id: string): boolean => /^UC[\w-]{22}$/.test(id);

/** What a batch of tiles showed of each channel: its avatar and id, the last of the batch winning. */
export type Sightings = Map<string, { icon?: string; id?: string }>;
/** Notes `item`'s channel avatar and id, when the record files the video under the channel the tile names. */
export function noteChannel(seen: Sightings, item: Impression, recorded: string): void {
  if (!item.channel || recorded !== item.channel) return;
  const c = seen.get(item.channel) ?? {};
  if (item.icon && isAvatarUrl(item.icon)) c.icon = item.icon;
  if (item.channelId && isChannelId(item.channelId)) c.id = item.channelId;
  if (c.icon || c.id) seen.set(item.channel, c);
}
/** The channel row with what was seen of it, or undefined when it knew all that already. Pure, tested. */
export function withSighting(
  prev: ChannelStat | undefined,
  name: string,
  now: number,
  { icon, id }: { icon?: string; id?: string },
): ChannelStat | undefined {
  if ((!icon || prev?.icon === icon) && (!id || prev?.id === id)) return undefined;
  const base = addChannel(prev, name, now, {});
  const known = id || base.id;
  return { ...base, origin: 'youtube', icon: icon || base.icon, ...(known ? { id: known } : {}) };
}
