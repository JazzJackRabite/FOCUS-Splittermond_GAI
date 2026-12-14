/**
 * Stand 97: Befunde der zweiten Abschlussprüfung (zweiter Charakter mit 5000 EP).
 * - EP-hinzufügen-Dialog: Eingaben mit zugeordneter Beschriftung
 * - Verschnaufpause bei „keine natürliche Heilung“ (Sterbend): Hinweis im Dialog
 * - Wesen-Baukasten: „kein Merkmal …“ einer Rolle entfernt das Merkmal (Paketfeld merkmale_weg; lokal mit Grimoires)
 */
import React from 'react';
import fs from 'fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { XpAddModal } from '../../components/modals/XpAddModal';
import { RestSection } from '../../components/play/RestSection';
import { setzeAktivenKatalog } from '../bruecke';
import { basisAusDateien, grimoireDatei } from './hilfen';
import { Katalog } from '../katalog';
import { erstelleKatalog, grimoireLesen } from '../laden';
import { basen, wesenBaukastenWerte } from '../wesenBaukasten';
import type { Begleiter } from '../../types';

const b = basisAusDateien();
beforeAll(() => setzeAktivenKatalog(new Katalog(b.manifest, [b.basis]), false));
afterAll(() => setzeAktivenKatalog(null, false));

describe('EP hinzufügen: Beschriftungen', () => {
  it('Menge und Notiz sind über ihr Label erreichbar', () => {
    render(<XpAddModal onClose={() => {}} onAdd={() => {}} />);
    expect(screen.getByLabelText(/EP-Menge/i)).toBeTruthy();
    expect(screen.getByLabelText(/Grund \/ Abenteuer-Notiz/i)).toBeTruthy();
  });
});

describe('Verschnaufpause ohne natürliche Heilung', () => {
  it('der Dialog sagt, dass kein Betäubungsschaden heilt', () => {
    render(<RestSection kon={2} wil={3} strengthsList={[]} weaknessesList={[]} masteries={{}} moonSign="" onVerschnaufpause={vi.fn()} onRuhephase={vi.fn()} ohneHeilung={['Sterbend']} />);
    fireEvent.click(screen.getByRole('button', { name: /Verschnaufpause durchführen/i }));
    expect(screen.getByTestId('verschnaufpause-ohne-heilung').textContent).toMatch(/Sterbend.*keinen Betäubungsschaden/);
  });
  it('ohne solchen Zustand kein Hinweis', () => {
    render(<RestSection kon={2} wil={3} strengthsList={[]} weaknessesList={[]} masteries={{}} moonSign="" onVerschnaufpause={vi.fn()} onRuhephase={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Verschnaufpause durchführen/i }));
    expect(screen.queryByTestId('verschnaufpause-ohne-heilung')).toBeNull();
  });
});

const ordner = process.env.FOKUS_GRIMOIRES;
describe.skipIf(!ordner || !fs.existsSync(grimoireDatei('magie')))('Wesen-Baukasten: Merkmal entfällt durch eine Rolle (lokal)', () => {
  it('jede Rolle mit merkmale_weg entfernt das Merkmal der Basis', () => {
    const K = erstelleKatalog(b, [grimoireLesen(fs.readFileSync(grimoireDatei('magie'), 'utf-8'), b.manifest)]).katalog;
    const rollen = Object.values(K.eintraege).filter(e => e.typ === 'wesen_baukasten_rolle' && (e.daten.modifikationen_strukturiert?.merkmale_weg ?? []).length);
    expect(rollen.length).toBeGreaterThan(0);
    let geprueft = 0;
    for (const basis of basen(K, 'beschwoerbar')) {
      const ohne = wesenBaukastenWerte(K, { id: basis.id, art: 'wesen', name: 'W', bausteine: [] } as Begleiter).werte!;
      for (const r of rollen) {
        for (const m of r.daten.modifikationen_strukturiert.merkmale_weg as string[]) {
          if (!ohne.merkmale.some(x => x.startsWith(m))) continue;
          const mit = wesenBaukastenWerte(K, { id: basis.id, art: 'wesen', name: 'W', bausteine: [r.id] } as Begleiter).werte!;
          expect(mit.merkmale.some(x => x.startsWith(m))).toBe(false);
          geprueft++;
        }
      }
    }
    expect(geprueft).toBeGreaterThan(0);
  });
});
