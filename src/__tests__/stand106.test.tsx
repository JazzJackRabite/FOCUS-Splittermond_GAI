/**
 * Stand 106: Tick-Kosten mit Zuständen und Meisterschaften. Benommen verlangsamt jede Handlung (GRW S. 168);
 * Meisterschaften ändern WGS, Bereitmachen, einzelne Handlungen und die Dauer von Anwendungen (Paketfeld tick_aenderung).
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Katalog } from '../regelwerk/katalog';
import { basisAusDateien } from '../regelwerk/__tests__/hilfen';
import { angriffsTicks, fertigkeitsTicks, handlungen, handlungFuer, tickAenderungen, tickregeln, zauberTicks, zustandsTicks, type TickKontext } from '../regelwerk/tickkosten';
import { HandlungenKarte } from '../components/play/Handlungsliste';
import type { Mastery } from '../types';

const b = basisAusDateien();
const K = new Katalog(b.manifest, [b.basis]);
const m = (name: string, skill: string): Mastery => ({ id: name, name, tier: 1, cost: 0, isFree: false, isCreationBonus: false, source: 'GRW', skill });
const meister = (l: [string, string][]) => {
  const out: Record<string, Mastery[]> = {};
  for (const [n, s] of l) (out[s] ??= []).push(m(n, s));
  return tickAenderungen({ masteries: out }, K);
};
const kx = (anp: TickKontext['aenderungen'], zuschlag = 0, benommen = 0): TickKontext => ({ zuschlag, benommen, aenderungen: anp });

describe('Meisterschaften aus dem Paket', () => {
  it('werden mit der Fertigkeit aufgelöst, unter der der Held sie führt (auch mit Schwellenangabe im Namen)', () => {
    const l = meister([['Klingentanz (S3)', 'Klingenwaffen'], ['Schnellschütze I', 'Schusswaffen'], ['Stehaufmännchen', 'Akrobatik']]);
    expect(l.find((a) => a.quelle === 'Klingentanz')).toMatchObject({ ziel: 'wgs', fertigkeit: 'Klingenwaffen', weniger: 1, mindestens: 3 });
    expect(l.find((a) => a.quelle === 'Schnellschütze I')).toMatchObject({ ziel: 'bereitmachen', fertigkeit: 'Schusswaffen' });
    expect(l.find((a) => a.quelle === 'Stehaufmännchen')).toMatchObject({ ziel: 'handlung', ticks: 3 });
  });
  it('Klingentanz: WGS der eigenen Fertigkeit −1, nie unter 3; andere Fertigkeiten unverändert', () => {
    const l = meister([['Klingentanz', 'Klingenwaffen']]);
    expect(angriffsTicks(6, true, kx(l), K, { skill: 'Klingenwaffen' })!.gesamt).toBe(5);
    expect(angriffsTicks(4, true, kx(l), K, { skill: 'Klingenwaffen' })!.gesamt).toBe(3);
    expect(angriffsTicks(3, true, kx(l), K, { skill: 'Klingenwaffen' })!.gesamt).toBe(3);
    expect(angriffsTicks(6, true, kx(l), K, { skill: 'Hiebwaffen' })!.gesamt).toBe(6);
    // Zuschlag kommt nach der Minderung dazu
    expect(angriffsTicks(6, true, kx(l, 2), K, { skill: 'Klingenwaffen' })!.schritte[0].teile).toEqual(['WGS 6', 'Klingentanz −1', 'Tick-Zuschlag 2']);
  });
  it('Improvisation: nur Waffen mit dem Merkmal Improvisiert', () => {
    const l = meister([['Improvisation', 'Hiebwaffen']]);
    expect(angriffsTicks(8, true, kx(l), K, { skill: 'Hiebwaffen', merkmale: 'Improvisiert, Wuchtig' })!.gesamt).toBe(6);
    expect(angriffsTicks(8, true, kx(l), K, { skill: 'Hiebwaffen', merkmale: 'Wuchtig' })!.gesamt).toBe(8);
  });
  it('Schnellschütze I und II: Bereitmachen insgesamt −2, nicht −3; der Schuss bleibt', () => {
    const l = meister([['Schnellschütze I', 'Schusswaffen'], ['Schnellschütze II', 'Schusswaffen']]);
    const t = angriffsTicks(7, false, kx(l), K, { skill: 'Schusswaffen' })!;
    expect(t.schritte.map((s) => s.ticks)).toEqual([5, 3]);
    expect(angriffsTicks(7, false, kx(l), K, { skill: 'Wurfwaffen' })!.schritte[0].ticks).toBe(7);
  });
  it('Schnellziehen (Fingerfertigkeit): Bereitmachen einer Wurfwaffe −1', () => {
    const l = meister([['Schnellziehen', 'Fingerfertigkeit']]);
    expect(angriffsTicks(5, false, kx(l), K, { skill: 'Wurfwaffen' })!.schritte[0].ticks).toBe(4);
    expect(angriffsTicks(5, false, kx(l), K, { skill: 'Schusswaffen' })!.schritte[0].ticks).toBe(5);
  });
  it('Stehaufmännchen: Aufstehen 3 Ticks als sofortige Aktion – damit gilt auch der Tick-Zuschlag', () => {
    const l = meister([['Stehaufmännchen', 'Akrobatik']]);
    const auf = handlungen(K).find((h) => h.name === 'Aufstehen (liegend)')!;
    expect(handlungFuer(auf, kx([]), tickregeln(K)).ticks).toBe(6);
    expect(handlungFuer(auf, kx(l), tickregeln(K))).toMatchObject({ ticks: 3, art: 'Sofortige Aktion' });
    expect(handlungFuer(auf, kx(l, 2), tickregeln(K)).ticks).toBe(5);
    expect(handlungFuer(auf, kx([], 2), tickregeln(K)).ticks).toBe(6); // kontinuierlich: ohne Zuschlag
  });
  it('Meisterschaften mit Bedingung erscheinen als Hinweis, nicht als Wert', () => {
    const l = meister([['Opportunist', 'Stangenwaffen'], ['Schnelle Schildabwehr', 'Zähigkeit']]);
    const h = (n: string) => handlungFuer(handlungen(K).find((x) => x.name === n)!, kx(l), tickregeln(K));
    expect(h('Aktive Abwehr').ticks).toBe(3);
    expect(h('Aktive Abwehr').hinweise.join()).toContain('Schnelle Schildabwehr: 2 Ticks mit Schild');
    expect(h('Gelegenheitsangriff').hinweise.join()).toContain('Opportunist: 3 Ticks weniger mit Stangenwaffen');
  });
  it('Flinke Dietriche ersetzt die Dauer je Probe; Lebensretter ergänzt die Behandlung Sterbender', () => {
    expect(fertigkeitsTicks('Schlösser & Fallen', K, meister([['Flinke Dietriche', 'Schlösser und Fallen']]))[0].dauer).toBe('10 Ticks je Probe (Flinke Dietriche)');
    expect(fertigkeitsTicks('Heilkunde', K, meister([['Lebensretter', 'Heilkunde']]))).toEqual([expect.objectContaining({ titel: 'Sterbend behandeln', dauer: '20 Ticks (Lebensretter)' })]);
    expect(fertigkeitsTicks('Heilkunde', K)).toEqual([]);
  });
});

describe('Benommen verlangsamt jede Handlung', () => {
  it('je Stufe 1 Tick; andere Zustände nicht', () => {
    expect(zustandsTicks([{ id: '1', key: 'Benommen', level: 2 }, { id: '2', key: 'Erschöpft', level: 3 }], K)).toBe(2);
    expect(zustandsTicks([], K)).toBe(0);
  });
  it('Angriff, beide Schritte des Fernkampfs, beide Schritte des Zauberns, jede Zeile der Übersicht', () => {
    expect(angriffsTicks(8, true, kx([], 1, 2), K)!.gesamt).toBe(11);
    expect(angriffsTicks(7, false, kx([], 0, 1), K)!.schritte.map((s) => s.ticks)).toEqual([8, 4]);
    expect(zauberTicks('8 Ticks', 0, undefined, K, 1)!.schritte.map((s) => s.ticks)).toEqual([9, 4]);
    render(<HandlungenKarte kontext={kx([], 0, 1)} />);
    expect(screen.getByTestId('handlung-Laufen').textContent).toContain('6 Ticks');
    expect(screen.getByTestId('handlung-Nahkampfangriff').textContent).toContain('Waffengeschwindigkeit + 1');
    expect(screen.getByTestId('handlungen-zuschlag').textContent).toContain('Benommen');
  });
  it('herausragender Nahkampfangriff bleibt mindestens 3 Ticks, auch mit Klingentanz', () => {
    const t = angriffsTicks(4, true, kx(meister([['Klingentanz', 'Klingenwaffen']])), K, { skill: 'Klingenwaffen' })!;
    expect(t.gesamt).toBe(3);
  });
});

import { mitZustaenden, zustandswerte } from '../regelwerk/zustandswerte';
import { zustaendeFuerAbzuege } from '../regelwerk/staerkenfelder';
import type { CharacterState } from '../types';

describe('Manöver mit eigener Dauer (Entwaffnen: 5 Ticks + halbe WGS, GRW S. 95)', () => {
  const ent = { name: 'Entwaffnen', ticks: 5, wgsFaktor: 0.5 };
  it('halbe WGS kaufmännisch gerundet, Zuschlag und Benommen kommen dazu', () => {
    expect(angriffsTicks(8, true, kx([]), K, { manoever: ent })!.gesamt).toBe(9);
    expect(angriffsTicks(7, true, kx([]), K, { manoever: ent })!.gesamt).toBe(9);
    expect(angriffsTicks(7, true, kx([], 1, 1), K, { manoever: ent })!.gesamt).toBe(11);
  });
  it('erst die Änderungen der WGS, dann halbieren (Kernregel Rundung, GRW S. 11)', () => {
    const l = meister([['Klingentanz', 'Klingenwaffen']]);
    expect(angriffsTicks(7, true, kx(l), K, { skill: 'Klingenwaffen', manoever: ent })!.gesamt).toBe(8);
  });
  it('das Manöver steht im Paket', () => {
    const e = K.get('grw:meisterschaft:allgemeine-nahkampfmeisterschaften:entwaffnen')!;
    expect(e.daten.manoeverwirkung.dauer).toEqual({ ticks: 5, wgs_faktor: 0.5 });
  });
});

describe('Rundung: stets kaufmännisch (GRW S. 11)', () => {
  it('Kernregel im Paket', () => {
    expect(K.get('grw:regel:grundregeln:rundung')!.daten.strukturiert).toMatchObject({ art: 'kaufmännisch', erst_modifikatoren_dann_teilen: true });
  });
  it('Lahm halbiert die Geschwindigkeit: 7 → 4 (3,5 aufgerundet); Erschöpft vorher abgezogen: 8 − 1 = 7 → 4', () => {
    expect(mitZustaenden('GSW', 7, zustandswerte([{ id: '1', key: 'Lahm' }], K))).toBe(4);
    expect(mitZustaenden('GSW', 6, zustandswerte([{ id: '1', key: 'Lahm' }], K))).toBe(3);
    expect(mitZustaenden('GSW', 8, zustandswerte([{ id: '1', key: 'Lahm' }, { id: '2', key: 'Erschöpft', level: 1 }], K))).toBe(4);
  });
  it('Ausdauernd halbiert die Abzüge durch Erschöpft: Stufe 1 bleibt 1, 2 → 1, 3 → 2', () => {
    const held = { strengthsList: [{ name: 'Ausdauernd', level: 1 }] } as unknown as CharacterState;
    const stufe = (n: number) => zustaendeFuerAbzuege(held, [{ key: 'Erschöpft', level: n }], K)[0]?.level;
    expect(stufe(1)).toBe(1);
    expect(stufe(2)).toBe(1);
    expect(stufe(3)).toBe(2);
  });
});

import { herausragendTicks } from '../regelwerk/tickkosten';

describe('Zielen und Lücke suchen verlängern den Angriff', () => {
  it('Fernkampf: Bereitmachen, Zielen, Angriff; Nahkampf: Lücke suchen, Angriff', () => {
    const f = angriffsTicks(7, false, kx([], 1), K, { vorbereitung: { name: 'Zielen', ticks: 4 } })!;
    expect(f.schritte.map((s) => [s.name.split(' ').pop(), s.ticks])).toEqual([['bereitmachen', 7], ['Zielen', 4], ['Fernkampfangriff', 4]]);
    expect(f.gesamt).toBe(15);
    expect(angriffsTicks(8, true, kx([], 0, 1), K, { vorbereitung: { name: 'Lücke suchen', ticks: 2 } })!.gesamt).toBe(12);
  });
  it('herausragend senkt nur den Angriff selbst', () => {
    const t = angriffsTicks(8, true, kx([]), K, { vorbereitung: { name: 'Lücke suchen', ticks: 4 } })!;
    expect(herausragendTicks(t, 'Herausragend gelungen', true, K)).toMatchObject({ ticks: 7, weniger: 1 });
  });
});

import { AbwehrFolgen } from '../components/play/AbwehrFolgen';
import { CharacterContext } from '../context/CharacterContext';
import { DEFAULT_STATE } from '../hooks/useCharacterState';
const mitHeld = (kind: React.ReactNode) => <CharacterContext.Provider value={{ state: DEFAULT_STATE, dispatch: () => {}, calc: { maxLP: 8 } } as never}>{kind}</CharacterContext.Provider>;
import { abwehrFolgen } from '../regelwerk/spieltisch';
import type { AbwehrAnzeige } from '../regelwerk/abwehr';

describe('Aktive Abwehr: Dauer mit Benommen und herausragend', () => {
  const anz = (wert: number, zusatz?: number): AbwehrAnzeige => ({ widerstand: 'VTD', wert: 15, defensivEg: 0, bonusBeiGelingen: 1, bonusJeEg: 1, quelle: 'GRW', ticks: { wert, quelle: 'GRW', ...(zusatz ? { zusatz } : {}) } } as AbwehrAnzeige);
  const f = abwehrFolgen()!;
  it('gelungen: Grunddauer + Benommen', () => {
    render(mitHeld(<AbwehrFolgen abwehr={anz(f.ticks, 1)} stufe="gelungen" />));
    expect(screen.getByTestId('abwehr-ticks').textContent).toContain(`Dauer: ${f.ticks + 1} Ticks`);
  });
  it('herausragend: erst die Grenze, dann Benommen; gesparte Ticks richtig benannt', () => {
    render(mitHeld(<AbwehrFolgen abwehr={anz(f.ticks, 1)} stufe="herausragend" />));
    const t = screen.getByTestId('abwehr-ticks').textContent!;
    expect(t).toContain(`Dauer: ${f.herausragendTicks + 1} Ticks`);
    expect(t).toContain(`${f.ticks - f.herausragendTicks} Tick`);
  });
  it('herausragend mit Schnelle Schildabwehr (schon 2 Ticks): nichts gespart', () => {
    render(mitHeld(<AbwehrFolgen abwehr={anz(f.herausragendTicks)} stufe="herausragend" />));
    expect(screen.getByTestId('abwehr-ticks').textContent).not.toContain('gespart');
  });
});
