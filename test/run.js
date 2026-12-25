/*
 * Runs every test of this folder, a few at the same time: npm test, or node test/run.js schedule i18n for only those.
 * A test is a file named <name>.test.js that ends with an error when something is wrong.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const only = process.argv.slice(2);
const todo = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && (!only.length || only.includes(f.replace('.test.js', ''))));
if (!todo.length) { console.error('no such test'); process.exit(1); }
const failed = [];

function next() {
  const f = todo.shift();
  if (!f) return Promise.resolve();
  return new Promise((done) => {
    execFile(process.execPath, [path.join(__dirname, f)], { maxBuffer: 1 << 26 }, (error, out, err) => {
      process.stdout.write(error ? `FAILED ${f}\n${out}${err}` : out);
      if (error) failed.push(f);
      done();
    });
  }).then(next);
}

Promise.all(Array.from({ length: Math.max(2, Math.min(8, os.cpus().length)) }, next)).then(() => {
  console.log(failed.length ? `\nFailed: ${failed.join(', ')}` : '\nEvery test passed');
  process.exitCode = failed.length ? 1 : 0;
});
