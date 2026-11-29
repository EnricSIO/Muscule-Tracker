'use strict';
// Charge les scripts "navigateur" (variables globales) dans un contexte isolé pour les tester avec Node.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function load(files) {
  let n = 0;
  const ctx = vm.createContext({ console, Math, Date, JSON, Number, Object, Array, Set, Map, String, RegExp,
    uid: () => `id${++n}` });
  const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n;\n');
  // Les const/let de premier niveau ne deviennent pas des propriétés du contexte : on les exporte explicitement.
  const names = [...src.matchAll(/^(?:const|let|function)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  vm.runInContext(`${src}\n;globalThis.__x = { ${[...new Set(names)].join(', ')} };`, ctx);
  return ctx.__x;
}

module.exports = { load };
