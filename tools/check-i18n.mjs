#!/usr/bin/env node
// Checks the pages. Run it after editing any of them:  node tools/check-i18n.mjs
//  - The English and the Spanish version of each page share the same markup skeleton: the same elements, in the same
//    order, with the same id and class attributes. Text and the other attributes (alt, href, content...) may differ.
//  - No id is repeated, and every address inside the site leads to a page, a section or a file that exists.
//  - Each page links to the others in its own language, except in the links that change it (hreflang).

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://turbo.okzgn.com';
const pairs = [['index.html', 'es/index.html'], ['docs/index.html', 'es/docs/index.html']];
const INLINE = new Set(['a', 'b', 'i', 'em', 'strong', 'br', 'sub', 'sup', 'code', 'small', 'span', 'hr']);
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
const problems = [];

function read(file){ return readFileSync(join(root, file), 'utf8'); }

function skeleton(file){
    const lines = read(file)
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
        .split('\n');
    const tags = [];
    lines.forEach((line, i) => {
        for(const [tag, name, attrs] of line.matchAll(TAG)){
            // Inline formatting follows each language's wording, so only the structure is compared.
            if(INLINE.has(name.toLowerCase()) && !/\s(id|class)="/.test(attrs)){ continue; }
            const id = /\sid="([^"]*)"/.exec(attrs);
            const cls = /\sclass="([^"]*)"/.exec(attrs);
            tags.push({
                key: (tag[1] === '/' ? '/' : '') + name.toLowerCase() + (id ? '#' + id[1] : '') + (cls ? '.' + cls[1].trim().split(/\s+/).join('.') : ''),
                line: i + 1
            });
        }
    });
    return tags;
}

for(const pair of pairs){
    const [a, b] = pair.map(skeleton);
    for(let i = 0; i < Math.max(a.length, b.length); i++){
        if(a[i] && b[i] && a[i].key === b[i].key){ continue; }
        const [x, y] = [a, b].map((tags, n) => '\n    ' + pair[n] + ':' + (tags[i] ? tags[i].line + '  ' + tags[i].key : 'end of file'));
        problems.push('Markup differs at tag #' + (i + 1) + ':' + x + y);
        break;
    }
    console.log(pair.join(' and ') + ': ' + a.length + ' and ' + b.length + ' tags.');
}

// The files as they are written: a server tells upper from lower case, even if this disk doesn't.
const files = new Set();
(function list(folder){
    for(const entry of readdirSync(join(root, folder), { withFileTypes: true })){
        if(entry.name === '.git' || entry.name === 'node_modules'){ continue; }
        entry.isDirectory() ? list(folder + entry.name + '/') : files.add(folder + entry.name);
    }
})('');

const pages = pairs.flat();
const ids = Object.fromEntries(pages.map(page => [page, [...read(page).matchAll(/\sid="([^"]+)"/g)].map(match => match[1])]));
const language = page => page.startsWith('es/') ? 'es' : 'en';

// Where an address leads, or nothing if it is in another site.
function target(address, from){
    const url = new URL(address, site + '/' + from);
    if(url.origin !== site){ return; }
    const path = decodeURIComponent(url.pathname).slice(1);
    return { file: path === '' || path.endsWith('/') ? path + 'index.html' : path, id: decodeURIComponent(url.hash.slice(1)) };
}

for(const page of pages){
    const repeated = ids[page].filter((id, i, all) => all.indexOf(id) !== i);
    if(repeated.length){ problems.push(page + ': repeated ids: ' + repeated.join(', ')); }
    for(const [, name, attrs] of read(page).matchAll(TAG)){
        const addresses = [...attrs.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(match => match[1])
            .concat([...attrs.matchAll(/\ssrcset="([^"]+)"/g)].flatMap(match => match[1].split(',').map(part => part.trim().split(/\s+/)[0])))
            .concat([...attrs.matchAll(/\scontent="(https:[^"]+)"/g)].map(match => match[1]));
        for(const address of addresses){
            const to = target(address, page);
            if(!to){ continue; }
            if(!files.has(to.file)){ problems.push(page + ': ' + address + ' leads to a file that does not exist'); }
            else if(to.id && ids[to.file] && !ids[to.file].includes(to.id)){ problems.push(page + ': ' + address + ' leads to a section that does not exist'); }
            else if(name === 'a' && ids[to.file] && !/\shreflang="/.test(attrs) && language(to.file) !== language(page)){ problems.push(page + ': ' + address + ' is in the other language'); }
        }
    }
}
for(const css of [...files].filter(file => /^data\/[^/]+\.css$/.test(file))){
    for(const [, address] of read(css).matchAll(/url\(["']?([^"')]+)["']?\)/g)){
        const to = target(address, css);
        if(to && !files.has(to.file)){ problems.push(css + ': ' + address + ' leads to a file that does not exist'); }
    }
}

if(problems.length){
    console.error(problems.join('\n'));
    process.exit(1);
}
console.log('OK: each page has the same markup in both languages, and every link inside the site leads somewhere.');
