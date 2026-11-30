/* Topografischer Linien-Hintergrund für Hero und Über mich.
   Höhenfeld aus überlagerten Sinuswellen, daraus Höhenlinien per Marching Squares
   auf einem Canvas 2D.
   - Leerlauf: das Feld wandert langsam über die Zeit
   - Scrollen: die Scrollposition verschiebt das Feld
   - Maus: ein Hügel folgt dem Zeiger, solange er über dem Canvas ist
   - Außerhalb des Bildschirms wird nicht gezeichnet
   - prefers-reduced-motion: keine Dauerbewegung, nur Reaktion auf Scrollen und Maus
   Farbe über --topo-line in styles.css. */

(function () {
    'use strict';

    // Auf Handys grober Raster, eine Pixeldichte und 30 fps: spart Rechenzeit beim Scrollen
    var isMobile = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
    var CELL = isMobile ? 14 : 10;   // Rastergröße in px
    var FRAME_MS = isMobile ? 1000 / 30 : 0;
    var LEVELS = 16;           // Anzahl der Höhenlinien
    var LEVEL_MIN = -2.4;
    var LEVEL_MAX = 3.6;
    var SPEED = 0.12;          // Leerlauf-Geschwindigkeit
    // Auf dem Handy folgt das Feld nicht dem Scrollen: kein Neuzeichnen, nur weil gescrollt wird
    var SCROLL_FACTOR = isMobile ? 0 : 0.0009;
    var MOUSE_RADIUS = 110;    // px
    var MOUSE_STRENGTH = 1.1;

    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1 : 2);
    var lineColor = getComputedStyle(document.documentElement)
        .getPropertyValue('--topo-line').trim() || 'rgba(160, 188, 145, 0.9)';

    // Kantenbezeichnungen einer Zelle: T oben, R rechts, B unten, L links
    // Index = Bits für Ecken (TL=8, TR=4, BR=2, BL=1), Werte = Liniensegmente
    var SEGMENTS = {
        1: [['L', 'B']],
        2: [['R', 'B']],
        3: [['L', 'R']],
        4: [['T', 'R']],
        5: [['L', 'T'], ['R', 'B']],
        6: [['T', 'B']],
        7: [['L', 'T']],
        8: [['L', 'T']],
        9: [['T', 'B']],
        10: [['T', 'R'], ['L', 'B']],
        11: [['T', 'R']],
        12: [['L', 'R']],
        13: [['R', 'B']],
        14: [['L', 'B']]
    };

    var instances = [];
    var time = 0;
    var last = performance.now();
    var scrollTarget = window.scrollY;
    var scrollCurrent = window.scrollY;

    function Topo(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.w = 0;
        this.h = 0;
        this.cols = 0;
        this.rows = 0;
        this.field = null;
        this.visible = true;
        this.pointer = { x: 0, y: 0, tx: 0, ty: 0, amp: 0, targetAmp: 0 };
        this.resize();
    }

    Topo.prototype.resize = function () {
        var w = this.canvas.clientWidth;
        var h = this.canvas.clientHeight;
        // iOS meldet beim Ein- und Ausfahren der Adressleiste resize, ohne dass sich der Canvas ändert
        if (w === this.w && h === this.h && this.field) return;
        this.w = w;
        this.h = h;
        this.canvas.width = Math.round(this.w * dpr);
        this.canvas.height = Math.round(this.h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.cols = Math.ceil(this.w / CELL) + 1;
        this.rows = Math.ceil(this.h / CELL) + 1;
        this.field = new Float32Array(this.cols * this.rows);
    };

    // Höhe an einem Punkt: überlagerte Wellen plus Hügel unter dem Zeiger
    Topo.prototype.height = function (x, y, t) {
        var v = Math.sin(x * 0.0068 + Math.sin(y * 0.0047 + t * 0.9) * 1.7)
            + Math.sin(y * 0.0058 + Math.cos(x * 0.0039 - t * 0.7) * 1.5)
            + 0.55 * Math.sin((x + y) * 0.0031 + t * 0.5);

        var p = this.pointer;
        if (p.amp > 0.001) {
            var dx = x - p.x;
            var dy = y - p.y;
            var d2 = dx * dx + dy * dy;
            v += p.amp * MOUSE_STRENGTH * Math.exp(-d2 / (2 * MOUSE_RADIUS * MOUSE_RADIUS));
        }
        return v;
    };

    Topo.prototype.computeField = function (t) {
        for (var j = 0; j < this.rows; j++) {
            var y = j * CELL;
            for (var i = 0; i < this.cols; i++) {
                this.field[j * this.cols + i] = this.height(i * CELL, y, t);
            }
        }
    };

    // Eine Zelle für die Höhenlinie L zeichnen
    Topo.prototype.drawCell = function (L, i, j) {
        var f = this.field;
        var cols = this.cols;
        var a = f[j * cols + i];           // oben links
        var b = f[j * cols + i + 1];       // oben rechts
        var c = f[(j + 1) * cols + i + 1]; // unten rechts
        var d = f[(j + 1) * cols + i];     // unten links

        var idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
        var segs = SEGMENTS[idx];
        if (!segs) return;

        var x0 = i * CELL;
        var y0 = j * CELL;
        var x1 = x0 + CELL;
        var y1 = y0 + CELL;

        var pts = {
            T: [x0 + CELL * (L - a) / (b - a), y0],
            R: [x1, y0 + CELL * (L - b) / (c - b)],
            B: [x0 + CELL * (L - d) / (c - d), y1],
            L: [x0, y0 + CELL * (L - a) / (d - a)]
        };

        var ctx = this.ctx;
        for (var s = 0; s < segs.length; s++) {
            var p = pts[segs[s][0]];
            var q = pts[segs[s][1]];
            ctx.moveTo(p[0], p[1]);
            ctx.lineTo(q[0], q[1]);
        }
    };

    Topo.prototype.drawLines = function () {
        var ctx = this.ctx;
        ctx.clearRect(0, 0, this.w, this.h);
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1;
        ctx.lineCap = 'round';

        for (var k = 0; k < LEVELS; k++) {
            var L = LEVEL_MIN + (LEVEL_MAX - LEVEL_MIN) * k / (LEVELS - 1);
            ctx.beginPath();
            for (var j = 0; j < this.rows - 1; j++) {
                for (var i = 0; i < this.cols - 1; i++) {
                    this.drawCell(L, i, j);
                }
            }
            ctx.stroke();
        }
    };

    // dt in Sekunden; bei 0 wird nur der aktuelle Stand gezeichnet
    Topo.prototype.render = function (t, dt, scrollPos) {
        var p = this.pointer;
        p.x += (p.tx - p.x) * 0.15;
        p.y += (p.ty - p.y) * 0.15;
        p.amp += (p.targetAmp - p.amp) * 0.06;

        this.computeField(t + scrollPos * SCROLL_FACTOR);
        this.drawLines();
    };

    function renderAll(dt) {
        instances.forEach(function (inst) {
            if (inst.visible && inst.canvas.isConnected) inst.render(time, dt, scrollCurrent);
        });
    }

    var lastRender = 0;
    var lastScrollAt = 0;
    function frame(now) {
        var dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        time += dt * SPEED;
        scrollCurrent += (scrollTarget - scrollCurrent) * 0.08;
        // Handy: während gescrollt wird, steht das Bild still, damit der Browser nur scrollt
        var scrolling = isMobile && now - lastScrollAt < 250;
        if (!scrolling && now - lastRender >= FRAME_MS) {
            lastRender = now;
            renderAll(dt);
        }
        requestAnimationFrame(frame);
    }

    function init() {
        var canvases = document.querySelectorAll('canvas[data-topo]');
        if (!canvases.length || !canvases[0].getContext) return;

        var observer = 'IntersectionObserver' in window
            ? new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    entry.target._topo.visible = entry.isIntersecting;
                });
            })
            : null;

        Array.prototype.forEach.call(canvases, function (canvas) {
            var inst = new Topo(canvas);
            canvas._topo = inst;
            instances.push(inst);
            if (observer) observer.observe(canvas);
        });

        window.addEventListener('scroll', function () {
            scrollTarget = window.scrollY;
            lastScrollAt = performance.now();
            if (reduceMotion) renderAll(0);
        }, { passive: true });

        window.addEventListener('pointermove', function (e) {
            instances.forEach(function (inst) {
                var rect = inst.canvas.getBoundingClientRect();
                var p = inst.pointer;
                p.tx = e.clientX - rect.left;
                p.ty = e.clientY - rect.top;
                var inside = p.tx >= 0 && p.tx <= rect.width && p.ty >= 0 && p.ty <= rect.height;
                p.targetAmp = inside ? 1 : 0;
            });
            if (reduceMotion) renderAll(0);
        }, { passive: true });

        document.documentElement.addEventListener('pointerleave', function () {
            instances.forEach(function (inst) { inst.pointer.targetAmp = 0; });
        });

        window.addEventListener('resize', function () {
            instances.forEach(function (inst) { inst.resize(); });
            renderAll(0);
        });

        instances.forEach(function (inst) { inst.resize(); });
        renderAll(0);
        if (!reduceMotion) requestAnimationFrame(frame);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
