/** Seconds since the last frame. The browser may stamp the first frame earlier than the script's own clock, so never negative. */
export const frameStep = (now: number, last: number) => Math.min(0.1, Math.max(0, (now - last) / 1000))
