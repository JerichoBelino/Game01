/** What the REST side needs from the realtime hub. A no-op version is used when sockets are off (tests, scripts). */
export interface Realtime {
  /** Re-reads a character (position, level, title, battle, guild) and tells the players who can see them. */
  touch(characterId: string): void;
  /** Sends an event to every open tab of one character. */
  notify(characterId: string, event: string, data?: unknown): void;
  isOnline(characterId: string): boolean;
}

export const noRealtime: Realtime = { touch() {}, notify() {}, isOnline: () => false };
