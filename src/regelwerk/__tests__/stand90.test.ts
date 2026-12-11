/** Stand 90: Fallen entschärfen mit Meisterschaft (GRW S. 128), Willensanstrengung (GRW S. 115), Werte der Tiergestalt im Bogen (GRW S. 218–219). */
import { describe, expect, it } from 'vitest';
import { aktiverKatalog } from '../bruecke';
import { anwendung, misserfolgErsatz, scheiternMitErsatz } from '../anwendungen';
import { erweiterteProbeEintragen } from '../proben';
import { einsaetzeImSpiel } from '../meisterschaftseinsatz';
import { situativeBoni, wirkungenDesCharakters } from '../wirkungen';
import { gestalt, mitTiergestalt } from '../tiergestalt';
import { archetypen, archetypZuCharakter } from '../archetypen';
import { referenceCharacterResources } from '../../utils/gameResourceManager';
import { calculateCharacter } from '../../utils/characterCalculations';
import type { CharacterState } from '../../types';

// Meisterschaft mit `fallen_misserfolg` aus dem Paket (Name nicht im Quelltext)
const ms = () => Object.values(aktiverKatalog()!.eintraege).find((e) => e.typ === 'meisterschaft' && (e.daten as { strukturiert?: Record<string, unknown> }).strukturiert?.fallen_misserfolg)!;

describe('Fallen entschärfen mit Meisterschaft', () => {
  it('Falle entschärfen: Misserfolg lässt die Probe scheitern', () => {
    const a = anwendung('Schlösser & Fallen', 'Beispielhafte Fallen')!;
    expect(a.probe.misserfolg_meisterschaft_feld).toBe('fallen_misserfolg');
    expect(scheiternMitErsatz(a.folgen.Misslungen!, 3, null)).toEqual({ scheitert: true, delta: null, quelle: null });
    expect(scheiternMitErsatz(a.folgen["Knapp misslungen"]!, 3, null).scheitert).toBe(false);
  });

  it('mit der Meisterschaft nur 1 FP verloren; gescheitert erst ohne Punkte', () => {
    const a = anwendung('Schlösser & Fallen', 'Beispielhafte Fallen')!;
    const e = misserfolgErsatz('fallen_misserfolg', [ms().id])!;
    expect(e).toEqual({ fpVerlust: 1, scheitertBeiNull: true, name: ms().name });
    expect(scheiternMitErsatz(a.folgen.Misslungen!, 3, e)).toEqual({ scheitert: false, delta: -1, quelle: ms().name });
    expect(scheiternMitErsatz(a.folgen.Misslungen!, 1, e)).toEqual({ scheitert: true, delta: -1, quelle: ms().name });
    const p = { fp: 3, proben: 1 };
    const erg = { gelungen: false, eg: -2, patzer: false, triumph: false } as never;
    expect(erweiterteProbeEintragen(p, erg, undefined, -1, false)).toEqual({ fp: 2, proben: 2 });
    expect(erweiterteProbeEintragen(p, erg, undefined, null, true)).toEqual({ fp: 3, proben: 2, gescheitert: true });
  });
});

describe('Willensanstrengung', () => {
  it('Einsatz im Spielmodus: 1 SP, +3 auf Fertigkeiten mit WIL, 30 Ticks, danach Erschöpft 1 für eine Stunde; kein situativer Bonus', () => {
    const id = 'grw:meisterschaft:entschlossenheit:willensanstrengung';
    expect(einsaetzeImSpiel([id])).toEqual([{ quelle: 'Willensanstrengung', splitterpunkte: 1, bonus: 3, attribut: 'WIL', dauerTicks: 30,
      danach: { zustand: 'Erschöpft', stufe: 1, dauer: 'stunde' } }]);
    const k = aktiverKatalog()!;
    expect(situativeBoni(k, wirkungenDesCharakters(k, [id]), 'probe', 'Entschlossenheit', {}).filter((b) => b.quelle === 'Willensanstrengung')).toEqual([]);
  });
});

describe('Tiergestalt im Bogen', () => {
  it('mit der Optionalregel: Attribute, VTD, GSW und Fertigkeiten des Tieres; übrige Fertigkeiten unverändert', () => {
    const k = aktiverKatalog()!;
    const c = referenceCharacterResources(archetypZuCharakter(archetypen(k)[0].id, k)!) as CharacterState;
    const calc = calculateCharacter(c);
    const w = gestalt('grw:kreatur:wolf')!.eintrag.daten;
    const t = mitTiergestalt(calc, { gestalt: 'grw:kreatur:wolf', optional: true });
    expect(t.currentAttributes.BEW).toBe(Number.parseInt(String(w.attribute.BEW), 10));
    expect(t.derived.VTD).toBe(Number.parseInt(String(w.abgeleitete_werte.VTD), 10));
    expect(t.getSkillTotal('Heimlichkeit')).toBe(w.fertigkeiten_refs.find((f: { text: string }) => f.text.startsWith('Heimlichkeit')).wert);
    expect(t.getSkillTotal('Diplomatie')).toBe(calc.getSkillTotal('Diplomatie'));
    expect(t.currentAttributes.MYS).toBe(calc.currentAttributes.MYS);
    expect(t.derived.LP).toBe(calc.derived.LP); // LP führt die Karte
    expect(mitTiergestalt(calc, { gestalt: 'grw:kreatur:wolf' })).toBe(calc);
  });
});
