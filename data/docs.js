// The index of the documentation page: made from its headings, with a search and a mark at what is being read.
// Loaded with defer, so the page is already there. Without JS the page is whole, only without the index.
(function(){
    var root = document.documentElement,
        es = root.lang == 'es',
        box = document.getElementById('toc-box'),
        docs = document.getElementById('docs-body'),
        toc = create('ol');

    function create(name, className, text){
        var element = document.createElement(name);
        if(className){ element.className = className; }
        if(text){ element.textContent = text; }
        return element;
    }
    function idOf(link){ return decodeURIComponent(link.hash.slice(1)); }

    // An entry for each heading with an id, in the list of its level, inside the entry of the heading above it.
    var lists = [toc],
        entries = Array.from(docs.querySelectorAll(':is(h2, h3, h4, h5)[id]')).map(function(heading){
            var level = heading.nodeName.slice(1) - 2,
                item = create('li'),
                link = create('a');
            // The name that the interface shows (<i>, in the translated page) stays in the heading and in the search.
            link.textContent = Array.from(heading.childNodes).filter(function(node){ return node.nodeName != 'I' || !node.lang; })
                .map(function(node){ return node.textContent; }).join('').trim();
            link.href = '#' + heading.id;
            item.appendChild(link);
            if(!lists[level]){ lists[level] = lists[level - 1].lastElementChild.appendChild(create('ol')); }
            lists[level].appendChild(item);
            lists.length = level + 1;
            return { heading: heading, item: item, link: link, group: level ? lists[1].lastElementChild : null };
        });
    toc.id = 'toc';

    // Each heading ends with a link to itself, to copy it.
    entries.forEach(function(entry){
        var anchor = create('a', 'anchor', '#');
        anchor.href = '#' + entry.heading.id;
        anchor.setAttribute('aria-label', es ? 'Enlace a esta sección' : 'Link to this section');
        entry.heading.appendChild(anchor);
    });

    // On narrow screens the index is a bar under the header: it says what is being read, and opens the list. It closes
    // on choosing an entry, with Escape, or with a click outside.
    var panel = create('div'),
        toggle = create('button', 'toc-toggle'),
        reading = create('span');
    panel.id = 'toc-panel';
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', 'toc-panel');
    toggle.append(create('b', '', es ? 'Índice' : 'Index'), reading);
    panel.appendChild(toc);
    box.append(toggle, panel);
    function setIndex(open){
        box.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if(open){ spy.show(); }
    }
    toggle.addEventListener('click', function(){ setIndex(!box.classList.contains('is-open')); });
    document.addEventListener('click', function(event){ if(!box.contains(event.target)){ setIndex(false); } });
    document.addEventListener('keydown', function(event){
        if(event.key == 'Escape' && !event.defaultPrevented && box.classList.contains('is-open')){ setIndex(false); toggle.focus(); }
    });

    var spy = watch();
    setIndex(false);
    search();

    // Search: filters the index by the words typed, in the name or in the text of each entry (its folds included),
    // without regard to case or accents. Opening a result opens its folds that have the words, and marks them.
    // "/" goes to the field, Enter to the best result, Escape clears it.
    function search(){
        var field = create('input', 'toc-search'),
            tools = create('div', 'toc-tools'),
            status = create('span'),
            unfold = create('button'),
            folds = Array.from(docs.querySelectorAll('details')),
            words = [],
            found = [];
        // One character for each one, so that the positions found are those of the text.
        function plain(text){
            return Array.prototype.map.call(text, function(c){ return c.normalize('NFD').charAt(0).toLowerCase().charAt(0) || c; }).join('');
        }
        function has(text){ return words.every(function(word){ return text.indexOf(word) >= 0; }); }

        // The text of an entry: what follows its heading, up to its own options. The common tasks are links to the
        // others, so they only count by their name.
        function read(){
            entries.forEach(function(entry){
                entry.parts = [];
                for(var part = entry.heading.nextElementSibling; part && part.nodeName != 'SECTION'; part = part.nextElementSibling){
                    if(!part.classList.contains('cards')){ entry.parts.push(part); }
                }
                entry.name = plain(entry.heading.textContent);
                entry.text = entry.name + ' ' + plain(entry.parts.map(function(part){ return part.textContent; }).join(' '));
            });
        }

        field.type = 'search';
        // The shortcut is only for whoever has a keyboard.
        field.placeholder = (es ? 'Buscar en la documentación' : 'Search the documentation') + (window.matchMedia('(hover: hover)').matches ? '  ( / )' : '');
        field.setAttribute('aria-label', es ? 'Buscar en la documentación' : 'Search the documentation');
        field.setAttribute('aria-controls', 'toc');
        field.autocomplete = 'off';
        status.setAttribute('role', 'status');
        unfold.type = 'button';
        tools.append(status, unfold);
        toc.before(field, tools);

        function allOpen(){ return folds.every(function(fold){ return fold.open; }); }
        function label(){
            unfold.textContent = allOpen() ? (es ? 'Plegar todos los detalles' : 'Close all the details') : (es ? 'Abrir todos los detalles' : 'Open all the details');
        }
        unfold.addEventListener('click', function(){
            var open = !allOpen();
            folds.forEach(function(fold){ fold.open = open; });
        });
        folds.forEach(function(fold){ fold.addEventListener('toggle', label); });
        label();

        function highlight(entry){
            if(!window.Highlight || !CSS.highlights){ return; }
            CSS.highlights.delete('search');
            if(!entry || !words.length){ return; }
            var ranges = [];
            entry.parts.concat(entry.heading).forEach(function(part){
                var walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
                while(walker.nextNode()){
                    var text = plain(walker.currentNode.data);
                    words.forEach(function(word){
                        for(var at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)){
                            var range = new Range();
                            range.setStart(walker.currentNode, at);
                            range.setEnd(walker.currentNode, at + word.length);
                            ranges.push(range);
                        }
                    });
                }
            });
            CSS.highlights.set('search', new Highlight(...ranges));
        }
        function filter(){
            words = plain(field.value).split(/\s+/).filter(Boolean);
            var on = words.length > 0;
            if(on && !entries[0].parts){ read(); }
            found = on ? entries.filter(function(entry){ return has(entry.text); }) : [];
            toc.classList.toggle('is-filtered', on);
            entries.forEach(function(entry){
                entry.item.hidden = on;
                entry.item.classList.toggle('is-found', found.indexOf(entry) >= 0);
            });
            found.forEach(function(entry){
                for(var item = entry.item; item && toc.contains(item); item = item.parentNode.closest('li')){ item.hidden = false; }
            });
            status.textContent = !on ? '' : !found.length ? (es ? 'Sin resultados' : 'No results') :
                found.length + ' ' + (found.length == 1 ? (es ? 'resultado' : 'result') : (es ? 'resultados' : 'results'));
            if(!on){ highlight(); }
            spy.place();
        }
        function open(entry){
            entry.parts.forEach(function(part){
                if(part.nodeName == 'DETAILS' && words.some(function(word){ return plain(part.textContent).indexOf(word) >= 0; })){ part.open = true; }
            });
            highlight(entry);
        }
        field.addEventListener('input', filter);
        field.addEventListener('keydown', function(event){
            if(event.key == 'Escape' && field.value){ event.preventDefault(); field.value = ''; filter(); }
            if(event.key == 'Enter' && found.length){
                event.preventDefault();
                (found.filter(function(entry){ return has(entry.name); })[0] || found[0]).link.click();
            }
        });
        entries.forEach(function(entry){
            entry.link.addEventListener('click', function(){
                if(words.length && found.indexOf(entry) >= 0){ open(entry); }
                setIndex(false);
            });
        });
        document.addEventListener('keydown', function(event){
            if(event.key != '/' || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.nodeName)){ return; }
            event.preventDefault();
            setIndex(true);
            // The page only moves if the field isn't in view.
            var place = field.getBoundingClientRect();
            field.focus({ preventScroll: place.top >= 0 && place.bottom <= window.innerHeight });
            field.select();
        });
    }

    // Marks in the index the entry being read (.is-active, aria-current) and those that contain it (.is-current), with a
    // marker that slides along the index to it.
    //  - Reading line: a heading becomes the current one when it crosses a line a third of the way down the
    //    visible area (where the eyes rest while reading), not when it touches the header.
    //  - Scroll progress: in the last screen of the docs that line sweeps down to the bottom edge, so the short
    //    final sections, which can never reach the top, still get their turn as the reader advances.
    //  - Intent: an entry chosen from the index (or any link to a heading) stays marked while the page scrolls
    //    to it and once it lands, even near the end, until the reader scrolls by themselves.
    //  - Outside the docs (above the first heading, or once its end leaves the reading line) nothing is marked.
    //  - Only the group being read is open (.is-open), so that the index stays short.
    // Returns place(), which puts the marker where it goes when the index changes, and show(), for when it opens.
    function watch(){
        var byId = {},
            languages = document.querySelectorAll('a[hreflang]'),
            reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)'),
            marker = create('li', 'toc-marker'),
            current = null,
            pinned = null,
            settling = 0,
            ticking = false;
        entries.forEach(function(entry){ byId[entry.heading.id] = entry; });
        marker.setAttribute('aria-hidden', 'true');
        toc.appendChild(marker);

        function readingLine(){
            // What the header (and, on narrow screens, the bar of the index) leaves free
            var top = parseFloat(getComputedStyle(root).scrollPaddingTop),
                height = window.innerHeight,
                base = top + (height - top) * 0.3,
                // Distance left until the end of the docs reaches the bottom of the window.
                left = docs.getBoundingClientRect().bottom - height,
                sweep = Math.min(1, Math.max(0, 1 - left / (height - base)));
            return { base: base, line: base + (height - 8 - base) * sweep };
        }
        function find(){
            var reading = readingLine(),
                last = null;
            if(docs.getBoundingClientRect().bottom < reading.base){ return null; }
            for(var i = 0; i < entries.length && entries[i].heading.getBoundingClientRect().top <= reading.line; i++){ last = entries[i]; }
            return last;
        }
        function place(){
            if(!current || !current.link.offsetParent){ marker.classList.remove('is-visible'); return; }
            var box = toc.getBoundingClientRect(),
                rect = current.link.getBoundingClientRect();
            marker.style.transform = 'translateY(' + (rect.top - box.top - toc.clientTop + toc.scrollTop) + 'px)';
            marker.style.height = rect.height + 'px';
            marker.classList.add('is-visible');
        }
        // Keeps the entry in the middle part of the index when the index scrolls in its own box (the page itself
        // never moves).
        function reveal(behavior){
            if(!current || toc.scrollHeight <= toc.clientHeight){ return; }
            var box = toc.getBoundingClientRect(),
                rect = current.link.getBoundingClientRect(),
                margin = Math.min(96, box.height / 4);
            if(rect.top >= box.top + margin && rect.bottom <= box.bottom - margin){ return; }
            toc.scrollTo({ top: toc.scrollTop + rect.top - box.top - box.height / 3, behavior: behavior });
        }
        function mark(entry){
            if(entry === current){ return; }
            toc.querySelectorAll('.is-active, .is-current').forEach(function(link){ link.classList.remove('is-active', 'is-current'); });
            if(current){
                current.link.removeAttribute('aria-current');
                if(current.group){ current.group.classList.remove('is-open'); }
            }
            current = entry;
            reading.textContent = entry ? entry.link.textContent : '';
            // The other language opens at the same place.
            languages.forEach(function(link){ link.hash = entry ? entry.heading.id : ''; });
            if(entry){
                entry.link.classList.add('is-active');
                entry.link.setAttribute('aria-current', 'location');
                if(entry.group){ entry.group.classList.add('is-open'); }
                for(var item = entry.item.parentNode.closest('li'); item && toc.contains(item); item = item.parentNode.closest('li')){
                    item.firstElementChild.classList.add('is-current');
                }
                reveal(reduceMotion.matches ? 'auto' : 'smooth');
            }
            place();
        }
        function update(){
            ticking = false;
            mark(pinned || find());
        }
        function request(){
            if(!ticking){ ticking = true; requestAnimationFrame(update); }
        }
        // The jump to a chosen heading is "settling" until its scroll stops for a moment; a scroll after that
        // is the reader's own, and frees the pinned entry.
        function settle(delay){
            clearTimeout(settling);
            settling = setTimeout(function(){ settling = 0; request(); }, delay);
        }
        function choose(id){
            if(!byId[id]){ return false; }
            pinned = byId[id];
            mark(pinned);
            settle(300);
            return true;
        }

        window.addEventListener('scroll', function(){
            if(settling){ settle(150); return; }
            pinned = null;
            request();
        }, { passive: true });
        window.addEventListener('resize', function(){ place(); request(); });
        document.addEventListener('click', function(event){
            var link = event.target.closest('a[href*="#"]');
            if(link && link.pathname == location.pathname && link.hostname == location.hostname){ choose(idOf(link)); }
        });
        window.addEventListener('hashchange', function(){ choose(idOf(location)); });
        if(!choose(idOf(location))){ update(); }
        return { place: place, show: function(){ reveal('instant'); place(); } };
    }
})();
