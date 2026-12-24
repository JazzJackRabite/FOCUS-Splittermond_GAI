import React from 'react';
import { Knopf } from '../fundament';

/**
 * Hält Fehler eines einzelnen Bereichs vom übrigen Editor fern, etwa bei den Experimenten: Kopfzeile und Reiter bleiben
 * benutzbar. Fängt auch das Nachladen ab, wenn die Datei des Bereichs ohne Netz nicht erreichbar ist.
 */
export class Bereichsgrenze extends React.Component<React.PropsWithChildren<{ titel: string }>, { fehler: Error | null }> {
  constructor(props: React.PropsWithChildren<{ titel: string }>) {
    super(props);
    this.state = { fehler: null };
  }

  static getDerivedStateFromError(fehler: Error) {
    return { fehler };
  }

  componentDidCatch(fehler: Error, info: React.ErrorInfo): void {
    console.error(`${this.props.titel}:`, fehler, info);
  }

  render() {
    if (!this.state.fehler) return this.props.children;
    return (
      <div role="alert" className="mt-5 bg-flaeche border border-rahmen rounded-karte p-5 flex flex-col items-center gap-3 text-center">
        <p className="m-0 font-bold text-schrift">{this.props.titel} lässt sich gerade nicht öffnen.</p>
        <p className="m-0 text-sm text-leise">
          {istLadefehler(this.state.fehler)
            ? 'Dieser Teil des Editors ist noch nicht geladen. Stelle eine Verbindung zum Netz her und lade die Seite neu.'
            : 'Dein Charakter ist davon nicht betroffen, alle anderen Reiter funktionieren weiter.'}
        </p>
        <Knopf onClick={() => window.location.reload()}>Seite neu laden</Knopf>
      </div>
    );
  }
}

/** Eine erst bei Bedarf geladene Datei des Editors fehlt (ohne Netz oder nach einer neuen Fassung auf dem Server) */
export const istLadefehler = (e: unknown): boolean =>
  /dynamically imported module|importing a module script failed|unable to preload/i.test(e instanceof Error ? e.message : String(e));
