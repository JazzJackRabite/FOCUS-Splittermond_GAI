/**
 * Pings und Geiststriche: wie viele jemand schicken und wie viele man sehen kann, für Spielbrett und Kartograph. Beides darf jeder am
 * Tisch, und beides hinterlässt nichts; ohne Grenze könnte eine Person damit den Rechner des Hosts und aller anderen auslasten.
 *
 * Gebremst wird zweimal: beim Absender, der es dann auch erfährt, und noch einmal bei jedem Empfänger, falls jemand ein umgebautes
 * Programm benutzt. Wer über der Grenze ist, wird nur bei Pings und Geiststrichen überhört, mit Figuren und Orten geht es weiter.
 */
import { eimer } from './vermittlung';

type Art = 'ping' | 'strich';
interface Grenze { jeSekunde: number; aufEinmal: number }
/** je Person: ein Schwung auf einmal, danach so viele je Sekunde */
export const JE_PERSON: Record<Art, Grenze> = { ping: { jeSekunde: 1, aufEinmal: 4 }, strich: { jeSekunde: 2, aufEinmal: 10 } };
/** alle Mitspieler zusammen; der Host zählt nicht mit, damit ihn niemand übertönt */
export const ALLE_GAESTE: Record<Art, Grenze> = { ping: { jeSekunde: 4, aufEinmal: 12 }, strich: { jeSekunde: 10, aufEinmal: 30 } };
/** Empfänger sind etwas großzügiger: Im Netz kommen Nachrichten auch einmal gebündelt an */
const SPIELRAUM = 3;

/** zugleich zu sehen: Pings und Striche je Person und insgesamt, dazu die Zahlen (x, y) aller Striche */
export const ZU_SEHEN = { pingsPerson: 3, pings: 10, striche: 8, stricheAller: 40, zahlen: 2_000, zahlenAller: 6_000 };

export const ZU_VIELE = {
  ping: `Kurz warten: höchstens ${JE_PERSON.ping.aufEinmal} Pings auf einmal, danach einer je Sekunde.`,
  strich: `Kurz warten: höchstens ${JE_PERSON.strich.aufEinmal} Geiststriche auf einmal, danach ${JE_PERSON.strich.jeSekunde} je Sekunde.`,
};

export class Bremse {
  private person: Record<Art, ReturnType<typeof eimer>>;
  private gaeste: Record<Art, ReturnType<typeof eimer>>;
  constructor(empfaenger: boolean) {
    const mehr = empfaenger ? SPIELRAUM : 0, neu = (g: Grenze) => eimer(g.jeSekunde, g.aufEinmal + mehr);
    this.person = { ping: neu(JE_PERSON.ping), strich: neu(JE_PERSON.strich) };
    this.gaeste = { ping: neu(ALLE_GAESTE.ping), strich: neu(ALLE_GAESTE.strich) };
  }
  darf(art: Art, wer: { id: string; host: boolean }): boolean { return this.person[art](wer.id) && (wer.host || this.gaeste[art]('')); }
}

interface Zu { id: string; von: string; zahlen: number }
/** Striche, die einem neuen weichen: die ältesten zuerst, erst eigene derselben Person, dann überhaupt; die des Hosts nur ihm selbst */
export function weichen(aeltesteZuerst: Zu[], neu: { von: string; zahlen: number }, host: string | undefined): Set<string> {
  const weg = new Set<string>();
  const pruefe = (liste: Zu[], striche: number, zahlen: number) => {
    let summe = neu.zahlen;
    [...liste].reverse().forEach((s, i) => { summe += s.zahlen; if (i + 1 >= striche || summe > zahlen) weg.add(s.id); });
  };
  pruefe(aeltesteZuerst.filter((s) => s.von === neu.von), ZU_SEHEN.striche, ZU_SEHEN.zahlen);
  if (neu.von !== host) pruefe(aeltesteZuerst.filter((s) => !weg.has(s.id) && s.von !== host), ZU_SEHEN.stricheAller, ZU_SEHEN.zahlenAller);
  return weg;
}
