// Loaded without defer, in <head>: marks the page as scripted before it is painted, so the CSS can fold the
// mobile menu into a drawer (without JS its links stay visible as a row). Everything else waits for the DOM.
document.documentElement.classList.add('js');

// The documentation was a part of the home page: whoever arrives there with a link to one of its options (from the
// panel's help, a README, a bookmark) goes on to it in its own page. The server never sees that part of the address.
(function(){
    var home = location.pathname.replace(/[^\/]*$/, '');
    if(/\/docs\/$/.test(home)){ return; }
    function goOn(){
        var option = /^#(?:Docs|(?:cp|tp|fp|lp|as|sf|oss|ossr|aso|so|al|aid|arc|arcr|expressions|preprocessor-modes)(?:-\d+)*)$/.exec(location.hash);
        if(option){ location.replace(home + 'docs/' + (option[0] == '#Docs' ? '' : option[0])); }
    }
    goOn();
    window.addEventListener('hashchange', goOn);
})();

// The smooth scroll is for moving within the page: arriving at a section, or coming back to it, is immediate.
window.addEventListener('load', function(){
    setTimeout(function(){ document.documentElement.classList.add('is-loaded'); }, 100);
});

// The operating system whose steps are shown: the one chosen before or, the first time, the visitor's own.
document.documentElement.dataset.os = (function(){
    try { var saved = localStorage.getItem('os'); } catch(error){ /* storage blocked */ }
    return saved == 'linux' || saved == 'windows' ? saved : /Windows/.test(navigator.userAgent) ? 'windows' : 'linux';
})();

// The theme: light, dark or "auto", the system's, chosen in the header. html[data-theme] says which of the two is seen
// (base.css). The choice is kept for the next visit, and every open page of the site follows it.
(function(){
    var root = document.documentElement,
        systemIsDark = window.matchMedia('(prefers-color-scheme: dark)'),
        choice = 'auto';
    function mark(){
        document.querySelectorAll('.theme [data-theme]').forEach(function(option){
            option.setAttribute('aria-pressed', option.dataset.theme == choice ? 'true' : 'false');
        });
    }
    function show(){
        root.classList.add('is-switching');
        root.dataset.theme = choice != 'auto' ? choice : systemIsDark.matches ? 'dark' : 'light';
        // The background of the browser, before the styles arrive
        document.querySelector('meta[name="color-scheme"]').content = root.dataset.theme;
        // The new colors are worked out here, while nothing fades.
        if(document.body){ document.body.offsetHeight; }
        root.classList.remove('is-switching');
        mark();
    }
    function load(){
        try { choice = localStorage.getItem('theme'); } catch(error){ /* storage blocked */ }
        if(choice != 'light' && choice != 'dark'){ choice = 'auto'; }
        show();
    }
    load();
    systemIsDark.onchange = show;
    // Chosen in another tab, or in the page from which the visitor comes back to this one.
    window.addEventListener('storage', load);
    window.addEventListener('pageshow', function(event){ if(event.persisted){ load(); } });

    // The button opens the three options. They close on choosing one, with Escape, with a click outside, or on going on
    // to something else with the keyboard.
    document.addEventListener('DOMContentLoaded', function(){
        var box = document.querySelector('.theme');
        if(!box){ return; }
        var toggle = box.querySelector('.tool');
        function open(isOpen){
            box.classList.toggle('is-open', isOpen);
            toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        }
        toggle.addEventListener('click', function(){ open(!box.classList.contains('is-open')); });
        box.querySelectorAll('[data-theme]').forEach(function(option){
            option.addEventListener('click', function(){
                choice = option.dataset.theme;
                try { localStorage.setItem('theme', choice); } catch(error){ /* storage blocked */ }
                show();
                open(false);
                toggle.focus();
            });
        });
        document.addEventListener('click', function(event){ if(!box.contains(event.target)){ open(false); } });
        box.addEventListener('focusout', function(event){ if(event.relatedTarget && !box.contains(event.relatedTarget)){ open(false); } });
        document.addEventListener('keydown', function(event){
            if(event.key == 'Escape' && box.classList.contains('is-open')){ open(false); toggle.focus(); }
        });
        mark();
    });
})();

document.addEventListener('DOMContentLoaded', function(){
    // Firefox also gets here on the home page that an old link is leaving (see above), which has no <body> yet.
    if(!document.body){ return; }

    var root = document.documentElement,
        es = root.lang == 'es',
        hasObserver = 'IntersectionObserver' in window;

    // Header: clear (blur only) while the hero or the footer, both dark, is behind it; light glass elsewhere.
    // "Behind" means the section crosses the middle line of the header. The hero's screenshot is a light picture
    // inside a dark section: while it is behind the header, the header is the light glass too.
    var header = document.querySelector('.site-header'),
        darkSections = Array.from(document.querySelectorAll('.hero, footer')),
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
            var wide = window.matchMedia('(min-width: 921px)');
            var onWide = function(){ if(wide.matches){ setMenu(false); } };
            wide.addEventListener ? wide.addEventListener('change', onWide) : wide.addListener(onWide);
        }
    }

    // Home page: marks the menu link of the section crossing the middle of the viewport (none, if it isn't in the menu).
    if(nav && hasObserver){
        var links = {};
        nav.querySelectorAll('a[href*="#"]').forEach(function(link){ links[link.hash.slice(1)] = link; });
        var spy = new IntersectionObserver(function(entries){
            entries.forEach(function(entry){
                if(!entry.isIntersecting){ return; }
                nav.querySelectorAll('a[aria-current]').forEach(function(active){ active.removeAttribute('aria-current'); });
                var link = links[entry.target.id];
                if(link){ link.setAttribute('aria-current', 'location'); }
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

    // Copy button on every code block, but the drawings of folders (pre.tree). The commands of a block (pre.sh) are
    // copied as one line joined by "; ", so that one that asks for something (sudo's password) doesn't take the next
    // ones as its answer.
    var copyLabel = es ? 'Copiar' : 'Copy',
        copiedLabel = es ? '¡Copiado!' : 'Copied!';
    document.querySelectorAll('pre:not(.tree)').forEach(function(pre){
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
    // rising back, in a strip at each side of the text. The CSS says how wide the strips are (narrow screens have none),
    // and each one takes the columns that fit in it. Negative delays, so that the traffic is already flowing.
    var traffic = document.querySelector('.traffic');
    if(traffic){
        var requests = ['GET /', 'GET /index.html', 'POST /api/login', 'HEAD /', 'GET /app.js', 'PUT /data.json', 'OPTIONS *', 'GET /img/logo.webp', 'Host: example.com', 'Accept: */*', 'HTTP/2', 'DELETE /cache', 'GET /?q=turbo', 'Range: bytes=0-'],
            responses = ['200 OK', '304', '201 Created', 'HTTP/2 200', 'gzip', 'text/html', '{"ok":true}', '301', 'TLS 1.3', 'ETag: "a4f2"', 'max-age=3600', '204', '206 Partial', 'Content-Length: 512'];
        function pick(list){ return list[Math.floor(Math.random() * list.length)]; }
        for(var side = 0; side < 2; side++){
            var strip = traffic.appendChild(document.createElement('div')),
                width = strip.clientWidth,
                count = Math.min(11, Math.floor(width / 32));
            for(var i = 0; i < count; i++){
                var line = document.createElement('i'),
                    up = Math.random() < 0.45,
                    list = up ? responses : requests,
                    text = pick(list),
                    duration = 10 + Math.random() * 8,
                    // Anywhere in the first half of its place, so that it is whole and apart from the next one.
                    x = (i + Math.random() / 2) * width / count;
                // Two or three messages per column, so each one reads as a short burst of traffic.
                for(var n = 1 + Math.round(Math.random()); n > 0; n--) text += '  ' + pick(list);
                line.textContent = text;
                if(up) line.className = 'up';
                line.style.setProperty('--x', x.toFixed(1) + 'px');
                line.style.setProperty('--o', (0.2 + Math.random() * 0.22).toFixed(2));
                line.style.setProperty('--d', duration.toFixed(2) + 's');
                line.style.setProperty('--delay', (-Math.random() * duration).toFixed(2) + 's');
                strip.appendChild(line);
            }
        }
    }
});
