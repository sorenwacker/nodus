/** French texts of the starter notes (PRODUCT_DESIGN.md > Starter Content) */
import type { StarterNoteTexts } from '../templates'

export const fr: StarterNoteTexts = {
  gettingStarted: `# Premiers pas avec Nodus

## Créer des nœuds
- **Double-clic** sur le canevas pour créer un nœud
- Ou utilisez [[Importer des fichiers]] pour charger du contenu existant

## Connecter des nœuds
- **Survolez** un nœud et faites glisser une poignée vers un autre nœud
- Utilisez \`[[wikilinks]]\` dans le texte pour lier automatiquement
- Menu clic droit > "Lier à..."

## Naviguer
- **Défiler** pour zoomer
- **Glisser le canevas** pour se déplacer
- **Cmd/Ctrl + clic** sur un nœud l'ouvre dans l'éditeur plein écran
- **Cmd/Ctrl + F** pour rechercher

## En savoir plus
- [[Ce que Nodus sait faire]] liste chaque fonction et où la trouver
- [[Reference Typst Math]] pour les équations
- [[Importer des fichiers]] pour l'import en masse`,

  importingFiles: `# Importer des fichiers

## Glisser-déposer
- **Fichiers Markdown** (.md) deviennent des nœuds directement
- **Fichiers BibTeX** (.bib) créent des nœuds de citation
- **Ontologies** (.ttl, .rdf, .owl, .jsonld) créent des nœuds liés
- **Fichiers PDF** deviennent une note contenant leur texte

## Import PDF
- Le texte est extrait sans modèle de langage
- Avec un modèle de langage configuré dans Paramètres > IA, le texte est aussi nettoyé sous vos yeux
- Les surlignages enregistrés dans le PDF peuvent être importés comme notes

## Importer un vault
Utilisez **Importer un vault** dans la barre d'outils pour les vaults Obsidian ou les dossiers de fichiers Markdown.

## Formats supportés
| Format | Modèle de langage | Résultat |
|--------|-------------------|----------|
| .md | Non | Nœud note avec contenu |
| .bib | Non | Nœuds de citation |
| .ttl/.owl | Non | Nœuds d'ontologie |
| .pdf | Facultatif, nettoie le texte | Note avec texte extrait |

Voir [[Premiers pas avec Nodus]] pour la navigation de base.`,

  mathReference: `# Reference Typst Math

Nodus supporte la syntaxe Typst pour les equations.

| Symbole | Syntaxe |
|---------|---------|
| Fleche sur lettre | $arrow(x)$ |
| Chapeau sur lettre | $hat(x)$ |
| Barre sur lettre | $overline(x)$ |
| Indice | $x_1$ ou $x_(i+1)$ |
| Exposant | $x^2$ ou $x^(n+1)$ |
| Fraction | $a/b$ ou $frac(a, b)$ |
| Racine carree | $sqrt(x)$ |
| Lettres grecques | $alpha, beta, gamma$ |

Utilisez \`$...$\` pour inline et \`$$...$$\` pour les blocs.

Voir aussi: [[Premiers pas avec Nodus]]

Reference complete: [typst.app/docs/reference/math](https://typst.app/docs/reference/math/)`,

  mermaidDemo: `# Diagrammes Mermaid

Nodus supporte les diagrammes Mermaid pour les organigrammes, sequences et plus.

## Organigramme

\`\`\`mermaid
graph TD
    A[Debut] --> B{Decision}
    B -->|Oui| C[Action 1]
    B -->|Non| D[Action 2]
    C --> E[Fin]
    D --> E
\`\`\`

## Diagramme de sequence

\`\`\`mermaid
sequenceDiagram
    Utilisateur->>App: Requete
    App->>Base: Requete
    Base-->>App: Resultat
    App-->>Utilisateur: Reponse
\`\`\`

Voir [mermaid.js.org](https://mermaid.js.org/syntax/flowchart.html) pour la syntaxe complete.`,

  researchIdea: `# Hypothese de Recherche

Ce noeud demontre un **noeud colore** avec une idee de recherche.

## Hypothese

Les graphes de connaissances avec interfaces visuelles ameliorent la retention d'information comparee a la prise de notes lineaire.

## Prochaines Etapes

- Examiner la litterature existante
- Concevoir la methodologie experimentale`,

  quickNote: `Une capture rapide sans titre formel.

Notez simplement vos pensees ici.`,

  counterpoint: `## Perspective Alternative

Tous les utilisateurs ne beneficient pas des approches visuelles. Certains preferent:

- Documents textuels lineaires
- Plans hierarchiques
- Listes simples

Ceci demontre le type de connexion **contradicts** (orange).`,

  evidence: `## Donnees de Support

Les etudes montrent que la memoire spatiale aide la memorisation:

- Methode des loci (palais de la memoire)
- Efficacite du mind mapping
- Preferences des apprenants visuels

Ce noeud montre le type de connexion **supports** (vert).`,
  projectKickoff: `---
date: 2026-01-12
---

Definir la question de recherche et les criteres de reussite.

L'equipe teste si les graphes visuels ameliorent la memorisation. #demo #planification`,
  experimentRun: `---
date: 2026-02-03
date_end: 2026-02-14
---

Etude de deux semaines avec 24 participants utilisant le [[Kit de Capteurs A]].

Sessions quotidiennes enregistrees a la [[Station de Terrain Nord]]. #demo`,
  keyFindings: `---
date: 2026-03-02
---

La memorisation s'est amelioree de 23% dans la condition graphe.

Coherent avec Doe et al. 2024. #demo #resultats`,
  demoCitation: `---
date: 2024-11-05
---

Doe, J., Roe, R. (2024). Visual knowledge graphs and recall. Journal of Note-Taking, 12(3).

DOI: 10.1000/demo.2024.001`,
  demoComment: `L'echantillon est-il assez grand pour generaliser ? #demo`,
  demoCharacter: `Chercheuse principale de l'etude de demonstration. Basee a la [[Station de Terrain Nord]].`,
  demoLocation: `Site de recherche isole accueillant les sessions de l'etude.`,
  demoTerm: `Un reseau de noeuds et d'aretes representant le savoir sous forme de concepts relies.`,
  demoItem: `Materiel portable de suivi oculaire utilise pendant la [[Phase de Test]].`,
}
