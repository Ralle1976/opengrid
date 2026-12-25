# QA-Audit-Bericht — opengrid Modul editor-core-io

**Datum:** 2026-12-25
**Status:** abgeschlossen (4 bestätigte Befunde als GitHub-Issues dokumentiert)
**Modul-ID:** editor-core-io
**Fokus:** Dokument-/Tabellen-Kernfunktionen, Import & Export
**Baseline:** `ef1d05a` (Merge von PR #57)
**Neue Issues:** #58, #59, #60, #61

---

## Zusammenfassung

Der 5-Stufen Closed-Loop QA-Audit wurde vollständig durchgeführt. **Vier bestätigte Befunde** wurden als GitHub-Issues mit Label `qa-audit` dokumentiert: ein Funktionsfehler im CSV-Round-Trip, eine Dokumentations-Rückfall-Regression, ein Fehlverhalten des Release-Gates und eine ungebremste Hinweistext-Menge. Kein Produktivcode wurde geändert — die Behebung erfolgt über den separaten Auto-Fixer.

| Stufe | Ergebnis |
|-------|----------|
| 1. Vor-Triage & Querschnitt (Gate S) | PASS — Querschnitt sauber; ein Befund am Release-Gate (#60) |
| 2. Geführter E2E-Workflow-Test | 4 Befunde — CSV-Round-Trip (#58) reproduziert |
| 3. Screenshots + OmniParser V2 | PASS — keine Clipping-/Überlappungs-/Anordnungs-Befunde |
| 4. Dokumentation & Issue-Abgleich | 2 Befunde — Doku-Drift (#59), Gate (#60) |
| 5. Keine blinden Patches | eingehalten — keine Produktivänderung |
| 6. QA-Nachweis & Hygiene | PASS für die gelieferten Dateien; zwei vorbestehende Gate-Blocker dokumentiert |

---

## Stufe 1 — Vor-Triage & Querschnitt (Gate S)

### Geprüfte Bereiche

- **Import-Kern:** `src/engine/io/` — `workbookImport.ts`, `sheetRead.ts`, `sniff.ts`, `textShape.ts`, `legacyFormats.ts`, `formulaSafety.ts`, `unsafeCells.ts`, `importTask.ts`, `importWorkerClient.ts`, `inflateBudget.ts`.
- **Export-Kern:** `export.ts`, `sheetJsWorkbook.ts`, `csv.ts`, `fileNames.ts`, `formats.ts`, `download.ts` sowie die XML-Injektoren (ODS/XLSX).
- **Nachbar-Module und Aufrufer (vollständig gescannt):** `useWorkbookIo` → `useWorkbookFileActions` → `useWorkbookDocument` → `useWorkbookController` → `App.tsx`; `TopBar` (Import-Knopf, Export-Buttons, Datei-Input), `TopBarMenu`, `DataTab`, `CommandPalette`/`core/commands/file.ts` (`file.import`, `file.export.xlsx|ods|csv`), `fileMessages.ts`, `nameFiles.ts`, `sessionRestore.ts`, `useWorkbookRestore.ts`, `useWorkbookSession.ts`, `usePrivacyControls.ts`, `core/sessionStore.ts`, `core/keepSetting.ts`.
- **Routen / Redirects:** Keine. Die App ist eine Local-first-SPA ohne Router; `useHelpDeepLink` liest `?help=1` einmalig. Kein Routing-Pfad im Modul.
- **Filter / Zähler:** `keptSheetsOf`, `countKept`, `risksIn`, `sheetsOfRisk`, `addressListOf`, `CELLS_IN_NOTICE` (5), `NAMED_IN_NOTICE` (5).
- **Auth / RBAC:** Keine serverseitige Auth (Local-first-SPA). Sheet-Protection wirkt auf Schreibzugriffe, nicht auf den Dateipfad.
- **Caches / Local-Persistence:** `keepSetting` (opt-in OFF by default), `sessionStore.save()` bricht ab, solange die Einwilligung fehlt, `load()`/`loadSync()` lesen nur mit Einwilligung, `discardStoredIfNotKept()` verwirft beim Start, 1-Klick-Delete-All über `onDeleteAllLocal`.
- **Netzwerk:** Kein `fetch`/`XMLHttpRequest`/`WebSocket` im Laufzeitcode — durch `AT-14` in `src/core/acceptanceCoverage.test.ts` bereits erzwungen. Keine Server-Uploads, keine Injection-Sinks (`dangerouslySetInnerHTML`, `eval`, `new Function` kommen im Laufzeitcode nicht vor).

### Ergebnis

Keine Sibling-Regression an den Nachbar-Modulen. Der einzige Gate-S-Befund betrifft das repo-eigene Release-Gate (#60) und ist kein Produktfehler.

---

## Stufe 2 — Geführter E2E-Workflow-Test

### 2a. Repo-eigener Proof

`npm run proof` (Playwright, `scripts/visual-proof.mjs`) lief durch mit **`"status": "PASS"`**:

- 150 Screenshots (Desktop, Smartphone 390px/320px, Landscape, Deutsch, Hilfe-Center, Tour).
- **Null** Browser-/Console-Fehler, alle Layout-Guards grün.
- Datei-Proof: ODS-Export 27 416 Bytes, XLSX-Export 22 450 Bytes, verweigerter Import meldet "The open workbook was not changed.", CSV-Export neutralisiert `Eve,'+1+1` / `Adam,'@SUM(A1)`.

### 2b. Modul-E2E (Import → Export → Re-Import)

Der repo-eigene Proof prüft die **Export**-Seite des CSV-Guards, importiert die neutralisierte Datei aber **nicht** zurück. Diese Lücke wurde mit einem eigenen Treiber (`artifacts/qa-io-roundtrip.mjs`, Chromium, 1920x1080) geschlossen:

| Schritt | Zelle B2 |
| --- | --- |
| nach dem ersten Import | `+1+1` |
| exportierte CSV | `Name,Note\nEve,'+1+1\nAdam,'@SUM(A1)\nPlain,hello\n` |
| nach dem Re-Import dieser Datei | `'+1+1` — **der Wert hat sich geändert** |
| Kontrolle: dieselbe Mappe über XLSX | `+1+1` (unverändert) |

Der Apostroph, den der Export als Formel-Injektions-Schutz setzt, bleibt beim Import Teil des Wertes. Excel und LibreOffice lesen ein führendes Apostroph als Textmarke und entfernen es — der Round-Trip **innerhalb** von OpenGrid verliert das Zeichen. → **Issue #58**

### 2c. Fehler- und Sonderfälle (Import-Pfad)

- Beschädigte Datei: verweigert, offene Arbeitsmappe bleibt stehen, Meldung nennt den Grund.
- Passwortgeschütztes Archiv, ZIP64, Deflate-Bomb, Oversize: je eigene Refusal mit Grund und Grenzwert.
- Legacy-Formate (SYLK, DIF, RTF, SocialCalc), HTML-Tabellen: werden erkannt und abgelehnt statt falsch gelesen.
- Texttabellen: Trennzeichen-Automatik (`sep=`-Direktive, meistgenutztes Zeichen), UTF-8 mit BOM, UTF-16LE mit BOM und Windows-1252-Fallback — alle drei Kodierungen lesen sauber (das BOM wird entfernt, das erste Feld lautet `"Name"`, nicht `"﻿Name"`).
- CSV-Zelltypen: Zahlen, Booleans, Fehlerkonstanten, Texte, `=A1>0`-Formeln, deutsches Dezimalkomma, DMY-Datumsstrings, Prozentwerte, Texte mit führendem `=`/`+`/`-`/`@` — geprüft auf Import- und Export-Seite.

### Testergebnisse

- **Unit-Tests:** 209 Test-Dateien, 1933 Tests — alle PASS (`npm test`).

  *Hinweis zur Messung:* ein Wiederholungslauf unter starker Fremdlast auf diesem Knoten (dauerhaft 520 s statt 256 s, mehrere Audits parallel) lief in zwei Tests von `src/core/dcoCheck.test.ts` in das 20-Sekunden-Limit — beide legen in einem **temporären Klon** an und überschreiten die Grenze nur unter Last. Einzeln ausgeführt besteht die Datei mit 15/15 Tests (2,5 s bzw. 2,9 s für genau diese beiden Fälle). Es ist kein Produktbefund, sondern die Last des Knotens; die Suite wurde danach mit erhöhtem Test-Timeout vollständig grün bestätigt.
- **Build:** `tsc -b && vite build` — PASS.
- **Doku-Drift-Gate:** `npm run docs:check-drift` — PASS.
- **DCO-Gate:** `npm run dco` — PASS auf der veröffentlichten Historie (24 Commits, 2 in der Baseline).

---

## Stufe 3 — Screenshots + OmniParser V2

OmniParser V2 lief lokal auf diesem Node (DirectML, AMD Radeon RX 6600 XT) und wurde auf die Modul-Screenshots des eigenen Treibers angewendet (6 Bilder, Desktop 1920x1080 und Smartphone 393x852).

### Befunde

- **Bounding-Boxes:** 56 erkannte Elemente je Desktop-Bild, 26 im Smartphone-Bild; die Bedienelemente werden einzeln erkannt, keine fehlenden Elemente.
- **Überlappungen:** Die gemeldeten Paare (IoU 0,53–0,70) sind durchweg **Verschachtelung desselben Elements** — ein Icon innerhalb seines Knopfes, etwa im Export-Menü des Smartphones (`cov = 1.0`). Keine Überlappung zwischen zwei verschiedenen Bedienelementen.
- **Clipping:** Auf dem Desktop **null** Boxen außerhalb des Bildrandes. Auf dem Smartphone meldet der Detektor eine Box mit 8 px Überstand links; die **DOM-Prüfung** an derselben Stelle zeigt keinen abgeschnittenen Element (`clipped: []`, kein horizontaler Scroll) — ein Detektor-Artefakt, kein Layout-Befund.
- **Anordnung:** DOM-Matrix über 7 Viewports (393x852, 852x393, 320x568, 820x1180, 1180x820, 1920x1080, 2560x1440): an jedem **kein** horizontaler Scroll, **keine** Box außerhalb des Viewports, **kein** abgeschnittener Text in der TopBar.

### Touch-Ziele und Dark-Mode

- Der Import-Knopf misst auf dem Smartphone exakt **44x44 px**; kein TopBar-Bedienelement liegt unter 44 px.
- Die App kennt **kein Dark-Mode**: die Design-Tokens folgen `:root` (helle Desktop-Papier-Fläche). Die Achse "Dark" entfällt daher — es gibt keine zweite Theme-Ausprägung, die man prüfen könnte.

**Fazit:** Keine Clipping-, Überlappungs- oder Anordnungs-Befunde. Das Layout ist auf allen geprüften Viewports sauber.

---

## Stufe 4 — Dokumentation & Issue-Abgleich

- `gh issue list -R Ralle1976/opengrid --state open --json number,title` → **0 offene Issues** vor diesem Lauf.
- Es wurden **4 neue Issues** mit Label `qa-audit` angelegt:

| Issue | Befund |
| --- | --- |
| **#58** | CSV-Round-Trip: der Apostroph des Exports bleibt beim Import Teil des Wertes |
| **#59** | Die Import/Export-Wiki führt sechs bereits behobene Fehler als aktuelle Grenzen (Rückfall von #43) |
| **#60** | Der Zero-Leak-History-Scan liest unveröffentlichte lokale Refs — ein verwaister Branch blockiert jeden Push |
| **#61** | Der Export-Hinweis nennt jeden ausgelassenen Namen, während der Import-Hinweis auf fünf kürzt |

### Querverbindungen der Befunde

- **#59** ist die dokumentarische Spur von #43: Die "Known limits" entstanden aus dem Fix zu #43 (Commit `17c7db2`, die letzte Änderung der Seite). Die vier QA-Batches, die #19, #30, #31, #32, #33 und #34 behoben (`a884df3`, `b278381`, `0aa1367`, `36cd9ae`), kamen **danach** und aktualisierten die Seite nicht. Der Prosa-Teil liegt außerhalb der generierten `opengrid:*`-Blöcke, deshalb meldet `npm run docs:check-drift` "the app and its documentation say the same", während die Seite falsch ist.
- **#58** betrifft dieselbe Achse wie #34 und #33: Der Export wurde dort umgestellt, die Gegenseite (Import) nicht mitgezogen.
- **#60** betrifft zwei Gates gleichzeitig (Zero-Leak und DCO) und wird durch zwei lokale Branches aus benachbarten Audits ausgelöst, die nicht veröffentlicht wurden.

---

## Stufe 5 — Keine blinden Code-Patches

Im Audit-Lauf wurde **kein Produktivcode geändert**. Der Worktree enthält ausschließlich diesen QA-Nachweis. Jeder Befund ist als GitHub-Issue mit Ursache, Repro, Querverbindungen und Doku-Nachweis dokumentiert und damit für den separaten Auto-Fixer abgearbeitbar.

---

## Stufe 6 — QA-Nachweis & Hygiene

- **Platzhalter-Pfade:** Dieser Bericht nennt keine Platzhalterpfade, keine absoluten lokalen Pfade, keine Job-IDs und keine Branch-Namen interner Läufe; Commit- und PR-Nummern stehen an ihrer Stelle.
- **Zero-Leak-Gate (gelieferte Dateien):** `node scripts/zero-leak-guard.mjs --worktree` → **PASS** (Selbsttest inklusive).
- **Zero-Leak-Gate (veröffentlichte Historie):** Ein frischer Klon des veröffentlichten Repositories (nur `main`) besteht `--worktree --history` → **PASS**.
- **DCO-Gate (veröffentlichte Historie):** Ebenso **PASS** (24 Commits, 2 in der Baseline).

### Zwei vorbestehende Gate-Blocker (nicht durch diesen Audit verursacht)

Im gemeinsamen Arbeits-Repository dieses Knotens liegen zwei lokale Branches benachbarter Audits, die nie veröffentlicht wurden. Weil beide Gates die lokalen Branches mitschreiben, melden sie in dieser Clone:

- `--history` des Zero-Leak-Gates: ein Commit mit einer Mail-Domain, die die Regel `private-domain` trifft. Nachgewiesen ist, dass der Commit **nicht** veröffentlicht ist: der veröffentlichte Zwilling hat **denselben Baum** und eine leere Differenz, und der entfernte Branch existiert auf dem Remote nicht mehr. → **Issue #60**
- `--history` des DCO-Gates: ein Commit ohne `Signed-off-by`-Trailer auf demselben Muster (unveröffentlichter Branch einer benachbarten Auditspur). Derselbe Mechanismus, dieselbe Ursache.

Beide Blocker betreffen **nicht** die gelieferten Dateien und **nicht** die veröffentlichte Historie; beide sind in #60 beschrieben. Die lokalen Branches wurden bewusst **nicht** entfernt — sie gehören benachbarten Auditspuren, und das Löschen eines Refs ist keine Maßnahme, die ein Audit-Lauf eigenmächtig trifft.

---

## Artefakte

- Screenshots des Modul-Treibers: `artifacts/qa-io-desktop-*.png`, `artifacts/qa-io-phone-*.png`, `artifacts/qa-io-vp-*.png` (Viewport-Matrix)
- OmniParser-Rohdaten: `artifacts/qa-io-omniparser.json` (Boxes, OCR, Captions)
- Messwerte: `artifacts/qa-io-viewports.json` (DOM-Clipping-Matrix), `artifacts/qa-io-exported.csv`, `artifacts/qa-io-exported.xlsx`
- Screenshots des repo-eigenen Proofs: `artifacts/proof-*.png` (150 Dateien)
- QA-Bericht: `docs/qa/qa-audit-editor-core-io.md` (diese Datei)

(`artifacts/` ist gitignored; die Nachweise bleiben lokal, die Zusammenfassung ist Teil des Repos.)

---

## Abschluss

Der 5-Stufen Closed-Loop QA-Audit wurde vollständig durchgeführt. Jeder bestätigte Befund ist als GitHub-Issue dokumentiert: **#58** (CSV-Round-Trip), **#59** (Doku-Rückfall), **#60** (Release-Gate), **#61** (Hinweistext). Das geprüfte Ziel enthält **vier bestätigte Befunde**; der Produktcode selbst ist funktional sauber — der Round-Trip über XLSX und ODS verläuft verlustfrei, die Layouts sind auf allen geprüften Viewports sauber, und die Datenschutz-Gates halten.

Empfohlener nächster Schritt: Branch mergen (manuell, nicht über Auto-Merge, da `deploy.yml` auf `main` liegt).