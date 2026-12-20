/** German texts of the starter notes (PRODUCT_DESIGN.md > Starter Content) */
import type { StarterNoteTexts } from '../templates'

export const de: StarterNoteTexts = {
  gettingStarted: `# Erste Schritte mit Nodus

## Knoten erstellen
- **Doppelklick** auf die Leinwand, um einen Knoten zu erstellen
- Oder verwende [[Dateien importieren]], um vorhandene Inhalte zu laden

## Knoten verbinden
- **Mit der Maus** über einen Knoten fahren und von einem Anfasser zu einem anderen Knoten ziehen
- Verwende \`[[Wikilinks]]\` im Text, um Knoten automatisch zu verlinken
- Rechtsklick-Menü > "Verknüpfen mit ..."

## Navigieren
- **Scrollen** zum Zoomen
- **Leinwand ziehen** zum Schwenken
- **Cmd/Strg + Klick** auf einen Knoten öffnet ihn im Vollbild-Editor
- **Cmd/Strg + F** zum Suchen

## Mehr erfahren
- [[Was Nodus kann]] listet jede Funktion und wo sie zu finden ist
- [[Typst Mathe-Referenz]] für Formeln
- [[Dateien importieren]] für Massenimport`,

  importingFiles: `# Dateien importieren

## Drag and Drop
- **Markdown-Dateien** (.md) werden direkt zu Knoten
- **BibTeX-Dateien** (.bib) erstellen Zitationsknoten
- **Ontologien** (.ttl, .rdf, .owl, .jsonld) erstellen verknüpfte Knoten
- **PDF-Dateien** werden zu einer Notiz mit ihrem Text

## PDF-Import
- Der Text wird ohne Sprachmodell extrahiert
- Mit einem Sprachmodell, eingerichtet unter Einstellungen > KI, wird der Text zusätzlich vor Ihren Augen bereinigt
- In der PDF-Datei gespeicherte Markierungen lassen sich als Notizen importieren

## Vault importieren
Verwende **Vault importieren** in der Werkzeugleiste für Obsidian-Vaults oder Ordner mit Markdown-Dateien.

## Unterstützte Formate
| Format | Sprachmodell | Ergebnis |
|--------|--------------|----------|
| .md | Nein | Notizknoten mit Inhalt |
| .bib | Nein | Zitationsknoten |
| .ttl/.owl | Nein | Ontologie-Knoten |
| .pdf | Optional, bereinigt den Text | Notiz mit extrahiertem Text |

Siehe [[Erste Schritte mit Nodus]] für grundlegende Navigation.`,

  mathReference: `# Typst Mathe-Referenz

Nodus unterstutzt Typst-Mathe-Syntax fur Formeln.

| Symbol | Syntax |
|--------|--------|
| Pfeil uber Buchstabe | $arrow(x)$ |
| Dach uber Buchstabe | $hat(x)$ |
| Strich uber Buchstabe | $overline(x)$ |
| Tiefgestellt | $x_1$ oder $x_(i+1)$ |
| Hochgestellt | $x^2$ oder $x^(n+1)$ |
| Bruch | $a/b$ oder $frac(a, b)$ |
| Quadratwurzel | $sqrt(x)$ |
| Griechische Buchstaben | $alpha, beta, gamma$ |

Verwende \`$...$\` fur Inline- und \`$$...$$\` fur Block-Formeln.

Siehe auch: [[Erste Schritte mit Nodus]]

Vollstandige Referenz: [typst.app/docs/reference/math](https://typst.app/docs/reference/math/)`,

  mermaidDemo: `# Mermaid-Diagramme

Nodus unterstutzt Mermaid-Diagramme fur Flussdiagramme, Sequenzen und mehr.

## Flussdiagramm

\`\`\`mermaid
graph TD
    A[Start] --> B{Entscheidung}
    B -->|Ja| C[Aktion 1]
    B -->|Nein| D[Aktion 2]
    C --> E[Ende]
    D --> E
\`\`\`

## Sequenzdiagramm

\`\`\`mermaid
sequenceDiagram
    Benutzer->>App: Anfrage
    App->>Datenbank: Abfrage
    Datenbank-->>App: Ergebnis
    App-->>Benutzer: Antwort
\`\`\`

Siehe [mermaid.js.org](https://mermaid.js.org/syntax/flowchart.html) fur vollstandige Syntax.`,

  researchIdea: `# Forschungshypothese

Dieser Knoten zeigt einen **farbigen Knoten** mit einer Forschungsidee.

## Hypothese

Wissensgraphen mit visuellen Interfaces verbessern die Informationsspeicherung im Vergleich zu linearem Notieren.

## Nachste Schritte

- Bestehende Literatur prufen
- Experimentmethodik entwerfen`,

  quickNote: `Eine schnelle Notiz ohne formellen Titel.

Hier einfach Gedanken notieren.`,

  counterpoint: `## Alternative Perspektive

Nicht alle Benutzer profitieren von visuellen Ansatzen. Manche bevorzugen:

- Lineare Textdokumente
- Hierarchische Gliederungen
- Einfache Listen

Dies zeigt den **contradicts** Kantentyp (orange).`,

  evidence: `## Unterstutzende Daten

Studien zeigen, dass raumliches Gedachtnis die Erinnerung unterstutzt:

- Loci-Methode (Gedachtnispalast)
- Effektivitat von Mind-Mapping
- Praferenzen visueller Lerner

Dieser Knoten zeigt den **supports** Kantentyp (grun).`,
  projectKickoff: `---
date: 2026-01-12
---

Forschungsfrage und Erfolgskriterien festlegen.

Das Team testet, ob visuelle Graphen das Erinnern verbessern. #demo #planung`,
  experimentRun: `---
date: 2026-02-03
date_end: 2026-02-14
---

Zweiwoechige Studie mit 24 Teilnehmenden mit [[Sensorkit A]].

Taegliche Sitzungen an der [[Feldstation Nord]]. #demo`,
  keyFindings: `---
date: 2026-03-02
---

Das Erinnern verbesserte sich in der Graph-Bedingung um 23%.

Deckt sich mit Doe et al. 2024. #demo #ergebnisse`,
  demoCitation: `---
date: 2024-11-05
---

Doe, J., Roe, R. (2024). Visual knowledge graphs and recall. Journal of Note-Taking, 12(3).

DOI: 10.1000/demo.2024.001`,
  demoComment: `Ist die Stichprobe gross genug fuer Verallgemeinerungen? #demo`,
  demoCharacter: `Leitet die Demo-Studie. Arbeitet an der [[Feldstation Nord]].`,
  demoLocation: `Abgelegener Forschungsstandort fuer die Studiensitzungen.`,
  demoTerm: `Ein Netz aus Knoten und Kanten, das Wissen als verknuepfte Konzepte darstellt.`,
  demoItem: `Tragbare Eye-Tracking-Hardware fuer den [[Experimentlauf]].`,
}
