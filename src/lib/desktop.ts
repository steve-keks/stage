// Bridge to the Electron shell (exposed by electron/preload.cjs). Undefined in the browser/PWA.

export interface LegacyInfo { pieces: number; concerts: number }
export interface LegacyLibrary {
  pieces: { id: string; title: string; composer: string; originalName: string; pdf: ArrayBuffer }[];
  concerts: { id: string; name: string; date: string; pieceIds: string[] }[];
}

export interface DesktopBridge {
  isDesktop: true;
  setKeepAwake(on: boolean): void;
  setLanguage?(lang: 'en' | 'de'): void;
  onMenu(handler: (action: string) => void): () => void;
  legacyInfo(): Promise<LegacyInfo | null>;
  legacyLoad(): Promise<LegacyLibrary | null>;
  legacyDone(): Promise<void>;
}

declare global {
  interface Window { stageDesktop?: DesktopBridge }
}

export const desktop: DesktopBridge | undefined = typeof window !== 'undefined' ? window.stageDesktop : undefined;
