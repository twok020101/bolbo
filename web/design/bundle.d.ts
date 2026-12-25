export interface Word { w: string; s: number; e: number }
export interface Act { act: MoveName; on?: string[]; by?: number }
export interface Actor { id: string; img?: string; word?: string; x: number; y?: number; top?: number; h: number; hang?: 1; flip?: 1; voice?: 0 | 1; enter?: MoveName; on?: string[]; by?: number; acts?: Act[] }
export interface Scene { line: number; actors: Actor[] }
export interface Telling { words: Word[]; lines: [number, number][]; scenes: Scene[]; end: number }
export type Lamp = 'haldi' | 'guava' | 'parrot' | 'monsoon';
export type MoveName = 'left' | 'right' | 'drop' | 'press' | 'hang' | 'lift' | 'hop' | 'wag' | 'droop' | 'lean' | 'kick' | 'slip' | 'creep' | 'flutter';
export interface Player { play(): void; pause(): void; seek(t: number): void; posed: boolean; ready: Promise<void>; readonly t: number; readonly playing: boolean; readonly ended: boolean }
/** What a reel gives back. The feed calls these; it never looks inside. */
export interface Reel { play?(): void; pause?(): void; reset?(): void; readonly playing?: boolean }
export interface Feed { go(by: 1 | -1): boolean; readonly at: number; reel(i?: number): Reel | null; destroy(): void }
export interface Flight { kite: HTMLElement; start(): void; stop(): void; reset(to?: number): void; destroy(): void; readonly said: number; at(): { x: number; y: number; rot: number; by: number; sc: number } }
export interface Answer { name: string; line: string; img?: string; word?: string; audio?: HTMLAudioElement; quick?: 1 }
declare global {
  const Bolbo: {
    stage(el: HTMLElement, telling: Telling, o?: { lamp?: Lamp; label?: string; audio?: HTMLAudioElement; src?: string; posed?: boolean; level?(t: number): number; onEnd?(): void; onBlocked?(): void }): Player;
    reels(el: HTMLElement, count: number, o: { fill(i: number, slot: HTMLElement, first: boolean): Reel; onAt?(i: number, was: number): void; at?: number; label?: string; nudge?: number }): Feed;
    cues(telling: Telling): { t: number; scene: number; id?: string; act?: MoveName }[];
    poster(el: HTMLElement, actors: Actor[], lamp?: Lamp): HTMLElement[];
    actor(a: Actor): HTMLElement;
    move(el: HTMLElement, name: MoveName, o?: { delay?: number; rate?: number }): Animation | null;
    kite(folded: boolean): HTMLElement & { fold(back?: boolean): Promise<void> };
    flight(screen: HTMLElement, o: { max?: number; level?(now: number): number; talk?(): boolean; onTick?(x: { said: number; quiet: number; talk: boolean }): void; onFull?(): void }): Flight;
    flap(label: string, o?: { down?: boolean; go?(): void }): HTMLButtonElement;
    heart(o?: { label?: string; after?: string; on?: boolean; onchange?(on: boolean): void }): HTMLButtonElement;
    follow(words: [string, string], o?: { on?: boolean; onchange?(on: boolean): void }): HTMLButtonElement;
    heartsHome(row: HTMLElement, n?: number, from?: HTMLElement): Promise<unknown>;
    family(el: HTMLElement, answers: Answer[], o?: { lamp?: Lamp; end?: string; onEnd?(): void }): { done: Promise<void>; stop(): void };
    mark(): SVGElement & { say(): void };
    whenSeen(el: Element, on: () => void, off?: () => void): IntersectionObserver;
    still(): boolean;
  };
}
