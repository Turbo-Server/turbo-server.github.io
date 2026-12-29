// Loaded without defer, in <head>: marks the page as scripted before it is painted, so the CSS can fold the
// mobile menu into a drawer (without JS its links stay visible as a row). Everything else waits for the DOM.
document.documentElement.classList.add('js');

// The operating system whose steps are shown: the one chosen before or, the first time, the visitor's own.
document.documentElement.dataset.os = (function(){
    try { var saved = localStorage.getItem('os'); } catch(error){ /* storage blocked */ }
    return saved == 'linux' || saved == 'windows' ? saved : /Windows/.test(navigator.userAgent) ? 'windows' : 'linux';
})();

document.addEventListener('DOMContentLoaded', function(){
    var root = document.documentElement,
        es = root.lang == 'es',
        hasObserver = 'IntersectionObserver' in window;

    // Header: clear (blur only) while the hero or the footer, both dark, is behind it; light glass elsewhere.
    // "Behind" means the section crosses the middle line of the header. The hero's screenshot is a light picture
    // inside a dark section: while it is behind the header, the header is the light glass too.
    var header = document.querySelector('.site-header'),
        darkSections = [document.getElementById('Start'), document.querySelector('footer')].filter(Boolean),
        lightPictures = [document.querySelector('.hero-shot')].filter(Boolean),
        headerTicking = false;
    function updateHeader(){
        headerTicking = false;
        var line = header.offsetHeight / 2,
            behind = function(element){
                var box = element.getBoundingClientRect();
                return box.top <= line && box.bottom >= line;
            };
        header.classList.toggle('is-scrolled', !darkSections.some(behind) || lightPictures.some(behind));
    }
    if(header && darkSections.length){
        window.addEventListener('scroll', function(){
            if(!headerTicking){ headerTicking = true; requestAnimationFrame(updateHeader); }
        }, { passive: true });
        window.addEventListener('resize', updateHeader);
        updateHeader();
    }

    // Mobile menu: a button with aria-expanded that opens the drawer. Closes with Escape, a link, or a click outside.
    var toggle = document.querySelector('.menu-toggle'),
        nav = document.getElementById('site-nav');
    function setMenu(open, returnFocus){
        root.classList.toggle('menu-open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if(!open && returnFocus){ toggle.focus(); }
    }
    if(toggle && nav){
        toggle.addEventListener('click', function(){ setMenu(!root.classList.contains('menu-open')); });
        nav.querySelectorAll('a').forEach(function(link){
            link.addEventListener('click', function(){ setMenu(false); });
        });
        document.addEventListener('keydown', function(event){
            if(event.key == 'Escape' && root.classList.contains('menu-open')){ setMenu(false, true); }
        });
        document.addEventListener('click', function(event){
            if(root.classList.contains('menu-open') && !nav.contains(event.target) && !toggle.contains(event.target)){ setMenu(false); }
        });
        if(window.matchMedia){
            var wide = window.matchMedia('(min-width: 821px)');
            var onWide = function(){ if(wide.matches){ setMenu(false); } };
            wide.addEventListener ? wide.addEventListener('change', onWide) : wide.addListener(onWide);
        }
    }

    // Highlight the menu link of the section crossing the middle of the viewport (none, if it isn't in the menu).
    if(nav && hasObserver){
        var links = {};
        nav.querySelectorAll('a[href*="#"]').forEach(function(link){ links[link.hash.slice(1)] = link; });
        var spy = new IntersectionObserver(function(entries){
            entries.forEach(function(entry){
                if(!entry.isIntersecting){ return; }
                nav.querySelectorAll('a.is-active').forEach(function(active){
                    active.classList.remove('is-active');
                    active.removeAttribute('aria-current');
                });
                var link = links[entry.target.id];
                if(!link){ return; }
                link.classList.add('is-active');
                link.setAttribute('aria-current', 'location');
            });
        }, { rootMargin: '-45% 0px -54% 0px' });
        document.querySelectorAll('main > article[id], footer[id]').forEach(function(section){ spy.observe(section); });
    }

    // Operating system: every switch of the page changes the same choice, which is kept for the next visit.
    var switches = document.querySelectorAll('.os-switch button');
    function setSystem(os, save){
        root.dataset.os = os;
        switches.forEach(function(button){ button.setAttribute('aria-pressed', button.dataset.os == os ? 'true' : 'false'); });
        if(save){ try { localStorage.setItem('os', os); } catch(error){ /* storage blocked */ } }
    }
    switches.forEach(function(button){
        button.addEventListener('click', function(){
            // The switch stays where it is on the screen, whatever the height of the panels above it.
            var top = button.getBoundingClientRect().top;
            setSystem(button.dataset.os, true);
            window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
        });
    });
    setSystem(root.dataset.os);

    // A link to something that isn't in view (a step of the other system, or inside a fold) shows it first.
    function revealTarget(hash){
        var target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
        if(!target){ return; }
        var panel = target.closest('.os-panel'),
            hidden = panel && panel.dataset.os != root.dataset.os;
        if(hidden){ setSystem(panel.dataset.os); }
        for(var fold = target.closest('details'); fold; fold = fold.parentNode.closest('details')){
            hidden = hidden || !fold.open;
            fold.open = true;
        }
        return hidden && target;
    }
    document.addEventListener('click', function(event){
        var link = event.target.closest('a[href*="#"]');
        if(link && link.pathname == location.pathname && link.hostname == location.hostname){ revealTarget(link.hash); }
    });
    // The same on arrival, and when going back or forward.
    function land(){
        var target = revealTarget(location.hash);
        if(target){ target.scrollIntoView(); }
    }
    land();
    window.addEventListener('hashchange', land);

    // On paper there is nothing to click: every fold is printed open.
    window.addEventListener('beforeprint', function(){
        document.querySelectorAll('details:not([open])').forEach(function(fold){ fold.open = true; });
    });

    // Copy button on every code block. The commands of a block (pre.sh) are copied as one line joined by "; ", so that
    // one that asks for something (sudo's password) doesn't take the next ones as its answer.
    var copyLabel = es ? 'Copiar' : 'Copy',
        copiedLabel = es ? '¡Copiado!' : 'Copied!';
    document.querySelectorAll('pre').forEach(function(pre){
        var wrap = document.createElement('div');
        wrap.className = 'code';
        pre.parentNode.insertBefore(wrap, pre);
        wrap.appendChild(pre);
        if(!navigator.clipboard){ return; }
        var button = document.createElement('button'),
            timer;
        button.type = 'button';
        button.className = 'copy';
        button.textContent = copyLabel;
        button.setAttribute('aria-live', 'polite');
        wrap.appendChild(button);
        button.addEventListener('click', function(){
            var text = pre.innerText.replace(/\r\n/g, '\n').replace(/\n+$/, '');
            if(pre.classList.contains('sh')){ text = text.split('\n').join('; '); }
            navigator.clipboard.writeText(text).then(function(){
                button.textContent = copiedLabel;
                button.classList.add('is-copied');
                clearTimeout(timer);
                timer = setTimeout(function(){
                    button.textContent = copyLabel;
                    button.classList.remove('is-copied');
                }, 1600);
            });
        });
    });

    // Image viewer: screenshot links open the full-size image in a dialog (Escape or a click closes it).
    // Without JS (or <dialog>) they open the image itself.
    var viewer = document.createElement('dialog');
    if(viewer.showModal){
        var viewerImage = document.createElement('img'),
            viewerCaption = document.createElement('p');
        viewer.className = 'viewer';
        viewer.append(viewerImage, viewerCaption);
        document.body.appendChild(viewer);
        viewer.addEventListener('click', function(){ viewer.close(); });
        viewer.addEventListener('close', function(){ viewerImage.removeAttribute('src'); });
        document.querySelectorAll('a[href$=".webp"]').forEach(function(link){
            link.addEventListener('click', function(event){
                event.preventDefault();
                var image = link.querySelector('img');
                viewerImage.src = link.getAttribute('href');
                viewerImage.alt = image ? image.alt : '';
                viewerCaption.textContent = viewerImage.alt;
                viewer.showModal();
            });
        });
    }

    // Background traffic of the hero: columns of HTTP code, requests falling toward the server and responses
    // rising back. Only at the sides, so that nothing moves behind the text; negative delays so the traffic is
    // already flowing. The CSS hides it on narrow screens, which have no sides.
    var traffic = document.querySelector('.traffic');
    if(traffic && window.innerWidth > 960){
        var requests = ['GET /', 'GET /index.html', 'POST /api/login', 'HEAD /', 'GET /app.js', 'PUT /data.json', 'OPTIONS *', 'GET /img/logo.webp', 'Host: example.com', 'Accept: */*', 'HTTP/2', 'DELETE /cache', 'GET /?q=turbo', 'Range: bytes=0-'],
            responses = ['200 OK', '304', '201 Created', 'HTTP/2 200', 'gzip', 'text/html', '{"ok":true}', '301', 'TLS 1.3', 'ETag: "a4f2"', 'max-age=3600', '204', '206 Partial', 'Content-Length: 512'],
            count = Math.min(22, Math.round(window.innerWidth / 80)),
            fragment = document.createDocumentFragment();
        function pick(list){ return list[Math.floor(Math.random() * list.length)]; }
        for(var i = 0; i < count; i++){
            var line = document.createElement('i'),
                up = Math.random() < 0.45,
                list = up ? responses : requests,
                text = pick(list),
                duration = 10 + Math.random() * 8,
                // Half of the columns in each side fifth of the width.
                side = (i + 0.5 + (Math.random() - 0.5) * 0.6) / count * 2,
                x = side < 1 ? side * 20 : 80 + (side - 1) * 20;
            // Two or three messages per column, so each one reads as a short burst of traffic.
            for(var n = 1 + Math.round(Math.random()); n > 0; n--) text += '  ' + pick(list);
            line.textContent = text;
            if(up) line.className = 'up';
            line.style.setProperty('--x', x.toFixed(2) + '%');
            line.style.setProperty('--o', (0.2 + Math.random() * 0.22).toFixed(2));
            line.style.setProperty('--d', duration.toFixed(2) + 's');
            line.style.setProperty('--delay', (-Math.random() * duration).toFixed(2) + 's');
            fragment.appendChild(line);
        }
        traffic.appendChild(fragment);
    }

    // Documentation index (#toc) built from the h4 > h5 > h6 headings of #Docs.
    var toc = document.getElementById('toc');
    function tocItem(list, heading){
        var item = document.createElement('li'),
            link = document.createElement('a');
        // The name that the interface shows (<i>, in the translated page) stays in the heading and in the search.
        link.textContent = Array.prototype.filter.call(heading.childNodes, function(node){ return node.nodeName != 'I' || !node.lang; })
            .map(function(node){ return node.textContent; }).join('').trim();
        link.setAttribute('href', '#' + heading.id);
        item.appendChild(link);
        list.appendChild(item);
        return item;
    }
    function subList(item){
        var list = document.createElement('ol');
        item.appendChild(list);
        return list;
    }
    if(toc){
        document.querySelectorAll('#Docs ol h4').forEach(function(h4){
            var item = tocItem(toc, h4),
                h5s = h4.parentNode.querySelectorAll('h5');
            if(!h5s.length){ return; }
            var h5List = subList(item);
            h5s.forEach(function(h5, i){
                // A section keeps the id it was written with: the links from elsewhere (the README, the panel's
                // help) go to it, wherever it is in the list. Those without one are numbered by their place.
                h5.id = h5.id || h4.id + '-' + i;
                var h5Item = tocItem(h5List, h5),
                    h6s = h5.parentNode.querySelectorAll('h6');
                if(!h6s.length){ return; }
                var h6List = subList(h5Item);
                h6s.forEach(function(h6, j){
                    h6.id = h5.id + '-' + j;
                    tocItem(h6List, h6);
                });
            });
        });

        // Each heading ends with a link to itself, to copy it.
        document.querySelectorAll('#docs-list :is(h4, h5, h6)').forEach(function(heading){
            var anchor = document.createElement('a');
            anchor.className = 'anchor';
            anchor.href = '#' + heading.id;
            anchor.textContent = '#';
            anchor.setAttribute('aria-label', es ? 'Enlace a esta opción' : 'Link to this option');
            heading.appendChild(anchor);
        });

        tocSearch(toc, tocSpy(toc));
    }

    // Search of the documentation: filters the index by the words typed, in the name or in the text of each option
    // (its folds included), without regard to case or accents. Opening a result opens its folds that have the words,
    // and marks them. "/" goes to the field, Enter to the best result, Escape clears it.
    function tocSearch(toc, place){
        var field = document.createElement('input'),
            tools = document.createElement('div'),
            status = document.createElement('span'),
            unfold = document.createElement('button'),
            folds = document.querySelectorAll('#docs-list details'),
            words = [],
            found = [];
        // One character for each one, so that the positions found are those of the text.
        function plain(text){
            return Array.prototype.map.call(text, function(c){ return c.normalize('NFD').charAt(0).toLowerCase().charAt(0) || c; }).join('');
        }
        function has(text){ return words.every(function(word){ return text.indexOf(word) >= 0; }); }

        // The text of an entry: what follows its heading, up to the list of its own options.
        var items = Array.prototype.map.call(toc.querySelectorAll('a'), function(link){
            var heading = document.getElementById(link.hash.slice(1)),
                parts = [];
            for(var part = heading.nextElementSibling; part && part.nodeName != 'OL'; part = part.nextElementSibling){ parts.push(part); }
            return { link: link, item: link.parentNode, heading: heading, parts: parts, name: plain(heading.textContent),
                text: plain(heading.textContent + ' ' + parts.map(function(part){ return part.textContent; }).join(' ')) };
        });

        field.type = 'search';
        field.className = 'toc-search';
        // The shortcut is only for whoever has a keyboard.
        field.placeholder = (es ? 'Buscar una opción' : 'Search the options') + (window.matchMedia('(hover: hover)').matches ? '  ( / )' : '');
        field.setAttribute('aria-label', es ? 'Buscar en la documentación' : 'Search the documentation');
        field.setAttribute('aria-controls', 'toc');
        field.autocomplete = 'off';
        tools.className = 'toc-tools';
        status.setAttribute('role', 'status');
        unfold.type = 'button';
        tools.append(status, unfold);
        toc.before(field, tools);

        function label(){
            unfold.textContent = Array.prototype.every.call(folds, function(fold){ return fold.open; }) ?
                (es ? 'Plegar todos los detalles' : 'Close all the details') : (es ? 'Abrir todos los detalles' : 'Open all the details');
        }
        unfold.addEventListener('click', function(){
            var open = !Array.prototype.every.call(folds, function(fold){ return fold.open; });
            folds.forEach(function(fold){ fold.open = open; });
            label();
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
            found = on ? items.filter(function(entry){ return has(entry.text); }) : [];
            toc.classList.toggle('is-filtered', on);
            items.forEach(function(entry){ entry.item.hidden = on; });
            found.forEach(function(entry){
                for(var item = entry.item; item && toc.contains(item); item = item.parentNode.closest('li')){ item.hidden = false; }
            });
            status.textContent = !on ? '' : !found.length ? (es ? 'Sin resultados' : 'No results') :
                found.length + ' ' + (found.length == 1 ? (es ? 'resultado' : 'result') : (es ? 'resultados' : 'results'));
            if(!on){ highlight(); }
            place();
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
        items.forEach(function(entry){
            entry.link.addEventListener('click', function(){ if(words.length && found.indexOf(entry) >= 0){ open(entry); } });
        });
        document.addEventListener('keydown', function(event){
            if(event.key != '/' || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.nodeName)){ return; }
            event.preventDefault();
            field.focus({ preventScroll: getComputedStyle(field.parentNode).position == 'sticky' && field.getBoundingClientRect().top >= 0 && field.getBoundingClientRect().bottom <= window.innerHeight });
            field.select();
        });
    }

    // Scroll-spy of the documentation index: marks the entry being read (.is-active, aria-current) and its
    // parents (.is-current), with a marker that slides along the index to it.
    //  - Reading line: a heading becomes the current one when it crosses a line a third of the way down the
    //    visible area (where the eyes rest while reading), not when it touches the header.
    //  - Scroll progress: in the last screen of the docs that line sweeps down to the bottom edge, so the short
    //    final sections, which can never reach the top, still get their turn as the reader advances.
    //  - Intent: an entry chosen from the index (or any link to a heading) stays marked while the page scrolls
    //    to it and once it lands, even near the end, until the reader scrolls by themselves.
    //  - Outside the docs (above the first heading, or once its end leaves the reading line) nothing is marked.
    //  - Only the group being read is open (.is-open), so that the index stays short.
    // Returns the function that puts the marker in its place, for whoever changes what the index shows.
    function tocSpy(toc){
        var docs = document.getElementById('docs-list'),
            links = Array.prototype.slice.call(toc.querySelectorAll('a')),
            targets = links.map(function(link){ return document.getElementById(link.hash.slice(1)); }),
            byId = {},
            reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)'),
            marker = document.createElement('li'),
            current = null,
            pinned = null,
            settling = 0,
            ticking = false;
        if(!docs || !links.length){ return function(){}; }
        links.forEach(function(link, i){ byId[targets[i].id] = link; });
        marker.className = 'toc-marker';
        marker.setAttribute('aria-hidden', 'true');
        toc.appendChild(marker);

        function readingLine(){
            var top = header ? header.offsetHeight : 0,
                height = window.innerHeight,
                base = top + (height - top) * 0.3,
                // Distance left until the end of the docs reaches the bottom of the window.
                left = docs.getBoundingClientRect().bottom - height,
                sweep = Math.min(1, Math.max(0, 1 - left / (height - base)));
            return { base: base, line: base + (height - 8 - base) * sweep };
        }
        function find(){
            var reading = readingLine(),
                index = -1;
            if(docs.getBoundingClientRect().bottom < reading.base){ return null; }
            for(var i = 0; i < targets.length; i++){
                if(targets[i].getBoundingClientRect().top <= reading.line){ index = i; } else { break; }
            }
            return index < 0 ? null : links[index];
        }
        function place(){
            if(!current || !current.offsetParent){ marker.classList.remove('is-visible'); return; }
            var box = toc.getBoundingClientRect(),
                rect = current.getBoundingClientRect();
            marker.style.transform = 'translateY(' + (rect.top - box.top - toc.clientTop + toc.scrollTop) + 'px)';
            marker.style.height = rect.height + 'px';
            marker.classList.add('is-visible');
        }
        function reveal(){
            // Keeps the entry in the middle part of the index when the index scrolls in its own box
            // (the page itself never moves).
            if(toc.scrollHeight <= toc.clientHeight){ return; }
            var box = toc.getBoundingClientRect(),
                rect = current.getBoundingClientRect(),
                margin = Math.min(96, box.height / 4);
            if(rect.top >= box.top + margin && rect.bottom <= box.bottom - margin){ return; }
            var top = toc.scrollTop + rect.top - box.top - box.height / 3;
            toc.scrollTo ? toc.scrollTo({ top: top, behavior: reduceMotion && reduceMotion.matches ? 'auto' : 'smooth' }) : (toc.scrollTop = top);
        }
        function mark(link){
            if(link === current){ return; }
            toc.querySelectorAll('.is-active, .is-current').forEach(function(item){ item.classList.remove('is-active', 'is-current'); });
            if(current){ current.removeAttribute('aria-current'); }
            current = link;
            Array.prototype.forEach.call(toc.children, function(group){ group.classList.toggle('is-open', !!link && group.contains(link)); });
            if(link){
                link.classList.add('is-active');
                link.setAttribute('aria-current', 'location');
                for(var item = link.parentNode.parentNode.closest('li'); item && toc.contains(item); item = item.parentNode.closest('li')){
                    item.firstElementChild.classList.add('is-current');
                }
                reveal();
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
            var link = byId[id];
            if(!link){ return; }
            pinned = link;
            mark(link);
            settle(300);
        }

        window.addEventListener('scroll', function(){
            if(settling){ settle(150); return; }
            pinned = null;
            request();
        }, { passive: true });
        window.addEventListener('resize', function(){ place(); request(); });
        document.addEventListener('click', function(event){
            var link = event.target.closest && event.target.closest('a[href*="#"]');
            if(link && link.pathname == location.pathname && link.hostname == location.hostname){ choose(decodeURIComponent(link.hash.slice(1))); }
        });
        window.addEventListener('hashchange', function(){ choose(decodeURIComponent(location.hash.slice(1))); });
        if(location.hash && byId[decodeURIComponent(location.hash.slice(1))]){ choose(decodeURIComponent(location.hash.slice(1))); }
        else { update(); }
        return place;
    }
});
