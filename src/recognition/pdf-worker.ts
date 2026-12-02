/*
 * PDF.js's worker, started by us so the polyfills run first (imports are evaluated
 * in order, so pdf-polyfills is in place before the worker's own code).
 * SPDX-License-Identifier: GPL-2.0-only
 */
import './pdf-polyfills';
import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
