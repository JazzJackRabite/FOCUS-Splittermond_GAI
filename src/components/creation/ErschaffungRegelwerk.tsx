import React, { useMemo } from 'react';
import { Knopf } from '../../fundament';
import { regelverstoss } from '../../fundament/hausregeln';
import { anzahl } from '../../utils/worte';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useCharacter } from '../../context/CharacterContext';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import { freieErschaffungText, kulturBeigaben, modulAuswahlListe, modulBeschreibungen, moduleDerArt, modulGruppen, modulWerte, pruefeErschaffungImEditor, type ModulGruppe } from '../../regelwerk/erschaffungEditor';
import type { Katalog } from '../../regelwerk/katalog';
import type { ErschaffungsModulWahl, ErschaffungsModulZustand } from '../../types';

type Art = 'kultur' | 'abstammung';
const TITEL: Record<Art, string> = { kultur: 'Kultur (Schritt 3)', abstammung: 'Abstammung (Schritt 4)' };
const ModulAuswahl: React.FC<{ art: Art; k: Katalog }> = ({ art, k }) => {
  const { state, dispatch, calc } = useCharacter();
  const zustand = state.erschaffung?.[art] ?? null;
  const module = useMemo(() => moduleDerArt(k, art), [k, art]);
  const g = zustand?.modul ? modulGruppen(k, zustand.modul) : null;
  const ergebnis = zustand?.modul ? modulWerte(k, zustand.modul, zustand.wahl) : null;
  const beigaben = art === 'kultur' && zustand?.modul ? kulturBeigaben(k, zustand.modul) : null;
  const eingetragen = !!zustand?.angewendet;
  const setze = (m: ErschaffungsModulZustand | null) => dispatch({ type: 'ERSCHAFFUNG_MODUL_SETZEN', payload: { art, modul: m } });
  const waehle = (teil: Partial<ErschaffungsModulWahl>) => zustand && setze({ ...zustand, wahl: { ...(zustand.wahl ?? {}), ...teil } });

  const eintragen = () => {
    if (!ergebnis || ergebnis.fehlend.length) return;
    // passt das Modul noch hinein? Sonst stünden am Ende mehr Punkte da, als die Erschaffung hergibt
    const u = calc.creationUsage; const w = ergebnis.werte;
    if (u) {
      const summe = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
      const mehr = (n: number, frei: number, ein: string, viele: string) => (n > 0 && n > frei ? [`${anzahl(n, ein, viele)}, frei ${Math.max(0, frei) === 1 ? 'ist' : 'sind'} ${Math.max(0, frei)}`] : []);
      const st = w.staerke && !state.strengthsList.some(s => s.name === w.staerke!.name && !s.isRacial) ? w.staerke.stufe : 0;
      const zuViel = [
        ...mehr(summe(w.fertigkeiten), u.skillLimit - u.skill, 'Fertigkeitspunkt', 'Fertigkeitspunkte'),
        ...mehr(summe(w.ressourcen), u.resourceLimit - u.resource, 'Ressourcenpunkt', 'Ressourcenpunkte'),
        ...mehr(st, u.strengthLimit - u.strength, 'Stärkenpunkt', 'Stärkenpunkte'),
      ];
      const zuHoch = Object.entries(w.fertigkeiten).filter(([n, x]) => (state.skillsBase[n] ?? 0) + x > u.skillMax).map(([n, x]) => `${n} käme auf ${(state.skillsBase[n] ?? 0) + x} (höchstens ${u.skillMax})`);
      if ((zuViel.length || zuHoch.length) && regelverstoss([zuViel.length ? `Das Modul bringt mit: ${zuViel.join('; ')}.` : '', zuHoch.length ? `${zuHoch.join('; ')}.` : '', 'Nimm zuerst Punkte zurück.'].filter(Boolean).join(' '))) return;
    }
    const beschreibungen = modulBeschreibungen(k, ergebnis.werte.meisterschaft ?? undefined);
    // Kultur: Muttersprache und Basargnomisch (GRW S. 25–26), solange noch Start-Sprachen frei sind, und die Heimatregion für die Kulturkunde
    const frei = Math.max(0, (calc.creationUsage?.languageLimit ?? 0) - (state.languagesList ?? []).length);
    const sprachen = (beigaben?.sprachen ?? []).filter(x => !(state.languagesList ?? []).some(l => l.name === x.name)).slice(0, frei)
      .map(x => ({ name: x.name, level: 1, source: 'creation' as const, pointCost: 0, isFree: true, desc: x.mutter ? 'Muttersprache' : 'Handelssprache', sourceRef: x.quelle, page: x.seite }));
    const werte = art === 'kultur' ? { ...ergebnis.werte, ...(sprachen.length ? { sprachen } : {}), ...(beigaben?.region ? { heimatregion: beigaben.region } : {}) } : ergebnis.werte;
    dispatch({ type: 'ERSCHAFFUNG_MODUL_EINTRAGEN', payload: { art, werte, beschreibungen } });
  };

  const gruppe = (feld: 'fertigkeiten' | 'ressourcen', gr: ModulGruppe) => {
    const opts = modulAuswahlListe(k, gr);
    if (opts.length <= 1 && gr.restVon === undefined) return <li key={`${feld}${gr.index}`}>{gr.text}</li>;
    const wert = zustand?.wahl?.[feld]?.[String(gr.index)] ?? '';
    return (
      <li key={`${feld}${gr.index}`} className="flex flex-wrap items-center gap-2">
        <span>{gr.text}:</span>
        <select value={wert} disabled={eingetragen} aria-label={gr.text}
          onChange={e => waehle({ [feld]: { ...(zustand?.wahl?.[feld] ?? {}), [String(gr.index)]: e.target.value } })}
          className="border border-rahmen rounded-knopf px-1 py-0.5 text-xs bg-flaeche text-schrift">
          <option value="">– wählen –</option>
          {/* „das andere“: nur, was in der Bezugsgruppe nicht gewählt ist */}
          {(gr.restVon !== undefined ? (g?.[feld][gr.restVon].optionen.filter(o => o.id && o.id !== zustand?.wahl?.[feld]?.[String(gr.restVon)]).map(o => ({ id: o.id!, text: o.text })) ?? []) : opts).map(o => <option key={o.id} value={o.id}>{o.text}</option>)}
        </select>
      </li>
    );
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs uppercase text-leise font-bold">{TITEL[art]}</label>
      <select value={zustand?.modul ?? ''} disabled={eingetragen} aria-label={TITEL[art]}
        onChange={e => setze(e.target.value ? { modul: e.target.value } : null)}
        className="w-full border border-rahmen rounded-knopf px-2 py-1 text-sm bg-flaeche text-schrift disabled:bg-erhoeht">
        <option value="">Frei verteilen</option>
        {zustand?.modul && !g && <option value={zustand.modul}>Modul aus einem nicht geladenen Grimoire</option>}
        {module.map(m => {
          const buch = m.quelle.paket !== 'grw' ? k.pakete[m.quelle.paket]?.kuerzel ?? m.quelle.paket : '';
          return <option key={m.id} value={m.id}>{m.name}{buch && buch !== m.name ? ` (${buch})` : ''}</option>;
        })}
      </select>
      {!zustand?.modul && <p className="text-xs text-leise">{freieErschaffungText(k, art)}</p>}
      {zustand?.modul && !g && (
        <div className="text-xs text-schrift bg-erhoeht border border-dashed border-rahmen rounded-knopf p-2 space-y-2" role="note" data-testid={`modul-fehlt-${art}`}>
          <p className="m-0">Dieses Modul steht in einem Grimoire, das hier nicht geladen ist. Lade es im Menü unter „Regelpakete“.{eingetragen ? ' Die eingetragenen Werte bleiben erhalten.' : ''}</p>
          {eingetragen && <Knopf onClick={() => dispatch({ type: 'ERSCHAFFUNG_MODUL_AUSTRAGEN', payload: { art } })}>Werte wieder austragen</Knopf>}
        </div>
      )}
      {g && (
        <div className="text-xs text-schrift bg-erhoeht border border-dashed border-rahmen rounded-knopf p-2 space-y-1">
          <ul className="list-disc list-inside space-y-0.5">
            {g.fertigkeiten.map(gr => gruppe('fertigkeiten', gr))}
            {g.ressourcen.map(gr => gruppe('ressourcen', gr))}
          </ul>
          {g.staerken.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span>Stärke:</span>
              {g.staerken.length === 1 ? <strong>{g.staerken[0].text}</strong> : (
                <select value={zustand?.wahl?.staerke ?? ''} disabled={eingetragen} aria-label="Stärke des Moduls" onChange={e => waehle({ staerke: e.target.value })}
                  className="border border-rahmen rounded-knopf px-1 py-0.5 text-xs bg-flaeche text-schrift">
                  <option value="">– wählen –</option>
                  {g.staerken.filter(o => o.id).map(o => <option key={o.id} value={o.id}>{o.text}</option>)}
                </select>
              )}
            </div>
          )}
          {g.meisterschaften.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span>Meisterschaft:</span>
              {g.meisterschaften.length === 1 ? <strong>{g.meisterschaften[0].text}</strong> : (
                <select value={zustand?.wahl?.meisterschaft ?? ''} disabled={eingetragen} aria-label="Meisterschaft des Moduls"
                  onChange={e => waehle({ meisterschaft: e.target.value === '' ? undefined : Number(e.target.value) })}
                  className="border border-rahmen rounded-knopf px-1 py-0.5 text-xs bg-flaeche text-schrift">
                  <option value="">– wählen –</option>
                  {g.meisterschaften.map((o, i) => <option key={i} value={i}>{o.text}</option>)}
                </select>
              )}
            </div>
          )}
          {g.kulturkunde && <div>Kulturkunde: <strong>{g.kulturkunde}</strong> (kostenlos)</div>}
          {beigaben && beigaben.sprachen.length > 0 && (
            <div data-testid="kultur-sprachen">Sprachen: <strong>{beigaben.sprachen.map(x => x.name).join(', ')}</strong> (GRW S. 25–26){beigaben.wahl && ` · ${beigaben.wahl}`}</div>
          )}
          <div className="pt-1">
            {eingetragen ? (
              <Knopf onClick={() => dispatch({ type: 'ERSCHAFFUNG_MODUL_AUSTRAGEN', payload: { art } })}
                >Werte wieder austragen</Knopf>
            ) : (
              <Knopf art="sekundaer" disabled={!ergebnis || ergebnis.fehlend.length > 0 || state.mode !== 'creation'} onClick={eintragen}
                className="disabled:cursor-not-allowed"
                title={ergebnis?.fehlend.length ? `Noch wählen: ${ergebnis.fehlend.join(', ')}` : undefined}>
                Modulwerte eintragen
              </Knopf>
            )}
            {!eingetragen && ergebnis && ergebnis.fehlend.length > 0 && <span className="ml-2 text-erschoepft">Noch wählen: {ergebnis.fehlend.join(', ')}</span>}
          </div>
        </div>
      )}
    </div>
  );
};

/** Kultur- und Abstammungsmodule wählen und die Erschaffung nach GRW S. 22–30 prüfen. Nur mit geladenen Regelpaketen. */
export const ErschaffungRegelwerk: React.FC = () => {
  const { katalog } = useRegelwerk();
  const { state } = useCharacter();
  const pruefung = useMemo(() => (katalog ? pruefeErschaffungImEditor(state, katalog) : null), [state, katalog]);
  if (!katalog || state.mode !== 'creation') return null;
  const fehler = pruefung?.befunde.filter(b => b[0] === 'fehler') ?? [];
  const sl = pruefung?.befunde.filter(b => b[0] === 'spielleiter') ?? [];
  return (
    <div className="bg-flaeche p-5 rounded-karte border border-rahmen relative" data-testid="erschaffung-regelwerk">
      <h3 className="font-bold text-[17px] mb-4 border-b border-gold pb-2 fantasy-font text-gold-hell">Kultur & Abstammung</h3>
      <div className="space-y-4">
        <ModulAuswahl art="kultur" k={katalog} />
        <ModulAuswahl art="abstammung" k={katalog} />
        <p className="text-xs text-leise">
          Ausbildung (Schritt 5) und Schritt 7 verteilst du wie bisher frei; die Prüfung ordnet die übrigen Punkte den Schritten zu.
        </p>
      </div>
      <div className="mt-4 border-t border-rahmen pt-3" aria-live="polite">
        <h4 className="font-bold text-sm text-gold-hell mb-2">Regelprüfung der Erschaffung (GRW S. 22–30)</h4>
        {pruefung && !pruefung.ausgesetzt && fehler.length === 0 && sl.length === 0 && (
          <p className="text-sm text-schrift flex items-center gap-2"><CheckCircle2 size={16} /> Alle Schritte stimmen.</p>
        )}
        <ul className="space-y-1 text-xs">
          {fehler.map(([, t]) => <li key={t} className="flex gap-1.5 text-schrift"><XCircle size={14} className="shrink-0 mt-0.5" />{t}</li>)}
          {sl.map(([, t]) => <li key={t} className="flex gap-1.5 text-erschoepft"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{t}</li>)}
          {(pruefung?.hinweise ?? []).map(t => <li key={t} className="flex gap-1.5 text-leise"><Info size={14} className="shrink-0 mt-0.5" />{t}</li>)}
        </ul>
      </div>
    </div>
  );
};
