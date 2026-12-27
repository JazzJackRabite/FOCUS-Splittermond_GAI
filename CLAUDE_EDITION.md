# FOKUS 1.0 – Claude-Edition

Repository `JazzJackRabite/FOKUS-1.0-claudeedition` (Branch `main`; entstanden als Branch `FOKUS-1.0-claudeedition` von FOKUS-1.0). Ziel: Der Editor arbeitet mit den Splittermond-Regelpaketen aus dem Ordner `SCR4P3/Regelpakete`
(feste IDs statt Namen, Regeln aus den Daten statt fest im Code).

## Stand 1 (05.11.2026): Regelpakete und Lader

- **Eingebaut ist nur das Grundregelwerk:** `public/regelpakete/manifest.json` und `grw.srp.json`
  (erzeugt mit `Werkzeuge/regelpakete/editor_export.py`, Ordner `Regelpakete/editor/basis`). Andere Bücher liegen nicht im Repo.
- **Grimoires lädt man selbst:** Einstellungen → Regelpakete → „Grimoires auswählen“, Dateien aus
  `Regelpakete/editor/buecher` (z. B. `magie.grim`). Sie bleiben im Browser (IndexedDB), werden beim nächsten Start wieder
  geladen und nie an einen Server geschickt. Jedes Grimoire bringt seine Ladeangaben mit (`ladeinfo`: Ladereihenfolge,
  Abhängigkeiten, Regelgruppen, Umbenennungen).
- **Lader in TypeScript** (`src/regelwerk/`): Portierung von `Pruefsuite/lader.py`
  - `Katalog` – Lade-Algorithmus, Ergänzungen/Ersetzungen, Regelgruppen (geltende Fassung), Referenzprüfung
  - `erfuellt` – alle Bedingungsarten der Voraussetzungen
  - `abgeleiteteWerte` – Formeln, Heldengrad, Stärken, Ausrüstung, Höchstbonus, Wunden (GRW S. 13–15)
  - `pruefeErschaffung` – alle Schritte und Budgets der Erschaffung (GRW S. 22–30)
  - `verfuegbareDienste` – Dienste beschworener Wesen (nur mit Grimoire „Die Magie“)
  - `RegelwerkProvider` / `useRegelwerk()` – Katalog für die ganze App
- **Abgleich mit der Python-Referenz:** `src/regelwerk/__tests__/regelwerk.test.ts` vergleicht 161 Voraussetzungen ×
  13 Charaktere, 120 Berechnungen abgeleiteter Werte und 150 Erschaffungen mit den Ergebnissen des Python-Laders.
  Mit allen Büchern lokal: `FOKUS_GRIMOIRES=<Regelpakete/editor/buecher> FOKUS_REFERENZ_VOLL=<referenz_voll.json> npx vitest run src/regelwerk`.

## Stand 2 (05.11.2026): Regeln aus den Daten, Bücher im Editor

- **Abgeleitete Werte nach den Regeldaten** (`regelwerk/bruecke.ts` → `abgeleiteteFuerCharakter`, eingebunden in
  `utils/characterCalculations.ts`). Damit sind vier Abweichungen vom Buch behoben:
  1. Heldengrad-Bonus +2 auch auf die Verteidigung, nicht nur auf GW und KW (GRW S. 89)
  2. +1 Splitterpunkt je Heldengrad (S. 88)
  3. Stärken wirken auf abgeleitete Werte: Flink, Hoher Geistiger/Körperlicher Widerstand, Verbesserte Initiative, Einen Schritt voraus,
     Robust, Erhöhter Fokuspool, Zusätzliche Splitterpunkte
  4. Halbe Behinderung auf GSW kaufmännisch gerundet (S. 11); VTD-Bonus der Ausrüstung bis zum Höchstbonus (S. 18)
  Ohne geladene Regelpakete (z. B. in alten Tests) rechnet der Editor wie bisher.
- **Voraussetzungen über den Katalog** (`utils/prerequisiteValidator.ts` → `voraussetzungAusKatalog`): Jede Meisterschaft, die im Katalog
  steht (GRW und hochgeladene Grimoires), wird formal geprüft; „Entscheidung der Spielleitung“ wird als Hinweis angezeigt.
- **Hochgeladene Bücher im Editor:** Zauber, Meisterschaften (mit Schwelle, Manöver-Kennzeichen, Voraussetzung), Stärken, Schwächen und
  Ressourcen erscheinen in allen Auswahllisten (über `getActivePackages` im `gameResourceManager`). Allgemeine Kampf- und
  Magiemeisterschaften der Bücher stehen bei den passenden Fertigkeiten.
- **Zuordnung Editor-Namen → IDs** geprüft: alle Rassen, Fertigkeiten, Stärken, Ressourcen und Meisterschaften des Editors haben eine ID.

## Stand 3 (05.11.2026): Erschaffung nach Regelwerk

- **Kultur & Abstammung** (neue Karte in der Erschaffung, `components/creation/ErschaffungRegelwerk.tsx`): Modul wählen
  (12 Kulturen und 17 Abstammungen des GRW, dazu Kulturen hochgeladener Bücher) oder frei verteilen. Wahlmöglichkeiten des Moduls
  (z. B. „Redegewandtheit oder eine Magieschule“, Ressourcen, Stärke, Meisterschaft) per Auswahlliste; „Modulwerte eintragen“
  schreibt Fertigkeitspunkte, Ressourcen, Stärke und Meisterschaft in den Charakter, „Werte wieder austragen“ nimmt sie zurück.
  Die Wahl wird mit dem Charakter gespeichert (`erschaffung`, auch im JSON-Export/Import).
- **Regelprüfung der Erschaffung (GRW S. 22–30)** mit `pruefeErschaffung()`: Attribute, freie Rassenmodifikatoren, Kultur, Abstammung,
  Ausbildung, Schritt 7, Start-Erfahrung und Feinschliff. Weil der Editor nur Summen speichert, ordnet `regelwerk/erschaffungEditor.ts`
  die Punkte außerhalb der Module den Schritten zu (maximaler Fluss über die Grenzen je Schritt): Gibt es eine regelgerechte Verteilung,
  wird sie gefunden; sonst meldet die Prüfung den überzogenen Schritt.
- FO in der Erschaffung zeigt jetzt den Gesamtwert mit Stärken (z. B. Erhöhter Fokuspool).
- Damit ist die letzte der sechs bekannten Abweichungen vom Buch behoben.

## Stand 4 (05.11.2026): Würfel, Großmeister, freie Meisterschaften

- **Gemeinsame Würfellogik** (`utils/wuerfeln.ts`) für Probe, Angriff und Zauber nach GRW S. 16–19. Der Angriffsdialog wich vorher
  vom Buch ab (Sicherheitswurf addierte beide Würfel, Patzer nur bei Doppel-1, Triumph nur bei Doppel-10); jetzt einheitlich:
  Patzer bei Augensumme ≤ 3, Triumph ab 19, Sicherheitswurf wertet nur den höheren Würfel.
- **Großmeister** ab 15 Fertigkeitspunkten (Schwelle aus den Regeldaten): automatisch ein zusätzlicher W10 bei Probe, Angriff und Zauber,
  zählt nicht für den Patzer; Hinweis in der Fertigkeitszeile.
- **Freie Meisterschaft trotz unerfüllter Voraussetzung** (GRW S. 92): Sind auf einer Schwelle nur solche Meisterschaften übrig, ist
  eine davon als Gratis-Meisterschaft wählbar (mit Hinweis, dass sie erst mit erfüllter Voraussetzung nutzbar ist).
- Geprüft: Die GRW-Texte der eingebauten Daten stimmen mit den Regelpaketen überein (419 Zauber, 437 Meisterschaften, 43 Stärken,
  20 Schwächen identisch; Ressourcen nur mit eingebetteter Stufentabelle) – kein Austausch nötig.

## Stand 5 (05.11.2026): Begleiter

- **Karte „Begleiter“ im Inventar** (`components/begleiter/BegleiterKarte.tsx`, Logik in `regelwerk/begleiter.ts`), nur mit Regelpaketen.
- **Tiergefährten** über die Ressource Kreatur (GRW S. 78): Auswahl aus allen Kreaturen/Tieren mit Merkmal „Kreatur N“; Tiere über der
  höchsten Ressourcenstufe sind gesperrt, Hinweise bei zu vielen Tieren oder zu niedriger Stufe. Mit dem GRW allein: 11 Tiere
  (Taube bis Riesenschlange, S. 284–287); weitere kommen mit Büchern wie dem Bestienmeister. Wertekasten aufklappbar; bei
  „Werte wie … mit folgenden Änderungen“ die berechneten Werte.
- **Beschworene Wesen** (nur mit „Die Magie“, 65 Wesen): Auswahl, Werte und verfügbare Dienste je nach den Meisterschaften des Charakters.
- Gespeichert im Charakter als `begleiter: [{ id, art, name }]` (Import geprüft); Aktionen `BEGLEITER_HINZU` / `BEGLEITER_ENTFERNEN`.

## Stand 6 (05.11.2026): Wirkungen

- `regelwerk/wirkungen.ts` liest `wirkungen_strukturiert` der Stärken und Meisterschaften des Charakters (nur Wirkungen auf ihn selbst).
- **Eingerechnet:** dauerhafte Boni auf benannte Fertigkeiten (z. B. Einfühlsamkeit: Empathie +2) im Fertigkeitswert (`getSkillTotal`,
  also auch bei Proben); Meisterschaftseffekte sind kumulativ (GRW S. 92). Stärken wie Hoher Geistiger Widerstand wirken wie bisher über
  die abgeleiteten Werte und werden nicht doppelt gezählt. Die Fertigkeitspunkte (`getSkillValue`, z. B. für Großmeister) bleiben unberührt.
- **Angezeigt:** Karte „Wirkungen“ unter „Spielen“ mit Eingerechnet / Dauerhaft (Resistenzen, Immunitäten) / In bestimmten Lagen /
  Bei Manövern; grünes Kästchen am Fertigkeitswert zeigt den Bonus und seine Quellen.
- Datenkorrektur dabei: Wirkungen der Beschwörer-Meisterschaften aus „Die Magie“ betreffen das Wesen, nicht den Zauberer
  (neues Grimoire `magie.grim` nötig).

## Stand 7 (05.11.2026): Charaktere mit Regel-IDs

- Beim Speichern (Browserspeicher) und beim Export steht unter `regelIds` zu jedem Namen die ID aus den Regelpaketen: Rasse,
  Stärken, Schwächen, Ressourcen, Meisterschaften („Fertigkeit|Name“), Zauber („Schule|Name“) und die geladenen Pakete (Prüfsumme).
  Die Namen bleiben das führende Format; alte Charaktere ohne IDs laden wie bisher und erhalten die IDs beim nächsten Speichern.
- Beim Laden mit Regelpaketen (`regelwerk/useNamensAbgleich.ts`, Logik in `regelwerk/ids.ts`): Passt ein Name nicht mehr, die
  gespeicherte ID aber schon (auch über Umbenennungen und Regelgruppen), wird der Name aktualisiert; ein Hinweis nennt die Änderungen.
  Einträge aus nicht geladenen Büchern bleiben unverändert und behalten ihre ID.
- Behoben: Erschaffung nach Regelwerk (Stand 3) und Begleiter (Stand 5) gingen beim Neuladen der Seite verloren (`hydrateState`).

## Stand 8 (05.11.2026): „Admin & Ressourcen“ entfernt (Repository FOKUS-1.2)

- Arbeitsstand liegt jetzt in `JazzJackRabite/FOKUS-1.2` (aus Google AI Studio: npm statt Bun, Entwicklungsserver auf Port 3000,
  `.env.example`). Die Versionsgeschichte der Stände 1–7 liegt in `JazzJackRabite/FOKUS-1.0-claudeedition`.
- Entfernt: Reiter „Admin & Ressourcen“ in den Einstellungen, Admin-Konsole (Module, Beschreibungen ändern, Datenmodell,
  SQLite-Explorer), PIN-Schutz, Ressourcen-Backup, die Demo-Module „Mondstahlklingen“/„Götter & Dämonen“, der JSON-Modulimport,
  `sqliteService` und die Abhängigkeit `sql.js`.
- Bücher kommen nur noch über Einstellungen → Regelpakete. Alte Einträge der früheren Modul- und Beschreibungsverwaltung im
  Browserspeicher werden nicht mehr gelesen (nicht gelöscht).

## Stand 9 (05.11.2026): Bedingte Wirkungen beim Würfeln

- Probe, Angriff und Zauber zeigen einen Abschnitt „Stärken & Meisterschaften“ mit den bedingten Wirkungen, die zu diesem Wurf passen
  können (`situativeBoni()` in `regelwerk/wirkungen.ts`, Anzeige in `components/play/SituativeBoni.tsx`). Der Spieler klickt an,
  was in der Lage zutrifft; der Bonus fließt in den Wurf und steht im Würfelprotokoll.
- Zugeordnet: Boni auf die gewürfelte Fertigkeit (auch Waffen- und Magieschulfertigkeit), auf „Proben“ allgemein, auf Angriffe
  (Nahkampfangriffe nicht bei Schuss-/Wurfwaffen) und auf Zauber. Zusatzschaden, SR ignorieren und Schadensboni erscheinen beim
  Angriff nur als Hinweis; Manöver-Wirkungen stecken weiter in der Manöverauswahl.
- Ohne Regelpakete oder ohne passende Wirkung erscheint der Abschnitt nicht.

## Stand 10 (06.11.2026): Ausrüstung aus den Grimoires

- Vorher kam die Ausrüstung nur aus der eingebauten GRW-Liste (`data/equipment.ts`); Gegenstände, Waffen, Rüstungen usw. der
  hochgeladenen Grimoires fehlten. Jetzt liefert `regelwerk/ausruestung.ts` → `alleAusruestung()` die GRW-Liste plus alle
  Ausrüstungs-Einträge der Bücher (mit allen Büchern rund 820): Waffen, Rüstungen, Schilde, Gegenstände, Kleidung, Projektile,
  Ausrüstungssätze, Alchemika, Kräuter, Gifte, Material, Verbesserungen und magische Gegenstände – mit Werten, Quelle und Seite.
- Inventar („Gegenstand hinzufügen“, Filter nach Quelle) und Kampf-Tab (Waffe bzw. Rüstung/Schild auswählen) nutzen diese Liste.
  Bei mehr als 50 Treffern weist das Inventar darauf hin, die Suche zu verfeinern.
- Änderungen der Grimoires an GRW-Ausrüstung: „ersetzt“ übernimmt die neuen Werte (z. B. Waffenlos mit Freihändig, Mondstahlklingen
  S. 111) und nennt die Änderung in der Beschreibung; Beschreibungen aus „ergaenzt“ (vor allem Mondstahlklingen) werden angehängt.
- Doppelte Einträge mehrerer Bücher fasst der Lader über die Regelgruppen zusammen; sie erscheinen einmal.
- Tests: `regelwerk/__tests__/ausruestung.test.ts` (Testbuch; mit `FOKUS_GRIMOIRES` zusätzlich: jeder Ausrüstungs-Eintrag aller
  Bücher genau einmal in der Liste).
- Noch nicht im Editor: Nachschlage-Inhalte wie Gottheiten, Reliktkräfte, Abrichtungen, Golembausteine, Feenwelten.

## Stand 11 (06.11.2026): Wirkungen vollständig gesichtet

- Neue Regeldaten (`public/regelpakete/grw.srp.json`): Die Wirkungen aller Stärken, Meisterschaften und Zauber sind gesichtet –
  jeder Satz mit Zahl ist entweder strukturiert erfasst oder bewusst Text (mit Grund). Gruppe A (Charakter und Würfe) und
  B (Zaubermechanik: Kosten, Zauberdauer, Schaden …). Über alle Bücher 804 Wirkungen statt bisher 296.
- Neue Felder: `gruppe` (A/B), `pro_eg`, `einheit`, `quelle_wirkung` („erfassung“ = gesichtet), Träger `gegner` (Würfe anderer
  gegen den Charakter), Werte auch als Attributkürzel (z. B. „VER“ bei Begabter Alchemist).
- Editor: Meisterschaften mit dauerhaften Wirkungen auf abgeleitete Werte werden eingerechnet (z. B. Sprinter GSW +1, Gute Reflexe
  VTD +1, Blitzreflexe INI −3); situative Boni in Höhe eines Attributs werden mit dem Attributwert angeboten.
- Grimoires neu erzeugt: Wer Bücher schon hochgeladen hat, lädt sie neu hoch.

## Nächste Schritte

Die geplanten Schritte sind erledigt. Offen bleiben Ideen wie Spielhilfen für bedingte Wirkungen (z. B. Bonus gegen Typus per Klick
anwenden) oder Werte der Begleiter im Kampf.

## Stand 12 (06.11.2026): Zaubermechanik aus Meisterschaften im Zauber-Dialog

- Neuer Abschnitt „Kosten & Zauberdauer aus Meisterschaften“ im Zauber-Dialog: je Meisterschaft ein Knopf zum Anklicken
  (z. B. Sparsamer Zauberer, Eiliger Schutz, Auge des Zauberers mit Zauberdauer und Kosten gemeinsam). Gewählte Änderungen
  fließen in Grundkosten, Fokusabzug, Zauberdauer und die Zusammenfassung ein; Schwierigkeit, Wirkungsdauer, Zusatzschaden u. Ä.
  erscheinen als Hinweis. „(K)2V1“ richtet sich nach dem Zauber, „4V1 oder K3V1“ wählt die passende Variante, Mindestkosten 1.
- Magieschule beachtet: Meisterschaften einer Schule gelten nur für deren Zauber, allgemeine Magiemeisterschaften nur für die
  Schulen, unter denen der Charakter sie führt. Das gilt jetzt auch für die anklickbaren Würfelboni auf Zauber.
- Regelfehler behoben (Ausgangsstand): Fokuskosten mit V wurden doppelt gezählt („5V2“ = 7 Fokus). Nach GRW (Kanalisierte
  Zauber: „K6V2 sind 6 kanalisierte Punkte Fokus insgesamt, davon werden 2 sofort verzehrt“) kostet 5V2 insgesamt 5 Fokus:
  3 erschöpft, 2 verzehrt. Alte Tests auf die Buchregel umgestellt.
- Code: `zauberAnpassungen`, `kostenDelta`, `kostenAnwenden`, `zauberdauerAnpassen`, `giltFuerSchule` in `regelwerk/wirkungen.ts`;
  `useZauberAnpassungen`/`ZauberAnpassungen` in `components/play/SituativeBoni.tsx`. Tests: `zauberWirkungen.test.tsx`. 246 Tests grün.

## Stand 13 (06.11.2026): Probenboni nur bei passenden Fertigkeiten

- Fehler: Wirkungen auf „Proben“ ohne benannte Fertigkeit (z. B. Orientierungssinn „Proben zur Orientierung“, Geländekunde)
  erschienen bei jeder Fertigkeitsprobe, auch bei Alchemie.
- Regelpakete: solche Wirkungen tragen jetzt `fertigkeit_refs` (für welche Fertigkeiten sie gelten) oder `alle_proben: true`
  (z. B. Kühler Kopf). Zuordnung auf der Datenseite in `wirkungen_probenbezug.json` (nur IDs); Meisterschaften ohne Eintrag
  gelten für ihre eigene Fertigkeit. Neues GRW-Paket in `public/regelpakete`.
- Editor: Boni auf „Proben“ nur bei den zugeordneten Fertigkeiten bzw. bei „alle Proben“; ohne Zuordnung nicht im Würfeldialog
  (weiter in der Karte „Wirkungen“). Tests angepasst. 246 Tests grün.

## Stand 14 (06.11.2026): Relikte bauen (Relikt-Werkstatt im Inventar)

- Neue Karte „Relikte“ im Inventar mit der Relikt-Werkstatt (`components/relikte/ReliktKarte.tsx`, Logik in `regelwerk/relikte.ts`):
  Name, Grundgegenstand aus der Ausrüstungsliste (oder frei), Gegenstandsart, Punkte; Bausteine aus den Regelpaketen hinzufügen,
  mit Anzahl, Zaubergrad und Zauber (Zauberverankerung), Stufe (Stärke) oder freier Auswahl (Schwerpunkt, Schadensart, Typus …).
  Punktezähler und Warnungen (Punkte überschritten, Höchstzahl, falsche Gegenstandsart, fehlende Auswahl, Merkmal nötig,
  Materialqualität, nur eine Variante, mehr als die Höchstpunkte). Es wird nur gewarnt, nichts gesperrt.
- Jedes Relikt hat einen Inventareintrag (Kategorie „Relikt“, Werte des Grundgegenstands, Bausteine in der Beschreibung);
  Speichern aktualisiert ihn, Löschen entfernt beides. Neue Felder `relikte` im Charakter (Speichern, Laden, Import).
  Die Karte zeigt die Punkte der Ressource Relikt und die in Relikten vergebenen Punkte.
- Alle Regeln kommen aus den Paketen (`daten.relikt_baukasten`, `daten.baustein`), nichts davon steht im Code. Nur mit dem
  Grundregelwerk: 8 Verbesserungen (S. 142) und 3 Strukturgeber-Wirkungen (S. 254). Mondstahlklingen bringt weitere
  Verbesserungen und legendäre Kräfte, Die Götter göttliche Kräfte und besondere Materialien.
- Neues GRW-Paket in `public/regelpakete` (Herstellung, Verbesserungen, Artefaktwirkungen; 1539 Einträge). Grimoires neu hochladen.
- Noch nicht: Wertänderungen der Bausteine auf Waffe/Rüstung, GW/KW und Zauberverankerung im Magie-Bereich (nächster Stand);
  Wachsen mit Chronik und beseelte Gegenstände (danach).
- Tests: `regelwerk/__tests__/relikte.test.tsx` (Baukasten, Kosten wie im GRW-Beispiel S. 142, Warnungen, Inventareintrag,
  Reducer, Werkstatt; mit `FOKUS_GRIMOIRES` die Bausteine der Erweiterungen). Referenz des Python-Laders für den Katalog neu erzeugt.
  251 Tests grün (mit Büchern).

## Tab „Begleiter“, Teil 1: Tiere (Branch `begleiter-tab`)

- Neuer Tab **Begleiter** (nach Inventar, freigeschaltet wie die anderen Spiel-Tabs). Die Karte „Begleiter“ ist aus dem Inventar
  hierher umgezogen und aufgeteilt in **Tiere** und **Beschworene Wesen** (Dienste wie bisher).
- **Tiere:** alle Tiere mit Wertekasten (Merkmal Kreatur N oder Typus Tier), auch ohne Ressource (gekauft, gezähmt). Je Tier:
  Rufname, zugeordnete Ressource Kreatur (beim Hinzufügen die kleinste freie, die reicht), Qualität, Vertrauter (Stärke
  Tiervertrauter), Notiz. Warnungen: mehr/höhere Kreatur-Zuordnungen als Ressourcen, mehrere Vertraute, Vertrauter ohne Stärke.
  Reittiere werden erkannt (Typus Reittier oder Grundausbildung Reittier I).
- **Abrichtungen und Potenzial (Bestienmeister S. 15–23, nur mit Grimoire):** Potenzial = Grundwert/Qualität + 2 je Kreatur +
  3 Tiervertrauter + Tierspezialist (je 1) + Meister der Bestien (2) + Meisterbändiger (1, nur Kreatur), mit Aufschlüsselung.
  Abrichtungen nach Gruppen wählbar, Kosten in Potenzialpunkten, Mehrfachwahl („maximal viermal“, „einmal pro HG“ …).
  Grundausbildungen (Reittier I, Kampfgefährte …) kosten 1 und brauchen zusätzlich die Voraussetzung der Abrichtung
  „Grundausbildung“ (Dompteur). Voraussetzungen werden geprüft – auch die des Tieres (`traeger: "tier"`: Typus, Größenklasse,
  frühere Abrichtungen) und gestaffelte je Wahl (Kämpfer). Nicht erfüllte Voraussetzungen sind markiert, blockieren aber nicht.
- Grenzen: Boni aus Abrichtungen sind im Wertekasten noch nicht eingerechnet (die Daten haben dafür keine strukturierten Wirkungen).
  Datenfehler: „Kleiner Trick“ verlangt Dompteur vom Tier statt vom Tierführer (`traeger: "tier"` zu viel).
- Code: `regelwerk/begleiter.ts` (alleTiere, abrichtungen, mehrfachGrenze, tierTraeger, pruefeAbrichtung, potenzial),
  `components/begleiter/{TierAbschnitt,WesenAbschnitt,Wertekasten}.tsx`, `features/begleiter/BegleiterView.tsx`,
  Aktion `BEGLEITER_AENDERN`, Import der neuen Felder. Tests: `begleiter.test.tsx` (mit Bestienmeister lokal).

## Tab „Begleiter“, Teil 2: Gefolge (Branch `begleiter-teil2`)

- Neuer Abschnitt **Gefolge** im Tab „Begleiter“ (Ressource Gefolge, GRW S. 77–78), nur Grundregelwerk nötig; Kulturen und Rassen
  aus geladenen Grimoires erscheinen mit.
- **Gefolgsmann:** Rasse und Kultur beim Hinzufügen; Rufname, Aufgabe (Leibdiener, Knappe, Leibwächter …), Notiz. Attribute
  2 + Rassenmodifikator mit Wahl der freien Boni (auch „unterschiedlich“, „nicht Stärke“). Werte des Kulturmoduls mit derselben
  Wahl wie bei der Erschaffung (Fertigkeitspunkte inkl. „eine Magieschule“, Stärke, Meisterschaft). Rassenstärken kommen dazu.
  Abgeleitete Werte nach den GRW-Formeln (Heldengrad 1), Fertigkeitswert = Punkte + Attribute (Kampffertigkeiten: „+ Waffe“).
- **Gefolge-Punkte:** 1 je Gefolgsmann, 1 je Fertigkeit auf der ersten Schwelle (6 Punkte, auch Fertigkeiten außerhalb der
  Kultur), 1 je Meisterschaft bzw. Zauber über den freien. Frei: eine Meisterschaft je angehobener Fertigkeit, Zauber nach der
  Erschaffungsregel (je Magieschule ab 1/3/6 Punkten einer; Zaubergrad n ab 3·n Punkten). Warnung, wenn die Ressource nicht
  reicht oder eine Fertigkeit über dem Höchstwert des Heldengrads des Abenteurers liegt. Meisterschaften: Schwelle 1 ab 1 Punkt,
  allgemeine Meisterschaftsgruppen über jede passende Fertigkeit.
- Code: `regelwerk/gefolge.ts` (gefolgeWerte, kulturWerte, gruppenOptionen, meisterschaftsAngebot, zauberAngebot),
  `components/begleiter/GefolgeAbschnitt.tsx`, Typ `Begleiter` um `art: 'gefolge'` und die Gefolge-Felder erweitert, Import.
  Tests: `gefolge.test.tsx`.

## Tab „Begleiter“, Teil 3: Erhobene Untote und Golems (Branch `begleiter-teil2`)

- **Modifikationen-Texte** (`regelwerk/modifikationen.ts`): „KON +1, STÄ +1; LP +1, VTD +2; Angriff +1, INI −1; Athletik +2;
  zusätzliches Merkmal: …; Merkmal Pazifist entfällt; GK +1 (maximal 7); Waffenmerkmal …“ werden ausgelesen und auf den
  Wertekasten angewendet (Attribute, abgeleitete Werte, Waffen mit Wert/Schaden/WGS/INI, Fertigkeiten, Merkmale, „Zerbrechlich wird
  zu Schwächlich …“ samt LP +1 nach S. 207). Wahlen und Freitexte („ein beliebiges Attribut +1“, freie Punkte/Meisterschaften)
  bleiben als Hinweis für den Feinschliff bzw. die Spielleitung.
- **Erhobene Untote** (Die Magie S. 182–184, nur mit Erhebungszauber im Katalog): Zauber → Wertesatz (Untote erheben:
  Wandelnder Leichnam/Skelett, Totentier: Gruftkatze/Wimmelnder Schrecken, Grabesbestie: Ghul/Seuchenbringer, Der letzte Ruf:
  Knochenschänder/Mumie). Verstand 0. EP aus der Verstärkung (10/15/25/35), mehrfach nur mit Nekromant. Steigerung „von 0 an“
  (Fertigkeitspunkte 3/5/7/9 EP, Attribute 10/15/20 …), Attribute wirken auf abgeleitete Werte (Formeln des GRW), Fertigkeiten
  und Angriff (BEW + STÄ); Pseudo-Fertigkeit „Angriff (Waffen)“. Grenze der neuen Punkte nach Zaubergrad (1–2 → HG 1 …),
  freie Meisterschaft ab 6/9/12/15 Punkten, keine Magieschulen, kein Arkane Kunde/Geschichte und Mythen. Abnormität (5 EP,
  Meister der Abnormitäten) mit ihren Modifikationen.
- **Golems** (Die Magie S. 197–207, nur mit Grimoire): Korpus (Klein/Mittel/Groß), Material (Schritt 2, mit Schwachpunkt),
  Zusätzliche Fähigkeiten, Rollen (Kämpfer braucht Aggressiv), Applikationen (zwei frei bzw. eine je Stufe über die Ressource
  Golem; jede weitere +1 Schwierigkeit, +3 Fortschrittspunkte und ein Schwachpunkt), Schwachpunkte (Anfällig, Feingliedrig,
  Langsam auch in Zahlen), Instruktionen (Folge/Warte immer, eine weitere + „Zusätzliche Instruktion“), Verfügungen,
  Sonderausstattung (eine je zwei Stufen). Ausgabe: Stufe des Merkmals Golem mit Aufschlüsselung, Werte, passender
  Animierungszauber, Konstruktionsprobe, Kaufpreis, Meisterschaftsschwelle für den Feinschliff, Ressource Golem.
- Datenlücke: Skelett, Wandelnder Leichnam, Ghul (GRW-Bestiarium) sowie Mumie und Seuchenbringer (Bestien & Ungeheuer) haben
  keine Werte in den Paketen; diese Untoten lassen sich anlegen und steigern, der Editor verweist auf die Buchseite.
- Code: `regelwerk/{modifikationen,untote,golem}.ts`, `components/begleiter/{UntotAbschnitt,GolemAbschnitt}.tsx`, Typ `Begleiter`
  (`art: 'golem' | 'untoter'`, Felder für Bausteine und Steigerung), Import. Tests: `untoteGolems.test.tsx`. 269 Tests grün.
- Offen: Vertraute aus „Die Magie“, Baukasten für beschwörbare Wesen (Magie S. 193–196) und für Bestien (Bestienmeister),
  Begleiter im Kampf-Tab, Boni aus Abrichtungen im Wertekasten, fehlende Bestiarium-Werte auf der Datenseite.

## Stand 15 (08.–10.11.2026, Google AI Studio): Zaubermodifikationen, Ausrüstungsverzauberung, Schadens- und Heildialog

> Von Gemini in AI Studio erstellt (Commit 3124029), dort als „Stand 6“ eingetragen. Geprüft und korrigiert in Stand 16 –
> wo die Angaben unten davon abweichen, gilt Stand 16.

- **Spezifische Zauber-Verstärkungen & Fokuskosten (`utils/magicRules.ts`):**
  - Parse-Logik für komplexe Fokuskosten-Deltas (`+K1V1`, `+K2V2`, `+1V1`, `+3V3`) aus Spruchbeschreibungen (`parseEnhancementFocusDelta`).
  - Korrekte Verteilung auf die drei Fokus-Pools (erschöpft, kanalisiert, verzehrt) bei aktivierten Verstärkungen (`calculateFinalSpellCosts`).
  - Direkte LP-Heilzauber (*Selbstheilung*, *Leichte Heilung*, *Heilung*, *Wiederherstellung*): Übernahme der spezifischen EG-Verstärkungswerte laut Spruchdaten statt nicht-regelkonformem freiem Verstärken.
  - Wundabzüge: Automatische Verringerung bei kanalisierten Zaubern (*Schmerzen widerstehen*, *Aura der Schmerzlosigkeit*).
  - Bereinigung der Benutzeroberfläche im Zauberdialog (`components/play/CastSpellModal.tsx`): Entfernung redundanter Textbereiche.
- **Ausrüstungsverzauberung & Zielbindung (`components/play/CastSpellModal.tsx`, `components/combat/CombatMagicTab.tsx`, `components/play/AttackModal.tsx`):**
  - Erkennung von Ausrüstungszaubern (*Flammende Waffe*, *Waffe des Lichtes*, *Beflügelte Waffe*, *Magische Rüstung*, *Gegenstand verbessern* etc.) via `isEquipmentTargetingSpell`.
  - **Regel-Constraint nach GRW S. 229:** Waffenloser Kampf kann **nicht** verzaubert werden. Auswahlliste zeigt nur hergestellte Waffen aus dem Inventar sowie „Fremde Waffe / Verbündeter“.
  - Speicherung von `targetItemId` und `targetItemName` auf `ChanneledSpell`.
  - **Schnellansicht & Aktions-Buttons:**
    - Header der Waffe zeigt aktive Verzauberungs-Badges (z. B. `🔥 Flammende Waffe (+2 Feuer)`).
    - SCHADEN-Feld weist den Bonus direkt aus (z. B. `1W6+1 (+2 Feuer)`).
    - AT-Feld und Angriffs-Button berücksichtigen Boni (z. B. `Angriff (Handgemenge) +3` durch *Beflügelte Waffe*).
    - Schadens-Button zeigt `1W6+1 (+2 Feuer) Schaden` und rollt den korrekten Gesamtwert.
  - **Angriffsdialog (`AttackModal`):** Filtert Zauberboni strikt auf die geführte Waffe (`weapon.id`); andere Waffen und waffenlose Angriffe bleiben unbeeinflusst.
  - **Tracker (`ChanneledSpellsTracker`):** Zeigt für kanalisierte Zauber das Badge `Ziel: [Name]`.
- **Würfelformel-Kombinierung (`combineDamageFormula` & `context/PlaySessionContext.tsx`):**
  - Zusammenführung von Grundschaden und statischen Boni zu validen Standard-Würfelformeln (`1W6+1` + `2` $\rightarrow$ `1W6+3`, statt `1W6+1+2`).
  - Robuster Dice-Parser in `handleRollDiceFormula`, der auch mehrteilige Modifikatoren problemlos auflöst.
- **Tests:** 43 Unit-Tests in `src/__tests__/magicRules.test.ts` sichern Fokuskosten, Verstärkungen, Ausrüstungsbindung und Formelkombinierung ab.

## Stand 16 (10.11.2026): Prüfung des AI-Studio-Stands gegen das Grundregelwerk

Geprüft wurde Commit 3124029 (Stand 15) vollständig: Regeln gegen die Texte im GRW-Regelpaket, Typprüfung, Tests, Build.

**In Ordnung:** Schwierigkeit aller 419 Zaubereinträge in `data/spells.ts` (stimmt mit dem GRW überein, sonst nichts an den
Zauberdaten geändert); Heilwerte von Selbstheilung, Leichte Heilung, Heilung, Wiederherstellung; Splitterpunkt senkt Schaden
um 5 (S. 81); Lebenskraft stärken/Aura der Lebenskraft mit zusätzlichen Lebenspunkten und automatischem Ende; Wundabzüge nur
aus echtem Schaden; Würfelformeln zusammenfassen. Die Funktionen aus Stand 9–13 sind erhalten.

**Behoben – Abstürze**
- Proben- und Angriffsdialog hingen in einer Endlosschleife, wenn keine Zauberliste übergeben wurde (`channeledSpells = []`
  als Vorgabe erzeugt je Rendern ein neues Array, der Effekt setzt daraufhin wieder den Zustand). Dadurch lief auch die
  Testsuite nicht mehr durch.
- `ChanneledSpellsTracker`: `useMemo` stand hinter einer frühen Rückgabe → Absturz, sobald der erste Zauber aktiv wird.

**Behoben – Regeln**
- Verstärkungskosten: „+K1V1“ wurde als +2 Fokus gerechnet. Die Zahl hinter V ist Teil der genannten Punkte (GRW S. 221–222:
  „1 Punkt verzehrter Fokus … Kosten -(K)1V1“). Flammende Waffe verstärkt kostet K5V2, nicht K6V2.
- Höchstbonus aus Zauberei fehlte (GRW S. 18–19: 3 Punkte je Quelle, +1 je Heldengrad). Zauberboni auf Proben und auf
  VTD/GW/KW/GSW werden jetzt begrenzt; die Schadensreduktion ist kein abgeleiteter Wert und bleibt unbegrenzt.
- Nicht kombinierbare Zauber wurden addiert (Typus Haut; Rüstung und Schutzfeld; Schaden und Waffe) – jetzt zählt der stärkste.
- Werte: Schutz vor Elementen 10 (nicht 8); Widerstände erhöhen, Segnung, Hohe Segnung auch auf VTD (Widerstandswerte =
  VTD, GW, KW, S. 15); Magieschutz ist ein Malus auf gegnerische Zauber, kein Bonus auf GW/KW; fehlende Verstärkungen
  ergänzt (Rindenhaut, Stahlhaut, Beschleunigen, Schmerzen widerstehen/ignorieren, Eulengespür, Inneres Leuchten, Sinne
  verstärken, Sicht/Gehör verbessern, Verhüllung, Spinnenlauf, Segnung, Hohe Segnung); Aura der Entschlossenheit +2
  Entschlossenheit; Spinnenlauf gilt für Athletik (Klettern), nicht für eine Fertigkeit „Klettern“; Weg durch die Natur
  nur Überleben.
- Boni, die nur in einer Lage gelten, sind nicht mehr vorausgewählt (Sicht/Gehör verbessern, Nebelsicht, Spinnenlauf, Weg
  durch die Natur, Waffe des Lichtes +2 nur gegen Untote/Geisterwesen/Schattenwesen – stand vorher fest im AT-Wert).
  Bärenstärke & Co. bei Angriffen ebenso: die Attribute hängen von der Waffe ab, die der Editor nicht kennt.
- Waffenzauber: trafen im Angriffsdialog auch waffenlose Angriffe (dort fehlte die Waffen-ID); Flammenhand, Schockgriff und
  Krallen wirkten auf Waffen statt waffenlos.
- Magische Rüstung/Magischer Panzer verlangten eine Rüstung aus dem Inventar – sie wirken auf den Zauberer (Reichweite
  „Zauberer“); Rüstung schwächen trifft einen Gegner.
- Erfolgsgrade (schon im Ausgangsstand falsch): Wirkungsbereich kostet 3 EG je Stufe (nicht 1); verzehrter Fokus ist ganz
  einsparbar, solange 1 erschöpfter oder kanalisierter Punkt bleibt (S. 221–222).
- Seitenangaben korrigiert: Heilkunde S. 119–120, Heilung S. 173–174, Schaden S. 172–173, Zustände S. 168–169 (statt
  S. 162–167, 202–205, 238); Zauberseiten nach dem Regelpaket. „Erste Hilfe (EG LP)“ ist keine GRW-Mechanik – im
  Heildialog sind die Methoden nur Beschriftungen, die Menge wird von Hand eingetragen.
- Die Aussage „Waffenloser Kampf kann nicht verzaubert werden (GRW S. 229)“ ist eine Auslegung, keine Regelstelle; der
  Editor behält sie bei (für waffenlose Angriffe gibt es Flammenhand, Schockgriff, Krallen).

**Technik:** Die Zauberwerte standen in Stand 16 als geprüfte Tabelle im Code; seit Stand 17 kommen sie aus den Regelpaketen. 314 Tests grün, Build läuft.

**Offen:** Die Tabellen gelten nur für GRW-Zauber (Namen fest im Code); Zauber aus Grimoires wirken nicht automatisch.
Wiederherstellung entfernt eine feste Liste von Zuständen statt „Zustände, die Folge von Angriffen sind“. (Erledigt: Die
unbenutzten Dateien aus AI Studio sind entfernt, siehe Stand 33.)

## Tab „Begleiter“, Teil 4: würfeln, Lebenspunkte und Fokus

- **Würfeln mit den üblichen Modalen:** Im Wertekasten jedes Begleiters (Tiere, Gefolge, beschworene Wesen, Untote, Golems) sind
  Fertigkeiten Proben (RollModal), Waffenwerte Angriffe (AttackModal mit Schaden), Schadensformeln Schadenswürfe; Zauber des
  Gefolges öffnen das CastSpellModal. Wundabzug des Begleiters wird übergeben; Boni aus Stärken/Meisterschaften und kanalisierten
  Zaubern des Abenteurers gelten nicht, Höchstbonus aus Zauberei nach Heldengrad 1 (Charakter-Kontext ohne Wirkungen),
  keine Splitterpunkte (RollModal blendet den Bereich ohne `onSpendSplitterPoint` aus). Würfe und Ereignisse ins Protokoll
  (`logEintrag` im PlaySessionContext; Würfelprotokoll auch im Tab „Begleiter“).
- **Gefolge mit Waffen:** Waffen der eigenen Kampffertigkeiten aus dem Katalog, Angriffswert = Fertigkeitspunkte + Attribute der Waffe.
- **Lebenspunkte und Fokus je Begleiter** (`regelwerk/vitals.ts`, `components/begleiter/BegleiterSpiel.tsx`): Kästchen je Gesundheitsstufe,
  Stufen und Wundabzüge aus den GRW-Daten; Schwächlich (3 Stufen) und Zerbrechlich (1 Stufe) aus der Merkmalsbeschreibung;
  Betäubungsimmunität (z. B. Konstrukt). Stufe wie beim Abenteurer (Stufe des letzten verlorenen LP), Wundabzug nur aus echtem
  Schaden. „Schaden erleiden“ und „Heilen“ öffnen TakeDamageModal bzw. HealModal (neu: optionale Props `stufen` und `begleiter`
  – ohne Splitterpunkte, temporäre LP und Zustände des Helden). Fokus: erschöpfen/kanalisieren/verzehren, Kanalisierung beenden,
  Zauber ziehen Fokus automatisch ab. Verschnaufpause, Zurücksetzen. Kurzanzeige ♥/FO im Kopf jedes Begleiters. Feld `zustand`.
- Tests: `begleiterSpiel.test.tsx` (7). 334 grün mit allen Büchern (bekannter Relikte-Test mit älteren Grimoires ausgenommen).

## Stand 17 (10.11.2026): Zauberwerte aus den Regelpaketen statt aus dem Code

- Die Tabellen nach Zaubernamen aus Stand 15/16 (`ZAUBER_KAMPFWERTE`, Probenboni, Zusatzschaden, Heilwerte, Liste der
  Waffenzauber) sind entfernt. Was ein aktiver Zauber ändert, steht jetzt im Regelpaket am Zauber (`daten.spielwerte`:
  Bezug, Wert, verstärkter Wert, Fertigkeiten, Attribut, Lage, Ziel, Schadensart; `nicht_kombinierbar` nach Typus) und gilt
  damit auch für Zauber aus hochgeladenen Grimoires.
- Neu `src/regelwerk/zauberwerte.ts` (Kampfwerte, Probenboni, Waffenschaden, Heilung/zusätzliche Lebenspunkte aus dem
  Katalog; Höchstbonus, „nicht kombinierbar“, Verstärkung). `utils/magicRules.ts` reicht nur noch durch. Ob ein Zauber ein
  Ausrüstungsstück verzaubert, ergibt sich aus Typus und Reichweite; die Schadensformel einer Verstärkung aus ihrem Text.
- Datenseite: `Werkzeuge/regelpakete/zauber_spielwerte.py` + `zauber_spielwerte.json` (nur IDs, Zahlen, Kennwörter);
  89 Zauber mit Spielwerten (57 GRW, 32 aus Büchern). Die Prüfsuite prüft jede Zahl gegen den Zaubertext.
  Neues GRW-Paket in `public/regelpakete`; Grimoires neu hochladen.
- Ohne geladenes Regelpaket haben Zauber keine automatische Wirkung (kein Rückfall auf eine Tabelle im Code).
- Erfrischung und Giftbann standen noch nach Zaubername im Code – behoben in Stand 18.
- Die Zauber aus den Büchern sind nur automatisch abgeleitet, nicht einzeln gesichtet; Werte, die nur in einer Lage gelten,
  rechnet der Editor nicht fest ein.
- Tests: `zauberwirkungenGrw.test.tsx` (u. a. ein erfundener Buchzauber wirkt wie ein GRW-Zauber). 323 Tests grün ohne
  Bücher (zusammen mit Begleiter Teil 4), 114 im Ordner `regelwerk` mit allen Büchern vor dem Zusammenführen; Build läuft.

## Stand 18 (10.11.2026): Erfrischung und Giftbann nach Regelwerk

- **Erfrischung** (GRW S. 227) unterdrückt 1 Stufe Erschöpft, verstärkt 3, solange der Zauber wirkt. Vorher senkte der
  Editor den Zustand beim Wirken dauerhaft um 1 Stufe, ohne Verstärkung und ohne Rückkehr beim Ende des Zaubers. Jetzt steht
  der Wert im Regelpaket (`spielwerte`, Bezug `zustand_unterdrueckt` mit Zustands-ID); der gespeicherte Zustand bleibt, beim
  Würfeln gilt die Reststufe (`wirksameZustaende` in `regelwerk/zauberwerte.ts`, genutzt im PlaySessionContext für Proben-,
  Angriffs- und Zauberdialog). Der aktive Zauber zeigt „unterdrückt n Stufen Erschöpft“.
- **Giftbann** hebt keine erfundene Markierung mehr auf: Das GRW kennt keinen Zustand „Vergiftet“, der Zauber hebt Gifte
  nach Grad auf (steht in seiner Beschreibung). „Vergiftet“ bleibt im Schadensdialog als reine Markierung ohne Regelwirkung.
- Damit steht kein Zauber mehr mit Namen in `utils/magicRules.ts`.
- 326 Tests grün ohne Bücher; neues GRW-Paket in `public/regelpakete`.

## Stand 19 (11.11.2026): Fundament – ein dunkles CI, Bausteine, Prüfungen

- **`FUNDAMENT.md` im Wurzelordner** ist ab jetzt die verbindliche Grundlage: Grundsätze, Regelquellen (welche Regel der
  Editor aus welchem Feld der Regelpakete liest, samt Liste der Altlasten im Code), Gestaltung, Arbeitsweise. Entwurf –
  Teil 2 (Regelquellen) ist vom Projektinhaber noch gegenzulesen. Diese Datei hier bleibt das Protokoll der Stände.
- **Helles Design und Farbschema-Menü entfernt** (Entscheidung 11.11.2026): `useTheme`, `themePalettes`,
  `ThemeSettingsModal`, der Umschalter in den Einstellungen, alle Regeln für `focus-light` (85 Regeln) und die unbenutzte
  `tailwind.config.ts` (Tailwind 4 liest sie nicht). Die App ist immer dunkel (`data-theme="focus-dark"` steht fest in
  `index.html`).
- **`src/fundament/`:** `fundament.css` mit den benannten Werten des CI (`@theme` → Klassen wie `bg-flaeche`, `text-leise`,
  `border-gold`, `font-titel`, `rounded-karte`) und dem Scrollbalken; `bausteine.tsx` mit Knopf, Karte, Abschnittstitel,
  Marke, Eingabe, Auswahl, Rollbereich, Dialog; `uebergang.css` = die bisherigen Umbiege-Regeln aus `index.css` (Altlast,
  schrumpft mit der Umstellung). `index.css` bindet nur noch diese Dateien ein.
- **Prüfungen** (`src/fundament/__tests__/fundament.test.tsx`): Farbwerte nur in `fundament.css`; keine Zauber-,
  Meisterschafts- oder Stärkennamen als Text im Programmcode. Bestand als Altlast in `src/fundament/altlasten.json`:
  3344 Farbwerte in 46 Dateien, 53 Regelnamen. Darf nur weniger werden; neu schreiben mit
  `FUNDAMENT_ALTLASTEN=schreiben npx vitest run src/fundament`.
- Die Ansichten sind noch nicht auf die Bausteine umgestellt; sie sehen aus wie bisher im Dunkelmodus, nur der Scrollbalken
  ist neu. Reihenfolge der Umstellung: Dialoge, Spielen und Kampf, Charakter, Inventar, Begleiter, Erschaffung.
- 329 Tests grün ohne Bücher; Build läuft.
- **Nachtrag 11.11.2026 – Regelquellen geprüft:** Tabelle in `FUNDAMENT.md` gegen den Code abgeglichen und ergänzt
  (Auswahllisten aus Büchern über `bruecke.ts`, Paketspeicher, `modifikationen.ts`, `reichweite` wird in
  `utils/magicRules.ts` gelesen). Altlasten nachgetragen: `src/data/rules.ts`, `presets.ts`, `utils/costCalculations.ts`,
  `conditionModifiers.ts`, Heldengrad-Schwellen, Fertigkeitswert je Zaubergrad. Dritte Prüfung eingebaut: Tabelle passt
  zum Code; Paketdaten lesen nur die dort genannten Dateien (7 Ansichten als Altlast `paketzugriffe`). Grundsatz 7 als
  „noch nicht entschieden“ gekennzeichnet.
- **Nachtrag 11.11.2026 – Hausregeln (Grundsatz 7 entschieden):** Sperren ist der Standard; der Schalter „Hausregeln
  erlauben“ (Einstellungen → Allgemein) macht aus Sperren Warnungen. Zentral in `src/fundament/hausregeln.ts`
  (`regelverstoss()`, `useHausregeln()`, Einstellung im Browser unter `fokus_hausregeln`). Umgestellt: Erfahrungspunkte
  und Punktegrenzen bei Stärken, Ressourcen, Sprachen, Meisterschaften, Zaubern, Attributen und Fertigkeiten; Grenzen des
  Heldengrads; Entfernen von Erschaffungswahlen in der Steigerung; Zauber über dem Fertigkeitswert; Voraussetzungen und
  Schwellen der Meisterschaften. Neu gesperrt (vorher nur Warnung): Relikt mit Regelverstoß speichern, Abrichtung mit
  nicht erfüllter Voraussetzung.
- **Nachtrag 11.11.2026 – Hausregeln auch für Gefolge, Untote, Golems:** `gefolgeWerte`, `untotWerte`, `golemWerte`
  liefern neben `hinweise` jetzt `verstoesse` (Kennung und Ausmaß; „noch wählen“-Hinweise zählen nicht dazu).
  `aenderungGesperrt()` sperrt jede Änderung, die einen Verstoß neu schafft oder vergrößert; dazu die Punkte der
  Ressource Gefolge (auch beim Hinzufügen). Nicht gesperrt bleibt der Hinweis „Ressource Golem nötig“.

## Stand 20 (11.11.2026): Alle Ansichten auf das dunkle CI umgestellt

- **Bilder des Mockups** liegen in `docs/fundament/` und sind in `FUNDAMENT.md` verlinkt.
- **Farben:** 4361 Farbklassen in 46 Dateien durch die benannten Werte ersetzt (`bg-flaeche`, `text-leise`, `border-gold`,
  `bg-schaden-grund` …). Grundlage war die Farbe, die jede alte Klasse im Dunkelmodus tatsächlich hatte (im Browser
  ausgelesen), zugeordnet zum nächsten Wert des CI; Bedeutungsfarben nach Farbfamilie. Fest eingetragene Farbwerte: 0
  außerhalb von `fundament.css`.
- **Form:** Rundungen einheitlich (`rounded-karte`, `rounded-knopf`), keine Verläufe, keine Schatten außer bei Dialogen,
  kein Weichzeichner, Rahmen 1 Pixel, kleinste Schrift 11 Pixel, Abschnittstitel in Gold, keine Festbreitenschrift mehr
  (Zahlen mit `tabular-nums`).
- **Kopf und Reiter** nach dem Mockup: flache Kopfzeile, goldener Schriftzug, aktiver Reiter mit goldener Linie.
- **Dialograhmen** aller Dialoge einheitlich (Fläche, Rahmen, Rundung). Der **Würfeldialog** ist als erster ganz auf die
  Bausteine `Dialog` und `Knopf` umgestellt.
- **`uebergang.css` gelöscht** (1790 Zeilen). Neu `src/fundament/klassen.css` (ca. 100 Zeilen): Grundstil, Protokollkarten,
  Würfelbanner, Druck – nur mit benannten Werten.
- Offen: Die übrigen Dialoge und Ansichten bauen Knöpfe und Rahmen noch selbst statt mit den Bausteinen; Knöpfe sind dort
  teils kleiner als 44 Pixel. Zauberwirkungen erscheinen an einigen Stellen grün statt lila.
- **Nachtrag (b1b278d und folgend):** keine Emojis mehr in der Oberfläche (Symbole kommen aus lucide-react), Knöpfe in
  Dialogen und Kopfzeilen mit 44 Pixel Mindesthöhe, Bestätigungsdialog aus den Bausteinen, Zauberwirkungen im Angriffs-
  und Würfeldialog sowie bei kanalisierten Zaubern in Lila. Im Browser geprüft: alle fünf Reiter, Erschaffung,
  Einstellungen, Würfel-, Schadens-, Heil- und Angriffsdialog, dazu Spielen und Kampf in Handybreite (390 Pixel, kein
  seitliches Rollen). Nicht geöffnet: Zauberdialog, Meisterschafts- und Zauberauswahl, Relikt-Werkstatt.
- **Nachtrag Lesbarkeit (11.11.2026):** Fehler aus der automatischen Umstellung behoben – in Auswahlknöpfen mit zwei
  Zuständen (z. B. VTD-Schnellwahl im Angriffsdialog) stand dunkle Schrift auf dunklem Grund. Neue Regel 6 im Fundament
  (Kontrast mindestens 4,5 : 1, Tabelle erlaubter Paare) und eine Prüfung, die jede Klassenliste nachrechnet
  (`kontrastBefunde` in `src/fundament/__tests__/pruefen.ts`). 66 Stellen korrigiert: Schrift auf gedämpften Grundtönen
  ist `schrift`, auf Gold `seite`; kräftige Bedeutungsfarben sind keine Textflächen mehr.
- **Splitterpunkte als Rauten** wie im Mockup (neuer Baustein `Rauten`), statt Sternen in Kreisen.

## Stand 21 (11.11.2026): Relikte, Stufe 2 – Werte, Widerstand, Zauberverankerung

- **Wertänderungen** der Bausteine wirken jetzt auf den Grundgegenstand: Schaden, WGS (mindestens 1), SR, Behinderung,
  Tick-Zuschlag, Last (höchstens halbiert) und Merkmale (neu, erhöhen, entfernen). Das Inventar zeigt die geänderten
  Werte, die Notiz nennt sie („Werte: Schaden 1W6+4 → 1W6+6.“). Höchstwerte von Merkmalen richten sich nach dem
  Schadenswürfel; Bausteine mit Wahl (z. B. Tick-Zuschlag oder Behinderung) fragen in der Werkstatt nach.
- **Verbesserter Widerstand (GW/KW)** gilt, solange das Relikt im Inventar ist. Bei mehreren Relikten zählt nur der
  höchste Bonus (GRW S. 254); eingerechnet in `calculateCharacter`.
- **Zauberverankerung:** Grad und Zauber werden in der Werkstatt gewählt (Zauber aus dem Katalog). Unter Kampf & Magie
  erscheint der Abschnitt „Aus Relikten“; der Zauberdialog würfelt auf Arkane Kunde, den Fokus trägt der Charakter
  (GRW S. 255).
- **Werkstatt** ganz aus den Bausteinen (`Dialog`, `Knopf`, `Eingabe`, `Auswahl`). Mehr Punkte als die Ressource Relikt
  oder andere Prüfbefunde sperren das Speichern; mit Hausregeln wird nur gewarnt. Paketzugriffe liegen jetzt in
  `regelwerk/relikte.ts`, die Altlast für `ReliktKarte.tsx` ist entfernt.
- **Datenfelder** in `relikt_bausteine.json` (Werkzeuge): `wirkt`, `ausloesung`, `aenderungen_wahl`,
  `hoechstens_nach_schadenswuerfel`; vom Paketbau geprüft. `grw.srp.json` neu gebaut, Prüfsuite ohne neue Befunde.
- Im Browser geprüft: Relikt mit GW-Bonus (GW 15 → 16), Sperre bei überzogener Ressource, Speichern mit Hausregeln,
  Zauber aus Relikt im Zauberdialog mit Arkane Kunde.
- **Nachtrag:** Relikte, die vor Stand 21 gebaut wurden, standen mit den Grundwerten im Inventar (Waffenschaden und
  WGS ohne Wirkung). `ReliktAbgleich` (in `App.tsx` eingehängt) trägt die Werte aus den Bausteinen nach, sobald sie vom
  Inventareintrag abweichen (`veralteteReliktEintraege` in `regelwerk/relikte.ts`). Damit lassen sich die Spielwerte
  eines Relikts nicht mehr von Hand im Inventar überschreiben; geändert wird es in der Werkstatt.
- Offen: Wachsen des Relikts und Chronik, beseelte Gegenstände, Schwerpunkt-Bonus bei Proben, Härte (kein Feld im
  Inventar, nur als Text).

## Stand 22 (11.11.2026): Begleiter – Bausteine, Zustände, waffenlos, freie Meisterschaften, Golem-Feinschliff

Alle Begleiter bleiben im Tab „Begleiter“ (Entscheidung 11.11.2026: kein Bereich im Tab „Kampf & Magie“).

- **Bausteine (FUNDAMENT Teil 3):** Tiere, Gefolge, beschworene Wesen, Untote, Golems und der Spielbereich verwenden `Karte`,
  `Abschnittstitel`, `Knopf` (44 px), `Marke`, `Auswahl`, `Eingabe`. Gemeinsame Hülle `Eintrag` (aufklappbarer Titel, Marken,
  Entfernen), `Hinweise`, `Notiz`, `MarkeMitEntfernen` (Entfernen als eigener Knopf neben der Marke) in
  `components/begleiter/Wertekasten.tsx`. Keine Symbole oder Emojis mehr in Auswahllisten (Wörter statt Häkchen), Bedeutungsfarben
  als Rahmen, Kurzanzeige LP/FO als Marke.
- **Paketzugriffe aus den Ansichten entfernt:** Wesen, Untote, Golems und Gefolge fragen `regelwerk/` (`wesenStufe`,
  `abnormitaetText`, `steigerbareFertigkeiten`, `bausteinInfo`, `materialInfo`, `korpusGK`, `kulturModul`, `rasseText`,
  `anhebbareFertigkeiten`, `zauberAlsSpell` in `bruecke.ts`). Alle fünf Begleiter-Dateien sind aus der Altlast `paketzugriffe` heraus.
- **Zustände für Begleiter:** dieselbe Zustandsliste wie beim Abenteurer (`CONDITIONS_WITH_LEVELS`/`…_WITHOUT_LEVELS`, Abzüge über
  `getConditionMalus`), je Begleiter in `zustand.zustaende`; gehen in Probe, Angriff und Zauber ein.
- **Waffenloser Angriff für Gefolgsleute:** Waffen ohne Preis und ohne Verfügbarkeit hat jeder (GRW-Paket: nur Waffenlos, S. 183;
  als Auslegung gekennzeichnet, `angeboreneWaffen()`); Angriffswert Handgemenge + Attribute der Waffe.
- **Untote: freie Meisterschaften wählbar:** ein Platz je erreichter Schwelle einer gesteigerten Fertigkeit, Auswahl bis zur Schwelle
  des Platzes, gespeichert in `meisterschaften`; ohne Platz ein Regelverstoß (Hausregeln: Warnung). Im Wertekasten angezeigt.
- **Golem-Feinschliff bedienbar:** Wahl-Texte der Bausteine werden zu Auswahlen (`leseWahlen`, Zahlen aus dem Paket-Text):
  Attribut („ein beliebiges Attribut +1“, „BEW oder INT oder KON oder STÄ +1“, wirkt auf abgeleitete Werte und Fertigkeiten),
  freie Meisterschaft („[Schwelle 1]“ bzw. „[Schwelle siehe Schritt 5]“ nach Stufe), Fertigkeit („auf 6 oder +3“), Punkte verteilen
  („8 freie Fertigkeitspunkte, max. +2“). Feste Meisterschaften aus den Bausteinen erscheinen im Wertekasten. Feld `feinschliff`.
- Tests: `begleiter`, `begleiterSpiel`, `gefolge`, `untoteGolems` angepasst und erweitert. 354 grün mit allen Büchern
  (bekannter Relikte-Test mit älteren Grimoires ausgenommen), FUNDAMENT-Prüfungen grün, Build gelingt, im Browser geprüft.
- **Offen (Datenseite, Ordner `Werkzeuge`):** Zahlenwerte für Abrichtungen (Boni im Wertekasten), Vertraute aus „Die Magie“ (im Paket
  nur Verweise), Regelwerte von Gefolge/Untoten/Golems in `strukturiert`, fehlende Bestiarium-Werte. **Offen (Entscheidung):**
  Baukasten für beschwörbare Wesen und Bestien braucht eine neue Zeile in der Tabelle „Regelquellen“.
- **Reiter „Spielen“ und „Kampf & Magie“ im Aussehen des Mockups** (Anordnung und Felder unverändert): Karten auf
  `flaeche` mit 20 Pixel Innenrand und 20 Pixel Abstand, Titel 17 Pixel, innere Kacheln auf `erhoeht`; Balken 18 Pixel
  hoch; Legenden als 12-Pixel-Quadrate; Farben nach Bedeutung (echter Schaden/verzehrt `schaden`, Betäubung/erschöpft
  `erschoepft`, kanalisiert `kanalisiert`, freie Lebenspunkte `unverletzt`-Rand); Knöpfe „Schaden“/„Heilung“ und Zähler
  44 Pixel hoch; keine Linie mehr unter Kartentiteln.

## Stand 23 (11.11.2026): Wesen-Baukasten – beschwörbare Wesen und Kreaturen

Entscheidung 11.11.2026: neue Zeile „Begleiter: Wesen-Baukasten“ in FUNDAMENT.md (Regelquellen), vom Projektinhaber freigegeben.

- **Regelmodul `regelwerk/wesenBaukasten.ts`** für beide Baukästen, alles aus den Paketen: Grundwerte der Basis bzw. des
  Korpus; Stufe des Merkmals Beschwörbares Wesen = `beschwoerbares_wesen_stufe` + `stufe_bonus` (Die Magie S. 193:
  „zusammengezählt“); Ressource Kreatur = `ressource_kreatur` + `kosten_punkte` (Bestienmeister S. 50). Module mit Kostentext
  ohne Zahl („speziell“) werden genannt, nicht eingerechnet; Rollen der Kreaturen ohne Kostenangabe kosten nichts (Auslegung von
  „Basis und Rolle“). Mehrfachwahl aus `mehrfach`, Voraussetzungen aus `voraussetzungen` (Bedingungen mit Träger „wesen“ über
  `regelwerk/bedingungen.ts`), Dienste aus `moegliche_dienste`, höchste Schwelle/Zaubergrad und Zahl der Dienste aus
  `strukturiert` der Regel „Schritt 5: Feinschliff“ (Die Magie S. 196).
- **Werte** über `regelwerk/modifikationen.ts`; neu dort: „Waffenmerkmal X entfällt“ und „Initiative“ als Kürzel für INI.
  Wahlen (beliebiges Attribut, freie Meisterschaft, Fertigkeit auf 6 oder +3, freie Fertigkeitspunkte) sind bedienbar: Die
  Auswertung `wahlenAnwenden()` und die Ansicht `Feinschliff.tsx` teilen sich Golem und Wesen-Baukasten (aus `golem.ts` bzw.
  `GolemAbschnitt.tsx` herausgelöst).
- **Oberfläche** (`components/begleiter/WesenBaukasten.tsx`): „Eigenes Wesen bauen“ im Abschnitt „Beschworene Wesen“ (Korpus
  Klein/Mittel/Groß), „Eigene Kreatur bauen“ im Abschnitt „Tiere“ (Basis Agil/Robust/Schnell/Stark). Bausteine je Gruppe,
  Aufschlüsselung der Stufe, Dienste mit Basisdienst, Feinschliff. Mehrfachwahl und Voraussetzungen sperren
  (`aenderungGesperrt`, mit Hausregeln Warnung). Gebaute Kreaturen haben Abrichtungen, Potenzial, Lebenspunkte und Würfeln wie
  andere Tiere. Felder `dienste`, `basisdienst` am Begleiter (Speichern, Laden, Import).
- **Korrektur:** Die Liste der beschwörbaren Wesen zeigte die drei Korpusse des Baukastens als fertige Wesen (65 statt 62).
- Tests: `wesenBaukasten.test.tsx` (5). Alle Tests grün mit allen Büchern außer dem bekannten Relikte-Test (ältere Grimoires in
  dieser Umgebung).
- Offen (Datenseite): Regeln zum Zusammenführen doppelter Merkmale (Die Magie S. 196) und Verbesserte Angriffe (S. 196–197)
  stehen nur als Text im Paket; Zahl der Dienste ist Text („halbe Stufe“), keine Zahl.

## Stand 24 (11.11.2026): Erweiterungsbände heißen Grimoires (.grim)

Entscheidung des Projektinhabers 11.11.2026: Die nachladbaren Erweiterungsbände heißen im Editor **Grimoires** (das Grimoire,
die Grimoires), Dateiendung `.grim`. Das Grundregelwerk ist kein Grimoire; es bleibt eingebaut (`public/regelpakete/grw.srp.json`).

- **Begriffe** in Oberfläche, Meldungen, Kommentaren, FUNDAMENT.md (Grundsatz 1 nennt den Begriff), README und `manifest.json`:
  „Buchpaket(e)“ und „Bücher“ im Sinn der nachladbaren Pakete → „Grimoire(s)“. „Buch“ für das gedruckte Werk („laut Buch“,
  „Buch S. 196“) bleibt.
- **Code:** `grimoireLesen` (vorher `buchpaketLesen`), `grimoireModule`, `grimoireAusruestung`, `grwMitGrimoireAenderungen`;
  im Regelwerk-Kontext `grimoires` statt `buecher`.
- **Dateien:** Die Dateiauswahl in Einstellungen → Regelpakete nimmt `.grim`; ältere Exporte mit `.srp.json` werden weiter
  gelesen. Der Dateiinhalt ist unverändert (`format: splittermond-regelpaket`). Der interne Speichername im Browser (IndexedDB)
  bleibt, damit bereits gespeicherte Grimoires erhalten bleiben.
- **Tests:** Ordner der Grimoires über `FOKUS_GRIMOIRES` (`FOKUS_BUECHER` gilt weiter); `<id>.grim`, sonst `<id>.srp.json`
  (`hilfen.ts`: `GRIMOIRE_ORDNER`, `grimoireDatei`, `istGrimoireDatei`). Mit `.grim`-Kopien aller Bücher geprüft.
- **Erledigt in Stand 25:** Der Export der Datenseite schreibt `.grim`; die Übergangsregeln sind entfernt.

## Stand 25 (11.11.2026): Datenseite schreibt Grimoires, Übergang beendet

- **Datenseite (`Werkzeuge`, auf der Platte des Projektinhabers, nicht im Repo):** `regelpakete/editor_export.py` schreibt je
  Erweiterungsband `Regelpakete/editor/grimoires/<id>.grim` (vorher `editor/buecher/<id>.srp.json`), Inhalt unverändert.
  Beschreibung und Lade-Algorithmus im Editor-Manifest sprechen von Grimoires, gleich dem Stand in `public/regelpakete/manifest.json`.
  Liegen im alten Ordner `editor/buecher/` noch `.srp.json`-Dateien, meldet der Export das (löscht nichts).
  `LIESMICH.md` in `Werkzeuge`, `Werkzeuge/regelpakete` und `Regelpakete/editor` nachgezogen. Die zwölf Grimoires liegen bereits
  als `.grim` in `Regelpakete/editor/grimoires/` (Kopien des Exports vom 10.11.2026). Das Grundregelwerk bleibt `grw.srp.json`;
  auch die internen Pakete `Regelpakete/pakete/<id>.srp.json` (Regelbrowser, Prüfsuite) behalten ihre Endung.
- **Editor:** Dateiauswahl nimmt nur noch `.grim`; der Hinweis auf `.srp.json` ist weg. Tests lesen nur `<id>.grim` aus
  `FOKUS_GRIMOIRES` (`FOKUS_BUECHER` und die `.srp.json`-Ausweichregel entfallen). Bereits im Browser gespeicherte Grimoires
  bleiben erhalten (IndexedDB-Speicher unverändert).
- **Geprüft:** alle Tests mit `FOKUS_GRIMOIRES` auf die neuen `.grim`-Dateien grün (370 bestanden), auch der bisher mit älteren
  Paketen fehlschlagende Relikte-Test.

## Stand 23 (12.11.2026): Oberfläche fertig umgestellt, Steigerungsregeln aus dem Paket, Zustände nach Regelwerk

- **Geprüft im Browser** mit einem zaubernden Beispielcharakter: Zauberdialog, Schadens-, Heil-, Angriffs- und
  Profildialog, Relikt-Werkstatt, alle Reiter, Spielen und Kampf in Handybreite. Zauberdialog: „Würfeln!“ ist die
  goldene Hauptaktion.
- **Charakter, Inventar, Begleiter, Erschaffung** haben Karten und Titel wie im Mockup (Fläche, 20 Pixel Innenrand,
  Titel 17 Pixel, keine Linie unter Kartentiteln). Anordnung unverändert.
- **Alle Dialoge** liegen auf den neuen Bausteinen `Dialoghintergrund` und `Dialogfenster` (19 Dialoge in 16 Dateien);
  Fläche, Rahmen, Rundung, Höhe und Schatten sind nur noch dort festgelegt. Eine Prüfung verhindert eigene Dialograhmen.
- **Kosten in Erfahrungspunkten und Heldengrade** kommen aus den Kernregeln des Grundregelwerk-Pakets
  (`regelwerk/steigerungsregeln.ts`): Attribute, Fertigkeitspunkte, Stärken, Ressourcen, Sprachen, Zauber,
  Meisterschaften, Schwellen und Grenzen der Heldengrade, Fertigkeitspunkte je Zaubergrad. Die eingebauten Zahlen
  bleiben als Rückfall ohne Paket; ein Test hält sie mit dem Paket gleich. Verstreute Formeln in den Handlern entfernt.
- **Zustände nach Regelwerk korrigiert** (GRW S. 168–169, Texte aus dem Paket). Vorher zog der Editor Abzüge ab, die
  es nicht gibt: Benommen (verlangsamt nur um 1 Tick je Stufe), Angsterfüllt (nur Sicherheitswürfe), Panisch, Lahm,
  Siechtum – jetzt ohne Probenabzug. Erschöpft gilt nur für Kampf- und allgemeine Fertigkeiten, nicht für Magieschulen;
  Glaubenskrise nur für Magieschulen; Geblendet höchstens bis Stufe 4; Verwundet zählt beim Wundabzug als eine
  Wundstufe schwerer je Stufe (statt pauschal −1). Die Beschreibung eines Zustands kommt aus dem Paket.
- Offen: Die Abzüge der Zustände stehen weiter im Code (`utils/conditionModifiers.ts`), bis sie im Paket strukturiert
  vorliegen – das braucht die Datenseite auf D:. Nicht umgesetzt: Wirkung von Zuständen auf abgeleitete Werte (Erschöpft:
  GSW −1, INI +1 je Stufe; Ringend: VTD −3, GSW 0; Lahm: halbe GSW). „Verwirrt“ ist kein Zustand des Grundregelwerks;
  sein Wert ist unverändert.
- **Liegend** ist eine Kampfposition (GRW S. 170), kein Eintrag der Zustandsliste: −6 auf eigene Angriffe (aus der
  Tabelle der Kampfpositionen im Paket), kein Abzug auf andere Proben. Vorher −2 auf alles. Begleiter-Regeln und die Listen in `src/data` stehen weiter im Code.
- **Zustandsauswahl aus den Paketen** (`regelwerk/zustaende.ts`): Wählbar sind die Einträge vom Typ `zustand` aus dem
  Grundregelwerk und aus geladenen Büchern, mit Stufe laut Paket. Damit ist „Krank“ wählbar (fehlte), und die drei
  Zustände aus „Hinter dem Schleier“ erscheinen, sobald das Buch geladen ist. „Verwirrt“ ist entfernt (kein Zustand in
  Splittermond). „Liegend“ bleibt als Kampfposition in der Auswahl.
- Offen bei den Zuständen: Schwermut, Verorkt und Verstoßen stehen in keinem Paket. Die Abzüge der Zustände aus den
  Büchern (Erschaudert, Übergangsschock) rechnet der Editor nicht – sie müssten im Paket strukturiert vorliegen;
  Zahlen aus Erweiterungen gehören nicht in den Code.

## Stand 26 (12.11.2026): Begleiter-Regeln aus den Paketen, Relikte Stufe 3, Knöpfe und Zauberfarbe, Buch-Zauber gesichtet

- **Begleiter-Regeln nur noch aus den Paketen** (Grundsatz 2 und 3). Gefolge, erhobene Untote und Golems lesen ihre
  Regelwerte aus `daten.strukturiert` (Ressource Gefolge im GRW; Regeltexte „Werte und Steigerung von Untoten“ und
  „Golems – Weitere Regelelemente“ in Die Magie), aus `daten.wertesaetze` an den Erhebungszaubern (Kreatur-IDs oder
  Fundstelle, EP je Verstärkung) und aus `daten.baustein_werte` an den Schwachpunkten. Steigerungskosten,
  Meisterschaftsschwellen, Grenzen der Heldengrade und freie Zauber kommen aus den Kernregeln des GRW. Im Code stehen
  keine Namen, Fundstellen oder Zahlen aus Die Magie mehr. Ohne den Band zeigen die Abschnitte, dass die Regeln fehlen.
- **Werte für Ghul, Skelett, Wandelnder Leichnam** (GRW S. 272, 279, 282) im GRW-Paket. Mumie und Seuchenbringer
  stehen in „Bestien & Ungeheuer“, das es nicht als Paket gibt; der Editor nennt dort die Fundstelle.
- **Relikte, Stufe 3:** Chronik des Relikts (legendäre Tat mit Beschreibung, neuer Heldengrad, Abenteuerbelohnung;
  Regeln aus Mondstahlklingen), beseelte Gegenstände (Domäne, Kräfte I/II/III+ mit Questen, Gebote, ruhende Kräfte
  nach Verstoß; Regeln aus Die Götter), Schwerpunkt-Bonus eines Relikts zum Anklicken bei passenden Proben.
- **Fundament:** Knöpfe der Dialoge und Karten mindestens 44 Pixel hoch, Zauberwirkungen einheitlich in der
  Magie-Farbe. Mit den Dialog-Bausteinen der parallelen Sitzung zusammengeführt.
- **Spielwerte der Buch-Zauber:** alle 32 automatisch abgeleiteten Zauber einzeln gegen den Zaubertext gesichtet,
  Korrekturen in `zauber_spielwerte.json` (Datenseite). Grimoires neu hochladen.
- Datenseite: `Werkzeuge/regelpakete/begleiter_regeln.json` + `.py` (prüft jede Zahl gegen den Text der Belege),
  `Werkzeuge/grw/ergaenzung9.py` (drei Untote), `relikt_bausteine.json` mit `strukturiert` für Wachsen und Beseelung.
  Prüfsuite ohne neue Befunde. Am Abend mit dem Grimoire-Stand der Werkzeuge zusammengeführt, neu gebaut und auf D:
  geliefert (Werkzeuge, Regelpakete mit Grimoires, Prüfsuite, GRW-Datenbank).
  Die parallele Sitzung hat danach die Zustände (`zustaende.py`) dazugeliefert und auf D: neu gebaut; Werkzeuge,
  Pakete und Grimoires auf D: enthalten beide Lieferungen, das GRW-Paket auf D: ist gleich dem im Editor.
- Tests der Relikte laden Bücher jetzt über die Grimoire-Hilfen (`FOKUS_GRIMOIRES`).
- **Zustände aus den Paketen statt aus dem Code (Korrektur, 12.11.2026):** Die Zustände des Grundregelwerks kommen
  aus dem GRW-Paket, alle anderen ausschließlich aus den Grimoires. Die Zustände aus anderen Bänden und ihre Zahlen
  sind wieder aus dem Code entfernt; `src/data/zustaende.ts` enthält nur noch den Rückfall für die 17 Zustände des
  Grundregelwerks. Stufe (`hat_stufe`), Abzüge (`daten.zustandswirkung`) und Quelle stehen im Paketeintrag.
- **Quelle beim Überfahren mit der Maus:** Zustandsmarken, Auswahllisten und Schnellwahl zeigen „Quelle: GRW S. 168“
  bzw. Buchkürzel und Seite; „Liegend“: „GRW S. 170 (Kampfposition)“.
- **GRW-Paket:** `daten.zustandswirkung` an Erschöpft, Geblendet, Glaubenskrise, Lahm, Ringend, Verwundet ergänzt
  (Zahlen gegen den Beschreibungstext geprüft), Prüfsumme im Manifest angepasst.
- **Datenseite (am 12.11.2026 abends auf D: geliefert, Pakete und Grimoires dort aktualisiert):** neues Modul `Werkzeuge/regelpakete/zustaende.py` mit
  Tabelle `zustaende.json` (nur IDs, Seiten, Zahlen, Kennwörter), Aufruf in `export.py` nach `zauber_spielwerte.py`,
  Schema in `write.py`. Ergänzt Schwermut („Jenseits der Grenzen“ S. 51, aus der Tabelle „Wandel der Umwelt“) und
  Verstoßen („Die Götter“ S. 147, mit Stufe; ein Viertel des Fokus je Stufe dauerhaft kanalisiert) als Einträge in den
  Grimoires und schreibt `zustandswirkung` für GRW-, Schleier-, Jenseits- und Götter-Zustände. Prüfsuite: 0 neue
  Befunde. Nach dem Bauen auf D: Grimoires neu hochladen.
- **Zustände wirken auf alle Werte** (`regelwerk/zustandswerte.ts`, Zahlen aus `daten.zustandswirkung.werte`):
  Geschwindigkeit, Initiative, Verteidigung, Geistiger und Körperlicher Widerstand, Schadensreduktion und Fokus –
  in „Spielen“, „Kampf & Magie“ (VTD), im Zauberdialog (verfügbarer Fokus) und bei Begleitern (Hinweiszeile, Fokus).
  Reihenfolge: Zu- und Abschläge, dann Faktor (seit Stand 106 kaufmännisch gerundet, GRW S. 11), dann gesetzter Wert. Erschöpft: GSW −1, INI +1 je Stufe;
  Ringend: VTD −3, GSW 0; Lahm: halbe GSW; Schwermut: GW −2; Erschaudert: GW −Stufe; Übergangsschock: VTD und GW
  −Stufe; Verstoßen: ein Viertel des Fokus je Stufe dauerhaft kanalisiert. Bewusstlos und Schlafend gelten als liegend
  (`gilt_als`): Hinweis „Nahkampf gegen den Charakter +6, Fernkampf −6“. Entfernt, weil nicht im Regelwerk: VTD 0 bei
  Bewusstlos, VTD −2 bei Liegend.
- **Geblendet** gilt laut GRW nur für Handlungen, bei denen die Sicht zählt: bei Angriffen und Zaubern gesetzt, bei
  Fertigkeitsproben abwählbar und nicht vorausgewählt.
- Offen: Verorkt („Ungebrochen“ S. 123) – das Buch ist nicht im Bestand. Begleiter: Die Wertetabellen der Abschnitte
  zeigen die Grundwerte; die Änderung durch Zustände steht darunter als Hinweiszeile. Hinweis: „Verstoßen“ war bisher ausgeschlossen (Verstoßene/Gefallene
  aus „Die Götter“); aufgenommen ist nur der Zustand, nicht das übrige Kapitel.
- **Gesamtprüfung nach den parallelen Sitzungen (12.11.2026, spät):** Aus den aktuellen Werkzeugen und Datenbanken
  auf D: neu gebaut. Ergebnis: Alle Einträge in Paketen und Grimoires sind inhaltlich gleich mit D:. Prüfsuite
  0 neue Befunde, Praxistest 109 von 109, Wirkungsprüfung ohne Hinweise. Der Handpatch der Zustände-Lieferung hatte aber Metadaten
  nicht nachgezogen: Eintragszahl in `ladeinfo` der Grimoires „goetter“ und „jenseits“ (Editor meldete beim
  Hochladen „Anzahl ≠ manifest“), Bytezahlen in den Manifesten, zwei IDs im ID-Register, `zustandswirkung` im
  Schema, Regelbrowser und LIESMICH. Die neu gebauten Dateien liegen jetzt auf D:. Im Editor die Bytezahl des
  GRW-Pakets im Manifest korrigiert. Tests: 393 grün mit allen 12 Grimoires, 368 ohne Bücher; Build läuft.

## Stand 27 (12.11.2026): Zustände bei Begleitern eingerechnet, Kennzahlenprüfung, Volltest, GRW-Listen aus dem Paket

- **Begleiter:** Der Wertekasten von Tieren, Gefolge, Untoten, Golems und Wesen rechnet die Zustände ein (GSW, VTD, SR,
  KW, GW, Initiative der Waffen; `regelwerk/zustandswerte.ts`, `textMitZustaenden`). Der Grundwert steht in Klammern
  daneben, die Erklärung beim Überfahren mit der Maus; die Zeile unter den Zuständen heißt jetzt „In die Werte eingerechnet“.
- **Kennzahlen:** Neuer Test `konsistenz.test.ts` (Prüfsumme, Bytezahl, Eintragszahl im Manifest; mit FOKUS_GRIMOIRES
  auch `ladeinfo.original` und Statistik der Grimoires). Gegenstück in der Prüfsuite (`pruefungen.py`, Prüfung `konsistenz`).
  Beide fangen den Fehler vom Abend („Anzahl ≠ manifest“) ab.
- **Volltest wieder scharf:** `Pruefsuite/editor_referenz.py` erzeugt die Vergleichsdatei `editor_referenz_voll.json`
  (liegt auf D:, nicht im Repo). Aufruf siehe `vollabgleich.test.ts`; 5 von 5 grün.
- **GRW-Listen aus dem Paket** (`regelwerk/grwListen.ts`): Zauber, Meisterschaften (Schwellenwerte aus „Meisterschaften
  erhalten“), Stärken, Schwächen, Ressourcen (mit Stufenübersicht), Sprachen, Mondzeichen, Fertigkeiten mit Attributen,
  Rassen, Stärkenpunkte der Erschaffung, Attribute, Gesundheitsstufen, kostenlose Stärke der Kultur. Ausrüstung des
  GRW aus dem Paket (`ausruestung.ts`, `grwAusruestung`; 177 statt 142 Einträge – dazu Kleidung, Gifte, Material,
  Verbesserungen; Beschreibungen mit Attributen, Mindestattributen, Härte). Alte Ausrüstungs-IDs („waffen|…“) bei Relikten
  werden weiter gefunden (`findeAusruestung`). `src/data` und die Listen in `rules.ts` sind nur noch Rückfall ohne Paket;
  `grwListen.test.ts` und `ausruestung.test.ts` halten sie gleich.
- **Korrekturen am Rückfall nach dem Paket:** Wie oft Stärken wählbar sind (Datenseite: `daten.mehrfach_waehlbar`):
  Erhöhter Fokuspool beliebig oft, Hoher GW/KW einmal pro Heldengrad (höchstens 4), Erwählter der [Wesen] und Kulturkunde
  je Typus bzw. Kultur (vorher pauschal 5). Sprachen: S. 315, Familien wie im Buch, „Sprache der Orks“ statt „Ork-Sprache“,
  „Gesamt-Gnomisch“ entfernt (nicht im GRW). Gesundheitsstufe 1 heißt „Unverletzt“ wie im GRW.
- **Beispielcharaktere:** Beim Laden einer Vorlage schreibt der Editor die IDs aus dem Paket mit; `vorlagen.test.ts` prüft,
  dass jeder Name eine ID hat.
- **Datenseite (auf D: geliefert):** `Werkzeuge/regelpakete/staerken_mehrfach.py` + `.json`, Schema in `write.py`;
  GRW-Paket und Manifeste neu gebaut; Prüfsuite 0 neue Befunde.
- Tests: 417 grün mit allen 12 Grimoires und Volltest, 386 ohne Bücher; Build läuft.
- Offen: Würfelmechanik, Fokuskosten, Kampfmanöver nach Namen, einzelne Stärken nach Namen (characterCalculations,
  RestSection), Heimatregionen (stehen nicht im GRW-Paket) – siehe FUNDAMENT.md, Altlasten.

## Stand 28 (21.11.2026): Pausen, Ruhewirkungen, Wundabzüge, Rüstung/Schild und Heimatregionen aus dem Paket

- **Keine Stärken und Meisterschaften mehr nach Namen** in `characterCalculations.ts` und `RestSection.tsx`
  (Regelnamen im Code 53 → 39). Neues Modul `regelwerk/spielwirkungen.ts`:
  - `ruheregeln`: Ruhephase (Konstitution × 2 LP, Willenskraft × 2 Fokus, mindestens 1, 6 Stunden) und Verschnaufpause
    (30 Minuten) aus `daten.ruheregeln` der Kernregel „Heilung“; Fundstelle „GRW S. 173–174“ statt fest eingetragener S. 160.
  - `ruhewirkungen`: `daten.ruhewirkung` (z. B. Erhöhte Lebensregeneration ×3, Schnell wieder auf den Beinen +1,
    Dickschädel 15 Minuten); bedingte Wirkungen (Eins mit der Natur) erscheinen als „nicht eingerechnet“; Beleg beim Überfahren.
  - `wundabzugMinderung`: Wirkungen „Wundabzug gesenkt“ (Schmerzresistenz, Schmerzwiderstand I/II).
  - `ausruestungsMinderung`: Behinderung und Tick-Zuschlag getrennt für Rüstung und Schild (`gilt_fuer`); Rüstungsträger II
    und Starker Schildarm II senken jetzt auch den Tick-Zuschlag (vorher gar nicht berücksichtigt).
- **Schadensreduktion aus Stärken** über `abgeleitete_werte_modifikatoren` (Natürlicher Rüstungsschutz +1); `KatalogWerte.SR`.
- **LP/FO/SP aus Stärken** nur noch aus dem Paket; ohne Paket gibt es keine Boni nach Namen mehr.
- **Heimatregionen** = Kulturkunde der Kultur-Module (`grwHeimatregionen`, GRW: die zwölf Kulturen); ein früher gewählter
  Name bleibt in der Auswahl stehen. Die kostenlose Stärke der Kultur heißt überall wie im Paket (`gratisStaerkeDerKultur`).
- **Regelkorrekturen:**
  - GSW-Abzug durch Behinderung kaufmännisch gerundet (GRW S. 11: „wird stets kaufmännisch gerundet“), auch im Rückfall;
    Behinderung 1 kostet also 1 GSW, Behinderung 3 kostet 2. Tests entsprechend korrigiert.
  - „Segen der Mondkraft“ halbiert die Pausendauer nicht mehr automatisch, sondern nur beim Einsatz der Gabe für einen
    Splitterpunkt (GRW S. 81, 83); der Rast-Dialog zeigt das als Hinweis.
  - Die Schwäche „Dahinsiechen“ gibt es nicht (Dahinsiechen ist ein Zauber in „Die Magie“); die Sonderbehandlung ist entfallen.
- **Datenseite (auf D:):** `spielwirkungen.py` + `.json`, `abgeleitet.py` (SR), Schema in `write.py`, `lader.py` der Prüfsuite;
  GRW- und Magie-Paket sowie Grimoire „magie“ neu gebaut. Prüfsuite 0 neue Befunde, Praxistest 109/109.
- Tests: 422 grün mit allen 12 Grimoires und Volltest, 391 ohne Bücher; Build läuft.

## Stand 29 (21.11.2026): Kampfmanöver aus dem Paket

- **Bestandsaufnahme** der 23 Manöver und 5 freien Manöver in `combatRules.ts` gegen GRW S. 95–100 und 160–161:
  - **Erfunden (entfernt):** freie Manöver „Gezielter Schlag/Schuss“ (Rüstung umgehen), „Defensiver Angriff“, „Finte“,
    „Zu Boden werfen/Umreißen“ für 2 EG. Die „Liste der freien Manöver“ (S. 161, geprüft an den Rohzeilen der PDF-Seite 162)
    kennt nur Wuchtangriff, Betäubungsschlag und Störender Angriff. „Scharfschütze“ ist kein Manöver (S. 99).
  - **Falsch:** Wuchtangriff +2 statt +1 Schaden je EG (+2 nur mit dem Merkmal Wuchtig, S. 186; Beispiel S. 161:
    1 EG macht aus 1W6+4 dann 1W6+5), Wuchtangriff war für Schusswaffen gesperrt (S. 162: freie Manöver gelten auch im
    Fernkampf); Schmetterschlag Verwundet 1 statt Benommen 1 für 30 Ticks; Sehnenschneider Lahm 60 Ticks statt Lahm;
    Umklammern ohne KW und ohne halben Schaden.
  - **Fehlte:** Wirkung von Knochenbrecher (Verwundet 1), Schmerzhafter Hieb (Lahm 60 Ticks), Ausfall (Ziel −3 Ticks),
    Verwirrung (gegen GW, halber Schaden), Vorstürmen (+halbe GSW, höchstens 8), Würgegriff (+STÄ), Meisterschuss und
    Meisterwurf (+INT), Harter Wurf (+halbe STÄ), Entwaffnen und Schildbrecher (kein Schaden), Rundumschlag (halber
    Schaden, 2 weitere Ziele), Umreißen als Meisterschaft (KW, halber Schaden); die Kosten von 1 EG je angesagtem Manöver
    und der Streiftreffer (S. 161).
- **Datenseite (auf D:):** `Werkzeuge/regelpakete/manoever.py` + `.json`: `manoever_regeln` (freie Manöver, EG-Kosten,
  Streiftreffer), `manoeverwirkung` an allen 29 Manöver-Meisterschaften, `wuchtangriff_je_eg` am Merkmal Wuchtig; jede Zahl
  gegen einen Belegsatz geprüft. Prüfsuite 0 neue Befunde, Praxistest 109/109.
- **Editor:** `combatRules.ts` ohne Namenslisten (`KNOWN_MASTERY_MANEUVERS` entfernt); `getAvailableCombatManeuvers`
  liest die gelernten Manöver-Meisterschaften aus dem Katalog (auch aus Grimoires; ohne `manoeverwirkung` aus den Wirkungen
  „beim Manöver“). Eine Meisterschaft gilt nur in ihrer Fertigkeit. Angriffsdialog: Manöverkarten mit EG-Kosten, Fundstelle
  und Belegsätzen beim Überfahren; Zielwert-Beschriftung nach Widerstand (VTD/KW/GW); Voraussetzungen (Zielen, ringend,
  Größenklasse); Erfolgsgrade für Wuchtangriff (mit Merkmal der Waffe), Störenden Angriff, Betäubungsschlag (nur Nahkampf)
  und weitere EG des Manövers; Streiftreffer-Hinweis und Schadensabzug; halber Schaden kaufmännisch gerundet.
  Zusatzschaden aus STÄ, INT und GSW des Angreifers (`angreiferWerte`).
- Regelnamen im Code 39 → 16. Tests: 426 grün mit allen 12 Grimoires und Volltest, 395 ohne Bücher; Build läuft.
- Offen: Situationsknöpfe im Angriffsdialog („Gegner liegt +2“, „Vorteil +1“, „Deckung +2 VTD“) stehen noch als Zahlen im
  Code und weichen teils von der Tabelle Kampfpositionen (S. 170) ab; nur ein Manöver je Angriff wählbar (das GRW erlaubt
  mehrere); Würfelmechanik und Erfolgsgrad-Bezeichnungen (`calculateAttackEG`) noch im Code.

## Stand 30 (21.11.2026): Begleiter-Tab neu – Blatt wie „Kampf & Magie“, Erstellen im Assistenten

- **Blatt je Begleiter** (`components/begleiter/BegleiterBlatt.tsx`), aufgebaut wie „Kampf & Magie“: Kopf mit Name, Art,
  Kurzangaben, „Bearbeiten“ und „Entfernen“ (mit Rückfrage); darunter „Lebenspunkte & Fokus“ (LP-Kästchen, Fokus,
  Zustände, Pausen) neben „Werte“ (abgeleitete Werte und Attribute als Kacheln, Zustände eingerechnet); dann links
  „Angriffe“ (Waffenkarten mit Kacheln und Knöpfen Angriff/Schaden) und „Fertigkeiten“ (Würfelknöpfe), rechts „Zauber“
  (Wirken), „Fähigkeiten“ (Typus, Merkmale, Meisterschaften, Abrichtungen, Instruktionen, Dienste … je Art) und Notiz.
  Eine Leiste im Kopf des Tabs wählt den Begleiter; dort auch Ressourcen und übergreifende Hinweise.
- **Erstellen nur im Assistenten** (`components/begleiter/assistent/`): Knopf „Begleiter erstellen“ öffnet einen Dialog,
  ein Schritt nach dem anderen mit Schrittleiste. Zuerst die Art (Tier, Gefolgsmann, Beschworenes Wesen, Erhobener
  Untoter, Golem; ohne passendes Grimoire gesperrt mit Hinweis), dann die Schritte der Art:
  Tier: Tier wählen (Katalog oder eigene Kreatur) · Grundangaben · Module · Abrichtungen · Übersicht;
  Gefolgsmann: Rasse und Kultur · Grundangaben · Fertigkeiten · Waffen · Meisterschaften und Zauber · Übersicht;
  Wesen: Wesen wählen · Name (und Dienste) · Module, Rollen und Dienste · Übersicht;
  Untoter: Zauber und Wertesatz · Verstärkung und Abnormität · Steigerung · Freie Meisterschaften · Übersicht;
  Golem: Korpus · Material und Animierung · Fähigkeiten und Rollen · Applikationen und Schwachpunkte ·
  Instruktionen und Verfügungen · Sonderausstattung und Feinschliff · Übersicht.
  Geändert wird ein Entwurf; erst „Erstellen“ bzw. „Übernehmen“ schreibt ihn in den Charakter. „Bearbeiten“ öffnet
  denselben Assistenten ohne Art und Grundlage (Lebenspunkte, Zustände und Notiz bleiben). Sperren wie bisher
  (`aenderungGesperrt`, `regelverstoss`; mit Hausregeln Warnung).
- Gemeinsame Teile: `besitzer.ts` (Ressourcen, Meisterschaften, Zauber des Abenteurers), `ansicht.ts` (einheitliche Sicht
  auf alle Arten für Blatt und Übersicht). Die alten Abschnitte (`Tier-/Gefolge-/Wesen-/Untot-/GolemAbschnitt.tsx`)
  sind entfernt; ihre Bedienelemente stecken unverändert in den Schritten. Der Text mit festen EP-Kosten beim
  Untoten ist entfallen (Zahlen nur aus dem Paket).
- Tests: Oberflächentests auf den Assistenten umgestellt (Hilfen `begleiterErstellen`, `weiter`, `abschliessen`,
  `blattWaehlen` in `__tests__/hilfen.ts`); 417 Tests grün mit den Grimoires vom 12.11. auf D:, Build läuft.

## Stand 31 (21.11.2026): Lage beim Angriff, mehrere Manöver, Proben und Zauber-EG aus dem Paket

- **Lage beim Angriff** (`regelwerk/kampflage.ts`, Datenseite `Werkzeuge/regelpakete/kampfsituationen.py` + `.json`): die
  erfundenen Knöpfe „Gegner liegt +2“, „Vorteil +1“, „Ziel in Deckung +2 VTD“ sind entfernt. Neu im Angriffsdialog, alle
  Zahlen aus dem GRW-Paket: eigene Position und Position des Ziels nach der Tabelle Kampfpositionen (S. 170, mit eigener
  Zeile für Armbrüste), Taktische Vorteile (+3 je Vorteil), Überzahl (+1 je Kämpfer, höchstens +3, nur Nahkampf), Lücke
  suchen bzw. Zielen (+1 je 2 Ticks, höchstens +3), im Fernkampf Deckung (leicht 1, schwer 2 zusätzliche EG, sonst „trifft
  die Deckung“) und Kampfgetümmel (−6; entfällt mit Scharfschütze, `ignoriert_situation`). Hinweis, wenn ein Manöver Zielen
  voraussetzt und keine Ticks eingetragen sind.
- **Mehrere Meisterschafts-Manöver je Angriff** (GRW S. 161; `manoever_regeln.kombination` mit Belegsätzen):
  nur gegen denselben Widerstand, jedes einmal, EG-Kosten addiert, Zusatzschaden und Zustände gesammelt, Schadens-
  einschränkung (halb/kein Schaden) für den ganzen Angriff, Streiftreffer −2 je angesagtem Manöver, weitere EG je Manöver.
  `kombiniereManoever` und `manoeverHinzufuegbar` in `combatRules.ts`; gesperrte Karten nennen den Grund.
- **Proben** (`regelwerk/proben.ts`): Würfelanzahl je Wurfart, Patzer- und Triumphgrenzen, EG je 3 Punkte und die
  Einstufungen aus den Kernregeln (S. 16–18). Korrigiert: Triumph gibt +3 EG und nur, wenn die Probe rechnerisch gelingt
  (vorher +1 und automatisch gelungen); Patzer EG −3, höchstens −1. Gilt für Proben, Angriffe und Zauber.
- **Zauber-EG** (`regelwerk/zauberEg.ts`): EG je Option, Höchstzahl, Mindestwerte und die Grunddauer des Auslösens (3 Ticks,
  neu als `strukturiert.ausloesezeit_ticks`, Beleg S. 194) aus dem Paket; die erfundene Liste `STANDARD_SPELL_ENHANCEMENTS`
  („+2 FO“) ist entfernt.
- **Potenzial von Tieren** (Bestienmeister S. 15) stand mit Zahlen im Code; jetzt `strukturiert.potenzial` im Grimoire
  (`begleiter_regeln.json`, Tabellenzellen gelten als Beleg). Ohne Bestienmeister kein Potenzial und keine Qualitätsauswahl.
- **Regelnamen im Code 16 → 0** (Voraussetzungsprüfung ohne Namenssonderfälle, das Paket hat alle formal; Lichtschaden vor
  Blitzschaden erkannt). Altlasten-Tabelle: Würfelmechanik, Fokuskosten und Regelnamen gestrichen.
- Tests: 437 grün mit allen Grimoires und Volltest, 406 ohne Bücher; Prüfsuite 0 neue Befunde, Praxistest 109/109; Build läuft.

## Stand 32 (21.11.2026): Begleiter-Werte – Abrichtungen, Vertraute, doppelte Merkmale, Verbesserte Angriffe

- **Abrichtungen mit Zahlen** (Bestienmeister S. 16–23; Datenseite `Werkzeuge/regelpakete/begleiter_werte.py` + `.json`,
  jeder Wert mit Belegsatz): 14 Abrichtungen tragen `daten.modifikationen` (z. B. Angreifer, Kämpfer, Gefestigt, Renner,
  Reittier I/II) und `daten.wahlen` (Merkmal-Option, Meisterschaft mit Schwelle oder nach Kampfabrichter, Fertigkeit +N).
  `regelwerk/abrichtungsWerte.ts` rechnet sie in Werte, Angriffe und Fertigkeiten des Tieres ein; der Assistent fragt die
  Wahlen im Schritt Abrichtungen ab und zeigt „Werte: …“ je Abrichtung. Neu in der Schreibweise: „Merkmal X N oder +M“.
- **Vertraute**: eigene Karte „Vertrauter“ im Assistenten (gesperrt ohne Stärke Tiervertrauter, mit Hausregeln Warnung).
  Auf dem Blatt „Vertrautenmagie“: Meisterschaften mit `daten.vertrautenmagie` (über die formalen Voraussetzungen ab
  Tiervertrauter, dazu Vertrauter des Glaubens I) und Zauber mit Typus „Vertrauter“ (`regelwerk/vertraute.ts`).
  „Die Magie“ hat zu Vertrauten nur Verweise.
- **Doppelte Merkmale** in den Baukästen (Wesen S. 196, Golem S. 207, Kreatur Bestienmeister S. 58):
  `strukturiert.merkmale_zusammenfuehren` – Ersetzungen, Stufen addieren, gegenseitiges Aufheben, LP je „robuster“.
  `merkmaleZusammenfuehren` in `modifikationen.ts`, genutzt von Wesen-Baukasten, Golem und Kreatur.
- **Verbesserte Angriffe** (Die Magie S. 196–197): Punkte aus der Rolle Kämpfer und dem Korpus, Kauf von Wertesets,
  „stumpf“ und Waffen (Kosten aus der Tabelle) im Wesen-Baukasten; Überziehen gibt einen Hinweis.
- **Begleiter-Leiste**: jeder Chip zeigt LP, Fokus, kampfunfähig und Zustände, verletzte Begleiter mit rotem Rand.
- `write.py`: Ohne PDF beim Bau bleibt die volle Prüfsumme aus dem bisherigen Paket erhalten.
- Tests: 439 grün mit allen Grimoires (5 übersprungen), 408 ohne Bücher; Prüfsuite regelpakete 0 Befunde; Build läuft.

## Stand 33 (21.11.2026): Schaden und Heilung aus dem Paket, Härte, Bakebakeku, Schaltflächen aus den Bausteinen

- **Schadensdialog** (`regelwerk/schadenUndHeilung.ts`): Gesundheitsstufen aus den Kernregeln, Schadensminderung durch
  einen Splitterpunkt aus den Splittergaben (−5, GRW S. 81). Die feste Schnellauswahl „Blutend 1–2, Brennend 1–3,
  Benommen 1–2, Vergiftet“ ist entfernt: Die Höchststufen standen in keinem Regeltext, „Vergiftet“ ist kein Zustand.
  Zustände kommen aus der Liste der Pakete, eine Höchststufe nur, wo das Paket sie nennt (Geblendet 4).
- **Heildialog:** „Erste Hilfe“ und „Wundversorgung“ (wählten Blutend automatisch ab, ohne Regelgrundlage im Paket)
  sind durch „Heilkunde“ ersetzt (Auswirkungen aus der Fertigkeit als Hinweis); welche Zustände enden, wählt der
  Spieltisch. „Erholung“ heißt jetzt Verschnaufpause, Dauer und Wirkung aus der Kernregel Heilung.
- **Gefolge, Untote, Golems:** Die Altlasten-Zeile war überholt; alle Regelwerte kommen schon aus `strukturiert`.
  Beide Zeilen sind aus der Altlasten-Tabelle gestrichen, die Regelquellen ergänzt.
- **Härte** als Feld am Gegenstand (`hardness`): aus den Paketen für Waffen, Rüstungen, Schilde und Gegenstände,
  im Inventar angezeigt und bearbeitbar, beim Relikt mit „Härte +1“ hochgerechnet (vorher nur Text). Der Rückfall
  `src/data/equipment.ts` trägt die Härte der 79 GRW-Waffen und -Rüstungen mit.
- **Bestiarium** (Datenseite `Werkzeuge/regelpakete/kreatur_varianten.py` + `.json`): Bakebakeku (Bestienmeister S. 48)
  hatte nur Zuschläge zu Wareishi und keine Waffe; jetzt `werte_berechnet` (Zuschläge, Körper 20 / 2W6+5 / WGS 9 aus der
  Zeilenfolge der PDF-Seite, Merkmale ersetzt, Zauber und Meisterschaften ergänzt). Weitere Lücken gibt es nur bei
  Tieren aus Preislisten, deren Band keinen Wertekasten hat (GRW: Esel, Wach- oder Jagdhund; Mondstahlklingen u. a.
  Pony, Äffchen, Sperberdrache); dafür steht nichts in den Büchern.
- **Schaltflächen aus den Bausteinen:** neu `Wahlknopf` (auswählbare Karte, `aria-pressed`) und `Reiter` (Reiterleiste,
  `role="tab"`). Rund 120 selbst gebaute `<button>` in Hauptnavigation, Spiel-, Kampf-, Inventar-, Erschaffungs- und
  Begleiteransicht sowie allen Dialogen sind umgestellt (mindestens 44 Pixel hoch). Neue Prüfung: selbst gebaute
  `<button>` je Datei stehen als Altlast (`knoepfe`) und dürfen nur weniger werden; übrig sind 6 in `PlaySharedVitals.tsx`
  (LP-, Fokus- und Temp-LP-Kästchen, Zähler).
- **Reste aus AI Studio:** `.aistudio/`, `public/assets/aistudio/` und die leere `src/data/splittermond_grw.sqlite` waren
  schon entfernt (Commit 6954724, `.gitignore` hält sie draußen). Dazu jetzt: `metadata.json` ohne die ungenutzte
  Gemini-Berechtigung (die App ruft keine KI auf), Name und Beschreibung aktuell; README verweist auf `FOKUS-1.2` statt
  `FOCUS_GoogleAIStudio`; die Kopfzeilen in `src/data/*.ts` nennen sie als Rückfall statt einer gelöschten Datenbank.
- Tests: 448 grün mit allen Grimoires (5 übersprungen); Prüfsuite regelpakete 0 Befunde; Build läuft; im Browser geprüft
  (Hauptnavigation, Schaden, Heilung, Einstellungen, Profile, Inventar, Angriff, Begleiter-Assistent).

## Stand 34 (21.11.2026): Textauslese auf der Datenseite, keine eingebauten Regeln mehr, Dialogköpfe

Zusammengeführt mit Stand 33 (Zweig `stand33`): Dort umgestellte Schaltflächen, Schaden/Heilung aus dem Paket, Härte und
Bakebakeku bleiben; die eingebauten Listen in `src/data`, die Stand 33 noch ergänzt hatte, entfallen hier ganz.

- **Textauslese auf der Datenseite** (`Werkzeuge/regelpakete/textauslese.py`, als letzter Inhaltsschritt in `export.py`):
  Modifikationen-Texte der Baukästen und Abrichtungen (`modifikationen_strukturiert` mit Wahlen), Golem-Bausteine
  (`voraussetzung_name`/`_ref`, `mehrfach_aus_text`), Sonderausstattung (`sonderausstattung`), Mehrfachgrenze der
  Abrichtungen (`mehrfach_grenze`), eigene Gesundheitsstufen und Betäubungsimmunität der Merkmale, Golemstufe der
  Animierungszauber, Ressource Kreatur und Stufenmerkmal, „in der gleichen Magieschule“ (`gleiche_fertigkeit`),
  mehrfach wählbare Meisterschaften (`mehrfach_waehlbar`). Selbsttest mit den früheren Editor-Beispielen beim Bau.
  Im Editor entfallen `leseModifikationen`, `leseWahlen`, `mehrfachAusText` und alle Suchmuster mit Wortlaut aus den
  Büchern; neue Fundament-Prüfung „keine Suchmuster, die Regeltext lesen“. `besitzer.ts` erkennt Kreatur, Gefolge,
  Golem, Tiervertrauter und Konstrukteur an der ID.
- **Keine eingebauten Regeln mehr:** Der Editor startet erst mit geladenem Grundregelwerk-Paket (`app/RegelwerkTor.tsx`,
  Ladeanzeige, Fehler mit „Neu laden“). `src/data` enthält nur noch die Beispielcharaktere; die Typen stehen in
  `src/types/regeldaten.ts`. Ohne Paket liefern alle Module leere Listen bzw. neutrale Werte. Die Voraussetzungsprüfung
  arbeitet nur formal über den Katalog (Schwelle 1 aus `schwellenwert`). Tests laufen mit dem GRW-Paket (`src/testSetup.ts`).
- **Korrekturen:** Traglast nach der Optionalregel GRW S. 165 (Stärke × 2 Last, je weiterem Punkt Behinderung +1, neu
  `strukturiert.traglast`; vorher KON + STÄ). Keira (Gnom mit Flink) hat GSW 8, nicht 7. Wunderwirker verlangt Zauberfinger
  in derselben Magieschule.
- **Erschaffung:** `ErschaffungRegelwerk.tsx` liest das Paket über `erschaffungEditor.ts`; der Text der freien Erschaffung
  kommt aus den Kernregeln (`kultur_frei`, `abstammung_frei`).
- **Dialoge:** neuer Baustein `Dialogkopf` (Symbol, Titel, Untertitel, Aktionen, Schließen-Knopf) und `useEscape`; alle
  Dialoge mit eigenem Aufbau nutzen ihn, schließen mit Escape und tragen `role="dialog"`. Prüfung „jeder Dialog hat die
  Titelzeile aus den Bausteinen“. Im Angriffsdialog nur eine goldene Hauptaktion.
- **Altlasten:** Regelnamen, Paketzugriffe, Suchmuster, Farbwerte 0; die Altlasten-Tabelle im FUNDAMENT ist leer.
  Übrig: 6 eigene `<button>` in `PlaySharedVitals.tsx` (aus Stand 33).
- Tests: 456 grün mit allen Grimoires und Volltest, 420 ohne Bücher; Prüfsuite 0 neue Befunde, Praxistest 109/109; Build;
  im Browser geprüft (Ladeanzeige, Angriff, Schaden; Desktop und Handy).

## Stand 35 (22.11.2026): Start ohne Netz, keine Altlasten, nachgerechnet, Typus des Ziels

- **Start:** Das Grundregelwerk wird nach dem Laden im Browser gespeichert (IndexedDB `fokus-grundregelwerk`). Ist der
  Server nicht erreichbar, startet der Editor mit der gespeicherten Fassung; sie wird gegen die Prüfsumme im Manifest
  geprüft. Ein schließbarer Hinweis nennt das Datum der Fassung. Im Browser geprüft mit Unterpfad-Build (`--base=/fokus/`,
  wie beim Hosting unter einem Pfad): Start mit Netz etwa 0,5 s, ohne Netz aus dem Speicher.
- **Altlasten bei null:** neue Bausteine `Leistenknopf` (Plus/Minus und Beschriftung in farbigen Leisten) und `Feldknopf`
  (Kästchen der LP-/Fokusleisten, mit Beschriftung); `PlaySharedVitals.tsx` hat keine eigenen `<button>` mehr. In den
  Begleiter-Ansichten stehen die Entfernen-Knöpfe neben der Marke (`MarkeMitEntfernen`) statt darin.
- **Nachgerechnet** (`regelwerk/__tests__/nachrechnen.test.ts`): Sollwerte von Hand nach dem GRW für alle sieben
  Beispielcharaktere (Rassenmodifikatoren S. 33–37, abgeleitete Werte S. 13–15, Stärken S. 71–74), Steigerungskosten
  (S. 25, 86–87), Erfolgsgrade beim Angriff (S. 17–18), Erfolgsgrade bei Zaubern (S. 221–222), Ruhephase (S. 173–174, 196).
  Dazu für das GRW und jedes Grimoire: Jeder feste Bonus einer Stärke oder Meisterschaft auf abgeleitete Werte oder
  Fertigkeiten kommt genau so im Editor an (ohne Regelnamen aus den Erweiterungen im Code). Keine Abweichungen gefunden.
- **Spielhilfen:** In Probe, Angriff und Zauber gibt es „Typus des Ziels“, sobald ein Bonus nur gegen einen Typus gilt
  (Paketfeld `gegen_typus`, z. B. Untotenjäger gegen Untote): Die Wahl wählt die passenden Boni aus und blendet die
  übrigen typusgebundenen aus.
- **Begleiter:** Probe, Angriff und Zauber eines Begleiters laufen weiter über dieselben Dialoge, zeigen aber nicht mehr
  die Stärken, Meisterschaften und Relikte des Helden (`wuerfelnder`, `angreifer`, `zaubernder` = `begleiter`).
- Tests: 496 grün mit allen Grimoires und Volltest, 448 ohne Bücher; Build; im Browser geprüft (Start ohne Netz,
  Spielen-Ansicht auf Handy und Desktop ohne Querscrollen).

## Stand 36 (22.11.2026): Keine Buchinhalte aus Erweiterungen im Quelltext

- **Tests:** Fälle aus einzelnen Grimoires (IDs, Namen, Sollwerte) stehen nicht mehr im Repository, sondern in der lokalen
  Falldatei `Pruefsuite/editor_buchfaelle.json` (Umgebungsvariable `FOKUS_BUCHFAELLE`, Hilfsfunktion `buchfaelle()` in
  `regelwerk/__tests__/hilfen.ts`). Umgebaut: `untoteGolems`, `begleiter`, `begleiterWerte`, `wesenBaukasten`, `zustaende`,
  `zustandswerte`, `relikte`, `ausruestung`. Wo es ging, prüfen allgemeine Tests alle Einträge eines Grimoires statt
  einzelner Fälle (Wirkungen auf andere Wesen: jetzt 22 Einträge statt einem; Zustände: jeder ist wählbar und nennt seine
  Seite). Beispiele ohne Buch sind erfunden (Merkmalsnamen, Zahlen).
- **Programmcode:** Die Merkmalskette des „robuster“-Satzes kommt jetzt aus den Daten (`robuster_kette`, Datenseite
  `textauslese.py`) statt aus Merkmalsnamen im Editor; ohne Feinschliff-Regel steigen die LP nicht mehr pauschal.
  Hinweistexte in Golem- und Wesen-Ansicht formulieren keine Regeln aus „Die Magie“ mehr aus (Voraussetzungen,
  Konstruktionsproben, Ritus-Arten); Zitate aus Büchern in Kommentaren entfernt.
- **Neue Prüfung (lokal):** sucht im ganzen `src` nach Eintragsnamen aus den Grimoires, die nicht im GRW stehen; erlaubte
  allgemeine Begriffe stehen ebenfalls in der Falldatei.
- Tests: 508 grün mit allen Grimoires, Falldatei und Volltest, 448 ohne Bücher; Prüfsuite 0 neue Befunde, Praxistest
  109/109; Build.

## Stand 37 (22.11.2026): Begleiter – gemeinsame Rast, PDF-Export, Handy-Ansicht

- **Gemeinsame Rast** (`regelwerk/begleiterRast.ts`, `components/begleiter/rast.tsx`): In „Regeneration & Pausen“ steht
  „Begleiter rasten mit (N)“ (voreingestellt an), sobald es Begleiter gibt. Ruhephase und Verschnaufpause des Abenteurers
  gelten dann auch für alle Begleiter, mit Konstitution und Willenskraft aus ihrem berechneten Wertekasten und den
  `ruheregeln` der Kernregel „Heilung“. Begleiterarten, die laut Paket in der Ruhephase keine Lebenspunkte regenerieren,
  stehen als `strukturiert.ruhephase_begleiter` an den Regeltexten (Datenseite `begleiter_werte.py`, Abschnitt
  `ruhephase_begleiter`, mit Belegen); der Hinweis nennt die Fundstelle. Zustände der Begleiter bleiben. Ein
  Protokolleintrag nennt je Begleiter, was geheilt wurde. Im Blatt jedes Begleiters gibt es neben der Verschnaufpause jetzt
  auch die Ruhephase.
- **Rückgängig im Spiel** sichert jetzt auch den Spielzustand der Begleiter (neue Aktion `BEGLEITER_ZUSTAENDE_SETZEN`, je
  Stelle in der Liste). Vorher nahm „Rückgängig“ Schaden, Heilung und Fokus der Begleiter nicht zurück.
- **PDF-Export** (`components/export/begleiterPdf.ts`): nach den Zaubern eine Seite „Begleiter“, je Begleiter Kopf mit Art
  und Kurzangaben, abgeleitete Werte und Attribute, Angriffe, Fertigkeiten, Typus, Merkmale, Meisterschaften, die Angaben
  der Art (Abrichtungen, Vertrautenmagie, Dienste, Stärken …), Zauber, Notiz und Kästchen für Lebenspunkte je
  Gesundheitsstufe und Fokus zum Abhaken. `besitzerBerechnen` (ohne React) liefert dafür die Angaben des Abenteurers.
- **Handy (390 px)** geprüft: Begleiter-Leiste, Blatt, Assistent (Tier, Gefolgsmann mit sieben Schritten), Bearbeiten,
  Rast. Geändert: Schrittleiste in einer Zeile zum Schieben, Namen nur beim aktuellen Schritt; Fokus-Menge und die drei
  Fokus-Knöpfe in einer Zeile (neu `Knopf eng`); Wahlkarten linksbündig; Abstand unter Erklärungen (die `m-0` hob den
  Abstand von `space-y` auf); Spaltenköpfe der Waffentabelle mit Abstand. Kein waagrechtes Scrollen außer der Reiterleiste.
- Tests: 459 grün ohne Bücher; mit Grimoires ohne Falldatei alles grün (Falldatei-Tests übersprungen); Build; im Browser
  geprüft (Rast mit Begleitern und Rückgängig, Handy und Desktop, PDF als Bild).
- **Datenseite** (nachgeliefert 22.11.2026 vormittags, auf den neuen Stand von `begleiter_werte.*` mit `abrichtung_rollen`
  aufgesetzt): `begleiter_werte.py`/`.json` Abschnitt `ruhephase_begleiter`, LIESMICH; neu gebaut ist nur das Magie-Paket
  (zwei Regeltexte mit `strukturiert.ruhephase_begleiter`) samt Grimoire und Manifest. Prüfsuite 0 Befunde; der allgemeine
  Test in `begleiterRast.test.ts` läuft damit (vorher übersprungen).

## Stand 38 (22.11.2026): Kopfzeile am Handy, letzte Namensregeln auf der Datenseite

- **Kopfzeile:** Auf schmalen Handys wurde der Zurücksetzen-Knopf abgeschnitten. Der Markenblock schrumpft jetzt, unter
  360 px entfällt die Unterzeile, unter 430 px ist „Meine Charaktere“ nur ein Symbol (mit Beschriftung für
  Vorleseprogramme). Geprüft bei 320, 390, 412, 768 und 1280 px.
- **Abrichtungen:** Die Sammel-Abrichtung des Bestienmeisters und die Abrichtung, nach der ein Tier als Reittier gilt,
  erkennt der Editor nicht mehr an Name, Gruppenname oder ID-Muster, sondern an den neuen Feldern `sammel_fuer_gruppe`
  und `macht_reittier` (Datenseite `begleiter_werte.py`, Abschnitt `abrichtung_rollen`, mit Belegsätzen).
- **Arbeitsweise:** Der vollständige lokale Testlauf mit allen Büchern steht jetzt im FUNDAMENT (Teil 4).
- Tests: 508 grün mit allen Grimoires, Falldatei und Volltest, 448 ohne Bücher; Prüfsuite 0 neue Befunde, Praxistest
  109/109; Build.

## Stand 39 (22.11.2026): Start ohne Netz wirklich ohne Netz

- **Fehler aus Stand 35:** Der Rückfall auf das gespeicherte Grundregelwerk griff nur, wenn die Seite selbst noch vom
  Server kam. War das Netz ganz weg, lud der Browser die App gar nicht (Rückmeldung des Projektinhabers). Der Test hatte
  nur die Regelpakete abgeschaltet.
- **Service Worker** `public/sw.js` (ohne Abhängigkeit, angemeldet in `main.tsx`, nur im gebauten Editor): speichert Seite,
  Skripte, Stile und Schriften, immer zuerst aus dem Netz, ohne Netz aus dem Zwischenspeicher. Beim ersten Besuch schickt
  die Seite die schon geladenen Dateien nach. Regelpakete laufen nicht über ihn; das Grundregelwerk kommt ohne Netz wie
  bisher aus IndexedDB, mit Hinweis. `ignoreVary`, weil manche Server „Vary: Origin“ senden.
- Geprüft im Browser mit ganz abgeschaltetem Netz (Playwright `setOffline`), im Wurzelverzeichnis und unter `/fokus/`:
  Editor startet, Hinweis erscheint. Ein Browser, der die App noch nie mit Netz geöffnet hat, kann sie ohne Netz
  erwartungsgemäß nicht laden.

## Stand 40 (22.11.2026): Ressource Golem, EG-Verteilung, Heilung und Pausen nach GRW

Ab hier ist das Repository **FOCUS-Splittermond_GAI** maßgeblich (aus Google AI Studio übernommen, Stand 39 identisch).

- **Angriff:** Nach einem Treffer sind keine EG mehr vorbelegt (bisher steckte der Editor alle freien EG still in den
  Wuchtangriff). Vor dem Schadenswurf fragt der Dialog nach, wenn noch EG frei sind: als Wuchtangriff verwenden,
  verfallen lassen oder zurück.
- **Ressource Golem** (Die Magie S. 203): Jeder Golem „über Ressource Golem“ belegt eine eigene Ressource; Auslegung wie
  bei Kreatur: Stufe des Golems höchstens so hoch wie die Ressource. Ohne passende freie Ressource gesperrt bzw. mit
  Hausregeln eine Warnung; der Assistent zeigt die Belegung, die Begleiter-Übersicht warnt.
- **Heilung (GRW S. 15, 119–120, 173–174):** Heilkunde, Heilzauber und Heiltränke heilen echten Schaden; eine Verteilung auf
  Betäubungsschaden ist im GRW nicht geregelt und nur mit Hausregeln wählbar, ebenso „Freie Heilung“. Die Verschnaufpause
  ist aus dem Heildialog heraus (sie steht unter „Rast“). Kanalisierter Schaden heilt nicht; ist sein Zustand
  aufgehoben, wird er im Heildialog zu Betäubungsschaden („freigeben“, neue Aktion `PLAY_KANALISIERT_FREIGEBEN`).
- **Pausen:** Verschnaufpause und Ruhephase heilen keinen kanalisierten Schaden mehr; die Verschnaufpause beendet keine
  kanalisierten Zauber mehr (erst die Ruhephase, S. 196). Welche Zustände eine Pause aufhebt oder abbaut, kommt aus dem
  neuen Paketfeld `pause_ende` (Datenseite `zustaende.py`, allgemein aus dem Beschreibungstext: GRW Erschöpft, Glaubenskrise,
  Lahm, dazu ein Zustand aus „Hinter dem Schleier“) statt aus Zustandsnamen im Code. Auch die Ruhephase der Begleiter
  lässt kanalisierten Schaden stehen.
- Tests: 474 grün ohne Bücher, 535 mit allen Grimoires, Falldatei und Volltest; Prüfsuite 0 neue Befunde, Praxistest
  109/109; Build. Neue Tests: `egVerteilung`, `golemRessource`, `pausen`, Heildialog.
- **Offen (gefunden, nicht geändert):** Die Ruhephase setzt den Sterbend-Zähler auf 0; laut GRW heilt ein Sterbender nicht
  natürlich. Ruhephasen je Tag (`je_tag` im Paket) werden nicht gezählt.

## Stand 41 (22.11.2026): Zustände der Begleiter bei Rast

- Verschnaufpause und Ruhephase der Begleiter (gemeinsam mit dem Abenteurer und im Blatt jedes Begleiters) beenden bzw.
  senken jetzt auch ihre Zustände, nach demselben Paketfeld `pause_ende` und derselben Funktion `nachPause` wie beim
  Abenteurer (Stand 40). Bisher blieben Zustände der Begleiter bei jeder Rast stehen. Protokoll und Meldung nennen die
  Änderung, z. B. „Erschöpft 3 → 2, Lahm beendet“. Zustände ohne `pause_ende` (z. B. Blutend) bleiben.
- Code: `regelwerk/begleiterRast.ts` (`verschnaufpauseBegleiter` nimmt jetzt den Katalog), Aufrufe in
  `components/begleiter/rast.tsx` und `BegleiterSpiel.tsx`. Test in `begleiterRast.test.ts`.
- Tests: 475 grün ohne Bücher; 531 mit Grimoires und Falldatei (Volltest übersprungen); Build.

## Stand 42 (22.11.2026): Grenzen der Rast, Wiederherstellung

- Keine natürliche Heilung: Zustände mit dem neuen Paketfeld `keine_natuerliche_heilung` (Datenseite `zustaende.py`,
  Abschnitt 4; im GRW nur Sterbend, Beleg aus der Zustandsbeschreibung) verhindern, dass Verschnaufpause und Ruhephase
  Lebenspunkte heilen. Die Ruhephase setzt die Sterbe-Stufe dann nicht mehr zurück; Fokus und Zustände regenerieren
  weiter. Gilt auch für Begleiter. Die Rast-Ansicht zeigt einen Hinweis, das Protokoll eine Zeile.
- Ruhephasen pro Tag: Höchstzahl aus `ruheregeln.ruhephase.je_tag` (`ruheregeln().ruhephasenJeTag`, GRW: 2). Die Karte
  „Ruhephase“ zeigt „Ruhephasen heute: n von 2“ und den Knopf „Neuer Tag“; eine weitere Ruhephase sperrt
  `regelverstoss` (mit Hausregeln nur Warnung). Zähler `playState.ruhephasenTag`, Aktionen `PLAY_REST_HEAL` (zählt) und
  `PLAY_NEUER_TAG`.
- Wiederherstellung (Heilzauber mit „alle LP“): Die fest verdrahtete Liste aufzuhebender Zustände (mit dem
  Nicht-GRW-Zustand „Vergiftet“) ist weg. Nach dem gelungenen Wurf wählt der Spieler im Zauberdialog, welche aktiven
  Zustände der Zauber laut Beschreibung aufhebt (vorbelegt: alle).
- Fehler behoben: Die Ruhephase heilte das Doppelte der angezeigten Menge (die Ansicht übergab schon KON×2, der Reducer
  verdoppelte noch einmal). Bei der Wiederherstellung überschrieb das Entfernen der Zustände die eben geheilten
  Lebenspunkte mit dem alten Spielstand.
- Code: `regelwerk/zustaende.ts` (`ohneNatuerlicheHeilung`), `spielwirkungen.ts`, `begleiterRast.ts`,
  `hooks/useCharacterState.ts`, `context/PlaySessionContext.tsx`, `components/play/{RestSection,PlayTab,CastSpellModal}.tsx`.
  Test `regelwerk/__tests__/rastGrenzen.test.tsx`.
- Tests: 484 grün ohne Bücher; 545 mit Grimoires, Falldatei und Volltest; Build.

## Stand 43 (22.11.2026): Regeln aus dem Paket statt aus dem Code

- Rast-Karten: Welche Zustände Verschnaufpause und Ruhephase abbauen oder aufheben, steht im Text aus `pause_ende`
  (`pausenZustandstext`); kein fester Satz mehr.
- Liegend: Die Beschreibung kommt aus der Tabelle der Kampfpositionen (`positionsText`, GRW S. 170).
- Verwundet: über das Paketfeld `zustandswirkung.probe.art` „wundstufe“ statt über den Namen (`wundstufenVerschiebung`).
  Fehler behoben: Beim Abenteurer zählte Verwundet doppelt (verschobener Wundabzug und zusätzlicher Zustandsabzug in der
  Probe). Jetzt steckt es genau einmal im Wundabzug, auch bei Begleitern (`lebenslage`).
- Zauber-Verstärkungen: neue Paketangabe `erfolgsgrade_strukturiert.verstaerkungen[].zustaende` (Datenseite
  `zustaende.py`, Abschnitt 5; Name, Stufe, Ticks, Beleg; Liegend nur „bei misslungener Probe“). GRW 27 Verstärkungen,
  Die Magie 11, Die Götter 2, Hinter dem Schleier 1. Der Editor liest Optionen und Verstärkungen aus dem Paket
  (`zauberErfolgsgrade`); die Textsuche nach Zustandsnamen ist entfernt (sie traf auch „unterdrückt“ und „geheilt“). Der
  Zaubern-Dialog zeigt den verursachten Zustand je Verstärkung. Eigene Zauber ohne Paketeintrag werden weiter aus ihrem
  Text gelesen, ohne Zustände.
- Ideen-Seite: Idee 1 nennt die fest verdrahteten Schwellen für Sterbend 2/3, Bewusstlos und Tod als offenen Punkt.
- Code: `regelwerk/{zustaende,vitals,kampflage,zauberEg}.ts`, `utils/{characterCalculations,conditionModifiers,magicRules}.ts`,
  `components/play/{RestSection,CastSpellModal}.tsx`. Tests `regelnAusPaket.test.ts`, `regelwerk/__tests__/verstaerkungen.test.ts`.
- Tests: 494 grün ohne Bücher; 555 mit Grimoires, Falldatei und Volltest; Praxistest 109 ok; Build.

## Stand 44 (22.11.2026): Befunde aus dem Praxistest der veröffentlichten App

Durchgeklickt mit einem Varg auf Heldengrad 1 (Steigern, Meisterschaft, Zauber, Schaden, Rast, Heilung, Inventar, Begleiter,
Relikt-Werkstatt, Handy-Breite). Behoben:
- Angriffswert: zählte nur die Fertigkeitspunkte. Jetzt Punkte + die beiden Attribute der Waffe aus dem Paket
  (`daten.attribute`, GRW S. 181) + Boni aus Wirkungen (`getAttackValue`, `waffenAttribute`). Waffen im Inventar werden
  über ID oder Name gefunden. Der waffenlose Angriff nimmt Schaden, WGS, Merkmale und Attribute aus dem GRW-Paket statt fester
  Werte im Code.
- Alte Regelpakete im Browser: Das Hosting schickt für alle Dateien „max-age=1 Jahr, immutable“. Manifest und
  Grundregelwerk werden jetzt mit `cache: 'no-cache'` geladen (Nachfrage beim Server, unverändert 304).
- Quellenangabe: Zauber- und Meisterschaftsdialog zeigten bei Einträgen aus Grimoires „GRW S. …“. Jetzt das Kürzel des Pakets.
  Vorlagen werden erst beim Zugriff aufgelöst; vorher stand im Protokoll „Quelle: unbekannt“.
- Lebenspunkte: Anzeige „54 / 54 LP“ zählte die Kästchen der Sterbe-Rechnung mit; jetzt LP × Zahl der Gesundheitsstufen.
  Ändern sich die LP je Stufe (Robust, KON), ziehen die Kästchen mit (`PLAY_LP_ANPASSEN`), der Schaden bleibt.
- Vorschau des Wundabzugs im Schadens- und Heildialog rechnet Verwundet ein (auch Zustände dieses Treffers bzw. beendete).
- Tiergefährte: Ein Tier über der Stufe der Ressource Kreatur ließ sich anlegen (nur Hinweis). Jetzt `regelverstoss`
  (mit Hausregeln Warnung), `kreaturFehlt`.
- Kleinigkeiten: Dauer der Pausen im Protokoll aus dem Paket (stand fest „15 Min“), Tragkraft-Formel aus dem Paket (stand
  „KON + STA“), Potenzial-Aufschlüsselung mit Doppelpunkt, „Gratis-Slot nutzen“ im Meisterschaftsdialog vorgewählt, wenn
  eine freie Meisterschaft offen ist, gesperrte Knöpfe für Attribute und Fertigkeiten nennen den Grund.
- Tests: 501 grün ohne Bücher; 562 mit Grimoires, Falldatei und Volltest; Build.

## Stand 45 (22.11.2026): offene Punkte aus dem Praxistest

- Sterben aus dem Paket (Kernregel „Sterben“, GRW S. 172–173): neue Felder `zustand_bei_erstem_schaden`,
  `zustaende_bei_allen_lp`, `tot_mehr_als_stufen` (Datenseite `kernregeln.py`). Der Editor setzt beim ersten echten Punkt
  auf Todgeweiht Sterbend 2, bei allen LP dort Bewusstlos und Sterbend 3 (Bewusstlos fehlte bisher) und erst bei MEHR als
  einer Stufe darunter Tod (bisher schon bei genau einer). Die LP-Leiste hat dafür LP × (Stufen + 1) + 1 Kästchen
  (`lpKaestchen`, `sterbestand`); gespeicherte Charaktere passen sich von selbst an. Der Schadensdialog nennt die Probe auf
  Zähigkeit gegen 20. Feste Zahlen 4/5/6 im Reducer sind weg.
- Grenzen der Erschaffung aus dem Paket (`erschaffungsGrenzen`): 18 Attributpunkte (1–3), 55 Fertigkeitspunkte (höchstens
  6), 5 nicht-magische Punkte, 8 Ressourcenpunkte, 3 Start-Meisterschaften, 2 Sprachen; vorher fest im Code. Schwellen
  der Meisterschaften in der Fertigkeitszeile aus dem Paket (`schwellenwert`).
- Verwundet: nur der Wundabzug verschiebt sich, die Gesundheitsstufe bleibt (GRW: „gilt in Bezug auf die Wundabzüge …
  als um eine Wundstufe schwerer verletzt“). Die Probe zeigt „Wundabzug (Angeschlagen, Verwundet 1)“.
- Anzeige: „Abzüge durch Erschöpft halbiert“ statt „Abzüge aus Zuständen −Hälfte“; im Zauberdialog nur noch eine goldene
  Hauptaktion; Protokoll „4 Schaden“ statt „4 SP“.
- Vorlage Arrou: Wildnisläufer ist eine der drei freien Start-Meisterschaften (kostete 5 EP).
- Tests: 506 grün ohne Bücher; 567 mit Grimoires, Falldatei und Volltest; Praxistest 109 ok; Build.

## Stand 46 (23.11.2026): Aufräumen – Favicon, Umgebungsvariablen, unbenutzte Dateien

Übertragen aus FOCUS-Splittermond (dort Stand 40, 22.11.2026); die Stände 46–48 sind die Arbeit einer zweiten Sitzung,
die versehentlich im umbenannten FOKUS-1.2 (heute FOCUS-Splittermond) lief, und hier zusammengeführt.
- **Favicon:** vorher ein PNG mit 1000 × 1000 Pixeln (610 KB) unter dem Namen `favicon.ico`, doppelt im Wurzelordner und
  in `public/`. Jetzt nur `public/favicon.ico` als echte ICO-Datei (16–64 px, 18 KB) und `public/apple-touch-icon.png`
  (180 px); beide in `index.html` verlinkt (auch unter einem Unterpfad).
- **`.env.example`:** nennt `FOKUS_GRIMOIRES`, `FOKUS_BUCHFAELLE`, `FOKUS_REFERENZ_VOLL` statt des alten `FOKUS_BUECHER`.
- **Entfernt:** `public/sql-wasm.wasm` (seit Stand 8 unbenutzt) und `public/dice-icon.svg` (nirgends eingebunden).

## Stand 47 (23.11.2026): Kampfpositionen vollständig nach GRW S. 170 (Idee #16)

- **Geprüft:** Die Tabelle im GRW-Paket stimmt in allen sieben Zeilen mit S. 170 überein (neuer Test schreibt sie ab).
- **Doppelter Abzug behoben:** „Liegend“ aus den Zuständen zog im Angriffsdialog −6 als Zustand ab, und die eigene
  Position ließ sich zusätzlich auf „Liegend“ stellen (−12). Jetzt ist „Liegend“ (und jeder Zustand, der als liegend gilt)
  im Angriffsdialog als **eigene Position vorausgewählt** („liegt laut Zuständen“) und wirkt nur darüber.
- **Armbrust im Liegen:** kein Abzug mehr (vorher −6 über den Zustand, obwohl die Tabelle keinen vorsieht).
- **Andere Proben:** Der Abzug für „Liegend“ traf jede Probe mit einer Kampffertigkeit; laut Tabelle gilt er nur für
  Angriffe. `getConditionMalus` liefert für „Liegend“ keinen Abzug mehr.
- **Zauber gegen die Verteidigung:** Im Zauberdialog gibt es „Position des Ziels“; die Modifikatoren gegnerischer
  Fernkampfangriffe gelten auch für diese Zauber (S. 170). Steht im Würfelprotokoll.
- **Zusammengeführt** mit `positionsText` aus Stand 43 (Beschreibung des Zustands „Liegend“ nutzt jetzt diesen Text).
- **Keine Zahlen im Code:** eingebaute −6 und das Lesen der Tabelle über ihren Zeilentext entfernt; Beschreibung und Hinweis
  („Angriffe gegen den Charakter Nahkampf +6, Fernkampf −6, mit Armbrust −6“) entstehen aus der Tabelle
  (`positionsBeschreibung`, `positionsQuelle` in `regelwerk/kampflage.ts`, `liegtLautZustaenden` in `regelwerk/zustandswerte.ts`).
- Tests: neu `kampfpositionen.test.tsx` (Tabelle, Armbrust, Beschreibung, Angriffsdialog mit und ohne Zustand, Zauberdialog);
  drei ältere Tests auf die neue Regel umgestellt. 470 grün ohne Bücher; Build.

## Stand 48 (23.11.2026): Waffenmerkmale wirken (Idee #14)

- **Datenseite:** `merkmal_werte.json` + `merkmal_werte.py` schreiben `daten.merkmal_wirkung` an die Merkmale des GRW
  (S. 186) und die gleichnamigen der Grimoires (12 Merkmale, 41 Einträge). Jede Zahl wird gegen den Text des Eintrags
  geprüft. Prüfsuite ohne neue Befunde; Pakete und Grimoires auf D: geliefert.
- **Schadenswurf** (`executeAttackDamageRoll`): Würfel mindestens Stufe (nur Waffenwürfel, nicht aus Manövern), Zusatz je
  Höchstwurf, Zusatzwürfel mit Wertung der besten, ignorierte Schadensreduktion (zählt zu der aus Manövern), ganzer Schaden
  als Betäubungsschaden (auch aus Manövern), fester Zusatzschaden. Abzug gegen Rüstung ohne das Merkmal nach der
  Schadensreduktion, nie unter 0. Rechnung steht im Ergebnis und im Würfelprotokoll.
- **Angriffsdialog:** Abschnitt „Merkmale der Waffe“ mit den wirkenden Merkmalen und Schaltern für die Bedingungen
  („zweihändig geführt“, „vom Reittier“, „Ziel trägt Rüstung ohne Primitiv“). Meisterschaften als Bedingung
  (Improvisation, Reiterkampf) werden über ihre IDs geprüft. Merkmale zur Aktiven Abwehr als Hinweis.
- **Verteidigung:** geführte Waffen mit „Unhandlich“ senken die VTD um 2 (einmal), im Überfahren der VTD erklärt.
- **Code:** neu `regelwerk/merkmale.ts` (Auswertung); gelesen wird `merkmal_wirkung` in `utils/combatRules.ts`
  (`merkmaleMitSpielwerten`). Tabelle „Regelquellen“ in FUNDAMENT.md nach Freigabe des Projektinhabers (23.11.) ergänzt:
  Spielwerte der Merkmale, Feld `merkmal_wirkung`, Datei `regelwerk/merkmale.ts`.
- Tests: neu `merkmale.test.tsx` (Werte, Bedingungen, Schadenswurf mit festen Würfeln inkl. Beispiel S. 186, Dialog;
  Grimoire-Merkmale nur über ihre Werte). Nach dem Zusammenführen 533 grün ohne Bücher, 590 mit allen Grimoires und
  Buchfällen; Build.
- **Zusatz je Höchstwurf zählt auch Manöverwürfel** (z. B. der W6 aus Hammerschlag oder Zielschuss): Auslegung nach dem
  Wortlaut „jeder Schadenswürfel“ – anders als beim Mindestwert der Würfel nennt das Merkmal keine Ausnahme für Manöver.
  Entscheidung des Projektinhabers am 23.11.2026; Test dazu.
- Das GRW-Paket dieses Repositorys (Stand 17ad2ce, mit Sterbe-Feldern) enthält die Spielwerte der Merkmale bereits.
- Offen: Merkmale der Rüstung des Ziels (z. B. halbierter Wuchtangriff, ignorierte Durchdringung) – der Editor kennt die
  Rüstung des Gegners nicht; Defensiv wirkt nur als Hinweis, weil es keinen eigenen Dialog für die Aktive Abwehr gibt.

## Stand 49 (23.11.2026): Browser-Prüfung nach der Veröffentlichung

Die veröffentlichte App mit Stand 48 durchgeklickt (Arrou): Angriffswerte (Waffenlos 12, Langbogen 14, Speer 13),
Kampfpositionen im Fernkampf, Merkmale im Angriffsdialog, Nachfrage zu übrigen EG, LP 42 / 50 mit 61 Kästchen, Verwundet
nur im Wundabzug („Wundabzug (Unverletzt, Verwundet 1)“), Sterben mit Hinweis auf die Zähigkeitsprobe, Gründe an gesperrten
Knöpfen, Tragkraft-Formel, freie Meisterschaft vorgewählt, Wolf mit Kreatur 2 gesperrt. Behoben:
- Sterben: Sterbend 2 und Sterbend 3 standen nebeneinander. Jetzt ein Zustand, dessen Stufe steigt; beim Zurücknehmen
  von Schaden sinkt sie wieder (3 → 2) oder entfällt.
- Kampf-Tab: „Schusswaffen (FW 14)“ zeigte den Angriffswert als Fertigkeitswert; jetzt die Fertigkeitspunkte wie beim
  waffenlosen Angriff, der Angriffswert steht unter AT.
- Tests: 534 grün ohne Bücher; 596 mit Grimoires, Falldatei und Volltest; Build.

## Stand 50 (23.11.2026): Erschaffung im Browser durchgespielt

Neuer Charakter (Mensch, Kultur Selenia, Abstammung Gelehrte, Magierin) in der veröffentlichten App erschaffen. Korrekt:
Grenzen aus dem Paket (18/55/8/8/2/3), Sperren bei Attribut 4, Fertigkeit 7, 19. Attribut- und 56. Fertigkeitspunkt,
9. Stärke- und Ressourcenpunkt; Modulwerte eintragen; alle abgeleiteten Werte nachgerechnet. Behoben:
- Zauber, die bei der Erschaffung über die freien hinaus gewählt werden, kosteten keine EP (Kosten nur im Steigerungsmodus
  gezählt). Jetzt Kosten des Grades aus dem Paket.
- Freie Zauber: bei der Erschaffung genau ein Zauber des Grades 0/1/2 je Stufe (GRW S. 25, wie die Regelprüfung);
  danach je neuer Schwelle einer dieses oder eines niedrigeren Grades (S. 223). Der Zauberdialog bot bei der Erschaffung
  einen zweiten Zauber des Grades 0 frei an, die Regelprüfung meldete ihn dann als Fehler. Schwellen aus dem Paket
  (`zauber_nach_grad`, `freieZauberGrade`) statt fester 1/3/6/9/12/15 im Code.
- Meisterschaftsdialog bei der Erschaffung: „Als Start-Meisterschaft“ ist vorgewählt, solange Kultur/Ausbildung offen sind;
  vorher wurde der freie Platz der Schwelle verbraucht und die Regelprüfung meldete „2 Meisterschaften wählen“.
- „Erschaffung abschließen“ ging trotz offener Fehler der Regelprüfung; jetzt Sperre (mit Hausregeln Warnung) mit dem
  ersten offenen Punkt.
- Gesperrte Plus-Knöpfe nennen auch bei der Erschaffung den Grund (Höchstwert je Attribut/Fertigkeit, alle Punkte verteilt).
- Tests: 535 grün ohne Bücher; 597 mit Grimoires, Falldatei und Volltest; Build.

## Stand 51 (23.11.2026): Steigerung bis Heldengrad 4 durchgespielt

Liora mit 2000 EP bis Heldengrad 4 gesteigert (Fertigkeiten bis 15, Attribute +4, Meisterschaften bis Schwelle 4,
Zauber bis Grad 5, Stärken, Ressourcen, Sprachen) und alle Reiter durchgeklickt. Korrekt: Heldengrad bei 100/300/600
ausgegebenen EP, Kosten je Zielwert, abgeleitete Werte, Splitterpunkte 8 (6 + Zusätzliche Splitterpunkte), freie
Meisterschaften und Zauber je Schwelle, Voraussetzungsketten. Behoben:
- Stärken „nur bei Generierung“ (z. B. Flink) ließen sich nach der Erschaffung kaufen, wenn die Suche nur sie übrig ließ
  (der Dialog wählte dann den gesperrten Eintrag). Neue Prüfung `regelwerk/listenAuswahl.ts` für Dialog und Kauf.
- Mehrfach wählbare Stärken (Robust, bis zu dreimal) hatten keine Obergrenze; vorhandene Stufen zählen jetzt mit.
- Ressourcen: ein zweiter Kauf legte einen zweiten Eintrag an und überschritt die Höchststufe (Vermögen 2 + 5).
  Jetzt höchstens die oberste Stufe der Tabelle (`maxStufe`), weitere EP-Käufe erhöhen den EP-Eintrag
  („Ressource gesteigert“), die Liste zeigt „+N · gesamt M“.
- Sprachen: eine bekannte Sprache ließ sich noch einmal wählen (Basargnomisch doppelt).
- Quelle „unbekannt“ bei Kulturkunde (Selenia) und beim Kultur-Schwerpunkt; jetzt GRW S. 74 bzw. Regel Schwerpunkte S. 92.
- Meisterschaften im Kampf- und Spiel-Reiter zeigten die Schwelle doppelt („(S2) (T2)“).
- Inventar: Startvermögen laut Vermögenstabelle (Stufe aus der Erschaffung) mit Knopf „Als Geld übernehmen“; bisher
  blieb der Geldbeutel bei 5 Lunaren.
- Tests: 545 grün ohne Bücher; 607 mit Grimoires, Falldatei und Volltest; Build.

## Stand 52 (23.11.2026): Prüfung von Stand 51, neuer Charakter (Zwerg-Krieger) bis Heldengrad 4

Stand 51 in der veröffentlichten App nachgeprüft: Flink gesperrt („Nur Erschaffung“), Robust „noch höchstens 1 dazu“,
Vermögen „Höchststufe 6 erreicht“, Basargnomisch „Bereits bekannt“, Quellen gefunden, Schwelle nicht doppelt,
Startvermögen übernommen (20 Lunare). Dann Brokk (Zwerg, Zwingard, Kriegsvolk) erschaffen, 2000 EP, Hiebwaffen 15,
Kampfmeisterschaften, Streitaxt, Kettenhemd, Großschild, Handarmbrust, Angriff mit Manöver und Wuchtangriff, Schaden,
Heilung, Rast, Relikt-Werkstatt. Behoben:
- Neuer Charakter (und jeder Charakterwechsel) erbte Kultur-/Abstammungswahl samt eingetragener Werte, Begleiter,
  Relikte und Regel-IDs des vorher geöffneten Charakters. `LOAD_STATE` setzt jetzt auf den Grundzustand auf.
- Heilung heilte einen Punkt zu viel (11 statt 10): der Protokolleintrag rief `PLAY_UNDO_DAMAGE` mit Menge 0 auf, das
  Reduzierstück machte daraus 1.
- Ressourcen: Kreatur, Rang, Relikt, Zuflucht sind laut Paket mehrfach erwerbbar (neues Feld `mehrfach_erwerbbar`,
  Werkzeug `staerken_mehrfach.py`); sie bleiben eigene Einträge (ein Tier je Kreatur). Andere Ressourcen werden auch bei
  der Erschaffung zusammengeführt (Mentor aus der Abstammung plus Mentor frei gekauft: Mentor 2).
- Angriffswurf mit Großmeister (drittem W10): Anzeige und Protokoll zeigten alle drei Würfel als Summe; jetzt die zwei,
  die zählen, der dritte durchgestrichen. Gilt auch für Risiko (vier Würfel) und Sicherheit.
- Sprachen bei der Erschaffung zeigten „1 Pkt (Erstellung)“; jetzt „Gratis: Muttersprache“ bzw. „Gratis (Erschaffung)“.
- Katalogsuche im Inventar: Treffer im Namen vor Treffern in der Beschreibung („Großschild“ fand zuerst „Kette, leicht“).
- Stärken & Meisterschaften im Angriffsdialog: Hinweise zeigen den ganzen Regelsatz statt Satzbruchstücken
  („Kraftvoller Rundumschlag“ ohne Bedingung); Zusatzschaden als „+2 Schaden“.
- Relikt-Werkstatt: Plus-Knopf eines Bausteins ist bei seiner Höchstzahl gesperrt (Härte +1 ließ sich 3× wählen).
- Steigerungsprotokoll: alte Einträge mit „Quelle: unbekannt“ werden beim Laden nachgetragen.
- Offen (Datenseite): Heiltränke tragen ihre Heilung nur als Text („Heilung von 4 Lebenspunkten“), der Heildialog kann
  den Trank daher nicht aus dem Inventar verbrauchen; Zweihandwaffe und Schild lassen sich gleichzeitig ausrüsten, weil
  „Zweihändig“ kein Feld für die Hände hat.
- Tests: 550 grün ohne Bücher; 612 mit Grimoires, Falldatei und Volltest; Build.

## Stand 53 (23.11.2026): Gnom-Magierin mit Golem und Relikten bis Heldengrad 4

Mirelda (Gnom, Mertalischer Städtebund, Zauberer) erschaffen: drei Magieschulen auf 6, Gratis-Zauber Grad 0–2,
Start-Meisterschaften, Golem 2 und Relikt 2 + 2. Mit 2000 EP: Fels-, Feuer-, Verwandlungsmagie 15, Arkane Kunde und
Handwerk 12, 21 Gratis-Zauber bis Grad 5, Meisterschaftsketten (Feuersturm, Inferno, Großmeister, Meister der Objekte,
Komplexe Golembefehle, Bindende Animierung …). 2000 Solare Spielgeld, Einkauf mit „Gegenstand kaufen“. Golem „Eisenherz“
(Mittel, Metall, Aggressiv, Gerüstet, Kämpfer, drei Applikationen mit Schwachpunkt, Sonderausstattung, Feinschliff), Relikte
„Stab der Glut“ (Schwerpunkt-Bonus) und „Ring der Ahnen“ (beseelt, Domäne, Queste). Zauber gewirkt (Feuerball mit Patzer,
Steinhaut kanalisiert), Golem-Angriff, Schwerpunkt-Probe. Behoben:
- Relikte: Die Ressource Relikt ist mehrfach erwerbbar („um unterschiedliche Relikte zu besitzen“). Ein Relikt hat
  höchstens die Punkte einer Ressource (Relikt 2 + Relikt 2 = zwei Relikte zu je 2, nicht eines zu 4). `reliktFrei`.
- Ressourcen steigern: vorhandene Ressource mit EP erhöhen (`RESOURCE_STEIGERN`; bei Einträgen aus der Erschaffung als
  `xpStufen`, die EP und Erschaffungspunkte getrennt zählen). Bei mehrfach erwerbbaren wählt der Dialog „neu“ oder
  „Stufe erhöhen“ des gewünschten Eintrags (Relikt wachsen lassen).
- Golem: Ressource Golem als mehrfach erwerbbar (Auslegung im Werkzeug, wie Kreatur).
- Splitterpunkte: Probenbonus +3 nur einmal je Probe (GRW: jede Splittergabe einmal); „Neuwurf (1 SP)“ ist keine
  Splittergabe und wurde auf Wunsch des Eigentümers aus Proben- und Zauberdialog entfernt.
- Relikt-Schwerpunktbonus jetzt auch bei Zauberproben; Eingabe zeigt „Fertigkeit: Schwerpunkt“.
- Golem-Feinschliff: freie Meisterschaft prüft die Voraussetzung (Ausweichen II nur mit Ausweichen I).
- Begleiter bearbeiten: jeder Schritt direkt anwählbar; Golem ohne Rufname heißt im Angriff „Golem (Mittel)“.
- Erschaffung: bei überzogenem Schritt 7 nennt die Prüfung die Fertigkeiten über den Grenzen der Ausbildung
  (je Fertigkeit +3, Magieschule +4) statt nur „27 statt 30“.
- Meisterschaft ohne passenden Gratis-Platz: Hinweis, für welche Schwelle noch ein Platz frei ist.
- Inventar: „Als Geld übernehmen“ (Startvermögen) nur, solange der Geldbeutel auf dem Grundwert steht.
- Offen: Auswahl „Bindende Animierung“ erscheint als Kostenoption bei jedem Zauber (Daten ohne Bezug „nur Animierung“);
  Golem-Preis wird nicht vom Geld abgezogen; Zauber ohne Nachfrage zu nicht eingesetzten EG.
- Tests: 564 grün ohne Bücher; 626 mit Grimoires, Falldatei und Volltest; Build.

## Stand 54 (23.11.2026): Nachprüfung Stand 53, Varg-Totenbeschwörer mit Vertrautem, Gefolge und Untotem

Stand 53 in der App bestätigt: Relikt „2 + 2 (je Relikt eine Ressource)“, Relikt-Ressource mit EP steigern (7 EP, „+1 Stufe
für 7 EP“), Relikt wachsen lassen (Legendäre Tat, 3/3 Punkte, Chronik), Schwerpunkt-Bonus des Relikts bei der Zauberprobe,
SP-Bonus einmal je Probe, kein Neuwurf, Feinschliff sperrt Ausweichen II ohne I, Golem heißt „Eisenherz“ im Angriff.
Neu erschaffen: Kael (Varg, Kultur Zhoujiang aus dem Grimoire, Abstammung Landadel, Mondzeichen Der Spieler) mit 3000 EP:
Todes-, Beherrschungs-, Naturmagie, Klingenwaffen 15; Vertrauter, Gefolgsmann (Kultur Sadu), beschworenes Wesen, erhobener
Untoter (Grabesbestie, Verstärkungen, Abnormität); Risikowurf, Schwäche nach der Erschaffung. Behoben:
- Modulwahl „eine Nahkampffertigkeit“ bot Schuss- und Wurfwaffen an (Editor und Prüfsuite `lader.py`).
- Gefolge: offene Tabelle („jeder weitere Punkt“) ergab Höchststufe 1; jetzt bis 6.
- Vertrauter (Stärke Tiervertrauter) ließ sich ohne passende Ressource Kreatur anlegen („ohne Ressource“); GRW S. 74:
  „im Rahmen der Ressource Kreatur“. Jetzt Hinweis im Assistenten und Sperre beim Erstellen.
- Schwächen: GRW S. 84 erlaubt, beim Erreichen eines neuen Heldengrades eine Schwäche abzulegen oder zu ersetzen; bisher
  in der Steigerung gar nicht entfernbar. Jetzt einmal je neuem Heldengrad (`schwaechenHg`).
- Ressource steigern: Auswahl zeigte den ganzen Regeltext als Namen; jetzt „Relikt Nr. 1 – jetzt Stufe 2“.
- Gefolgsmann: Initiative fehlte in der Waffenzeile.
- Offen: Mondzeichen-Gaben (etwa „Der Spieler“: zweitniedrigsten Würfel beim Risikowurf neu werfen) sind in den
  Würfeldialogen nicht nutzbar – die Gaben stehen im Paket nur als Text. Schwerpunkt-Bonus (+1) in Proben fehlt weiterhin.
  Erweiterte Dienste beschworener Wesen werden im Assistenten nicht angeboten. PDF-Export nicht geprüft (Datei-Download).
- Tests: 567 grün ohne Bücher; 629 mit Grimoires, Falldatei und Volltest; Build.

## Stand 55 (23.11.2026): Mondzeichen-Gaben und Schwerpunkt-Bonus aus dem Paket

- Datenseite (`kernregeln.py`): jedes Mondzeichen trägt `gabe_strukturiert` (Art, Werte, 1 Splitterpunkt, Beleg = Gabentext);
  die Regel „Schwerpunkte“ trägt `bonus_je_schwerpunkt` (1, je Heldengrad einmal, Boni addieren sich).
- Würfeldialoge (Probe, Angriff, Zauber): Knopf für die Gabe des eigenen Mondzeichens, einmal je Wurf:
  Der Fels (Sicherheitswurf, höchster Würfel höchstens 5: beide addieren), Der Spieler (Risikowurf ohne Patzer:
  zweitniedrigsten Würfel neu werfen, neu auswerten), Blutiges Antlitz (Wundabzug als Bonus). Die übrigen Gaben (Der Blitz,
  Das zweite Gesicht, Geist der Gedanken …) erscheinen als Hinweis mit Gabentext. Neue Würfelfunktionen `risikoWertung`,
  `gabeSicherheitBeide`, `gabeRisikoNeuwurf`; Komponente `play/Mondgabe.tsx`.
- Schwerpunkt-Meisterschaften („Schwerpunkt: Lügen erkennen“) erscheinen bei Proben der Fertigkeit als Situationsbonus (+1 je
  Schwerpunkt, gleichnamige addiert).
- Angriffsdialog: Probenbonus +3 nur einmal je Wurf (bisher beliebig oft).
- FUNDAMENT Regelquellen: Zeile für Mondzeichen-Gaben, Schwerpunkt-Bonus, mehrfach erwerbbare Ressourcen.
- Tests: 574 grün ohne Bücher; 636 mit Grimoires, Falldatei und Volltest; Build.

## Stand 56 (23.11.2026): Schwerpunkte wählen, Golem kaufen, Heiltränke, Erfolgsgrade, gesperrte Dienste

- Schwerpunkte (GRW S. 92) im Meisterschaftsdialog: Wahl „Schwerpunkt (S1) …“ mit Vorschlägen der Fertigkeit, bei Magieschulen
  die Zauber-Typen der Schule, freie Eingabe für offene Angaben. Derselbe Schwerpunkt höchstens einmal je Heldengrad (Sperre,
  mit Hausregeln Warnung). Datenseite (`kernregeln.py`): Schwerpunkt-Einträge tragen `vorschlaege`, `platzhalter`,
  `nach_typus`; die Regel trägt `hoechstens_je_heldengrad`. Editor: `schwerpunktAuswahl`, `schwerpunktHoechstensJeHeldengrad`.
- Zauberdialog: Wirkungen mit `zauber_typus` gelten nur für Zauber dieses Typus (Datenseite `wirkungen.py`: Meisterschaft zur
  Golem-Animierung). Bisher erschien deren Kostenerhöhung bei jedem Zauber.
- Zauberdialog: Sind Erfolgsgrade unverteilt, weist der erste Klick auf „vollenden“ darauf hin; der zweite vollendet.
- Golem ohne Ressource Golem: Kaufpreis wird beim Erstellen abgezogen (Schalter „Golem kaufen“), beim Bearbeiten der Aufpreis;
  reicht das Geld nicht, Sperre (mit Hausregeln Warnung).
- Heildialog, Methode Heiltrank: Tränke aus den Paketen (Feld `heilung_lp`, Datenseite `textauslese.py`) setzen die Heilung.
- Waffen: Feld `zweihaendig` aus den Merkmal-IDs (Datenseite `textauslese.py`); der Wesen-Baukasten liest das Feld statt des
  Merkmalstexts.
- Beschworene Wesen: erweiterte Dienste, die noch fehlen, stehen mit Grund da (fehlende Meisterschaft, Stufe über der Grenze und
  was sie anhebt). Die Grundgrenze kommt aus `freigeschaltet_durch[].bis_stufe` statt aus einer Zahl im Code.
- Im Browser geprüft (Stand 55): Mondzeichen-Gabe beim Risikowurf (zweitniedrigster Würfel neu, 1 SP, danach gesperrt).
- FUNDAMENT Regelquellen: neue Felder eingetragen.
- Tests: 584 grün ohne Bücher; 646 mit Grimoires, Falldatei und Volltest; Build.

## Stand 57 (24.11.2026): Browsertest Stand 56, Dienstexperte nicht mehr im Zauberdialog

- Im Browser geprüft (Kael, mit allen Grimoires): Schwerpunkt wählen (Vorschläge, GRW S. 92, „bereits 1× – höchstens 4× bei
  Heldengrad 4“) und Bonus +1 in der Probe; Heiltränke (4/8 LP GRW, 12 LP Mondstahlklingen) setzen Heilung und Notiz;
  unverteilte EG (7) – erster Klick Hinweis, zweiter vollendet (4 FO abgezogen); Golem: zu wenig Geld → Sperre mit Meldung,
  mit Geld 50 L abgezogen; beschworenes Wesen Stufe 11: gesperrte erweiterte Dienste mit fehlender Meisterschaft und
  Stufengrenze; Untoter per Klick gesteigert (Athletik +2, STÄ +1, 16/50 EP) und gespeichert.
- Befund: Die Meisterschaft „Dienstexperte“ erschien im Zauberdialog als Kostensenkung für jeden Zauber. Datenseite
  (`wirkungen.py`, `wirkungen_vokabular.py`): neuer Bezug `dienstkosten`; die Dienstkosten rechnet weiter `dienste.ts`
  über `kosten_gesenkt_durch`. Editor unverändert (der Bezug gehört nicht zu den Zauberbezügen).
- Tests: 646 mit Grimoires, Falldatei und Volltest.

## Stand 58 (24.11.2026): Basisdienst des Felslings, EG-Werte im Zauberdialog aus dem Paket

- Felsling (Die Magie S. 191): Basisdienst „Bewache“ steht so im Buch, gemeint ist der Dienst Wache (Buchfehler). Datenseite:
  Alias in `extraktion/magie_begleiter.py`, Zuordnung zusätzlich in `wirkungen.py`; der Praxistest erwartet jetzt, dass jeder
  Dienst eine ID hat.
- Zauberdialog, Erfolgsgrade: EG je Option, Höchstzahl der Auslösezeit-Senkung und Grund-Auslösezeit kommen aus
  `zauberEgRegeln()` (Kernregeln, GRW S. 221–222) statt aus festen Zahlen. Ohne eingesetzte EG steht „Auslösezeit 3 Ticks.“
  statt „sinkt von 3 Ticks auf 3 Ticks“.
- Tests: 646 lokal mit Büchern; Build.

## Stand 59 (25.11.2026): Browsertest Steigerungsmodus; Rückfall-Zahlen entfernt

- Im Browser geprüft (Kopie von Kael im Steigerungsmodus): Fertigkeitspunkt 9 → 10 kostet 7 EP; Fertigkeit bei 15 FP und
  Attribut nach vier Steigerungen bei Heldengrad 4 gesperrt (mit Begründung); Attribut +1 10 EP, +2 15 EP; Ressource +1 7 EP;
  Sprache 5 EP; Stärke mit 2 Punkten 14 EP (Fokus +5); Zauber Grad 4 12 EP, Grad 5 bei 12 FP ausgeblendet. Zustände
  (Erschöpft: GSW −1, INI +1, Proben −1), Verschnaufpause (Erschöpft −1, Fokus), Schaden mit SR und Wundstufe,
  Ruhephase (KON × 2 LP, WIL × 2 FO), Handy-Ansicht ohne Überlauf.
- `useSpellHandlers.ts`: Rückfall-Liste der Mindest-Fertigkeitspunkte je Zaubergrad entfernt; die Werte kommen nur aus dem
  Paket (`zauber_nach_grad`), ohne Angabe keine Grenze. Veraltete Kommentare über eine Zustands-Rückfalltabelle bereinigt.

## Stand 60 (26.11.2026): Archetypen des Grundregelwerks aus dem GRW-Paket

- Die sieben Archetypen (GRW Anhang 3, S. 323–341) stehen als Einträge vom Typ `archetyp` im GRW-Paket (1549 Einträge).
  Datenseite: `Werkzeuge/regelpakete/archetypen.json` (Werte der Bögen) und `archetypen.py` (Namen → IDs, 18 Attributpunkte
  und freie Rassenmodifikatoren zurückgerechnet, Modulwahl mit den wenigsten Fertigkeitspunkten aus EP, Herkunft jeder Stärke,
  Meisterschaft, jedes Zaubers und jeder Ressourcenstufe). Der Bau bricht ab, wenn die berechneten Start-EP nicht dem Wert
  „eingesetzt“ des Bogens entsprechen – bei allen sieben stimmen sie (Cederion 13, sonst 15).
- Zwei Bögen weichen von ihrem Modul ab („inklusive leichten Modifikationen“, GRW S. 323): Selesha hat weder Schuss-/
  Stangenwaffen noch Athletik/Tierführung (Ashurmazaan), Tiai keine Länderkunde (Albischer Seebund, Händler) und keine
  Kontakte. Beide sind als freie Kultur bzw. Abstammung (GRW S. 23) gebaut; die Begründung steht im Eintrag und im Dialog.
  Bei Keira nennt der Bogen die Werte des Abstammungsmoduls Gesindel nicht (Ansehen −1, Stand −1, Kreatur 1); sie bleiben.
- Neu `regelwerk/archetypen.ts` (Eintrag → Charakter des Editors: Module mit Wahl, freie/EP-Meisterschaften und -Zauber,
  EP-Fertigkeitspunkte, Ausrüstung aus dem Katalog, Vermögen, Splitterpunkte; ohne Traglast wie die Bögen). Der Dialog
  „Archetypen“ liest sie aus dem Paket. `src/data/presets.ts` (erfundene Vorlagen) entfällt.
- Erschaffungsprüfung: Schwerpunkte zählen als Meisterschaft der ersten Schwelle (vorher stillschweigend übergangen);
  allgemeine Meisterschaften aus den Start-EP prüfen die 6 Punkte in der Fertigkeit, für die sie gewählt sind (`{ id, fuer }`,
  wie beim Feinschliff; gleiche Änderung im Python-Lader der Prüfsuite).
- Tests: `archetypen.test.ts` (Prüfung ohne Befund, nur Paketeinträge, Start-EP wie im Bogen), `nachrechnen.test.ts` mit den
  abgeleiteten Werten der Bögen als Sollwerten (GSW, INI, LP, FO, VTD, GW, KW, Splitterpunkte), angepasste Kampf- und
  Referenztests. FUNDAMENT: neue Zeile „Archetypen“ in den Regelquellen.

## Stand 61 (26.11.2026): Archetypen gegen alle Werte der Bögen geprüft

- `archetypen.json` trägt zusätzlich die Spalten „Wert“ der Bögen: alle Fertigkeiten und Magieschulen, Waffen (Kampffertigkeit,
  Wert, WGS, mod.) und die abgeleiteten Werte. `archetypen.py` prüft beim Bauen: Fertigkeitswert = Punkte + Attribute,
  Waffenwert = Punkte + Attribute der Waffe + mod., WGS = WGS der Waffe + Tick-Zuschlag von Rüstung und Schild. Alles stimmt;
  einzige Ausnahme ist Telkins Wurfhammer (WGS im Bogen ohne den Tick-Zuschlag, als Hinweis vermerkt). Arrous Glefe hat
  „mod. +1“ (Relikt); im Editor fehlt der Bonus, bis das Relikt gebaut ist.
- Fehler behoben: Bei Waffen mit mehreren Fassungen nahm der Bau die erste (Cederions und Seleshas Dolch als Wurfwaffe,
  Keiras Dornenhandschuh als Parierwaffe). Jetzt die Fassung mit der Kampffertigkeit des Bogens.
- Jeder Archetyp trägt seinen Bauplan (`erschaffung`, Format von `pruefeErschaffung`/`lader.pruefe_erschaffung`) und die
  Bogenwerte (`bogen_werte`). Gegenprüfung auf beiden Seiten: `praxistest.py` (Python-Lader: Erschaffung ohne Befund, EP,
  abgeleitete Werte, Fertigkeitswerte) und `archetypen.test.ts` (Bauplan, Fertigkeitswerte, Angriffswerte, WGS, abgeleitete
  Werte mit INI). `lader.py` nimmt Modulwahlen jetzt auch mit Text-Schlüsseln an (wie aus JSON und im Editor).

## Stand 62 (26.11.2026): Archetypen mit Tiergefährte und Relikten; eigene Schwächen

- Browsertest Stand 61: alle sieben Archetypen geladen; Werte, Angriffswerte, VTD/GSW mit Rüstung wie im Bogen (Behinderung 0
  bei Cederion und Telkin durch Rüstungsträger I / Starker Schildarm I, wie im Bogen). Arrous Bogen gibt Leder, leicht SR 0,
  das Paket (Rüstungstabelle) und Keiras Bogen SR 1 – Fehler im Bogen, der Editor bleibt beim Paket. Die geladenen Archetypen
  danach mit Zustimmung wieder gelöscht.
- Arrous Kreatur 2 ist jetzt ein Tiergefährte (Falke „Rouharr“, Vertrauter). Relikte aus dem Relikt-Baukasten des GRW:
  Arrous Glefe und Eshis Alchemistenkoffer (je Bonus auf einen Schwerpunkt, 2 P.), Seleshas Zepter (Schwerpunkt Feuermagie:
  Schaden), Telkins Siegel (Verbesserter Widerstand geistig ×2 = GW +2, im Bogen unter „temp.“). Der Schwerpunkt-Bonus wirkt
  wie bei selbst gebauten Relikten im Würfeldialog. Die Datenseite prüft Kosten = Stufe der Ressource, Höchstzahl und
  Gegenstandsart. Tiais Wasserelementar steht nicht im GRW und bleibt Ressource mit Text.
- Schwächen, die in keinem Paket stehen, heißen nicht mehr „unbekannt“, sondern „eigene“ (eigene Schwächen sind erlaubt).

## Stand 63 (27.11.2026): Archetypen nur mit Text aus dem GRW

- Grundsatz des Projektinhabers: Was nicht im GRW steht, ist nicht wahr. Die selbst formulierten Kurzbeschreibungen der
  Archetypen sind entfernt (Datenseite und Dialog „Archetypen“); die Karten zeigen nur Werte aus dem Buch.
- Titel genau wie „Die Archetypen zur Übersicht“ (GRW S. 323): „Priester des Kahsrok“ (vorher „Kashrok“ nach dem Bogen,
  der „Kashrok-Kirche“ schreibt) und „seealbische Klingentänzerin“; der Test hält alle sieben Titel fest.
- Browsertest Stand 62: Arrous Falke „Rouharr“ als Begleiter, Glefe als Relikt mit +1 im Angriffsdialog, Telkins Siegel
  (GW 19); die beiden Testcharaktere danach mit Zustimmung gelöscht.

## Stand 64 (27.11.2026): Seitenangaben gegen den Text des GRW geprüft

Alle „GRW S. n“ im Quelltext (rund 350 Stellen, 95 verschiedene Angaben) mit dem Text der jeweiligen Buchseite abgeglichen.
Falsch und korrigiert:
- Traglast S. 165 → 181; Rüstungsträger/Starker Schildarm S. 123 → 137; Schmerzresistenz S. 74 → 73, Schmerzwiderstand → 137.
- Angriffswert = Kampffertigkeit + Attribute der Waffe S. 181 → 185 (6 Stellen); Schwerpunkt als Schwelle-1-Meisterschaft
  S. 89 → 92; allgemeine Meisterschaften S. 106/199 → 95/201; Meisterschaft gehört zu ihrer Fertigkeit S. 94 → 91, 95.
- Freie Zauber im Feinschliff S. 25 → 26, „danach auch ein niedrigerer Grad“ S. 223 → 200; Startsplitterpunkte S. 88 → 26.
- Mindestkosten eines Zaubers (1 erschöpfter oder kanalisierter Punkt) S. 194 → 195; Auslösezeit S. 194–195 → 222.
- Deckung S. 163 → 162; Lücke suchen S. 162 → 161; Kampfgetümmel S. 163 → 162 (Situationen S. 161–162, 170–171).
- Gefolgsmann mit Attributen 2 S. 78 → 77; Schwäche ablegen S. 84 → 83–84, 88; Rassen S. 33–37 → 32–37; Tierwerte S. 283–286.
- Testbeschriftungen: Initiative S. 154 → 157, Nahkampf S. 158–160 → 159–161, Splitterpunkte S. 200 → 80–81, Pausen
  S. 174/195 → 173–174/196, Heilen S. 165–167 → 119–120/173–174, Schaden S. 162–165 → 172–173; „PDF S.“ in
  pdfRulesVerification waren Buchseiten (jetzt „GRW S.“).
Ohne Beleg entfernt bzw. aus dem Paket: Ersatz-Seitenzahlen 84 (Schwächen), 314 (Sprachen), 75 (Ressourcen), wenn das Paket keine
Seite nennt – dann steht keine. Gefolge: „ab 1, 3 und 6 Punkten“ aus dem Paket (`freieZauberSchwellen`), Kosten mit GRW S. 78.
Kostenzeile: „Gratis: Heimat“ nur noch für die Kulturkunde der Heimat (vorher für alles mit 0 Punkten, z. B. Sprachen,
Schwächen, Priester); Schwächen ohne Kostenzeile.

## Stand 65 (27.11.2026): Seitenangaben zu den Grimoires geprüft, Zitate aus Erweiterungen entfernt

- Alle Seitenangaben zu Erweiterungen im Quelltext (28 Stellen: Die Magie, Bestienmeister, Die Götter) mit dem Text der
  Bücher abgeglichen (lokal, Werkzeuge/daten/*_lines.json.gz). Falsch war nur eine: Feinschliff des Kreatur-Baukastens
  (doppelte Merkmale) steht im Bestienmeister auf S. 59, nicht 58. Richtig: Die Magie S. 182–184, 186–191, 196–197, 197–207,
  203, 205–207, 207; Bestienmeister S. 15, 15–23, 50; Die Götter S. 171.
- Wörtliche Zitate aus Erweiterungen im Quelltext gefunden (Abgleich aller Zitate „…“ mit dem Text der Bücher) und durch
  eigene Worte bzw. den Verweis aufs Paketfeld ersetzt (FUNDAMENT 1.3): besitzer.ts (Ressource Golem), golem.ts (zwei
  Kommentare). Die übrigen Treffer stammen aus dem GRW (S. 74, 187).

## Stand 66 (29.11.2026): Fehler aus dem Praxistest mit sieben Archetypen auf 2000 EP

Alle sieben Archetypen aus dem GRW auf 2000 EP gesteigert, jeder in eine andere Richtung (Priester/Fels, Fernkampf/Tiere,
Klinge/Schild/Anführen, Alchemie/Heilung, Heimlichkeit/Schatten, Feuer/Kampfmagie, Kettenwaffen/Wasser/Schutz). Richtig waren:
Steigerungskosten und Höchstwerte je Heldengrad (GRW S. 87–88), Heldengrade bei 100/300/600 EP, freie Meisterschaften und
Zauber je erreichter Schwelle (GRW S. 92, 200) einschließlich niedrigerer Schwellen, Großmeister-Würfel (GRW S. 92),
Fokuskosten mit Erfolgsgraden (GRW S. 221–222), Wundabzüge mit Schmerzwiderstand, Sterbend verhindert Heilung, Ruhephase.
Behoben:
- Meisterschaftsdialog: Voraussetzungen wie „Stärke Priester“ sahen die Stärken des Charakters nicht (sie wurden dem
  Dialog nicht übergeben); Missionar (GRW S. 110) war damit auch für Priester gesperrt.
- Allgemeine Nahkampfmeisterschaften (GRW S. 95: „bei jeder Nahkampffertigkeit“) wurden auch bei Schuss- und Wurfwaffen
  angeboten; jetzt nach `gilt_fuer_refs` der Meisterschaftsgruppe.
- Protokoll, „Rückgängig“ und offene Proben-/Zauber-/Angriffsdialoge blieben beim Wechsel des Charakters stehen;
  „Rückgängig“ hätte den Spielstand des vorigen Charakters in den neuen geschrieben. Beim Wechsel wird jetzt geleert.
- Würfelprotokoll: „vs. KW 27“ bei jeder Probe mit Schwierigkeit, jetzt „gegen 27“.
- Schadensaufstellung: der Wuchtangriff-Bonus hieß „+ 6 EG“, obwohl es 6 Schadenspunkte aus 3 EG sind; jetzt „Wucht“
  bzw. „Bonus“.
- Wirkungsliste: Behinderung/Tick-Zuschlag nennen jetzt, ob sie für Rüstung oder Schild gelten (Starker Schildarm, GRW S. 137).

## Stand 67 (29.11.2026): Großmeister als Meisterschaft, Sparsamer Zauberer vorausgewählt, Hinweis bei Sterbend

- Großmeister ist eine Meisterschaft der Schwelle 4, die man wählt bzw. kauft (Entscheidung des Projekteigners; GRW S. 92
  „erhält … folgende Meisterschaft“ ist missverständlich formuliert, S. 201 „steht … zur Verfügung“). Bisher würfelte
  der Editor den zusätzlichen W10 automatisch ab 15 Punkten. Jetzt nur, wenn der Charakter die Meisterschaft Großmeister
  in der Fertigkeit hat (`hatGrossmeister`). Im Meisterschaftsdialog ist sie für jede Fertigkeit ab 15 Punkten wählbar:
  bei Magieschulen aus den allgemeinen Magiemeisterschaften (S. 201), sonst aus der Regel „Großmeister“ des Pakets (S. 92).
- Sparsamer Zauberer („immer 1 Punkt weniger“, GRW S. 201): Wirkung im Paket jetzt `gilt: immer` (wirkungen_erfassung.json);
  der Zauberdialog wählt Anpassungen mit `gilt: immer` vor, abwählbar.
- Ruhephase bei einem Zustand ohne natürliche Heilung (Sterbend): Karte zeigt „keine LP“, der Dialog sagt, dass keine
  Lebenspunkte heilen.

## Stand 68 (29.11.2026): Kreatur-Begleiter wächst mit der Ressource, Abweichungen der Bögen auf den Archetypenkarten

Online geprüft (Stand 67): Großmeister ab 15 Punkten für jede Fertigkeit wählbar; ohne die Meisterschaft 2 Würfel, mit ihr
Standard 3 (beste 2), Sicherheit 3 (bester), Risiko 5 (beste 2); Sparsamer Zauberer vorausgewählt; „keine LP“ bei Sterbend.
Weiter geprüft: Abrichtungen (Voraussetzung Dompteur aus dem Bestienmeister), Ressourcen mit EP (7 EP je Stufe),
Relikt-Punkte, Gefolgsmann-Assistent, Kauf mit Geld (Ablehnung bei zu wenig Geld), Schwächen, Verschnaufpause.
- Ressource Kreatur mit EP gesteigert: der Begleiter auf dieser Stufe zieht mit (bisher blieb er auf der alten Stufe,
  Potenzial und Kreatur-Wert stimmten nicht mehr). Im Assistenten ist eine nicht mehr vorhandene Stufe gekennzeichnet.
- Archetypenkarten nennen, wo der Bogen selbst von den Regeln abweicht (Paketfeld `bogen_werte.hinweise`): Arrou
  Leder, leicht SR 0 statt 1 (GRW S. 329 gegen S. 188), Telkin WGS des Wurfhammers ohne Tick-Zuschlag, Eshi Relikt ohne
  Schwerpunkt. archetypen.py prüft die SR von Rüstungen im Bogen.
- Test: Protokoll, Rückgängig und offene Probe werden beim Charakterwechsel geleert.
- Die gespeicherte Lebenspunkte-Leiste ist absichtlich länger als LP × 5: die Kästchen danach zählen für den Tod
  (`lpKaestchen`, Sterberegeln des Pakets). Kein Fehler.

## Stand 69 (29.11.2026): Mindestattribute, Heiltränke aus dem Gepäck, Auslösezeit aus Meisterschaften

- Mindestattribute (GRW S. 186: Waffen; S. 165: Rüstungen und Schilde) galten bisher nicht. Jetzt: der Fehlbetrag einer
  Waffe wird vom Angriff abgezogen und auf die WGS aufgeschlagen (Waffenkarte, Angriffsdialog); bei Rüstung und Schild
  kommt er auf Behinderung und Tick-Zuschlag. Werte aus dem Paket (`mindestattribute`, `mindest_staerke`).
- Heilen mit Heiltrank zeigt den Vorrat im Gepäck und zieht den benutzten Trank ab.
- Paket: Schnelle Reaktion senkt die Auslösezeit (neuer Bezug `ausloesezeit`, nicht die Zauberdauer); Bannende Hand und
  Effektive Bewegung gelten immer für ihren Zaubertypus (`zauber_typus`). Der Zauberdialog wählt sie vor, Typus-Wirkungen
  nur, wenn der Zauber den Typus hat.
- Meisterschaftsdialog: eine offene Voraussetzung (z. B. bevorzugte Magieschulen der Gottheit, die der Editor nicht
  erfasst) erscheint als „Prüft die Spielleitung“, nicht mehr als „✓ Erfüllt“.
- FUNDAMENT: Großmeister als gewählte Meisterschaft (Grundsatz 8), `bogen_werte.hinweise`, Bezug `ausloesezeit`.

## Stand 70 (30.11.2026): Lücken aus der GRW-Regelabdeckung, erster Block

Aus der Prüfliste „Regelabdeckung GRW“ (121 Regeln) die ersten Lücken im Spielmodus:

- Streiftreffer (GRW S. 161): statt des Schadensabzugs kann der Angreifer je angesagtem Manöver Betäubungsschaden nehmen;
  verursacht der Angriff ohnehin keinen Schaden, gilt nur das. Der Betäubungsschaden wird beim Angreifer eingetragen
  (Held und Begleiter).
- Fernkampf über die Reichweite (GRW S. 162): Entfernung im Angriffsdialog; je angefangene Grundreichweite 1 EG mehr,
  über die sechsfache Reichweite unmöglich. Reicht es nicht, geht der Schuss ins Leere (vor der Deckung geprüft).
  Paket: `kampfsituationen.reichweite`.
- Aktive Abwehr und Ausweichsprung (GRW S. 163–164): Knopf unter den Kampfwerten. Ausweichen, Parieren mit jeder
  geführten Nahkampfwaffe, Schild (beste Nahkampffertigkeit mit INT + STÄ), gegen Fernkampf und Zauber nur Ausweichen
  und Schild; KW mit Zähigkeit, GW mit Entschlossenheit. Die Probe läuft im Würfeldialog, der den erhöhten Widerstand
  bzw. die Schadensminderung zeigt; Merkmal Defensiv gibt EG dazu. Paket: `kampfsituationen.aktive_abwehr`,
  `kampfsituationen.ausweichsprung`.
- Patzertabellen (GRW S. 172, 199–200): nach einem verheerenden Misserfolg (Patzer oder ≤ −5 EG) wird im Angriffs- bzw.
  Zauberdialog auf die Tabelle gewürfelt (Zauberer: 2W10 + negative EG × Fokuskosten); das Ergebnis steht im Protokoll.
  Die Folgen trägt man selbst ein.
- Splitterpunkte (GRW S. 81): Splittergabe „Widerstand +3“ und „Neue Spielsitzung“ (zurück auf den Normalwert) in der
  Splitterpunkte-Karte. Verstärkte Mondgabe ab Heldengrad 2 (2 SP; Würfelgaben von Der Fels, Der Spieler, Blutiges
  Antlitz werden angewandt, die übrigen als Hinweis), geheime Gabe ab Heldengrad 4 als Hinweis. Paket:
  `verstaerkt.strukturiert`.
- Kanalisierte Zauber enden bei Bewusstlos oder Schlafend; ihr Fokus wird erschöpft (GRW S. 195–196).

## Stand 71 (30.11.2026): Patzerfolgen, alle Mondgaben, Resonanz, Widerstand als Wert

- Patzertabellen (GRW S. 172, 199–200): Die Folgen jeder Zeile stehen als Felder im Paket (`folgen`, von der Datenseite
  aus dem Wortlaut gelesen). Der Dialog würfelt den LP-Verlust mit, bei „einen der Zustände“ wählt der Spieler. Beim
  Abschließen wendet der Spielmodus an: Lebenspunkte, Zustände, Kampfposition Liegend, Beschädigung der Waffe
  (angeschlagen mit Malus, dann demoliert und unbrauchbar; „Repariert“ in der Waffenkarte), Zaubersperre bis zur
  Ruhephase. Ticks stehen im Protokoll. Weil die Einträge laut GRW Beispiele sind, gibt es „Folgen nicht anwenden“.
  Mit der Stärke Priester gilt die Priester-Tabelle (ohne Schaden, Glaubenskrise, Sperre bei „verderblich“).
- Mondgaben (S. 81–83): Alle zehn verstärkten und geheimen Gaben haben Art und Werte im Paket.
  - Im Würfeldialog: eigene Würfelgaben, Gunst des reichen Mannes (Würfel beiseitelegen, später als Vorgabe nutzen),
    geliehene Fertigkeitspunkte bzw. -wert (Freundschaft der Trabanten), mit Resonanz die geheimen Gaben eines
    Gefährten (Fels: Sicherheitswurf als Standardwurf, Spieler, Omen, Gunst-Würfel).
  - Im Schadensdialog: Geist der Gedanken (Schaden auf den Fokus, verstärkt bis 3 echte Punkte als Betäubung).
  - Im Zauberdialog: Geist der Gedanken (Kosten auf die LP, verstärkt verzehrt als erschöpft; geheim eines Gefährten:
    er trägt die Kosten).
  - In der Splitterpunkte-Karte: die übrigen Gaben mit ihrer Wirkung im Protokoll (Initiative, Ticks, Verleihen,
    Probenwiederholung); Segen der Mondkraft gilt für die nächste Ruhephase (2× bzw. 3× regenerieren); Blutiges
    Antlitz geheim verschiebt Wundabzüge zwischen Gefährten.
- Resonanz (S. 82, ab Heldengrad 3): Splitterpunkte überlassen (2 je Punkt) oder einen bekommen, Splittergabe eines
  Gefährten verstärken; selbst verstärkt bekommen: Probenbonus +5, Widerstand +5, Schadensminderung 8. Neues Modul
  `regelwerk/resonanz.ts`.
- Splittergabe Widerstand: wählt VTD, KW oder GW; der Wert steigt sichtbar bis „Probe vorbei“ und fließt in die
  Aktive Abwehr ein. Probenbonus und Schadensminderung kommen jetzt ebenfalls als Zahl aus dem Paket.
- Auslegung: Gaben eines Gefährten setzen voraus, dass auch der eigene Charakter Heldengrad 3 hat (Resonanz).

## Stand 72 (01.12.2026): Online-Prüfung von Stand 70/71, Testlücken

Online mit dem Archetyp Telkin Feuerfaust geprüft: Aktive Abwehr (KW 19 → 23, mit Splitterpunkt 24), Patzer im Zauber
(Priester-Tabelle, Zustände angewandt), Patzer im Kampf (Streitaxt angeschlagen, AT −3), Widerstand mit Resonanz (+5),
Blutiges Antlitz geheim, geheime Gabe Der Fels eines Gefährten. Gefundene Fehler, behoben:

- Aktive Abwehr mit einer beschädigten Waffe ohne Malus; eine demolierte Waffe stand noch zur Wahl (GRW S. 172).
- Meisterschaften mit Bezug „Aktive Abwehr“ (Verteidiger, Arkane Verteidigung II, Riposte) erschienen im Abwehrwurf nicht.
  Neu: Wurfart „abwehr“ für die situativen Boni (`regelwerk/wirkungen.ts`); der Würfeldialog nutzt die Fertigkeit der Abwehr.
- Freie Meisterschaften: die Schwellen 6/9/12/15 standen fest im Code (`utils/validation.ts`); jetzt aus dem Paket
  (`grwSchwellen()`), ohne Paket keine Plätze.
- Übernommener oder getragener Wundabzug steht in der Beschriftung des Würfeldialogs; Ausrüstungsbonus auf VTD mit Hinweis.

Tests: `regelabdeckung.test.tsx` für Regeln ohne eigenen Test (Triumph, Wundabzug nur aus echtem Schaden, Traglast, Rassen,
Vermögen, Heldengrade, Schwellen, freier Zauber, Zauber in zwei Schulen, Währung, Abwehr-Meisterschaften, beschädigte
Waffe). Jede umgesetzte Regel der Prüfliste nennt jetzt einen Test.

## Google AI Studio

Unverändert eine Vite-/React-App mit `metadata.json` im Wurzelordner; Import über „Import from GitHub“, Hosting über Cloud Run.
Neue Abhängigkeiten gibt es nicht. Die Regelpakete liegen in `public/` und werden zur Laufzeit geladen.


## Stand 73 (01.12.2026): Probenarten, Schaden von außen, Kampfsonderlagen

**Proben (GRW S. 17–21).** Im Würfeldialog Schnellwahl der Schwierigkeit (15–35 aus dem Paket) und die Probenarten
„Vergleichend“ (Ergebnis des Kontrahenten, Patzer/Triumph ±9 statt EG, Gleichstand-Hinweis), „Ich helfe“ (Schwierigkeit −5,
Beitrag ±1 je EG für den Hauptverantwortlichen) und „Erweitert“: erweiterte Proben bleiben im Spielzustand
(`erweiterteProben`), sammeln Fortschrittspunkte (1 + EG, misslungen −EG, verheerend alles verloren), zählen die Proben bis
zur Attributsumme und nehmen die FP eines Kontrahenten auf (vergleichende erweiterte Probe). `regelwerk/proben.ts`,
`components/play/Probenart.tsx`.

**Schaden von außen (GRW S. 174–178, 191).** Neuer Dialog „Umwelt, Gift, Krankheit“ unter + Schaden/+ Heilung:
Feuer, Sturz (Stufe aus der Höhe, freiwilliger Sprung), Hitze, Kälte (Kleidung, Spielleitung ±) mit Minderungsprobe,
Schaden und Zuständen (Hitze/Kälte nur einmal je Stufe); Ersticken, Überanstrengung, Verhungern; Gifte (Liste oder eigenes,
Giftwurf oder festes Ergebnis gegen KW, Stufe 1 + EG, Gegengift bis Giftgrad, „abgeklungen“); Ausdauertrunk; Krankheiten
(Infektionswurf, Ausbruch in der Startphase mit Zustand Krank, Zuständen und kanalisierten LP, Ruhephasen im Intervall,
Auskurieren mit Phasenwechsel, zweite Probe am Tag nicht schlimmer, Phase 0 = genesen). Die Krankheiten fehlten im
Datenbestand und kommen jetzt mit Buchtext über `kernregeln.py` ins Paket. `regelwerk/aussenschaden.ts`,
`components/play/AussenSchaden.tsx`.

**Kampfsonderlagen ohne Tickleiste (GRW S. 164–171, 198–199).** Umgebung im Zustandsbereich (Licht mit Lichtquelle und
Nebel, Wasser): Modifikatoren erscheinen in allen Würfeldialogen, bei Angriffen und Zaubern vorausgewählt, Licht bei Proben
nur angeboten, Wasser nur für STÄ/KON/BEW (Angriffe: Attribute der Waffe), nicht für Schwimmen. Ringend: Befreien mit
Athletik oder Akrobatik als vergleichende Probe, nach dem Sieg „Ringend aufheben“. Waffen: „Falsche Hand / zweite Waffe“
+2 WGS, entfällt mit „Kampf mit zwei Waffen“ in der Fertigkeit; Warnung bei zweihändiger Waffe mit Schild. Schaden
erleiden: „kontinuierliche Aktion“ öffnet danach Entschlossenheit gegen 10 + Schaden. Zauberdialog: Hinweis auf Zauber
verzögern (15 Ticks) mit der Meisterschaft; Überzahl: Koloss zählt wie seine Stufe. `regelwerk/kampflage.ts`
(`sonderlagen`), `components/play/Umgebung.tsx`.

Tests: probenarten, aussenschaden, kampfsonderlagen (25 neue). Paketfeld `helfer_*` heißt jetzt `hilfe_*` (Grimoire-Namenstest).

## Stand 74 (02.12.2026): Handwerk, Sammeln, Objekte, Strukturgeber, Ressourcen

**Werkstatt (Inventar → „Werkstatt“).** Herstellen (GRW S. 142–144): Gegenstand aus Katalog oder Inventar wählen,
Verbesserungen mit Kosten und Höchstwerten (Schaden, WGS, SR, Behinderung, Tick-Zuschlag, Last, Härte, Schwerpunkt-Bonus),
Qualität bis 6 (mit Meisterwerk 7), Schwierigkeit 20 + 2 × Q, FP 2 × Q, Preis und Materialkosten, Verfügbarkeit (je 2 Q eine
Stufe), Komplexität; Fälschen mit einfacher Qualität. Projekte laufen als erweiterte Probe mit dem Verlauf aus dem Paket
(misslungen −1 FP, knapp +1 FP gegen Material, verheerend alles verloren, herausragend halbe Zeit) und landen fertig mit den
geänderten Werten im Inventar. Alchemie (S. 144): Wirkungen, freie Stufe, zwei Wirkungen, Anwendungsarten. Strukturgeber
(S. 254–255): Widerstand und Zauberverankerung (dauerhaft oder einmalig), Artefaktqualität, Preise, Herstellung mit
Magieschule; fertige Strukturgeber geben GW/KW (nur der höchste Bonus, zusammen mit Relikten) und ihre Zauber erscheinen in
„Kampf & Magie“ mit Probe auf Arkane Kunde, einmalige werden nach dem Wirken verbraucht. Reparieren (20 + Q, knapp mit 2
Stunden mehr) hebt die Beschädigung auf; Einschätzen (Fälschung + 2 × Q). Kräuter suchen, Zutaten sammeln, Nahrungssuche
(S. 125) mit Ergebnis ins Inventar. Tür, Truhe, Mauer (S. 179–180): Beispiele und Härte der Materialien, Treffer minus Härte,
Stufen Unbeschädigt/Angeschlagen/Demoliert/zerstört. `regelwerk/handwerk.ts`, `features/inventory/Werkstatt.tsx`.

**Daten.** Die Wirkungstabelle der Kräuter, Zutaten sammeln, Nahrungssuche, die Härte der Materialien und die Beispielobjekte
fehlten im GRW-Datenbestand und kommen mit Buchtext über `kernregeln.py` ins Paket.

**Ressourcen und Schwächen.** Kernressourcen lassen sich bei der Erschaffung bis zur niedrigsten Stufe der Tabelle senken
(−2, GRW S. 24; Hinweis auf die Zustimmung der Spielleitung, Punkte werden frei). In der Steigerung gibt es „Belohnung der
Spielleitung (ohne EP)“ für Ressourcen (S. 75, 261; Feld `belohnungStufen`). Bei den Splitterpunkten: „Schwäche ausgespielt
+1 SP“ je Schwäche (S. 81, 83), auch über den Startwert hinaus.

**Zauber.** Affinität des Ortes +1 bis +3 im Zauberdialog (S. 198); bei Zaubern gegen die Verteidigung „Ziel im Nahkampf“ (Kampfgetümmel) und Deckung (zusätzliche EG) wie im Fernkampf (S. 162, 198).

Tests: handwerk.test.tsx (15). Hinweis: Grimoire-Eintragsnamen vermieden (Arten heißen intern `strukturgeber`/`einmalig`,
Anzeigenamen aus dem Paket).

**Nachtrag 03.12. (Online-Prüfung).** Die Werkstatt-Suche nennt die Art (Nahkampf/Fernkampf usw.), damit gleichnamige
Einträge unterscheidbar sind. Ein hergestellter Gegenstand trägt die verbesserten Werte, Preis und Verfügbarkeit auch in der
Beschreibungszeile (`beschreibungAngleichen`). Bestätigte Auslegungen: Resonanz ab eigenem Heldengrad 3; Gegengift „bis
Giftgrad n“ hebt die Giftzustände sofort auf.

## Stand 75 (04.12.2026): Gegenprüfung des GRW, Wirkungen gesichtet, Heilkunde, Sterbend, Wundabzüge

**Gegenprüfung.** Acht unabhängige Prüfer haben das GRW gelesen (1060 Regelkandidaten), weitere jeden Kandidaten dem Editor
zugeordnet: 181 Lücken, gebündelt als 43 neue Zeilen der Prüfliste; Heilkunde, Sterben und Wundabzüge standen zu Unrecht auf
„ja“. Datenstichprobe (50 Einträge gegen den Buchtext): alle Grundwerte richtig, 6 erkannte Wirkungen ungenau. Ergebnisse auf D:
unter `Pruefsuite/gegenpruefung_2026-12-04` (ohne Buchtext).

**Wirkungen gesichtet.** Alle 358 GRW-Einträge mit erkannten Wirkungen (Meisterschaften, Zauber, Stärken) gegen ihren Satz
geprüft; 165 Sätze über `wirkungen_erfassung.json` korrigiert (falsche Fertigkeiten, „bedingt“ ohne Beschriftung, Auren als
„beim Zaubern“, fehlende Obergrenzen, Werte statt Probenboni, SR-Ignorieren der Schadenszauber). Die Erfassung kennt jetzt die
Felder `bedingung` und `alle_proben`. Vier Sollwerte der Prüfmenge angepasst. Beispiele: Kühler Kopf hebt Malus aus Umständen
auf (kein Bonus auf alles), Zweite Identität nur Redegewandtheit, Tierfreund alle Proben mit Tieren, Eiliger Schutz senkt die
Auslösezeit.

**Heilkunde (GRW S. 139–141).** Im Heildialog eine Probe: Schaden versorgen gegen 20 + Wundabzug (Bonus 1 + EG für die
nächste Ruhephase, herausragend 1 LP sofort), Blutend/Sterbend/Verwundet gegen 20 + höchste Stufe (Stufe −1, +1 je 2 EG;
Lebensretter bzw. Wundarzt +1 je EG; Sterbend ohne LP: 1 LP; herausragend 1W6 LP), Zustände mit wirkendem Gift oder Krankheit
gesperrt, Fehlschläge richten Schaden an, knapp misslungen zählt nicht; eine Probe je Tag und Patient bzw. Zustand (Ruhephase
oder „Neuer Tag“ setzt zurück). Gift (20 + 2 × Grad) und Krankheit (20 + 2 × Grad, Auskurieren außer der Reihe mit Bonus, ohne
Verschlechterung; herausragend Phase −1) im Dialog „Umwelt, Gift, Krankheit“. Andere Wesen +5/+10 bei Begleitern. Daten:
neue Regel „Heilung mit Heilkunde“ mit Buchtext (kernregeln.py). `regelwerk/heilkunde.ts`, `components/play/HeilkundeProbe.tsx`.

**Sterbend (S. 169).** Knopf „Intervall verstrichen: −1 Gesundheitsstufe“ mit dem Intervall der Stufe (1 Tag, 1 Stunde,
15 Ticks; Paketfeld `intervall`).

**Wundabzüge (S. 157, 172)** wirken im Spielmodus auch auf Geschwindigkeit und Initiative.

**Ruhephase:** kanalisierte Zauber enden (GRW S. 14; Auslegung, vom Eigentümer bestätigt am 04.12.2026), ihr Fokus ist frei.

Tests: heilkunde.test.tsx (7); pausen- und Zauberwirkungs-Erwartungen angepasst.

## Stand 76 (04.12.2026): Regeln mit festen Werten

Alle Werte kommen als neue Felder `strukturiert` mit Belegsatz aus dem Paket (kernregeln.py, Helfer `_struk`).

**Proben (GRW S. 17).** Ohne Fertigkeitspunkte höchstens 0 EG (Triumph-EG bleiben; gilt für Proben und Angriffe, nicht für
geliehene Werte). Knapp misslungen: Knopf „Als misslungene Probe mit −1 EG werten“.

**Zaubern (S. 196–201, 73).** Schalter „ohne Geste“/„ohne Formel“ (−6, beide −12). Herausragend gelungen: einen Fokuspunkt
sparen (erschöpft oder verzehrt). Stabile Magie, Fokuskontrolle und „Nichts passiert“ senken die Zeile der Tabelle
„Verheerende Zauberauswirkungen“; unter der niedrigsten Zeile entfallen die Auswirkungen. Fehlschlag: verzehrter Fokus erst,
wenn der freie nicht reicht. `regelwerk/zaubervorgang.ts`.

**Stärken (S. 72–73).** Dämmersicht (Licht 2 Stufen besser, nicht ab Finsternis), Entfernungssinn (Reichweitenabzug −1 EG),
Natürliche Waffe (waffenlos echter Schaden, Schalter im Angriff), Lastesel (Traglast), Ausdauernd (Erschöpft halbiert,
Überanstrengung mit doppelter KON), Hitze-/Kälteresistenz (Stufe −1 im Dialog „Umwelt“). `regelwerk/staerkenfelder.ts`.

**Zustände (S. 168).** Blutend und Brennend: Knopf „15 Ticks verstrichen“ (3 LP je Stufe bzw. Stufe × 1W6), Brennend
zusätzlich „Löschen (10 Ticks): −1 Stufe“. Angsterfüllt erzwingt den Sicherheits-, Rasend den Risikowurf (Proben, Angriffe,
Zauber). Geblendet und Licht zusammen höchstens −12.

Tests: festeWerte.test.tsx (10); 739 grün ohne Bücher, 801 mit Grimoires und Falldateien; Build.

## Stand 76.1 (05.12.2026): Online-Prüfung von Stand 76

Mit einem Testcharakter (Selesha, ergänzt um die Stärken und Zustände) online geprüft: Blutend 2 (−6 LP), Brennend 2
(2W6) und Löschen (Stufe 2 → 1), Sicherheitswurf bei Angsterfüllt und Risikowurf bei Rasend (Probe und Zauber),
0-EG-Grenze ohne Fertigkeitspunkte, knapp misslungen als −1 EG, ohne Geste und Formel −12, Patzerzeile mit Stabiler Magie
eine Stufe tiefer, Ausdauernd (Erschöpft 2 zählt als 1, Überanstrengung mit doppelter KON), Hitzeresistenz (Stufe 3 → 2),
Finsternis mit Geblendet 4 auf −4 gedeckelt, Schalter für Natürliche Waffe. Korrektur: Der Lichtbonus nennt Dämmersicht nur
noch, wenn sie die Stufe tatsächlich verbessert hat (nicht in Finsternis).

## Stand 77 (06.12.2026): Schritt 4, kleine Lücken am Spieltisch

Alle Werte als Felder mit Belegsatz aus dem Paket (kernregeln.py, merkmal_werte.json). Neues Modul `regelwerk/spieltisch.ts`.

**Zaubern (GRW S. 193, 196).** Ohne Fertigkeitspunkt in der Magieschule keine Probe; reicht der freie Fokus nicht für die
Kosten ohne Erfolgsgrade, sperrt der Zauberdialog den Wurf (mit Hausregeln nur Warnung; Geist der Gedanken ausgenommen).

**Werte.** Größenklasse auf Heimlichkeit als vorausgewählter Modifikator im Würfeldialog (Tabelle S. 13; die Bögen der
Archetypen führen ihn nicht im Fertigkeitswert). Schwimmgeschwindigkeit 1 bzw. 2 im Abschnitt Umgebung, wenn Wasser gewählt
ist (S. 129). Angsterfüllt: −2 auf Entschlossenheit (leicht negativer Umstand, S. 114, 93).

**Alchemika (S. 144).** Höchstens KON + 2 hilfreiche Alchemika bis zur Ruhephase: Zähler beim Heiltrank, darüber gesperrt
(„wirkungslos“), die Ruhephase setzt zurück.

**Aktive Abwehr (S. 137–138).** Neue Regel mit Buchtext (fehlte im Datenbestand). Knapp misslungen: +1 auf den Widerstand und
Knopf für 1W6 Betäubungsschaden. Herausragend: 2 statt 3 Ticks; Schnelle Schildabwehr: 2 Ticks mit Schild. Verheerend:
Akrobatik 2W6 und liegend, Entschlossenheit −3 auf alle Proben bis Tagesende („Neuer Tag“ hebt auf), Nahkampf Patzertabelle,
Zähigkeit Erschöpft 3 bis zur Ruhephase (übersteht Verschnaufpausen).

**Kampf (S. 96–97, 160–161, 186).** Gelände schwierig/sehr schwierig halbiert bzw. drittelt die GSW (Umgebung). Schalter
Gelegenheitsangriff im Angriff: nur freie Manöver. Schildstoß mit jedem angelegten Schild (beste Nahkampffertigkeit + BEW + STÄ,
1W6+1, 7 Ticks, falsche Hand außer mit Kampf mit zwei Waffen bzw. Starker Schildarm I, nur freie Manöver). Zweihändige,
Vielseitige und Lange Waffen nicht als zweite Waffe, außer Doppelwaffen. Schildbrecher: Härte eintragen, Ergebnis angeschlagen
bzw. demoliert. Parierwaffe in der Nebenhand: Behinderung in Höhe der Stufe. Standfestigkeit (KW +3 gegen Positionswechsel) als
Hinweis an Rüstung und Aktiver Abwehr; Wattiert halbiert den Wuchtangriff-Bonus im Schadensdialog.

**Schadensarten (S. 175).** Schadensdialog mit Schadensart; Feuerresistenz u. ä. (Wirkung `schaden_gesenkt`) senkt den Schaden.

Nebenbei: Ein stufenbehafteter Zustand, der erneut kommt, steigt um die neue Stufe statt um 1 (GRW: Stufen werden addiert).

Tests: spieltisch.test.tsx (17); 756 grün ohne Bücher, 818 mit Grimoires und Falldateien; Build.

## Stand 77.1 (06.12.2026): Online-Prüfung von Stand 77

Mit einem Testcharakter (Selesha, ergänzt um Schild, Rüstung mit Wattiert und Standfestigkeit, Parierwaffe, vielseitige
Waffe, Feuerresistenz I, Schnelle Schildabwehr, Angsterfüllt) online geprüft: GSW im schwierigen Gelände 7 → 4,
Schwimmgeschwindigkeit, Angsterfüllt −2 auf Entschlossenheit, Sperre „Nicht genug Fokus“, Schildstoß nur mit freien Manövern
und falscher Hand, Gelegenheitsangriff, Vielseitig nicht als zweite Waffe, Parierwaffe Behinderung 1, Hinweise zu Standfestigkeit
und Wattiert, Aktive Abwehr mit Schild 2 Ticks und knapp misslungen +1 mit 1W6 Betäubung, Schadensdialog 10 → 6 (Wattiert −2,
Feuerresistenz −2). Korrektur: Eine verheerende Aktive Abwehr mit Zähigkeit galt als Nahkampf (Patzertabelle statt Erschöpft 3);
Nahkampf sind jetzt nur Kampffertigkeiten des Pakets ohne Fernkampf (`istNahkampffertigkeit`).

## Stand 78 (06.12.2026): Auswirkungen der Fertigkeiten (Schritt 5, Teil 1)

Nach jeder einfachen Fertigkeitsprobe zeigt der Würfeldialog den Kasten „Auswirkungen“ der erreichten Stufe (verheerend bis
herausragend) mit Fundstelle. Feste Folgen kommen aus der neuen Datenseite `Werkzeuge/regelpakete/auswirkungen_folgen.json`
(57 Folgen bei 21 Fertigkeiten, jede mit Belegsatz; das Werkzeug prüft Satz, Zahlen und IDs) und werden zu Knöpfen:
Schaden bzw. Betäubungsschaden (auch je negativem EG), Zustand (Erschöpft 2, liegend), Folgeprobe mit vorgegebener
Schwierigkeit (Akrobatik/Athletik gegen 20 + negative EG, Jagdkunst → Naturkunde 20), erneuter Versuch mit Malus (kumulativ,
ggf. nach 10 Ticks) und „merken“ für Boni und Mali mit Dauer (einmal, nächste Probe, Szene, Stunde, heute, 24 Stunden, bis
aufgehoben). Gemerkte Boni stehen im Spielbereich mit „aufheben“; im Würfeldialog werden Mali vorausgewählt, Boni zum Anklicken
angeboten; „einmal“ und „nächste Probe“ sind nach dem Wurf verbraucht; „Neuer Tag“ hebt die zeitlich begrenzten auf.
„Knapp misslungen“ mit Gelingen (Akrobatik, Athletik, Entschlossenheit, Schwimmen, Tierführung, Überleben, Zähigkeit) zeigt
„Das Vorhaben gelingt trotzdem“. Ohne feste Werte (Einstellung, Geld, Fortschrittspunkte, Sperren) bleibt es beim Text; das folgt
mit den Abläufen in Stand 79. Neues Modul `regelwerk/auswirkungen.ts`.

Tests: auswirkungen.test.tsx (7); 764 grün ohne Bücher, 826 mit Grimoires und Falldateien; Build.

## Stand 78.1 (06.12.2026): Online-Prüfung von Stand 78

Mit Eshi online geprüft: Athletik knapp misslungen (gelingt trotzdem, 1 Schaden), misslungen (Folgeprobe Athletik gegen 22 bei
−2 EG öffnet sich mit dieser Schwierigkeit), Wahrnehmung knapp misslungen (erneuter Versuch setzt −3), Entschlossenheit
verheerend (Erschöpft 2), Heimlichkeit verheerend (−5 für die Szene gemerkt, bei der nächsten Heimlichkeit vorausgewählt),
Geschichte & Mythen herausragend (+3 einmal, bei Darbietung angeboten). Korrektur: Ein einmaliger gemerkter Bonus wurde schon
beim Wurf ausgetragen und fehlte dadurch im angezeigten Ergebnis; jetzt wird er erst beim Schließen des Dialogs verbraucht.
Test in auswirkungen.test.tsx.

## Stand 79 (06.12.2026): Abläufe einzelner Anwendungen (Schritt 5, Teil 2)

Im Würfeldialog des Helden steht bei Fertigkeiten mit festem Ablauf die Zeile „Anwendung“. Die Abläufe kommen aus der neuen
Datenseite `Werkzeuge/regelpakete/anwendungen_folgen.json` (21 Abläufe bei 11 Fertigkeiten, jede Angabe mit Belegsatz aus dem
Anwendungstext; das Werkzeug prüft Satz, Zahlen und IDs und löst „wie Athletik“ u. Ä. auf; Paketfeld `anwendungen_strukturiert`):
Schwierigkeit nach Tabelle (Balancieren, Kraftakt, Klettern, Hindernisse, Spuren verfolgen, Umschiffen, Schlösser mit
benötigten FP), Springen mit Weite (frei bis zur halben Größenklasse, +5 je 50 cm) und Anlauf (+1 je Meter, höchstens +5),
erweiterte Proben mit Fortschrittspunkten aus Höhe oder Strecke (Klettern 3 m, Tauchen 3 m, Spuren ½ km) und eigenem
Fortschritt je Stufe (knapp misslungen beim Klettern 1 FP und 1 Schaden statt 0 FP), Luft anhalten (KON × 30 Sekunden, dann
Proben ab 15, je +5), Artefakt identifizieren (23 + 2 × Qualität, nur mit der Meisterschaft Artefaktkunde). Nach dem Wurf zeigt
der Kasten den Text der Anwendung mit ihren Folgen, neu auch als Ergebnis (Preis beim Handeln 5 % + 5 % je EG bis 50 %,
Tagesrationen bei der Nahrungssuche, Strecke und Zeit beim Schwimmen, Tage bei der Wettervorhersage); Handeln und Feilschen
läuft als vergleichende Probe. Neu im Paket: Regel „Interaktion und Einstellung“ (GRW S. 145–146, im Datenbestand fehlend) mit
der Tabelle Einstellung (−8 bis +8) und den sozialen Konflikten; bei Anführen, Diplomatie, Empathie und Redegewandtheit lässt
sich die Einstellung des Gegenübers als Modifikator wählen. Neues Modul `regelwerk/anwendungen.ts`.
Noch offen: Reisekosten und Zonen der Überlandreisen (GRW S. 152–154).

Tests: anwendungen.test.tsx (10); 775 grün ohne Bücher, 837 mit Grimoires und Falldateien; Build.

### Stand 79.1 (06.12.2026): Fortschrittspunkte nicht unter null

Online-Prüfung von Stand 79: Ein misslungener Kletterversuch mit −3 EG bei 0 Fortschrittspunkten trug „0 → −3 FP“ ein. Verlieren
kann man nur vorhandene Punkte; der Stand einer erweiterten Probe sinkt jetzt höchstens auf 0 (gilt auch für die allgemeine
Regel). Geprüft online: Springen (Weite 3,5 m bei GK 5 → 25, Anlauf 3 m → +3), Klettern (10 m → 4 FP, eigener Fortschritt),
Handeln und Feilschen vergleichend (EG 2/3/4 → 15/20/25 %), Einstellung (Freundlich → +6), Artefakt identifizieren
(mit und ohne Artefaktkunde).

## Stand 80 (07.12.2026): Überlandreisen

Das Kapitel „Durch weglose Wildnis: Regeln für Überlandreisen“ (GRW S. 151–156) fehlte im Datenbestand. Es steht jetzt als Regel
im GRW-Paket: Buchtext und Werte in der neuen Datenseite `Werkzeuge/regelpakete/ueberlandreisen.json`, geprüft in
`kernregeln.py` (jede Zone, jede Tagesleistung, jede Anwendung gegen den Buchtext). Darin: Reisegeschwindigkeit, Gewaltmarsch
(+50 % Strecke, Zähigkeit gegen die Zone, +5 je weiterem Tag), Reisekosten (25/50 Kupferstücke je Reisendem und Tag, Passage 1 Lunar,
Vermögen ab 1 bzw. 2), Selbstversorgung (5 % je Punkt aus höchster Jagdkunst und Naturkunde; Sparsame Reise 10 %), sechs Zonen mit
Schwierigkeit, Versorgung, Tagesleistung und Ereignistabelle, Wildnisführung, Lagerbereitung.

Editor: Unter „Umgebung“ lässt sich die Zone der Reise wählen. Dann stehen dort Schwierigkeit, Versorgung und Tagesleistung, Knöpfe
für Wildnisführung, Lagerbereitung, Gewaltmarsch und Nahrungssuche (öffnen den Würfeldialog mit Anwendung und Schwierigkeit der Zone),
ein Ereigniswurf (1W10 nach der Tabelle der Zone), Tagesleistung nach Reisendem, Gewaltmarsch und schlechten Umständen sowie
Reisekosten mit Selbstversorgung (Vorschlag: eigene Fertigkeitspunkte) und Vermögen. Gewaltmarsch misslungen gibt Erschöpft 1 + 1 je
negativem EG und 5 Betäubungsschaden; diese Erschöpfung durch Reisen baut sich nicht durch Pausen ab, sondern mit dem Knopf
„Ein Tag Rast“ um 1 Stufe je Tag. Neues Modul `regelwerk/reisen.ts`.

Nicht umgesetzt (Spielleitung): Einsatz der Erfolgsgrade bei Wildnisführung und Lagerbereitung (nur als Text), Ereignisse selbst.

Tests: reisen.test.tsx (8).

## Stand 81 (07.12.2026): Koordinieren, Aufführung, Hinterhalt

Online-Prüfung von Stand 80 ohne Befund (Zone Wildnis: 25/20/−5 km, Tagesleistung 20 bzw. 30 km mit Gewaltmarsch, Kosten 12 × 25 =
300 Kupferstücke −10 % Selbstversorgung, Ereigniswurf, Wildnisführung mit Zonen, Gewaltmarsch Tag 2 gegen 30, EG −4 → Erschöpft 5
durch Reisen, „Ein Tag Rast“ → 4).

Weitere Abläufe aus der Datenseite `anwendungen_folgen.json`:
- Koordinieren (Anführen, GRW S. 104): Schwierigkeit 20 + Anzahl der Verbündeten, Ergebnis Bonus +1 (herausragend +2) für jeden
  koordinierten Verbündeten, verheerend −2 für den Unterstützten.
- Aufführung (Darbietung, GRW S. 108): Grundschwierigkeit 20, Einstellung des Publikums wählbar, Aufwand einfach/gewöhnlich/komplex;
  gelungen W10 Kupfermünzen je EG (Knopf zum Würfeln) und +3 auf soziale Fertigkeiten, beides mit dem Faktor des Aufwands
  (kaufmännisch gerundet, GRW S. 11).
- Hinterhalt (Anführen oder Heimlichkeit, GRW S. 158): vergleichende Probe gegen Wahrnehmung, 5 Minuten; gewonnen: der Überraschte
  addiert 10 Ticks zur Initiative. Die Regel „Hinterhalt und Überraschung“ trägt den Ablauf jetzt als Anwendung; Meisterschaft
  Hinterhalt (S. 121) mit Feld `hinterhalt`: allein +3, mehr weitere Teilnehmer als doppelte Ausstrahlung je −1.
Schlachtplan hat im GRW keinen festen Ablauf (nur Einsatzbereich von Anführen, S. 103).

Tests: anwendungen.test.tsx (+3).

## Stand 82 (07.12.2026): Startausrüstung, Reserven, Gruppierte Fertigkeiten

- Startausrüstung (GRW S. 26, im Datenbestand fehlend): neue Regel aus der Datenseite `Werkzeuge/regelpakete/startausruestung.json`.
  Im Inventar unter dem Startvermögen: „Grundausstattung eintragen“ (robuste Kleidung, Decke, Wasserschlauch, Essgeschirr, Feuerstein
  und Stahl, 3 Marschrationen; dazu nach Wahl 5 Fackeln oder Lichtquelle mit Lampenöl; kostenlos, Gegenstände mit Werten aus dem Paket, robuste
  Kleidung und Lampenöl ohne Paketeintrag). Gegenstände lassen sich als Handwerkszeug (zusammen höchstens 35 Lunare) oder als
  freie Waffe (höchstens 10 Lunare) zählen; Überschreitungen sperrt der Editor (mit Hausregeln Warnung).
- Verfügbares Geld (GRW S. 77): Spalte der Vermögenstabelle; „Reserven angreifen“ legt den Betrag in den Geldbeutel, Hinweis auf
  einmal im Jahr und drei Monate Lebensstil eine Stufe tiefer (Feld `reserven` an der Ressource).
- Gruppierte Fertigkeiten (GRW S. 93): Darbietung, Edelhandwerk, Handwerk. Im Würfeldialog wählt man die passende Meisterschaft im
  Schwerpunkt der Probe (Geselle, Fachmann, Meister mit Notiz zum Schwerpunkt); ohne höchstens 1 EG, mit Geselle 2, Fachmann 3,
  Meister beliebig viele. Die EG eines Triumphs zählen voll (`egBegrenzen` in `regelwerk/proben.ts`).
Neue Module `regelwerk/startausruestung.ts`, `regelwerk/gruppiert.ts`.

Tests: startausruestung.test.tsx (7).

## Stand 83 (07.12.2026): Handel, Herstellung, Zeitraum erweiterter Proben

- Handel (GRW S. 110, 132): Feilscher senkt beim Kaufen im Inventar den Preis um 10 % (Feld `haendlerpreis_prozent`, kaufmännisch
  gerundet). Schwarzmarkt: beim Handeln und Feilschen lässt sich „Schwarzmarkt“ ankreuzen, dann 10 % + 10 % je EG (Feld
  `handeln_schwarzmarkt`). Investition: neuer Ablauf bei Diplomatie, nur mit der Meisterschaft Investor (Probe gegen 35 nach drei
  Monaten; Gewinn 5 % + 5 % je EG, knapp Geld zurück, −5 % je negativem EG, verheerend alles verloren).
- Herstellung (GRW S. 103, 111–112, 141–143): Qualitätsgrenze nach Geselle (2), Fachmann (4), Meister (6); ohne Geselle nur Qualität 0
  (mit Hausregeln Warnung). Meisterwerk gibt eine Stufe dazu, die Schwierigkeit, Material und FP nicht erhöht (bis 7). Sparfuchs:
  Material ein Viertel. Effizienz: drei Proben am Tag (je Probe 1/3 Tag). Wunderarbeiter: −3 auf die Probe, halbe Zeit. Geschickte
  Rettung: bei verheerendem Ergebnis Material (2 × Qualität Lunare, mindestens 5) statt Verlust der Arbeit, nur −EG an FP. Negative
  Qualität: einstellbar statt Verbesserungen (leichtere Probe, Preis −10 % je Stufe). Improvisieren: neue Regel „Improvisierte
  Gegenstände“ (GRW S. 143, im Datenbestand fehlend): Probe gegen 20, 15/30/60 Minuten, Qualität −2, Einsätze 1 + EG.
  Alchemie mit denselben Meisterschaften (Grenze, Meisterwerk, Sparfuchs, Effizienz).
- Erweiterte Proben (GRW S. 19): Zeitraum je Einzelprobe beim Anlegen (aus der Anwendung vorbelegt, z. B. Klettern 1 Minute);
  angezeigt mit „bisher n × Zeitraum“; Projekte der Werkstatt mit Zeitraum je Probe.
- Zauber verzögern (15 Ticks) bleibt bei der Tickleiste.
Neues Modul `regelwerk/handel.ts`.

Tests: handwerk.test.tsx (+2), anwendungen.test.tsx (+4).

## Stand 84 (07.12.2026): Merkmale von Kreaturen

Beim Würfeln der Begleiter (Tiere, Wesen, Untote, Golems; nicht Gefolge, das als Mensch würfelt) wirken die Merkmale aus dem
Werteblock (GRW S. 263–265, Felder `strukturiert` an den Monstermerkmalen; neue Regel „Erläuterung der Werteangaben“, im Datenbestand
fehlend):
- Risiko- und Sicherheitswurf nur mit Taktiker, sonst nur Standardwurf (Proben, Angriffe, Zauber).
- Dämmersicht (Licht 2 Stufen besser, nicht in Finsternis) und Dunkelsicht (keine Lichtabzüge) statt der Stärken des Helden.
- Erschöpfungsresistenz senkt Erschöpft um ihre Stufe; Schmerzimmunität: keine Wundabzüge; Schmerzresistenz: 1 weniger.
- Resistenz gegen eine Schadensart senkt den Schaden um ihre Stufe, Verwundbarkeit verdoppelt ihn vor der Schadensreduktion
  (Schadensdialog der Begleiter).
- Feigling: verliert das Wesen eine Gesundheitsstufe, erscheint die Entschlossenheit-Probe gegen 15, 20 bzw. 25.
- Konzentrationsstärke: +3 auf Entschlossenheit als wählbarer Bonus, wenn die Konzentration gestört wird.
Neue Module `regelwerk/kreaturmerkmale.ts`, `context/KreaturContext.tsx`.

Tests: kreatur.test.tsx (4).

### Stand 84.1 (07.12.2026): Grundausstattung nicht doppelt

Online-Prüfung von Stand 82–84 (Testfigur Eshi): Grundausstattung, freie Waffe (Dolch 3 L angenommen, Leichte Armbrust 20 L gesperrt),
Reserven (Vermögen 2: 40 Lunare), Werkstatt (Handwerk ohne Geselle höchstens 0, Alchemie mit Geselle höchstens 2), Feilscher beim Kauf
(Breitschwert 9 statt 10 L), Bär als Begleiter nur mit Standardwurf. Befund: Archetypen bringen die Grundausstattung schon mit; der Knopf
„Grundausstattung eintragen“ erscheint jetzt nur, wenn noch nicht alle festen Teile im Inventar stehen.

## Stand 85 (07.12.2026): Systemanpassungen

Die Spielvarianten von GRW S. 262 sind je Charakter wählbar (Einstellungen → Allgemein → „Systemanpassungen“; laut Regelwerk in
Absprache mit der ganzen Gruppe). Neue Regel „Systemanpassungen“ (im Datenbestand fehlend) mit `strukturiert.anpassungen`: je Anpassung
`aenderungen` (Pfade in den Daten anderer Regeln) und `wirkungen` (Felder für einzelne Module), alles mit Belegsätzen.
- Die Änderungen wirken als Überlagerung des Katalogs (`regelwerk/systemanpassungen.ts`, `aktiverKatalog()` in `bruecke.ts`):
  jedes Modul, das die Regeldaten liest, sieht die geänderten Werte, das Paket selbst bleibt unverändert.
- Nur gewöhnliche Sterbliche: keine Splitterpunkte, kein Mondzeichen (Auswahl entfällt; die gespeicherte Wahl bleibt erhalten).
- Wer blutet, stirbt: Gesundheitsstufe Schwer verletzt entfällt (Abenteurer und Begleiter, LP-Leiste kürzer), Ruhephase heilt
  einfache KON, Heiltränke kosten das Zehnfache; Hinweis in der Rast zu Blutend/Verwundet und Wundfieber.
- Kein Erbarmen: beide zusammen.
- Magie ist überall!: Fokus (MYS + WIL) × 4, Zauberschwellen eine Stufe tiefer, Zauber-EP halbiert (kaufmännisch gerundet),
  Ruhephase WIL × 4, kostenlose Magieschule mit 6 Punkten bei der Erschaffung, Patzertabelle 2 Stufen tiefer.
  Nur als Text in der Wahl: Fokus der Gegner, Tabelle Magie und Umwelt, Heilungsmagie nur mit Erlaubnis.
- Nebenbei: LP gesamt und „Göttliche Gnade“ rechnen mit der Zahl der Gesundheitsstufen aus dem Paket statt mit 5.

Tests: systemanpassungen.test.tsx (6).

### Stand 85.1 (07.12.2026): abgeleitete Werte mit Systemanpassungen

Online-Prüfung (Testfigur Selesha, Kein Erbarmen + Magie ist überall!): LP-Leiste 28 statt 35 (vier Stufen), Ruhephase +2 LP und
+12 FO, Rast-Hinweis und Wahl in den Einstellungen wie vorgesehen. Befunde: Der Fokus blieb bei 24, weil die abgeleiteten Werte den
Katalog ohne Überlagerung lasen (`bruecke.ts` las die Variable statt `aktiverKatalog()`); die Splitterpunkte standen auf 5 von 0.
Jetzt lesen alle Funktionen der Brücke den überlagerten Katalog, und mit „Nur gewöhnliche Sterbliche“ wird der Stand der
Splitterpunkte auf 0 gesetzt.

### Stand 85.2 (07.12.2026): Systemanpassungen werden gespeichert

Online-Nachprüfung von 85.1: Nach dem Neuladen war die Wahl verschwunden, weil das Laden aus dem Browser-Speicher, das Wechseln des
Charakters (`LOAD_STATE`) und der Import nur bekannte Felder übernehmen. `systemanpassungen` steht jetzt in allen drei Listen.
Test: systemanpassungen.test.tsx (7).

## Stand 86 (09.12.2026): Tiergestalt

Verwandlung in Tiergestalt nach GRW S. 218–219 im Spielmodus (Reiter Spielen, rechte Spalte). Neue Regel
`grw:regel:magie-regeln:tiergestalt` (im Datenbestand fehlend) mit `strukturiert`: Formen je Zauber (Kleintier-, Tier-, Vogel-,
Bestienform; Typus, Größenklasse, Monstergrad als Einzelgegner nach S. 265, flugfähig über das Merkmal Fliegend), anteiliger
Schaden, Ausrüstung bis Last 6, Geste und Formel fehlen, Mondzeichen bleibt, Optionalregel „Werteveränderungen in Tiergestalt“.
- Wesen aus allen geladenen Paketen (auch Grimoires), gefiltert nach der Form.
- Beim Verwandeln geht der Schaden des Helden anteilig auf das Wesen über (kaufmännisch gerundet), die Leiste des Helden ruht;
  bei der Rückverwandlung umgekehrt. Schaden und Betäubung der Tiergestalt werden auf der Karte geführt.
- Im Zauberdialog sind „ohne Geste“ und „ohne Formel“ in Tiergestalt vorgewählt.
- Optionalregel auf Wunsch: Attribute, abgeleitete Werte, Fertigkeiten, Meisterschaften, Merkmale (ohne Feenblut, Geist, Untot,
  Feigling, Taktiker) und Angriffe vom Tier, geistige Werte und Magieschulen vom Helden; übrige Fertigkeiten als Entscheid der
  Spielleitung markiert.
Offen: Die Werte der Optionalregel stehen auf der Karte, ersetzen aber nicht die Werte auf dem Bogen und in den Würfeldialogen.
Tests: tiergestalt.test.tsx (9).

## Stand 87 (09.12.2026): Kanalisierte Zauber, Immunitäten der Kreaturen

Kanalisierte Zauber nach GRW S. 195–196 (Regel „Kanalisierte Zauber“ jetzt mit `strukturiert`):
- Wirkungsweite je Zauber MYS + 10 m in der Übersicht der kanalisierten Zauber.
- Erreicht der Held Verletzt, Schwer verletzt oder Todgeweiht, während Zauber kanalisiert sind, erscheint die Probe auf
  Entschlossenheit gegen 15 (Gelingen: 1 Zauber + 1 je EG bleiben; Misslingen: alle enden) mit Würfelknopf.
- Mit Schlafend oder Bewusstlos: Hinweis und „Alle beenden“.
- Im Zauberdialog: Hinweis, wenn derselbe Zauber schon kanalisiert ist (keine Stapelung auf dasselbe Ziel).
Immunitäten der Kreaturen (GRW S. 264): Betäubungsimmunität (Bewusstlos, Schlafend) und Körperlos (Blutend, Fallschaden) –
solche Zustände sind bei Begleitern nicht wählbar und wirken nicht; Giftimmunität wird angezeigt.
Tests: kanalisiert.test.tsx (5).

## Stand 88 (09.12.2026): Meisterschaften beim Angriff, mehrere Ziele

- Meisterschaften der Fertigkeit, mit der angegriffen wird, wirken im Angriffsdialog (Daten in `strukturiert` bzw.
  `wirkungen_strukturiert`): Unerbittlich verleiht Scharf 2 bzw. 3 oder erhöht ein vorhandenes Scharf um 1 bzw. 2 (nur Nahkampf);
  Gezielte Treffer / Gezielte Schüsse ignorieren Schadensreduktion im Schadenswurf (Gezielte Schüsse II insgesamt 3, nicht
  zusätzlich zu I); Belagerungsschütze lässt die Deckung eine Stufe niedriger zählen.
- Mehrere Ziele (GRW S. 160): Bei einem Manöver mit weiteren Zielen (z. B. Rundumschlag) wählt man, wie viele weitere Ziele
  getroffen wurden; EG für die übrigen Meisterschafts-Manöver und für freie Manöver zählen dann je Ziel
  (`manoever_regeln.mehrere_ziele`).
Offen: Kampf mit zwei Waffen (abwechselnde Angriffe, halbierte WGS) und Kampf gegen Kolosse hängen an der Tickleiste.
Tests: kampfmeisterschaften.test.ts (5).

## Stand 89 (09.12.2026): Meisterschaften mit Einsatz oder Wahl, Strukturgeber herstellen

Meisterschaften (GRW S. 103–137), Daten in `wirkungen_strukturiert` (`einsatz`) bzw. `strukturiert`:
- „Begabter …“ (17 Meisterschaften): Splitterpunkt nachträglich ausgeben, Bonus in Höhe des Attributs – als Knopf im
  Splitterpunkte-Bereich des Würfeldialogs nach dem Wurf; nicht mehr unter den situativen Boni (dort ging es ohne Splitterpunkt).
- Wahrsager: nach gelungener Probe gegen 20 Bonus 1 + 1 je EG für einen späteren Wurf vormerken (24 Stunden, einmal).
- Dickschädel: Hinweis bei Benommen/Bewusstlos, dass die Dauer halbiert ist (Erschöpft in 15 Minuten gab es schon).
- Tierkenner, Jäger (Typus aus der Liste), Jäger des Übernatürlichen/Sagenhaften, Feind (freie Art): Wahl bei der Meisterschaft
  im Charakterbogen; schon gewählte Typen sind gesperrt; der situative Bonus nennt die Wahl.
Strukturgeber und Schriftrollen herstellen (GRW S. 254–255):
- Voraussetzungen formal geprüft (Zauberfinger in Bann- oder Schutzmagie; Kenntnis des Zaubers und eine der Meisterschaften),
  mit Hausregel-Sperre.
- Fortschrittspunkte je Magieschule (Kosten × 2 je Wirkung, wie im Beispiel des Buchs), Wahl der Schule je Probe im Projekt.
- Zeit je Probe (halber Tag bzw. 1 Stunde), halbe Zeit bei herausragendem Gelingen, Fokus je Probe aus Widerstand und
  Zauberkosten, bei verheerendem Ergebnis Wurf auf die Patzertabelle der Zauberer.
Offen: Willensanstrengung (30 Ticks) und Vorsicht II (Fallen entschärfen) bleiben Hinweise.
Tests: meisterschaftseinsatz.test.tsx (5), strukturgeber.test.ts (3), situativ.test.tsx angepasst.

### Stand 89.1 (10.12.2026): Fokus in Tiergestalt

Online-Prüfung der Stände 86–89 (Testfigur Selesha): Tiergestalt (Wolf, Schaden 5/18 → 10 von 35 beim Helden), Hinweis zur
Entschlossenheit nach Verletzt mit Würfeldialog, Wirkungsweite, Voraussetzung beim Strukturgeber wie vorgesehen. Befund: Die Werte der
Optionalregel zeigten den Fokus ohne Stärken (14 statt 24). Jetzt steht dort der Höchstwert des Helden.

### Stand 89.2 (10.12.2026): Befunde der Prüfung mit einer Testfigur

Testfigur „Test Meisterschaften“ (Keira mit Unerbittlich, Belagerungsschütze, Gezielte Schüsse I, Gezielte Treffer, Rundumschlag,
Begabter Späher, Wahrsager, Tierkenner, Feind; Morgenstern und Kurzbogen). Online in Ordnung: Scharf 3 (Morgenstern, ein Würfel),
2 SR ignoriert, Deckung schwer zählt wie leicht, weitere Ziele bei Rundumschlag, Begabter Späher (+4 für 1 SP), Weissagung
(Bonus 1 + 4 EG = 5, im nächsten Wurf angeboten). Befunde und Korrekturen:
- Mit mehreren Zielen ließen sich freie Manöver über die EG hinaus verteilen (4 von 2 EG): Ein Punkt kostet jetzt je Ziel.
- Wahrsager stand zusätzlich als situativer Bonus +1 in allen Würfen: Die Wirkung trägt im Paket jetzt `einsatz.weissagung`.
- Die Weissagung blieb nach dem Einsatz 24 Stunden stehen: Vorgemerkte Boni mit `einmal` werden beim Einsetzen verbraucht.
- Die Wahl bei Tierkenner, Jäger und Feind stand nur in der Fertigkeitenzeile, nicht in der Liste „Gelernte Fähigkeiten“: jetzt dort.

### Stand 89.3 (10.12.2026): gewählte Art im situativen Bonus

Online-Nachprüfung von 89.2: Wahl bei Tierkenner (Hundeartiger) und Feind (Orks) in „Gelernte Fähigkeiten“ gespeichert; Wuchtangriff
mit drei Zielen bei 1 verbleibenden EG gesperrt; Wahrsager nicht mehr als situativer Bonus; neue Weissagung nach dem Einsetzen
verbraucht. Befund: Der situative Bonus fand die Wahl nicht, weil der Name am Charakter die Schwelle trägt („Tierkenner (S1)“) –
jetzt Vergleich über die ID der Meisterschaft. Test: meisterschaftseinsatz.test.tsx (6).

## Stand 90 (11.12.2026): Willensanstrengung, Vorsicht II, Werte der Tiergestalt im Bogen

- Willensanstrengung (GRW S. 115): Knopf im Splitterpunkte-Bereich des Spielmodus – 1 Splitterpunkt, +3 auf Proben mit Willenskraft
  für 30 Ticks als vorgemerkter Bonus; beim Beenden („vorbei“) kommt Erschöpft 1 für eine Stunde dazu. Kein situativer Bonus mehr.
- Vorsicht II (GRW S. 128): Fallen entschärfen als erweiterte Probe (Anwendung „Beispielhafte Fallen“). Ohne die Meisterschaft scheitert
  die Probe bei einem Misserfolg; mit ihr kostet ein Misserfolg 1 Fortschrittspunkt, gescheitert erst ohne Punkte.
- Tiergestalt mit der Optionalregel (GRW S. 218–219): Bogen und Würfeldialoge nutzen die körperlichen Attribute, GSW, VTD, SR, KW,
  Größenklasse und Fertigkeiten des Tieres; Magieschulen und andere Fertigkeiten behalten die Werte des Helden, LP führt die Karte.
Tests: stand90.test.ts (4).

### Stand 90.1 (11.12.2026): Befunde der Prüfung mit einer Testfigur

Testfigur „Test Stand 90“ (Selesha mit Willensanstrengung, Vorsicht I/II, Tierform). Online in Ordnung: Willensanstrengung (5 → 4 SP,
+3 im Würfeldialog für Entschlossenheit angeboten, „vorbei“ setzt Erschöpft für eine Stunde); Falle entschärfen mit Vorsicht II
(3 → 2 FP, Probe läuft weiter) und ohne (gescheitert); Wolf mit Optionalregel (BEW 4, STÄ 3, VTD 20, KW 18, Heimlichkeit 15 im
Würfeldialog); gruppierte Fertigkeit (Darbietung ohne Gesellen: höchstens 1 EG, Triumph +3 dazu); Systemanpassungen „Wer blutet,
stirbt“ (35 → 28 LP, Heiltränke 50 L und 100 L) und „Magie ist überall!“ (Fokus 24 → 38, Zauber-EP halbiert). Befunde und Korrekturen:
- Die Werte der Tiergestalt standen auch im Charakterbogen (Erschaffung/Steigerung) und hätten dort Punkte verfälscht: Jetzt gelten
  sie nur im Spiel, im Kampf und in den Würfeldialogen (`App.tsx`).
- Beim Scheitern zeigte der Knopf „2 → 0 FP, gescheitert“, eingetragen wurden 2 FP: Jetzt steht dort nur „gescheitert“.
- Der Hinweis zur gruppierten Fertigkeit sagte „mit dieser Meisterschaft“, auch ohne Meisterschaft: Jetzt „ohne Meisterschaft im Schwerpunkt“.
- Die Eintragsnamen-Prüfung fand ein Wort aus einem Grimoire in Kommentaren und im Test: Die Meisterschaft kommt im Test aus dem Paket.
Entscheidung des Projektinhabers (11.12.2026): Der zehnfache Preis gilt nur für die Heiltränke des GRW-Pakets; Heiltränke aus Grimoires bleiben unverändert.

## Stand 91 (11.12.2026): Testlauf mit fünf Charakteren (je 500 EP)

Fünf Testfiguren online von der Erschaffung bis 500 EP gebaut und gespielt: Varg-Krieger (Module, Kampf, Schaden bis Sterbend,
Heiltrank, Ruhephase, Tier), Alb-Zauberer (frei verteilt, Gratis-Zauber, Feuerball mit Verstärkung, Steinhaut kanalisiert, Vertrauter),
Zwerg-Handwerker (Werkstatt, gruppierte Fertigkeiten, Vorsicht II), Gnom-Beschwörer (beschworenes Wesen, Untoter, Golem-Baukasten),
Menschen-Händlerin (Feilscher, Fernkampf mit Gezielte Schüsse, Diplomatie). In Ordnung u. a.: Heldengrade und Steigerungskosten,
Grenzen je Heldengrad, freie Meisterschaften ab 6/9/12, Regelprüfung je Erschaffungsschritt, Voraussetzungen, Traglast. Korrekturen:
- Allgemeine Nahkampfmeisterschaften (Abdrängen …) nur noch mit Waffen der Fertigkeit, für die sie gewählt wurden (GRW S. 95);
  situative Boni von Kampfmeisterschaften nur beim Angriff mit ihrer Fertigkeit (Improvisation der Wurfwaffen nicht bei Hiebwaffen).
- Zweihändige Waffe und Schild schließen sich aus: Ziehen bzw. Anlegen gesperrt, mit Hausregeln Warnung (GRW S. 171).
- Hergestellte Waffen („Kurzschwert (Qualität 2)“) fanden ihre Vorlage nicht: Angriffswert ohne Attribute. Jetzt über den Grundnamen.
- Attraktivität und Diplomat: Einstellung des Gegenübers gilt eine Stufe besser (bis hilfsbereit bzw. aufgeschlossen; Diplomat nur bei
  Diplomatie), im Würfeldialog angezeigt und eingerechnet (Paket: `einstellung_besser`, GRW S. 72, 110).
- Erschaffung: Bei „das andere“ (Abstammung Händler u. a.) bietet die zweite Auswahl die schon gewählte Option nicht mehr an;
  die Meldung nennt die Namen statt interner Schlüssel (auch im Python-Lader der Prüfsuite).
- Dialoge: Dialogfenster sind für Vorleseprogramme Dialoge (`role="dialog"`); Gegenstand hinzufügen/bearbeiten, Waffe/Rüstung wählen,
  Protokollnotiz und Quellen-Fenster schließen mit Escape; Symbolknöpfe (−, +, ×) mit Beschriftung; Verstärkungen und Ziele im
  Zauberdialog per Tastatur wählbar.
Offen: Wundschock-Probe nur als Hinweis; Kraftvoller Rundumschlag als anklickbarer Bonus; Materialkosten der Werkstatt werden nicht
abgezogen; Stufe beschworener Wesen nicht gegen den Rufzauber geprüft.
Tests: stand91.test.tsx (5); referenz_grw.json (Erschaffung) neu aus dem Python-Lader.

## Stand 92 (11.12.2026): offene Punkte aus dem Testlauf

- Wundschock (GRW S. 172–173): Beim ersten echten Punkt auf der letzten Gesundheitsstufe steht im Spielmodus die Probe auf Zähigkeit
  gegen 20 offen, mit „Probe würfeln“, „Gelungen“ und „Misslungen: bewusstlos“ (Werte aus der Kernregel „Sterben“).
- Kraftvoller Rundumschlag (GRW S. 97): +2 Schaden je Ziel automatisch, wenn Rundumschlag mit einer Hiebwaffe angesagt ist; nach der
  Halbierung des Rundumschlags gerechnet (Paket: `bei_manoever` an der Wirkung).
- Werkstatt: Materialkosten werden beim Beginn des Projekts bezahlt; reicht das Geld nicht, gesperrt (mit Hausregeln Warnung).
- Beschworene Wesen: Stufe höchstens die der bekannten Rufzauber ihrer Schule („[Wesen] rufen“ ruft Beschwörbares Wesen N oder
  niedriger; Grimoire-Feld `wesen_stufe` mit Belegsatz aus der Wirkung). Hinweis in der Übersicht, Erstellen gesperrt.
- Geprüft, kein Fehler: Abstammung Händler gibt „Kontakte oder Vermögen 2“ und „das andere 1“ – Vermögen 2 war richtig; die Zuflucht
  passte nicht mehr in die 8 Ressourcenpunkte. Rüstungstabelle S. 188 und „Büchenschütze“ (Zhoujiang S. 123) stehen so im Buch;
  die Voraussetzung zeigt im Paket auf Büchsenschütze.
Tests: stand92.test.tsx (4), handwerk.test.tsx angepasst.

## Stand 93 (11.12.2026): zweite Testrunde mit fünf Charakteren (je 500 EP)

- „Magie ist überall!“ (GRW S. 262) ab der Erschaffung: Die 6 kostenlosen Punkte der Magieschule zählen jetzt für die freie
  Meisterschaft und die freien Zauber der Erschaffung (vorher Fehler „freie Meisterschaft … nicht zulässig“ und „keine passende
  Magieschule“). Bauplan-Feld `kostenlos.fertigkeiten`. Der Hinweis nennt, dass Punkte aus Kultur und Abstammung nicht zählen.
- Wundschock: keine Probe mehr, wenn derselbe Treffer (oder ein früherer) schon bewusstlos macht.
- Werkstatt: Reicht das Geld für das Material nicht, bleiben Gegenstand und Verbesserungen ausgewählt. Die Zähler heißen für
  Vorlesehilfen „… erhöhen“/„… verringern“ statt „mehr“/„weniger“.
- Steigerungsprotokoll: „(N EP-Punkte)“ bei Fertigkeiten ersetzt durch die Kosten und die Zahl der mit EP gesteigerten Punkte.
- Rufzauber-Prüfung (Stand 92) greift nur mit dem neu gebauten Grimoire „Die Magie“ (Feld `wesen_stufe`); im Browser lag noch die
  Fassung vom 02.11. Neu importieren.
- Geprüft, ohne Befund: zweihändig/Schild, Dialoge mit Escape, Allgemeine Meisterschaften je Fertigkeit, Kraftvoller Rundumschlag,
  „das andere“ der Abstammung, Einstellung durch Attraktivität/Diplomat, Tiergestalt, Fokus ×4, Zauber-EP halbiert, vier
  Gesundheitsstufen, Heiltränke ×10, Ruhephase KON ×1, keine natürliche Heilung beim Sterben, Materialkosten (auch Sparfuchs),
  Qualität 2 mit Waffenschaden +2, Meister-Voraussetzung Fachmann, eine Attributsteigerung je Heldengrad.
Tests: stand93.test.tsx (4), handwerk.test.tsx angepasst.

## Stand 94 (11.12.2026): dritte Testrunde mit fünf neuen Charakteren (je 500 EP)

- Nachgeprüft (online, Stand 93): „Magie ist überall!“ mit nur kostenlosen Schulpunkten lässt sich ohne Hausregeln abschließen;
  kein Wundschock, wenn der Treffer bewusstlos macht; Werkstatt-Zähler benannt; Protokoll nennt die EP-Kosten.
- Zauber: Bei einem Patzer mit Ergebnis über der Schwierigkeit stand „1 Punkte unter Schwierigkeit“; jetzt „Patzer: misslungen trotz …“.
- Relikt: Eingetippter Grundgegenstand mit genau diesem Katalognamen wird übernommen (vorher fehlten Schaden und Last, Schaden „+2“).
  Wertänderungen (Schaden, WGS, SR, Behinderung, Tick-Zuschlag) ohne Grundgegenstand aus dem Katalog werden gemeldet.
- „Nur gewöhnliche Sterbliche“ (auch über „Kein Erbarmen“): In der Erschaffung entfallen die Schwächen (Schritt „Mondsplitter und
  Schwächen“), Hinweis statt Knopf.
- Reserven plündern (GRW S. 77): nur einmal im Jahr; danach „Neues Jahr“. Übersteht das Zurücksetzen des Spielstands.
- Rast: Laufende Krankheiten werden bei der Ruhephase angezeigt (Ausbruch und Auskurieren hängen an Ruhephasen, GRW S. 176).
- Kampf: Behinderung zeigt den Überlast-Anteil als „(davon N Überlast)“ statt „N+N“.
- Vorlesehilfen: Zähler im Zauberdialog (je EG-Option), Heilung, EP, Schaden, Relikt-Bausteine und die Knöpfe der Profilliste
  (Laden, PDF, JSON, Duplizieren, Löschen) nennen jetzt, worauf sie wirken.
- Geprüft, ohne Befund: Fokus ×4 und Grad 5 ab 12 mit „Magie ist überall!“, Sparsamer Zauberer, Verstärkung mit V-Kosten,
  Patzertabelle (negative EG × Fokuskosten, Beleg GRW), Feuersturm-Voraussetzung, Relikt über Budget gesperrt, Kein Erbarmen
  (kein Mondzeichen, 0 SP, vier Stufen), „das andere“ der Abstammung, negative Kernressource mit Hinweis, Reichweite (+EG,
  außer Reichweite verfehlt), Tier über der Kreatur-Stufe gesperrt, Kreatur steigern lässt den Begleiter mitwachsen, Gift
  (Giftwurf, Zustände, Heilkunde hebt auf), Infektion, Gefolgsmann mit Gefolge-Punkten, zweihändig/Schild, Rüstungsträger,
  Aktive Abwehr, Duplizieren, Splitterpunkt +3, Tod bei mehr als einer Stufe unter Todgeweiht.
Tests: stand94.test.tsx (5), relikte.test.tsx angepasst.

## Stand 94.1 (11.12.2026): „einmal pro Heldengrad“ zählt jede Quelle

- Entscheidung des Eigentümers: Stärken, die einmal pro Heldengrad wählbar sind (Paket `mehrfach_waehlbar.je_heldengrad`),
  zählen über alle Quellen – Rassenstärke, Kulturmodul, Erschaffung, Steigerung. Bei der Erschaffung gilt Heldengrad 1.
  Hinweis in der Auswahl „Einmal pro Heldengrad: schon N× bei Heldengrad H“; Sperre im Editor (Hausregeln: Warnung).
  FUNDAMENT Teil 1, Punkt 9.
Tests: stand94.test.tsx (+2).

## Stand 95 (11.12.2026): vierte Testrunde mit fünf Charakteren (je 500 EP)

- Nachgeprüft (online, Stand 94.1): Schwächen entfallen mit „Nur gewöhnliche Sterbliche“; Reserven nur einmal im Jahr;
  Relikt mit eingetipptem Grundgegenstand (Kampfstab) hat Schaden 1W10+3, frei benannter Grundgegenstand mit Waffenschaden
  wird gesperrt; Patzer-Text „misslungen trotz …“; „einmal pro Heldengrad“: Rassenstärke sperrt die zweite Wahl bei der
  Erschaffung, ab Heldengrad 2 eine weitere Wahl, die dritte gesperrt.
- „Nur gewöhnliche Sterbliche“: Im Spielmodus entfallen Splittergaben, „Neue Spielsitzung“, Splitterpunkt einsetzen und
  Schwächen-Splitterpunkte; ein Hinweis nennt die Systemanpassung (GRW S. 262).
- Schadensdialog: „5 Betäubungsschaden anwenden“ statt „5 Betäubungs- Schaden anwenden“.
- Archetypen: Abweichung des Bogens ohne doppelten Punkt.
- Geprüft, ohne Befund: Schattenmagie kanalisiert, Ruhephase beendet kanalisierte Zauber; Feilscher −10 % beim Kauf;
  Überlandreise (Zone, Tagesleistung, Kosten, Vermögen deckt); Ausbildung/Schritt 7 mit Grenze +3 und freie Meisterschaft
  nach Senken unter 6 gesperrt; Natürliche Waffe (echter Schaden nach Wahl), Umklammern, Kampf-Patzertabelle (3 Ticks);
  Verschnaufpause heilt Betäubungsschaden; Golem über der Ressource gesperrt, Kauf ohne Geld gesperrt, Golem über Ressource
  Golem; Strukturgeber mit Zauberverankerung; Archetyp laden, Start-Erfahrung, Heiltrank aus dem Gepäck abgezogen.
- Hinweis: Der Bogen von Eshi lässt eine freie Meisterschaft (Alchemie, 6 Punkte) und einen freien Zauber (Stärkungsmagie
  Grad 1) offen; der Editor zeigt sie als offen an.
Tests: stand95.test.tsx (2), takeDamageModal.test.tsx angepasst.

## Stand 96 (14.12.2026): Abschlussprüfung mit einem Charakter von 5000 EP

- Aufbau: Heldengrad 4, rund 200 Meisterschaften, Zauber bis Grad 5, Ressourcen auf 6, hergestellte Waffe und Rüstung der
  Qualität 6, Strukturgeber, Relikt mit 6 Punkten. Abenteuer: Proben gegen 40+, Kämpfe gegen VTD 40/RS 8, Tod, Wiederbelebung
  über Heilmagie, Heiltränke, Ruhephasen; Gefolgsmann, beschworenes Wesen (Katalog und Baukasten) und Golem kämpfen und fallen.
- Meisterschaft kaufen: „Gratis-Slot nutzen“ wird wieder angehakt, wenn ein Stufenwechsel ihn nur vorübergehend ausgeschaltet hat.
- Werkstatt: Last höchstens auf die Hälfte senken, Grenze aus dem Grundwert (`verbesserungHoechstens`); Strukturgeber
  behält die Werte des Trägers (Rüstung bleibt Rüstung); Fokus je Probe der Herstellung wird abgezogen.
- Relikte tragen `basisId`: Angriffswert und Mindestattribute über den Grundgegenstand, auch bei eigenem Namen.
- Kampf: höchstens zwei Hände (gezogene Waffen, zweihändige doppelt, Schild); sonst Regelverstoß.
- Feinschliff (Golem, Wesen-Baukasten): dieselbe Meisterschaft nur einmal (Option gesperrt, sonst Hinweis).
- Wesen-Baukasten: höchstens so viele Dienste wie die halbe Stufe des Merkmals Beschwörbares Wesen, kaufmännisch gerundet;
  Paketfeld `dienste_anzahl_bezug` (begleiter_regeln.json), Anzeige „Gewählt: n/max“.

## Stand 97 (14.12.2026): zweite Abschlussprüfung (Zwergenpriester mit 5000 EP)

- Nachgeprüft (online, Stand 96): Gratis-Slot kommt nach S4/S2 bei S1 zurück; Last höchstens auf die Hälfte; Strukturgeber
  behält die Rüstung, 6 Fokus je Probe; Relikt mit eigenem Namen hat den Angriffswert der Grundwaffe; dritte Hand gesperrt;
  Feinschliff sperrt doppelte Meisterschaften; Dienste höchstens halbe Stufe (3 von 3, der vierte gesperrt).
- EP-hinzufügen-Dialog: Eingaben mit zugeordneter Beschriftung.
- Verschnaufpause: Hinweis im Dialog, wenn ein Zustand die natürliche Heilung verhindert (Sterbend).
- Werkzeug: „kein Merkmal …“ wird `merkmale_weg` (Rolle Kämpfer im Wesen-Baukasten verliert Feigling).

## Stand 98 (14.12.2026): Entscheidungen nach der zweiten Abschlussprüfung

- Archetypen: höchstens zwei Hände mit gezogenen Waffen und Schilden (`haendeBelegen`): erst die erste Nahkampfwaffe des
  Bogens, dann der Schild, dann weitere Nahkampfwaffen, zuletzt Waffen mit Reichweite; der Rest kommt in den Rucksack.
- Tod: Heilkunde, Heiltränke und Heilmagie wirken nicht mehr (Regelverstoß; mit Hausregeln Warnung). Nur ein Zauber mit
  `strukturiert.belebt_wieder` hilft: Auswahl unter Heilmagie, heilt bis auf die Lebenspunkte des Pakets auf der letzten
  Gesundheitsstufe und beendet „Tod“.
- Begleiter: „Tod eintragen“, sobald kampfunfähig; Rast gesperrt, Heilen nur mit dem Zauber wie oben; die Leiste zeigt „tot“.
  Gefolgsleute zeigen den Satz zum Verlust von Ressourcen aus dem GRW (`strukturiert.verlust_ressourcen`); entscheiden soll
  die Spielleitung. Heilen beendet bei Begleitern jetzt auch die gewählten Zustände.

## Stand 99 (14.12.2026): Meisterschaften je Schwerpunkt, Werte der beschwörbaren Wesen

- Geselle, Fachmann und Meister (Handwerk, Edelhandwerk, Darbietung) gelten je Schwerpunkt (Paketfeld `je_schwerpunkt`
  mit dem Satz aus dem GRW). Der Meisterschaftsdialog fragt den Schwerpunkt ab; die Voraussetzung „im jeweiligen
  Schwerpunkt“ zählt nur im selben Schwerpunkt; dieselbe Meisterschaft ist für weitere Schwerpunkte erneut wählbar.
  Die Werkstatt wählt den Schwerpunkt und rechnet Qualität und Zusatzmeisterschaften nur mit den Meisterschaften dieses
  Schwerpunkts. Kein Raten vom Gegenstand auf den Schwerpunkt.
- Ältere Meisterschaften ohne Schwerpunkt gelten weiter überall; an der Fertigkeit steht ein Feld „Schwerpunkt wählen“.
- Beschwörbare Wesen: die Liste nennt Werk und Seite des Wertekastens. Liegt er als Kreatur in einem Paket vor
  (Grundregelwerk, Jenseits der Grenzen, Bestienmeister), trägt das Wesen dessen Werte (`werte_berechnet`, `werte_ref`).
  Dazu neu ausgelesen: 9 Wertekästen im GRW, 30 in Jenseits der Grenzen. Werke ohne Paket bleiben ohne Werte.

## Stand 100 (14.12.2026): Werte der Wesen aus Die Götter

- Die 5 beschwörbaren Wesen aus Die Götter tragen die Werte ihrer Wertekästen (Buch S. 153–159). Dazu neu ausgelesen:
  16 Wertekästen der Götterdiener (S. 153–160); Spielarten eines Wesens („Schwacher …“, „Mittelstarker …“, „Starker …“)
  sind eigene Kreaturen. Damit haben 35 von 47 Wesen Werte; ohne Werte bleiben B&U (11) und Farukan (1).
- Wertekasten und Begleiterblatt nennen bei beschwörbaren Wesen den Wertekasten (Satz des Pakets) statt „Werte wie …“.

## Stand 101 (14.12.2026): Paket „Bestien & Ungeheuer“

- Neues Grimoire `bu.grim` mit den 215 Wertekästen des Bestiariums aus Bestien und Ungeheuer (nur Werte, keine Regeltexte).
  Das Basis-Manifest kennt das Paket (bekannte_pakete).
- Die 11 beschwörbaren Wesen aus Bestien und Ungeheuer tragen damit Werte; 46 von 47 Wesen haben Werte, nur Farukan (1)
  fehlt (kein PDF).

## Stand 102 (18.12.2026): Gegnerkapitel des Grundregelwerks vollständig

- 22 weitere Wertekästen aus GRW S. 267–283 im eingebauten Paket (u. a. Geisterwolf, Oger, Rattling, Söldner, Hydra,
  Walddrache, Zaubermeister). Das Gegnerkapitel ist damit vollständig: 51 Kreaturen.
- Waffentabellen: Spalte „Reichw.“, mehrzeilige Waffennamen („Kurz-/bogen“), Tabellen ohne Spalte Merkmale.

## Stand 103 (18.12.2026): Wertekasten zeigt Reichweite, Zauber und übrige Felder

- Online-Prüfung Stand 102: Der Wertekasten zeigte bei Kreaturen nur Typus, Fertigkeiten, Meisterschaften und Merkmale.
  Zauber (220 Kästen in den Paketen), Besonderheiten, Kampfweise, Anmerkung, Monstergrad, Übliche Anzahl und Beute
  fehlten, ebenso die Reichweite von Fernkampfwaffen. Jetzt: Spalte „RW“, wenn eine Waffe Reichweite hat; die übrigen
  Felder darunter in fester Reihenfolge (Zauber zuerst). Begleiterblatt: Kachel „RW“ an der Waffe; Zauber,
  Besonderheiten, Schwachstellen und Anmerkung bei den Angaben.

## Stand 104 (18.12.2026): Nachtests aus der Prüfliste

- Abgleich Regel ↔ Test für alle Zeilen der Prüfliste: Bei 7 Zeilen nannte die Spalte „Test“ eine Datei, die die Regel
  nicht prüft; eine Zeile der Übersicht hatte keinen Test. Neuer Test `nachtest104.test.tsx` hält diese Regeln am
  Verhalten fest: Attribut-Höchstwert je Heldengrad und Grenzen bei der Erschaffung; GSW = BEW + GK − halbe Behinderung
  (auch fehlende Mindeststärke); Wundabzüge auf INI und GSW; Höchstbonus je Heldengrad für Zauber und Ausrüstung;
  Feinschliff (freie Meisterschaft nur bei 6 Punkten und Schwelle 1); Schwäche ausgespielt +1 SP über den Startwert;
  Schaden von oben, Wundabzug erst ab der zweiten Stufe. Keine Programmänderung nötig: alle Regeln waren richtig umgesetzt.

## Stand 105 (20.12.2026): Tick-Kosten jeder Handlung

- Entscheidung des Nutzers (20.12.2026): Die Tickleiste führt die Spielleitung, nicht das Tool. Das Tool zeigt bei jeder
  Handlung, wie viele Ticks sie kostet, damit der Spieler sie ansagen kann. Kein Abgleich zwischen Geräten, kein Startfeld.
- Neues Modul `regelwerk/tickkosten.ts`: Handlungen aus den Tabellen der fünf Handlungsabschnitte (GRW S. 159–167);
  Tick-Zuschlag von Rüstung und Schild nur bei sofortigen Aktionen und Gelegenheitsangriffen (S. 187); Nahkampfangriff
  nie unter dem Minimum (S. 160); Fernkampf = Bereitmachen (WGS, kontinuierlich) + Angriff (sofortig); Zauber =
  Fokussieren (Zauberdauer) + Auslösen (sofortig, S. 222); herausragender Angriff einen Tick weniger (S. 95); Dauer von
  Fertigkeiten im Kampf aus den Anwendungen, sonst legt sie die Spielleitung fest (S. 166). Neue Felder in kernregeln.py
  mit Belegsätzen: `tick_zuschlag`, `angriff_mindestens_ticks`, `herausragend`, `sonstiges`.
- Anzeige: Karte „Handlungen im Kampf: Ticks“ im Kampf-Tab (Zuschlag eingerechnet); Zeile „Angriff: … Ticks“ unter jeder
  Waffe und waffenlos; Tick-Marke an jedem Zauber der Listen (mit den Anpassungen, die laut Paket immer gelten);
  Angriffsdialog: Dauer im Kopf, nach einem herausragenden Treffer „1 Tick weniger“; Zauberdialog: Gesamtdauer;
  Fertigkeitsprobe: „Im Kampf: …“; Schildstoß mit Zuschlag; Protokoll nennt die Ticks von Angriff und Zauber.
- Test `stand105.test.tsx` (14 Fälle).
- Entscheidung des Nutzers (20.12.2026): Auch „Gegenstand fallen lassen“ (sofortige Aktion, 0 Ticks) kostet den
  Tick-Zuschlag, wie es der Wortlaut des GRW sagt. Im Test festgehalten.

## Stand 106 (20.12.2026): Prüfung auf Herz und Nieren

- Auftrag: aufwändige Tests, gezielt dort, wo das Tool verschachtelte Regeln falsch umsetzen könnte.
- Vorgehen: (1) alle Regeln im Paket gesucht, die Ticks, WGS, Zauberdauer oder Auslösezeit verändern, und gegen die
  Anzeige geprüft; (2) alle Rechenbeispiele des Grundregelwerks mit Zahlen als Test nachgerechnet (`buchbeispiele.test.tsx`,
  10 Beispiele: Steigerung, Meisterschaft, Gegenstandsqualität, Nahkampfangriff, Aktive Abwehr, Taktischer Vorteil,
  Überzahl, erweiterte Probe, Schaden, Schadensarten – alle richtig); (3) alle Stellen mit Teilen und Runden gegen die
  Kernregel „Rundung“ (GRW S. 11) geprüft.
- Gefundene Fehler und Lücken, behoben:
  - Benommen verlangsamt jede Handlung um 1 Tick je Stufe (GRW S. 168): fehlte in allen Tick-Angaben (Angriff, beide
    Schritte des Fernkampfs und des Zauberns, Übersicht, Aktive Abwehr, Fertigkeitsprobe).
  - Meisterschaften, die Ticks ändern, fehlten in der Anzeige: Klingentanz (WGS −1, mindestens 3), Improvisation (WGS −2
    mit Merkmal Improvisiert, Nah- und Wurfwaffen), Schnellschütze I/II (Bereitmachen −1/insgesamt −2), Schnellziehen
    (Wurfwaffe −1), Stehaufmännchen (Aufstehen 3 Ticks als sofortige Aktion – damit gilt der Tick-Zuschlag), Flinke
    Dietriche (10 Ticks je Probe), Lebensretter (Sterbend behandeln 20 Ticks); mit Bedingung als Hinweis: Opportunist,
    Beidhändige Abwehr, Schnelle Schildabwehr. Paketfeld `tick_aenderung` mit Belegsatz.
  - Entwaffnen dauert 5 Ticks + halbe WGS statt der WGS (Paketfeld `manoeverwirkung.dauer`; WGS-Änderungen vor dem
    Halbieren, kaufmännisch gerundet).
  - Zielen und Lücke suchen verlängern den Angriff um die gewählten Ticks (vorher nur Bonus, Dauer unverändert).
  - Rundung: Lahm (halbe GSW), Ausdauernd (halbierte Abzüge durch Erschöpft) und dauerhaft kanalisierter Fokus durch
    Zustände wurden abgerundet; die Kernregel verlangt kaufmännisch (z. B. GSW 7 mit Lahm: 4 statt 3; Erschöpft 1 mit
    Ausdauernd bleibt 1). Die Anzeige „halbe Behinderung“ bei der Geschwindigkeit zeigte abgerundet, gerechnet wurde
    kaufmännisch (Behinderung 3: Anzeige −1, Wert −2). Zwei alte Tests hielten das Abrunden fest und sind angepasst.
  - Aktive Abwehr herausragend: der Hinweis „1 Tick gespart“ stand auch, wenn nichts gespart wurde (Schnelle
    Schildabwehr); jetzt die tatsächliche Zahl.
- Tests: `stand106.test.tsx` (22 Fälle), `buchbeispiele.test.tsx` (10 Fälle).

## Stand 107 (20.12.2026): zweite Prüfrunde

- Online mit Test-Held (Kopie von Brokk mit Klingentanz, Entwaffnen, Schnellschütze I/II, Stehaufmännchen, Flinke
  Dietriche, Opportunist, Benommen 1, Lahm) bestätigt: alle Korrekturen aus Stand 106 (Streitaxt 13, Handarmbrust 6 + 6,
  Aufstehen 6 als sofortige Aktion, Entwaffnen 13, Lücke suchen 4 → +5, Flinke Dietriche 10 Ticks, Aktive Abwehr
  herausragend 3 Ticks mit Benommen). Test-Held danach gelöscht, Arrou aktiv.
- Gefunden und behoben:
  - Schildstoß dauert wie mit der falschen Hand (+2), außer mit Kampf mit zwei Waffen oder Starker Schildarm I (Paket,
    GRW S. 161). Der Angriffsdialog rechnete das, Übersicht und Knopf am Schild zeigten 7 Ticks ohne Aufschlag.
  - Geschwindigkeit: Wundabzug wurde erst nach dem Halbieren durch Lahm abgezogen; die Kernregel Rundung verlangt alle Zu-
    und Abschläge vorher (GSW 10, Wundabzug −1, Lahm: 5 statt 4).
  - Begleiter: Wundabzug fehlte bei Geschwindigkeit und Initiative (Blatt und Waffen-INI); jetzt wie beim Helden.
  - Meister mit zwei Waffen und Beidhändiger Angriff: halbe WGS der Nebenwaffe als zweite Zeile unter der Dauer (mit der
    Bedingung „abwechselnd mit der Hauptwaffe“ bzw. „nach gelungenem Angriff für 1 EG“), kaufmännisch nach allen
    Aufschlägen, nie unter 3 Ticks. Paketfeld `tick_aenderung` mit ziel `wgs_nebenwaffe`.
  - Würfeldialog: jede neue Probe bekommt einen eigenen Schlüssel. Vorher konnten zwei Proben ohne Schlüssel hintereinander
    die Abzüge der ersten übernehmen (online gesehen: Behinderung aus Schlösser & Fallen in einer Aktiven Abwehr).
- Test `stand107.test.tsx` (8 Fälle).

## Stand 108 (20.12.2026): dritte Prüfrunde

- Online bestätigt (Test-Held, danach gelöscht): Schildstoß 7 + 2 (falsche Hand) + 2 (Zuschlag) = 11 in Übersicht und
  Knopf; Nebenwaffe mit Meister mit zwei Waffen 6 statt 10 Ticks; Wolf mit Wundabzug −2 und Lahm: GSW 14 → 6, INI
  5−1W6 → 7−1W6.
- Neuer Massentest (`massentest.test.tsx`): jede Meisterschaft und jede Stärke des GRW mit dauerhafter Wirkung auf
  abgeleitete Werte, jede Waffe (Ticks, Minimum, Zuschlag), jeder Zauber (Zauberdauer lesbar, Summe), jede Handlung.
- Gefunden und behoben:
  - „Kann bis zu zweimal gewählt werden“ (Blitzreflexe, Sprinter) war nicht erfasst: die Meisterschaft ließ sich nur
    einmal wählen, und eine zweite Wahl hätte nicht gezählt. Paket: `mehrfach_waehlbar.anzahl` (textauslese.py); Auswahl
    bis zur Höchstzahl; Wirkungen, die immer gelten, zählen je Wahl (bedingte wie Feind oder Jäger weiter einmal).
    Nebenbei erfasst: Tierspezialist (Bestienmeister) „bis zu viermal“.
  - Aktionen aus Meisterschaften mit fester Dauer fehlten bei den Ticks: Herausforderung, Sammeln, Schlachtplan (Angriff,
    Verteidigung), Scharfe Zunge, Beißender Spott, Gegner durchschauen, Tier einschätzen (je 5 bzw. 10 Ticks),
    Gliederpuppe, Durchschlagendes Geschoss, Nicht ins Gesicht! (3), Zauber identifizieren mit Eiliger Identifikation (1),
    Überlasten (1), Brennend abschütteln mit Brandstifter (5), Schloss aufbrechen mit Schlösserhammer (5). Neue Gruppe
    „Aus deinen Meisterschaften“ in der Übersicht und Ticks neben der Meisterschaft im Spielen-Tab.
  - Tooltip der Geschwindigkeit nennt jetzt auch den Wundabzug.
- Tests: `massentest.test.tsx` (14), `stand108.test.tsx` (4).

## Stand 109 (21.12.2026): vierte Prüfrunde

- Online bestätigt (Test-Held, danach gelöscht): Blitzreflexe ein zweites Mal wählbar, INI −2 → −5, ein drittes Mal
  gesperrt („Bereits gewählt“); Sammeln 5 und Scharfe Zunge 10 Ticks im Spielen-Tab und in der Übersicht.
- Massentests gegen die Tabellen des Pakets, alle richtig: Steigerungskosten (jeder Fertigkeitswert 1–15, jede
  Attributsteigerung, Meisterschaft je Schwelle, Zauber je Grad, Sprache, Ressource, Stärke), Heldengrade (genau an der
  Schwelle und einen EP darunter, Höchstwert der Fertigkeit, Widerstände und Splitterpunkte aufsummiert), Ruhephase
  (KON × 2, WIL × 2, Erhöhte Lebens-/Fokusregeneration, Zusatzpunkte, bedingte nicht).
- Gefunden und behoben:
  - Begleiter mit Fernkampfwaffe (Reichweite im Wertekasten, z. B. Söldner mit leichter Armbrust, Orkspäher mit
    Kurzbogen) wurden im Angriffsdialog als Nahkampf behandelt (Lücke suchen statt Zielen, keine Reichweite/Deckung,
    Dauer als WGS statt Bereitmachen + Schuss).
  - Begleiter-Waffenkarten zeigten nur die WGS; jetzt „Angriff: … Ticks“ wie beim Helden (mit Benommen des Begleiters).
  - Übersicht „Aus deinen Meisterschaften“: Quelle nicht doppelt, wenn sie wie die Aktion heißt.
- Tests: `stand109.test.tsx` (9), `stand109b.test.tsx` (2).

## Stand 110 (22.12.2026): Kampfbeginn, Hilfe im Kampf und ein Spielabend mit Werkstatt, Reise und Tiergestalt

- Neu, Zahlen aus dem Paket (`regelwerk/kampfbeginn.ts`):
  - Initiativwurf (GRW S. 157): „Initiative würfeln …“ bei den abgeleiteten Werten und an der Waffenkarte des Begleiters;
    Initiative − 1W6 ergibt das Startfeld, auch als Wurf vom Tisch; Überrascht +10 Ticks, Gabe des Mondzeichens und
    Meisterschaften mit Lage wählbar. Das Startfeld steht im Protokoll, die Tickleiste führt die Spielleitung.
  - Überraschung (S. 158): Wahrnehmung, Anwendung „Hinterhalt bemerken“ (vergleichend); wer verliert, kann es für den
    Initiativwurf merken.
  - Zusammenarbeit im Kampf (S. 167): „Ich helfe“ im Angriffsdialog (Verteidigung −5, 8 Ticks, kein Schaden, keine Manöver);
    der Beitrag steht als Ergebnis im Protokoll, der Hauptangreifer trägt die Summe unter „Hilfe“ ein. Meisterschaften für
    Darbietung und Geistigen Widerstand sind berücksichtigt. Tick-Zuschlag und Benommen kommen zu den 8 Ticks dazu.
- Gefunden und behoben (Regeltexte Wort für Wort gegen den Code, dann gespielt):
  - Initiative aus Zaubern zählte nie; bei sechs GRW-Zaubern fehlten die Werte der Verstärkung. Drei Einträge aus dem
    Magie-Band galten fälschlich nur in bestimmten Lagen (magie.grim neu laden).
  - Proben in Werkstatt, Heilkunde, Gift, Krankheit und Umwelt liefen an Zuständen, Behinderung, Schwerpunkten, Wurfart und
    Splitterpunkten vorbei. Jetzt öffnet „Würfeln …“ den Würfeldialog, das Ergebnis wird übernommen. Beim Ergebnis vom
    Tisch gelten die Grenzen ohne Fertigkeitspunkte (0 EG) und bei Gruppierten Fertigkeiten (GRW S. 93); die passende
    Meisterschaft ist im Dialog vorgewählt.
  - Werkstatt: Materialkosten kaufmännisch gerundet statt aufgerundet; Material für „knapp misslungen“ und Geschickte Rettung
    wird bezahlt; Alchemika mit Höchststufen; gesammelte Zutaten werden beim Brauen verbraucht (Material nur ein Zehntel),
    auch „Material vorhanden“; selbst gebraute Heiltränke stehen im Heildialog (Held und Begleiter) und werden abgezogen;
    Reparieren verheerend = unwiederbringlich beschädigt, herausragend = halbe Zeit; Einschätzen auch mit
    Handwerksfertigkeit + Verstand + Intuition.
  - Reise: Bei Kräutern, Zutaten und Nahrung ersetzt die Versorgung der Zone die Grundschwierigkeit (S. 153).
  - Tiergestalt: Schaden, Heilung und Rast treffen das Tier (vorher den Helden); Wundabzug nach den Lebenspunkten des Tieres;
    Angriffe des Tieres mit Würfeldialog; Bonus der Verstärkung; verwandelte Rüstung behindert nicht (Optionalregel); hin und
    zurück ohne Treffer heilt nichts mehr durch Rundung.
  - Import eines Charakters verlor Angaben (beschädigte und verbesserte Ausrüstung, Artefakte, Schwerpunkt einer
    Meisterschaft, Ressourcenstufen mit EP, Teile des Spielstands).
- Auslegungen: Bonus der Verstärkung bei Tiergestalt nur auf die Fertigkeiten des Tieres, nicht auf Angriffe; feste
  Alchemika-Wirkungen (Bewusstlos, Siechtum, benannte Gifte) nur einmal je Alchemikum.
- Tests: `stand110.test.tsx` (19), `stand110Spielabend.test.tsx` (16, darunter Export und Import aller Archetypen).

## Stand 111 (22.12.2026): Charakterdaten sicher speichern, laden und zurücknehmen

Anlass: Code-Review von Stand 110. Sechs Fehler, durch die Angaben eines Charakters verloren gingen:

- **Mehrere Tabs:** Jeder Tab merkt sich seinen Charakter selbst (`hooks/useLocalStorage.ts`, auch über das Neuladen). Vorher
  überschrieb ein Tab den Charakter, den ein anderer Tab gerade geöffnet hatte. Ist derselbe Charakter in zwei Tabs offen,
  warnt der Editor bei einer Änderung im anderen Tab; der zuletzt speichernde Tab gewinnt weiterhin.
- **Rückgängig für eine Steigerung** nimmt nur die Felder zurück, die der Schritt geändert hat. Spielstand, Inventar, Geld,
  Relikte und Schaden der Begleiter bleiben. Auch „Gesamt-EP korrigieren“ lässt sich jetzt zurücknehmen.
- **Neuladen** behält den Schwerpunkt einer Meisterschaft sowie Stufe und Seite eigener Meisterschaften.
- **Eigene Zauber** und Zauber aus einem nicht geladenen Grimoire behalten Grad, Kosten und Schwierigkeit
  (vorher Grad 0 und K1). Die Quelle zeigt weiterhin „unbekannt“.
- **Import** übernimmt Chronik und Beseelung der Relikte.
- **Charakter löschen** fragt nach.
- Offen: Was vor diesem Stand schon verloren ging, lässt sich nicht wiederherstellen.
- Tests: `charakterdatenSicher.test.tsx` (9).

## Stand 112 (22.12.2026): Fehlerfälle beim Speichern, Laden, Importieren und Exportieren

Fortsetzung von Stand 111 (Fehler 7 bis 11 des Code-Reviews):

- **Voller Browserspeicher:** Anlegen, Importieren, Duplizieren und Archetypen melden nur noch Erfolg, wenn wirklich
  gespeichert wurde. Sonst bleibt der bisherige Charakter aktiv, und es entsteht kein halbes Profil.
- **Import mit ungültigen Einträgen:** Nur diese Einträge fallen weg, die übrige Liste bleibt; die Meldung nennt, was fehlt.
  Vorher ging die ganze Liste ohne Hinweis verloren. (Alte Regel „Liste ganz verwerfen“ entfällt: Ein Import ersetzt immer
  den ganzen Charakter.) Meisterschaften ohne ID bekommen eine neue; fehlende Attributsteigerungen zählen 0 statt 1.
- **Unlesbare Speicherdaten** bleiben unverändert liegen, der neue Held bekommt ein eigenes Profil. „Meine Charaktere“ nennt
  den betroffenen Charakter und bietet „Rohdaten herunterladen“ an.
- **Fehlerseite:** dazu „Rohdaten herunterladen“ und „Mit neuem Charakter starten“ (löscht nichts).
- **Export:** ohne Rückgängig-Verlauf; das Mondzeichen bleibt auch mit „Nur gewöhnliche Sterbliche“ in der Datei.
- Tests: `charakterdatenFehlerfaelle.test.tsx` (8), `importValidation.test.ts` angepasst und ergänzt.

## Stand 113 (22.12.2026): Installation und automatische Prüfung

- **Installation:** `npm install` brach auf einem frischen Klon mit npm 10 ab. Jetzt liegt `package-lock.json` im Repository;
  `npm ci` installiert damit überall dieselben Versionen. `@testing-library/dom` steht ausdrücklich in der `package.json`
  (`@testing-library/react` setzt es voraus). Neue Pakete für den Editor selbst sind es keine.
- **GitHub Action** `.github/workflows/pruefung.yml`: Typen, Tests und Build bei jedem Push und Pull Request. Tests mit
  Grimoires laufen weiterhin nur lokal.
- **Beim Ändern von Abhängigkeiten** `package.json` und `package-lock.json` zusammen einchecken, sonst schlägt `npm ci` fehl.
  Bricht npm 10 dabei ab: `npx npm@11 install`.
- README: benötigte Node-Version richtiggestellt.

## Stand 114 (22.12.2026): PDF-Bogen vollständig und richtig, Handy-Ansicht ohne abgeschnittene Knöpfe

Anlass: Prüfung der Ideensammlung (Ideen #17 und #18).

- **PDF: falsche Werte behoben** (`components/export/PdfExport.ts`, neu `charakterbogen()` ohne Speichern, testbar):
  - Fertigkeitswerte wie in der App über `calc.getSkillTotal`, also mit dauerhaften Boni aus Stärken und Meisterschaften
    (vorher fehlten sie, z. B. Anführen 11 statt 13).
  - Kampffertigkeiten zeigen keinen festen Wert mehr (vorher nur die Fertigkeitspunkte als „Wert“); der Angriffswert steht
    je Waffe (GRW S. 185).
- **PDF: neue Abschnitte** mit denselben Berechnungen wie Kampf-Tab und Inventar:
  - Waffen (auch waffenlos): Fertigkeit, Angriffswert mit Attributen, Schaden, WGS, Reichweite, Merkmale; Fehlbetrag der
    Mindestattribute auf Angriff und WGS (GRW S. 186), beschädigte Waffen (S. 172).
  - Rüstung und Schild mit VTD, SR, Behinderung, Tick-Zuschlag, Merkmalen und den angelegten Summen.
  - Wirkungen und situative Boni wie die Karte „Wirkungen“: dauerhaft, in bestimmten Lagen (mit Bedingung), bei Manövern.
    Eingerechnete Boni stehen im Wert und nicht noch einmal.
  - Ausrüstung mit Anzahl und Last, Traglast, Geld.
  - Relikte: Gegenstand, Bausteine mit Auswahl, geänderte Werte (`reliktWerte`), Härte, Chronik, Beseelung mit Kräften.
- **Handy (320–390 px):** Kopf des Steigerungsprotokolls und des Würfelprotokolls, Splitterpunkte mit „Schwäche ausgespielt“,
  Kopf der Rüstungskarte im Kampf-Tab und die Mengenknöpfe im Inventar brechen jetzt um, statt aus dem Bild zu ragen.
  Bausteine von Relikten dürfen umbrechen (`Marke` mit `umbrechen`). Symbolknöpfe der Protokolle sind schmal und benannt.
  Geprüft mit drei Archetypen in Charakter, Spielen, Kampf & Magie und Inventar; Dialoge noch nicht durchgehend.
- Tests: `pdfBogen.test.ts` (7).

## Stand 115 (23.12.2026): Voller Kundentest – Regeln, Daten, Bedienung, Handy

Anlass: „Stell dir vor, du bist ein Kunde und willst das Produkt auf Herz und Nieren testen.“ Vier Helden von Grund auf gebaut
(Zwerg-Kämpferin, Alb-Magierin, Varg-Priester bis Heldengrad 2, Gnom-Handwerker frei verteilt, dazu ein Gefolgsmann und ein
Tiergefährte), gespielt, exportiert, wieder eingelesen; alle Ansichten bei 320 bis 2560 Pixeln.

**Regelfehler behoben**
- **Schwierigkeit der Grimoire-Zauber** ging auf dem Weg in den Zauberdialog verloren; dort stand dann ein geschätzter „fester
  Wert“. Jetzt kommt sie aus dem Paket (`schwierigkeitVon` in `regelwerk/bruecke.ts`, `schwierigkeitFelder`); ohne Angabe trägt der
  Spieler sie ein, geschätzt wird nichts. Schwierigkeit, Kosten, Zauberdauer, Reichweite und Wirkungsdauer der Grimoire-Zauber
  gegen den Buchtext verglichen: keine Abweichung.
- Mehrfach wählbare Meisterschaften aus Grimoires ließen sich nur einmal wählen (`mehrfach`, Höchstzahl, `jeSchwerpunkt`).
- Allgemeine Magie- und Kampfmeisterschaften aus Grimoires wurden bei der Fertigkeit nicht gefunden („Quelle: unbekannt“).
- Regelprüfung der Erschaffung zählte Stärken für 0 Punkte als 1 und sperrte so den Abschluss.
- Startvermögen kommt beim Abschluss der Erschaffung in den Geldbeutel (GRW S. 77); vorher hatten alle Helden 5 Lunare, und nach
  der ersten Ausgabe ließ es sich nicht mehr übernehmen (`features/creation/abschluss.ts`).
- Traglast (Optionalregel, GRW S. 181): Grundausstattung, Handwerkszeug, freie Waffe und getragene Rüstung zählen nicht mit.
- PDF: Lebenspunkte und Fokus ohne die Stärken Robust und Erhöhter Fokuspool; jetzt wie in der App. Zauber mit Grad,
  Schwierigkeit, Fokus, Zauberdauer, Reichweite, Wirkungsdauer; Tabellen über die ganze Breite; Dateiname mit dem Namen des Helden.

**Daten**
- Held geladen, während eines seiner Grimoires fehlt: Quelle und Seite wurden mit „unbekannt“ überschrieben. Sie bleiben jetzt.
- Rückgängig gibt verbrauchte Tränke, Strukturgeber und Waffenschaden zurück; ein Ereignis ist ein Schritt.
- Entfernter Gegenstand lässt sich einige Sekunden lang zurückholen. Grimoire entfernen fragt nach.
- Import: verständliche Meldung bei falschen Dateien (vorher englischer Text). Profilliste zeigt, wann ein Held zuletzt benutzt wurde.

**Datenschutz:** Schriften liegen in der App (`public/fonts`), kein Abruf bei Google mehr; der Zwischenspeicher (`sw.js`) hält nur
eigene Dateien.

**Bedienung und Handy**
- Mit den echten Schriften ragten viele Stellen über den Rand: Reiter, Fertigkeiten, Inventar, Dialoge, Begleiter, Protokoll
  neu umbrochen; Eingabefelder am Handy mindestens 44 Pixel hoch und ohne automatisches Hineinzoomen.
- Angriff und Zauber: „Jetzt würfeln“ in der Fußzeile am Handy, nach dem Wurf rollt der Dialog zum Ergebnis.
- Breite um 1024 Pixel (Tablet quer): abgeschnittene Überschriften, Fertigkeitsnamen und Marken behoben.
- Tastatur: Dialoge nehmen den Fokus, Tab bleibt darin, nach dem Schließen steht er wieder am Knopf; Escape schließt nur den obersten.
- Meldungen liegen unter der Kopfzeile und verschwinden beim Antippen.
- Bedeutungsfarben nicht mehr als kleine Schrift (Fundament, Gestaltung, Regel 2 und 6): Rot, Grün und Blau waren unter 4,5 : 1.
- Erschaffung: Der Hinweis nennt, was noch fehlt; Rückfragen heißen nach der Handlung („Löschen“, „Abschließen“) statt „Ja“.
- Relikt-Werkstatt: Dolch und andere Gegenstände, die es als Nah- und Wurfwaffe gibt, folgen der gewählten Art.
- Werkstatt: begonnenes Projekt wird gemeldet und ins Bild gerollt. „SR“ statt „RS“. Einzahl und Mehrzahl richtig (`utils/worte.ts`).

**Offen (Entscheidung nötig):** jsPDF 2.5 hat bekannte Sicherheitsmeldungen, behoben erst in 4.x (große Umstellung); FOCUS nutzt die
betroffene HTML-Funktion nicht. Die Optionalregel Traglast ist weiter ab Werk an.

Tests: `stand115.test.tsx`, `stand115Bedienung.test.tsx`, `zauberSchwierigkeit.test.tsx`, Ergänzungen in `pdfBogen.test.ts`,
`erschaffungEditor.test.ts`, `characterCalculations.test.ts`.

## Stand 116 (23.12.2026): Experimentelle Inhalte, Spielbrett

Anlass: „Einstellungen → Allgemein → Experimentelle Inhalte aktivieren“, erste Funktion ein digitales Spielbrett.

**Schalter** (`src/fundament/experimente.ts`, FUNDAMENT Grundsatz 10): Hauptschalter, darunter je Experiment ein eigener Haken; beides ab
Werk aus. Die Auswahl bleibt beim Ausschalten gemerkt.

**Spielbrett** (`src/features/spielbrett/`): sechster Reiter ganz rechts, am Handy stehen die Reiter dann in zwei Zeilen. Vom Helden
getrennt: eigener Speicher (`fokus_spielbrett`), kein Eintrag im Charakter, geht auch ohne fertige Erschaffung.
- **Hosten und beitreten:** Der Host bekommt einen Code (acht Zeichen, ohne verwechselbare). Der Host bewegt alle Figuren, alle anderen
  nur ihre eigenen; er prüft jeden Zug (`darf` in `brett.ts`) und kann Figuren übergeben. Bewegungen sind bei allen live zu sehen.
- **Rad der Zeit:** die Tickleiste als Kreis mit 40 Feldern ab 0 (GRW S. 157; die Vorlage S. 343 hat 38), Abwarte- und Bereithaltefeld in
  der Mitte (S. 158, 343), auf einem Feld Aufstellung von innen nach außen in der Reihenfolge des Eintreffens (S. 157). Mehr Regeln
  kennt das Brett nicht. Die Entscheidung vom 20.12.2026 (die Tickleiste führt die Spielleitung) gilt für die übrigen Reiter weiter.
- **Figuren:** 16 Symbole für Heldinnen und Helden, 12 für Monster, fünf Farben, bis zu 12 gleiche auf einmal (durchnummeriert),
  höchstens 60. Setzen durch Ziehen, über „Ticks – Weiterrücken“, die Auswahl „Setzen auf“ oder die Pfeiltasten. Zoom mit zwei Fingern oder
  Strg + Mausrad.
- **Verbindung** (`vermittlung.ts`): FOCUS hat keinen Server. Wie bei Excalidraw reicht ein Vermittlungsdienst verschlüsselte Nachrichten
  weiter (Schlüssel aus dem Code: PBKDF2, AES-GCM); er sieht weder Code noch Namen. Voreingestellt sind die öffentlichen MQTT-Dienste
  von HiveMQ und, als Ersatz, EMQX. Vom Rechner des Nutzers gemessen: HiveMQ rund 10 ms, keine Verluste; EMQX rund 185 ms, verwirft
  Nachrichten im Abstand von 60 ms (35 von 50 kamen an), ab 120 ms nicht mehr. Deshalb höchstens alle 120 ms und jeder Stand zweimal.
  Eigener Dienst: `VITE_SPIELBRETT_VERMITTLER`. Verbindung nur, wenn jemand hostet, beitritt oder nach dem Neuladen in seine Runde
  zurückkehrt.
- **Abbrüche:** Neuladen, Reiterwechsel, gesperrtes Handy, Ausfall eines Dienstes und Abwesenheit des Hosts überstehen Runde und Brett.
- **Für später:** `runde.fuehreAus({ art: 'vor', id, ticks })` rückt eine Figur weiter; daran können Spielen und Kampf & Magie anschließen.
  Dafür fehlt noch die Zuordnung Held → Figur.

**Grenzen:** Die öffentlichen Dienste sagen keine Verfügbarkeit zu; vor dem Ende des Experiments braucht es einen eigenen. Die Rechte schützen vor
Versehen, nicht vor einem umgebauten Programm: Wer den Code hat, gehört zur Runde. Keine Zeichenwerkzeuge.

Geprüft mit drei Browsern zugleich (1440, 1280 und 390 Pixel, dazu 320), Finger, Tastatur, Ausfall eines Dienstes, Neuladen von Host und
Gast. Noch nicht: eine echte Runde über mehrere Haushalte.

Tests: `features/spielbrett/__tests__/spielbrett.test.ts` (Dienst im Speicher: `hilfsdienst.ts`), `experimente.test.tsx`.

## Stand 117 (23.12.2026): jsPDF 4, Traglast ab Werk aus, Tränke trinken – und noch ein voller Kundentest

Anlass: die drei offenen Entscheidungen aus Stand 115 („Setze jetzt 1–3 um“), danach derselbe Test noch einmal mit anderen Helden.

**Die drei Entscheidungen**
- **jsPDF 4.2.1 und jspdf-autotable 5.0.9** (vorher 2.5.1 und 3.5.28): `npm audit` meldet keine Schwachstelle mehr. Bögen mehrerer
  Helden mit der alten Fassung verglichen: Aufbau und Text gleich.
- **Traglast (Optionalregel, GRW S. 181) ist für neue Helden aus.** Im Inventar schaltet „Mit Traglast spielen“ sie ein. Gespeicherte
  Helden behalten ihre Einstellung. Ohne Regel nennt der PDF-Bogen nur die Last, keine Grenze.
- **Trinken:** Heiltränke, Gegengifte und Ausdauertränke haben im Inventar einen Knopf (`features/inventory/Trinken.tsx`,
  `regelwerk/traenke.ts`). Das Fenster sagt vorher, was jetzt passiert, zählt zur Grenze hilfreicher Alchemika (GRW S. 144), nennt die
  Ticks aus der Hand und aus der Gürteltasche und lässt sich zurücknehmen. Selbst gebraute Tränke tragen ihre Wirkung
  (`InventoryItem.trankWirkung`). Gegengift und Ausdauertrunk im Fenster „Umwelt, Gift, Krankheit“ kommen aus dem Gepäck.
  Paket: `gegengift_je_stufe`, `heilt_zustand`, `gift` in „Alchemika herstellen“, `trank` in „Weitere Handlungen“.

**Regelfehler behoben (Test)**
- **Behinderung fehlte bei der Aktiven Abwehr**: Ausweichen und Ausweichsprung (Akrobatik) wurden ohne den Abzug aus Rüstung und Schild
  gewürfelt, ebenso jede Probe mit eigenem Titel. Sie zählt für alle Proben mit Beweglichkeit (GRW S. 165). Auch Zauberboni auf die
  verwendete Fertigkeit kamen dort nicht an.
- **Kultur-Modul** trägt jetzt auch Muttersprache, Basargnomisch (GRW S. 25–26), Heimatregion und die kostenlose Kulturkunde (GRW S. 23)
  ein und nimmt genau das wieder zurück. Ohne Heimatregion meldet die Regelprüfung, dass die Kulturkunde fehlt.
- Rassenwechsel löschte die Stärke aus dem Kultur- oder Abstammungsmodul, obwohl das Modul als eingetragen galt. Sie bleibt.

**PDF:** Unter den allgemeinen Fertigkeiten steht, bei welchen die Behinderung noch abgeht. Zwischenzeilen stehen nie allein unten auf
einer Seite.

**Bedienung und Handy**
- Handy quer: „Jetzt würfeln“ in der Fußzeile von Angriff und Zauber, Katalogliste ohne eigenes Rollfenster (Variante `flach`).
- Kanalisierte Zauber mit Wirkung ragten am Handy aus der Fokus-Karte (`KanalisierterZauber`).
- „Zauber vollenden“ gesperrt: Der Grund (Fokus fehlt) steht jetzt über dem Knopf.
- Hauptreiter am Handy gleichmäßig verteilt, „Kampf & Magie“ auf dem Tablet einzeilig; Geldbeutel in einer Zeile; Attributnamen bei
  320 Pixeln ausgeschrieben; Würfelergebnis und Erfolgsmarken brechen sauber um; „1 Tick“ statt „1 Ticks“ (`regelwerk/tickText.ts`).

**Geprüft:** alle sieben Archetypen (jeder Angriff, jeder Zauber, jedes Mal zurückgenommen), 341 Zauber aus den Grimoires, zwei neue
Helden von Grund auf (einer bis Heldengrad 2), alle Reiter bei zwölf Bildgrößen von 320 bis 2560 Pixeln, dazu bei zehn Helden jede
Schaltfläche samt den Knöpfen in ihren Fenstern (rund 17.000 Klicks): kein Absturz, kein kaputter Text, kein klemmendes Fenster.

Tests: `stand117.test.tsx`, Ergänzungen in `erschaffungEditor.test.ts`, `zauberWirkungen.test.tsx`, `magicRules.test.ts`,
`behinderungRules.test.ts`, `regelabdeckung.test.tsx`.

## Stand 118 (23.12.2026): Spielbrett – volle Breite, Spielfeld mit Sechsecken, Reihenfolge

Anlass: Rückmeldung nach dem ersten Ausprobieren („zu klein“, Platz links ungenutzt) mit der großen Tickleiste als Vorlage.
Das Spielbrett ist für den Rechner gebaut; am Handy bleibt es bedienbar, wird aber nicht eigens gestaltet (Entscheidung des Nutzers).

- **Aufteilung** (`geometrie.ts`): Das Rad läuft als Band aus 50 Feldern (0–49, wie die große Tickleiste; vorher 40) um das Spielfeld, in
  jeder Ecke liegt ein Fünferfeld. Vorrat, Abwarten und Bereithalten stehen darunter. Das Brett füllt das Fenster, auf großen Bildschirmen
  über die sonstige Breite von FOCUS hinaus; „Großansicht“ blendet Kopfzeile und Reiter aus. Code und Knöpfe stehen in der Spalte rechts.
- **Spielfeld:** Sechsecke mit 1 m Abstand gegenüberliegender Seiten, je Figur ein zweiter Marker von 1 m Durchmesser. Frei beweglich, ohne
  Einrasten und unabhängig vom Rad (`x`, `y` in Metern, Aktion `gehen`). Beim Ziehen zeigen eine gestrichelte Linie vom Ausgangspunkt und
  ein Schild die Entfernung, auch bei den anderen; Esc bricht ab. Mausrad vergrößert, Ziehen am Hintergrund verschiebt den Ausschnitt,
  jeder hat seinen eigenen. Neue Figuren stehen auf freien Plätzen, Helden links, Monster rechts.
- **Reihenfolge auf einem Feld** durch Ziehen auf dem eigenen Feld ändern (Aktion `ordnen`), auch in den Ablagen; der Verlauf vermerkt es.
  Wer auf ein anderes Feld kommt, steht weiter hinten (GRW S. 157). Tastatur: auf/ab. Ab vier Markern auf einem Feld werden sie kleiner.
- **Übertragung:** beim Ziehen gehen Feldnummern oder Meter hinaus, keine Bildpunkte; der letzte Zwischenstand wird immer gesendet (vorher
  blieb die Anzeige bei den anderen kurz vor dem Ziel stehen). Neue Kanalkennung (2): alle in der Runde brauchen diesen Stand. Gespeicherte
  Runden aus Stand 116 lassen sich fortsetzen.

Geprüft mit zwei Browsern zugleich (1392 bis 1920 Pixel, dazu 900 und 390): Umordnen, Rechte, Entfernung bei beiden, Zoom, Neuladen, alte Runde.
Tests: `spielbrett.test.ts` erweitert.

## Stand 119 (23.12.2026): Splittermond Kartograph

Anlass: zweites Experiment – eine Karte als Bild hochladen und wie in einem WebGIS nutzen, allein oder mit der Runde.

**Einbau:** eigener Haken unter „Experimentelle Inhalte“, dann Weltkugel zwischen „Charaktere“ (vorher „Meine Charaktere“) und Einstellungen.
Vom Helden getrennt. Volle Breite und Großansicht wie beim Spielbrett (`features/runde/grossansicht.ts`).

**Karte** (`src/features/kartograph/`)
- **OpenLayers 10.11** (neue Abhängigkeit, vom Projektinhaber freigegeben; BSD-2-Clause). Rund 125 kB komprimiert, geladen erst beim Öffnen.
- **Bezugssystem:** Alles steht in Bildpunkten, Nullpunkt unten links; der Maßstab macht daraus Ost- und Nordwerte in km oder Meilen
  (1 Meile = 1,609344 km). Ein berichtigter Maßstab verschiebt deshalb nichts. Ebene Karte, ohne Erdkrümmung.
- **Maßstab:** waagerechte Linie ziehen, Entfernung eingeben; der Dialog nennt zur Kontrolle die Größe der ganzen Karte und warnt bei kurzen
  Linien vor der Ungenauigkeit.
- **Orte:** 31 eigene Zeichen als Nadel in den fünf Farben des Spielbretts, Name, Beschreibung, Popup, Verschieben (erst wählen, dann ziehen)
  oder Koordinaten eintippen. **Linien:** beliebig viele Knicke und mehrere Teile (Abzweige), sechs Signaturen, Pfeilspitzen, drei Stärken.
  Liste mit Suche; Strecken messen, Koordinatengitter, Maßstabsleiste.
- **Reisezeit** zu Messung und Linie aus dem Paket (`regelwerk/reisen.ts`, GRW S. 151: Tagesleistung und Zone); die Karte legt nichts fest.
- **Speichern:** von selbst im Browser (IndexedDB `fokus-kartograph`), mehrere Karten; `.json` mit Bild, Maßstab, Orten und Linien. Laden legt immer
  eine neue Karte an. Bilder über 8192 Bildpunkte oder 8 MB werden verkleinert; SVG wird abgelehnt.

**Runde:** Der gemeinsame Teil des Spielbretts steht jetzt in `features/runde/` (`kern.ts`, `vermittlung.ts`); Spielbrett und Kartograph haben eigene
Codes. Alle tragen ein, ändern und löschen können sie nur Eigenes, der Host alles; Maßstab, Name und Bild ändert nur der Host. Wechselt er die
Karte, wechseln alle mit. „Zeigen“ lässt eine Stelle bei allen aufleuchten.
- Änderungen gehen einzeln hinaus, gezählt über eine Fassung; wer etwas verpasst hat, holt den ganzen Inhalt nach.
- Das Bild geht in Blöcken zu 96 KB über einen eigenen Kanal, fehlende werden nachgefordert, der Fingerabdruck wird geprüft. Wer es schon hat,
  lädt es nicht noch einmal. Gemessen vom Rechner des Nutzers mit Zufallsdaten: 6 MB in 4,2 s (HiveMQ, alle 60 ms) und 8,4 s (EMQX, alle
  120 ms), ohne Verlust; gesendet wird bei beiden alle 120 ms.

**Entscheidungen des Nutzers:** keine geheimen Marker, eigener Code, Nullpunkt unten links, Flächen später. Karten aus Büchern gehen beim Teilen
verschlüsselt über den Vermittlungsdienst, gespeichert werden sie nur in den Browsern der Runde.

**Grenzen:** nur waagerechter Maßstab, gleich für beide Richtungen; zwei Tabs mit derselben Karte: Es gilt, was zuletzt gespeichert wurde.
Geprüft mit drei Browsern zugleich (1440, 1280, 390 Pixel, dazu 320 und 1920) über einen eigenen Testvermittler: Beitreten, Rechte, Neuladen
von Host und Gast, Kartenwechsel, Bild mit 12.000 × 8.000 Bildpunkten. Noch nicht: eine Runde über die öffentlichen Dienste und
mehrere Haushalte, Safari auf dem iPhone.

Tests: `features/kartograph/__tests__/kartograph.test.ts`, `experimente.test.tsx`. Neuer Baustein: `Textfeld`.

## Stand 120 (23.12.2026): Spielbrett – Befunde aus dem Test der Online-Fassung

Anlass: ausführlicher Test unter focus-splittermond.ai.studio mit drei Browser-Tabs an einem Rechner (Host und zwei Gäste) über den öffentlichen
Vermittlungsdienst. Verbinden, Rechte, Ziehen, Entfernung, Reihenfolge, gleichzeitige Züge, 60 Figuren und das Neuladen des Hosts hielten stand.

**Behoben (gemeinsamer Kern `features/runde/`, gilt auch für den Kartographen)**
- Wer eine Runde verließ und mit demselben Code wiederkam, galt als neue Person und verlor seine Figuren. Der Merkzettel des Gastes bleibt jetzt
  beim Verlassen erhalten („Zurück in Runde …“); gelöscht wird er erst, wenn der Host die Runde beendet.
- Schaltete der Host das Experiment aus, zeigten die anderen bis zu 100 Sekunden lang „Verbunden“. `trenne()` meldet sich jetzt ab: Den
  hinterlegten Abschied verschickt der Dienst nur bei einem Abriss, nicht bei einem geordneten Ende.
- Ist kein Dienst erreichbar, erfährt das auch, wer beitritt (vorher: „Keine offene Runde mit dem Code …“).
- Höhe: `useAbstandOben` misst, wo die Ansicht beginnt, statt mit einer festen Zahl zu rechnen (bei 1024 Pixel sind die Reiter zweizeilig, die Ablagen
  ragten hinaus). Der Abstand unter der Seite entfällt, solange die Ansicht offen ist; nichts rollt mehr.

**Behoben (Spielbrett und Einstellungen)**
- „Protokoll & Schnellwürfler“ des Helden stand unter Spielbrett und Kartograph (`PlaySessionProvider ohneProtokoll`).
- Die Liste der Experimente rollt nach dem Einschalten ins Blickfeld. Bei Figuren des Hosts steht „bewegt nur der Host“. In der Großansicht hieß
  der Knopf zurück wie der zum Herauszoomen, jetzt „Normalansicht“. In einem Tab im Hintergrund springen Marker gleich ans Ziel.

**Grenzen:** Manche Firmen- und Schulnetze sperren die Anschlüsse 8884 und 8084 der Vermittlungsdienste, dort kommt keine Verbindung zustande. Wer mit einem
anderen Browser wiederkommt, ist eine neue Person; der Host gibt ihm seine Figuren über „Figur ändern → Gehört“. Noch nicht geprüft: mehrere Haushalte.

Tests: `spielbrett.test.ts` und `experimente.test.tsx` erweitert.

## Stand 121 (23.12.2026): Kartograph – Befunde aus dem Test der Online-Fassung

Geprüft auf focus-splittermond.ai.studio (Stand 119) mit Host und Gast über die echten Vermittlungsdienste, jeder mit eigenem Speicher:
Beitreten 0,7 s; Kartenbild 6,1 MB in rund 9 s über HiveMQ und 6,5 MB in rund 10 s über EMQX, kein Block fehlte oder kam doppelt;
Verbindungsabriss und Neuladen auf beiden Seiten; eine Runde war nach über zwei Stunden im Hintergrund noch synchron; Rechte, Linien,
Messen, Reisezeit (alle Reisearten und Zonen), Kartenwechsel, Speichern, Laden und beschädigte Dateien. Beide Tabs liefen auf einem Rechner.

Protokoll, Höhe und die Meldung ohne Vermittlungsdienst sind mit Stand 120 behoben. Dazu kommt:
- **Niedrige Fenster** (kleine Laptops, z. B. 1366 × 650): Die Werkzeugleiste drückte die Karte unter den Fensterrand, Maßstabsleiste und
  Koordinaten waren nicht zu sehen. Beim Host stehen die Werkzeuge dort jetzt in zwei Spalten.
- Ist beim Beitreten **nur einer der beiden Dienste** erreichbar, steht das jetzt in der Meldung: Der Code kann stimmen und die Runde beim
  anderen Dienst laufen. Gilt auch für das Spielbrett (`runde/kern.ts`).
- Neben dem Kartenbild zeigte die Fußzeile Koordinaten außerhalb der Karte, auch negative. Dort gilt jetzt die Kartenmitte.
- Der Ladebildschirm heißt FOCUS statt FOKUS.

Noch nicht geprüft: mehrere Haushalte, Safari auf dem iPhone. Test: `spielbrett.test.ts` (Meldung bei einem gesperrten Dienst).

## Stand 122 (23.12.2026): Rückgängig für alles am Spieltisch, Punktgrenzen der Module, kleine Bildschirme

Anlass: Stand 117 und 119 unter focus-splittermond.ai.studio nachgeprüft (alle Behebungen bestätigt), danach eine weitere Testrunde.

**Behoben: Rückgängig**
- Der Pfeil im Kopf nahm im Inventar, bei den Begleitern und im Spiel ohne Verlauf eine **Steigerung** zurück. Steigerungen nimmt er jetzt nur noch
  im Steigerungsmodus zurück, sonst immer den letzten Schritt am Spieltisch.
- „Neuer Tag“, „Probe vorbei“, Umgebung, Splittergaben, Reserven und Tiergestalt ließen sich gar nicht zurücknehmen. `PlaySessionProvider` sichert jetzt
  jede `PLAY_*`-Aktion, die eine Ansicht darunter auslöst (`mitVerlauf`; Ausnahmen in `OHNE_VERLAUF`). Geld und Gegenstände desselben Ereignisses gehen
  mit zurück (`Begleitung`). Wer einen neuen Vorgang baut, muss dafür nichts tun.
- „Rückgängig“ in einer Meldung nimmt nur noch den Schritt zurück, zu dem die Meldung gehört.

**Behoben: Regeln**
- Ein Zauber, der einen Zustand um eine Stufe senkt, kostete keinen Fokus (der eben gebuchte Fokus wurde überschrieben).
- Kultur- und Abstammungsmodule ließen sich bei der Erschaffung über die Punktgrenzen hinaus eintragen. Jetzt kommt eine Meldung mit dem Grund.
- Ein Klick auf ein kanalisiertes Fokuskästchen löste einen Punkt aus einem laufenden Zauber, der mit voller Zahl weiterlief. Es gibt nur noch Fokus frei,
  der zu keinem eigenen Zauber gehört; sonst steht dort, wo der Zauber zu beenden ist.

**Behoben: Oberfläche**
- „Eigener Gegenstand“ und (Handy quer) die Katalogliste schnitten den unteren Teil ab und ließen sich nicht rollen.
- Bei 320 Pixel Breite ragten die Marke neben „Lebenspunkte“ und der Titel „Verschnaufpause“ über den Kartenrand.
- Vorlesehilfen: 49 Eingabefelder hatten eine sichtbare, aber nicht verbundene Beschriftung; Fenster nennen ihren Titel; der Inhalt steht in `<main>`.
  Abgelegte Ausrüstung hat genug Kontrast.

**Geprüft:** 48 zufällige Spielabende mit acht Helden (je rund 70 Schritte, danach alles zurückgenommen: jedes Mal der Stand vom Anfang), 14 Runden
Steigern mit Rücknahme, 12 zufällige Erschaffungen, alle Fenster bei 360×640 und 667×375, Spielbrett mit drei und Kartograph mit zwei Teilnehmern
über einen lokalen Vermittlungsdienst (Rechte, Übergabe, Neuladen aller Seiten, Ende). Tests: `verlauf.test.tsx`, `kopfRueckgaengig.test.tsx`, `stand117.test.tsx`.

## Stand 123 (24.12.2026): Kartograph – ruhige Karte beim Anwählen, Linienpunkte ziehen, Orte pingen

- **Die Karte springt beim Anwählen nicht mehr.** Bisher rückte sie, bis das Infofenster hineinpasste; aus der Liste kamen Zentrieren und
  Hineinzoomen dazu (gemessen bis 1.200 Bildpunkte Versatz). Jetzt sucht sich das Fenster den Platz (`fensterplatz` in `geometrie.ts`): über
  der Stelle, sonst darunter oder daneben, möglichst nicht auf den Punkten der Linie. Nur wer in der Liste etwas außerhalb des Ausschnitts
  wählt, wird dorthin geschoben, ohne Zoom. Doppelklick auf einen Eintrag vergrößert nicht mehr.
- **Linienpunkte:** An der gewählten eigenen Linie sind alle Punkte zu sehen und lassen sich direkt ziehen, mit Maus und Finger. Treffen sich
  dort Teile einer Linie, bleiben sie beisammen. Einfügen und Entfernen heißt jetzt „Punkte bearbeiten“ (vorher „Punkte“) und steht auch in
  der Liste; die Punkte sind dabei durchgehend sichtbar.
- **Pingen:** Knopf am Ort (Infofenster und Liste), nur in einer Runde. Der Ort pulsiert 4,5 Sekunden bei allen, mit dem Namen dessen, der
  pingt. Das darf jeder bei jedem Ort. Liegt er bei jemandem außerhalb des Ausschnitts, erscheint „… pingt „Burg“ · hinspringen“; von selbst
  bewegt sich die Karte nicht. Gilt ebenso für „Den anderen etwas zeigen“.

Geprüft im Browser: zwölf Fälle Anwählen (Karte und Liste, Mitte und Ränder) mit 0 Bildpunkten Versatz; Ziehen mit Maus und Finger; Runde mit
Host, Gast und Handy über einen eigenen Vermittler. Tests: `kartograph.test.ts` (Fensterplatz, Pingen).

## Stand 124 (24.12.2026): Spielbrett – Rad der Zeit als eckige Bahn mit sehr runden Ecken

Anlass: Rückmeldung „Figuren auf dem Rad zu groß, Felder zu klein“, die schmalen langen Felder der runden Fassung (Stand 116) gefielen besser.
Ergebnis ist beides zusammen: Das Brett nutzt weiter die ganze Breite, die Felder sehen aus wie auf dem runden Rad.

- **Bahn** (`geometrie.ts`): Rechteck mit großen Eckbögen (Halbmesser 35 % der kürzeren Seite), 50 gleich breite Felder, etwa doppelt so lang wie
  breit, abwechselnd hell und dunkel. Feld 0 liegt oben in der Mitte (vorher links oben), 25 unten. `aufBahn` rechnet Weg und Abstand in einen
  Punkt um, `vonBahn` zurück; darauf beruhen Zeichnung, Ziehen und das Gleiten der Marker um die Bögen.
- **Figuren** auf dem Rad gut ein Fünftel kleiner (Fenster 1440 × 860: 29 statt 37 Bildpunkte, 1920 × 1080: 38 statt 49), die Felder dabei länger. Die Zahl steht am inneren Ende und bleibt frei. Wer zuerst
  kommt, steht an der Zahl, weitere dahinter nach außen; ab vier werden sie kleiner und stehen zu zweit nebeneinander.
- **Spielfeld** mit passend runden Ecken: Figuren lassen sich nicht hinter eine Ecke ziehen, „Alle Figuren zeigen“ berücksichtigt sie.
- In schmalen Fenstern liegen die Zoom-Knöpfe oben in der Mitte des Spielfelds statt über den Figuren.

Übertragen werden weiterhin nur Feldnummern und Meter; gespeicherte Runden und Mitspieler mit Stand 118 bis 123 passen dazu.
Geprüft mit zwei Browsern zugleich (390 bis 2560 Pixel breit): Ziehen auf 17 Felder rundum, Umordnen, Rechte, Ablagen, Ecken. Tests: `spielbrett.test.ts`.

## Stand 125 (24.12.2026): Start ohne Netz vollständig, fehlende Grimoires in der Erschaffung, schmale Handys

Anlass: Stand 122 unter focus-splittermond.ai.studio nachgeprüft (alle Behebungen bestätigt), danach eine weitere Testrunde mit neuen Prüfungen.

**Behoben: Abstürze**
- Ein Held in der Erschaffung, dessen Kultur- oder Abstammungsmodul in einem hier **nicht geladenen Grimoire** steht, zeigte nur noch die Fehlerseite.
  Jetzt steht dort ein Hinweis, eingetragene Werte bleiben und lassen sich austragen, die Regelprüfung der Erschaffung ruht (`ausgesetzt`).
- Ließ sich der **Kartograph** nicht nachladen (ohne Netz), zeigte der ganze Editor die Fehlerseite, auch nach „Neu laden“. Die Experimente stehen jetzt in
  einer `Bereichsgrenze` (`src/app/Bereichsgrenze.tsx`): Fehler dort lassen Kopfzeile und Reiter in Ruhe.

**Behoben: Start ohne Netz**
- PDF, Kartograph und ein Teil der Schriften fehlten ohne Netz, wenn sie vorher nie gebraucht wurden. Der Bau schreibt jetzt `dateien.json`
  (`vite.config.ts`), der Service Worker holt damit alle Teile.
- Dateien unter `assets/` kommen gleich aus dem Zwischenspeicher (Prüfsumme im Namen, sie ändern sich nie). So findet ein noch offenes Fenster seine Teile auch
  nach einer neuen Veröffentlichung. Fehlerseiten werden nicht mehr unter dem Namen eines Skripts gespeichert, alte Fassungen nach 14 Tagen weggeräumt.
- Fehlt der PDF-Teil doch einmal, sagt die Meldung, was zu tun ist.

**Behoben: schmale Handys**
- Die bisherigen Breitentests maßen nur den Seitenrand. Gegen den Rand der Karten und Fenster gemessen ragten bei 320 Pixel rund 30 Stellen heraus, bei der
  erweiterten Probe auch auf üblichen Handys („Anlegen“ bei 410 Pixel). Zeilen brechen jetzt um; Auswahlfelder sind zentral begrenzt (`src/index.css`).
- Geldbeutel: vierstellige Beträge waren abgeschnitten. Der feste Knopf „Würfeln!“ hat eine eigene Fußzeile, darunter schaut nichts mehr hervor.

**Geprüft:** 708 beschädigte Charakterdateien (jedes Feld einzeln verändert), 17 Testhelden ohne Grimoires in Erschaffung und Spiel mit jedem Knopf, jeder Knopf und
jedes Fenster bei 320, 360 und 390 Pixel gegen Karten- und Fensterrand, Spielbrett und Kartograph ebenso in fünf Größen, voller Browserspeicher, Start ohne Netz in Chrome.
Tests: `bereichsgrenze.test.tsx`, `stand117.test.tsx`.

## Stand 126 (24.12.2026): Spielbrett – Stelle auf dem Feld beim Darüberfahren

Fährt die Maus über eine Figur, nennt das Schild neben dem Namen auch Feld und Stelle in der Reihenfolge („Wolf 2 · Feld 12 · 2. von 3“, 1 ist ganz innen,
also zuerst dran), auf dem Rad, in den Ablagen und auf dem Spielfeld, jeweils am Marker unter der Maus. Allein auf dem Feld steht nur das Feld. Die gewählte
Figur zeigt ohne Maus weiter nur ihren Namen. Bildschirmleser bekommen dieselbe Angabe. Tests: `spielbrett/__tests__/brettflaeche.test.tsx`.

## Stand 127 (24.12.2026): Kartograph – + zwischen den Linienpunkten

An der gewählten eigenen Linie sitzt in der Mitte jedes Abschnitts ein kleines **+**, wie in CAD- und GIS-Programmen. Ein Klick setzt dort
einen Punkt, Ziehen setzt ihn und verschiebt ihn gleich; Karte und Infofenster bleiben dabei stehen. Geht auch mit dem Finger und unter „Punkte
bearbeiten“ (dort erst mit „Übernehmen“ gespeichert). Auf Abschnitten unter 46 Bildschirmpunkten erscheint kein +, es läge sonst auf den
Punkten daneben; näher heran ist es da (`zwischenpunkte` in `geometrie.ts`). Das Infofenster meidet auch die +.

Nebenbei behoben: Ein Tipp knapp neben einen Punkt der gewählten Linie wählte sie am Handy ab.

Geprüft im Browser: Klick, Ziehen, Doppelklick, Verwerfen, Übernehmen, Neuladen, Finger. Test: `kartograph.test.ts`.

## Stand 128 (24.12.2026): Spielbrett – höchstens so breit wie die anderen Reiter

Anlass: Auf sehr breiten Bildschirmen (Rückmeldung mit Bild, 2497 Pixel) wurde das Brett langgezogen. Wunsch des Nutzers: so breit wie die anderen Reiter.

- Das Spielbrett hält sich an die Lesebreite von FOCUS (höchstens 1400 Pixel, `index.html`) statt an die ganze Fensterbreite aus Stand 118; Kopfzeile und Reiter
  bleiben beim Wechseln an ihrem Platz. Auf hohen Bildschirmen wächst es höchstens bis etwa zum Quadrat.
- In der Großansicht wird das Brett höchstens 1,65-mal so breit wie hoch und steht in der Mitte.
- `useSeiteBuendig` (nichts rollt neben dem Brett) ist von `useVolleBreite` getrennt; der Kartograph nutzt weiter die ganze Breite.

Gemessen in sechs Fenstergrößen von 1280 × 720 bis 3440 × 1300: gleiche Breite und Lage wie der Reiter „Charakter“, nichts rollt.

## Stand 129 (24.12.2026): Kartograph – Linienpunkte per Doppelklick löschen, Einrasten an Orten

- **Doppelklick auf einen Linienpunkt löscht ihn** (Maus und Finger, 450 ms; OpenLayers ließe nur 250). Ein Teil, von dem nur ein Punkt bliebe,
  fällt ganz weg, so lässt sich auch ein Abzweig entfernen. Zwei Punkte bleiben mindestens. Ein Doppelklick auf ein + setzt nur den Punkt.
- **Einrasten:** Beim Zeichnen springt der Linienpunkt genau auf einen gesetzten Ort, sobald der Zeiger auf 10 Bildschirmpunkte an dessen
  Spitze herankommt oder auf der Nadel steht (`gefangen` in `geometrie.ts`); der Ort bekommt einen goldenen Ring. Gilt auch beim Messen und
  beim Ziehen von Linienpunkten und +. Der Punkt bleibt danach frei: Verschiebt jemand den Ort, wandert die Linie nicht mit.
- Das Infofenster verdeckte manchmal Linienpunkte und fing die Klicks ab. Findet es neben der Linie keinen Platz, weicht es in eine Ecke aus;
  bei Touchbedienung hält es mehr Abstand.

Geprüft im Browser mit Maus und Finger: Löschen, Einrasten bis 9 Punkte Abstand, kein Einrasten ab 14, Messen, Ziehen, Punkte bearbeiten.
Tests: `kartograph.test.ts`.

## Stand 130 (24.12.2026): Kartograph – Doppelklick löscht zuverlässig, + wieder entfernt

- **Doppelklick auf einen Linienpunkt löschte oft nicht:** Schon 2 Bildschirmpunkte Bewegung während des Klicks galten als Ziehen, der Punkt
  rückte ein Stück, statt zu verschwinden. Die Prüfung in Stand 129 klickte ohne jedes Zittern. Jetzt sind 4 Punkte Spiel erlaubt (Finger 10), und
  zwei Klicks gelten bis 500 ms als Doppelklick wie unter Windows. Das gilt für die ganze Karte (`moveTolerance`): Auch Orte lassen sich mit
  unruhiger Hand anwählen und verrutschen dabei nicht mehr.
- **Die + aus Stand 127 sind wieder weg** (Wunsch). Neue Punkte kommen unter „Punkte bearbeiten“ dazu, per Klick oder Ziehen an der Linie.
- Verschieben und Löschen funktionieren dort jetzt genauso wie an der gewählten Linie. Ein einzelner Klick löscht nicht mehr, das ging zu leicht
  aus Versehen.

Geprüft im Browser: 16 Doppelklicks mit 0 bis 4 Punkten Zittern und 60 bis 330 ms Pause in beiden Modi, Einfügen, Einrasten, Finger.

## Stand 131 (24.12.2026): Spielbrett – Zeichnen auf dem Spielfeld

**Entscheidungen des Nutzers:** Bleibendes zeichnet nur der Host. Alle anderen haben allein den Geiststift, der von selbst verblasst. Als Nächstes folgen Bilder
(nur der Host legt sie; Ebenen Boden, Gegenstände und Zeichnung, Figuren; Größe in Metern; Sammlung im Browser).

- **Werkzeuge** (`Zeichnen.tsx`): Geiststift, Stift, Linie, Rechteck, Kreis, Radierer (löscht ganze Striche), dazu Farbe (die fünf der Figuren und Kreide), Strichstärke,
  Füllung, Zurücknehmen und Alles löschen. Die Leiste öffnet der Knopf neben dem Zoom und liegt dann über den Ablagen, so verdeckt sie weder Spielfeld noch Rad.
  Tasten G, S, L, R, K, E, Strg+Z, Esc oder V beendet. Umschalt: 45°-Schritte, Quadrat, Kreis in halben Metern.
- **Maße** stehen beim Zeichnen daneben, für alle sichtbar: Länge, Breite × Höhe, Radius. Alles steht in Metern (`zeichnung.ts`) und liegt unter den Figuren.
- **Geiststift:** live für alle, mit Namen; bleibt nach dem Absetzen 2,5 Sekunden stehen und verblasst dann. Jederzeit auch mit gedrückter rechter Maustaste.
- **Übertragung** (`runde.ts`): Der Stand nennt nur die Fassung der Zeichnung. Änderungen gehen einzeln hinaus; wer eine andere Fassung hat, holt sich das Ganze.
  Es gibt nur die Richtung vom Host zu den anderen: Was Gäste an bleibenden Strichen schicken, wird nicht gelesen. Ältere Stände in derselben Runde sehen keine
  Zeichnung, spielen sonst aber mit.
- **Speicher:** beim Host unter `fokus_spielbrett_zeichnung`, getrennt vom Merkzettel, gelöscht mit der Runde. Höchstens 600 Striche oder 40.000 Zahlen (rund 250 KB).

Geprüft mit drei Browsern zugleich: Rechte, später Dazukommende, Neuladen des Hosts, Radieren und Zurücknehmen; mit 400 Strichen (223 KB) weiter 60 Bilder je
Sekunde beim Ziehen. Noch nicht: über die öffentlichen Dienste. Tests: `zeichnung.test.ts`, `brettflaeche.test.tsx`.

## Stand 132 (24.12.2026): Kartograph – Reisemodus für Linien, Bearbeiten ohne eigenen Modus

- **Reisemodus** (Wunsch): Im Fenster einer Linie zeigt der Knopf „Reisemodus“ dauerhaft, was sonst nur das Messen zeigt: die Länge jedes Abschnitts, am
  Ende Gesamtstrecke und Reisezeit, bei Abzweigen an jedem Ende einzeln. „Unterwegs als“ und Zone wählt man dort je Linie. Beides steht an der Linie
  (`Weg.reise`), also auch in der Datei und bei allen in der Runde. Wer eine Messung als Linie einträgt, bekommt sie gleich im Reisemodus. Braucht einen
  Maßstab. Ist es eng, fällt das überdeckte Schild weg, bis man hineinzoomt. Ältere Stände in derselben Runde lassen die Angabe weg.
- **„Punkte bearbeiten“ entfällt** (Wunsch): Eine angewählte Linie lässt sich sofort bearbeiten. Klick auf die Linie oder Ziehen daran fügt einen Punkt ein,
  Punkte ziehen verschiebt sie, Doppelklick löscht. In den ersten 500 ms nach dem Anwählen fügt ein Klick nichts ein, sonst entstünde beim
  Doppelklick auf eine Linie ein Punkt.
- **Orte rasten an Linienpunkten ein** (Wunsch), beim Setzen und beim Verschieben, bis 10 Bildschirmpunkte.
- **Zeigen leuchtet auch beim Zeigenden:** Bis Stand 129 ging der Klick schon bei 2 Punkten Zittern verloren (siehe Stand 130). Jetzt pulsiert die Stelle
  außerdem deutlicher, mit zwei Ringen wie beim Pingen.
- **Knöpfe umbenannt** (Wunsch): „Neue Karte“ statt „Karte hochladen“, „Karte importieren“ statt „Karte laden (.json)“, an der offenen Karte „Importieren“
  statt „Laden“.

Geprüft im Browser: Reisemodus an und aus, Wahl der Reiseart, Abzweig, Ort am Ende, Datei speichern und importieren, Runde mit Gast (fremde Linie nur lesen,
eigene umschalten), Neuladen, Handy; Bearbeiten mit Zittern und mit Fingern. Noch nicht: über die öffentlichen Dienste.

## Stand 133 (24.12.2026): Kartograph – Infofenster in der Vorschau von AI Studio, Linien rasten aneinander ein

- **In der Vorschau von AI Studio fehlten Infofenster (samt Reisemodus), Zeigen und Pingen.** Dort läuft der Entwicklungsmodus, und React ruft Anfangswerte
  zweimal auf. So entstanden zwei Auflagen für ein Element, und der Inhalt hing in der falschen. Element und Auflage entstehen jetzt zusammen (`useAuflage`).
  Die veröffentlichte Fassung war nicht betroffen. Dass das Zeigen „bei mir“ nicht leuchtete, kam auch daher, nicht nur vom Zittern (Stand 130).
  Bedienprüfungen im Browser laufen künftig auch gegen `vite`, nicht nur gegen den Bau. Test: `auflage.test.tsx` (StrictMode).
- **Linienpunkte rasten an den Punkten anderer Linien ein** (Wunsch), beim Verschieben, Zeichnen und Messen, bis 10 Bildschirmpunkte, mit Ring. Liegt dort
  auch ein Ort, gewinnt der nähere von beiden. An sich selbst rastet eine Linie nicht ein.
- Der Knopf „Reisemodus“ steht auch ohne geladenes Regelpaket bereit; dann zeigt er nur die Strecken.

## Stand 134 (24.12.2026): Kartograph – Orte und Linien ausblenden, drei Signaturen weniger

- **Auge in der Liste** (Wunsch): blendet jeden Ort und jede Linie einzeln aus und wieder ein, „Alle einblenden“ holt alles zurück. Das gilt nur für die eigene
  Ansicht und wird je Karte im Browser gemerkt (`sichtbar.ts`); die anderen in der Runde und die gespeicherte Datei behalten alles. Ausgeblendetes lässt sich nicht
  anklicken, und nichts rastet daran ein. Wer es in der Liste anwählt oder angepingt bekommt, sieht es so lange.
- **Strichpunkt, Doppellinie und Querstriche entfallen** (Wunsch). Vorhandene Linien bleiben: Strichpunkt wird gestrichelt, die beiden anderen durchgezogen,
  auch beim Import älterer Dateien.

Geprüft im Browser gegen `vite` und den Bau: ausblenden, anwählen, neu laden, Runde mit Gast, Ping auf einen ausgeblendeten Ort, alte Datei, Handy.

## Stand 135 (24.12.2026): Version 1.3

- Kopfzeile und Info-Fenster zeigen **1.3** (Wunsch). Die Nummer steht nur noch einmal, in `src/version.ts`; `package.json` zieht mit (1.3.0, vorher 0.6.0).
  Test: `version.test.ts`.

## Stand 136 (24.12.2026): Kartograph – Pingen per Rechtsklick

- **Rechtsklick auf die Karte pingt** (Wunsch), mit jedem Werkzeug, auch mitten im Zeichnen: auf einer Nadel den Ort, sonst die Stelle. Mit dem Finger geht es
  durch langes Drücken (550 ms). Das Werkzeug „Den anderen etwas zeigen“ entfällt. Ohne Runde sieht man den Ping nur selbst.
- Ein Hinweis darauf steht in „Karte teilen“ und unter „Am Tisch“.

## Stand 137 (24.12.2026): Kartograph – „Reise planen“ statt „Reisemodus“

- **Jede Linie hat eigene Reiseoptionen** (Wunsch), in einem eigenen Fenster: „Unterwegs als“ mit Tagesleistung oder eine eigene Angabe (Name frei, km am Tag),
  Zone, Gewaltmarsch, schlechte Umstände in Kilometern. Das Ergebnis steht sofort darunter. Danach zeigt die Linie wie bisher Abschnitte, Gesamtstrecke und
  Reisezeit; „Reise entfernen“ nimmt das zurück. Gerechnet wird mit `regelwerk/reisen.ts`, zur See ohne Zone und Gewaltmarsch.
- Der Knopf „Reise planen“ steht im Infofenster und in der Liste unter der angewählten Linie, dort wurde er zuerst gesucht.
- `Weg.reise` hat dafür `km`, `gewaltmarsch` und `abzug` bekommen. Linien aus Stand 132 bis 136 behalten ihre Angaben.

## Stand 138 (24.12.2026): Spielbrett – Bilder auf dem Spielfeld

**Entscheidung des Nutzers:** Bilder (Dungeons, Gegenstände) legt nur der Host.

- **Ebenen** von unten: Boden, Raster, Gegenstände und Zeichnung, Figuren. Größe, Lage und Drehung stehen in Metern und Grad (`bilder.ts`); das Seitenverhältnis kommt
  vom Bild. Deckende Bilder ab 900 Bildpunkten gelten erst einmal als Boden, alles andere als Gegenstand (umstellbar).
- **Aufnehmen** (`bildaufnahme.ts`): Datei aufs Feld ziehen, Strg+V oder Hochladen. Durchsicht bleibt erhalten. Über 1,5 MB wird als WebP gepackt, höchstens 8 MB und
  4096 (durchsichtig) oder 8192 Bildpunkte; SVG wird abgelehnt.
- **Bedienen:** ziehen, Ecken vergrößern, Griff dreht (Umschalt: 15°), Zahlenfelder in der Seitenspalte. „Maßstab einstellen“: bekannte Strecke im Bild nachziehen und ihre
  Länge angeben. „Festsetzen“ lässt Klicks hindurch, zu erreichen über die Liste „Bilder“. Pfeiltasten, Entf, Strg+D, Strg+Z.
- **Sammlung** (`bildlager.ts`, IndexedDB `fokus-spielbrett`): nur in diesem Browser, merkt sich Größe und Ebene je Bild. Leiste über den Ablagen, Übersicht mit Suche.
- **Übertragung:** Striche und Bilder stehen in einer Liste mit einer Fassung (Stand 131); Geändertes ersetzt, was dieselbe Kennung hat. Die Bilddaten gehen in Blöcken
  (`bildweg.ts`), das kleinste zuerst, Fehlendes wird nachgefordert, der Fingerabdruck geprüft. Bis dahin steht ein Platzhalter in richtiger Größe da.
- `features/runde/bilddatei.ts`: gemeinsame Bildfunktionen, bisher im Kartographen.

Geprüft mit drei Browsern zugleich: Maßstab, Drehen, Rechte, später Dazukommende, Neuladen; ein PNG mit 28 MB (4500 × 3000) lag nach 7 Sekunden bei den anderen; mit
14 Bildern weiter 60 Bilder je Sekunde. Noch nicht: über die öffentlichen Dienste, Safari. Tests: `bilder.test.ts`, `brettflaeche.test.tsx`.

## Stand 139 (24.12.2026): Kartograph – Geiststift wie auf dem Spielbrett

- **Geiststift** (Wunsch, „1:1“): jederzeit mit gedrückter rechter Maustaste, auch mitten im Zeichnen einer Linie, oder als Werkzeug (Taste G) mit linker Taste oder
  Finger. Alle sehen den Strich live und mit Namen, nach dem Absetzen bleibt er 2,5 Sekunden und verblasst. Aussehen, Farben, Dauer und Sendetakt sind die des
  Spielbretts (`GEIST`, `STRICHFARBEN`, `freiPfad` von dort); nur die Breite bleibt beim Zoomen gleich (`Geister.tsx`).
- **Rechtsklick ohne Ziehen pingt** weiterhin, ebenso ein Klick mit dem Werkzeug. Esc bricht den Strich ab, ein zweiter Finger zoomt stattdessen.
- Übertragung (`runde.ts`, Nachricht `geist`): nur die neuen Punkte, höchstens alle 120 ms. Ältere Stände in derselben Runde sehen die Striche nicht.

Geprüft im Browser mit zwei Leuten und am Handy, gegen `vite` und den Bau. Noch nicht: über die öffentlichen Dienste.

## Stand 140 (24.12.2026): Info-Fenster nennt FOCUS ein inoffizielles Fanprojekt

- Im Menü unter „Info“ stand „Offizielles Regelsystem“ neben dem Namen des Verlags. Jetzt: „Inoffizielles Fanprojekt auf Grundlage des Splittermond-Grundregelwerks
  (Uhrwerk Verlag)“ (Wunsch).
- Zwei Kommentare im Kartographen umformuliert: Ein Alltagswort darin ist zugleich ein Eintragsname (Grundsatz 3).

## Stand 141 (24.12.2026): Spielbrett speichern und laden

- **Nur der Host** (Wunsch): „Speichern“ und „Laden“ in der Karte mit dem Code; laden geht auch, indem man die Datei aufs Feld zieht. Eine .json-Datei enthält alles, was auf
  dem Brett ist: Rad, Spielfeld, Zeichnung und Bilder samt Bilddaten (`datei.ts`, Format `focus-spielbrett`, Fassung 1, höchstens 400 MB).
- **Laden ersetzt das Brett bei allen**; vorher wird gefragt, mit „Jetziges Brett erst speichern“. „Figuren der Mitspieler behalten“ (voreingestellt, sobald jemand am Tisch
  sitzt) lässt deren Figuren stehen und nimmt aus der Datei nur die des Hosts.
- **Wem gehört was:** Figuren des damaligen Hosts bekommt der jetzige. Mitspieler werden an der Kennung ihres Browsers erkannt, sonst am Namen; wer noch fehlt, bekommt seine
  Figuren beim Beitreten. Deshalb ist die Kennung eines Gastes jetzt für alle Runden dieselbe (`gastKennung`).
- Bilder aus der Datei werden einzeln geprüft (Größe, Fingerabdruck, lesbar) und kommen in die Sammlung. Nach dem Laden zeigen alle Browser das ganze Feld (`szene`).

Geprüft mit drei Browsern, auch auf einem anderen Rechner in einer neuen Runde und gegen `vite`. Tests: `datei.test.ts`.

## Stand 142 (24.12.2026): Neue Projektseite auf GitHub

- `README.md` neu geschrieben (Wunsch): was FOCUS heute kann, entwickelt mit Google AI Studio und Claude, gedacht für das Hosting in Google AI Studio. Der alte Text
  nannte Dinge, die es nicht mehr gab (helles Design, frühere Ordner, Version 0.3). Bilder in `docs/readme/`: aus dem Editor nur mit dem Grundregelwerk,
  Titelbild, Landkarte und Waldlichtung selbst erzeugt.
- `metadata.json` stand noch auf „FOKUS 1.2“, jetzt „FOCUS 1.3“; `version.test.ts` prüft es mit.

## Stand 143 (24.12.2026): Kartograph – auf Herz und Nieren geprüft, Runden abgesichert

Geprüft mit einem eigenen Angreifer, der das echte Protokoll spricht, als Client, als Host und ohne Code. Dieselben Fälle stehen als Tests in
`kartograph/__tests__/sicherheit.test.ts`. Vermittlung und Rundenkern gelten auch fürs Spielbrett. Gemischte Runden mit Stand 140 funktionieren in beiden Richtungen.

- **Wer nur mithört** (die Dienste sind öffentlich), sieht weder Code noch Inhalt. Mitgeschnittenes ließ sich aber nach dem Neuladen des Hosts noch einmal
  abspielen. Jede Nachricht trägt jetzt Kennung und Nummer ihrer Verbindung (`_l`, `_n`), Aktionen dazu die Verbindung des Hosts (`an`). Aufgehobenes und
  Übergroßes vom Dienst zählt nicht, bei einer Flut fällt der Rückstand weg.
- **Verspäteter Abschied:** Riss eine Verbindung ab, kam der Abschied oft Minuten später und warf den längst Zurückgekehrten kurz hinaus. Er gilt nur noch für
  seine eigene Verbindung.
- **Client:** Pings und Geiststriche sind je Person und insgesamt begrenzt, höchstens 40 Leute am Tisch, Bild und Inhalt gehen nicht beliebig oft hinaus. Gäste
  füllen höchstens 400 der 500 Orte und 150 der 200 Linien; alle Linien zusammen haben höchstens 20.000 Punkte. Neu für den Besitzer der Karte: „Alles von …
  löschen“ (`loescheVon`).
- **Host:** Eine erfundene Bildgröße fror den Browser des Gastes ein, Riesenbilder kosteten Gigabytes, und Bilder fremder Karten blieben für immer liegen. Jetzt gelten
  8192 Bildpunkte je Seite und 8 MB auch für Empfangenes und Importiertes, und nur die drei letzten fremden Bilder bleiben.
- **Tempo:** Was aus dem Netz kommt, zeichnet die Ansicht höchstens einmal je Bild neu; in der Liste nur die geänderte Zeile. Eine Änderung auf einer Karte mit 500
  Orten und 200 Linien kostet rund 70 % weniger Rechenzeit.
- **Bekannt und offen:** Wer den Code hat und das Programm umbaut, kann sich gegenüber anderen Gästen als jemand anderes oder als Host ausgeben (deren Einträge ändern,
  falsche Karte zeigen, sie aus der Runde werfen). Einträge des Hosts, Name, Maßstab und Bild bleiben geschützt. Dagegen hülfen nur unterschriebene Nachrichten.

## Stand 144 (24.12.2026): Spielbrett geprüft und gegen Missbrauch gehärtet

Auftrag: Host und Client „auf Herz und Nieren“ prüfen, dazu Geschwindigkeit und Sicherheit. Die Angriffe wurden mit einem umgebauten Programm wirklich ausgeführt, auf
eigenen Runden und einem eigenen Dienst. Was gelang, ist behoben und steht als Test in `sicherheit.test.ts`. Verbindung und Kern gehören auch dem Kartographen;
zusammengeführt mit Stand 143, dessen offene Stelle („dagegen hülfen nur unterschriebene Nachrichten“) damit geschlossen ist.

- **Schlüsselpaar** (`runde/vermittlung.ts`): Bisher teilten alle nur den Schlüssel aus dem Code; damit konnte jeder am Tisch die Runde im Namen des Hosts beenden, falsche Stände
  verschicken, Figuren anderer löschen oder jemanden aussperren. Jetzt hat jeder Browser ein Schlüsselpaar (ECDSA P-256) und unterschreibt jede Nachricht samt Raum und Kanal. Die
  Kennung ist der Fingerabdruck des öffentlichen Schlüssels (32 Zeichen). Der geheime steht nur im Merkzettel des Browsers, nicht in der .json-Datei.
- **Jede Nachricht gilt einmal:** Verbindung und Nummer stehen unter der Unterschrift, der Host merkt sich `bis` auch über das Neuladen. Vorher konnte jemand ohne Code
  Mitgeschnittenes wieder einspielen und Gäste laufend aus der Runde werfen. Das ersetzt `_l`, `_n` und `an` aus Stand 143.
- **Zwei Hosts:** Meldet sich in einer Runde ein zweiter, werden Host und Gäste gewarnt. Beim Fortsetzen gilt nur der Host von vorher.
- **Grenzen:** 20 Figuren je Mitspieler, 10 Plätze nur für den Host; 60 Nachrichten je Person und Sekunde, 20 davon für Stifte und Ziehen; Pakete über 400 KB werden
  übergangen; Zeichnung und Bilder gibt es für dieselbe Person nicht beliebig oft. Bilder höchstens 8192 Punkte je Seite, auf dem Feld zusammen 300 MB und 600 Millionen Punkte
  (eine Datei von 58 KB belegte vorher 1,6 GB). Bei Mitspielern bleiben höchstens 40 nicht mehr gebrauchte Bilder liegen.
- **Namen** ohne Steuerzeichen, umgedrehte Schreibrichtung und Zeichentürme; Dateien werden beim Laden neu durchgezählt.
- **Geschwindigkeit:** Bewegungen anderer zeichneten die ganze Ansicht neu, mit drei Leuten in Bewegung war der Rechner des Hosts ausgelastet. Jetzt zeichnet sich nur das Brett neu
  (`useBewegt`), nur geänderte Marker, gesammelt etwa 30-mal je Sekunde.
- **Behoben:** Trat jemand im selben Browser mit einem zweiten Tab bei, gehörten ihm nach dem Zurückkommen seine Figuren nicht mehr.
- Beide Bereiche haben eine neue `FASSUNG`: Wer noch die alte Seite offen hat, findet neue Runden erst nach dem Neuladen (anders als bei Stand 143). Figuren und Orte, die Mitspieler vorher angelegt haben,
  gehören danach niemandem mehr und werden vom Host geführt.

Was bleibt: Wer den Code kennt, kann mitlesen, mit dem Geiststift stören und den Dienst mit Nachrichten überschütten. Dagegen hilft: speichern, neue Runde, laden. Der öffentliche
Dienst kann ausfallen und sieht, dass gespielt wird, aber nicht was.

Geprüft mit bis zu vier Browsern: alle Funktionen, drei Dauertests mit Zufallszügen, Neuladen und Ausfällen (am Ende überall dasselbe Brett, Speicher stabil), Volllast mit 50 Figuren,
400 Strichen, 15 Bildern und acht Leuten in Bewegung. Noch nicht: über die öffentlichen Dienste, Safari.

## Stand 145 (25.12.2026): Spielbrett – der Host stellt höchstens 20 Figuren auf, jeder Mitspieler 5

- Wunsch von Johann; ersetzt die Grenzen aus Stand 144 (`FIGUREN_HOST`, `FIGUREN_JE_GAST`, `platzFuer` in `brett.ts`). Durchgesetzt wird es im Browser des Hosts, also auch gegen ein
  umgebautes Programm. Wer seine Figuren aufgestellt hat, liest das unter dem Knopf.
- Es zählt, wem eine Figur gehört: Was der Host jemandem zuweist, belegt dort einen Platz und wird beim Host frei. Zuweisen und Laden geht auch über die Grenze hinaus, nur
  aufstellen lässt sich dann nichts Neues.
- Das Brett fasst jetzt 80 statt 60 Figuren. Mitspieler kommen zusammen nur bis 60, die 20 des Hosts bleiben immer frei.
- Nachtrag: danach noch einmal ausführlich als Host und Client geprüft (sechs Browser, volle Plätze, Zuweisen und Laden über die Grenze, Neuladen, Angriffe, zwei Dauertests, `vite`).
  Einziger Befund: Der Hinweis unter dem Knopf stimmte nicht, wenn jemand schon mehr als erlaubt hat; er ist umformuliert.

## Stand 146 (25.12.2026): Layout gegen das CD geprüft (FUNDAMENT §3)

Alle fünf Reiter (Desktop 1440 px und Handy 390 px), der Charakterdialog und drei Dialoge (Fertigkeitsprobe, Zaubern,
Einstellungen) mit dem Archetyp Selesha Maradoh fotografiert und gegen das Mockup und die Regeln aus §3 geprüft.

- **Gold ist knapp (Regel 1):** Würfelsymbole auf Fertigkeits-, Attribut-, Kampf- und Magieschulknöpfen, Uhren in den
  Tick-Marken, Attributwerte und -kürzel, Fertigkeitswerte, Summenzeichen und EP-Kosten im Reiter Charakter, „x Punkte
  (Erschaffung)“ bei Stärken und Ressourcen, die SP-Anzeige und die Trennlinien zwischen Meisterschaften in den Magieschulen
  sind nicht mehr gold. Rahmen der Status-Karte, der Inventar-Kopfkarte, des Geldbeutels, der Münzfelder, des Schalters
  „Mit Traglast spielen“ und der Archetyp-Karten von Gold auf `rahmen`.
- **Jede Farbe hat eine Bedeutung (Regel 3):** Der freie Fokus war türkis (`temporaer` = temporäre LP); jetzt ist er wie
  im Mockup die leere Spur, die Leiste zeigt von links kanalisiert, erschöpft, verzehrt. Die Münzpunkte sind weg (Kupfer
  war rot = Schaden), die Buchstaben S/L/T bleiben. „Ausgerüstet“ und „Muttersprache“ waren grün (= Gesundheit); jetzt
  goldene bzw. neutrale Marke. „Ausgegeben“ im EP-Protokoll war orange (= erschöpft), jetzt `schrift`.
- **Bedeutungsfarben nicht als Schrift (Regel 2):** „(liegend)“ bei der VTD in `leise` statt `erschoepft`.
- **Keine Leuchteffekte (Regel 5):** Schatten um den ganzen App-Rahmen entfernt (er warf einen dunklen Streifen hinter das
  Protokoll).
- **Lesbarkeit (Regel 6):** Die kleinen Zusätze bei den abgeleiteten Werten („(Zustand)“, „(+1)“, „(liegend)“) standen in
  Cinzel-Versalien in 11 px; jetzt Merriweather.
- **Einheitlich:** Kampffertigkeiten und Magieschulen sehen aus wie die allgemeinen Fertigkeiten (fett, Wert groß, gleicher
  Hover); Attributknöpfe mit Rahmen wie die Fertigkeiten; Zaubernamen im Schnellzugriff fett wie in den Magieschulen,
  Zauberstab in `magie` statt Gold. Meisterschafts- und Zauberzeilen im Reiter Charakter mittig ausgerichtet, die EP-Spalte
  steht mit und ohne Entfernen-Knopf an derselben Stelle. Untertitel „Handlungen im Kampf“ ausgeschrieben.

Offen (Geschmacksfragen, nicht geändert): Die EP-Plakette „Verfügbar“ schwebt unten über dem Inhalt; die Hinweise über der
Inventarliste (Startvermögen, Handwerkszeug, Reserven) stehen ohne Karte; Wirkungsboni auf Fertigkeiten und „Kosten −1“ im
Zauberdialog sind grün; ausgerüstete Waffen haben einen goldenen Rahmen; Sekundärknöpfe mit Goldrahmen gibt es je Karte einen.

## Stand 147 (25.12.2026): Kartograph nach den Unterschriften noch einmal geprüft

Auftrag: die offene Stelle aus Stand 143 schließen (ein umgebautes Programm gibt sich als jemand anderes oder als Host aus) und danach noch einmal umfangreich testen. Geschlossen hat
sie schon Stand 144 im gemeinsamen Kern, auch für den Kartographen; hier ist das praktisch nachgeprüft und ein Rest behoben.

- **Behoben:** Trifft jemand Neues zuerst auf einen falschen Host, kam die Warnung zwar an, der Kartograph zeigte sie beim Warten aber nicht: Man saß ohne Erklärung vor „Karte wird
  geholt …“. Jetzt steht sie dort. Wer von zweien der echte ist, kann das Programm nicht wissen; schon Dabeigewesene behalten ihren Host.
- Die Warnungen sagen, was zu tun ist (neue Runde, neuer Code), passen für Brett und Karte und bleiben auch im Kartographen lang genug stehen.
- „Keine offene Runde gefunden“ nennt jetzt auch den Grund, der nach Stand 144 am häufigsten sein dürfte: Einer hat die Seite noch in der alten Fassung offen.
- **Tests:** falscher Host gegen neue Gäste, „hostweg“, Ping und Abschied unter fremdem Namen, untergeschobene Bildstücke, Hinweis beim Warten. Gegenprobe: Schaltet man die jeweilige
  Absicherung ab, schlägt jeweils ein Test an.

Geprüft im Browser, Bau und Entwicklungsmodus, mit eigenem Dienst: 27 Schritte mit Host und zwei Mitspielern; alle Werkzeuge einzeln, am Handy auch mit dem Finger; umgebauter Client,
umgebauter Host, Mithörer ohne Code, Nachrichtenflut, präparierte Dateien; dieselben Fälschungen am Spielbrett. Zufallstest zweimal drei Minuten (Host und drei Mitspieler, 3500 Änderungen,
24-mal neu geladen, 30 gekappte Verbindungen, ein Störer durchgehend): am Ende überall dieselbe Karte, niemand hinausgeworfen. Unterschreiben und Prüfen kosten zusammen etwa 0,2 ms je
Nachricht; unter Volllast ist gegenüber Stand 143 kein Unterschied messbar. Noch nicht: über die öffentlichen Dienste, Safari.

## Stand 148 (25.12.2026): Testkampf mit fünf Helden – Meisterschaften rechnen mit

Auftrag: fünf Testcharaktere mit je 1000 EP, gegeneinander kämpfen lassen, alle nicht experimentellen Inhalte prüfen. Ragna (Mensch, Schwert und Schild), Borgrim (Zwerg, Hiebwaffen und
Felsmagie), Silvain (Alb, Bogen), Fizz (Gnom, Feuermagie), Urs (Varg, Handgemenge) mit Hund, dazu ein Bär als Gegner. Ein unabhängiger Rechner (nur aus dem Buchtext) hat EP, freie
Plätze, abgeleitete Werte und jede Zahl der Kämpfe nachgerechnet: Nahkampf 138, Fernkampf 75, Zauberei 45, Handgemenge mit Manövern 36 Prüfungen, am Ende ohne Abweichung.

**Hauptbefund: Meisterschaften, die der Editor nur als Text kannte.** Datenseite `Werkzeuge/regelpakete/meisterschaften_werte.py` (Felder mit Belegsätzen), Leseseite
`regelwerk/meisterschaftswerte.ts`; Tabelle „Regelquellen“ in FUNDAMENT.md ergänzt.

- **Zauber:** +1 Schaden (Flammenherz, Herz des Zerstörers), doppelte Reichweite (Fernzauberer), kein Getümmel-Malus (Gezielte Zauber), Wundabzug eine Stufe weniger, Heilzauber +3.
  „Zauber verzögern“ gilt nur noch für die Schule, in der es gelernt ist.
- **Kampf:** voller Schaden beim Umreißen, echter Schaden waffenlos, Erfolgsgrade der Aktiven Abwehr (Antäuschen I–III mit den Grenzen der Ausrüstung), waffenlose Abwehr (mit Block auch
  gegen Bewaffnete), Starker Wurfarm. Zusätzlicher Schaden in einer Lage (Überraschungsangriff, Zielschuss) ist anklickbar und steht in der Rechnung. Meisterschaften, die ein Manöver
  ändern (Sturmlauf, Kettenfesseln, Eleganter Klingenwirbel …), stehen mit ihrem Text am Manöver; bei Umreißen und Entwaffnen steht die fertige Schwierigkeit für das Ziel.
- **Proben:** Klettern, Springen, Spuren verfolgen, Tauchen, Luft anhalten, Langstrecke, Jagd, Aufführung, Koordinieren und Wetter rechnen mit den passenden Meisterschaften. Höhere
  Meisterschaften, die nur einen Bonus erhöhen (Tierexperte, Meisterjäger, Erzfeind …, in den Grimoires die Stufen II), geben jetzt diesen Bonus; die Art wird bei der Meisterschaft gewählt.
- **Heilkunde, Wasser, Reise, Suche:** 3 Schaden weniger bei Misserfolg, „Heilung fördern“, Tierarzt, Arbeit und Kampf unter Wasser, Wildnisläufer, schnelle Suche, haltbare Kräuter.
- **Licht, Sturz, Sterben, Einstellung:** Nachtsicht, Abrollen, Zäh (doppelte Zeit), Erwählter der [Wesen].
- **Grimoires:** rund 20 Meisterschaften aus Die Magie (Schaden, Reichweite, Formel, Fokuskosten mit Mindestkosten 2), einzelne aus Bestienmeister, Jenseits der Grenzen, Hinter dem
  Schleier und Selenia. Diese fünf neu laden; die übrigen acht sind unverändert.

**Weitere Befunde, behoben:**

- **Kreaturen und Gefolge** konnten ihre Manöver nicht ansagen. Der Angriffsdialog liest die Meisterschaften jetzt aus dem Wertekasten (`regelwerk/kreaturmeisterschaften.ts`), samt fester
  Schwierigkeit („Umreißen [Schwierigkeit 20]“) und Beschränkung auf eine Waffe („[Klauen]“); Schmerzwiderstand senkt ihren Wundabzug. Der Entfernungssinn des Helden galt auch für
  Schüsse des Begleiters.
- Neuer Heldengrad: Der Splitterpunkt kommt gleich zum aktuellen Vorrat, nicht erst mit der nächsten Sitzung; Rückgängig nimmt ihn wieder.
- Großmeister einer profanen Fertigkeit zeigte den Text der Magieschulen (S. 201 statt S. 92).
- Freie Meisterschaft ohne erfüllte Voraussetzung (S. 92) ging auch mit dem freien Platz einer höheren Schwelle.
- Dornenhandschuh und Liandia standen doppelt im Katalog, einmal ohne Fertigkeit und Schaden.
- Wundschock: Das Würfelergebnis wird mit einem Klick übernommen. Bedingte Boni ohne Bedingung zeigen den ganzen Satz statt nur „−3 auf Proben“.

Geprüft: 1333 Tests, Prüfsuite ohne neue Befunde, Klicktest über alle fünf Helden (Handy 390 und 320 px, Desktop), PDF und JSON (Ausgabe, Einlesen, gleiche Werte). Nicht: Safari.

## Stand 149 (25.12.2026): Spielbrett und Kartograph – Bilder halten die Züge nicht mehr auf

Auftrag: die offene Prüfung aus Stand 147 und 144 über die öffentlichen Dienste. Veröffentlichte Fassung (mindestens Stand 147), Host und Gast als zwei Tabs an einem Rechner; der Gast ohne den
gemeinsamen Bildspeicher, damit die Bilder wirklich übers Netz gehen.

- **Befund:** Solange beim Host ein Bild hochlädt, kamen seine Änderungen erst nach bis zu 8 Sekunden an (sonst 0,1): Sie standen auf derselben Verbindung hinter den schon abgeschickten Blöcken
  an. Eine kleinere Puffergrenze hilft nicht, der Stau liegt hinter dem Browser (`bufferedAmount` sieht ihn nicht).
- **Behoben** (`runde/vermittlung.ts`): Bilder gehen beim Senden über eine zweite Verbindung zum selben Dienst. Sie öffnet sich mit dem ersten Block und schließt sich nach 30 Sekunden Ruhe. Lässt der
  Dienst keine zweite zu, laufen Bilder wie bisher; reißt sie ab, bleibt die Runde bestehen. Thema, Verschlüsselung und Unterschrift sind gleich geblieben, ältere Fassungen verstehen sich damit.
- **Gemessen** mit dem neuen Code über HiveMQ und EMQX, 1,5 MB: alle Blöcke unversehrt, Änderungen währenddessen im Mittel nach 0,2, höchstens nach 0,5 Sekunden.
- Tests: `runde/__tests__/bildverbindung.test.ts`.

Sonst ohne Befund: Hosten und Beitreten, Figurengrenzen 20 und 5, Ziehen, Zeichnen, Geiststift, Zuweisen, neuer Kampf, Speichern und Laden, Neuladen auf beiden Seiten, Beenden; Maßstab, Orte, Linien,
Rechte, Ping, „Alles von … löschen“, Importieren. Noch nicht: zwei verschiedene Netze, Safari. Offen: Im eingebauten Browser der Claude-App ließ sich der Service Worker nicht anmelden
(`sw.js` selbst ist erreichbar); ob das nur dort so ist, ist nicht geprüft.

## Stand 150 (25.12.2026): Spielbrett und Kartograph – Grenzen für Pings und Geiststift

Auftrag von Johann: Niemand soll den Host mit zu vielen Pings oder Geiststrichen überlasten können. Zahlen und Regeln stehen für beide in `runde/grenzen.ts`.

- **Pings** (Kartograph): je Person 4 auf einmal, danach einer je Sekunde; zugleich zu sehen höchstens 3 je Person. Vorher kamen etwa 25 je Sekunde durch, und ein Störer verdrängte die der anderen.
- **Geiststift** (beide): je Person 10 neue Striche auf einmal, danach 2 je Sekunde. Ein begonnener Strich lässt sich immer zu Ende ziehen. Zu sehen höchstens 8 je Person und 40 von allen Mitspielern.
- **Alle Mitspieler zusammen:** 12 Pings auf einmal, danach 4 je Sekunde; 30 Striche, danach 10 je Sekunde. Der Host zählt nicht mit, und Gäste verdrängen seine Striche nicht.
- **Zweimal gebremst:** beim Absender, der dann „Kurz warten …“ liest, und bei jedem Empfänger, falls jemand ein umgebautes Programm benutzt. Figuren, Orte und Linien sind nicht betroffen.
- **Behoben:** Auf dem Spielbrett zählten Geiststriche, die gleich als abgesetzt ankamen, gar nicht mit, und es gab keine Grenze für alle zusammen.

Geprüft im Browser mit einem Störer, der rund 400 Nachrichten je Sekunde schickt: Der Host behält 57 bis 59 Bilder je Sekunde. Tests: `grenzen.test.ts` und beide `sicherheit.test.ts`.
Was bleibt: Wer den Code hat, kann den Vermittlungsdienst selbst mit Nachrichten überschütten. Dagegen hilft nur eine neue Runde mit neuem Code.

## Stand 151 (26.12.2026): Spielbrett – Seitenleiste einklappen

Wunsch von Johann: das Brett auf voller Breite.

- Knopf neben „Code kopieren“ klappt die Seitenleiste ein, einer in der freien Ecke oben rechts neben der Rundung des Rads klappt sie wieder aus. Für Host und Mitspieler, jeder für sich; gemerkt für
  den Tab, auch nach dem Neuladen. Nur dort, wo die Leiste neben dem Brett steht; auf schmalen Fenstern steht sie wie bisher darunter.
- In der Großansicht nimmt das Brett ohne Leiste die ganze Fensterbreite, sonst bleibt es beim 1,65-Fachen der Höhe.
- Reißt die Verbindung ab, während die Leiste zu ist, steht das unter dem Knopf.
- Test: `seitenleiste.test.tsx`; im Browser bei 1600, 1100 und 800 Pixel Breite angesehen.

Vorher Stand 150 in der veröffentlichten Fassung über den öffentlichen Dienst geprüft, ohne Befund: Hosten, Beitreten, Bild während des Ziehens, Grenzen für Pings und Geiststriche mit Hinweis, Beenden.

## Stand 152 (26.12.2026): Spielbrett – eine Figur für den eigenen Charakter

Wunsch und Vorgaben von Johann. Ersetzt für diese eine Figur die Entscheidung, dass nur die Spielleitung die Tickleiste führt; alle anderen Figuren bleiben, wie sie waren.

- **Verknüpfen** (`FigurDialog.tsx`): Häkchen „Mein Charakter“ neben dem Namen, beim Aufstellen und beim Ändern eigener Figuren. Trägt den Namen ein und merkt sich Symbol und Farbe je Charakter. Je
  Charakter eine Figur in einer Runde. Die Verknüpfung liegt nur in diesem Browser (`eigener.ts`, `fokus_spielbrett_held`), nicht im Charakter; an die Runde geht nichts Neues, ältere Fassungen
  verstehen sich damit.
- **Initiative:** im Menü der Figur (bei eingeklappter Leiste als Knopf in der Ecke) und wie bisher in Spielen und Kampf & Magie. Der Wurf stellt die Figur auf ihr Startfeld. Ist sie noch nicht angelegt,
  beginnt sie dort, sobald es sie gibt (30 Minuten lang). „Der Kampf läuft schon“ zählt ab dem aktuellen Feld (GRW S. 157).
- **Häkchen „Figur auf dem Spielbrett bewegen“** (`components/play/FigurBewegen.tsx`) in Angriff samt Schildstoß und Hilfsangriff, Zauber, Aktiver Abwehr, Ausweichsprung, Fertigkeitsproben, Trinken,
  Heiltrank im Heildialog, neben „Löschen“. Es erscheint nur, wenn die Figur auf dem Rad steht oder dort wartet, und ist dann gesetzt. Die Ticks sind ausgerechnet (herausragend, Patzer, Benommen,
  Meisterschaften) und änderbar. Bei Proben ohne feste Dauer bleibt das Feld leer, dann bleibt die Figur stehen. Proben ziehen beim Schließen nach dem Wurf, alles andere beim Abschließen.
- **Zwei Schritte** bei Zaubern und Fernkampf: „Erst nur: Magie fokussieren (4 Ticks)“ zieht den kontinuierlichen Teil und schließt das Fenster; beim nächsten Öffnen bleibt nur der Rest. Eine Reaktion
  dazwischen bricht das in der Regel ab und zählt vom aktuellen Tick aus (GRW S. 158), Abbrechen führt aufs Abwartefeld (S. 167). Das aktuelle Feld ist ein Vorschlag: die Figur hinter der größten Lücke.
- **Rückgängig** stellt auch die Figur zurück, solange sie noch dort steht; dazu „Figur zurück“ in der Meldung.
- Begleiter bewegen nichts. Weggelassen gegenüber dem Vorschlag: ein Schalter des Hosts für die ganze Runde und ein Zeichen „fokussiert“, das alle sehen; beides bräuchte neue Nachrichten zwischen den Browsern.
- Tests: `eigener.test.tsx` (mit den Buchbeispielen von S. 157 und 158). Im Browser mit Host und Mitspielerin, je einem Archetyp, bei 1500 und 390 Pixel Breite durchgespielt, auch nach dem Neuladen.

## Stand 153 (26.12.2026): Dialoge – keine Knöpfe mehr für Standardwerte

Wunsch von Johann: Ein Wert ist entweder vorgegeben oder man trägt ihn selbst ein. Alle Dialoge durchgesehen.

- **Entfernt:** im Angriff die Verteidigung (15 bis 24) und die Schadensreduktion (0 bis 6) des Ziels, beim Zaubern die Schwierigkeit (15 bis 30), in der Fertigkeitsprobe die Orientierungswerte
  (15 bis 35), bei den Fokuskosten die zehn Notationen, bei „EP hinzufügen“ die Schnellauswahl.
- Die Orientierungswerte aus dem Paket (GRW S. 17) stehen in der Fertigkeitsprobe als Hinweis am Feld „Schwierigkeit“, wenn man mit der Maus darauf zeigt.
- **Geblieben**, weil dahinter eine Regel oder der eigene Stand steht: Schwierigkeiten einer gewählten Anwendung, Hitze- und Kältestufen, Kleidung, Affinität, Lichtverhältnisse, „Echter Schaden“ und
  „Alles“ bei der Heilung. Ebenso die Schritte −5, +5 und +10 bei Schaden, Heilung und Gesamt-EP: Sie ändern den eingetragenen Wert, sie ersetzen ihn nicht.
- Test: `keineVorgabeknoepfe.test.tsx`; im Browser bei 1200 und 390 Pixel Breite angesehen.

Offen: Löscht man bei Verteidigung oder Zauberschwierigkeit alle Ziffern, springt das Feld sofort auf 15 zurück (war schon vorher so). `QuickNumberInput.tsx` hat noch eine Schnellwahl, wird aber nirgends benutzt.

## Stand 154 (26.12.2026): Meisterschaften aus den Grimoires – Zaubern, Schaden und Schutz

Auftrag von Johann: nach Regeln suchen, die im Text stehen, aber nicht gerechnet werden. Dies sind die ersten beiden Gruppen; elf Einträge haben jetzt Rechenangaben mit Belegsatz. Das GRW-Paket
bleibt gleich, neu zu laden sind die Grimoires Die Magie, Jenseits der Grenzen und Die Götter.

- **Zaubern** (`meisterschaftswerte.ts`, `CastSpellModal.tsx`), jeweils nur für die Schule, unter der die Meisterschaft gelernt ist: doppelte Wirkungsdauer, doppelte Wirkungsweite kanalisierter
  Zauber (`KanalHinweis.tsx`), Verstärkung mit weniger verzehrtem Fokus. Zum Anklicken: doppelte Zauberdauer für einen zusätzlichen Erfolgsgrad (nur vor dem Wurf) und mehr Heilung für einen
  erschöpften Fokuspunkt.
- **Schaden und Schutz:** Schadensreduktion, die nur in einer Lage gilt, ist im Schadensdialog anklickbar (auch die schon erfassten Einträge dieser Art). Immunität gegen eine Schadensart setzt den Schaden
  auf 0. Zusatzschaden für Zauber jeder Schule gegen einen Typus. Ein Merkmal, das alle Angriffe erhalten, gilt auch für Waffen anderer Fertigkeiten.
- **Behoben:** Zauber ohne Schaden bieten keinen Zusatzschaden mehr an.
- **Auslegung:** Der zusätzliche Erfolgsgrad lässt sich einsetzen, zählt aber nicht dafür, ob die Probe herausragend gelungen ist.
- **Bleibt Hinweis:** Werte, die von der Ressource Glaube abhängen, und Lebenspunkte, die eine Immunität zurückgibt.

Tests: `stand154.test.tsx` mit erfundenen Einträgen. Im Browser mit allen Grimoires geprüft, je mit und ohne die Meisterschaften.

## Stand 155 (26.12.2026): Angriff und Zaubern – Zielwert leer, bis er eingetragen ist

Mit Johann abgestimmt, Fortsetzung von Stand 153 (dort als offen notiert).

- **Verteidigung des Ziels** (Angriff, Schildstoß, Angriffe der Begleiter) und **Schwierigkeit eines Zaubers** ohne festen Wert: Das Feld beginnt leer statt mit 15 und bleibt leer, wenn man es löscht.
  Vorher sprang es auf 15 zurück, aus „19“ wurde so „1519“. Zauber mit fester Schwierigkeit sind unverändert.
- Ohne Wert sind Würfelknöpfe, „Übernehmen“ beim Tisch-Wurf sowie − und + gesperrt; darüber steht, was fehlt.
- Leert man das Feld nach dem Wurf, bleibt das Ergebnis stehen, bis eine neue Zahl eingetragen ist; beim Verlassen zeigt das Feld wieder den letzten Wert.
- Neu: `components/play/useZielwert.ts`, von beiden Dialogen benutzt. `openRollForWeapon` hat die Angabe `targetVTD` nicht mehr: Beide Aufrufer gaben dort fest 15 mit.

Tests: `keineVorgabeknoepfe.test.tsx` erweitert; im Browser bei 1000 und 390 Pixel Breite angesehen.

## Stand 156 (26.12.2026): Große Prüfung – jede Meisterschaft, jeder Zauber, jede Waffe, jeder Knopf

Auftrag von Johann: ein Charakter mit allen Meisterschaften und Zaubern, damit alles prüfen, was die Dauer von Zaubern und Angriffen ändert, und jeden Knopf mindestens einmal drücken. Geprüft wurde
Stand 155 (veröffentlichte Fassung und eigener Bau sind Datei für Datei gleich) mit den dreizehn Grimoires.

**Umfang:** 892 Meisterschaften (1462 Einträge, weil allgemeine je Fertigkeit zählen), 619 Zauber (1032 mit allen Schulen) und 898 Gegenstände an einem Helden. 358 Waffenangriffe, noch einmal 358 mit dem Relikt-Baustein „WGS −1“, 72 Rüstungen und Schilde und
4128 Zauberfenster gegen eine eigene Rechnung; dazu an allen 619 Zaubern jede Erfolgsgrad-Möglichkeit hin und zurück (7106 Klicks) und das Abschließen mit Figur auf dem Rad. Knöpfe: 748 Stellen im
Quelltext, 734 im Browser gedrückt, die übrigen in den Tests.

**Behoben**

- **Mondzeichen, das eine Kampfhandlung verkürzt:** stand nur im Protokoll. Jetzt neben „Figur auf dem Spielbrett bewegen“ wählbar, einfach und verstärkt. Es kürzt den Schritt, bei dem es am meisten
  bringt, nie unter das Minimum; den Splitterpunkt kostet es erst beim Abschließen (`FigurBewegen.tsx`, `kampfhandlungKuerzer`). Neue Aktion `PLAY_SPLITTER_AUSGEBEN`.
- **Gelegenheitsangriff:** Eine Meisterschaft, die ihn beschleunigt, zählt im Angriffsfenster. Als Reaktion bricht er eine Vorbereitung ab und zählt vom aktuellen Tick aus wie die Aktive Abwehr.
- **Brennend löschen** dauert mit der passenden Meisterschaft kürzer (`abschuettelnTicks`).
- **Zauberdauer „+2 Minuten“** bei Zaubern, deren Dauer in Ticks angegeben ist: „2 Minuten und 6 Ticks“ statt unverändert 6 Ticks.
- **Heilkunde an Begleitern:** Die Probe mit Zuschlag für andere Wesen (+5/+10) war gebaut, aber nicht angeschlossen; die beiden Meisterschaften dagegen blieben ohne Wirkung. Jetzt wie beim
  Abenteurer: eine Probe je Tag, der Bonus gilt in der nächsten Ruhephase, Misslingen schadet. Gefolge ohne Zuschlag. Wer sich in der Ruhephase nicht erholt (Untote, Golems), bekommt keine Probe.
- **Meisterschaft mit Schwerpunkt** (Geselle): Die Vorschläge zum Antippen fehlten, wenn die Meisterschaft keine Voraussetzung hat.
- **Protokoll kopieren:** Lehnt der Browser ab, gibt es eine Meldung statt eines unbehandelten Fehlers.
- „−1 Ticks“, „4 Tick“: Einzahl und Mehrzahl.

**Entfernt**, weil nie erreichbar: das Fenster nach der Rast (`RestResultModal.tsx`; die Rast steht als Meldung und im Protokoll), drei Knöpfe im Probenfenster, zwei im Zauberfenster, „Alle beenden“ bei
kanalisierten Zaubern (sie enden bei Schlaf und Bewusstlosigkeit von selbst) und die Würfelknöpfe im Wertekasten der Begleiter (die Proben stehen in seinem Blatt).

**Nicht gerechnet, weil die Angabe im Paket fehlt** (Regeltext ohne Rechenfeld; die Werte ändert man am Häkchen von Hand):

- Zaubern: Mindestdauer 3 Ticks bei „einen Fokus verzehren, 1 Tick schneller“; Zauberdauer eines Untoten-Zaubers aus dem Grad; verlangsamende Effekte beim Auslösen von Kampfzaubern ignorieren; die
  2 Ticks weniger für Konter gelten derzeit wählbar für alle Bannzauber.
- Angriff: zweiter Angriff im Klingenwirbel (halbe WGS), Mehrfachwurf (+2 Ticks), Hammerschlag (+1 Tick je Würfel), Waffen mit „Auslöser“ samt der Meisterschaft dazu, WGS nach Streiftreffer und für
  Kämpfer mit Gefährten.
- Geschosse mit längerem Bereitmachen, Zauber auf Waffe, Rüstung oder Schild, die WGS oder Tick-Zuschlag ändern, und rund 35 Meisterschaften der Grimoires, deren eigene Aktionen in „Handlungen im Kampf“ fehlen.

Tests: `stand156.test.tsx`, `begleiterHeilkunde.test.tsx`, `protokollKopieren.test.tsx`; erweitert `eigener.test.tsx`, `zauberWirkungen.test.tsx`, `stand99.test.tsx`. Mit einem gewöhnlichen Helden öffnen
Reiter und Fenster in 50 bis 150 ms; mit dem Prüfhelden braucht Kampf & Magie bis zu 3 Sekunden.

## Stand 157 (26.12.2026): Feste Kennungen – Charaktere überstehen gelöschte und überarbeitete Grimoires

Auftrag von Johann: Wird ein Grimoire gelöscht und neu eingefügt, auch überarbeitet, soll der Charakter normal weiterfunktionieren (FUNDAMENT, Grundsatz 11).

- **Kennung am Eintrag:** Meisterschaften, Zauber, Stärken, Schwächen, Ressourcen, Inventar, kanalisierte Zauber und Zustände tragen `regelId`. Vorhandene Charaktere bekommen sie beim
  Öffnen von selbst (aus `regelIds`, sonst über den genauen Namen). Export und Import behalten sie.
- **Behoben:** Fehlte ein Grimoire, konnte eine Meisterschaft die Werte einer gleichnamigen aus einer anderen Fertigkeit bekommen. Die Kennung eines gerade erst gewählten Eintrags ging beim
  Speichern verloren, wenn das Grimoire in derselben Sitzung gelöscht wurde. Ein Name, der nach einer Überarbeitung einem anderen Eintrag gehört, führte zum falschen Eintrag.
- **Überarbeitete Grimoires:** Neue Namen und die mitgespeicherten Texte und Werte (Fokuskosten, Dauer, Beschreibung) kommen beim Laden in den Charakter. Umbenannte IDs gelten auch über
  mehrere Fassungen und auch bei Begleitern, Relikten und Modulen.
- **Bleibt so:** Name und Werte von Gegenständen im Inventar gehören dem Spieler und werden nicht überschrieben. Ein Eintrag, den eine Überarbeitung ganz streicht, bleibt mit den
  gespeicherten Angaben beim Charakter.

Tests: `kennungen.test.tsx`; mit FOKUS_GRIMOIRES über alle wählbaren Einträge und die Ausrüstung (rund 2000), einmal gelöscht und geladen, einmal mit geändertem Namen jedes Eintrags.

## Stand 158 (26.12.2026): Fehlende Dauern – aus dem Regeltext in Rechenfelder

Auftrag von Johann, Fortsetzung der Liste „Nicht gerechnet“ aus Stand 156. Auf der Datenseite (`Werkzeuge/regelpakete/dauern_werte.py`) haben 75 Einträge Felder mit Belegsatz bekommen, Regeltexte
sind unverändert. Das GRW-Paket ist neu; **neu zu laden** sind die Grimoires Die Magie, Bestienmeister, Mondstahlklingen, Die Götter, Zhoujiang, Hinter dem Schleier und Jenseits der Grenzen.

**Angriff** (`angriffslage.ts`, `tickkosten.ts`, `AttackModal.tsx`)

- Weiterer Angriff eines Manövers: Die Ticks zahlt das gelungene Manöver, danach führt „Weiter zum 2. Angriff“ in einen Angriff ohne eigene Ticks, mit Abzug und nur mit freien Manövern. Ein dritter
  Angriff richtet halben Schaden an.
- Waffen, die beim Auslösen länger brauchen, und solche, die den Schützen benommen machen (nach Treffer und Fehlschuss), mit der Meisterschaft dagegen.
- Zum Anklicken: der Gefährte unterstützt den Angriff, der Angriff findet in der Geisterwelt statt (feste WGS und Schaden, ohne Tick-Zuschlag und Zeitersparnis). Nach einem Streiftreffer wählt man
  zwischen den beiden Kampfstilen. Erfolgsgrade für mehr Schaden nach dem Wurf verlängern den Angriff.
- Besondere Geschosse, die im Inventar liegen, stehen zur Wahl und ändern Bereitmachen, Schaden und Reichweite.

**Zaubern** (`meisterschaftswerte.ts`, `CastSpellModal.tsx`, `SituativeBoni.tsx`)

- Mindestdauer bei verkürzter Zauberdauer; halbe Zauberdauer für einen Typus; Ritus als Spruch mit einer Dauer nach Grad; Auslösen ohne Verlangsamung; schnellere Auslösezeit nur beim passenden Typus.
- Aufladung: eine Art je Zauber, so oft wie erlaubt, mit Kosten, Dauer und Schaden.
- Ein kanalisierter Zauber auf Schild oder Rüstung senkt Behinderung und Tick-Zuschlag, solange das Stück angelegt ist.

**Außerdem:** rund 40 eigene Aktionen von Meisterschaften stehen in „Handlungen im Kampf“. Zwei Meisterschaften lassen eine Vorbereitung trotz Reaktion bestehen. Schadensboni, die nur für Zauber
gelten, erscheinen nicht mehr als Hinweis im Angriffsfenster. Zauber und Geschosse werden über die Kennung gefunden (Grundsatz 11).

**Auslegung:** Minuten werden genau halbiert (2,5 Minuten), Ticks kaufmännisch gerundet; eine Aufladung zählt vor dem Halbieren.

**Weiter von Hand:** gegnerische Zauber, die den Helden verlangsamen; Aktionen aus Relikt- und Artefaktkräften; dass der letzte von mehreren Würfen ein anderes Ziel braucht, steht nur als Hinweis da.

Tests: `stand158.test.tsx` mit erfundenen Einträgen, `eigener.test.tsx` erweitert. Mit allen Grimoires: 48 Meisterschaften mit fester Dauer im Text und 1173 Zauberfälle gegen eine eigene Rechnung, dazu
der Ablauf im Browser mit Figur auf dem Rad, bei 1500 und 390 Pixel Breite.

## Stand 159 (26.12.2026): Alle Handlungen im Kampf ausführbar, Bewegen mit Reichweite, Unterbrechen

Mit Johann abgestimmt (Bild der Übersicht „Handlungsmöglichkeiten im Kampf“, alle drei Schritte des Konzepts). Aufteilung: Was die Figur im Raum bewegt, geschieht auf dem Spielbrett; was gewürfelt wird
oder Werte des Helden ändert, in Kampf & Magie. Dieselben Fenster öffnen sich von beiden Seiten.

**Kampf & Magie** (`Handlungsliste.tsx`, `Kampfhandlung.tsx`)

- „Handlungen im Kampf“: Jede Zeile der Übersicht ist ein Knopf, dazu die Aktionen aus Meisterschaften. Was gerade nicht geht, ist gesperrt und nennt den Grund; Regelverstöße lassen Hausregeln zu.
- Neu: Aus dem Kampf lösen (Probe gegen den GW mit allen Wegen aus Meisterschaften und dem Merkmal Lange Waffe), Atemholen (heilt Betäubungsschaden, danach erst wieder nach einer Pause), Fallenlassen,
  Hinknien und Aufstehen, Gegenstand verwenden und fallen lassen (zieht Waffen aus dem Inventar), Umklammerung lösen. Lücke suchen, Zielen und Gelegenheitsangriff öffnen den Angriff fertig eingestellt.
- Haltung: Der Held kniet oder liegt auch außerhalb des Angriffsfensters; Angriff und Bewegung kennen sie. Neue Felder im Spielstand: `haltung`, `atemGeholt`.
- Ohne Spielbrett nennen Laufen, Sprinten und Kriechen nur Strecke und Ticks.

**Spielbrett** (`features/spielbrett/Bewegen.tsx`, `bewegung.ts`)

- Menü der eigenen Figur: Laufen, Sprinten, Kriechen, freie Bewegung (auch aus Meisterschaften), Fallenlassen oder Aufstehen, Lösen, Angriff, Zauber, Abwehr und die ganze Liste. Gelände teilt die Strecke.
- Ein Kreis zeigt die Reichweite, die Figur kommt nicht weiter (außer mit Hausregeln). Der Rest der Strecke lässt sich weiterziehen, etwa um eine Ecke. Ort und Ticks sind ein Schritt für „Rückgängig“, das jetzt
  auch auf dem Spielbrett in der Kopfzeile geht. Ziehen ohne gewählte Handlung bleibt frei.

**Unterbrechen** (`eigener.ts`, `FigurBewegen.tsx`, `useHandlungsende.ts`)

- Kontinuierliche Handlungen wirken erst am Ende: mit „Abschließen“ oder von selbst mit der nächsten Aktion. „Unterbrochen“ setzt die Figur ohne Wirkung aufs Abwartefeld.
- Laufen und Sprinten: Nach einem Abbruch steht die Figur auf der gewählten Teilstrecke, die Ticks bleiben gezogen (GRW S. 166). Während des Sprintens keine Reaktionen.
- Schaden schlägt die Probe auf Entschlossenheit von selbst vor, solange etwas läuft; misslingt sie, bricht die Handlung ab. Eine Reaktion bricht ab, außer das Häkchen „läuft weiter“ ist gesetzt.
- Einzeln vorgezogenes Zielen oder Lücke suchen bleibt gemerkt, der Bonus steht beim Angriff wieder da.

**Behoben:** „… bleibt vorbereitet“ bei Reaktionen hatte keine Wirkung, die Vorbereitung war trotzdem weg. „Rückgängig“ nahm nach einer Probe und nach „Erst nur: …“ die Figur nicht mit.

**Auslegung:** Wer liegt oder kniet, muss vor Laufen und Sprinten aufstehen. Die Figur steht sofort am Ziel, nicht erst nach Ablauf der Ticks.

**Datenseite:** Kennungen, Strecken, Teilstrecken, Atemholen, Aufstehen, Lösen und Handgriffe stehen mit Belegsatz im GRW-Paket (12 Einträge). Kein Grimoire ist neu zu laden.

**Weiter von Hand:** Gelegenheitsangriffe der Gegner stehen als Hinweis da; das Brett kennt keine Wände; Bewegen und Handeln gibt es nur für die Figur des eigenen Charakters; Reaktionen sind nicht auf 30 Ticks
Vorlauf begrenzt; Bewegung durch Zauber und die Meisterschaften für Berittene rechnen nicht mit.

Tests: `stand159.test.tsx`, `features/spielbrett/__tests__/bewegen.test.tsx`. Im Browser mit Host und Gast über einen eigenen Testvermittler, bei 1440, 1100 und 390 Pixel Breite.

## Stand 160 (26.12.2026): Grimoire entfernen ohne Rückfrage

Wunsch von Johann, weil die Rückfrage beim Testen stört: Einstellungen → Regelpakete, der Papierkorb entfernt ein Grimoire sofort. Möglich ist das, weil nichts verloren geht: Der Held behält alles Gelernte
samt Kennung (Stand 157), und die Datei lässt sich jederzeit wieder laden. Alle anderen Rückfragen bleiben.

Test: `paketverwaltung.test.tsx`.

## Stand 161 (26.12.2026): Positive Umstände, Boni auf „Geschichte & Mythen“ und „Schlösser & Fallen“

Dritte Gruppe aus der Suche nach Regeln, die im Text stehen, aber nicht gerechnet werden: Einträge, die einen leicht oder stark positiven Umstand geben. 13 Einträge in fünf Grimoires haben jetzt
Rechenangaben (Feld `umstand`; +2 und +4 nach der Tabelle GRW S. 93) und stehen im Würfeldialog zum Anklicken. Neu zu laden: Die Magie, Jenseits der Grenzen, Die Götter, Bestienmeister, Selenia.

- **Behoben:** Der Editor schreibt „Geschichte & Mythen“ und „Schlösser & Fallen“, das Paket „und“. Bedingte Boni auf diese beiden Fertigkeiten wurden deshalb nie angeboten (auch aus dem
  Grundregelwerk, z. B. Gutes Gedächtnis), ebenso ihre Schwerpunkt-Vorschläge. Die Namen werden jetzt überall gleich verglichen.
- **Auslegung:** Nennt der Text keine Fertigkeiten (sozialer Konflikt, Recherche, Auftritt), sind sie zugeordnet; soziale Konflikte wie bei der Stärke Kulturkunde.
- **Bleibt offen:** Einträge, die negative Umstände aufheben; dafür fehlt im Würfeldialog die Angabe, woher ein Malus kommt.

Tests: `umstaende.test.ts`; die Prüfsuite der Datenseite vergleicht die Werte mit der Tabelle.

## Stand 162 (27.12.2026): Waffenmerkmale aus Zhoujiang und Mondstahlklingen

Vierte Gruppe aus der Suche nach Regeln, die im Text stehen, aber nicht gerechnet werden. Neu zu laden: Zhoujiang und Mondstahlklingen.

- **Schadensschwund:** Mit eingetragener Entfernung sinkt der Schaden je Reichweitenkategorie über der Grundreichweite, vor der Schadensreduktion.
- **Umwerfend:** Nach dem Schadenswurf steht die Summe aus Fertigkeitspunkten und Schaden da, zum Vergleich mit dem KW des Ziels, dazu die Ticks, die es immer verliert.
- **Treffsicher:** Die erste Erhöhung der Grundreichweite kostet keinen Erfolgsgrad, zusammen mit Starker Wurfarm die ersten zwei.
- **Ferndistanz:** Reichweite bis zum Siebenfachen, für 6 Erfolgsgrade.
- **Paarwaffe:** Bonus zum Anklicken, wenn eine zweite angelegte Waffe das Merkmal auch hat.
- **Schildwall:** Nach gelungener Aktiver Abwehr mit dem Schild steht die höhere SR im Würfeldialog; im Schadensdialog ist sie anklickbar.
- Merkmale in der Klammerliste eines anderen Merkmals (Detonation) gelten nur für dieses und zählen beim Angriff nicht mit.

**Auslegung:** „Verursachter Schaden“ bei Umwerfend ist der Schaden nach Abzug der SR.

**Weiter von Hand:** Detonationen (Schaden nach Abstand vom Zentrum), KW des Ziels, Schildwall für einen Gefährten.

Tests: `stand162.test.tsx`.

## Stand 163 (27.12.2026): Spielbrett – Häkchen „Tot“

Wunsch von Johann: Im Menü der gewählten Figur steht unter „Setzen auf“ das Häkchen „Tot“. Dann ist ihr Symbol durchgestrichen, auf dem Rad und auf dem Spielfeld, bei allen am Tisch; ebenso im Menü und in
der Liste der Figuren.

- Setzen kann es, wer die Figur auch bewegen darf: ihre Besitzerin oder ihr Besitzer und der Host.
- Die Figur bleibt stehen und lässt sich weiter bewegen. „Neuer Kampf“ und Speichern als Datei behalten das Häkchen.
- Tote zählen nicht mit, wenn das Brett das aktuelle Tickfeld vorschlägt (`aktuellesFeld`).
- Alle brauchen diese Fassung: Ein Gast mit einer älteren sieht den Strich nicht, bei einem Host mit einer älteren hält das Häkchen nicht. Sonst läuft die Runde normal weiter.

Technisch: neues Feld `tot` an der Figur und Aktion `tot` (`brett.ts`), der Strich gehört zur `Figurscheibe` (`symbole.tsx`).

Tests: `features/spielbrett/__tests__/tot.test.tsx`, `eigener.test.tsx` erweitert. Im Browser mit Host (1500 Pixel) und Gast (390 Pixel) über einen eigenen Testvermittler.

## Stand 164 (27.12.2026): Spielbrett – Auswahl „Setzen auf“ entfernt

Hinweis von Johann: Die Auswahl im Menü der Figur war überflüssig. Eine Figur zieht man aufs Rad, in den Vorrat, zum Abwarten oder Bereithalten; auf dem Rad gibt es dazu die Pfeile und „Ticks“. Wo sie
steht, sagt weiter die Zeile unter dem Namen.

Damit es ohne Maus auch weiter geht: Bei einer Figur in den Ablagen führen die Pfeiltasten rechts/links von Ablage zu Ablage und nach Bereithalten aufs Feld 0, Pos1 bringt sie vom Rad zurück in den Vorrat.

Tests: `features/spielbrett/__tests__/tastatur.test.tsx`; im Browser alle Ziele durch Ziehen bei 1500 und 390 Pixel Breite.

## Stand 165 (27.12.2026): Kampf zu Pferd

Fünfte Gruppe aus der Suche nach Regeln, die im Text stehen, aber nicht gerechnet werden. Neu ist der Bereich „Reiten“ bei den Zuständen: Reittier wählen, aufsitzen, absitzen.
Neu zu laden: Bestienmeister und Selenia. Ohne Bestienmeister gelten nur die Regeln aus dem GRW (Reiterkampf, Reiterwaffe, Zweihändig, Freihändigkeit).

Solange der Held im Sattel sitzt:

- **Rüstung und Schild:** Reiterrüstung und Reiterschild senken ihre Behinderung, der Schild gibt mehr VTD. Gestechmeister halbiert danach die Behinderung der Rüstung.
- **Angriff:** Reiterkampf gibt den Taktischen Vorteil, Reiterwaffe ist vorausgewählt. Schüsse und Würfe haben −2 vom stehenden und −4 vom bewegten Tier, mit Berittener Schütze bzw. Werfer keinen Malus.
  Zweihändige Waffen ohne Reiterwaffe sind als nicht einsetzbar gekennzeichnet.
- **Vorstürmen:** rechnet mit der Geschwindigkeit des Reittiers und +2 Schaden durch Berittener Kämpfer; die Probe davor steht dabei.
- **Abwehr und Lösen:** mit Tierführung durch Berittener Verteidiger. Ausweichen nennt den Absprung; mit Sattelakrobat bleibt man oben, der Malus von 3 ist vorausgewählt.
- **Bewegung:** Laufen und Sprinten mit der Geschwindigkeit des Reittiers, Kriechen ist gesperrt.
- **Im Sattel bleiben:** Verliert der Held eine Gesundheitsstufe, erscheint die Probe (Schwierigkeit 10 + Schaden). Boni aus Reiterrüstung und Schlachtross sind vorausgewählt. Misslungen: gestürzt und liegend.

**Auslegungen:** Erst sinkt die Behinderung durch das Merkmal, dann halbiert Gestechmeister, kaufmännisch gerundet. Der Taktische Vorteil zählt bei Angriffen, nicht bei der Aktiven Abwehr.
Eine Gesundheitsstufe gilt als verloren, wenn FOCUS auf die nächste Stufe wechselt (nur echter Schaden).

**Weiter von Hand:** Fallschaden beim Sturz, Verluste des Reittiers (Schaden im Bereich „Reiten“ eintragen), Sturmritt, Lanzenreiter, Angriffe des Reittiers durch Schlachtreiter, Malus auf körperliche Proben und Riten im Sattel.

Tests: `beritten.test.tsx`.
