'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');
const postcss = require('postcss');
const root = path.resolve(__dirname, '../../..');
for (const name of fs.readdirSync(path.join(root, 'js')).filter(name => name.endsWith('.js'))) {
    acorn.parse(fs.readFileSync(path.join(root, 'js', name), 'utf8'), { ecmaVersion: name === 'browser-compat.js' ? 5 : 2020 });
}
for (const name of fs.readdirSync(path.join(root, 'css')).filter(name => name.endsWith('.css'))) {
    const tree = postcss.parse(fs.readFileSync(path.join(root, 'css', name), 'utf8'));
    if (name !== 'browser-compat.css') tree.walkDecls(decl => assert(!/\d+dvh/.test(decl.value), name + ': use the shared --vz2-vh unit, including inside var() fallbacks'));
}
for (const name of fs.readdirSync(root).filter(name => name.endsWith('.php')).concat('php/loginbox4.php')) {
    const source = fs.readFileSync(path.join(root, name), 'utf8');
    if (!source.includes('<head>')) continue;
    assert(source.includes('browser_compat.php'), name + ': missing compatibility include');
    const firstScript = source.indexOf('<script');
    assert(firstScript === -1 || source.indexOf('browser_compat.php') < firstScript, name + ': include must precede application scripts');
}
console.log('PASS: ES5 bootstrap, ES2020 application syntax, shared viewport units and every PHP page');
