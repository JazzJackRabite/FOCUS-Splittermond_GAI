/** Kartograph: Wer beigetreten ist und noch auf die Karte wartet, sieht auch dann, was die Runde meldet */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { KartographView } from '../KartographView';
import { kartenrunde } from '../runde';

it('Warnung ist schon zu sehen, während die Karte geholt wird', async () => {
  (kartenrunde as unknown as { setze: (x: object) => void }).setze({ phase: 'laeuft', rolle: 'gast', hinweis: 'In dieser Runde melden sich zwei Hosts.' });
  render(<KartographView />);
  expect((await screen.findByRole('status')).textContent).toContain('Karte wird geholt');
  expect(screen.getByRole('alert').textContent).toContain('zwei Hosts');
});
