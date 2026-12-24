import { expect, it } from 'vitest';
import paket from '../../package.json';
import { VERSION } from '../version';

it('Kopfzeile und package.json nennen dieselbe Version', () => {
  expect(paket.version).toBe(`${VERSION}.0`);
});
