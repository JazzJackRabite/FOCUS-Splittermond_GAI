/** „1 Tick“, „3 Ticks“ */
export const nTicks = (n: number): string => `${n} ${n === 1 ? 'Tick' : 'Ticks'}`;
/** Zeitangabe aus den Paketen („1 Ticks“ wird „1 Tick“, „4 Tick“ wird „4 Ticks“) */
export const zeitText = <T extends string | undefined>(t: T): T => (typeof t === 'string' ? t.replace(/^(\d+) Ticks?\b/, (_, n) => nTicks(Number(n))) : t) as T;
