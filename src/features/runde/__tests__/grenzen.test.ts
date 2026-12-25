import { describe, expect, it } from 'vitest';
import { ALLE_GAESTE, Bremse, JE_PERSON, ZU_SEHEN, weichen } from '../grenzen';

describe('Grenzen für Pings und Geiststriche', () => {
  it('viele erfundene Leute zusammen kommen nicht über die gemeinsame Grenze, der Host pingt trotzdem', () => {
    const b = new Bremse(true);
    const an = Array.from({ length: 400 }, (_, i) => b.darf('ping', { id: `gast${i % 40}`, host: false })).filter(Boolean).length;
    expect(an).toBeLessThanOrEqual(ALLE_GAESTE.ping.aufEinmal + 4);
    expect(b.darf('ping', { id: 'hosthost', host: true })).toBe(true);
  });
  it('wer beim Absender durchkommt, wird beim Empfänger nicht überhört', () => {
    const a = new Bremse(false), b = new Bremse(true), wer = { id: 'mira', host: false };
    for (const art of ['ping', 'strich'] as const) for (let i = 0; i < 50; i++) if (a.darf(art, wer)) expect(b.darf(art, wer)).toBe(true); else expect(i).toBeGreaterThanOrEqual(JE_PERSON[art].aufEinmal);
  });
  it('Striche weichen: zuerst die ältesten derselben Person, die des Hosts nie einem Gast', () => {
    const viele = [{ id: 'h', von: 'host', zahlen: 900 }, ...Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, von: `g${i % 10}`, zahlen: 100 }))];
    const weg = weichen(viele, { von: 'g0', zahlen: 100 }, 'host');
    expect(weg.has('h')).toBe(false);
    expect(weg.has('s0')).toBe(true);
    expect(60 - weg.size + 1).toBe(ZU_SEHEN.stricheAller);
    expect(weichen([{ id: 'a', von: 'g', zahlen: 900 }, { id: 'b', von: 'g', zahlen: 900 }], { von: 'g', zahlen: 900 }, 'host')).toEqual(new Set(['a']));
  });
});
