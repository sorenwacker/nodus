/** Spanish texts of the starter notes (PRODUCT_DESIGN.md > Starter Content) */
import type { StarterNoteTexts } from '../templates'

export const es: StarterNoteTexts = {
  gettingStarted: `# Primeros pasos con Nodus

## Crear nodos
- **Doble clic** en el lienzo para crear un nodo
- O usa [[Importar archivos]] para cargar contenido existente

## Conectar nodos
- **Pasa el puntero** sobre un nodo y arrastra desde un asa hasta otro nodo
- Usa \`[[wikilinks]]\` en el texto para enlazar automáticamente
- Menú clic derecho > "Enlazar a..."

## Navegar
- **Desplazar** para hacer zoom
- **Arrastrar lienzo** para moverse
- **Cmd/Ctrl + clic** en un nodo lo abre en el editor a pantalla completa
- **Cmd/Ctrl + F** para buscar

## Más información
- [[Lo que Nodus puede hacer]] lista cada función y dónde encontrarla
- [[Referencia Typst Math]] para ecuaciones
- [[Importar archivos]] para importación masiva`,

  importingFiles: `# Importar archivos

## Arrastrar y soltar
- **Archivos Markdown** (.md) se convierten en nodos directamente
- **Archivos BibTeX** (.bib) crean nodos de citas
- **Ontologías** (.ttl, .rdf, .owl, .jsonld) crean nodos enlazados
- **Archivos PDF** se convierten en una nota con su texto

## Importar PDF
- El texto se extrae sin modelo de lenguaje
- Con un modelo de lenguaje configurado en Configuración > IA, el texto además se limpia mientras miras
- Los resaltados guardados en el PDF se pueden importar como notas

## Importar vault
Usa **Importar vault** en la barra de herramientas para vaults de Obsidian o carpetas de archivos Markdown.

## Formatos soportados
| Formato | Modelo de lenguaje | Resultado |
|---------|--------------------|-----------|
| .md | No | Nodo nota con contenido |
| .bib | No | Nodos de citas |
| .ttl/.owl | No | Nodos de ontología |
| .pdf | Opcional, limpia el texto | Nota con texto extraído |

Ver [[Primeros pasos con Nodus]] para navegación básica.`,

  mathReference: `# Referencia Typst Math

Nodus soporta sintaxis Typst para ecuaciones.

| Simbolo | Sintaxis |
|---------|----------|
| Flecha sobre letra | $arrow(x)$ |
| Sombrero sobre letra | $hat(x)$ |
| Barra sobre letra | $overline(x)$ |
| Subindice | $x_1$ o $x_(i+1)$ |
| Superindice | $x^2$ o $x^(n+1)$ |
| Fraccion | $a/b$ o $frac(a, b)$ |
| Raiz cuadrada | $sqrt(x)$ |
| Letras griegas | $alpha, beta, gamma$ |

Usa \`$...$\` para inline y \`$$...$$\` para bloques.

Ver tambien: [[Primeros pasos con Nodus]]

Referencia completa: [typst.app/docs/reference/math](https://typst.app/docs/reference/math/)`,

  mermaidDemo: `# Diagramas Mermaid

Nodus soporta diagramas Mermaid para diagramas de flujo, secuencias y mas.

## Diagrama de flujo

\`\`\`mermaid
graph TD
    A[Inicio] --> B{Decision}
    B -->|Si| C[Accion 1]
    B -->|No| D[Accion 2]
    C --> E[Fin]
    D --> E
\`\`\`

## Diagrama de secuencia

\`\`\`mermaid
sequenceDiagram
    Usuario->>App: Solicitud
    App->>Base: Consulta
    Base-->>App: Resultado
    App-->>Usuario: Respuesta
\`\`\`

Ver [mermaid.js.org](https://mermaid.js.org/syntax/flowchart.html) para sintaxis completa.`,

  researchIdea: `# Hipotesis de Investigacion

Este nodo demuestra un **nodo coloreado** con una idea de investigacion.

## Hipotesis

Los grafos de conocimiento con interfaces visuales mejoran la retencion de informacion comparada con la toma de notas lineal.

## Proximos Pasos

- Revisar literatura existente
- Disenar metodologia experimental`,

  quickNote: `Una captura rapida sin titulo formal.

Simplemente anota pensamientos aqui.`,

  counterpoint: `## Perspectiva Alternativa

No todos los usuarios se benefician de enfoques visuales. Algunos prefieren:

- Documentos de texto lineales
- Esquemas jerarquicos
- Listas simples

Esto demuestra el tipo de conexion **contradicts** (naranja).`,

  evidence: `## Datos de Apoyo

Estudios muestran que la memoria espacial ayuda al recuerdo:

- Metodo de loci (palacio de la memoria)
- Efectividad del mapeo mental
- Preferencias de aprendices visuales

Este nodo muestra el tipo de conexion **supports** (verde).`,
  projectKickoff: `---
date: 2026-01-12
---

Definir la pregunta de investigacion y los criterios de exito.

El equipo prueba si los grafos visuales mejoran el recuerdo. #demo #planificacion`,
  experimentRun: `---
date: 2026-02-03
date_end: 2026-02-14
---

Estudio de dos semanas con 24 participantes usando el [[Kit de Sensores A]].

Sesiones diarias registradas en la [[Estacion de Campo Norte]]. #demo`,
  keyFindings: `---
date: 2026-03-02
---

El recuerdo mejoro un 23% en la condicion de grafo.

Coincide con Doe et al. 2024. #demo #resultados`,
  demoCitation: `---
date: 2024-11-05
---

Doe, J., Roe, R. (2024). Visual knowledge graphs and recall. Journal of Note-Taking, 12(3).

DOI: 10.1000/demo.2024.001`,
  demoComment: `Es la muestra lo bastante grande para generalizar? #demo`,
  demoCharacter: `Investigadora principal del estudio de demostracion. Trabaja en la [[Estacion de Campo Norte]].`,
  demoLocation: `Sitio de investigacion remoto que acoge las sesiones del estudio.`,
  demoTerm: `Una red de nodos y aristas que representa el conocimiento como conceptos enlazados.`,
  demoItem: `Hardware portatil de seguimiento ocular usado durante la [[Fase de Experimento]].`,
}
