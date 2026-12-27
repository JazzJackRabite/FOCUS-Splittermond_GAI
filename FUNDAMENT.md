# FUNDAMENT

Verbindliche Grundlage für FOKUS, das Charakterwerkzeug für Splittermond. Wer am Editor arbeitet – Mensch, Claude oder
Gemini in Google AI Studio – liest diese Datei zuerst und hält sich daran.

- Hier steht nur, **was gilt**. Was wann gemacht wurde, steht in `CLAUDE_EDITION.md`.
- Die Prüfungen in `src/fundament/__tests__/` setzen diese Datei durch. Schlägt eine fehl, ist der Code zu ändern, nicht die Prüfung.
- Änderungen an dieser Datei entscheidet der Projektinhaber.

> **Stand 22.11.2026 (Stand 45).** Teil 2 (Regelquellen) ist gegen den Code geprüft; eine Prüfung hält Tabelle und Code seitdem
> zusammen (`src/fundament/__tests__`).

---

## 1. Grundsätze

1. **Nur das Grundregelwerk ist eingebaut.** Die Erweiterungsbände heißen im Editor **Grimoires** (Einzahl: das Grimoire,
   Dateiendung `.grim`). Jeder Nutzer lädt sie selbst hoch; sie bleiben
   in seinem Browser. Buchinhalte kommen nicht ins Repository und nicht auf den Server.
2. **Regeln kommen aus den Regelpaketen.** Was im Grundregelwerk steht, steht im GRW-Paket, alles andere in den
   Grimoires. Der Editor legt keine Regel selbst fest: keine Tabellen nach Zauber-, Meisterschafts- oder Stärkennamen,
   keine Zahlen aus dem Gedächtnis. Fehlt ein Wert, kommt er zuerst ins Paket (Datenseite, Ordner `Werkzeuge`), dann liest
   ihn der Editor.
3. **Kein Regeltext aus Erweiterungen im Code.** Werkzeuge, Tests und Editor enthalten zu Erweiterungen nur IDs, Zahlen,
   Fingerabdrücke und kurze Kennwörter. Hinweistexte der Oberfläche formulieren keine Regeln aus Erweiterungen aus, sondern
   setzen Werte aus den Paketen ein. Tests mit Fällen aus einzelnen Büchern (Namen, Sollwerte) lesen diese aus der lokalen
   Falldatei `FOKUS_BUCHFAELLE` (`Pruefsuite/editor_buchfaelle.json`, nie im Repository); Beispiele ohne Buch sind erfunden.
   Eine lokale Prüfung sucht im Quelltext nach Eintragsnamen aus den Grimoires.
4. **Jede Regel hat eine Fundstelle.** Seitenangaben werden gegen das Paket geprüft, nicht geschätzt. Eine Auslegung ohne
   Regelstelle wird als Auslegung gekennzeichnet.
5. **Die App bleibt in Google AI Studio lauffähig:** Vite und React, `metadata.json` im Wurzelordner, Daten unter
   `public/`, keine neuen Abhängigkeiten ohne Rücksprache.
6. **Ein Erscheinungsbild.** Es gibt genau ein Design: das dunkle CI aus Teil 3. Kein helles Design, kein Farbschema-Menü.
7. **Sperren als Standard, Hausregeln auf Wunsch** (Entscheidung 11.11.2026). Verstößt eine Eingabe gegen eine Regel,
   sperrt der Editor sie und sagt, warum. Mit dem Schalter „Hausregeln erlauben“ (Einstellungen → Allgemein, Standard:
   aus) wird aus jeder Sperre eine Warnung. Keine Ansicht entscheidet das selbst: Regelprüfungen laufen über
   `regelverstoss()`, `aenderungGesperrt()` und `useHausregeln()` aus `src/fundament/hausregeln.ts`. Bei zusammengesetzten
   Einträgen (Gefolge, Untote, Golems) ist gesperrt, was einen Verstoß neu schafft oder vergrößert; Änderungen, die nichts
   verschlimmern, gehen immer.
8. **Großmeister ist eine Meisterschaft, die man wählt** (Entscheidung 29.11.2026, Lesart von GRW S. 92 und S. 201).
   Ab 15 Fertigkeitspunkten steht sie auf Schwelle 4 zur Wahl; man kauft sie mit Erfahrungspunkten oder nimmt sie als freie
   Meisterschaft der Schwelle 4. Automatisch erhält man sie nicht: den zusätzlichen W10 gibt es nur mit der Meisterschaft.
9. **„Einmal pro Heldengrad“ zählt jede Quelle** (Entscheidung 11.12.2026). Stärken mit `mehrfach_waehlbar.je_heldengrad`
   darf ein Abenteurer höchstens so oft haben, wie es sein Heldengrad erlaubt – Rassenstärke, Kulturmodul, Erschaffung und
   Steigerung zählen zusammen. Bei der Erschaffung gilt Heldengrad 1.
10. **Unfertiges steht hinter „Experimentelle Inhalte“** (Entscheidung 23.12.2026; Einstellungen → Allgemein, Standard: aus).
    Jedes Experiment steht in der Liste in `src/fundament/experimente.ts`, hat dort einen eigenen Haken und ein Startdatum und
    trägt in der Ansicht die Marke „Experimentell“. Höchstens drei laufen zugleich; ist eines fertig, wird der Eintrag
    gelöscht und die Funktion gilt für alle. Ein Experiment baut vorhandene Heldendaten nicht um, speichert Eigenes getrennt
    und löscht beim Ausschalten nichts. Alle übrigen Grundsätze gelten auch hier; Fehlerkorrekturen und Regeländerungen
    kommen nie hinter den Schalter.
11. **Jedes Regelelement hat eine feste Kennung** (Entscheidung 26.12.2026). Ein Charakter merkt sich zu jedem Eintrag aus den
    Paketen dessen ID (`regelId`; bei Begleitern, Relikten und Modulen die ID selbst). Sie gilt vor dem Namen. Wird ein
    Grimoire gelöscht, bleiben Einträge und Kennungen stehen; kommt es zurück, auch überarbeitet, funktioniert der Charakter
    weiter. Fehlt es, gilt nie ersatzweise ein gleichnamiger anderer Eintrag. Neue Felder, die auf einen Paketeintrag zeigen,
    speichern dessen ID und laufen durch `regelwerk/ids.ts`. IDs werden auf der Datenseite nie neu vergeben und nie still
    entfernt (ID-Register); eine umbenannte ID steht im Grimoire unter `umbenannt`.

## 2. Regelquellen

Welche Regel der Editor woher liest. „Paket“ meint das GRW-Paket und die hochgeladenen Grimoires gleichermaßen;
Felder stehen unter `daten` des jeweiligen Eintrags. **Was hier nicht steht, darf der Editor nicht selbst festlegen.**

| Bereich | Quelle im Paket | Liest im Editor |
|---|---|---|
| Kosten in Erfahrungspunkten, Heldengrade (Schwellen, Grenzen, Widerstandsbonus), Fertigkeitspunkte je Zaubergrad | Kernregeln: `strukturiert` mit `steigerungskosten`, `heldengrade` | `regelwerk/steigerungsregeln.ts` |
| Zustände: welche es gibt, Stufe, Abzüge auf Proben und Werte, Beschreibung, Quelle (Anzeige beim Überfahren mit der Maus), Ende durch Verschnaufpause oder Ruhephase; Verschiebung der Gesundheitsstufe (Verwundet, genau einmal im Wundabzug); Schaden je Intervall und Löschen (Blutend, Brennend), erzwungene Wurfart (Angsterfüllt, Rasend), Obergrenze mit Lichtverhältnissen (Geblendet) | Einträge vom Typ `zustand`: `hat_stufe`/`parameter`, `zustandswirkung` (`probe.art` „wundstufe“), `beschreibung`, `quelle`, `pause_ende`, `strukturiert` (`intervall_ticks`, `lp_je_stufe`, `schaden_je_stufe`, `loeschen_ticks`, `loeschen_stufen`, `wurfart`, `mit_licht_hoechstens`) – Grundregelwerk aus dem GRW-Paket, alle anderen aus den Grimoires | `regelwerk/zustaende.ts`, `regelwerk/zustandswerte.ts`, `regelwerk/vitals.ts`, `utils/characterCalculations.ts`, `utils/conditionModifiers.ts` |
| Listen des Grundregelwerks: Zauber, Meisterschaften (mit Schwellenwerten), Stärken (wie oft wählbar), Schwächen, Ressourcen (mit Stufenübersicht), Sprachen, Mondzeichen, Fertigkeiten mit Attributen, Rassen, Stärkenpunkte der Erschaffung, Attribute, Gesundheitsstufen | Einträge des GRW-Pakets: `schulen`, `kosten`, `zauberdauer`, `reichweite`, `wirkungsdauer`, `typus`, `wirkung`, `erfolgsgrade`, `schwierigkeit_strukturiert`, `schwelle`, `manoever`, `beschreibung`, `stufe`, `nur_bei_generierung`, `mehrfach_waehlbar`, `tabelle`, `familie`, `untergruppe`, `kategorie`, `attribute`, `attributsmodifikatoren`, `groessenklasse`, `staerken_refs`, `zusaetzliche_staerkepunkte`, `mehrfach_waehlbar`; Kernregeln: `strukturiert` mit `schwellen`, `staerke_punkte` | `regelwerk/grwListen.ts`, `regelwerk/bruecke.ts` |
| Pausen (Ruhephase, Verschnaufpause), Ruhewirkungen von Stärken und Meisterschaften, Minderung von Wundabzügen, Behinderung und Tick-Zuschlag für Rüstung bzw. Schild | Kernregel „Heilung“: `ruheregeln`; Stärken/Meisterschaften: `ruhewirkung` (`lp_faktor`, `fo_faktor`, `lp_zusatz`, `erschoepft_minuten`, `fo_erschoepft_minuten`, `regeneration_faktor`, `bedingung`, `beleg`); Wirkungen mit `bezug` `wundabzug`, `behinderung`, `tick_zuschlag` und `gilt_fuer` (auch von kanalisierten Zaubern auf Rüstung oder Schild); Traglast (Optionalregel): `strukturiert.traglast` | `regelwerk/spielwirkungen.ts` |
| Heimatregionen für die kostenlose Kulturkunde | Kultur-Module: `felder.kulturkunde` | `regelwerk/grwListen.ts` |
| Kampfmanöver: freie Manöver (Wuchtangriff, Betäubungsschlag, Störender Angriff), Kosten in Erfolgsgraden, Streiftreffer, Kombination mehrerer Manöver (`kombination`), Wirkung der Meisterschafts-Manöver (Widerstand, halber/kein Schaden, Zusatzschaden, Zustand, Tickverlust, Voraussetzung), Merkmal Wuchtig; Spielwerte der Merkmale (Schadenswurf, Bedingungen, Verteidigung durch geführte Waffen) | Kernregel „Nahkampfhandlungen“: `manoever_regeln` (mit `mehrere_ziele`: EG je Ziel bei mehreren Zielen); Meisterschaften mit `manoever`: `manoeverwirkung`, sonst `wirkungen_strukturiert` mit `gilt` „beim Manöver“; Merkmale: `wuchtangriff_je_eg`, `merkmal_wirkung` | `utils/combatRules.ts`, `regelwerk/merkmale.ts` |
| Proben: Patzer und Triumph beim Würfeln, Erfolgsgrade je Punkte über/unter der Schwierigkeit, Einstufung (knapp, gut, herausragend …) – für Fertigkeitsproben, Angriffe und Zauber; Orientierungswerte der Schwierigkeit, erweiterte Probe (Fortschrittspunkte, Höchstzahl der Proben), vergleichende Probe, Zusammenarbeit; ohne Fertigkeitspunkte höchstens 0 EG, knapp misslungen wahlweise als Misserfolg | Kernregeln „Erfolgsgrade (EG)“: `strukturiert` mit `punkte_je_eg`, `ohne_fertigkeitspunkte_eg_hoechstens`, `knapp_misslungen_wahl_eg`, `stufen`, `verheerend_ab_eg`; „Patzer“: `summe_hoechstens`, `eg_aenderung`, `eg_hoechstens`; „Triumph“: `summe_mindestens`, `eg_aenderung`; „Die Schwierigkeit“: `strukturiert.stufen`; „Die erweiterte Probe“: `fp_bei_gelingen`, `fp_je_eg`, `verheerend_alles_verloren`; „Teilerfolge und maximale Probenanzahl“: `hoechstzahl_aus`; „Vergleichende Proben“: `triumph_bonus`, `patzer_malus`, `gleichstand`; „Zusammenarbeiten“: `hilfe_schwierigkeit_aenderung`, `hilfe_bonus`, `hilfe_je_eg` | `regelwerk/proben.ts` |
| Lage beim Angriff: Kampfpositionen (eigene und gegnerische), Taktischer Vorteil, Überzahl, Lücke suchen, Zielen, Deckung, Kampfgetümmel, Fernkampf über die Reichweite; Meisterschaften, die eine Situation aufheben (Scharfschütze); Sonderlagen: aus Umklammerung befreien, falsche Hand und zweite Waffe, zweihändige Waffen, Kolosse, Wasser, Licht, Unterbrechen, Zauber verzögern | Kernregeln „Kampfpositionen“: `kampfpositionen`; „Taktischer Vorteil“, „Überzahl“, „Fernkampfhandlungen“, „Nahkampfhandlungen“, „Verteidigungshandlungen“ (`umklammerung_befreien`), „Kampf mit der falschen Hand/zwei Händen“, „Kampf mit zweihändigen Waffen“, „Kampf und Handlungen im Wasser“, „Kontinuierliche Aktionen abbrechen/unterbrechen“, „Kampf gegen Kolosse“, „Zauber verzögern“: `kampfsituationen`; „Lichtverhältnisse“: `strukturiert` (`stufen`, `lichtquellen`, `sichthindernis_stufen`); Meisterschaften: `ignoriert_situation` | `regelwerk/kampflage.ts` |
| Aktive Abwehr (Schwierigkeit, Erhöhung je EG, Fertigkeiten für VTD, KW und GW, Schild-Attribute) und Ausweichsprung; Merkmal Defensiv (über `regelwerk/merkmale.ts`) | Kernregel „Verteidigungshandlungen“: `kampfsituationen` (`aktive_abwehr`, `ausweichsprung`) | `regelwerk/abwehr.ts` |
| Schaden von außen: Brand, Sturz, Hitze, Kälte, Ersticken, Überanstrengung, Verhungern; Gifte (Giftprobe, Zustände, Gegengift); Krankheiten (Infektion, Phasen, Auskurieren); Alchemika, die Zustände heilen | Kernregel „Sonstige Schadensquellen“: `strukturiert` (`brand`, `fall`, `hitze`, `kaelte`, `ersticken`, `ueberanstrengung`, `verhungern`); Giftregeln „Giftarten“, „Wirkung“: `strukturiert`; Gifte: `art`, `grad`, `zustaende`, `dauer`, `dauer_ticks`; Alchemika: `strukturiert` (`gegengift_bis_grad`, `heilt_zustand`); „Krankheiten“: `strukturiert` (`infektion_je_grad`, `auskurieren_verlauf`, `krankheiten`); Zustände: `hat_stufe` | `regelwerk/aussenschaden.ts` |
| Handwerk und Sammeln: Gegenstandsqualität mit Verbesserungen (auch negative Qualität), Qualitätsgrenze nach Geselle/Fachmann/Meister, Meisterwerk, Effizienz, Sparfuchs, Wunderarbeiter, Geschickte Rettung, improvisierte Gegenstände, Preisen und Verfügbarkeit, Herstellen und Fälschen, Reparieren, Einschätzen, Komplexität, Alchemika, Kräuter, Zutaten, Nahrung, unbelebte Objekte (Härte, Haltbarkeit, Stufen), Strukturgeber und Schriftrollen (Qualität, Preise, Herstellung, Auslösen), Affinität beim Zaubern | Kernregeln „Gegenstandsqualität“ (Herstellung): `strukturiert` (`verbesserungen`, `preise`, `je_stufe_ueber_6`, `negativ_prozent_je_stufe`, `hoechste_qualitaet`, `meisterwerk_qualitaet`, `meisterwerk`); „Gegenstände herstellen“, „Gegenstände reparieren“, „Gegenstände einschätzen“ (`handwerk_attribute`), „Alchemika herstellen“ (`wirkungen` mit `hoechstens`), „Komplexe Gegenstände“: `strukturiert`; „Kräuter suchen“, „Zutaten sammeln“, „Nahrungssuche“: `strukturiert`; „Werte unbelebter Objekte“: `strukturiert` (`stufen`, `materialien`, `beispiele`); „Qualität, Preis und Verfügbarkeit“: `strukturiert` (`stufen`, `qualitaet_je_stufe`); „Artefakte und Schriftrollen“: `strukturiert` (`wirkungen` mit `voraussetzung_formal`, `fertigkeiten`; `preise_strukturgeber`, `herstellung` mit `zeit_je_probe`; `ausloesen`); „Modifikatoren“ (Magie): `strukturiert.affinitaet`; Ausrüstung: `verfuegbarkeit`, `komplexitaet`; Fertigkeiten: `kategorie` (Magieschulen); Meisterschaften der Herstellung: `herstellen_qualitaet_bis`, `zusatz_qualitaet`, `proben_je_tag`, `material_teiler`, `zeit_halbieren_malus`, `verheerend_abwenden`; „Improvisierte Gegenstände“: `strukturiert` | `regelwerk/handwerk.ts` |
| Heilung mit Heilkunde: Schaden versorgen (Bonus für die Ruhephase), Blutend/Sterbend/Verwundet behandeln (Stufen je EG, Meisterschaften mit Stufe je EG), Gift und Krankheit behandeln, andere Wesen, Tagesgrenzen; Verlauf von Sterbend | Kernregel „Heilung mit Heilkunde“: `strukturiert` (`schwierigkeit_grund`, `andere_wesen`, `fehlschlag`, `schaden`, `zustaende`, `gift`, `krankheit`); Zustand Sterbend: `strukturiert.intervall` | `regelwerk/heilkunde.ts` |
| Zaubervorgang: fehlende Geste oder Formel, herausragend gelungen einen Fokuspunkt sparen, Stufen der Tabelle „Verheerende Zauberauswirkungen“ senken | Kernregeln „Magie und die Umwelt“ (`strukturiert.geste_formel`), „Die Auswirkungen einer Zauberprobe im Überblick“ (`herausragend_fokus_sparen`); Stärken und Meisterschaften: `strukturiert.patzer_stufen_senken` | `regelwerk/zaubervorgang.ts` |
| Stärken mit festen Werten im Spielmodus: Dämmersicht, Entfernungssinn, Natürliche Waffe, Lastesel, Ausdauernd, Hitze- und Kälteresistenz | Stärken: `strukturiert` (`licht_stufen_besser`, `nicht_ab_stufe`, `reichweite_eg_weniger`, `waffenlos_echter_schaden`, `traglast_attribut_plus`, `erschoepft_abzug_faktor`, `ueberanstrengung_kon_faktor`, `hitzestufe_weniger`, `kaeltestufe_weniger`) | `regelwerk/staerkenfelder.ts` |
| Kleine Regeln am Spieltisch: Magieschule ohne Fertigkeitspunkt und Fokus muss reichen, Größenklasse auf Heimlichkeit, Schwimmgeschwindigkeit, Begrenzung hilfreicher Alchemika, Umstände durch Zustände (Angsterfüllt auf Entschlossenheit), Gelände, Gelegenheitsangriff, Schildstoß, Kampf mit zwei Waffen, Schild beschädigen, Ergebnisse der Aktiven Abwehr (Ticks, knapp misslungen, verheerend), Rüstungsmerkmale Standfestigkeit und Wattiert, Parierwaffe, Senkung je Schadensart | Kernregeln „Zauberei erlernen“ (`strukturiert.probe_mindestens_fertigkeitspunkte`), „Der Zaubervorgang“ (`fokus_muss_reichen`), „Größenklasse“ (`heimlichkeit_je_gk`), „Alchemika herstellen“ (`hilfreiche_alchemika`), „Bewegungshandlungen“ (`gelaende`), „Nahkampfhandlungen“ (`gelegenheitsangriff`, `schildstoss`), „Kampf mit der falschen Hand/zwei Händen“ (`zweite_waffe_nicht`, `zweite_waffe_ausser`), „Aktive Abwehr“ (`ticks`, `herausragend_ticks`, `knapp_misslungen`, `verheerend`); Fertigkeit Schwimmen: `schwimmgeschwindigkeit`; Zustände: `fertigkeit_umstand`; Meisterschaften: `schild_beschaedigen`, `aktive_abwehr_ticks`; Merkmale über `regelwerk/merkmale.ts` (`kw`, `wuchtangriff_halbiert`, `behinderung_aus_stufe`); Wirkungen `schaden_gesenkt` mit `schadensart` | `regelwerk/spieltisch.ts` |
| Tick-Kosten jeder Handlung (die Tickleiste führt die Spielleitung; auf dem Spielbrett rückt die Figur des eigenen Charakters mit seinen Handlungen weiter, Entscheidung 26.12.2026): Handlungen im Kampf, Angriff (Nahkampf: WGS, nie unter dem Minimum; Fernkampf: Bereitmachen und Angriff), Zauber (Fokussieren und Auslösen), Tick-Zuschlag nur bei sofortigen Aktionen und Gelegenheitsangriffen, herausragender Angriff einen Tick weniger, Dauer von Fertigkeiten im Kampf | Tabellen „Name / Art / Dauer“ der Handlungsabschnitte (`strukturiert.handlungen`); „Erläuterung der Rüstungs- und Schildwerte“ (`tick_zuschlag`); „Nahkampfhandlungen“ (`angriff_mindestens_ticks`); „Auswirkungen Kampffertigkeiten“ (`herausragend`); „Weitere Handlungen“ (`sonstiges`); „Erläuterung der Zauberbeschreibungen“ (`ausloesezeit_ticks`); Fertigkeiten: `anwendungen_strukturiert[].probe.dauer`; Zustand Benommen (`handlungen_ticks_je_stufe`); Meisterschaften (`tick_aenderung`: WGS, Bereitmachen, einzelne Handlungen, Dauer von Anwendungen, eigene Aktionen, Angriff und Hilfsangriff in einer Lage mit `wahl`); Manöver (`manoeverwirkung.dauer`); Merkmale (`merkmal_wirkung.ausloesen_ticks`, über `regelwerk/merkmale.ts`) | `regelwerk/tickkosten.ts` |
| Kampfbeginn und Zusammenarbeit: Initiativwurf, Überraschte später dran, Hilfsangriff (feste Dauer, gesenkte Verteidigung, Beitrag für den Hauptangreifer), Lagen mit anderer Initiative | „Kampfbeginn und Initiative“ (`initiative_wurf`); „Hinterhalt und Überraschung“ (`ueberrascht`); „Zusammenarbeit im Kampf“ (`hilfsangriff`); Meisterschaften (`zusammenarbeit_kampf`, Wirkungen mit Bezug INI) | `regelwerk/kampfbeginn.ts` |
| Auswirkungen der allgemeinen Fertigkeiten je Ergebnis (verheerend bis herausragend): Text der Stufe nach dem Wurf, feste Folgen (Schaden, Zustand, Folgeprobe, erneuter Versuch mit Malus, gemerkter Bonus oder Malus mit Dauer) | Fertigkeiten: `auswirkungen` (Text je Stufe), `auswirkungen_strukturiert` (Folgen mit Beleg; Datenseite `Werkzeuge/regelpakete/auswirkungen_folgen.json`) | `regelwerk/auswirkungen.ts` |
| Abläufe einzelner Anwendungen (Klettern, Springen, Schwimmen, Tauchen, Luft anhalten, Handeln und Feilschen, Koordinieren, Aufführung, Hinterhalt, Nahrungssuche, Spuren, Wetter, Schlösser, Artefakt identifizieren): Schwierigkeit nach Tabelle, Weite, Anlauf, Fortschrittspunkte je Strecke, eigener Fortschritt, Ergebnis je Stufe; Einstellung des Gegenübers bei sozialen Proben | Fertigkeiten: `anwendungen_strukturiert` (Datenseite `Werkzeuge/regelpakete/anwendungen_folgen.json`) mit `teilnehmer`, `aufwand`, `einstellung`, `meisterschaft_feld`, `ergebnis_meisterschaft_feld` (Koordinieren, Darbietung, Hinterhalt, Schwarzmarkt), `misserfolg_meisterschaft_feld` (Falle entschärfen mit Vorsicht II); Regel „Interaktion und Einstellung“: `strukturiert.einstellungen`, `strukturiert.soziale_fertigkeiten`; Stärken und Meisterschaften: `strukturiert.einstellung_besser` (`stufen`, `hoechstens`, `fertigkeit`; Attraktivität, Diplomat) | `regelwerk/anwendungen.ts` |
| Überlandreisen: Zone (Schwierigkeit von Wildnisführung und Lagerbereitung, Versorgung, Tagesleistung, Ereignisse), Reisegeschwindigkeit, Gewaltmarsch, Reisekosten mit Vermögen und Selbstversorgung, Erschöpfung durch Reisen (1 Tag Rast je Stufe) | Regel „Durch weglose Wildnis: Regeln für Überlandreisen“: `strukturiert` (`zonen`, `versorgung_ersetzt_grundschwierigkeit`, `tagesleistung`, `gewaltmarsch`, `schlechte_umstaende_km`, `reisekosten`, `reise_erschoepfung_rast_tage_je_stufe`), `anwendungen` (Datenseite `Werkzeuge/regelpakete/ueberlandreisen.json`); Meisterschaften: `selbstversorgung_prozent_je_punkt`; Anwendungen: `zone`, `je_weiterem_tag`, `aus` | `regelwerk/reisen.ts`, `regelwerk/anwendungen.ts` |
| Startausrüstung: Grundausstattung für eine Reise (mit Wahl), Handwerkszeug bis zu einem Höchstwert, freie Waffe bis zu einem Höchstwert; verfügbares Geld aus den Reserven des Vermögens | Regel „Startausrüstung“: `strukturiert` (`grundausstattung`, `handwerkszeug_hoechstens_lunare`, `waffe_hoechstens_lunare`, `weitere_waffe_bei_waffe_als_handwerkszeug`; Datenseite `Werkzeuge/regelpakete/startausruestung.json`); Ressource Vermögen: `tabelle`, `strukturiert.reserven` | `regelwerk/startausruestung.ts` |
| Gruppierte Fertigkeiten: höchstens erreichbare EG ohne und mit Geselle, Fachmann, Meister im Schwerpunkt; Triumph zählt voll | Regel „Gruppierte Fertigkeiten“: `strukturiert` (`hoechstens_ohne`, `meisterschaften`, `triumph_voll`) | `regelwerk/gruppiert.ts`, `regelwerk/proben.ts` |
| Handel: Preise bei Händlern mit Meisterschaften (Feilscher) | Meisterschaften: `haendlerpreis_prozent` | `regelwerk/handel.ts` |
| Merkmale von Kreaturen beim Würfeln der Begleiter: Risiko- und Sicherheitswurf nur mit Taktiker, Dämmer- und Dunkelsicht, Erschöpfungsresistenz, Schmerzimmunität und -resistenz, Resistenz und Verwundbarkeit gegen Schadensarten, Feigling, Konzentrationsstärke, Immunität gegen Zustände, Gift und Fallschaden | Monstermerkmale: `strukturiert` (`risiko_und_sicherheitswurf`, `licht_stufen_besser`, `nicht_ab_stufe`, `keine_lichtabzuege`, `zustand_stufen_senken`, `keine_wundabzuege`, `wundabzug_minderung`, `schaden_gesenkt_je_merkmalsstufe`, `schaden_faktor`, `gesundheitsstufe_verloren_probe`, `konzentration_bonus`, `immun_zustaende`, `immun_gift`, `immun_fallschaden`); Regel „Erläuterung der Werteangaben“: `strukturiert.kreaturen_nur_standardwurf` | `regelwerk/kreaturmerkmale.ts` |
| Systemanpassungen (GRW S. 262) je Charakter: Nur gewöhnliche Sterbliche, Wer blutet, stirbt, Kein Erbarmen, Magie ist überall! – geänderte Werte als Überlagerung des Katalogs, übrige Wirkungen in den Modulen | Regel „Systemanpassungen“: `strukturiert.anpassungen` (`kombiniert`, `aenderungen` mit `setzen`, `entfernen`, `teilen`, `vom_vorgaenger`; `wirkungen`) | `regelwerk/systemanpassungen.ts` |
| Verwandlung in Tiergestalt (mit der Optionalregel auch im Bogen und in den Würfeldialogen): Formen je Zauber (Typus, Größenklasse, Monstergrad als Einzelgegner, flugfähig), Schaden anteilig hin und zurück, Ausrüstung bis zu einer Last, Geste und Formel fehlen, Optionalregel „Werteveränderungen in Tiergestalt“ | Regel „Verwandlung in Tiergestalt“: `strukturiert` (`formen` mit `verstaerkt_bonus`, `fliegend_merkmal`, `schaden_anteilig`, `ausruestung_last_hoechstens`, `geste_formel_fehlen`, `mondzeichen_behalten`, `angeborene_magie_nicht`, `optional` mit `vom_tier`, `behalten`, `merkmale_ausser`, `andere_fertigkeiten_spielleitung`); Wesen: `abgeleitete_werte`, `felder`, `fertigkeiten_refs`, `meisterschaften_refs`, `merkmale_refs` | `regelwerk/tiergestalt.ts` |
| Kanalisierte Zauber: Wirkungsweite (MYS + 10 m), Probe auf Entschlossenheit beim Erreichen bestimmter Gesundheitsstufen, keine Stapelung auf dasselbe Ziel, Ende bei Schlaf und Bewusstlosigkeit | Regel „Kanalisierte Zauber“: `strukturiert` (`wirkungsweite` mit `attribut`, `plus_m`; `entschlossenheit` mit `fertigkeit`, `schwierigkeit`, `stufen`, `gelungen_zauber`, `je_eg_zauber`; `keine_stapelung`; `enden_bei_zustaende`) | `regelwerk/kanalisiert.ts` |
| Meisterschaften beim Angriff: Merkmal verleihen oder erhöhen (Unerbittlich), Schadensreduktion ignorieren, Deckung niedriger, Zusatzschaden mit einem Manöver | Meisterschaften: `strukturiert` (`merkmal_erhoehen` mit `merkmal`, `nur_nahkampf`, `alle_angriffe`, `ohne`, `plus`; `deckung_stufen_weniger`; `sr_ignorieren_insgesamt`), `wirkungen_strukturiert` mit `art` „sr_ignorieren“ bzw. „zusatzschaden“ mit `bei_manoever` (Kraftvoller Rundumschlag), `fertigkeit` | `regelwerk/kampfmeisterschaften.ts` |
| Angriff über die Waffe hinaus: besondere Geschosse (Optionalregel), feste Werte in der Geisterwelt, weiterer Angriff nach einem Manöver, Schaden für nachträglich aufgewendete Ticks und Erfolgsgrade, Kampfstil beim Streiftreffer, Benommen durch die eigene Waffe, Schaden nach Entfernung, Umwerfen, Reichweite und Paarangriff durch Merkmale, Schadensreduktion nach gelungener Abwehr mit dem Schild | Projektile: `strukturiert.geschoss`; Regel zum Kampf in der Geisterwelt und Meisterschaft dazu: `strukturiert.geisterwelt_angriff`; Manöver: `manoeverwirkung.zweiter_angriff`; Meisterschaften: `strukturiert` (`folgeangriffe`, `nachtraeglich`, `streiftreffer_ziel_verliert_ticks`, `rueckstoss_stufen_weniger`, `tick_aenderung` mit `bei` „streiftreffer“); Merkmal: `merkmal_wirkung` (`benommen_selbst`, `schaden_weniger_je_reichweite`, `umwerfen`, `ziel_verliert_ticks`, `reichweite_erste_frei`, `reichweite_hoechstens_eg`, `fertigkeit` mit `bedingung` „zwei_waffen“, `abwehr_sr`) | `regelwerk/angriffslage.ts`, `regelwerk/tickkosten.ts`, `regelwerk/merkmale.ts` |
| Meisterschaften, die eine Rechengröße ändern: Zauberschaden, Grundreichweite, Wirkungsdauer, Wirkungsweite, Kosten der Verstärkung, längere Zauberdauer für Erfolgsgrade, mehr Heilung je Grad, Kampfgetümmel und fehlende Formel bei Zaubern, Wundabzug auf Zauberproben, Heilzauber, waffenlos echter Schaden, voller Schaden bei einem Manöver, Erfolgsgrade der Aktiven Abwehr, waffenlose Abwehr, Heilkunde (weniger Schaden, Ruhephase, Zuschlag für andere Wesen), Wasser, Reise, Suche nach Kräutern und Zutaten; Abläufe der Anwendungen (Klettern, Springen, Tauchen …) | Meisterschaften: `strukturiert` (`zauberschaden_plus`, `reichweite_faktor`, `wirkungsdauer_faktor`, `wirkungsweite_faktor`, `verstaerkung_verzehrt_weniger`, `zeit_lassen`, `zauberdauer_faktor`, `zauberdauer_je_grad`, `ausloesen_ohne_verlangsamung`, `aufladung`, `vorbereitung_bleibt`, `heilung_je_grad`, `fernkampf_reichweite_faktor`, `ohne_formel_halb`, `zauber_wundabzug_stufen_weniger`, `heilzauber_plus`, `waffenlos_echter_schaden`, `voller_schaden_bei`, `abwehr_eg`, `abwehr_bewaffnet`, `heilkunde_schaden_weniger`, `heilung_ruhephase_plus`, `andere_wesen_ignorieren`, `wasser_malus`, `reise_prozent`, `sammelwerte`, `anwendung_aendert`, `zu_manoever`, `reichweite_erste_frei`, `fallschaden_stufen_weniger`, `licht_stufen_besser`), `ignoriert_situation` mit `bei` „zauber“; Regel „Verteidigungshandlungen“ (`aktive_abwehr.waffenlos`) | `regelwerk/meisterschaftswerte.ts`, `regelwerk/anwendungen.ts`, `regelwerk/abwehr.ts`, `components/play/KanalHinweis.tsx` |
| Schutz und Zusatzschaden in bestimmten Lagen: Schadensreduktion zum Anklicken im Schadensdialog, Immunität gegen eine Schadensart, Zusatzschaden für Zauber jeder Schule | `wirkungen_strukturiert`: `bezug` „SR“ mit `gilt` „bedingt“ und `bedingung`; `art` „immunitaet“ mit `schadensart`; `art` „zusatzschaden“ mit `alle_zauber`, `gegen_typus` | `regelwerk/spieltisch.ts`, `regelwerk/wirkungen.ts`, `components/play/TakeDamageModal.tsx` |
| Kreaturen und Gefolge beim Angriff: Meisterschaften aus dem Wertekasten (Manöver, feste Schwierigkeit der Gegenprobe, Wundabzug), Kampffertigkeit der Waffe | Kreaturen: Wertekasten (Meisterschaften als Text), Waffen: `fertigkeit_name`; Meisterschaften: `wirkungen_strukturiert`; Manöver: `gegenprobe_basis` | `regelwerk/kreaturmeisterschaften.ts`, `utils/combatRules.ts` |
| Meisterschaften mit Einsatz oder Wahl: Splitterpunkt nachträglich für einen Attributsbonus, Weissagung für einen späteren Wurf, halbierte Dauer von Zuständen, gewählter Typus oder gewählte Art | Wirkungen mit `einsatz` (`splitterpunkte`, `nachtraeglich`); Meisterschaften: `strukturiert` (`weissagung` mit `schwierigkeit`, `bonus`, `je_eg`, `dauer`, `einmalig`, `fuer_gefaehrten`; `zustand_dauer_halbiert`; `wahl` mit `art`, `optionen`, `mehrfach_neu`; `einsatz` mit `bonus`, `attribut`, `dauer_ticks`, `danach_zustand` für Willensanstrengung), `fertigkeit` | `regelwerk/meisterschaftseinsatz.ts` |
| Handlungen im Kampf ausführen: Kennung je Handlung, Strecke von Laufen, Sprinten, Kriechen und freier Bewegung (auch aus Meisterschaften), Teilstrecken bei einem Abbruch, Aufstehen je Haltung, Lösen aus dem Kampf mit seinen Wegen und dem Merkmal Lange Waffe, Atemholen, Handgriffe für „Gegenstand verwenden“, Zustände ohne Bewegungshandlungen | Kernregeln „Handlungsmöglichkeiten“: `strukturiert.bewegung` (`gsw_faktor`, `meter`, `keine_reaktionen`, `angreifer_taktischer_vorteil`, `position`, `mindestens_ticks`), „Bewegungshandlungen“: `aufstehen`, `loesen`, „Weitere Handlungen“: `teilstrecken`, `atemholen` (`heilt`, `attribut`), `handgriffe`; alle Handlungstabellen: `schluessel`; Zustände: `keine_bewegungshandlungen`; Merkmal Lange Waffe: `loesen` (`eigenes`, `gegnerisches`); Meisterschaften: `loesen_fertigkeit`, `loesen_gelingt`, `loesen_bonus_gegen_merkmal`, `mit_merkmal`, `ohne_gelegenheitsangriff`, `eigene_bewegung` (`wie`, `gsw_anteil`) | `regelwerk/kampfhandlungen.ts`, `regelwerk/tickkosten.ts` |
| Patzertabellen: verheerende Misserfolge im Kampf, verheerende Zauberauswirkungen für Zauberer und Priester (mit Stärke), Folgen je Zeile (Lebenspunkte, Zustände, liegend, Waffe beschädigt, Zaubersperre); Grenze für verheerende Misserfolge | Kernregeln „Patzertabelle: Verheerende Misserfolge im Kampf“ und „Verheerende Zauberauswirkungen“: `strukturiert` (`eintraege`, `zauberer`, `priester`, `priester_staerke`, je Zeile `folgen`); „Erfolgsgrade (EG)“: `strukturiert.verheerend_ab_eg` | `regelwerk/patzer.ts` |
| Zauber durch Erfolgsgrade verbessern: EG je Option (Fokus sparen, Schaden, Reichweite, Wirkungsdauer, Wirkungsbereich, Auslösezeit), Höchstzahl und Mindestwerte; Grunddauer des Auslösens | Kernregeln „Zauber durch Erfolgsgrade verbessern“: `strukturiert.optionen`; „Erläuterung der Zauberbeschreibungen“: `strukturiert.ausloesezeit_ticks` | `regelwerk/zauberEg.ts` |
| Zulässige Optionen und Verstärkungen eines Zaubers: EG, Zusatzkosten, verursachte Zustände (Stufe, Ticks, nur bei misslungener Probe); eigene Zauber ohne Paketeintrag nur aus ihrem Text, ohne Zustandssuche | Einträge vom Typ `zauber`: `erfolgsgrade_strukturiert.optionen`, `.verstaerkungen[]` mit `eg`, `kosten`, `wirkung`, `zustaende` (je mit `beleg`) | `regelwerk/zauberEg.ts`, `utils/magicRules.ts` |
| Potenzial von Tieren (Grundwert, Qualität, Kreatur, Vertrauter, Meisterschaften) – nur mit dem Bestienmeister-Grimoire | `strukturiert.potenzial` (Eintrag des Grimoires) | `regelwerk/begleiter.ts` |
| Ausrüstung des Grundregelwerks; Angriffswert (Fertigkeitspunkte + Attribute der Waffe), waffenloser Angriff | Ausrüstungseinträge des GRW-Pakets (`schaden`, `wgs`, `modus`, `merkmale_text`, `attribute`, `vtd_bonus`, `sr`, `behinderung`, `preis`, `last`, `haerte`) | `regelwerk/ausruestung.ts`, `utils/characterCalculations.ts` |
| Pakete laden und im Browser speichern; Start ohne Netz aus der zuletzt geladenen Fassung (Prüfsumme gegen das Manifest); die App-Dateien selbst hält der Service Worker `public/sw.js` vor, auch die erst bei Bedarf geladenen (Liste `dateien.json` aus `vite.config.ts`; Regelpakete laufen nicht über ihn); Manifest und Grundregelwerk immer mit Nachfrage beim Server (das Hosting meldet alle Dateien als unveränderlich) | Paketkopf, Einträge, `sha256` im Manifest | `regelwerk/laden.ts`, `regelwerk/paketSpeicher.ts`, `regelwerk/RegelwerkContext.tsx`, `main.tsx` |
| Einträge finden, Namen und IDs, Umbenennungen | Einträge mit `id`, `typ`, `name`; ID-Register | `regelwerk/katalog.ts`, `regelwerk/bruecke.ts`, `regelwerk/ids.ts` |
| Abgeleitete Werte, Heldengrade, Höchstbonus | Kernregeln: `strukturiert`; an Stärken: `abgeleitete_werte_modifikatoren`; `groessenklasse`; an Ausrüstung: `behinderung`, `vtd_bonus`, `mindest_staerke` | `regelwerk/abgeleitet.ts` |
| Voraussetzungen | `voraussetzungen` (formal, mit IDs; `gleiche_fertigkeit` für „in der gleichen Magieschule“) | `regelwerk/bedingungen.ts` |
| Erschaffung: Rassen, Kulturen, Abstammungen, Module, Grenzen je Schritt; Grenzen im Editor (Attributpunkte und Höchstwert, Fertigkeitspunkte und Höchstwert, nicht-magische Punkte, Ressourcen, Start-Meisterschaften, Sprachen); Schwerpunkte zählen als Meisterschaft der ersten Schwelle; Start-Sprachen und Heimatregion der Kultur | `modulwerte`, `felder.muttersprache`, `felder.kulturkunde`, `attributsmodifikatoren`, `staerken_refs`, `strukturiert`, `tabelle`; Kernregel „Übersicht über die Charaktererschaffung“: `strukturiert` (`attribute`, `kultur_frei`, `abstammung_frei`, `ausbildung_frei`, `schritt_7`, `feinschliff`, `steigerungskosten_spielbeginn`); Schwerpunkte: `fertigkeit`, `schwelle` | `regelwerk/erschaffung.ts`, `regelwerk/erschaffungEditor.ts`, `regelwerk/grwListen.ts` |
| Archetypen des Grundregelwerks (Anhang 3): Werte der Charakterbögen, Modulwahl, Herkunft jeder Stärke, Meisterschaft, jedes Zaubers und jeder Ressourcenstufe (Rasse, Kultur, Abstammung, Ausbildung, Schritt 7, Feinschliff, Start-Erfahrung), Begründung, wo ein Bogen vom Modul abweicht | Einträge vom Typ `archetyp`: `titel`, `ausbildung_name`, `rasse`, `kultur`, `abstammung`, `mondzeichen`, `attribute`, `attribute_basis`, `rasse_frei`, `kultur_wahl`, `abstammung_wahl`, `kultur_frei`, `abstammung_frei`, `fertigkeiten`, `fertigkeiten_ep`, `staerken`, `meisterschaften`, `zauber`, `ressourcen`, `schwaechen`, `sprachen`, `kulturkunde`, `ausruestung`, `vermoegen`, `splitterpunkte`, `ep`, `erschaffung`, `bogen_werte` (mit `hinweise`: wo der Bogen selbst von den Regeln abweicht; der Editor rechnet nach den Regeln) | `regelwerk/archetypen.ts` |
| Wirkungen von Stärken und Meisterschaften (feste Boni, Boni beim Würfeln) | `wirkungen_strukturiert` mit `fertigkeit_refs`, `alle_proben`, `gilt`, `traeger` | `regelwerk/wirkungen.ts` |
| Kosten, Zauberdauer und Auslösezeit aus Meisterschaften; Wirkungen nur für Zauber eines Typus; was immer gilt, ist vorausgewählt | `wirkungen_strukturiert`, Gruppe B (`bezug` u. a. `zauberkosten`, `zauberdauer`, `ausloesezeit`), `zauber_typus`, `gilt`; Zauber: `typus` | `regelwerk/wirkungen.ts` |
| Wirkung aktiver Zauber (Kampfwerte, Proben, Zusatzschaden, Lebenspunkte, unterdrückte Zustände) | `spielwerte`, `typus`, `reichweite` | `regelwerk/zauberwerte.ts`, `utils/magicRules.ts` |
| Zauber, Meisterschaften, Stärken, Ressourcen aus Grimoires in den Auswahllisten | `schulen`, `kosten`, `zauberdauer`, `reichweite`, `wirkungsdauer`, `wirkung`, `erfolgsgrade`, `schwelle`, `stufe`, `fertigkeit`, `manoever` | `regelwerk/bruecke.ts` |
| Ausrüstung aus Grimoires | Ausrüstungseinträge; `modus` (ersetzt, ergänzt) | `regelwerk/ausruestung.ts` |
| Relikte | `relikt_baukasten`, `baustein` | `regelwerk/relikte.ts` |
| Kampf zu Pferd: Behinderung, VTD des Schilds, Taktischer Vorteil, Schuss vom Reittier, Vorstürmen, Abwehr, Bewegung, Probe, um im Sattel zu bleiben | Meisterschaften, Abrichtungen, Regeln und Merkmal Zweihändig: `strukturiert.beritten`; Merkmale von Rüstung und Schild: `merkmal_wirkung` mit `bedingung` „beritten“ (`behinderung_weniger`, `vtd`, `sattel`) | `regelwerk/beritten.ts`, `regelwerk/merkmale.ts` |
| Begleiter: Tiere, beschworene Wesen (Stufe höchstens die des bekannten Rufzaubers), Dienste | `werte_berechnet`, `tabellenzeile`, `beschwoerbares_wesen_stufe`, `immer_verfuegbar`; Rufzauber: `wesen_stufe`, `beschwoerung`; erweiterte Dienste: `erweiterte_dienste`, `freigeschaltet_durch`, `stufengrenze_erhoeht_durch` (je `bis_stufe`); Abrichtungen: `mehrfach_grenze`, `sammel_fuer_gruppe`, `macht_reittier` | `regelwerk/begleiter.ts`, `regelwerk/dienste.ts` |
| Begleiter: Gefolge, erhobene Untote, Golems | `strukturiert` (`gefolge`, `untote`, Golem-Regeln), `wertesaetze`, `attribute`, `modulwerte`, `modifikationen_strukturiert`, `kosten_ep`, `baustein`, `felder`, `tabellen`; Golem-Bausteine: `voraussetzung_name`, `mehrfach_aus_text`; Feinschliff: `sonderausstattung`; Animierungszauber: `golem_stufe_bis` | `regelwerk/gefolge.ts`, `regelwerk/untote.ts`, `regelwerk/golem.ts`, `regelwerk/modifikationen.ts`; Belegung der Ressourcen Kreatur und Golem: `components/begleiter/besitzer.ts` |
| Begleiter: Wesen-Baukasten (beschwörbare Wesen, Kreaturen) | Einträge `wesen_baukasten_basis`, `wesen_baukasten_modul`, `wesen_baukasten_rolle`; `beschwoerbares_wesen_stufe`, `ressource_kreatur`, `stufe_bonus`, `kosten_punkte`, `mehrfach`, `gruppe`, `voraussetzungen`, `moegliche_dienste`, `modifikationen_strukturiert`; Schritt 5: `strukturiert` | `regelwerk/wesenBaukasten.ts`, `regelwerk/modifikationen.ts` |
| Begleiter: Abrichtungen mit Zahlen, Vertraute | Abrichtungen: `modifikationen_strukturiert`, `wahlen`, `werte_hinweis`; Vertrautenmagie: `vertrautenmagie` (Meisterschaften), `typus` (Zauber) | `regelwerk/abrichtungsWerte.ts`, `regelwerk/vertraute.ts` |
| Baukästen: doppelte Merkmale, Verbesserte Angriffe | Feinschliff-Regeln: `strukturiert` (`merkmale_zusammenfuehren`, `verbesserte_angriffe`); Rolle: `verbesserter_angriff`; Waffen: `schaden`, `wgs`, `modus`, `merkmale_text`, `zweihaendig` | `regelwerk/modifikationen.ts`, `regelwerk/wesenBaukasten.ts`, `regelwerk/golem.ts` |
| Lebenspunkte und Stufen der Begleiter | Kernregeln: `strukturiert`; Merkmale: `gesundheitsstufen_namen`, `betaeubungsimmun` | `regelwerk/vitals.ts` |
| Resonanz zwischen Splitterträgern (ab welchem Heldengrad, Splitterpunkte überlassen, Verstärkung der allgemeinen Splittergaben) | Kernregel „Gegenseitige Beeinflussung“: `strukturiert` (`ab_heldengrad`, `ueberlassen_je_punkt`, `verstaerkung_kosten`, `verstaerkung`) | `regelwerk/resonanz.ts` |
| Schadens- und Heildialog; Splittergabe Widerstand | Splittergaben: `strukturiert.gaben`; Heilung: `strukturiert.pausen`, `ruheregeln`; Zustände: `hat_stufe`, `zustandswirkung`; Heilkunde: `auswirkungen`; Heiltränke: `heilung_lp` (Alchemika; selbst gebraute: `wirkungen[].heilung_lp` in „Alchemika herstellen“) | `regelwerk/schadenUndHeilung.ts` |
| Tränke aus dem Inventar trinken: Heilung, Gegengift, Zustände, Dauer im Kampf | Alchemika: `heilung_lp`, `strukturiert.gegengift_bis_grad`, `strukturiert.heilt_zustand`; „Alchemika herstellen“: `wirkungen[]` mit `heilung_lp`, `gegengift_je_stufe`, `heilt_zustand`, `gift`; „Weitere Handlungen“: `strukturiert.trank` | `regelwerk/traenke.ts`, `regelwerk/handwerk.ts` |
| Sterben: Zustände beim ersten echten Punkt auf der letzten Gesundheitsstufe und wenn dort alle LP verloren sind, Probe gegen Wundschock (offen im Spielmodus, misslungen bewusstlos), Tod; Länge der LP-Leiste | Kernregel „Sterben“: `strukturiert` (`zustand_bei_erstem_schaden`, `zustaende_bei_allen_lp`, `tot_mehr_als_stufen`, `erster_echter_schaden_auf_todgeweiht.probe`) | `regelwerk/schadenUndHeilung.ts`, `hooks/useCharacterState.ts` |
| Mondzeichen-Gaben im Würfeldialog (Probe, Angriff, Zauber), Schwerpunkt-Bonus in Proben; Schwerpunkte wählen (Vorschläge, je Heldengrad einmal); Ressourcen mehrfach erwerbbar; Höchststufe einer Ressource, negative Stufen der Kernressourcen bei der Erschaffung (GRW S. 24) | Mondzeichen: `gabe_strukturiert` (`art`, `hoechster_hoechstens`, `kosten_splitterpunkte`, `beleg`), `verstaerkt` (mit `strukturiert`), `geheime_gabe` (mit `strukturiert`: `art`, `nutzt`, `kosten_je_beteiligtem`); Regel „Schwerpunkte“: `strukturiert.bonus_je_schwerpunkt`, `strukturiert.hoechstens_je_heldengrad`; Schwerpunkte: `vorschlaege`, `platzhalter`, `nach_typus`, `schwelle`; Ressourcen: `mehrfach_erwerbbar`, `tabelle.zeilen[].punkte`, `art` | `regelwerk/grwListen.ts` |
| Rast der Begleiter (Begleiterarten ohne LP-Regeneration in der Ruhephase; Zustände nach Pausen) | Regeltexte: `strukturiert.ruhephase_begleiter`; sonst `ruheregeln` der Kernregel „Heilung“; Zustände: `pause_ende` (über `nachPause`) | `regelwerk/begleiterRast.ts` |

Ansichten (`components/`) greifen nicht selbst in die Paketdaten, sondern fragen die Module aus `regelwerk/`. Wo eine
Ansicht das heute noch tut, steht sie in `src/fundament/altlasten.json` (`paketzugriffe`).

### Regeln, die noch im Code stehen (Altlasten)

Keine. Der Editor startet erst, wenn das Grundregelwerk-Paket geladen ist (`app/RegelwerkTor.tsx`); eingebaute
Rückfall-Listen gibt es nicht mehr. Ohne Paket liefern die Module unter `regelwerk/` leere Listen und neutrale Werte
(keine Erfolgsgrade, keine Kosten, keine Zustände). Neue Altlasten kommen nicht hinzu: Die Prüfungen in
`src/fundament/__tests__` schlagen bei Regelnamen im Code, Paketzugriffen aus Ansichten und Suchmustern auf Regeltext
fehl; die Liste der geduldeten Stellen (`src/fundament/altlasten.json`) ist leer und wird nie von Hand erweitert.

Suchmuster, die Regeltext lesen (eine Wortfolge aus drei oder mehr Wörtern oder der Name einer Regel), sind im Editor nicht
erlaubt: Was aus Fließtext gelesen werden muss, liest die Datenseite (`Werkzeuge/regelpakete/textauslese.py`) und schreibt ein Feld.

Die Archetypen kommen aus dem GRW-Paket (Einträge vom Typ `archetyp`, Datenseite `Werkzeuge/regelpakete/archetypen.json` und
`archetypen.py`); im Code steht kein Beispielcharakter. Beim Laden schreibt der Editor die IDs aus dem Paket mit. Ein Test prüft,
dass jeder Archetyp die Erschaffungsprüfung ohne Befund besteht, nur Einträge des GRW-Pakets nennt und die Start-Erfahrung wie
im Bogen einsetzt (`archetypen.test.ts`); die abgeleiteten Werte stehen als Sollwerte der Bögen in `nachrechnen.test.ts`.
Die Tests laufen wie der Editor mit geladenem Grundregelwerk-Paket (`src/testSetup.ts`).

## 3. Gestaltung

Ein dunkles Erscheinungsbild auf Grundlage von Marineblau und Gold: ruhig, warm, für lange Spielabende.
Das Muster dazu ist das Mockup „FOKUS – Mockup dunkles CD“. Im Zweifel gilt, was dort zu sehen ist:

- Spielansicht: [`docs/fundament/mockup-spielansicht.png`](docs/fundament/mockup-spielansicht.png)
- Bausteine und Farben: [`docs/fundament/mockup-bausteine.png`](docs/fundament/mockup-bausteine.png)

### Werte

Alle Werte stehen in `src/fundament/fundament.css` und **nur dort**. Ansichten verwenden die Namen
(`bg-flaeche`, `text-leise`, `border-gold`, `font-titel`, `rounded-karte`), nie einen Farbwert.

| Name | Wert | Verwendung |
|---|---|---|
| `seite` | `#1C2130` | Hintergrund der App, Spur des Scrollbalkens |
| `flaeche` | `#242A3B` | Karten, Dialoge, Kopfzeile |
| `erhoeht` | `#2C3347` | Eingabefelder, neutrale Knöpfe, Hover |
| `rahmen` | `#3A4258` | Rahmen und Trennlinien |
| `schrift` | `#E6E1D3` | Überschriften, Werte, Fließtext |
| `leise` | `#A3A096` | Beschriftungen, Nebentext, Griff des Scrollbalkens |
| `gold` | `#C9A24C` | Marke, aktiver Reiter, Hauptaktion |
| `gold-hell` | `#D9B563` | Abschnittstitel, Schrift auf goldumrandeten Knöpfen, Hover |
| `unverletzt` / `-grund` | `#7A9D76` / `#26301F` | freie Lebenspunkte, Heilen |
| `erschoepft` / `-grund` | `#C99A4E` / `#332A19` | erschöpfter Fokus, Betäubungsschaden |
| `schaden` / `-grund` | `#B06258` / `#33211D` | Schaden, verzehrter Fokus, Wundabzug, Gefahr |
| `kanalisiert` / `-grund` | `#6C8CAA` / `#1F2836` | kanalisierter Fokus |
| `magie` / `-grund` | `#9683AB` / `#292233` | Zauber, Magieschulen, Zauberboni |
| `temporaer` / `-grund` | `#6BA99C` / `#1E2D29` | temporäre Lebenspunkte |
| `figur-rubin`, `-bernstein`, `-smaragd`, `-saphir`, `-amethyst` | `#DE7468`, `#E8C15A`, `#5FAE7F`, `#6FA3DC`, `#B99BDD` | Scheiben der Figuren auf dem Spielbrett, Symbol darauf in `seite`; nur zur Unterscheidung, ohne Bedeutung |

Schrift: **Cinzel** (`font-titel`) für Marke, Überschriften und große Zahlen; **Merriweather** (`font-text`) für alles andere.
Die Schriftdateien liegen in `public/fonts` (`src/fundament/schriften.css`); die App lädt nichts von fremden Servern.
Größen: Fließtext 14, Beschriftung 12, kleinste Schrift 11, Abschnittstitel 17, große Werte 22–30.
Rundungen: Karten und Dialoge 12 (`rounded-karte`), Knöpfe und Felder 8 (`rounded-knopf`), Marken voll gerundet.

### Regeln

1. **Gold ist knapp.** Gold bekommen nur die Marke, Abschnittstitel, der aktive Reiter und die eine Hauptaktion einer
   Ansicht oder eines Dialogs. Alles andere bleibt in den Blaugrau-Tönen.
2. **Bedeutungsfarben sind Rahmen, keine Schrift.** Eine Bedeutung zeigt sich als Rahmen auf ihrem gedämpften Grundton;
   der Text darauf bleibt `schrift`. Bedeutungsfarben als Textfarbe sind zu kontrastarm.
3. **Jede Farbe hat eine Bedeutung.** Rot heißt Schaden oder Gefahr, Grün Gesundheit, Lila Magie – nie Schmuck.
   Eine Bedeutung hängt nie allein an der Farbe: Es steht immer ein Wort oder eine Zahl dabei.
4. **Schaltflächen sind mindestens 44 Pixel hoch** und echte `<button>`- bzw. `<a>`-Elemente. Knöpfe nur mit Symbol
   brauchen eine Beschriftung für Vorleseprogramme (`aria-label`). Eingabefelder haben immer eine Beschriftung.
5. **Keine Verläufe, keine Leuchteffekte, keine Emojis.** Flächen sind einfarbig; Symbole kommen aus `lucide-react`
   (Ausnahme: die Figuren des Spielbretts, eigene Zeichnungen in `src/features/spielbrett/symbole.tsx`).
6. **Lesbarkeit geht vor.** Schrift und Hintergrund desselben Elements haben ein Kontrastverhältnis von mindestens
   4,5 : 1. Verboten sind damit dunkle Schrift auf dunklem Grund und helle Schrift auf hellem Grund. Erlaubte Paare:

   | Hintergrund | Schrift |
   |---|---|
   | `seite`, `flaeche`, `erhoeht` | `schrift`, `leise`, `gold`, `gold-hell` |
   | `rahmen` (z. B. unter dem Mauszeiger) | `schrift`, `gold-hell` |
   | gedämpfte Grundtöne (`schaden-grund`, `magie-grund` …) | `schrift` |
   | `gold`, `gold-hell` | `seite` |
   | kräftige Bedeutungsfarben (`schaden`, `magie` …) | gar nicht als Fläche hinter Text – nur als Rahmen, Balken, Punkt |

   Ändert ein Zustand (Mauszeiger, gewählt, gesperrt) den Hintergrund, muss die Schriftfarbe dazu passen. Eine Prüfung
   rechnet das für jede Klassenliste nach und schlägt bei einem Verstoß fehl. Sie sieht nur Schrift und Hintergrund am
   selben Element; Schrift, die ihre Farbe von außen erbt, erfasst sie nicht.
7. **Scrollbalken:** Spur `seite`, Griff `leise`, unter dem Mauszeiger `gold`, 10 Pixel breit. Gilt überall von selbst.
7. **Am Handy brauchbar:** Bereiche stapeln sich, Leisten brechen um, breite Tabellen rollen in ihrem eigenen Kasten.

### Bausteine

Ansichten setzen sich aus den Bausteinen in `src/fundament/` zusammen (`import { Knopf, Karte } from '…/fundament'`).
Fehlt einer, wird er dort ergänzt – nicht in der Ansicht nachgebaut.

| Baustein | Zweck | Varianten |
|---|---|---|
| `Knopf` | jede Schaltfläche | `primaer` (Gold, eine je Ansicht), `sekundaer` (goldener Rahmen), `neutral`, `gefahr`, `erholung`; `nurSymbol`; `eng` (schmaler Innenabstand für mehrere Knöpfe in einer Handyzeile) |
| `Wahlknopf` | auswählbare Karte oder Filter (eine Wahl aus mehreren, Umschalter), `aria-pressed` | Ton im gewählten Zustand: `gold`, `erholung`, `gefahr`; `mittig` |
| `Leistenknopf` | Knopf in einer farbigen Leiste (Plus/Minus, mittige Beschriftung); füllt die Höhe der mindestens 44 px hohen Leiste | Farben über `className` aus fundament.css |
| `Feldknopf` | Kästchen einer Punkteleiste (LP, Fokus, temporäre LP), per Klick zurücknehmbar; bewusst klein, damit die Leiste in eine Zeile passt | `beschriftung` (Pflicht, wird title und aria-label), leere Kästchen `disabled` |
| `Reiter` | Reiter einer Leiste (Hauptnavigation, Reiter in Dialogen), `role="tab"`, goldene Unterstreichung | – |
| `Karte` | Fläche für einen zusammengehörigen Bereich | – |
| `Abschnittstitel` | Titel eines Bereichs | `h2`, `h3` |
| `Marke` | kleine Kennzeichnung: Zustand, Bonus, Kosten | Ton: `neutral`, `gold`, `unverletzt`, `erschoepft`, `schaden`, `kanalisiert`, `magie`, `temporaer`; `klein` |
| `Eingabe`, `Auswahl`, `Textfeld` | beschriftete Felder (`Textfeld`: mehrzeilig) | Beschriftung sichtbar oder verborgen |
| `Rollbereich` | Bereich mit eigenem Scrollbalken | – |
| `Dialog` | Fenster über der Ansicht: Titelzeile mit goldener Linie, Inhalt, Fußzeile mit Aktionen | `schmal`, `mittel`, `breit` |
| `Dialogkopf` | Titelzeile eines Dialogs mit eigenem Aufbau (Symbol, Titel, Untertitel, Aktionen, Schließen-Knopf); dazu `Dialoghintergrund`, `Dialogfenster` (hält den Tastaturfokus im Dialog und gibt ihn danach zurück), `useEscape` (schließt nur den obersten Dialog) | Ton des Symbols wie bei `Marke` |
| `Rauten` | Zählbare Punkte wie Splitterpunkte: gefüllte Raute = vorhanden, nur Rand = verbraucht; mit Beschriftung für Vorleseprogramme | – |

### Stand der Umstellung

Alle Ansichten verwenden die benannten Werte; fest eingetragene Farbwerte gibt es nur noch in `fundament.css`. Die frühere
Übergangsdatei ist gelöscht. Gemeinsame Klassen, die keine Bausteine sind (Grundstil der Seite, Protokollkarten,
Würfelbanner, Druck), stehen in `src/fundament/klassen.css` – ebenfalls ohne eigene Farbwerte.

Alle Dialoge haben die Titelzeile aus den Bausteinen (`Dialog` oder `Dialogkopf`, eine Prüfung hält das fest), schließen mit
Escape und haben einen Schließen-Knopf mit Beschriftung für Vorleseprogramme. Schaltflächen kommen aus den Bausteinen (`Knopf`, `Wahlknopf`, `Reiter`, `Leistenknopf`, `Feldknopf`); eine Prüfung zählt selbst gebaute `<button>` je
Datei (`knoepfe` in `src/fundament/altlasten.json`) und lässt sie nur weniger werden.

## 4. Arbeitsweise

1. **Vor der Arbeit:** diese Datei lesen, den aktuellen Stand holen (`git pull`).
2. **Prüfen:** `npx tsc --noEmit` und `npx vitest run` müssen ohne Fehler laufen, `npm run build` muss gelingen.
   Mit den Büchern (nur auf dem Rechner des Projektinhabers, Pfade unter `SCR4P3`) laufen zusätzlich die lokalen Tests:
   `FOKUS_GRIMOIRES=<Regelpakete/editor/grimoires> FOKUS_BUCHFAELLE=<Pruefsuite/editor_buchfaelle.json>
   FOKUS_REFERENZ_VOLL=<Pruefsuite/editor_referenz_voll.json> npx vitest run`. Nach jedem Bauen der Pakete vorher
   `python editor_referenz.py` im Ordner `Pruefsuite`. Ohne diese Variablen werden die lokalen Tests übersprungen.
3. **Altlasten werden nur weniger.** Wer eine Ansicht umstellt oder eine Regel ins Paket verlagert, schreibt die Liste neu:
   `FUNDAMENT_ALTLASTEN=schreiben npx vitest run src/fundament`. Die Liste wird nie von Hand erweitert.
4. **Festhalten:** Jede abgeschlossene Arbeit bekommt einen Eintrag „Stand n“ in `CLAUDE_EDITION.md` (fortlaufend
   nummeriert): was geändert wurde, mit welcher Fundstelle, was offen bleibt.
5. **Arbeit aus Google AI Studio** wird nach GitHub übertragen und gegen das Grundregelwerk geprüft, bevor darauf
   weitergebaut wird. Bildschirmfotos und Buchseiten gehören nicht ins Repository.
6. **Mehrere Bearbeiter zugleich:** jeder auf eigenem Zweig, nacheinander nach `main`. Während eine Ansicht umgestellt
   wird, arbeitet dort niemand sonst.
