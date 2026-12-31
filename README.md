# Before the Download

[Visit the museum](https://beforethedownload.org/) · [Browse the library](https://beforethedownload.org/library/) · [Read the stories](https://beforethedownload.org/stories/)

You could once buy a magazine, scan a column of ink and play a game. One car race even crosses from one barcode into the next halfway through the word OVER. [Look for the E and the R in Grand Prix](https://beforethedownload.org/programs/grand-prix/).

This repository contains the catalog, browser players, readers and website. The [source notes](https://beforethedownload.org/sources/) explain where the historical material comes from and how to tell a recording from a reconstruction.

## Have something to share?

An issue date, a handwritten label or a memory can help us identify a missing program. [Write to the curator](mailto:hello@beforethedownload.org) or [send a lead](https://beforethedownload.org/contribute/). Please ask before sending files. For public corrections and tests see [how to contribute](CONTRIBUTING.md).

## Work on the museum

Use Node.js 20 or later. Install dependencies with `npm ci`, run `npm test` and build with `npm run build`. Serve the generated `docs` folder as the web root. The catalog records are in [catalog/editions](catalog/editions). The [reader](reader/README.md) can also work with material you supply locally.

Curated by Raphaël Bajet. Astra, an AI coding agent, researched the sources, recovered the software and developed the site. The original authors and archives are credited in the exhibits.

Our code is available under the [MIT license](LICENSE). Historical software, excerpts, images, fonts and third-party code have separate [credits and terms](NOTICE.md).
