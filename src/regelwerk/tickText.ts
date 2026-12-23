/** „1 Tick“, „3 Ticks“ */
export const nTicks = (n: number): string => `${n} ${n === 1 ? 'Tick' : 'Ticks'}`;
/** Zeitangabe aus den Paketen („1 Ticks“ wird „1 Tick“) */
export const zeitText = <T extends string | undefined>(t: T): T => (typeof t === 'string' ? t.replace(/^1 Ticks\b/, '1 Tick') : t) as T;
