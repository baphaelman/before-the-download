# JBIG2 image support

This is the JBIG2 part of Mozilla PDF.js 4.10.38, used under the included [Apache 2.0 license](LICENSE). It includes the shared utilities preceding the image codec. The rest of the document viewer, font support, worker and PDF parser are omitted. Dynamic-code feature detection is disabled. The public viewer passes only known, fingerprint-checked mask data. The separate JPEG 2000 package uses its [own Apache 2.0 notice](../JPEG2000-LICENSE).

After installing the locked dependencies, run `node tools/check-jbig2.mjs` from the repository root to compare the included decoder with the adapted upstream file.
