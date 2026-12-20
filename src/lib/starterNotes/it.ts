/** Italian texts of the starter notes (PRODUCT_DESIGN.md > Starter Content) */
import type { StarterNoteTexts } from '../templates'

export const it: StarterNoteTexts = {
  gettingStarted: `# Primi passi con Nodus

## Creare nodi
- **Doppio clic** sulla tela per creare un nodo
- Oppure usa [[Importare file]] per caricare contenuti esistenti

## Collegare nodi
- **Passa il puntatore** su un nodo e trascina da una maniglia a un altro nodo
- Usa \`[[wikilinks]]\` nel testo per collegare automaticamente
- Menu clic destro > "Collega a..."

## Navigare
- **Scorrere** per zoomare
- **Trascinare la tela** per spostarsi
- **Cmd/Ctrl + clic** su un nodo lo apre nell'editor a schermo intero
- **Cmd/Ctrl + F** per cercare

## Scopri di più
- [[Cosa sa fare Nodus]] elenca ogni funzione e dove trovarla
- [[Riferimento Typst Math]] per equazioni
- [[Importare file]] per importazione di massa`,

  importingFiles: `# Importare file

## Trascina e rilascia
- **File Markdown** (.md) diventano nodi direttamente
- **File BibTeX** (.bib) creano nodi di citazione
- **Ontologie** (.ttl, .rdf, .owl, .jsonld) creano nodi collegati
- **File PDF** diventano una nota con il loro testo

## Importa PDF
- Il testo viene estratto senza modello linguistico
- Con un modello linguistico configurato in Impostazioni > IA, il testo viene anche ripulito sotto i tuoi occhi
- Le evidenziazioni salvate nel PDF si possono importare come note

## Importa vault
Usa **Importa vault** nella barra degli strumenti per vault Obsidian o cartelle di file Markdown.

## Formati supportati
| Formato | Modello linguistico | Risultato |
|---------|---------------------|-----------|
| .md | No | Nodo nota con contenuto |
| .bib | No | Nodi di citazione |
| .ttl/.owl | No | Nodi ontologia |
| .pdf | Facoltativo, ripulisce il testo | Nota con testo estratto |

Vedi [[Primi passi con Nodus]] per la navigazione di base.`,

  mathReference: `# Riferimento Typst Math

Nodus supporta la sintassi Typst per equazioni.

| Simbolo | Sintassi |
|---------|----------|
| Freccia sopra lettera | $arrow(x)$ |
| Cappello sopra lettera | $hat(x)$ |
| Barra sopra lettera | $overline(x)$ |
| Pedice | $x_1$ o $x_(i+1)$ |
| Apice | $x^2$ o $x^(n+1)$ |
| Frazione | $a/b$ o $frac(a, b)$ |
| Radice quadrata | $sqrt(x)$ |
| Lettere greche | $alpha, beta, gamma$ |

Usa \`$...$\` per inline e \`$$...$$\` per blocchi.

Vedi anche: [[Primi passi con Nodus]]

Riferimento completo: [typst.app/docs/reference/math](https://typst.app/docs/reference/math/)`,

  mermaidDemo: `# Diagrammi Mermaid

Nodus supporta i diagrammi Mermaid per diagrammi di flusso, sequenze e altro.

## Diagramma di flusso

\`\`\`mermaid
graph TD
    A[Inizio] --> B{Decisione}
    B -->|Si| C[Azione 1]
    B -->|No| D[Azione 2]
    C --> E[Fine]
    D --> E
\`\`\`

## Diagramma di sequenza

\`\`\`mermaid
sequenceDiagram
    Utente->>App: Richiesta
    App->>Database: Query
    Database-->>App: Risultato
    App-->>Utente: Risposta
\`\`\`

Vedi [mermaid.js.org](https://mermaid.js.org/syntax/flowchart.html) per la sintassi completa.`,

  researchIdea: `# Ipotesi di Ricerca

Questo nodo dimostra un **nodo colorato** con un'idea di ricerca.

## Ipotesi

I grafi di conoscenza con interfacce visive migliorano la ritenzione delle informazioni rispetto alla presa di appunti lineare.

## Prossimi Passi

- Esaminare la letteratura esistente
- Progettare la metodologia sperimentale`,

  quickNote: `Una cattura rapida senza titolo formale.

Annota semplicemente i pensieri qui.`,

  counterpoint: `## Prospettiva Alternativa

Non tutti gli utenti beneficiano degli approcci visivi. Alcuni preferiscono:

- Documenti di testo lineari
- Schemi gerarchici
- Liste semplici

Questo dimostra il tipo di connessione **contradicts** (arancione).`,

  evidence: `## Dati di Supporto

Gli studi mostrano che la memoria spaziale aiuta il richiamo:

- Metodo dei loci (palazzo della memoria)
- Efficacia del mind mapping
- Preferenze degli apprendisti visivi

Questo nodo mostra il tipo di connessione **supports** (verde).`,
  projectKickoff: `---
date: 2026-01-12
---

Definire la domanda di ricerca e i criteri di successo.

Il team verifica se i grafi visivi migliorano il ricordo. #demo #pianificazione`,
  experimentRun: `---
date: 2026-02-03
date_end: 2026-02-14
---

Studio di due settimane con 24 partecipanti usando il [[Kit Sensori A]].

Sessioni giornaliere registrate alla [[Stazione di Campo Nord]]. #demo`,
  keyFindings: `---
date: 2026-03-02
---

Il ricordo e migliorato del 23% nella condizione grafo.

Coerente con Doe et al. 2024. #demo #risultati`,
  demoCitation: `---
date: 2024-11-05
---

Doe, J., Roe, R. (2024). Visual knowledge graphs and recall. Journal of Note-Taking, 12(3).

DOI: 10.1000/demo.2024.001`,
  demoComment: `Il campione e abbastanza grande per generalizzare? #demo`,
  demoCharacter: `Ricercatrice principale dello studio dimostrativo. Lavora alla [[Stazione di Campo Nord]].`,
  demoLocation: `Sito di ricerca remoto che ospita le sessioni dello studio.`,
  demoTerm: `Una rete di nodi e archi che rappresenta la conoscenza come concetti collegati.`,
  demoItem: `Hardware portatile di eye-tracking usato durante la [[Fase Sperimentale]].`,
}
