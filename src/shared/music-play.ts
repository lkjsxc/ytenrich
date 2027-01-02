// One bounded state per kept player. Media progress qualifies a start; seeking and paused time do not.
export type PlaySample = {
  id: string;
  position: number;
  now: number;
  playing: boolean;
  seeking: boolean;
  ended: boolean;
  rate: number;
};
export function createPlayRule() {
  let id = '';
  let position = 0;
  let at = 0;
  let played = 0;
  let mediaLeft = 0;
  let wallLeft = 0;
  let sent = false;
  let ended = false;
  let advancing = false;
  let start: number | null = null;
  return (s: PlaySample): number | null => {
    if (!s.id) return null;
    const fresh = s.id !== id || (ended && s.position <= 1 && !s.ended);
    if (fresh) {
      id = s.id;
      played = 0;
      sent = false;
      ended = false;
      advancing = false;
      start = null;
    }
    if (s.playing && !s.ended) start ??= s.now;
    const delta = s.position - position;
    // Media events can be delayed by background throttling, but a seek cannot earn time.
    const elapsed = Math.max(0, (s.now - at) / 1000) * s.rate;
    if (advancing && !s.seeking && delta > 0 && delta <= elapsed + 0.5) {
      // The millisecond clock can round either way. Carry at most one tick
      // of unmatched progress into the next interval, never a buffer or seek.
      const media = delta + mediaLeft;
      const wall = elapsed + wallLeft;
      const credit = Math.min(media, wall);
      played += credit;
      mediaLeft = Math.min(media - credit, s.rate / 1000);
      wallLeft = Math.min(wall - credit, s.rate / 1000);
    } else {
      mediaLeft = wallLeft = 0;
    }
    ended ||= s.ended;
    position = s.position;
    at = s.now;
    advancing = s.playing && !s.seeking && !s.ended;
    if (played < 10 || sent) return null;
    sent = true;
    return start;
  };
}
