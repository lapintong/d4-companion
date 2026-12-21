/*
 * Text recognition for screenshots (main process only), using tesseract.js with the English and
 * French models shipped in /tessdata, so it works offline. The worker starts on first use and
 * stops after a few idle minutes to give its memory back.
 */
const path = require('path');
const fs = require('fs');

const IDLE_MS = 3 * 60 * 1000;
let workerPromise = null;
let idleTimer = null;

const TIMEOUT_MS = 60 * 1000;
// Electron lets worker threads read inside app.asar, so the models and the worker script stay packed.
const LANG_DIR = path.join(__dirname, '..', 'tessdata');

function getWorker(cacheDir) {
  if (!workerPromise) {
    const { createWorker } = require('tesseract.js');
    fs.mkdirSync(cacheDir, { recursive: true });
    workerPromise = createWorker(['eng', 'fra'], 1, {
      langPath: LANG_DIR,
      cachePath: cacheDir,
      gzip: true,
      // without a handler, tesseract.js throws worker errors as uncaught exceptions
      errorHandler: (e) => console.error('OCR worker error', e),
    }).catch((e) => { workerPromise = null; throw e; });
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stop, IDLE_MS);
  return workerPromise;
}

async function stop() {
  clearTimeout(idleTimer);
  const p = workerPromise;
  workerPromise = null;
  if (p) { try { (await p).terminate(); } catch { /* already gone */ } }
}

// image: PNG/JPEG Buffer. Returns [{ text, bbox: {x0,y0,x1,y1}, confidence, words }] for every text line.
async function readLines(image, cacheDir, psm = '6') {
  let timer;
  const timeout = new Promise((_r, reject) => { timer = setTimeout(() => reject(new Error('OCR timed out')), TIMEOUT_MS); });
  try {
    return await Promise.race([recognize(image, cacheDir, psm), timeout]);
  } catch (e) {
    stop(); // start a fresh worker next time
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// psm: Tesseract page layout, '6' = one block of text, '11' = sparse text anywhere (game screens).
async function recognize(image, cacheDir, psm) {
  const worker = await getWorker(cacheDir);
  await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: psm });
  const { data } = await worker.recognize(image, {}, { blocks: true, text: false });
  const lines = [];
  for (const b of data.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        const text = (l.text || '').trim();
        const words = (l.words || []).map((w) => ({ text: w.text, bbox: w.bbox, confidence: w.confidence }));
        if (text) lines.push({ text, bbox: l.bbox, confidence: l.confidence, words });
      }
    }
  }
  return lines;
}

// Reads one short value (e.g. a countdown) from a small, zoomed-in image, with only `chars` allowed.
async function readValue(image, cacheDir, chars, psm = '6') {
  const worker = await getWorker(cacheDir);
  await worker.setParameters({ tessedit_char_whitelist: chars, tessedit_pageseg_mode: psm });
  const { data } = await withTimeout(worker.recognize(image));
  return { text: (data.text || '').trim(), confidence: data.confidence };
}

async function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_r, reject) => { timer = setTimeout(() => reject(new Error('OCR timed out')), TIMEOUT_MS); });
  try {
    return await Promise.race([promise, timeout]);
  } catch (e) {
    stop();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { readLines, readValue, stop };
