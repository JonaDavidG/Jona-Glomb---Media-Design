(function () {
    'use strict';

    var header = document.getElementById('siteHeader');
    var toggle = document.getElementById('navToggle');
    var nav = document.getElementById('navLinks');
    var links = Array.prototype.slice.call(document.querySelectorAll('#navLinks a[href^="#"]'));
    var sections = Array.prototype.slice.call(document.querySelectorAll('main > section'));
    var heroTitle = document.querySelector('.hero h1');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Handy und Touch: ohne Tiefen-Effekt, Titel bleibt stehen und verblasst nur
    var touchView = window.matchMedia('(max-width: 900px), (pointer: coarse)');
    var touchMode = touchView.matches;

    /* --- Menü auf kleinen Bildschirmen --- */
    function setMenu(open) {
        nav.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Navigation schließen' : 'Navigation öffnen');
    }

    toggle.addEventListener('click', function () {
        setMenu(!nav.classList.contains('open'));
    });

    links.forEach(function (link) {
        link.addEventListener('click', function () {
            setMenu(false);
        });
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && nav.classList.contains('open')) {
            setMenu(false);
            toggle.focus();
        }
    });

    /* --- Scroll-Logik --- */
    var lastY = window.scrollY;
    var ticking = false;

    function clamp(v, min, max) {
        return Math.min(max, Math.max(min, v));
    }

    var expandEls = [];

    // Überschriften: jedes Wort wird beim Scrollen von 50 % auf 100 % Deckkraft gehoben, dazu ein Ladebalken
    function prepare() {
        sections.forEach(function (section) {
            var h2 = section.querySelector('h2');
            if (!h2) return;

            var label = h2.textContent.trim();
            var words = label.split(/\s+/);
            h2.setAttribute('aria-label', label);
            h2.textContent = '';

            var spans = words.map(function (word, i) {
                var span = document.createElement('span');
                span.className = 'word';
                span.setAttribute('aria-hidden', 'true');
                span.textContent = word;
                h2.appendChild(span);
                if (i < words.length - 1) {
                    h2.appendChild(document.createTextNode(' '));
                }
                return span;
            });

            section._reveal = { words: spans };
        });

        expandEls = Array.prototype.slice.call(document.querySelectorAll('.about-media, .project-media'));

        if (touchMode && !reduceMotion) setupTouchEffects();
    }

    // Handy und Touch: keine Style-Änderungen pro Scroll-Frame innerhalb der Sticky-Abschnitte.
    // iOS Safari positioniert Sticky-Ebenen auf einem eigenen Thread. Jede Änderung, die der
    // Hauptthread während des Scrollens schreibt (Deckkraft, clip-path, scale), schickt eine
    // veraltete Position mit, die Abschnitte springen dann kurz ein paar Pixel und wieder zurück.
    // Deshalb werden die Effekte hier nur einmal ausgelöst, die Bewegung übernimmt CSS-Transition.
    var EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
    function setupTouchEffects() {
        expandEls.forEach(function (el) {
            el.style.clipPath = 'inset(12% round 28px)';
            el.style.transition = 'clip-path 1.1s ' + EASE;
            var img = el.querySelector('img');
            if (img) {
                img.style.transform = 'scale(1.12)';
                img.style.transition = 'transform 1.3s ' + EASE;
            }
        });

        sections.forEach(function (section) {
            if (!section._reveal) return;
            section._reveal.words.forEach(function (word, i) {
                word.style.opacity = '0.5';
                word.style.transition = 'opacity 0.6s ease ' + (i * 0.12).toFixed(2) + 's';
            });
        });

        if (!('IntersectionObserver' in window)) {
            openAll();
            return;
        }

        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target;
                io.unobserve(el);
                if (el._reveal) {
                    el._reveal.words.forEach(function (word) { word.style.opacity = '1'; });
                } else {
                    el.style.clipPath = 'inset(0% round 28px)';
                    var img = el.querySelector('img');
                    if (img) img.style.transform = 'scale(1)';
                }
            });
        }, { rootMargin: '0px 0px -15% 0px' });

        expandEls.forEach(function (el) { io.observe(el); });
        // Beobachtet wird die Überschrift selbst, die Wörter hängen an ihrem Abschnitt
        sections.forEach(function (section) {
            if (!section._reveal) return;
            var h2 = section.querySelector('h2');
            h2._reveal = section._reveal;
            io.observe(h2);
        });
    }

    function openAll() {
        expandEls.forEach(function (el) {
            el.style.clipPath = 'inset(0% round 28px)';
            var img = el.querySelector('img');
            if (img) img.style.transform = 'scale(1)';
        });
        sections.forEach(function (section) {
            if (section._reveal) section._reveal.words.forEach(function (w) { w.style.opacity = '1'; });
        });
    }

    // Messwerte werden vorab gesammelt (nur Lesen), danach geschrieben (nur Schreiben).
    // So erzwingt der Browser pro Frame nur ein Layout statt eines pro Abschnitt.
    var radii = [];
    var headerH = 0;
    var lastTop = [];

    // Viewport-Höhe für die Sticky-Positionen. Auf dem Handy ändert sich innerHeight beim Scrollen,
    // weil die Adressleiste ein- und ausfährt. Würde das in die Positionen einfließen, springen
    // die Abschnitte bei jedem Frame um einige Pixel. Deshalb wird die Höhe auf Touch-Geräten
    // nur bei einer Breitenänderung (Drehung) neu gelesen, nicht bei reinen Höhenänderungen.
    var stableVh = window.innerHeight;
    var stableW = window.innerWidth;
    function refreshViewport() {
        var w = window.innerWidth;
        if (!touchView.matches || w !== stableW) {
            stableVh = window.innerHeight;
        }
        stableW = w;
    }

    function measure() {
        headerH = header.offsetHeight;
        radii = sections.map(function (section) {
            return parseFloat(getComputedStyle(section).borderTopLeftRadius) || 0;
        });
    }

    function updateReveal(section, top, vh) {
        var r = section._reveal;
        if (!r) return;
        var p = reduceMotion ? 1 : clamp((vh * 0.9 - top) / (vh * 0.6), 0, 1);
        var n = r.words.length;
        r.words.forEach(function (word, i) {
            var start = (i / n) * 0.6;
            var wp = clamp((p - start) / 0.4, 0, 1);
            word.style.opacity = (0.5 + 0.5 * wp).toFixed(3);
        });
    }

    // Bilder öffnen sich beim Scrollen von innen nach außen
    function updateExpand(tops, vh) {
        expandEls.forEach(function (el, i) {
            var p = clamp((vh * 0.95 - tops[i]) / (vh * 0.7), 0, 1);
            var inset = ((1 - p) * 12).toFixed(2);
            el.style.clipPath = 'inset(' + inset + '% round 28px)';
            var img = el.querySelector('img');
            if (img) {
                img.style.transform = 'scale(' + (1 + (1 - p) * 0.12).toFixed(4) + ')';
            }
        });
    }

    // Leiste und Navigation, gilt für Desktop und Handy. Liest nur Positionen, schreibt nur Klassen.
    function updateChrome(y, vh, tops) {
        // Leiste: verschwindet beim Abwärtsscrollen, erscheint beim Hochscrollen
        if (y > lastY + 4 && y > headerH * 2) {
            header.classList.add('is-hidden');
        } else if (y < lastY - 4) {
            header.classList.remove('is-hidden');
        }
        lastY = y;

        // Abschnitt unter der Leiste bestimmt die Farbe der Leiste
        var under = null;
        var current = null;
        sections.forEach(function (section, i) {
            if (tops[i] <= headerH / 2) under = section;
            if (tops[i] <= vh * 0.3) current = section;
        });
        header.classList.toggle('on-dark', !!under && under.getAttribute('data-tone') === 'dark');

        links.forEach(function (link) {
            var target = document.getElementById(link.getAttribute('href').slice(1));
            link.classList.toggle('is-current', !!current && target === current);
        });
    }

    // Handy und Touch: eigenes Scroll-System.
    // Die Abschnitte liegen normal im Fluss (kein position: sticky, siehe styles.css) und
    // überlappen sich nur mit ihren runden Oberkanten. Beim Scrollen wird nichts positioniert
    // und nichts animiert, der Browser scrollt die Seite vollständig selbst.
    // Bild-Aufziehen und Wort-Einblendung laufen über setupTouchEffects (einmal ausgelöst).
    function updateTouch() {
        var y = window.scrollY;
        var vh = stableVh;
        var tops = sections.map(function (section) {
            return section.getBoundingClientRect().top;
        });
        updateChrome(y, vh, tops);

        // Titel blendet über eine CSS-Transition aus, geschrieben wird nur an der Schwelle
        if (heroTitle && !reduceMotion && !document.documentElement.classList.contains('intro-pending')) {
            var op = y > vh * 0.2 ? '0' : '1';
            if (heroTitle.style.opacity !== op) heroTitle.style.opacity = op;
        }
    }

    // Desktop: Sticky-Stapel mit Tiefen-Effekt
    function updateDesktop() {
        var y = window.scrollY;
        var vh = stableVh;

        // Lesen: alle Positionen auf einmal
        var tops = sections.map(function (section) {
            return section.getBoundingClientRect().top;
        });
        var expTops = expandEls.map(function (el) {
            return el.getBoundingClientRect().top;
        });

        updateChrome(y, vh, tops);

        // Schreiben: Tiefe und Überlappung je Abschnitt
        sections.forEach(function (section, i) {
            updateReveal(section, tops[i], vh);

            // Kontakt und Impressum bleiben statisch: kein Halten, kein Parallax
            if (section.classList.contains('section-static')) return;

            // Lange Abschnitte scrollen normal, bis ihr Ende die Unterkante erreicht; kurze bleiben stehen
            // Kurze Abschnitte halten erst an, wenn ihre runde Oberkante komplett oben verschwunden ist
            var topValue = Math.min(-radii[i], vh - section.offsetHeight) + 'px';
            if (section.style.top !== topValue) section.style.top = topValue;

            // Tiefe: Der Abschnitt wird kleiner und rückt nach hinten, während der nächste darüberschiebt
            var t = 0;
            if (sections[i + 1] && !reduceMotion) {
                t = clamp(1 - tops[i + 1] / vh, 0, 1);
            }
            // Nur der Inhalt wird kleiner, der Hintergrund bleibt in voller Breite stehen
            var inner = section.querySelector(':scope > .container');
            if (inner) {
                var transform = reduceMotion
                    ? ''
                    : 'translate3d(0, 0, ' + (t * -220).toFixed(1) + 'px) scale(' + (1 - t * 0.08).toFixed(4) + ')';
                if (inner.style.transform !== transform) inner.style.transform = transform;
            }
        });

        if (!reduceMotion) {
            updateExpand(expTops, vh);

            // Hero-Text fliegt beim Scrollen nach rechts aus dem Bild
            // Während des Intros steuert styles.css den Titel (gleitet nach dem Intro von links ins Bild)
            if (heroTitle && !document.documentElement.classList.contains('intro-pending')) {
                heroTitle.style.transform = 'translate3d(' + (y * 1.6).toFixed(1) + 'px, 0, 0)';
                heroTitle.style.opacity = clamp(1 - y / (vh * 0.6), 0, 1).toFixed(3);
            }
        }
    }

    function update() {
        if (touchMode) {
            updateTouch();
        } else {
            updateDesktop();
        }
        ticking = false;
    }

    // Wechsel zwischen Desktop- und Handy-Ansicht (z. B. Fenster schmaler ziehen):
    // inline gesetzte Werte des anderen Systems entfernen, damit nichts hängen bleibt
    function onModeChange() {
        var next = touchView.matches;
        if (next === touchMode) return;
        touchMode = next;
        sections.forEach(function (section) {
            section.style.top = '';
            var inner = section.querySelector(':scope > .container');
            if (inner) inner.style.transform = '';
        });
        if (heroTitle) heroTitle.style.transform = '';
        expandEls.forEach(function (el) {
            el.style.transition = '';
            var img = el.querySelector('img');
            if (img) img.style.transition = '';
        });
        sections.forEach(function (section) {
            if (section._reveal) section._reveal.words.forEach(function (w) { w.style.transition = ''; });
        });
        if (touchMode) openAll();
        measure();
        requestUpdate();
    }

    function requestUpdate() {
        if (!ticking) {
            ticking = true;
            window.requestAnimationFrame(update);
        }
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', function () { refreshViewport(); measure(); requestUpdate(); });
    if (touchView.addEventListener) touchView.addEventListener('change', onModeChange);
    prepare();
    measure();
    update();
}());

// Erschwert das einfache Speichern von Fotos und Videos über Rechtsklick oder Ziehen
(function () {
    var protectedMedia = 'img, video';

    document.addEventListener('contextmenu', function (event) {
        if (event.target.closest(protectedMedia)) {
            event.preventDefault();
        }
    });

    document.addEventListener('dragstart', function (event) {
        if (event.target.closest(protectedMedia)) {
            event.preventDefault();
        }
    });
}());
