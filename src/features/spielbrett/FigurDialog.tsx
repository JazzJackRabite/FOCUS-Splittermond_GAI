/** Spielbrett: Figur aussuchen oder ändern – Symbol, Farbe, Name, beim Aufstellen auch mehrere auf einmal */
import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Auswahl, Dialog, Eingabe, Knopf, Wahlknopf } from '../../fundament';
import { NAME_HOECHSTENS, type Figur } from './brett';
import type { Mitspieler } from './runde';
import { FARBEN, Figurbild, SYMBOLE, symbolName, type FarbId, type SymbolId } from './symbole';

export interface Figurwahl { symbol: SymbolId; farbe: FarbId; name: string; anzahl: number; besitzer?: string; /** steht für den eigenen Charakter; fehlt, wenn das hier nicht zur Wahl steht */ held?: boolean }
/** Der eigene Charakter, für den diese Figur stehen kann (eigener.ts) */
export interface Heldenwahl {
  name: string;
  /** diese Figur steht schon für ihn */
  verbunden: boolean;
  /** Name der Figur, die sonst für ihn steht */
  andere: string | null;
  /** wie seine Figur zuletzt aussah */
  aussehen: { symbol: SymbolId; farbe: FarbId } | null;
  /** Initiative ist schon gewürfelt: Sie beginnt auf diesem Feld */
  start: number | null;
}

const GRUPPEN = [{ id: 'held', titel: 'Heldinnen und Helden' }, { id: 'monster', titel: 'Monster' }] as const;

export const FigurDialog: React.FC<{
  /** vorhandene Figur ändern; ohne: neue aufstellen */
  figur?: Figur;
  /** nur Host: Figur jemandem übergeben */
  spieler?: Mitspieler[];
  frei: number;
  farbe: FarbId;
  /** nur bei neuen und eigenen Figuren */
  held?: Heldenwahl;
  onFertig: (w: Figurwahl) => void;
  onSchliessen: () => void;
}> = ({ figur, spieler, frei, farbe: vorgabe, held, onFertig, onSchliessen }) => {
  const [symbol, setSymbol] = useState<SymbolId>(figur?.symbol ?? 'krieger');
  const [farbe, setFarbe] = useState<FarbId>(figur?.farbe ?? vorgabe);
  const [name, setName] = useState(figur?.name ?? '');
  const [anzahl, setAnzahl] = useState(1);
  const [besitzer, setBesitzer] = useState(figur?.besitzer ?? '');
  const [meiner, setMeiner] = useState(!!held?.verbunden);
  const vorher = useRef<{ name: string; symbol: SymbolId; farbe: FarbId } | null>(null);
  /** Name und Aussehen des Charakters eintragen; beim Abwählen kommt zurück, was vorher dastand */
  const waehleMeinen = (an: boolean) => {
    setMeiner(an);
    if (!held) return;
    if (an) {
      vorher.current = { name, symbol, farbe };
      setAnzahl(1);
      if (!figur || !name.trim()) setName(held.name.slice(0, NAME_HOECHSTENS));
      if (!figur && held.aussehen) { setSymbol(held.aussehen.symbol); setFarbe(held.aussehen.farbe); }
    } else if (vorher.current && !figur) { setName(vorher.current.name); setSymbol(vorher.current.symbol); setFarbe(vorher.current.farbe); }
  };
  const vergeben = !!figur && besitzer !== figur.besitzer;
  const hoechstens = meiner ? Math.min(1, frei) : Math.min(12, frei);
  const fertig = () => onFertig({ symbol, farbe, name, anzahl, ...(held && !vergeben ? { held: meiner } : {}), ...(spieler && figur && besitzer !== figur.besitzer ? { besitzer } : {}) });
  return (
    <Dialog
      titel={figur ? 'Figur ändern' : 'Figur aufstellen'}
      untertitel={figur ? undefined : 'Sie steht dann im Vorrat unter dem Rad und mit einem zweiten Marker auf dem Spielfeld.'}
      breite="breit" onSchliessen={onSchliessen}
      fuss={<>
        <Knopf onClick={onSchliessen}>Abbrechen</Knopf>
        <Knopf art="primaer" onClick={fertig} disabled={!figur && hoechstens < 1}>{figur ? 'Übernehmen' : anzahl > 1 ? `${anzahl} Figuren aufstellen` : 'Aufstellen'}</Knopf>
      </>}
    >
      <div className="flex items-center gap-4">
        <Figurbild symbol={symbol} farbe={farbe} groesse={76} />
        <fieldset className="m-0 p-0 border-0 min-w-0">
          <legend className="text-xs text-leise mb-1.5">Farbe</legend>
          <div className="flex flex-wrap gap-1.5">
            {FARBEN.map((f) => (
              <Wahlknopf key={f.id} gewaehlt={farbe === f.id} mittig onClick={() => setFarbe(f.id)} aria-label={f.name} title={f.name} className="w-11 sm:w-auto sm:px-3">
                <span className={`w-5 h-5 rounded-full ${f.grund}`} aria-hidden="true" /><span className="hidden sm:inline text-xs">{f.name}</span>
              </Wahlknopf>
            ))}
          </div>
        </fieldset>
      </div>
      {GRUPPEN.map((g) => (
        <fieldset key={g.id} className="m-0 p-0 border-0 min-w-0">
          <legend className="text-xs text-leise mb-1.5">{g.titel}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-1.5">
            {SYMBOLE.filter((s) => s.gruppe === g.id).map((s) => (
              <Wahlknopf key={s.id} gewaehlt={symbol === s.id} mittig onClick={() => setSymbol(s.id)} className="flex-col! gap-1 px-1">
                <Figurbild symbol={s.id} farbe={farbe} groesse={36} /><span className="text-[11px] leading-tight">{s.name}</span>
              </Wahlknopf>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="grid sm:grid-cols-2 gap-3.5 items-end">
        <div className="flex items-end gap-3">
          <div className="flex-1 min-w-0"><Eingabe beschriftung="Name (freiwillig)" value={name} maxLength={NAME_HOECHSTENS} placeholder={symbolName(symbol)} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') fertig(); }} /></div>
          {held && !vergeben && (
            <label className="shrink-0 flex items-center gap-2 min-h-11 text-sm text-schrift cursor-pointer select-none">
              <input type="checkbox" className="w-4 h-4 shrink-0" checked={meiner} onChange={(e) => waehleMeinen(e.target.checked)} />Mein Charakter
            </label>
          )}
        </div>
        {!figur && (
          <div>
            <div className="text-xs text-leise mb-1.5" id="figur-anzahl">Anzahl</div>
            <div className="flex items-center gap-2" role="group" aria-labelledby="figur-anzahl">
              <Knopf nurSymbol aria-label="Eine weniger" disabled={anzahl <= 1} onClick={() => setAnzahl(anzahl - 1)}><Minus size={16} aria-hidden /></Knopf>
              <span className="w-8 text-center font-titel text-lg text-schrift tabular-nums" aria-live="polite">{anzahl}</span>
              <Knopf nurSymbol aria-label="Eine mehr" disabled={anzahl >= hoechstens} onClick={() => setAnzahl(anzahl + 1)}><Plus size={16} aria-hidden /></Knopf>
              {anzahl > 1 && <span className="text-xs text-leise">werden durchnummeriert</span>}
            </div>
          </div>
        )}
        {figur && spieler && (
          <Auswahl beschriftung="Gehört" value={besitzer} onChange={(e) => setBesitzer(e.target.value)}>
            {!spieler.some((s) => s.id === figur.besitzer) && <option value={figur.besitzer}>niemandem in der Runde</option>}
            {spieler.map((s) => <option key={s.id} value={s.id}>{s.name}{s.host ? ' (Host)' : ''}</option>)}
          </Auswahl>
        )}
      </div>
      {held && meiner && !vergeben && (
        <p className="m-0 text-xs text-leise leading-relaxed" data-testid="figur-held">
          Initiative, Angriffe und Zauber von {held.name || 'deinem offenen Charakter'} bewegen diese Figur. Deine Werte bleiben in diesem Browser.
          {held.andere && ` „${held.andere}“ ist danach eine gewöhnliche Figur.`}
          {held.start !== null && ` Deine Initiative steht schon: Sie beginnt auf Feld ${held.start}.`}
        </p>
      )}
    </Dialog>
  );
};
