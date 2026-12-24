/** Text oder fertigen Inhalt als Datei herunterladen */
export function herunterladen(dateiname: string, inhalt: string | Blob): void {
  const url = URL.createObjectURL(typeof inhalt === 'string' ? new Blob([inhalt], { type: 'application/json' }) : inhalt);
  const a = document.createElement('a');
  a.href = url;
  a.download = dateiname;
  a.click();
  // große Dateien liest der Browser erst nach dem Klick
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
