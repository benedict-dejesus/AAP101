/* Movement Studio engine, ported from Sir Kito's Art-Styles app
   (src/engine/classify.ts, src/features/studio/Studio.tsx). Data comes from
   assets/movement-data.js. The server re-runs the same maths in AnswerKey.gs
   before the Lesson 4 workshop counts as done. */
(function () {
  'use strict';
  var D = window.MOVEMENT_DATA;
  var DIMS = D.dimensions, MOVES = D.movements;
  var TAU = 9;
  var byId = {};
  MOVES.forEach(function (m) { byId[m.id] = m; });

  function weightedDistance(v, m) {
    var sum = 0, wsum = 0;
    DIMS.forEach(function (d) { var x = v[d] - m.signature[d]; sum += m.weights[d] * x * x; wsum += m.weights[d]; });
    return Math.sqrt(sum / wsum);
  }

  function rank(v) {
    var ds = MOVES.map(function (m) { return { movement: m.id, d: weightedDistance(v, m) }; });
    var min = Math.min.apply(null, ds.map(function (x) { return x.d; }));
    var es = ds.map(function (x) { return { movement: x.movement, e: Math.exp(-(x.d - min) / TAU) }; });
    var tot = es.reduce(function (s, x) { return s + x.e; }, 0);
    return es.map(function (x) { return { movement: x.movement, probability: x.e / tot }; })
             .sort(function (a, b) { return b.probability - a.probability; });
  }

  function lowerFirst(s) { return s.charAt(0).toLowerCase() + s.slice(1); }

  /* Which knob does the most to make these settings look like the leader. */
  function explain(v, leaderId) {
    var leader = byId[leaderId], others = MOVES.filter(function (m) { return m.id !== leaderId; });
    function score(d) {
      var toLeader = Math.abs(v[d] - leader.signature[d]);
      var avg = others.reduce(function (s, m) { return s + Math.abs(v[d] - m.signature[d]); }, 0) / others.length;
      return (avg - toLeader) * leader.weights[d];
    }
    var best = null;
    DIMS.forEach(function (d) { var s = score(d); if (!best || s > best.score) best = { dimension: d, score: s }; });
    if (!best || best.score <= 0) return null;
    var trait = null;
    leader.traits.forEach(function (t) { if (!trait && t.dimension === best.dimension) trait = t; });
    return { dimension: best.dimension,
             text: trait ? trait.label + ' is the strongest signal here — ' + lowerFirst(trait.detail)
                         : 'Your setting for this control sits close to ' + leader.name + '’s signature.' };
  }

  function classify(v) {
    var ranked = rank(v);
    return { ranked: ranked, explanation: ranked.length ? explain(v, ranked[0].movement) : null };
  }

  function probabilityOf(v, id) {
    var r = rank(v);
    for (var i = 0; i < r.length; i++) if (r[i].movement === id) return r[i].probability;
    return 0;
  }

  /* How closely the painting matches one movement: 100% on its own settings,
     PER_POINT % off for each point of weighted distance. Within 80% match a
     movement always leads the meter (measured: every movement leads out to a
     distance of 11 or more; 80% is a distance of 10), so the two never disagree. */
  var MATCH = 80, PER_POINT = 2, ZONE = 24;
  function match(v, id) { return Math.max(0, 100 - PER_POINT * weightedDistance(v, byId[id])); }

  function reached(v, id) { return rank(v)[0].movement === id && match(v, id) >= MATCH; }

  /* The 24-point zone shown for one knob of one movement. It holds the
     movement's own value, but off-centre (4–9 points, toward the middle of the
     slider), so the zone never reads as the answer. */
  function zone(id, d) {
    var aim = byId[id].signature[d], h = 0, s = id + '/' + d;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var c = aim + (aim < 50 ? 1 : -1) * (4 + h % 6);
    var low = Math.max(0, Math.min(100 - ZONE, Math.round(c - ZONE / 2)));
    return { aim: aim, low: low, high: low + ZONE };
  }

  /* A challenge, so a hint gives ONE knob: the one that matters most and is
     still outside its zone (weighted gap), its direction, and its zone. It
     never states the value. Moving the knob into its zone only ever raises the
     match, so following a hint can never make things worse. */
  function hint(v, id) {
    if (reached(v, id)) return null;
    var m = byId[id], best = null;
    DIMS.forEach(function (d) {
      var z = zone(id, d);
      if (v[d] >= z.low && v[d] <= z.high) return;
      var gap = m.signature[d] - v[d], score = m.weights[d] * gap * gap;
      if (!best || score > best.score) best = { dimension: d, score: score, gap: gap, z: z };
    });
    if (!best) return null;
    var d = best.dimension, trait = null;
    m.traits.forEach(function (t) { if (!trait && t.dimension === d) trait = t; });
    var move = (best.gap > 0 ? 'Raise ' : 'Lower ') + D.labels[d] + ' into the shaded zone.';
    return { dimension: d, dir: best.gap > 0 ? 1 : -1, aim: best.z.aim, low: best.z.low, high: best.z.high,
             text: trait ? move + ' ' + m.name + ': ' + trait.detail : move };
  }

  /* A human phrase rather than a bare number (Art-Styles Studio.tsx valueText). */
  function valueText(d, v) {
    var label = D.labels[d];
    var band = v < 20 ? 'almost none' : v < 45 ? 'low' : v < 70 ? 'moderate' : v < 88 ? 'high' : 'extreme';
    var p = {
      colorIntensity: v > 70 ? 'colour has left the motif' : v > 45 ? 'heightened but believable' : 'muted and observed',
      brushVisibility: v > 60 ? 'strokes clearly separate' : v > 30 ? 'some facture visible' : 'surface blended smooth',
      abstraction: v > 70 ? 'subject no longer recoverable' : v > 40 ? 'form simplified' : 'fully representational',
      realityDistortion: v > 60 ? 'proportion badly warped' : v > 30 ? 'noticeably bent' : 'proportion held true',
      emotion: v > 70 ? 'agitated and tilting' : v > 40 ? 'some tension' : 'calm and even',
      fragmentation: v > 60 ? 'broken into interlocking planes' : v > 30 ? 'beginning to facet' : 'forms continuous',
      dreamLogic: v > 60 ? 'physically impossible' : v > 30 ? 'something is off' : 'entirely plausible',
      graphicRepetition: v > 65 ? 'printed, outlined, repeated' : v > 35 ? 'flattening toward print' : 'painterly'
    };
    return label + ': ' + v + ', ' + band + ' — ' + p[d];
  }

  /* The note that appears the moment a knob crosses its line (Studio.tsx thresholdNote). */
  var NOTES = {
    brushVisibility: [65, 'Visible separate strokes are the single most Impressionist move.'],
    colorIntensity: [80, 'Colour this intense has stopped describing anything — that is Fauvism’s central claim.'],
    realityDistortion: [60, 'You are bending form itself. That is what separates Expressionism from Fauvism.'],
    fragmentation: [65, 'Fragmenting into planes increases Cubist character — but keep the subject findable.'],
    abstraction: [75, 'Past this point the subject stops being recoverable, and you have left Cubism for abstraction.'],
    dreamLogic: [60, 'Impossible facts rendered calmly: the Surrealist recipe.'],
    graphicRepetition: [70, 'Flat, outlined and repeated — the surface is now printed rather than painted.'],
    emotion: [75, 'Agitated handling of an ordinary scene is the Expressionist signature.']
  };
  function thresholdNote(d, from, to) {
    var n = NOTES[d];
    return n && from < n[0] && to >= n[0] ? n[1] : null;
  }

  /* ── Artwork renderer: port of Art-Styles src/engine/parametric.tsx and
        svg-utils.ts, same constants and seeds, emitting SVG markup. ── */
  var W = 400, H = 400;
  function t(n) { return n / 100; }
  function rnd(n) { return Math.round(n * 100) / 100; }

  /* mulberry32, as in Art-Styles. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Art-Styles writes colours as oklch(); older Android browsers cannot draw
     that, so convert to rgb() here (OKLab → linear sRGB → sRGB). */
  function oklch(L, C, h, alpha) {
    var l = L / 100, hr = h * Math.PI / 180, A = C * Math.cos(hr), B = C * Math.sin(hr);
    var l_ = l + 0.3963377774 * A + 0.2158037573 * B, m_ = l - 0.1055613458 * A - 0.0638541728 * B, s_ = l - 0.0894841775 * A - 1.2914855480 * B;
    var L3 = l_ * l_ * l_, M3 = m_ * m_ * m_, S3 = s_ * s_ * s_;
    var lin = [4.0767416621 * L3 - 3.3077115913 * M3 + 0.2309699292 * S3,
               -1.2684380046 * L3 + 2.6097574011 * M3 - 0.3413193965 * S3,
               -0.0041960863 * L3 - 0.7034186147 * M3 + 1.7076147010 * S3];
    var c = lin.map(function (x) {
      var g = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(1, g)) * 255);
    });
    return alpha === undefined ? 'rgb(' + c.join(',') + ')' : 'rgba(' + c.join(',') + ',' + alpha + ')';
  }

  function resolve(trueHue, baseChroma, baseL, v, seed) {
    var r = rng(seed), intensity = t(v.colorIntensity);
    var drift = Math.max(0, intensity - 0.45) * 2;
    var hue = trueHue + (r() - 0.5) * 300 * drift;
    var chroma = baseChroma * (0.25 + intensity * 1.9);
    var spread = (r() - 0.5) * t(v.emotion) * 34;
    var lightness = Math.max(12, Math.min(96, baseL + spread));
    return oklch(Number(lightness.toFixed(1)), Number(Math.min(0.34, chroma).toFixed(3)), ((hue % 360) + 360) % 360);
  }

  function warp(points, v, seed) {
    var d = t(v.realityDistortion) + t(v.dreamLogic) * 0.4;
    if (d < 0.08) return points;
    var phase = rng(seed)() * Math.PI * 2;
    return points.map(function (p) {
      return { x: p.x + Math.sin((p.y / H) * 6 + phase) * 42 * d, y: p.y + Math.cos((p.x / W) * 5 + phase) * 30 * d };
    });
  }

  function simplify(points, v) {
    var a = t(v.abstraction);
    if (a < 0.35 || points.length <= 4) return points;
    var keep = Math.max(3, Math.round(points.length * (1 - (a - 0.35) * 1.3))), stride = points.length / keep, out = [];
    for (var i = 0; i < keep; i++) out.push(points[Math.floor(i * stride)]);
    return out;
  }

  function polygon(points) { return points.map(function (p) { return rnd(p.x) + ',' + rnd(p.y); }).join(' '); }

  function strokeField(o) {
    var r = rng(o.seed), out = [], lv = o.lengthVary === undefined ? 0.4 : o.lengthVary, av = o.angleVary === undefined ? 0.35 : o.angleVary;
    for (var i = 0; i < o.count; i++) {
      var cx = o.x + r() * o.w, cy = o.y + r() * o.h;
      var angle = o.angle + (r() - 0.5) * av * Math.PI;
      var len = o.length * (1 + (r() - 0.5) * 2 * lv);
      var dx = (Math.cos(angle) * len) / 2, dy = (Math.sin(angle) * len) / 2;
      if (o.curve) {
        var bow = (r() - 0.5) * o.curve;
        out.push('M' + rnd(cx - dx) + ' ' + rnd(cy - dy) + 'Q' + rnd(cx - dy * bow) + ' ' + rnd(cy + dx * bow) + ' ' + rnd(cx + dx) + ' ' + rnd(cy + dy));
      } else {
        out.push('M' + rnd(cx - dx) + ' ' + rnd(cy - dy) + 'L' + rnd(cx + dx) + ' ' + rnd(cy + dy));
      }
    }
    return out;
  }

  function facet(points, depth, seed) {
    var r = rng(seed);
    function centroid(poly) {
      return { x: poly.reduce(function (s, p) { return s + p.x; }, 0) / poly.length, y: poly.reduce(function (s, p) { return s + p.y; }, 0) / poly.length };
    }
    function split(poly, level) {
      if (level <= 0 || poly.length < 3) return [poly];
      var c = centroid(poly), angle = r() * Math.PI, nx = Math.cos(angle), ny = Math.sin(angle);
      var ox = c.x + (r() - 0.5) * 30, oy = c.y + (r() - 0.5) * 30;
      function side(p) { return (p.x - ox) * nx + (p.y - oy) * ny; }
      var left = [], right = [];
      for (var i = 0; i < poly.length; i++) {
        var a = poly[i], b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
        if (sa >= 0) left.push(a);
        if (sa <= 0) right.push(a);
        if ((sa > 0 && sb < 0) || (sa < 0 && sb > 0)) {
          var k = sa / (sa - sb), cut = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
          left.push(cut); right.push(cut);
        }
      }
      var out = [];
      if (left.length >= 3) out = out.concat(split(left, level - 1));
      if (right.length >= 3) out = out.concat(split(right, level - 1));
      return out.length ? out : [poly];
    }
    return split(points, depth);
  }

  function halftone(o) {
    var dots = [], row = 0;
    for (var cy = o.y; cy <= o.y + o.h; cy += o.spacing) {
      var off = row % 2 === 0 ? 0 : o.spacing / 2;
      for (var cx = o.x + off; cx <= o.x + o.w; cx += o.spacing) dots.push({ cx: rnd(cx), cy: rnd(cy), r: o.radius });
      row++;
    }
    return dots;
  }

  function agitate(points, amount, freq, seed) {
    var phase = rng(seed)() * Math.PI * 2;
    return points.map(function (p, i) {
      return { x: p.x + Math.sin(i * freq + phase) * amount, y: p.y + Math.cos(i * freq * 1.3 + phase) * amount * 0.6 };
    });
  }

  function blob(cx, cy, rx, ry, wobble, steps, seed) {
    var r = rng(seed), pts = [];
    for (var i = 0; i < steps; i++) {
      var a = (i / steps) * Math.PI * 2, k = 1 + (r() - 0.5) * wobble;
      pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
    }
    return pts;
  }

  function bounds(points) {
    var xs = points.map(function (p) { return p.x; }), ys = points.map(function (p) { return p.y; });
    var x = Math.min.apply(null, xs), y = Math.min.apply(null, ys);
    return { x: x, y: y, w: Math.max.apply(null, xs) - x, h: Math.max.apply(null, ys) - y };
  }

  function buildRegions(v) {
    var emotion = t(v.emotion);
    return [
      { id: 'sky', points: [{ x: -20, y: -20 }, { x: 420, y: -20 }, { x: 420, y: 244 }, { x: -20, y: 236 }], hue: 240, chroma: 0.055, lightness: 82, seed: 11 },
      { id: 'hills', points: [{ x: -20, y: 226 }, { x: 120, y: 210 }, { x: 250, y: 222 }, { x: 420, y: 208 }, { x: 420, y: 258 }, { x: -20, y: 268 }], hue: 160, chroma: 0.04, lightness: 62, seed: 22 },
      { id: 'ground', points: [{ x: -20, y: 250 }, { x: 420, y: 238 }, { x: 420, y: 420 }, { x: -20, y: 420 }], hue: 110, chroma: 0.075, lightness: 54, seed: 33 },
      { id: 'canopy', points: blob(132, 176, 74, 62, 0.22 + emotion * 0.3, 16, 44), hue: 140, chroma: 0.09, lightness: 42, seed: 44 },
      { id: 'trunk', points: [{ x: 122, y: 302 }, { x: 126, y: 200 }, { x: 144, y: 200 }, { x: 142, y: 302 }], hue: 60, chroma: 0.05, lightness: 32, seed: 55 }
    ].map(function (reg) { reg.points = simplify(warp(reg.points, v, reg.seed), v); return reg; });
  }

  /**
   * The Studio artwork as SVG markup for <svg viewBox="0 0 400 400">.
   * opts.lite halves the stroke counts and thins the halftone, for phones.
   * opts.id prefixes the clip-path ids so two drawings on a page never clash.
   */
  function render(v, opts) {
    opts = opts || {};
    var seed = 1, lite = !!opts.lite, pre = (opts.id || 'ms') + '-pc-';
    var less = function (n) { return lite ? Math.max(1, Math.round(n * 0.5)) : n; };
    var regions = buildRegions(v);
    var brush = t(v.brushVisibility), graphic = t(v.graphicRepetition), frag = t(v.fragmentation), dream = t(v.dreamLogic), emotion = t(v.emotion);
    var strokeStrength = Math.max(0, brush - graphic * 0.7);
    var outline = graphic > 0.55 ? '#141414' : 'none', outlineWidth = graphic > 0.55 ? 2 + graphic * 5 : 0;
    var tilt = (emotion - 0.35) * 9;
    var s = ['<g transform="rotate(' + tilt.toFixed(2) + ' 200 200)">',
             '<rect x="-60" y="-60" width="520" height="520" fill="' + resolve(240, 0.03, 88, v, seed) + '"/>'];

    regions.forEach(function (reg) {
      var fill = resolve(reg.hue, reg.chroma, reg.lightness, v, reg.seed + seed);
      var pieces = frag > 0.3 ? facet(reg.points, Math.round(1 + frag * 3.4), reg.seed + seed) : [reg.points];
      pieces.forEach(function (piece, i) {
        s.push('<polygon points="' + polygon(emotion > 0.6 ? agitate(piece, emotion * 9, 1.6, reg.seed + i) : piece) + '" fill="' +
               (frag > 0.3 ? resolve(reg.hue, reg.chroma, reg.lightness + (i % 3) * 7 - 7, v, reg.seed + i) : fill) + '" stroke="' +
               (frag > 0.3 ? oklch(35, 0.02, 90, 0.5) : outline) + '" stroke-width="' + (frag > 0.3 ? 0.8 : rnd(outlineWidth)) + '" stroke-linejoin="round"/>');
      });
      if (strokeStrength > 0.25) {
        var b = bounds(reg.points);
        strokeField({ x: b.x, y: b.y, w: b.w, h: b.h, count: less(Math.round(20 + strokeStrength * 110)), length: 20 - strokeStrength * 9,
                      angle: reg.id === 'canopy' ? 1.1 : 0.2, angleVary: 0.4 + emotion * 1.1, seed: reg.seed + 500 + seed, curve: 0.3 })
          .forEach(function (d, i) {
            s.push('<path d="' + d + '" stroke="' + resolve(reg.hue + (i % 3) * 18, reg.chroma, reg.lightness + ((i % 4) - 1.5) * 9, v, reg.seed + i) +
                   '" stroke-width="' + rnd(4 + strokeStrength * 6) + '" stroke-linecap="round" fill="none" opacity="' + rnd(0.55 + strokeStrength * 0.4) +
                   '" clip-path="url(#' + pre + reg.id + ')"/>');
          });
      }
      s.push('<clipPath id="' + pre + reg.id + '"><polygon points="' + polygon(reg.points) + '"/></clipPath>');
    });

    if (graphic > 0.6) {
      halftone({ x: 0, y: 0, w: 400, h: 230, spacing: lite ? 20 : 14, radius: 2.4 + graphic * 1.6 }).forEach(function (d) {
        s.push('<circle cx="' + d.cx + '" cy="' + d.cy + '" r="' + rnd(d.r) + '" fill="#141414" opacity="' + rnd((graphic - 0.6) * 0.9) + '"/>');
      });
    }
    if (dream > 0.35) {
      s.push('<ellipse cx="300" cy="140" rx="30" ry="30" fill="' + resolve(70, 0.09, 88, v, 77) + '" opacity="0.9"/>');
      s.push('<ellipse cx="300" cy="318" rx="26" ry="5" fill="' + oklch(30, 0.02, 60, 0.45) + '"/>');
      if (dream > 0.6) {
        s.push('<rect x="250" y="244" width="40" height="66" fill="' + resolve(40, 0.07, 46, v, 88) + '" stroke="' + oklch(30, 0.03, 50) + '" stroke-width="2"/>');
        s.push('<ellipse cx="92" cy="168" rx="16" ry="12" fill="' + resolve(20, 0.03, 62, v, 99) + '"/>');
      }
    }
    if (emotion > 0.7) {
      strokeField({ x: 0, y: 0, w: 400, h: 400, count: less(Math.round((emotion - 0.7) * 90)), length: 70, angle: 0.6, angleVary: 0.9, seed: 606 + seed })
        .forEach(function (d) { s.push('<path d="' + d + '" stroke="#161410" stroke-width="2.4" fill="none" opacity="0.45"/>'); });
    }
    if (graphic > 0.75) {
      s.push('<g transform="translate(210 60) scale(0.42)" opacity="0.95"><polygon points="' + polygon(blob(132, 176, 74, 62, 0.2, 14, 44)) + '" fill="' +
             resolve(140, 0.11, 46, v, 44) + '" stroke="#141414" stroke-width="9"/><rect x="122" y="200" width="22" height="102" fill="' +
             resolve(60, 0.06, 36, v, 55) + '" stroke="#141414" stroke-width="9"/></g>');
    }
    s.push('</g>');
    return s.join('');
  }

  /* A one-sentence description of the picture, for screen readers (describeVector). */
  function describe(v) {
    var p = [v.colorIntensity > 70 ? 'Intense, invented colour' : v.colorIntensity > 45 ? 'Heightened colour' : 'Muted, observed colour'];
    if (v.brushVisibility > 60) p.push('separate visible brushstrokes'); else if (v.brushVisibility < 25) p.push('a smooth surface with no visible touch');
    if (v.fragmentation > 55) p.push('form broken into angular facets');
    if (v.abstraction > 70) p.push('no recoverable subject');
    if (v.realityDistortion > 55) p.push('warped proportion');
    if (v.emotion > 70) p.push('an agitated, tilted composition');
    if (v.dreamLogic > 55) p.push('impossible floating objects');
    if (v.graphicRepetition > 65) p.push('flat printed colour with hard outlines');
    return 'A landscape. ' + p.join(', ') + '.';
  }

  function toArray(v) { return DIMS.map(function (d) { return v[d]; }); }
  function fromArray(a) { var v = {}; DIMS.forEach(function (d, i) { v[d] = a[i]; }); return v; }

  window.MovementStudio = {
    MATCH: MATCH, data: D, movement: function (id) { return byId[id]; }, match: match,
    classify: classify, probabilityOf: probabilityOf, reached: reached, hint: hint, zone: zone,
    valueText: valueText, thresholdNote: thresholdNote, toArray: toArray, fromArray: fromArray,
    VIEWBOX: '0 0 ' + W + ' ' + H, render: render, describe: describe
  };
})();
