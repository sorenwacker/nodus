/** English texts of the starter notes (PRODUCT_DESIGN.md > Starter Content) */
import type { StarterNoteTexts } from '../templates'

export const en: StarterNoteTexts = {
  gettingStarted: `# Getting Started with Nodus

## Create Nodes
- **Double-click** on canvas to create a node
- Or use [[Importing Files]] to bring in existing content

## Connect Nodes
- **Hover** over a node and drag from a handle to another node
- Use \`[[wikilinks]]\` in text to auto-link nodes
- Right-click menu > "Link to..."

## Navigate
- **Scroll** to zoom in/out
- **Drag canvas** to pan
- **Cmd/Ctrl + click** a node to open it in the fullscreen editor
- **Cmd/Ctrl + F** to search

## Learn More
- [[What Nodus can do]] lists every feature and where to find it
- [[Typst Math Reference]] for equations
- [[Importing Files]] for bulk import`,

  importingFiles: `# Importing Files

## Drag and Drop
- **Markdown files** (.md) become nodes directly
- **BibTeX files** (.bib) create citation nodes
- **Ontologies** (.ttl, .rdf, .owl, .jsonld) create linked nodes
- **PDF files** become a note holding their text

## PDF Import
- The text is extracted without a language model
- With a language model set up in Settings > AI, the text is also tidied while you watch
- Highlights stored in the PDF can be imported as notes

## Import Vault
Use **Import Vault** in the toolbar to import an Obsidian vault or a folder of Markdown files.

## Supported Formats
| Format | Language model | Result |
|--------|----------------|--------|
| .md | No | Note node with content |
| .bib | No | Citation nodes |
| .ttl/.owl | No | Ontology nodes |
| .pdf | Optional, tidies the text | Note with extracted text |

See [[Getting Started]] for basic navigation.`,

  mathReference: `# Typst Math Reference

Nodus supports Typst math syntax for equations.

| Symbol | Syntax |
|--------|--------|
| Arrow over letter | $arrow(x)$ |
| Hat over letter | $hat(x)$ |
| Bar over letter | $overline(x)$ |
| Subscript | $x_1$ or $x_(i+1)$ |
| Superscript | $x^2$ or $x^(n+1)$ |
| Fraction | $a/b$ or $frac(a, b)$ |
| Square root | $sqrt(x)$ |
| Greek letters | $alpha, beta, gamma$ |

Use \`$...$\` for inline and \`$$...$$\` for display math.

See also: [[Getting Started]]

Full reference: [typst.app/docs/reference/math](https://typst.app/docs/reference/math/)`,

  mermaidDemo: `# Mermaid Diagrams

Nodus supports Mermaid diagrams for flowcharts, sequences, and more.

## Flowchart

\`\`\`mermaid
graph TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
    C --> E[End]
    D --> E
\`\`\`

## Sequence Diagram

\`\`\`mermaid
sequenceDiagram
    User->>App: Request
    App->>Database: Query
    Database-->>App: Result
    App-->>User: Response
\`\`\`

## Class Diagram

\`\`\`mermaid
classDiagram
    Node <|-- NoteNode
    Node <|-- CitationNode
    Node : +id
    Node : +title
    NoteNode : +content
    CitationNode : +authors
\`\`\`

See [mermaid.js.org](https://mermaid.js.org/syntax/flowchart.html) for full syntax.`,

  researchIdea: `# Research Hypothesis

This node demonstrates a **colored node** with a research idea.

## Hypothesis

Knowledge graphs with visual interfaces improve information retention compared to linear note-taking.

## Next Steps

- Review existing literature
- Design experiment methodology`,

  quickNote: `A quick capture without a formal title.

Just jot down thoughts here.`,

  counterpoint: `## Alternative Perspective

Not all users benefit from visual approaches. Some prefer:

- Linear text documents
- Hierarchical outlines
- Simple lists

This demonstrates **contradicts** edge type (orange).`,

  evidence: `## Supporting Data

Studies show spatial memory aids recall:

- Method of loci (memory palace)
- Mind mapping effectiveness
- Visual learner preferences

This node shows the **supports** edge type (green).`,
  projectKickoff: `---
date: 2026-01-12
---

Define the research question and success criteria.

The team agrees to test whether visual graphs improve recall. #demo #planning`,
  experimentRun: `---
date: 2026-02-03
date_end: 2026-02-14
---

Two-week study with 24 participants using [[Sensor Kit A]].

Daily sessions recorded at [[Field Station North]]. #demo`,
  keyFindings: `---
date: 2026-03-02
---

Recall improved by 23% in the graph condition.

Consistent with Doe et al. 2024. #demo #results`,
  demoCitation: `---
date: 2024-11-05
---

Doe, J., Roe, R. (2024). Visual knowledge graphs and recall. Journal of Note-Taking, 12(3).

DOI: 10.1000/demo.2024.001`,
  demoComment: `Is the sample size large enough to generalize? #demo`,
  demoCharacter: `Principal investigator of the demo study. Based at [[Field Station North]].`,
  demoLocation: `Remote research site hosting the study sessions.`,
  demoTerm: `A network of nodes and edges that represents knowledge as linked concepts.`,
  demoItem: `Portable eye-tracking hardware used during [[Experiment Run]].`,
}
