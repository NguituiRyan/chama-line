/* Chama Line film kit: shared helpers for every scene ("the ledger by daylight").
   Loaded once from index.html <head>; scenes call window.CL. Every visible state is a
   function of timeline time: seeded randomness only, canvases drawn once at setup. */
(function () {
  "use strict";
  var CL = (window.CL = {});
  var C = (CL.C = {
    paper: "#f5efe3", hi: "#fbf7ee", ink: "#1b2a22", green: "#0f5c40", gold: "#e0a53a",
    rust: "#b8502c", muted: "#6b6355", liveA: "#123d2d", liveB: "#0d2b20", ringA: "#6b4708",
    ringB: "#3f2a05", wave: "#8fe0b7", wood: "#a98a66", graphite: "#2b3530",
  });
  var CALL = { green: C.green, rust: C.rust, gold: C.gold, ink: C.ink };
  CL.F = 2667; // focal length in px for a 50 mm lens on a 36 mm sensor at 1920 wide

  // Guessed demo-page geometry at 1920x1080 (replaced by locate.mjs coordinates once footage exists).
  CL.UI = {
    phone1: [372, 292, 318, 612], phone2: [704, 292, 318, 612], feed: [1040, 292, 512, 660],
    keypad1: [398, 664, 266, 214], members: [372, 420, 1180, 300], wanjiru: [372, 430, 280, 76],
    hero: [372, 150, 1180, 360], facts: [372, 610, 1180, 150], anyphone: [372, 610, 384, 150],
    loans: [980, 380, 560, 420], approve: [1300, 690, 220, 56], awaiting: [1000, 600, 260, 40],
  };
  CL.mid = function (r) { return [r[0] + r[2] / 2, r[1] + r[3] / 2]; };

  // ---------- small utilities ----------
  CL.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // An object whose properties GSAP can tween; every write re-applies the whole state (seek-safe).
  CL.state = function (init, apply) {
    var s = {}, o = {};
    Object.keys(init).forEach(function (k) {
      s[k] = init[k];
      Object.defineProperty(o, k, { get: function () { return s[k]; }, set: function (v) { s[k] = v; apply(s); }, enumerable: true });
    });
    apply(s);
    return o;
  };
  CL.h = function (tag, a, parent, text) {
    var e = document.createElement(tag);
    if (a) for (var k in a) { if (k === "style") e.style.cssText = a[k]; else if (k === "cls") e.className = a[k]; else e.setAttribute(k, a[k]); }
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };
  var NS = "http://www.w3.org/2000/svg";
  CL.sv = function (tag, a, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in a) e.setAttribute(k, a[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  CL.svgRoot = function (parent, id) {
    return CL.sv("svg", { id: id, width: 1920, height: 1080, viewBox: "0 0 1920 1080", style: "position:absolute;left:0;top:0;overflow:visible" }, parent);
  };
  // Sample a polyline/curve given as SVG path data into n points (done once, at setup).
  CL.samplePath = function (d, n) {
    var p = CL.sv("path", { d: d }), s = CL.sv("svg", { width: 0, height: 0, style: "position:absolute" }, document.body);
    s.appendChild(p);
    var L = p.getTotalLength(), pts = [];
    for (var i = 0; i < n; i++) { var q = p.getPointAtLength((L * i) / (n - 1)); pts.push([q.x, q.y]); }
    s.remove();
    return { pts: pts, len: L };
  };
  CL.at = function (pts, f) {
    f = Math.max(0, Math.min(1, f));
    var x = f * (pts.length - 1), i = Math.floor(x), r = x - i, a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
    return [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r];
  };

  // ---------- paper (stand-in for the D1 Blender plate until it lands) ----------
  // A cream ledger page in window light from the upper left: mottling, fibres, mullion shadows, ruling.
  CL.paper = function (parent, o) {
    o = o || {};
    var W = o.w || 2112, H = o.h || 1188, cv = CL.h("canvas", { cls: o.cls || "cl-paper" }, parent);
    cv.width = W; cv.height = H;
    if (o.style) cv.style.cssText += o.style;
    var g = cv.getContext("2d"), R = CL.rng(o.seed || 7);
    g.fillStyle = o.base || "#f2ebdd"; g.fillRect(0, 0, W, H);
    // window light: a big soft skewed patch from the upper left, mullions as soft shadow bars
    g.save();
    g.filter = "blur(60px)";
    g.fillStyle = "rgba(253,249,240,0.85)";
    g.beginPath(); g.moveTo(-200, -200); g.lineTo(W * 0.78, -200); g.lineTo(W * 0.52, H * 0.86); g.lineTo(-200, H * 1.1); g.closePath(); g.fill();
    g.filter = "blur(18px)";
    g.fillStyle = "rgba(78,62,40,0.075)";
    g.beginPath(); g.moveTo(W * 0.36, -100); g.lineTo(W * 0.40, -100); g.lineTo(W * 0.19, H + 100); g.lineTo(W * 0.15, H + 100); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-100, H * 0.40); g.lineTo(W * 0.70, H * 0.12); g.lineTo(W * 0.70, H * 0.155); g.lineTo(-100, H * 0.44); g.closePath(); g.fill();
    g.filter = "blur(90px)";
    g.fillStyle = "rgba(96,78,52,0.10)";
    g.beginPath(); g.moveTo(W * 0.82, -100); g.lineTo(W + 200, -100); g.lineTo(W + 200, H + 200); g.lineTo(W * 0.5, H + 200); g.closePath(); g.fill();
    g.restore();
    // mottling
    for (var i = 0; i < 46; i++) {
      var x = R() * W, y = R() * H, r = 120 + R() * 420, light = R() > 0.5;
      var rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, light ? "rgba(255,252,244,0.16)" : "rgba(214,200,176,0.12)");
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // fibres and specks
    g.lineCap = "round";
    for (i = 0; i < 2600; i++) {
      var fx = R() * W, fy = R() * H, a = R() * Math.PI, l = 5 + R() * 24;
      g.strokeStyle = R() > 0.45 ? "rgba(120,98,66,0.07)" : "rgba(255,255,250,0.30)";
      g.lineWidth = 0.5 + R() * 0.9;
      g.beginPath(); g.moveTo(fx, fy); g.quadraticCurveTo(fx + Math.cos(a) * l * 0.5 + (R() - 0.5) * 6, fy + Math.sin(a) * l * 0.5 + (R() - 0.5) * 6, fx + Math.cos(a) * l, fy + Math.sin(a) * l); g.stroke();
    }
    for (i = 0; i < 700; i++) { g.fillStyle = "rgba(92,72,44," + (0.05 + R() * 0.08).toFixed(3) + ")"; g.beginPath(); g.arc(R() * W, R() * H, 0.4 + R() * 0.9, 0, 7); g.fill(); }
    // ledger ruling (green at 35%) and the rust double margin
    if (o.ruled) {
      var pitch = o.pitch || 96, y0 = o.first != null ? o.first : 54 + 48;
      g.strokeStyle = "rgba(15,92,64,0.35)"; g.lineWidth = 2;
      for (var yy = y0; yy < H; yy += pitch) { g.beginPath(); g.moveTo(0, yy + 0.5); g.lineTo(W, yy + 0.5); g.stroke(); }
      if (o.margin != null) {
        g.strokeStyle = "rgba(184,80,44,0.55)"; g.lineWidth = 2;
        [o.margin, o.margin + 7].forEach(function (mx) { g.beginPath(); g.moveTo(mx + 0.5, 0); g.lineTo(mx + 0.5, H); g.stroke(); });
      }
    }
    // gentle corner falloff (the plate's own vignette)
    var vg = g.createRadialGradient(W * 0.42, H * 0.4, H * 0.35, W * 0.5, H * 0.5, W * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(70,52,30,0.14)");
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    return cv;
  };

  // ---------- placeholder 3D art (until the Blender layers land) ----------
  function wood(g, x, y, w, h, R, vanishY) {
    var gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, "#b99a73"); gr.addColorStop(1, "#9c7d58");
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.lineWidth = 1.2;
    for (var i = 0; i < 90; i++) {
      var sx = x + R() * w, c = R() > 0.5 ? "rgba(92,64,36,0.16)" : "rgba(240,220,190,0.10)";
      g.strokeStyle = c; g.beginPath();
      if (vanishY != null) { g.moveTo(sx, y + h); g.lineTo(960 + (sx - 960) * 0.18, vanishY); }
      else { g.moveTo(x, y + R() * h); g.bezierCurveTo(x + w * 0.3, y + R() * h, x + w * 0.6, y + R() * h, x + w, y + R() * h); }
      g.stroke();
    }
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  CL.rr = rr;
  function canvasLayer(parent, cls) { var cv = CL.h("canvas", { cls: cls || "cl-layer" }, parent); cv.width = 1920; cv.height = 1080; return cv; }
  function blurCopy(parent, src, px, cls) { var cv = canvasLayer(parent, cls); var g = cv.getContext("2d"); g.filter = "blur(" + px + "px)"; g.drawImage(src, 0, 0); return cv; }
  CL.blurCopy = blurCopy;
  function scribbles(g, R, x0, y0, w, rows, pitch) {
    g.strokeStyle = "rgba(27,42,34,0.55)"; g.lineWidth = 2; g.lineCap = "round";
    for (var r = 0; r < rows; r++) {
      var y = y0 + r * pitch - 6, x = x0 + 10, end = x0 + w * (0.45 + R() * 0.5);
      g.beginPath(); g.moveTo(x, y);
      while (x < end) { x += 4 + R() * 7; g.lineTo(x, y + (R() - 0.5) * 9 - (R() > 0.85 ? 8 : 0)); }
      g.stroke();
    }
  }

  // Scene A: the desk, low view, laptop at frame right with its screen parallel to the image plane.
  // Returns the layer canvases and the screen-hole rectangle (px at 1920x1080).
  CL.sceneA = function (parent) {
    var R = CL.rng(41), hole = [822, 150, 880, 495];
    var back = canvasLayer(parent), g = back.getContext("2d");
    var wall = g.createLinearGradient(0, 0, 1920, 0); wall.addColorStop(0, "#efe7d8"); wall.addColorStop(1, "#d9cdb8");
    g.fillStyle = wall; g.fillRect(0, 0, 1920, 520);
    g.save(); g.filter = "blur(40px)"; g.fillStyle = "rgba(255,250,238,0.9)"; g.fillRect(-100, -100, 760, 520); g.restore();
    wood(g, 0, 500, 1920, 580, R, 300);
    g.save(); g.filter = "blur(30px)"; g.fillStyle = "rgba(255,244,222,0.35)";
    g.beginPath(); g.moveTo(0, 520); g.lineTo(900, 520); g.lineTo(520, 1080); g.lineTo(0, 1080); g.closePath(); g.fill();
    g.fillStyle = "rgba(60,40,20,0.22)"; g.beginPath(); g.moveTo(330, 520); g.lineTo(380, 520); g.lineTo(160, 1080); g.lineTo(100, 1080); g.closePath(); g.fill(); g.restore();
    var laptop = canvasLayer(parent); g = laptop.getContext("2d");
    g.save(); g.filter = "blur(24px)"; g.fillStyle = "rgba(40,30,18,0.35)"; g.fillRect(760, 690, 1040, 80); g.restore();
    var lid = g.createLinearGradient(0, 130, 0, 668); lid.addColorStop(0, "#36423c"); lid.addColorStop(1, "#232c28");
    g.fillStyle = lid; rr(g, hole[0] - 20, hole[1] - 20, hole[2] + 40, hole[3] + 40, 18); g.fill();
    g.fillStyle = "#2b3530"; g.beginPath(); g.moveTo(hole[0] - 60, 668); g.lineTo(hole[0] + hole[2] + 60, 668); g.lineTo(hole[0] + hole[2] + 110, 712); g.lineTo(hole[0] - 110, 712); g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(hole[0] - 110, 708, hole[2] + 220, 4);
    g.clearRect(hole[0], hole[1], hole[2], hole[3]);
    var front = canvasLayer(parent); g = front.getContext("2d");
    g.save(); g.filter = "blur(26px)"; g.fillStyle = "rgba(50,34,18,0.30)"; g.beginPath(); g.moveTo(40, 760); g.lineTo(1110, 720); g.lineTo(1240, 1100); g.lineTo(-40, 1100); g.closePath(); g.fill(); g.restore();
    // open exercise book: left page with entries, blank right page
    g.fillStyle = "#f5efe3"; g.beginPath(); g.moveTo(60, 770); g.lineTo(560, 748); g.lineTo(610, 1090); g.lineTo(-40, 1090); g.closePath(); g.fill();
    g.fillStyle = "#f8f3e8"; g.beginPath(); g.moveTo(560, 748); g.lineTo(1090, 730); g.lineTo(1210, 1090); g.lineTo(610, 1090); g.closePath(); g.fill();
    g.strokeStyle = "rgba(15,92,64,0.35)"; g.lineWidth = 2;
    for (var k = 0; k < 9; k++) { var t = k / 8, yl = 790 + k * 34, yr = 770 + k * 36; g.beginPath(); g.moveTo(60 - t * 90, yl); g.lineTo(560 + t * 45, yl - 18); g.lineTo(1090 + t * 115, yr - 26); g.stroke(); }
    g.strokeStyle = "rgba(184,80,44,0.6)"; g.beginPath(); g.moveTo(140, 768); g.lineTo(80, 1090); g.moveTo(148, 768); g.lineTo(88, 1090); g.stroke();
    scribbles(g, R, 170, 806, 340, 7, 36);
    g.strokeStyle = "rgba(60,50,40,0.25)"; g.lineWidth = 3; g.beginPath(); g.moveTo(560, 748); g.lineTo(610, 1090); g.stroke();
    // basic phone and pen
    g.save(); g.translate(1330, 860); g.rotate(-0.22);
    g.fillStyle = "rgba(30,20,10,0.35)"; rr(g, -50, -88, 120, 250, 22); g.fill();
    g.fillStyle = "#1b2a22"; rr(g, -60, -100, 120, 250, 22); g.fill();
    var sc = g.createLinearGradient(0, -80, 0, 0); sc.addColorStop(0, "#123d2d"); sc.addColorStop(1, "#0d2b20"); g.fillStyle = sc; rr(g, -42, -82, 84, 72, 8); g.fill();
    g.fillStyle = "#e9e0cc"; for (var kr = 0; kr < 4; kr++) for (var kc = 0; kc < 3; kc++) { rr(g, -40 + kc * 28, 6 + kr * 30, 22, 20, 6); g.fill(); }
    g.restore();
    g.strokeStyle = "#1b2a22"; g.lineWidth = 9; g.lineCap = "round"; g.beginPath(); g.moveTo(1460, 1020); g.lineTo(1720, 930); g.stroke();
    g.strokeStyle = C.gold; g.lineWidth = 9; g.beginPath(); g.moveTo(1700, 937); g.lineTo(1722, 929); g.stroke();
    var glare = canvasLayer(parent); g = glare.getContext("2d");
    var gl = g.createLinearGradient(hole[0], hole[1], hole[0] + hole[2], hole[1] + hole[3]);
    gl.addColorStop(0, "rgba(255,255,255,0)"); gl.addColorStop(0.32, "rgba(255,255,255,0)"); gl.addColorStop(0.42, "rgba(255,252,240,0.55)"); gl.addColorStop(0.55, "rgba(255,255,255,0)");
    g.fillStyle = gl; g.fillRect(hole[0], hole[1], hole[2], hole[3]);
    return { back: back, laptop: laptop, front: front, glare: glare, hole: hole, bookPage: [900, 900] };
  };

  // Scene B: two calls on one open ledger, seen from above at about 35 degrees.
  // Returns a full-frame plate canvas and small phone canvases (sharp and soft) placed in frame pixels.
  CL.sceneB = function (parent) {
    var R = CL.rng(77), RES = 1.5;
    var plate = CL.h("canvas", { cls: "cl-layer" }, parent); plate.width = 1920 * RES; plate.height = 1080 * RES;
    var g = plate.getContext("2d"); g.scale(RES, RES);
    wood(g, 0, 0, 1920, 1080, R, null);
    g.save(); g.filter = "blur(30px)"; g.fillStyle = "rgba(40,28,14,0.35)"; g.beginPath(); g.moveTo(200, 150); g.lineTo(1720, 150); g.lineTo(1820, 1040); g.lineTo(100, 1040); g.closePath(); g.fill(); g.restore();
    var L = [[230, 120], [958, 110], [962, 1010], [130, 1020]], Rp = [[962, 110], [1690, 120], [1790, 1020], [962, 1010]];
    [L, Rp].forEach(function (p, i) {
      g.fillStyle = i ? "#f7f1e5" : "#f3ecdf"; g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (var j = 1; j < 4; j++) g.lineTo(p[j][0], p[j][1]); g.closePath(); g.fill();
    });
    g.strokeStyle = "rgba(15,92,64,0.35)"; g.lineWidth = 2;
    for (var k = 0; k < 15; k++) { var t = k / 14, y = 180 + k * 58; g.beginPath(); g.moveTo(228 - t * 98, y); g.lineTo(960, y - 2); g.lineTo(1692 + t * 98, y); g.stroke(); }
    g.strokeStyle = "rgba(184,80,44,0.55)";
    [[330, 120, 238, 1020], [338, 120, 246, 1020], [1060, 112, 1060, 1012], [1068, 112, 1068, 1012]].forEach(function (m) { g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(m[2], m[3]); g.stroke(); });
    var gut = g.createLinearGradient(900, 0, 1020, 0); gut.addColorStop(0, "rgba(80,60,40,0)"); gut.addColorStop(0.5, "rgba(80,60,40,0.22)"); gut.addColorStop(1, "rgba(80,60,40,0)");
    g.fillStyle = gut; g.fillRect(900, 110, 120, 910);
    g.save(); g.filter = "blur(50px)"; g.fillStyle = "rgba(255,250,236,0.35)"; g.beginPath(); g.moveTo(0, 0); g.lineTo(1300, 0); g.lineTo(700, 1080); g.lineTo(0, 1080); g.closePath(); g.fill(); g.restore();
    scribbles(g, R, 360, 236, 520, 3, 58);
    function phoneShadow(cx, cy, w, h) { g.save(); g.filter = "blur(18px)"; g.fillStyle = "rgba(30,20,10,0.42)"; rr(g, cx - w / 2 + 26, cy - h / 2 + 30, w, h, 28); g.fill(); g.restore(); }
    phoneShadow(560, 560, 170, 360); phoneShadow(1340, 560, 214, 420);
    function screenGrad(q, x, y, w, h, a, b) { var s = q.createLinearGradient(x, y, x + w * 0.4, y + h); s.addColorStop(0, a); s.addColorStop(1, b); return s; }
    function handset(q, cx, cy, s, col) { q.save(); q.translate(cx, cy); q.scale(s, s); q.fillStyle = col; q.beginPath(); q.moveTo(-14, -10); q.quadraticCurveTo(-12, 12, 10, 16); q.lineTo(16, 10); q.lineTo(8, 2); q.lineTo(2, 8); q.quadraticCurveTo(-4, 4, -6, -2); q.lineTo(0, -8); q.lineTo(-8, -16); q.closePath(); q.fill(); q.restore(); }
    // small canvases at 2x, positioned in frame pixels: box = [x, y, w, h]
    function piece(box, draw, blur) {
      var cv = CL.h("canvas", { style: "position:absolute;left:" + box[0] + "px;top:" + box[1] + "px;width:" + box[2] + "px;height:" + box[3] + "px" }, parent);
      cv.width = box[2] * 2; cv.height = box[3] * 2;
      var q = cv.getContext("2d"); q.scale(2, 2); q.translate(-box[0], -box[1]);
      if (blur) { q.filter = "blur(" + blur + "px)"; }
      draw(q);
      return cv;
    }
    function phone1(q) { q.fillStyle = "#1b2a22"; rr(q, 475, 380, 170, 360, 30); q.fill();
      q.fillStyle = "rgba(255,255,255,0.08)"; rr(q, 480, 384, 160, 20, 10); q.fill();
      q.fillStyle = screenGrad(q, 495, 410, 130, 120, C.liveA, C.liveB); rr(q, 495, 410, 130, 120, 10); q.fill(); handset(q, 560, 470, 1.4, "#8fe0b7");
      q.fillStyle = "#e9e0cc"; for (var r2 = 0; r2 < 4; r2++) for (var c2 = 0; c2 < 3; c2++) { rr(q, 500 + c2 * 42, 552 + r2 * 44, 34, 32, 8); q.fill(); } }
    function phone2(ring) { return function (q) { q.fillStyle = "#2b3530"; rr(q, 1233, 350, 214, 420, 34); q.fill();
      q.fillStyle = ring ? screenGrad(q, 1245, 362, 190, 396, C.ringA, C.ringB) : screenGrad(q, 1245, 362, 190, 396, C.liveA, C.liveB); rr(q, 1245, 362, 190, 396, 26); q.fill();
      q.fillStyle = "rgba(255,255,255,0.10)"; q.beginPath(); q.moveTo(1245, 362); q.lineTo(1330, 362); q.lineTo(1245, 560); q.closePath(); q.fill();
      handset(q, 1340, 560, 2.2, ring ? "#f0c36a" : "#8fe0b7"); }; }
    var b1 = [445, 350, 230, 420], b2 = [1203, 320, 274, 480];
    return {
      plate: plate,
      phone1: piece(b1, phone1), phone1soft: piece(b1, phone1, 5),
      phone2live: piece(b2, phone2(false)), phone2livesoft: piece(b2, phone2(false), 5),
      phone2ring: piece(b2, phone2(true)), phone2ringsoft: piece(b2, phone2(true), 5),
      anchors: { phone1: [560, 470], phone2: [1340, 560], junction: [960, 820], phone1c: [560, 560], phone2c: [1340, 560] },
      green: "M -40 820 C 300 822, 700 822, 960 820 C 760 818, 600 800, 560 742",
      rust: "M 960 820 C 1120 822, 1300 826, 1340 772",
    };
  };

  // ---------- per-scene context: lower-thirds, chips, labels, callouts, slot plates, cameras ----------
  CL.ctx = function (P, tl, AT) {
    var K = { P: P, tl: tl, AT: AT, n: 0 };
    K.T = function (abs) { return +(abs - AT).toFixed(4); };
    K.id = function (name) { return P + "-" + name; };
    K.uid = function (name) { K.n += 1; return P + "-" + (name || "e") + K.n; };
    K.$ = function (name) { return document.getElementById(P + "-" + name); };

    // 2D virtual camera: point (fx, fy) of the source lands on frame point (ax, ay) at scale s.
    K.cam = function (el, init) {
      init = Object.assign({ s: 1, fx: 960, fy: 540, ax: 960, ay: 540 }, init || {});
      el.style.transformOrigin = "0 0";
      return CL.state(init, function (c) {
        el.style.transform = "translate(" + (c.ax - c.fx * c.s).toFixed(2) + "px," + (c.ay - c.fy * c.s).toFixed(2) + "px) scale(" + c.s.toFixed(5) + ")";
      });
    };
    K.move = function (cam, at, v, dur, ease) { tl.to(cam, Object.assign({ duration: dur || 0.7, ease: ease || "power2.inOut" }, v), K.T(at)); };

    // Lower-third (lt-kicker-name, restyled): kicker in the call colour, line on a paper tag, drawn baseline.
    K.lt = function (parent, o) {
      var col = CALL[o.color || "green"];
      var w = CL.h("div", { id: K.uid("lt"), cls: "cl-lt" }, parent);
      if (o.y != null) w.style.bottom = o.y + "px";
      var tag = CL.h("div", { cls: "cl-lt-tag" }, w);
      var k = CL.h("div", { cls: "cl-lt-k", style: "color:" + col }, tag, o.kicker);
      CL.h("div", { cls: "cl-lt-line" }, tag, o.line);
      var base = CL.h("div", { cls: "cl-lt-base", style: "background:" + col }, tag);
      gsap.set(w, { opacity: 0 }); gsap.set(base, { scaleX: 0 }); gsap.set(tag, { clipPath: "inset(0 100% 0 0)" });
      tl.set(w, { opacity: 1 }, K.T(o.at));
      tl.fromTo(k, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "power2.out", immediateRender: false }, K.T(o.at));
      tl.to(tag, { clipPath: "inset(0 0% 0 0)", duration: 0.2, ease: "power2.out" }, K.T(o.at + 0.04));
      tl.to(base, { scaleX: 1, duration: 0.3, ease: "power3.out" }, K.T(o.at + 0.1));
      if (o.out != null) tl.to(w, { opacity: 0, duration: 0.12, ease: "power1.in" }, K.T(o.out - 0.12));
      return w;
    };
    // Chip: solid call-colour pill, paper text, pops 0.92 -> 1 in 0.18 s.
    K.chip = function (parent, o) {
      var e = CL.h("div", { id: K.uid("chip"), cls: "cl-chip" + (o.mono ? " cl-chip-mono" : ""), style: "left:" + o.x + "px;top:" + o.y + "px;background:" + CALL[o.color || "gold"] + (o.ink ? ";color:" + C.ink : "") }, parent, o.text);
      gsap.set(e, { opacity: 0, scale: 0.92, transformOrigin: o.origin || "0% 50%" });
      tl.to(e, { opacity: 1, scale: 1, duration: 0.18, ease: "expo.out" }, K.T(o.at));
      if (o.out != null) tl.to(e, { opacity: 0, duration: 0.12, ease: "power1.in" }, K.T(o.out - 0.12));
      return e;
    };
    // Tracked label: a dot on the subject, a short leader and a paper tag in the call colour.
    K.label = function (parent, o) {
      var col = CALL[o.color || "green"], g = CL.h("div", { id: K.uid("lab"), cls: "cl-label", style: "left:" + o.x + "px;top:" + o.y + "px" }, parent);
      var dx = o.dx != null ? o.dx : 0, dy = o.dy != null ? o.dy : -70;
      var svg = CL.sv("svg", { width: 2, height: 2, style: "position:absolute;left:0;top:0;overflow:visible" }, g);
      var line = CL.sv("line", { x1: 0, y1: 0, x2: dx, y2: dy, stroke: col, "stroke-width": 2.5, "stroke-linecap": "round", pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 }, svg);
      CL.sv("circle", { cx: 0, cy: 0, r: 7, fill: col, stroke: C.hi, "stroke-width": 3 }, svg);
      var tag = CL.h("div", { cls: "cl-label-tag", style: "left:" + dx + "px;top:" + dy + "px;border-left:5px solid " + col + (o.right ? ";transform:translate(-100%,-100%)" : ";transform:translate(0,-100%)") }, g);
      CL.h("b", { style: "color:" + col }, tag, o.kicker || "");
      if (o.text) CL.h("span", null, tag, o.text);
      gsap.set(g, { opacity: 0 }); gsap.set(tag, { opacity: 0 });
      tl.set(g, { opacity: 1 }, K.T(o.at));
      tl.to(line, { strokeDashoffset: 0, duration: 0.3, ease: "power2.out" }, K.T(o.at));
      tl.to(tag, { opacity: 1, duration: 0.18, ease: "power2.out" }, K.T(o.at + 0.18));
      if (o.out != null) tl.to(g, { opacity: 0, filter: "blur(6px)", duration: 0.15, ease: "power1.in" }, K.T(o.out - 0.15));
      return g;
    };
    // Callout: outline drawn round a UI region (0.3 s), a leader to a paper tag; exits with a 0.15 s blur-out.
    K.callout = function (parent, o) {
      var col = CALL[o.color || "green"], g = CL.h("div", { id: K.uid("co"), cls: "cl-callout" }, parent);
      var svg = CL.svgRoot(g, K.uid("cosvg")), r = o.rect;
      var box = CL.sv("rect", { x: r[0], y: r[1], width: r[2], height: r[3], rx: 14, fill: "none", stroke: col, "stroke-width": 3.5, pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 }, svg);
      var ax = o.side === "left" ? r[0] : r[0] + r[2], ay = r[1] + r[3] / 2;
      var tx = o.tx != null ? o.tx : ax + (o.side === "left" ? -60 : 60), ty = o.ty != null ? o.ty : ay;
      var lead = CL.sv("path", { d: "M" + ax + " " + ay + " L" + tx + " " + ty, stroke: col, "stroke-width": 2.5, fill: "none", pathLength: 1, "stroke-dasharray": "1 1", "stroke-dashoffset": 1 }, svg);
      var tag = CL.h("div", { cls: "cl-co-tag", style: "left:" + tx + "px;top:" + ty + "px;border-top:4px solid " + col + ";transform:translate(" + (o.side === "left" ? "-100%" : "0") + ",-50%)" }, g);
      if (o.kicker) CL.h("b", { cls: /_/.test(o.kicker) ? "cl-mono" : "", style: "color:" + col }, tag, o.kicker);
      CL.h("span", { cls: o.monoText ? "cl-mono" : "" }, tag, o.text);
      gsap.set(g, { opacity: 0 }); gsap.set(tag, { opacity: 0 });
      tl.set(g, { opacity: 1 }, K.T(o.at));
      tl.to(box, { strokeDashoffset: 0, duration: 0.3, ease: "power2.inOut" }, K.T(o.at));
      tl.to(lead, { strokeDashoffset: 0, duration: 0.18, ease: "power2.out" }, K.T(o.at + 0.24));
      tl.to(tag, { opacity: 1, duration: 0.2, ease: "power2.out" }, K.T(o.at + 0.34));
      if (o.out != null) tl.to(g, { opacity: 0, filter: "blur(6px)", duration: 0.15, ease: "power1.in" }, K.T(o.out - 0.15));
      return g;
    };
    // Focus lift on a placeholder plate: the region stays bright with a paper shadow, the rest dims.
    K.lift = function (parent, o) {
      var col = CALL[o.color || "green"], e = CL.h("div", { id: K.uid("lift"), cls: "cl-lift", style: "border-color:" + col }, parent);
      var st = CL.state({ x: o.rect[0], y: o.rect[1], w: o.rect[2], h: o.rect[3], a: 0 }, function (s) {
        e.style.left = s.x + "px"; e.style.top = s.y + "px"; e.style.width = s.w + "px"; e.style.height = s.h + "px";
        e.style.opacity = s.a;
      });
      tl.to(st, { a: 1, duration: 0.4, ease: "power2.out" }, K.T(o.at));
      if (o.out != null) tl.to(st, { a: 0, duration: 0.25, ease: "power1.in" }, K.T(o.out - 0.25));
      st.el = e;
      return st;
    };
    K.rack = function (st, at, rect, dur) { tl.to(st, { x: rect[0], y: rect[1], w: rect[2], h: rect[3], duration: dur || 0.5, ease: "power2.inOut" }, K.T(at)); };

    // Footage slot plate: a designed placeholder, plainly labelled. It never imitates the page.
    // o: {slot, kind:'call'|'screen', color, desc, from, to, label:[x,y], parent}
    K.slot = function (parent, o) {
      var col = CALL[o.color || "green"], g = CL.h("div", { id: K.uid("slot"), cls: "cl-slot" }, parent);
      var hatch = CL.h("div", { cls: "cl-slot-hatch" }, g);
      var marks = CL.svgRoot(g, K.uid("marks"));
      for (var ix = 0; ix < 9; ix++) for (var iy = 0; iy < 5; iy++) {
        var x = 120 + ix * 210, y = 120 + iy * 210;
        CL.sv("path", { d: "M" + (x - 12) + " " + y + "H" + (x + 12) + "M" + x + " " + (y - 12) + "V" + (y + 12), stroke: "rgba(251,247,238,0.22)", "stroke-width": 2 }, marks);
      }
      CL.sv("rect", { x: 28, y: 28, width: 1864, height: 1024, rx: 22, fill: "none", stroke: "rgba(251,247,238,0.16)", "stroke-width": 2, "stroke-dasharray": "14 10" }, marks);
      var line = (o.kind === "screen" ? "REAL SCREEN RECORDING" : o.kind === "phone" ? "REAL PHONE" : "REAL CALL") + " \u00b7 " + o.slot + " \u00b7 recorded after go-live";
      // watermark on the plate itself, so it reads even inside the 3D laptop screen
      var wm = CL.h("div", { cls: "cl-slot-wm" }, g);
      CL.h("div", { cls: "cl-slot-wm-id" }, wm, o.slot);
      CL.h("div", { cls: "cl-slot-wm-k" }, wm, line);
      var L = o.label || [1000, 64];
      var sl = CL.h("div", { cls: "cl-slate", style: "left:" + L[0] + "px;top:" + L[1] + "px" }, o.slateParent || g);
      CL.h("div", { cls: "cl-slate-k", style: "color:" + col }, sl, line);
      var row = CL.h("div", { cls: "cl-slate-row" }, sl);
      CL.h("div", { cls: "cl-slate-id" }, row, o.slot);
      var rt = CL.h("div", { cls: "cl-slate-r" }, row);
      CL.h("div", { cls: "cl-slate-d" }, rt, o.desc);
      CL.h("div", { cls: "cl-slate-n" }, rt, (o.kind === "call" ? "call audio from the same take \u00b7 " : "silent \u00b7 ") + (o.to - o.from).toFixed(1) + " s");
      var bar = CL.h("div", { cls: "cl-slate-bar" }, sl), fill = CL.h("div", { cls: "cl-slate-fill", style: "background:" + col }, bar);
      var tc = CL.h("div", { cls: "cl-slate-tc cl-mono" }, sl);
      var len = o.to - o.from, clock = CL.state({ t: 0 }, function (s) { tc.textContent = s.t.toFixed(1).padStart(4, "0") + " / " + len.toFixed(1) + " s"; });
      gsap.set(fill, { scaleX: 0, transformOrigin: "0 50%" });
      tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: len, ease: "none", immediateRender: false }, K.T(o.from));
      tl.fromTo(clock, { t: 0 }, { t: len, duration: len, ease: "none", immediateRender: false }, K.T(o.from));
      gsap.set(sl, { opacity: 0 });
      tl.set(sl, { opacity: 1 }, K.T(o.slateFrom != null ? o.slateFrom : o.from));
      tl.set(sl, { opacity: 0 }, K.T(o.slateTo != null ? o.slateTo : o.to));
      g.slate = sl;
      return g;
    };
    // Per-word reveal of a text element: words start hidden and land at the given times.
    K.words = function (el, text, times, opt) {
      opt = opt || {};
      el.textContent = "";
      var ws = text.split(" ").map(function (w, i) {
        var s = CL.h("span", { cls: "cl-w" }, el, w);
        if (i < text.split(" ").length - 1) el.appendChild(document.createTextNode(" "));
        return s;
      });
      ws.forEach(function (s, i) {
        var t = Array.isArray(times) ? times[i] : times + i * (opt.gap || 0.12);
        gsap.set(s, { opacity: 0, filter: "blur(" + (opt.blur || 4) + "px)", y: opt.y || 0 });
        tl.to(s, { opacity: 1, filter: "blur(0px)", y: 0, duration: opt.dur || 0.22, ease: "power2.out" }, K.T(t));
      });
      return ws;
    };
    return K;
  };
})();
