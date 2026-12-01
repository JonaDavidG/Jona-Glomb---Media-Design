/* Logo-Intro: Das Logo baut sich in der Hero-Fläche auf (Lottie), fährt danach
   in die Position des Logos in der Navigation und blendet dann Leiste und Inhalte ein.
   Ohne JavaScript oder bei prefers-reduced-motion passiert nichts. */
(function () {
    'use strict';

    var root = document.documentElement;
    var overlay = document.getElementById('intro');
    var bg = document.getElementById('introBg');
    var holder = document.getElementById('introLogo');
    var brandImg = document.querySelector('.brand img');
    var hero = document.querySelector('.hero');
    var mobile = window.matchMedia('(max-width: 900px)');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var MOVE_MS = 900;
    var finished = false;

    // Kein Intro (Neuladen der Seite oder reduzierte Bewegung): Overlay sofort entfernen, nichts animieren
    if (root.classList.contains('intro-skip') || !root.classList.contains('intro-pending')) {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (bg && bg.parentNode) bg.parentNode.removeChild(bg);
        return;
    }

    function reveal() {
        if (finished) return;
        finished = true;
        root.classList.remove('intro-pending');
        // Hintergrund und Overlay erst entfernen, wenn Leiste und Logo deckungsgleich sind
        if (bg) bg.classList.add('is-leaving');
        // Verzögerungen nach dem Intro zurücksetzen, damit Scrollen nicht verzögert wirkt
        setTimeout(function () {
            sections.forEach(function (s) { s.style.transitionDelay = ''; });
        }, 2000);
        setTimeout(function () {
            if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
            if (bg && bg.parentNode) bg.parentNode.removeChild(bg);
        }, 450);
    }

    // Abschnitte: Startabstand bis unter den Viewport, gestaffelt nach oben fahren
    var sections = Array.prototype.slice.call(document.querySelectorAll('main > .section'));
    sections.forEach(function (section, i) {
        // Ruheposition ohne Transform messen
        // Ohne Übergang messen und danach ohne Übergang zurücksetzen,
        // sonst fährt der Abschnitt sichtbar nach unten
        section.style.transition = 'none';
        section.style.transform = 'none';
        var top = section.getBoundingClientRect().top;
        section.style.transform = '';
        void section.offsetHeight; // Stil jetzt ohne Übergang übernehmen
        section.style.transition = '';
        section.style.setProperty('--intro-y', Math.max(0, window.innerHeight - top) + 'px');
        section.style.transitionDelay = (0.25 + i * 0.12) + 's';
    });

    if (reduce || !overlay || !holder || !brandImg || !hero || !window.lottie) {
        reveal();
        return;
    }

    // Startgröße und -position: Mitte des Hero-Bereichs
    var size = mobile.matches ? 64 : 240;
    var heroRect = hero.getBoundingClientRect();
    var startLeft = window.innerWidth / 2 - size / 2;
    var startTop = heroRect.top + heroRect.height / 2 - size / 2;

    holder.style.left = startLeft + 'px';
    holder.style.top = startTop + 'px';
    holder.style.width = size + 'px';
    holder.style.height = size + 'px';

    // Ziel mit sichtbarer Scrollleiste messen, so wie die Navigation nach dem Intro steht
    // (Fallback für Browser ohne scrollbar-gutter)
    root.style.overflowY = 'scroll';
    var target = brandImg.getBoundingClientRect();
    root.style.overflowY = '';
    var dx = target.left - startLeft;
    var dy = target.top - startTop;
    var k = target.width / size;

    var anim = window.lottie.loadAnimation({
        container: holder,
        renderer: 'svg',
        loop: false,
        autoplay: true,
        path: 'intro/logo-intro.json',
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
    });

    var moved = false;
    function move() {
        if (moved) return;
        moved = true;
        var m = holder.animate(
            [
                { transform: 'translate(0px, 0px) scale(1)' },
                { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + k + ')' }
            ],
            { duration: MOVE_MS, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' }
        );
        m.onfinish = reveal;
    }

    // Das Logo ist ab Frame 23 (0,92 s) vollständig aufgebaut und steht danach kurz (HOLD_MS), bevor es wegfährt
    var BUILD_END_FRAME = 23;
    var HOLD_MS = 100;
    var planned = false;
    anim.addEventListener('enterFrame', function (e) {
        if (!planned && e.currentTime >= BUILD_END_FRAME) {
            planned = true;
            setTimeout(move, HOLD_MS);
        }
    });
    anim.addEventListener('complete', move);
    // Sicherheitsnetz, falls die Animation nicht abgeschlossen wird
    setTimeout(function () { if (!moved) move(); }, 3500);
})();
