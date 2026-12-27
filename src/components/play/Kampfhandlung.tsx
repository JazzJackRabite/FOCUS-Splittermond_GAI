/**
 * Fenster zu einer Handlung im Kampf (GRW S. 159–166), geöffnet mit der Kennung aus dem Paket (`session.oeffneHandlung`): aus der
 * Handlungsliste, vom Spielbrett oder aus der Zeile „Haltung“. Angriff und Zauber wählen hier nur Waffe oder Zauber und gehen
 * dann in ihre eigenen Fenster. Mit einer Figur auf dem Rad wirken kontinuierliche Handlungen erst am Ende (FigurBewegen.tsx).
 */
import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { FlaskConical, Hand } from 'lucide-react';
import { Dialog, Eingabe, Knopf, Marke, Wahlknopf } from '../../fundament';
import { regelverstoss } from '../../fundament/hausregeln';
import { useCharacter } from '../../context/CharacterContext';
import { usePlaySession } from '../../context/PlaySessionContext';
import { beginneBewegung } from '../../features/spielbrett/bewegung';
import { useEigeneFigur, type Wirkung } from '../../features/spielbrett/eigener';
import { TrinkenDialog } from '../../features/inventory/Trinken';
import { aktiverKatalog } from '../../regelwerk/bruecke';
import { aktiveAbwehrRegel } from '../../regelwerk/abwehr';
import { KNIEND, atemholen, aufstehenAus, dauerVon, handgriffQuelle, handgriffe, handlungMit, haltungVon, istFreieBewegung, istKontinuierlich, loesen, type Loeseweg } from '../../regelwerk/kampfhandlungen';
import { kampfsituationen, positionsNamen, positionsText, sonderlagen, vorbereitungsBonus, ziehenGesperrt } from '../../regelwerk/kampflage';
import { gelernteMeisterschaften, meisterschaftstext } from '../../regelwerk/meisterschaftswerte';
import { waffeImPaket } from '../../regelwerk/ausruestung';
import { KAMPFPOSITION_LIEGEND } from '../../regelwerk/zustaende';
import { angriffsTicks, handlungFuer, meisterschaftsAktionen } from '../../regelwerk/tickkosten';
import { nTicks } from '../../regelwerk/tickText';
import { trankwirkung } from '../../regelwerk/traenke';
import { isMeleeWeapon } from '../../utils/combatRules';
import type { InventoryItem, Spell } from '../../types';
import { AktiveAbwehr } from './AktiveAbwehr';
import { FigurHaken, useAbbruch, useFigurBewegen, type FigurVorgang } from './FigurBewegen';
import { Handlungsliste } from './Handlungsliste';
import { TickMarke, ZauberTickMarke, useTickKontext } from './Ticks';
import { useAngreifen, type Angriffsvorgabe } from './useAngreifen';
import { useHandlungsende } from './useHandlungsende';
import { useKampflage } from './useKampflage';
import { useKampfwerte } from './useKampfwerte';
import { useZauberliste } from './useZauberliste';

type Zu = { onClose: () => void };
const SELBST = 'Kontinuierliche Aktion in Nahkampfdistanz: Der Gegner bekommt einen Gelegenheitsangriff (GRW S. 160).';

// ---------------------------------------------------------------- Grundform
/** Fenster mit Dauer, Häkchen für die Figur und einem Knopf zum Ausführen */
const Ausfuehren: React.FC<Zu & {
  titel: string; quelle?: string; knopf: string; ticks: number | null; reaktion?: boolean; gesperrt?: boolean;
  /** Regelverstoß: gesperrt, mit Hausregeln nur eine Warnung */
  verstoss?: string | null;
  /** wechselt er, gelten wieder die ausgerechneten Ticks */
  anlass?: string;
  laufend?: FigurVorgang['laufend'];
  /** `laeuft`: Die Figur ist gezogen, eine kontinuierliche Handlung wirkt erst am Ende */
  onTun: (laeuft: boolean) => void; children?: React.ReactNode;
}> = ({ titel, quelle, knopf, ticks, reaktion, gesperrt, verstoss, anlass, laufend, onTun, onClose, children }) => {
  const figur = useFigurBewegen({ ticks, reaktion, laufend, anlass }), session = usePlaySession();
  const los = () => {
    if (verstoss && regelverstoss(verstoss)) return;
    const zug = figur.bewege(), laeuft = !!zug && !!laufend;
    if (laeuft && laufend.wirkung) session.logEintrag({ category: 'combat', title: `${laufend.name} begonnen`, description: 'wirkt am Ende der Handlung' });
    onTun(laeuft);
    onClose();
  };
  return (
    <Dialog titel={titel} untertitel={[ticks === null ? '' : nTicks(ticks), quelle].filter(Boolean).join(' · ') || undefined} onSchliessen={onClose} breite="schmal" fuss={<>
      <FigurHaken f={figur} lage="fuss" />
      <Knopf onClick={onClose}>Abbrechen</Knopf>
      <Knopf art="primaer" disabled={gesperrt} data-testid="handlung-ausfuehren" onClick={los}>{knopf}</Knopf>
    </>}>
      <div className="flex flex-col gap-3 text-sm" data-testid="kampfhandlung">{children}</div>
    </Dialog>
  );
};
const Text: React.FC<{ children: React.ReactNode; leise?: boolean }> = ({ children, leise }) => <p className={`m-0 leading-relaxed ${leise ? 'text-xs text-leise' : 'text-sm'}`}>{children}</p>;

// ---------------------------------------------------------------- Angriff und Zauber: Waffe oder Zauber wählen
const Waffenwahl: React.FC<Zu & { art: 'nah' | 'fern'; titel: string; vorgabe?: Angriffsvorgabe }> = ({ art, titel, vorgabe, onClose }) => {
  const lage = useKampflage(), angreifen = useAngreifen(), session = usePlaySession(), kx = useTickKontext();
  if (!lage) return null;
  const dauer = (w: InventoryItem) => angriffsTicks(angreifen.wgs(w), art === 'nah', kx, undefined, { skill: w.weaponSkill, merkmale: w.attributes, nebenwaffe: !!w.falscheHand, gelegenheit: !!vorgabe?.gelegenheit });
  const los = (f: () => void) => { onClose(); f(); };
  return (
    <Dialog titel={titel} untertitel="Womit?" onSchliessen={onClose} breite="schmal" fuss={<><Knopf onClick={() => session.oeffneHandlung('gegenstand_verwenden')}><Hand size={15} aria-hidden /> Andere Waffe ziehen</Knopf><Knopf onClick={onClose}>Abbrechen</Knopf></>}>
      <div className="flex flex-col gap-2" data-testid="kampfhandlung">
        {(art === 'nah' ? lage.nah : lage.fern).map((w) => (
          <Knopf key={w.id} className="w-full justify-between" onClick={() => los(() => angreifen.mitWaffe(w, vorgabe))}><span className="min-w-0">{w.name} <span className="text-leise text-xs">· {w.weaponSkill}</span></span><TickMarke kosten={dauer(w)} /></Knopf>
        ))}
        {art === 'nah' && <Knopf className="w-full justify-between" onClick={() => los(() => angreifen.waffenlos(vorgabe))}><span>Waffenlos <span className="text-leise text-xs">· Handgemenge</span></span>{angreifen.waffenlosWgs !== null && <TickMarke kosten={angriffsTicks(angreifen.waffenlosWgs, true, kx, undefined, { skill: 'Handgemenge', gelegenheit: !!vorgabe?.gelegenheit })} />}</Knopf>}
      </div>
    </Dialog>
  );
};

const Schildwahl: React.FC<Zu> = ({ onClose }) => {
  const lage = useKampflage(), session = usePlaySession(), schilde = lage?.schilde ?? [], einer = schilde.length === 1 ? schilde[0].id : null;
  // nur einer: gleich ins Angriffsfenster
  useEffect(() => { if (einer) { onClose(); session.openSchildstoss(einer); } }, []);
  if (einer) return null;
  return (
    <Dialog titel="Schildstoß" untertitel="Mit welchem Schild?" onSchliessen={onClose} breite="schmal">
      <div className="flex flex-col gap-2">{schilde.map((s) => <Knopf key={s.id} className="w-full" onClick={() => { onClose(); session.openSchildstoss(s.id); }}>{s.name}</Knopf>)}</div>
    </Dialog>
  );
};

const Zauberwahl: React.FC<Zu> = ({ onClose }) => {
  const { gelernt, ausRelikten, ausArtefakten } = useZauberliste(), session = usePlaySession(), { vorbereitung } = useEigeneFigur();
  const [suche, setSuche] = useState('');
  const alle: { spell: Spell; aus?: string }[] = [...gelernt.map((spell) => ({ spell })), ...ausRelikten.map((z) => ({ spell: z.spell, aus: z.relikt.name })), ...ausArtefakten.map((z) => ({ spell: z.spell, aus: z.item.name }))];
  const passt = alle.filter((z) => `${z.spell.name} ${z.spell.school} ${z.aus ?? ''}`.toLowerCase().includes(suche.trim().toLowerCase()));
  const fertig = (s: Spell) => vorbereitung?.art === 'zauber' && vorbereitung.id === `${s.school}|${s.name}`;
  return (
    <Dialog titel="Zaubern" untertitel="Welcher Zauber? Fokussieren und Auslösen stehen im nächsten Fenster." onSchliessen={onClose} breite="mittel">
      <div className="flex flex-col gap-2" data-testid="kampfhandlung">
        {alle.length > 10 && <Eingabe beschriftung="Suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />}
        {!alle.length && <Text leise>Noch keine Zauber erlernt.</Text>}
        {/* was schon fokussiert ist, zuerst */}
        {[...passt].sort((a, b) => Number(fertig(b.spell)) - Number(fertig(a.spell))).map((z, i) => (
          <Knopf key={`${z.spell.name}-${z.spell.school}-${i}`} className="w-full justify-between" onClick={() => { onClose(); session.handleOpenCastSpell(z.spell); }}>
            <span className="min-w-0">{z.spell.name} <span className="text-leise text-xs">· {z.aus ?? z.spell.school}, Grad {z.spell.grade}</span>{fertig(z.spell) && <Marke klein ton="magie" className="ml-1.5">fokussiert</Marke>}</span>
            <ZauberTickMarke spell={z.spell} />
          </Knopf>
        ))}
      </div>
    </Dialog>
  );
};

// ---------------------------------------------------------------- Abwehr
const Abwehr: React.FC<Zu & { nurSprung?: boolean }> = ({ nurSprung, onClose }) => {
  const session = usePlaySession(), werte = useKampfwerte(), gesperrt = useKampflage()?.sperre('aktive_abwehr') ?? null;
  const optionen = session.abwehrOptionen(), sprung = optionen.find((o) => o.gegen === 'flaechenschaden');
  const direkt = nurSprung && !!sprung, zu = !!gesperrt?.regel;
  useEffect(() => {
    if (zu && regelverstoss(`${gesperrt!.grund} (GRW S. 159).`)) { onClose(); return; }
    if (direkt) { onClose(); session.openAktiveAbwehr(sprung!, 0); }
  }, []);
  if (direkt || !werte) return null;
  return <AktiveAbwehr optionen={optionen} widerstand={werte} onWahl={session.openAktiveAbwehr} onClose={onClose} />;
};

const Befreien: React.FC<Zu> = ({ onClose }) => {
  const befreien = useBefreien();
  if (!befreien) return null;
  return (
    <Dialog titel="Aus Umklammerung befreien" untertitel={`Vergleichende Probe gegen den Haltenden (${befreien.quelle})`} onSchliessen={onClose} breite="schmal">
      <div className="flex flex-wrap gap-2" data-testid="kampfhandlung">{befreien.fertigkeiten.map((f) => <Knopf key={f} className="flex-1" onClick={() => { onClose(); befreien.wuerfle(f); }}>{f}</Knopf>)}</div>
    </Dialog>
  );
};
/** Probe, um sich aus einer Umklammerung zu befreien; null, wenn der Held nicht umklammert ist */
export function useBefreien(): { fertigkeiten: string[]; quelle: string; wuerfle: (f: string) => void } | null {
  const { state, calc } = useCharacter(), session = usePlaySession(), kx = useTickKontext(), s = sonderlagen();
  const u = s.umklammerung, ringend = u ? state.playState.conditions?.find((c) => c.key === u.zustand) : undefined;
  if (!u || !ringend) return null;
  return {
    fertigkeiten: u.fertigkeiten, quelle: s.quellen.abwehr,
    wuerfle: (f) => session.setRollConfig({
      skillName: f, baseValue: calc.getSkillTotal(f) ?? 0, probenArt: 'vergleichend', ticks: dauerVon('umklammerung_befreien', kx),
      beiSieg: { label: `Befreit: ${u.zustand} aufheben`, aktion: () => session.logAndDispatch({ type: 'PLAY_REMOVE_CONDITION', payload: { id: ringend.id } },
        { category: 'condition', title: 'Aus der Umklammerung befreit', description: `${u.zustand} aufgehoben (${f})`, badge: { text: `${u.zustand} weg`, variant: 'success' } }) },
    }),
  };
}

const Loslassen: React.FC<Zu> = ({ onClose }) => {
  const session = usePlaySession(), kx = useTickKontext(), h = handlungMit('umklammerung_loesen');
  if (!h) return null;
  return (
    <Ausfuehren titel={h.name} quelle={h.quelle} knopf="Loslassen" ticks={dauerVon(h.schluessel, kx)} reaktion onClose={onClose}
      onTun={() => session.logEintrag({ category: 'combat', title: h.name, description: 'Gegner losgelassen' })}>
      <Text>Du gibst einen Gegner frei, den du mit einem Manöver umklammert hältst. Das geht jederzeit als Reaktion.</Text>
    </Ausfuehren>
  );
};

// ---------------------------------------------------------------- Haltung
/** Aufstehen, Fallenlassen und Hinknien; `ziel`: null = stehend */
const Haltung: React.FC<Zu & { wahl?: string | null }> = ({ wahl, onClose }) => {
  const { state } = useCharacter(), kx = useTickKontext(), ende = useHandlungsende(), lage = useKampflage();
  const jetzt = haltungVon(state.playState), auf = aufstehenAus(jetzt), namen = positionsNamen();
  const [ziel, setZiel] = useState<string | null>(wahl !== undefined ? wahl : jetzt ? null : KAMPFPOSITION_LIEGEND);
  const schluessel = ziel === null ? auf : ziel === KAMPFPOSITION_LIEGEND ? 'fallenlassen' : null, h = schluessel ? handlungMit(schluessel) : null;
  const wirkung: Wirkung = { art: 'haltung', haltung: ziel }, name = h?.name ?? (ziel === KNIEND ? 'Hinknien' : 'Haltung');
  const lang = !!schluessel && istKontinuierlich(schluessel, kx), sperre = lage?.sperre(schluessel ?? 'aufstehen_liegend');
  return (
    <Ausfuehren anlass={String(ziel)} titel="Haltung" quelle={h?.quelle ?? 'Dauer legt die Spielleitung fest'} knopf={name.replace(/ \(.*\)$/, '')} ticks={schluessel ? dauerVon(schluessel, kx) : null}
      reaktion={!!h && /reaktion/i.test(h.art)} gesperrt={ziel === jetzt} verstoss={sperre?.regel ? `${sperre.grund}.` : null} laufend={lang ? { id: schluessel!, name, wirkung } : undefined} onClose={onClose}
      onTun={(laeuft) => { if (!laeuft) ende.anwenden(wirkung, name); }}>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Haltung">
        {[null, KNIEND, KAMPFPOSITION_LIEGEND].filter((p) => p === null || namen.includes(p)).map((p) => (
          <Wahlknopf key={String(p)} gewaehlt={ziel === p} mittig onClick={() => setZiel(p)}>{p ?? namen[0] ?? 'Stehend'}{jetzt === p ? ' (jetzt)' : ''}</Wahlknopf>
        ))}
      </div>
      <Text leise>{ziel ? positionsText(ziel).replace('gegen ihn', 'gegen dich') : 'Ohne Abzüge und Boni.'} ({kampfsituationen().quellen.positionen})</Text>
      {lang && <Text leise>Kontinuierliche Aktion: Bis sie fertig ist, giltst du noch als {(jetzt ?? 'stehend').toLowerCase()}.</Text>}
    </Ausfuehren>
  );
};

// ---------------------------------------------------------------- Aus dem Kampf lösen
const Loesen: React.FC<Zu> = ({ onClose }) => {
  const { state, calc } = useCharacter(), session = usePlaySession(), kx = useTickKontext();
  const l = loesen(gelernteMeisterschaften(state), state.inventory, undefined, !!state.playState.beritten), h = handlungMit('loesen'), ticks = dauerVon('loesen', kx);
  const [weg, setWeg] = useState(0), [gegen, setGegen] = useState(''), [gleiche, setGleiche] = useState(false);
  const figur = useFigurBewegen({ ticks });
  if (!l || !h) return null;
  const wert = (w: Loeseweg): number => {
    if (!w.waffe) return calc.getSkillTotal(w.fertigkeit) ?? 0;
    const waffe = (state.inventory ?? []).find((i) => i.name === w.waffe && i.equipped);
    return calc.getAttackValue(w.fertigkeit, (waffe && waffeImPaket(waffe)?.kampfAttribute) || []);
  };
  const w = l.wege[weg] ?? l.wege[0], plus = l.bonus ? (gleiche ? l.bonus.gegenGleiche : l.bonus.wert) : 0, minus = gleiche ? l.gegnerMalus?.wert ?? 0 : 0;
  const automatisch = l.gelingt && !gleiche, zahl = Number(gegen), schwierigkeit = gegen.trim() && Number.isSafeInteger(zahl) && zahl >= 0 ? zahl : undefined;
  const los = () => {
    if (automatisch) { figur.bewege(); session.oeffneHandlung('geloest'); return; }
    onClose();
    // das Ergebnis als eigene Kennung: So rechnet der nächste Schritt mit dem Stand nach dem Wurf
    session.openErgebnisProbe(w.fertigkeit, schwierigkeit, (e) => session.oeffneHandlung(e.gelungen ? 'geloest' : 'nicht_geloest'),
      { wert: wert(w) + plus + minus, titel: h.name, ticks, ergebnis: { success: `Gelöst: bis zu ${l.meter} m weg vom Gegner.`, failure: 'Du kommst nicht weg.' } });
  };
  return (
    <Dialog titel={h.name} untertitel={`${ticks === null ? '' : `${nTicks(ticks)} · `}${l.quelle}`} onSchliessen={onClose} breite="schmal" fuss={<>
      {automatisch && <FigurHaken f={figur} lage="fuss" />}
      <Knopf onClick={onClose}>Abbrechen</Knopf>
      <Knopf art="primaer" data-testid="handlung-ausfuehren" onClick={los}>{automatisch ? 'Lösen' : 'Zur Probe'}</Knopf>
    </>}>
      <div className="flex flex-col gap-3" data-testid="kampfhandlung">
        <Text>Du setzt dich bis zu {l.meter} m weit ab, ohne dass jemand einen Gelegenheitsangriff bekommt.</Text>
        {automatisch ? <Text><strong>{l.gelingt}</strong>: gelingt ohne Probe.</Text> : <>
          {l.wege.length > 1 && <div className="flex flex-col gap-1.5" role="group" aria-label="Probe auf">
            {l.wege.map((x, i) => <Wahlknopf key={`${x.fertigkeit}-${x.waffe ?? ''}`} gewaehlt={i === weg} onClick={() => setWeg(i)} className="text-xs">{x.fertigkeit}{x.waffe ? ` mit ${x.waffe}` : ''}: {wert(x)} · {x.quelle}</Wahlknopf>)}
          </div>}
          <Eingabe beschriftung={`${l.gegen} des Gegners`} type="number" inputMode="numeric" min={0} value={gegen} placeholder="nennt die Spielleitung" onChange={(e) => setGegen(e.target.value)} />
          <Text leise>Probe auf {w.fertigkeit}: {wert(w)}{plus ? ` + ${plus} (${l.bonus!.quelle})` : ''}{minus ? ` − ${-minus} (${l.gegnerMalus!.merkmal} des Gegners)` : ''}</Text>
        </>}
        {l.gegnerMalus && <label className="flex items-center gap-2 text-xs cursor-pointer select-none"><input type="checkbox" className="w-4 h-4 shrink-0" checked={gleiche} onChange={(e) => setGleiche(e.target.checked)} />Der Gegner führt selbst eine {l.gegnerMalus.merkmal}</label>}
      </div>
    </Dialog>
  );
};

/** Nach der Probe: gelungen 2 m weg, ohne Gelegenheitsangriff; auf dem Spielbrett gleich zum Ziehen */
const Geloest: React.FC<Zu & { gelungen: boolean }> = ({ gelungen, onClose }) => {
  const session = usePlaySession(), lage = useKampflage(), h = handlungMit('loesen'), l = loesen();
  useEffect(() => {
    onClose();
    if (!h || !l) return;
    if (!gelungen) { session.logEintrag({ category: 'combat', title: `${h.name}: misslungen`, description: 'bleibt im Nahkampf' }); return; }
    session.logEintrag({ category: 'combat', title: `${h.name}: gelungen`, description: `bis zu ${l.meter} m weg vom Gegner, ohne Gelegenheitsangriff (${l.quelle})`, badge: { text: `${l.meter} m`, variant: 'success' } });
    const b = lage?.bewegungen.find((x) => istFreieBewegung(x.id));
    if (b && lage?.imKampf && beginneBewegung({ ...b, name: h.name, meter: l.meter, ticks: 0, handlung: false, hinweise: ['Weg vom Gegner, nicht an ihm vorbei. Kein Gelegenheitsangriff.'] })) return;
    toast.success(`Gelöst: bis zu ${l.meter} m weg vom Gegner, ohne Gelegenheitsangriff`);
  }, []);
  return null;
};

// ---------------------------------------------------------------- Atemholen
const Atemholen: React.FC<Zu> = ({ onClose }) => {
  const { state, calc } = useCharacter(), kx = useTickKontext(), ende = useHandlungsende(), h = handlungMit('atemholen');
  const r = atemholen(calc.currentAttributes as unknown as Record<string, number>), benutzt = !!state.playState.atemGeholt;
  if (!h || !r) return null;
  const da = state.playState.tiergestalt?.zustand.betaeubung ?? state.playState.healthSlots.filter((s) => s.type === 'exhausted').length;
  const wirkung: Wirkung = { art: 'atemholen' };
  return (
    <Ausfuehren titel={h.name} quelle={r.quelle} knopf={h.name} ticks={dauerVon('atemholen', kx)} laufend={{ id: h.schluessel, name: h.name, wirkung }} onClose={onClose}
      verstoss={benutzt ? `${h.name} geht erst nach einer Verschnaufpause oder Ruhephase wieder (${r.quelle}).` : null} onTun={(laeuft) => { if (!laeuft) ende.anwenden(wirkung, h.name); }}>
      <Text>Heilt am Ende {r.formel} = <strong>{r.menge} Punkte Betäubungsschaden</strong>. {da ? `Du hast gerade ${da}.` : 'Du hast gerade keinen.'}</Text>
      {benutzt && <Text><strong>Schon benutzt.</strong> Wieder möglich nach einer Verschnaufpause oder Ruhephase.</Text>}
      <Text leise>{SELBST}</Text>
    </Ausfuehren>
  );
};

// ---------------------------------------------------------------- Gegenstand verwenden und fallen lassen
const Gegenstand: React.FC<Zu> = ({ onClose }) => {
  const { state } = useCharacter(), session = usePlaySession(), kx = useTickKontext(), ende = useHandlungsende(), h = handlungMit('gegenstand_verwenden');
  const griffe = handgriffe(), inv = state.inventory ?? [], verstaut = inv.filter((i) => i.type === 'weapon' && !i.equipped), traenke = inv.filter((i) => i.type === 'alchemika' && (i.quantity ?? 1) > 0 && trankwirkung(i, aktiverKatalog() ?? undefined));
  const [wahl, setWahl] = useState<string>(verstaut.length ? `w:${verstaut[0].id}` : '0'), [mal, setMal] = useState<number | null>(null), [trank, setTrank] = useState<InventoryItem | null>(null);
  if (!h) return null;
  if (trank) return <TrinkenDialog item={trank} onClose={onClose} />;
  const waffe = wahl.startsWith('w:') ? verstaut.find((w) => w.id === wahl.slice(2)) : undefined, griff = waffe ? undefined : griffe[Number(wahl)];
  const oft = mal ?? griff?.anzahl ?? 1, einmal = dauerVon(h.schluessel, kx), ticks = einmal === null ? null : einmal * oft;
  const name = waffe ? `${waffe.name} ziehen` : h.name, wirkung: Wirkung | undefined = waffe ? { art: 'ziehen', gegenstand: waffe.id } : undefined, grund = waffe ? ziehenGesperrt(waffe, inv) : null;
  const waehle = (w: string) => { setWahl(w); setMal(null); };
  return (
    <Ausfuehren anlass={`${wahl}-${oft}`} titel={h.name} quelle={handgriffQuelle()} knopf={waffe ? 'Ziehen' : 'Verwenden'} ticks={ticks} laufend={{ id: h.schluessel, name, ...(wirkung ? { wirkung } : {}) }} onClose={onClose}
      verstoss={grund} onTun={(laeuft) => { if (!wirkung) session.logEintrag({ category: 'combat', title: h.name, description: `${griff?.text ?? ''}${oft > 1 ? ` (${oft}-mal)` : ''}` }); else if (!laeuft) ende.anwenden(wirkung, name); }}>
      {(verstaut.length > 0 || traenke.length > 0) && <div className="flex flex-col gap-1.5" role="group" aria-label="Aus deinem Gepäck">
        <span className="text-xs text-leise">Aus deinem Gepäck</span>
        {verstaut.map((w) => <Wahlknopf key={w.id} gewaehlt={wahl === `w:${w.id}`} className="text-xs" onClick={() => waehle(`w:${w.id}`)}>{w.name} ziehen</Wahlknopf>)}
        {traenke.map((t) => <Knopf key={t.id} className="justify-start text-xs" onClick={() => setTrank(t)}><FlaskConical size={14} aria-hidden /> {t.name} trinken …</Knopf>)}
      </div>}
      <div className="flex flex-col gap-1.5" role="group" aria-label="Etwas anderes">
        <span className="text-xs text-leise">Etwas anderes</span>
        {griffe.map((g, i) => (g.waffe && verstaut.length ? null : <Wahlknopf key={g.text} gewaehlt={wahl === String(i)} className="text-xs" onClick={() => waehle(String(i))}>{g.text}{g.anzahl > 1 ? ` (${g.anzahl}${g.bis ? ` bis ${g.bis}` : ''}-mal)` : ''}</Wahlknopf>))}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span>So oft:</span>
        <Knopf nurSymbol aria-label="Einmal weniger" disabled={oft <= 1} onClick={() => setMal(oft - 1)}>−</Knopf>
        <strong className="tabular-nums w-6 text-center" data-testid="gegenstand-anzahl">{oft}</strong>
        <Knopf nurSymbol aria-label="Einmal mehr" disabled={oft >= 9} onClick={() => setMal(oft + 1)}>+</Knopf>
        <span className="text-leise">{einmal === null ? '' : `je ${nTicks(einmal)}`}</span>
      </div>
      {grund && <Text>{grund}</Text>}
      <Text leise>{SELBST}</Text>
    </Ausfuehren>
  );
};

const FallenGelassen: React.FC<Zu> = ({ onClose }) => {
  const { state, dispatch } = useCharacter(), session = usePlaySession(), kx = useTickKontext(), h = handlungMit('gegenstand_fallenlassen');
  const waffen = (state.inventory ?? []).filter((i) => i.type === 'weapon' && i.equipped), [id, setId] = useState(waffen[0]?.id ?? '');
  const w = waffen.find((x) => x.id === id);
  if (!h) return null;
  return (
    <Ausfuehren titel={h.name} quelle={h.quelle} knopf="Fallen lassen" ticks={dauerVon(h.schluessel, kx)} gesperrt={!w} onClose={onClose}
      onTun={() => { if (!w) return; session.logEintrag({ category: 'combat', title: `${w.name} fallen gelassen`, description: 'liegt am Boden; aufheben mit „Gegenstand verwenden“' }); dispatch({ type: 'UPDATE_INVENTORY_ITEM', payload: { id: w.id, updates: { equipped: false } } }); }}>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Was fällt?">{waffen.map((x) => <Wahlknopf key={x.id} gewaehlt={x.id === id} onClick={() => setId(x.id)}>{x.name}</Wahlknopf>)}</div>
      <Text leise>Die Waffe bleibt im Inventar, aber nicht mehr in der Hand. Aufheben kostet einmal „Gegenstand verwenden“.</Text>
    </Ausfuehren>
  );
};

/** Probe auf Entschlossenheit misslungen: Was gerade läuft, bricht ab (GRW S. 167) */
const Unterbrochen: React.FC<Zu> = ({ onClose }) => {
  const abbrechen = useAbbruch();
  useEffect(() => { onClose(); abbrechen?.(); }, []);
  return null;
};

// ---------------------------------------------------------------- Verteiler
/** kleinste Vorbereitung, die einen Punkt bringt: Lücke suchen und Zielen beginnen damit */
const ersterBonus = (art: 'nahkampf' | 'fernkampf'): number => [1, 2, 3, 4, 5, 6].find((t) => vorbereitungsBonus(t, art) > 0) ?? 0;

/** Aktion, die eine Meisterschaft verleiht: Ticks zahlen und Protokoll; was sie bewirkt, steht bei der Meisterschaft */
const Meisterschaftsaktion: React.FC<Zu & { schluessel: string }> = ({ schluessel, onClose }) => {
  const kx = useTickKontext(), session = usePlaySession(), { state } = useCharacter(), h = meisterschaftsAktionen(kx).find((a) => a.schluessel === schluessel);
  if (!h) return null;
  const f = handlungFuer(h, kx), kontinuierlich = /kontinuierlich/i.test(h.art), text = meisterschaftstext(gelernteMeisterschaften(state), h.quelle);
  return (
    <Ausfuehren titel={h.name} quelle={[h.art, h.quelle !== h.name ? h.quelle : ''].filter(Boolean).join(' · ')} knopf="Ausführen" ticks={f.ticks} reaktion={/reaktion/i.test(h.art)}
      laufend={kontinuierlich ? { id: h.schluessel, name: h.name } : undefined} onClose={onClose}
      onTun={() => session.logEintrag({ category: 'combat', title: h.name, description: [f.text, h.quelle !== h.name ? h.quelle : ''].filter(Boolean).join(' · ') })}>
      <Text leise>{text ?? 'Die Wirkung steht bei der Meisterschaft.'}</Text>
    </Ausfuehren>
  );
};

export const Kampfhandlung: React.FC<Zu & { schluessel: string }> = ({ schluessel, onClose }) => {
  const titel = handlungMit(schluessel)?.name ?? 'Angriff';
  switch (schluessel) {
    case 'alle': return <Dialog titel="Handlungen im Kampf" onSchliessen={onClose} breite="breit"><Handlungsliste onBewegung={onClose} /></Dialog>;
    case 'nahkampfangriff': case 'manoever': return <Waffenwahl art="nah" titel={titel} onClose={onClose} />;
    case 'gelegenheitsangriff': return <Waffenwahl art="nah" titel={titel} vorgabe={{ gelegenheit: true }} onClose={onClose} />;
    case 'luecke_suchen': return <Waffenwahl art="nah" titel={titel} vorgabe={{ vorbereitung: ersterBonus('nahkampf') }} onClose={onClose} />;
    case 'bereitmachen': case 'fernkampfangriff': return <Waffenwahl art="fern" titel={titel} onClose={onClose} />;
    case 'zielen': return <Waffenwahl art="fern" titel={titel} vorgabe={{ vorbereitung: ersterBonus('fernkampf') }} onClose={onClose} />;
    case 'schildstoss': return <Schildwahl onClose={onClose} />;
    case 'magie_fokussieren': case 'zauber_ausloesen': return <Zauberwahl onClose={onClose} />;
    case 'aktive_abwehr': return <Abwehr onClose={onClose} />;
    case 'ausweichsprung': return <Abwehr nurSprung onClose={onClose} />;
    case 'umklammerung_befreien': return <Befreien onClose={onClose} />;
    case 'umklammerung_loesen': return <Loslassen onClose={onClose} />;
    case 'haltung': return <Haltung onClose={onClose} />;
    case 'aufstehen_liegend': case 'aufstehen_kniend': return <Haltung wahl={null} onClose={onClose} />;
    case 'fallenlassen': return <Haltung wahl={KAMPFPOSITION_LIEGEND} onClose={onClose} />;
    case 'loesen': return <Loesen onClose={onClose} />;
    case 'geloest': case 'nicht_geloest': return <Geloest gelungen={schluessel === 'geloest'} onClose={onClose} />;
    case 'unterbrochen': return <Unterbrochen onClose={onClose} />;
    case 'atemholen': return <Atemholen onClose={onClose} />;
    case 'gegenstand_verwenden': return <Gegenstand onClose={onClose} />;
    case 'gegenstand_fallenlassen': return <FallenGelassen onClose={onClose} />;
    default: return schluessel.startsWith('aktion:') ? <Meisterschaftsaktion schluessel={schluessel} onClose={onClose} /> : null;
  }
};
