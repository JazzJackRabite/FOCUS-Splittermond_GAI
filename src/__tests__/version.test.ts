import { expect, it } from 'vitest';
import paket from '../../package.json';
import app from '../../metadata.json';
import { VERSION } from '../version';

it('Kopfzeile, package.json und metadata.json (AI Studio) nennen dieselbe Version', () => {
  expect(paket.version).toBe(`${VERSION}.0`);
  expect(app.name).toBe(`FOCUS ${VERSION}`);
});
