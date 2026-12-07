/**
 * Wahl der Systemanpassungen (GRW S. 262) für den aktiven Charakter. Texte und Wirkungen aus dem Paket
 * (Werkzeuge/regelpakete/kernregeln.py, `strukturiert.anpassungen`).
 */
import React, { useContext } from 'react';
import { CharacterContext } from '../../context/CharacterContext';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { ohneAnpassungen, systemanpassungen, type Systemanpassung } from '../../regelwerk/systemanpassungen';

/** Was der Editor selbst umsetzt; alles andere ist nur Hinweis für die Gruppe */
function umgesetzt(a: Systemanpassung): string[] {
  const w = a.wirkungen ?? {}; const out: string[] = []; let stufe = false; let preis = false;
  if (w.splitterpunkte !== undefined) out.push(`Splitterpunkte ${w.splitterpunkte}`);
  if (w.ohne_mondzeichen) out.push('kein Mondzeichen');
  for (const ae of a.aenderungen ?? []) {
    const p = ae.pfad.map((t) => (typeof t === 'string' ? t : Object.values(t).join(''))).join('.');
    if (/gesundheitsstufen/.test(p) && ae.entfernen) { if (!stufe) out.push('eine Gesundheitsstufe weniger'); stufe = true; }
    else if (/ruhephase\.lp/.test(p)) out.push(`Ruhephase: LP aus KON × ${ae.setzen}`);
    else if (/ruhephase\.fo_verzehrt/.test(p)) out.push(`Ruhephase: Fokus aus WIL × ${ae.setzen}`);
    else if (/FO\.summe/.test(p)) out.push(`Fokus aus (MYS + WIL) × ${ae.setzen}`);
    else if (/zauber_nach_grad/.test(p) && ae.vom_vorgaenger) out.push('Zauberschwellen eine Stufe tiefer');
    else if (/kosten_ep/.test(p) && ae.teilen) out.push(`EP für Zauber ÷ ${ae.teilen}`);
    else if (/^preis$/.test(p)) preis = true;
  }
  if (preis && w.heiltrank_preisfaktor) out.push(`Heiltränke × ${w.heiltrank_preisfaktor}`);
  if (w.freie_magieschule_punkte) out.push(`kostenlose Magieschule mit ${w.freie_magieschule_punkte} Punkten`);
  if (w.patzer_stufen_senken) out.push(`Patzertabelle −${w.patzer_stufen_senken} Stufen`);
  return out;
}

export const SystemanpassungenWahl: React.FC = () => {
  const ctx = useContext(CharacterContext);
  const { katalog } = useRegelwerk();
  const alle = systemanpassungen(ohneAnpassungen(katalog ?? aktiverKatalog()));
  if (!ctx || !alle.length) return null;
  const gewaehlt = ctx.state.systemanpassungen ?? [];
  const umschalten = (s: string, an: boolean) =>
    ctx.dispatch({ type: 'SET_SYSTEMANPASSUNGEN', payload: an ? [...gewaehlt.filter((x) => x !== s), s] : gewaehlt.filter((x) => x !== s) });
  const name = (s: string) => alle.find((a) => a.schluessel === s)?.name ?? s;

  return (
    <div className="bg-erhoeht p-4 rounded-karte border border-rahmen" data-testid="systemanpassungen">
      <h3 className="font-bold text-sm text-gold-hell mb-1">Systemanpassungen (GRW S. 262)</h3>
      <p className="text-xs text-leise leading-relaxed mb-2">
        Gilt für den aktiven Charakter{ctx.state.name ? ` (${ctx.state.name})` : ''}. Laut Regelwerk in Absprache mit der ganzen Gruppe.
      </p>
      <div className="space-y-2">
        {alle.map((a) => {
          const teile = a.kombiniert ?? [];
          const durch = alle.filter((x) => x.kombiniert?.includes(a.schluessel) && gewaehlt.includes(x.schluessel)).map((x) => x.name);
          const liste = umgesetzt(a);
          return (
            <label key={a.schluessel} className="flex items-start gap-3 cursor-pointer min-h-11">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-gold cursor-pointer" data-testid={`sysanp-${a.schluessel}`}
                checked={gewaehlt.includes(a.schluessel) || durch.length > 0} disabled={durch.length > 0}
                onChange={(e) => umschalten(a.schluessel, e.target.checked)} />
              <span>
                <span className="block font-bold text-sm text-schrift">{a.name}</span>
                <span className="block text-xs text-leise leading-relaxed">
                  {teile.length ? `Kombiniert ${teile.map(name).join(' und ')}.` : (a.belege ?? []).map((b) => b.text).join(' ')}
                </span>
                {durch.length > 0 && <span className="block text-xs text-leise">Enthalten in {durch.join(', ')}.</span>}
                {liste.length > 0 && <span className="block text-xs text-schrift mt-0.5">Der Editor rechnet: {liste.join(' · ')}.</span>}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
};
