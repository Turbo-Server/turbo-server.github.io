// The search of the site: a box over the page, opened with the button of the header, Ctrl+K (⌘K on a Mac) or "/". It looks
// in the home page (the installation and the first steps) and in the documentation, both in the language of this page, and
// reads them the first time that it opens. Each heading with an address is an entry, with the text under it. A result leads
// to its entry, opens the folds that have the words, and marks them. Loaded with defer, so the page is already there.
(function(){
    var es = document.documentElement.lang == 'es',
        root = es ? '/es/' : '/',
        texts = es ? {
            name: 'Buscar en el sitio',
            example: 'Una opción, un paso, un código de estado…',
            home: 'Inicio',
            loading: 'Cargando…',
            failed: 'No se pudo cargar el buscador. Revise la conexión y ábralo otra vez.',
            none: function(query){ return 'No se encontró nada para «' + query + '».'; },
            count: function(n){ return n + (n == 1 ? ' resultado' : ' resultados'); },
            small: /^(a|al|como|con|de|del|desde|el|en|es|hacer|la|las|lo|los|mi|mis|o|para|por|puedo|que|se|sin|su|un|una|y)$/,
            alike: { anad: 'agregar', backup: 'guardar', borr: 'eliminar', clave: 'contrasena', copia: 'guardar', crea: 'agregar', nuev: 'agregar', quit: 'eliminar', redirecc: 'redirigir', timeout: 'tiempo' },
            move: 'Mover', open: 'Abrir', close: 'Cerrar'
        } : {
            name: 'Search the site',
            example: 'An option, a step, a status code…',
            home: 'Home',
            loading: 'Loading…',
            failed: 'The search could not be loaded. Check the connection and open it again.',
            none: function(query){ return 'Nothing found for “' + query + '”.'; },
            count: function(n){ return n + (n == 1 ? ' result' : ' results'); },
            small: /^(a|an|and|can|do|for|from|how|i|in|is|it|my|of|on|or|the|to|what|with|without|your)$/,
            alike: { backup: 'save', creat: 'add', eras: 'delete', new: 'add', remov: 'delete', timeout: 'time', updat: 'upgrading' },
            move: 'Move', open: 'Open', close: 'Close'
        },
        HEADINGS = ':is(main, footer) :is(h2, h3, h4, h5, details[id] > summary)',
        LIMIT = 24,
        isMac = /Mac|iPhone|iPad/.test(navigator.platform),
        button = document.querySelector('.search-button'),
        dialog = document.createElement('dialog'),
        entries, loading, links = [], chosen = 0, marked = '';
    if(!button){ return; }
    if(!dialog.showModal){ button.remove(); return; }

    function create(name, className, content){
        var element = document.createElement(name);
        if(className){ element.className = className; }
        element.append.apply(element, [].concat(content || []));
        return element;
    }

    // ---------- Words ----------

    // Without capital letters nor accents. It keeps the length, so that a position is the same in both texts.
    function plain(text){
        return text.replace(/[\u00c0-\u024f]/g, function(letter){ return letter.normalize('NFD').charAt(0); }).replace(/’/g, "'").toLowerCase();
    }
    // What was typed, without the signs around each word.
    function clean(query){
        return plain(query.normalize('NFC')).split(/\s+/).map(function(word){ return word.replace(/^[¿¡"'«“(]+|[?!.,;:"'»”)]+$/g, ''); }).filter(Boolean);
    }
    function isLetter(text, at){ return /[a-z0-9]/.test(text.charAt(at)); }
    // The forms in which a word is looked for, and what each one is worth: as it was typed, as these pages say it, and with
    // another ending.
    function formsOf(word){
        var forms = [{ text: word, worth: 1 }],
            other = Object.keys(texts.alike).find(function(start){ return word.indexOf(start) == 0; });
        if(other){ forms.push({ text: texts.alike[other], worth: 0.9 }); }
        if(word.length > 5){ forms.push({ text: word.slice(0, word.length > 8 ? -3 : -2), worth: 0.7, isStem: true }); }
        return forms;
    }
    // Where a form is in a text, from a position on, or -1. A short one only counts at the start of a word ("ip" isn't in
    // "script") and, if it isn't what was typed, as a whole one ("add" isn't in "address").
    function find(text, form, from){
        var at = text.indexOf(form.text, from);
        while(at >= 0 && form.text.length < 4 && (isLetter(text, at - 1) || form.worth < 1 && isLetter(text, at + form.text.length))){
            at = text.indexOf(form.text, at + 1);
        }
        return at;
    }
    // Every place where one of the forms is, [from, to], in order.
    function places(text, forms){
        var list = [], next = forms.map(function(){ return -2; }), at = 0;
        while(true){
            var place = null;
            forms.forEach(function(form, i){
                if(next[i] == -2 || next[i] >= 0 && next[i] < at){ next[i] = find(text, form, at); }
                if(next[i] < 0){ return; }
                var to = next[i] + form.text.length;
                if(form.isStem){ while(isLetter(text, to)){ to++; } }
                if(!place || next[i] < place[0] || next[i] == place[0] && to > place[1]){ place = [next[i], to]; }
            });
            if(!place){ return list; }
            list.push(place);
            at = place[1];
        }
    }

    // ---------- Entries ----------

    // The headings of a page that are entries: the first one of each address, but those that only lead to others.
    function headingsOf(page){
        var addresses = {};
        return Array.from(page.querySelectorAll(HEADINGS)).filter(function(heading){
            var place = heading.closest('[id]');
            if(!place || addresses[place.id] || heading.closest('.hero, .cards, #Docs')){ return false; }
            return addresses[place.id] = true;
        });
    }
    // What an entry has under its heading, up to the next one, which may be inside what follows.
    function partsOf(heading, headings){
        var parts = [];
        for(var part = heading.nextElementSibling; part; part = part.nextElementSibling){
            if(headings.some(function(other){ return part.contains(other); })){ break; }
            parts.push(part);
        }
        return parts;
    }

    function read(address){
        return fetch(address).then(function(response){
            if(!response.ok){ throw new Error(address + ': ' + response.status); }
            return response.text();
        }).then(function(html){
            var page = new DOMParser().parseFromString(html, 'text/html'),
                title = page.querySelector('.hero h1'),
                tasks = {},
                above = [];
            // The common tasks say in other words what an option is for: they count for it, and not where they are.
            page.querySelectorAll('.cards a[href^="#"]').forEach(function(task){
                var id = task.hash.slice(1);
                tasks[id] = (tasks[id] ? tasks[id] + ' ' : '') + task.textContent + '.';
                task.closest('.cards').dataset.links = '';
            });
            // Out of the text: those links, the summaries that only list what they fold, the switch of the system, and the
            // end of the page.
            page.querySelectorAll('summary > small').forEach(function(list){ list.parentNode.remove(); });
            page.querySelectorAll('.cards[data-links], .os-switch, footer [hreflang], .copyright').forEach(function(element){ element.remove(); });
            // A label, a title or a cell doesn't run into what follows it.
            page.querySelectorAll('.label').forEach(function(label){ label.append(': '); });
            page.querySelectorAll('.cards h4').forEach(function(title){ title.append('. '); });
            page.querySelectorAll('th, td, dt, dd, li, p, pre, .dl-os b, .dl-sum span').forEach(function(element){ element.append(' '); });
            return headingsOf(page).map(function(heading, i, headings){
                var level = +heading.nodeName.charAt(1) || 4,
                    system = heading.closest('.os-panel'),
                    id = heading.closest('[id]').id,
                    entry = { url: address + '#' + id, id: id, depth: level, isPart: level < (title ? 3 : 4) };
                above.length = level;
                entry.title = heading.textContent.trim();
                entry.where = above.filter(Boolean).concat(system ? system.querySelector('.os-title').textContent : []).join(' › ') || (title ? title.textContent : texts.home);
                entry.task = tasks[id] || '';
                // What it has under the heading: how it begins says what it is for, and its tables and labels, what it is about.
                var body = create('div', '', partsOf(heading, headings)),
                    text = body.textContent.replace(/\s+/g, ' ').trim();
                entry.text = (entry.task + ' ' + text).trim();
                above[level] = entry.title;
                entry.plain = {
                    title: plain(entry.title), where: plain(entry.where), task: plain(entry.task), text: plain(entry.text), start: plain(text.slice(0, 160)),
                    terms: Array.from(body.querySelectorAll('th[scope="row"], dt, .label')).map(function(term){ return plain(term.textContent).trim(); })
                };
                return entry;
            });
        });
    }

    // ---------- Search ----------

    // How well a word fits a text: as a whole word of it, at the start of one, or inside it.
    function fit(text, form){
        var best = 0;
        for(var at = find(text, form, 0); at >= 0 && best < 1; at = find(text, form, at + 1)){
            best = Math.max(best, isLetter(text, at - 1) ? 0.3 : isLetter(text, at + form.text.length) ? 0.9 : 1);
        }
        return best * form.worth;
    }
    // The same for a name, that the word can almost fill.
    function fitName(text, form){
        var best = fit(text, form);
        return best && best * (60 + 30 * form.text.length / text.length);
    }
    // What an entry is worth for a word: by its title, the task that it solves, its tables and labels, how it begins and the
    // place where it is; and by how much its text says the word, for its length.
    function rate(entry, forms){
        var name = 0, text = 0;
        forms.forEach(function(form){
            var times = 0;
            name = Math.max(name, fitName(entry.title, form), fitName(entry.task, form) * 0.95, fit(entry.start, form) * 35, fit(entry.where, form) * 35,
                entry.terms.indexOf(form.text) >= 0 ? 70 : fit(entry.terms.join(' '), form) * 30);
            for(var at = find(entry.text, form, 0); at >= 0; at = find(entry.text, form, at + 1)){ times += isLetter(entry.text, at - 1) ? 0.3 : 1; }
            text = Math.max(text, form.worth * 25 * times / (times + 0.5 + entry.text.length / 1500));
        });
        return { points: name + text, isFound: name ? 1 : text ? 0.6 : 0 };
    }
    // The best entries for what was typed, the best first. The words that few entries have count more, and so do the
    // entries that have them all.
    function search(query){
        var typed = clean(query),
            phrase = typed.length > 1 ? typed.join(' ') : null,
            // Those that say little only count when there are no others.
            words = typed.filter(function(word){ return !texts.small.test(word); });
        words = (words.length ? words : typed).map(formsOf);
        var rates = words.map(function(forms){ return entries.map(function(entry){ return rate(entry.plain, forms); }); }),
            rarity = rates.map(function(rates){ return Math.log(1 + entries.length / (1 + rates.filter(function(rate){ return rate.points; }).length)); }),
            results = entries.map(function(entry, i){
                var points = 0, found = 0, all = 0;
                rates.forEach(function(rates, word){
                    points += rarity[word] * rates[i].points;
                    found += rarity[word] * rates[i].isFound;
                    all += rarity[word];
                });
                points *= found / all;
                if(phrase){ points *= (entry.plain.title + ' ' + entry.plain.task).indexOf(phrase) >= 0 ? 1.4 : entry.plain.text.indexOf(phrase) >= 0 ? 1.2 : 1; }
                // The common tasks go before, and what is inside another option, after.
                return { entry: entry, points: points * (entry.task ? 1.1 : 1) * (1 - entry.depth / 50) };
            }).sort(function(a, b){ return b.points - a.points; });
        return {
            words: words,
            entries: results.slice(0, LIMIT).filter(function(result){ return result.points > results[0].points / 8; }).map(function(result){ return result.entry; })
        };
    }

    // ---------- Box ----------

    var field = create('input'),
        status = create('p', 'search-status'),
        list = create('ul'),
        close = create('button', '', texts.close);
    field.type = 'search';
    field.placeholder = texts.example;
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.setAttribute('autocapitalize', 'none');
    field.setAttribute('enterkeyhint', 'go');
    field.setAttribute('role', 'combobox');
    field.setAttribute('aria-label', texts.name);
    field.setAttribute('aria-autocomplete', 'list');
    field.setAttribute('aria-controls', 'search-list');
    field.setAttribute('aria-expanded', 'false');
    close.type = 'button';
    status.setAttribute('role', 'status');
    list.id = 'search-list';
    list.tabIndex = -1;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', texts.name);
    dialog.className = 'search';
    dialog.setAttribute('aria-label', texts.name);
    var keys = create('p', 'search-keys', [
        create('span', '', [create('kbd', '', '↑'), create('kbd', '', '↓'), texts.move]),
        create('span', '', [create('kbd', '', 'Enter'), texts.open]),
        create('span', '', [create('kbd', '', 'Esc'), texts.close])
    ]);
    keys.setAttribute('aria-hidden', 'true');
    dialog.append(create('div', 'search-field', [button.querySelector('svg').cloneNode(true), field, close]), status, list, keys);
    document.body.appendChild(dialog);

    // What there is; with results in view, only for screen readers.
    function say(text){
        status.textContent = text;
        status.classList.toggle('is-quiet', links.length > 0);
    }
    function choose(position, isKey){
        chosen = position;
        links.forEach(function(link, i){ link.setAttribute('aria-selected', i == position ? 'true' : 'false'); });
        if(!links[position]){ field.removeAttribute('aria-activedescendant'); return; }
        field.setAttribute('aria-activedescendant', links[position].id);
        if(isKey){ links[position].scrollIntoView({ block: 'nearest' }); }
    }
    // A text with the words marked.
    function withMarks(name, text, forms){
        var element = create(name), at = 0;
        places(plain(text), forms).forEach(function(place){
            element.append(text.slice(at, place[0]), create('mark', '', text.slice(place[0], place[1])));
            at = place[1];
        });
        element.append(text.slice(at));
        return element;
    }
    // The piece of the text that has more of the words together.
    function excerpt(entry, words){
        var text = entry.plain.text, best = 0, most = 0,
            // What is seen before it, so that it is in view on a phone too
            before = window.innerWidth > 640 ? 40 : 12;
        places(text, words.flat()).forEach(function(place){
            var near = words.filter(function(forms){
                return forms.some(function(form){ var at = find(text, form, place[0]); return at >= 0 && at < place[0] + 90; });
            }).length;
            if(near > most){ most = near; best = place[0]; }
        });
        if(best < before * 1.5){ return entry.text.slice(0, 180); }
        var from = text.indexOf(' ', best - before) + 1;
        if(!from || from > best){ from = best; }
        return '… ' + entry.text.slice(from, from + 180);
    }
    function update(){
        if(!entries){ return; }
        var query = field.value.trim(),
            // Before writing anything, the parts of the site.
            found = clean(query).length ? search(query) : { words: [], entries: entries.filter(function(entry){ return entry.isPart; }) },
            forms = found.words.flat();
        links = found.entries.map(function(entry, i){
            var link = create('a', '', [withMarks('small', entry.where, forms), withMarks('b', entry.title, forms)]);
            if(entry.text && forms.length){ link.append(withMarks('span', excerpt(entry, found.words), forms)); }
            link.href = entry.url;
            link.id = 'search-' + i;
            link.tabIndex = -1;
            link.setAttribute('role', 'option');
            link.addEventListener('mousemove', function(){ if(chosen != i){ choose(i); } });
            link.addEventListener('click', function(event){
                if(event.ctrlKey || event.metaKey || event.shiftKey){ return; }
                dialog.close();
                if(link.pathname == location.pathname){ show(entry.id, forms); return; }
                try { sessionStorage.setItem('search', JSON.stringify({ id: entry.id, forms: forms })); } catch(error){ /* storage blocked */ }
            });
            return link;
        });
        list.replaceChildren.apply(list, links.map(function(link){
            var item = create('li', '', link);
            item.setAttribute('role', 'presentation');
            return item;
        }));
        list.scrollTop = 0;
        field.setAttribute('aria-expanded', links.length ? 'true' : 'false');
        choose(0);
        say(links.length ? texts.count(links.length) : texts.none(query));
    }

    function open(){
        if(document.querySelector('dialog[open]')){ return; }
        dialog.showModal();
        field.focus();
        field.select();
        if(loading){ return; }
        say(texts.loading);
        loading = Promise.all([root, root + 'docs/'].map(read)).then(function(pages){
            entries = pages[0].concat(pages[1]);
            update();
        }).catch(function(){
            // The next time it is tried again.
            loading = null;
            say(texts.failed);
        });
    }

    field.addEventListener('input', update);
    // On a phone the keyboard covers part of the window: the box takes what is left, whatever the zoom (base.css).
    if(window.visualViewport){
        visualViewport.addEventListener('resize', function(){
            dialog.style.setProperty('--room', visualViewport.height * visualViewport.scale + 'px');
        });
    }
    close.addEventListener('click', function(){ dialog.close(); });
    dialog.addEventListener('keydown', function(event){
        var step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        // In a search field, the first Escape would only empty it.
        if(event.key == 'Escape'){ event.preventDefault(); dialog.close(); }
        else if(step && links.length){ event.preventDefault(); choose((chosen + step + links.length) % links.length, true); }
        else if(event.key == 'Enter' && event.target == field && links[chosen]){ event.preventDefault(); links[chosen].click(); }
    });
    // A click outside, but not the end of a selection that began in the field.
    var isOutside = false;
    dialog.addEventListener('mousedown', function(event){ isOutside = event.target == dialog; });
    dialog.addEventListener('click', function(event){ if(isOutside && event.target == dialog){ dialog.close(); } });

    button.addEventListener('click', open);
    button.setAttribute('aria-keyshortcuts', isMac ? 'Meta+K' : 'Control+K');
    if(isMac){ button.querySelector('kbd').textContent = '⌘K'; }
    document.addEventListener('keydown', function(event){
        var isCommand = event.ctrlKey || event.metaKey,
            isTyping = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.nodeName);
        if(event.altKey || !(isCommand ? !event.shiftKey && String(event.key).toLowerCase() == 'k' : event.key == '/' && !isTyping)){ return; }
        event.preventDefault();
        open();
    });

    // ---------- In the page ----------

    // Opens the folds of an entry that have the words, and marks them (in the browsers that can). Without words, unmarks.
    function show(id, forms){
        var place = document.getElementById(id),
            headings = headingsOf(document),
            heading = headings.find(function(other){ return other.closest('[id]') == place; }),
            canMark = window.Highlight && CSS.highlights,
            ranges = [];
        if(canMark){ CSS.highlights.delete('search'); }
        marked = id;
        if(!heading || !forms.length){ return; }
        [heading].concat(partsOf(heading, headings)).forEach(function(part){
            [part].concat(Array.from(part.querySelectorAll('details'))).forEach(function(fold){
                if(fold.nodeName == 'DETAILS' && places(plain(fold.textContent), forms).length){ fold.open = true; }
            });
            var walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
            while(walker.nextNode()){
                places(plain(walker.currentNode.data), forms).forEach(function(place){
                    var range = new Range();
                    range.setStart(walker.currentNode, place[0]);
                    range.setEnd(walker.currentNode, place[1]);
                    ranges.push(range);
                });
            }
        });
        if(canMark){ CSS.highlights.set('search', new Highlight(...ranges)); }
    }
    // Going on to another entry takes the marks away.
    window.addEventListener('hashchange', function(){ if(marked && location.hash != '#' + marked){ show('', []); } });
    // On arrival from a result chosen in the other page. It waits for site.js, which moves the blocks of code.
    document.addEventListener('DOMContentLoaded', function(){
        try {
            var result = JSON.parse(sessionStorage.getItem('search'));
            sessionStorage.removeItem('search');
            if(result && location.hash == '#' + result.id){ show(result.id, result.forms); }
        } catch(error){ /* storage blocked */ }
    });
})();
