# Credits and distribution

Our source code, the Star Catch and Paper Pennants examples, original web illustrations and new performance are available under the [MIT license](LICENSE). The [archive](archive/README.md) contains separately credited historical material under its own terms. External links identify sources. Their inclusion makes no representation of permission to reproduce those sources.

- [cpu6502](https://github.com/whscullin/cpu6502/tree/dca469ab95e38a3fa1a63e95be2f65aa155dc86d), Will Scullin and contributors. [MIT notice](vendor/cpu6502/LICENSE). Star Catch and the Apple II disk player use the processor core.
- [Apple2js](https://github.com/whscullin/apple2js/tree/ee0aed25f73c69d0245e86a2a5fccb3324c3056c), Will Scullin and contributors. [MIT notice](vendor/cpu6502/LICENSE). The [virtual drive](src/machine/drive.js) adapts the 16-sector encoding and nibble-drive behavior. No firmware, character ROM or DOS sectors are distributed in the project. The [system loader](src/machine/archive.ts) requests specific historical files on demand.
- [stripgen](https://github.com/Lumenman/stripgen/tree/82f6c8cb73b0323533e7895a44db64df827d5d45), Lumenman. [MIT notice](reader/paperreader/vendor/LICENSE). See the [adapter notes](reader/paperreader/vendor/README.md).
- [Bach recording provenance and production](music/README.md). The underlying composition is in the public domain. Our recording was generated from the score.
- The page embeds Latin subsets of Fraunces, DM Sans, Barlow Condensed and IBM Plex Mono from Fontsource. The original font notices and OFL texts are in [font licenses](assets/FONT-LICENSES.txt) and the site's credits.
- Runtime inputs for the original paper reader experiments included scans and historical software. The published source tree does not contain those magazine scans, the Apple II disk collection or the historical Macintosh music files. Users who open personal files in the browser retain their copies locally.

The scan viewer uses a [modified subset of Mozilla PDF.js 4.10.38](vendor/jbig2/README.md), copyright Mozilla Foundation, and [jpeg2000 1.1.3](https://github.com/runk/jpeg2000), derived from Mozilla code. Both carry Apache 2.0 notices. See [JBIG2 license](vendor/jbig2/LICENSE) and [JPEG 2000 license](vendor/JPEG2000-LICENSE). Cleaned and enlarged views are produced in the visitor's browser. The reconstruction drawings for the three archival files follow the same terms as the [archived files](archive/README.md).

## Display material

The museum's MIT license covers its own code. Historical images, sound excerpts and program output are separately credited display material. The museum makes no claim of ownership or blanket permission to redistribute them.

- The small page images in [objects](assets/objects) come from the editions credited in the [catalog](catalog/editions), the Apple II mirror, Internet Archive and [Brutal Deluxe](https://www.brutaldeluxe.fr/projects/cassettes/apple/). The program screens and printouts come from sample runs. Shared links use the same images.
- BBC1 Ceefax, 28 December 1985. [Pages restored by T&CsApply](https://github.com/teletext-restoration/teletext-restoration/tree/master/1985/1985-12-28/BBC1/restored). The 43-second screen recording shows **Bubbles** by Ian Trill and Peter Vince running in [jsbeeb](https://github.com/mattgodbolt/jsbeeb). No BBC ROM or broadcast recording is included.
- NOS Hobbyscoop, *The Best of Basicode 5* (1988). [Cover and CD](https://ub.fnwi.uva.nl/computermuseum/hobbyscoop.html) from the University of Amsterdam Computer Museum. The [transfer](https://ub.fnwi.uva.nl/computermuseum/hsdata.html) supplied seven seconds from track 05. The lead-in tones were shortened and data levels reduced.
- Leo Janssen’s *Hoofdrekenen* and Frans Verberkt’s *Bingo 75* come from [Rob Hagemans’s archive](https://github.com/robhagemans/basicode/tree/master/Best_of_Basicode_5) on request. His [BASICODE interpreter](https://github.com/robhagemans/basicode-interpreter) is adapted here with storage disabled, an in-memory printer, reduced volume and a limit on work per event loop turn. [MIT notice](vendor/basicode/LICENSE).
- Brother Series D, pattern 19D. [Knitted sample and punch card](https://mkmanuals.com/downloadable/download/sample/sample_id/836/) from pages 9 and 32.

For credits, corrections or removal requests please write to [the curator](mailto:hello@beforethedownload.org).
