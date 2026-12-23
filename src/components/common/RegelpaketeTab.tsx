import React, { useRef, useState } from 'react';
import { Knopf } from '../../fundament';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { BookOpen, CheckCircle2, Lock, Trash2, Upload, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useRegelwerk } from '../../regelwerk/RegelwerkContext';

/** Einstellungen → Regelpakete: Grundregelwerk (eingebaut) und hochgeladene Grimoires (.grim) verwalten. */
export const RegelpaketeTab: React.FC = () => {
  const rw = useRegelwerk();
  const eingabe = useRef<HTMLInputElement>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [zuEntfernen, setZuEntfernen] = useState<{ id: string; titel: string } | null>(null);

  const beiDateien = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const dateien = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!dateien.length) return;
    setLaeuft(true);
    const r = await rw.hochladen(dateien);
    setLaeuft(false);
    if (r.geladen.length) toast.success(`Geladen: ${r.geladen.join(', ')}`);
    for (const f of r.fehler) toast.error(f, { duration: 7000 });
  };

  if (rw.status === 'laedt') return <p className="text-sm text-leise p-4">Regelpakete werden geladen …</p>;
  if (rw.status === 'fehler' || rw.status === 'nicht_verfuegbar') {
    return <p className="text-sm text-schrift p-4">Regelpakete konnten nicht geladen werden{rw.fehler ? `: ${rw.fehler}` : '.'}</p>;
  }
  const basisInfo = rw.basis!.basis.info;
  const geladen = new Set([basisInfo.id, ...rw.grimoires.map(b => b.info.id)]);
  const bekannt = (rw.basis!.manifest.bekannte_pakete ?? []).filter(p => !geladen.has(p.id));
  const anzahl = rw.katalog ? Object.keys(rw.katalog.eintraege).length : 0;

  return (
    <div className="overflow-y-auto space-y-4 pr-1.5 flex-1 custom-scrollbar modal-body-scroll">
      <input ref={eingabe} type="file" accept=".grim" multiple className="hidden" onChange={beiDateien} data-testid="regelpakete-upload" />
      <div className="bg-flaeche p-4 rounded-karte border border-rahmen">
        <h3 className="font-bold text-sm text-gold-hell mb-1 flex items-center gap-2"><BookOpen size={18} className="text-gold" /><span>Geladene Regelwerke</span></h3>
        <p className="text-xs text-leise mb-3">{anzahl} Regeleinträge im Katalog.</p>
        <ul className="space-y-2">
          <li className="flex items-center justify-between gap-2 p-2 rounded-knopf border border-rahmen bg-flaeche">
            <span className="flex items-center gap-2 text-sm min-w-0"><Lock size={14} className="text-gold shrink-0" /><strong>{basisInfo.titel}</strong></span>
            <span className="text-xs text-leise shrink-0"><span className="max-sm:hidden">eingebaut · </span>{rw.basis!.basis.paket.eintraege.length}<span className="max-sm:hidden"> Einträge</span></span>
          </li>
          {rw.grimoires.map(b => {
            const aus = rw.ausgelassen.find(a => a.id === b.info.id);
            return (
              <li key={b.info.id} className="flex items-center justify-between gap-2 p-2 rounded-knopf border border-rahmen bg-flaeche">
                <span className="flex items-center gap-2 text-sm min-w-0">
                  {aus ? <AlertTriangle size={14} className="text-erschoepft shrink-0" /> : <CheckCircle2 size={14} className="text-unverletzt shrink-0" />}
                  <span><strong>{b.info.titel}</strong>{aus && <span className="block text-xs text-erschoepft">nicht aktiv: {aus.grund}</span>}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-leise shrink-0">
                  <span>{b.paket.eintraege.length}<span className="max-sm:hidden"> Einträge</span></span>
                  <Knopf nurSymbol onClick={() => setZuEntfernen(b.info)} aria-label={`${b.info.titel} entfernen`} title="Entfernen">
                    <Trash2 size={15} />
                  </Knopf>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="bg-flaeche p-4 rounded-karte border border-rahmen">
        <h3 className="font-bold text-sm text-gold-hell mb-1 flex items-center gap-2"><Upload size={18} className="text-gold" /><span>Grimoires laden</span></h3>
        <p className="text-xs text-leise leading-relaxed mb-3">
          Wähle Grimoires aus (Dateien mit der Endung <code>.grim</code>, z. B. <code>magie.grim</code>, aus dem Ordner <code>Regelpakete/editor/grimoires</code>). Sie werden nur in diesem Browser gespeichert, nicht hochgeladen und nicht mit anderen geteilt.
          {!rw.dauerhaft && <strong className="block text-erschoepft mt-1">Dieser Browser erlaubt keine dauerhafte Speicherung; die Grimoires bleiben nur bis zum Neuladen.</strong>}
        </p>
        <Knopf art="sekundaer" disabled={laeuft} onClick={() => eingabe.current?.click()} className="text-sm font-bold">
          <Upload size={16} />{laeuft ? 'Lade …' : 'Grimoires auswählen'}
        </Knopf>
        {bekannt.length > 0 && (
          <p className="text-xs text-leise mt-3">Noch nicht geladen: {bekannt.map(p => p.kuerzel).join(', ')}</p>
        )}
        {rw.meldungen.map(m => <p key={m} className="text-xs text-erschoepft mt-2">{m}</p>)}
      </div>
      {zuEntfernen && (
        <ConfirmDialog title="Grimoire entfernen?" jaText="Entfernen"
          message={`„${zuEntfernen.titel}“ wird aus diesem Browser entfernt. Was deine Helden daraus gelernt haben, bleibt gespeichert; Regeltexte und Berechnungen aus dem Buch fehlen, bis du die Datei wieder lädst.`}
          onCancel={() => setZuEntfernen(null)} onConfirm={() => { rw.entfernen(zuEntfernen.id); setZuEntfernen(null); }} />
      )}
    </div>
  );
};
