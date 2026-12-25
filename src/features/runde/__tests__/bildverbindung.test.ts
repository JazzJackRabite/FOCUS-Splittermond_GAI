/** Bilder laufen über eine eigene Verbindung: Züge und Änderungen warten nicht, bis ein Bild hochgeladen ist */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BILDVERBINDUNG, neuesSchluesselpaar, raumAus, verbinden, type Leitung } from '../vermittlung';
import { FalscherSocket, Hilfsdienst, dienste } from './hilfsdienst';

describe('Verbindung für Bilder', () => {
  const vorgabe = { ...BILDVERBINDUNG };
  let leitungen: Leitung[] = [], dienst: Hilfsdienst;
  const bis = (p: () => boolean) => vi.waitFor(() => { if (!p()) throw new Error('noch nicht'); }, { timeout: 4000, interval: 5 });
  beforeEach(() => { dienste.clear(); dienst = new Hilfsdienst(); dienste.set('eins', dienst); vi.stubGlobal('WebSocket', FalscherSocket); });
  afterEach(() => { leitungen.forEach((l) => l.schliesse()); leitungen = []; Object.assign(BILDVERBINDUNG, vorgabe); vi.unstubAllGlobals(); });

  async function paar() {
    const raum = await raumAus('ABCD-2345', 'karte'), an: string[] = [], getrennt = vi.fn();
    const neu = async (empfange: ('host' | 'alle' | 'bild')[]) => {
      const schluesselpaar = await neuesSchluesselpaar();
      const l = await verbinden('eins', {
        raum, schluesselpaar, verbindung: 1, gehoert: new Map(), empfange, abschied: { kanal: 'alle', inhalt: { t: 'weg', von: schluesselpaar.id } }, getrennt,
        nachricht: (_k, x) => { an.push(String(x.t)); }, bytes: (b) => { an.push(`bild${b[0]}`); },
      });
      leitungen.push(l);
      return { l, von: schluesselpaar.id };
    };
    const gast = await neu(['alle', 'bild']), host = await neu(['host']);
    return { host, gast, an, getrennt, hauptweg: [...dienst.verbindungen][1] };
  }
  const nebenweg = () => [...dienst.verbindungen].find((v) => !v.abschied);
  const block = (n: number) => new Uint8Array(2000).fill(n);

  it('Blöcke gehen über die zweite, alles andere über die erste; ein Zug wartet nicht auf sie', async () => {
    const { host, an, hauptweg } = await paar();
    // die Verbindung für Bilder steht im Stau
    const senden = FalscherSocket.prototype.send, stau: (() => void)[] = [];
    vi.spyOn(FalscherSocket.prototype, 'send').mockImplementation(function (this: FalscherSocket, b: Uint8Array) { if (!this.abschied && b[0] >> 4 === 3) stau.push(() => senden.call(this, b)); else senden.call(this, b); });
    host.l.sendeBytes('bild', block(1)); host.l.sendeBytes('bild', block(2));
    await bis(() => stau.length === 2);
    host.l.sende('alle', { t: 'zug', von: host.von });
    await bis(() => an.includes('zug'));
    expect(an).toEqual(['zug']);
    stau.forEach((f) => f());
    await bis(() => an.length === 3);
    expect(an).toEqual(['zug', 'bild1', 'bild2']);
    vi.restoreAllMocks();
    expect(hauptweg.gesendet.some((t) => t.endsWith('/bild'))).toBe(false);
    expect(nebenweg()!.gesendet.every((t) => t.endsWith('/bild'))).toBe(true);
  });

  it('gebremst wird nach der Verbindung für Bilder, nicht nach der anderen', async () => {
    const { host, an, hauptweg } = await paar();
    host.l.sendeBytes('bild', block(1));
    expect(host.l.voll()).toBe(true);
    await bis(() => an.length === 1);
    hauptweg.bufferedAmount = 1e6;
    expect(host.l.voll()).toBe(false);
    nebenweg()!.bufferedAmount = 1e6;
    expect(host.l.voll()).toBe(true);
  });

  it('lässt der Dienst keine zweite zu, kommen Bilder wie früher über die erste', async () => {
    const { host, an, getrennt } = await paar();
    let versuche = 0;
    dienst.lehntAb = (v) => { if (v.abschied) return false; versuche++; return true; };
    for (const n of [1, 2, 3]) { host.l.sendeBytes('bild', block(n)); await bis(() => an.length === n); }
    expect(an).toEqual(['bild1', 'bild2', 'bild3']);
    expect([versuche, getrennt.mock.calls.length, host.l.voll()]).toEqual([1, 0, false]);
  });

  it('reißt sie ab, bleibt die Runde bestehen, und der nächste Block kommt trotzdem an', async () => {
    const { host, an, getrennt } = await paar();
    host.l.sendeBytes('bild', block(1));
    await bis(() => an.length === 1);
    nebenweg()!.abriss();
    host.l.sendeBytes('bild', block(2)); await bis(() => an.length === 2);
    host.l.sendeBytes('bild', block(3)); await bis(() => an.length === 3);
    expect(an).toEqual(['bild1', 'bild2', 'bild3']);
    expect(getrennt).not.toHaveBeenCalled();
    expect(nebenweg()).toBeDefined();
  });

  it('schließt sich, wenn nichts mehr zu senden ist und mit der Runde', async () => {
    BILDVERBINDUNG.ruheMs = 40;
    const { host, an } = await paar();
    host.l.sendeBytes('bild', block(1));
    await bis(() => an.length === 1 && !nebenweg());
    BILDVERBINDUNG.ruheMs = 30_000;
    host.l.sendeBytes('bild', block(2));
    await bis(() => an.length === 2);
    host.l.schliesse();
    await bis(() => dienst.verbindungen.size === 1);
  });
});
