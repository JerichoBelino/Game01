import type { BattleView, CharacterView, GameData } from './api';

/** Client-side copy of what the server last told us. Never the source of truth. */
type Listener = () => void;

class Store {
  data!: GameData;
  char: CharacterView | null = null;
  battle: BattleView | null = null;
  /** true while a modal, dialog or drawer should block world movement */
  busy = false;
  private listeners = new Set<Listener>();

  setChar(c: CharacterView) {
    this.char = c;
    for (const l of this.listeners) l();
  }
  onChange(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const store = new Store();
