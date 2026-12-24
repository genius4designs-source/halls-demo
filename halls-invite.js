/* ============================================================
   halls-invite.js — دعوات سوشيال ميديا من جوه شاشة تفاصيل الحجز
   كل حاجة أوفلاين: Canvas + Web Share. خلفيات من صور القاعة،
   زخارف فيكتور، وكل عنصر في الدعوة اختياري.
   ============================================================ */
(function () {
  'use strict';
  if (window.__hallsInviteLoaded) return;
  window.__hallsInviteLoaded = true;

  var STORE_KEY = 'halls-demo-store-v2';

  var HALLS = {
    palace: { name: 'القصر الذهبي', accent: '#D4AF37', soft: '#F3D98B', glow: 'rgba(212,175,55,.22)', ink: '#0A0805' },
    mirage: { name: 'الميراج VIP', accent: '#A98BFF', soft: '#DCCBFF', glow: 'rgba(123,75,214,.26)', ink: '#08060C' }
  };

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var PERIOD_AR = { morning: 'صباحاً', noon: 'ظهراً', afternoon: 'عصراً', sunset: 'مغرباً', evening: 'مساءً' };
  var SEG_AR = { cablecar: 'تليفريك', balcony: 'بلكونة', stage: 'مسرح', screen: 'شاشة' };
  var F = '"Plex Arabic", system-ui, "Noto Sans Arabic", Tahoma, sans-serif';

  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }

  function parseDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
    if (isNaN(d.getTime())) return null;
    return { day: DAYS[d.getDay()], date: ar(d.getDate()), month: MONTHS[d.getMonth()], year: ar(d.getFullYear()) };
  }

  function readStore() {
    try { var raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function currentBooking() {
    var coupleEl = document.querySelector('.halls-detail-couple');
    var head = document.querySelector('.halls-detail-head');
    if (!coupleEl || !head) return null;
    var couple = norm(coupleEl.textContent);
    var hallName = norm((document.querySelector('.halls-hallname') || {}).textContent);
    var list = (readStore() && readStore().bookings) || [];
    var found = list.filter(function (b) { return norm(b.couple) === couple; })[0];
    if (!found) {
      var phone = '';
      var facts = head.querySelectorAll('.halls-facts b');
      for (var i = 0; i < facts.length; i++) {
        var t = norm(facts[i].textContent);
        if (/^[0-9 ]{8,}$/.test(t)) { phone = t; break; }
      }
      if (phone) found = list.filter(function (b) { return norm(b.phone) === phone; })[0];
    }
    if (found) return found;
    if (!couple) return null;
    return { couple: couple, hallId: /ميراج/.test(hallName) ? 'mirage' : 'palace', date: null, periods: [], segments: [] };
  }

  function hallPhotos() {
    var out = [];
    function ok(im) {
      if (!im.src || out.indexOf(im.src) !== -1) return false;
      if (im.closest && im.closest('.halls-detail-top, .halls-brand, .halls-mark, .halls-avatar')) return false;
      var w = im.naturalWidth || 0, h = im.naturalHeight || 0;
      if (w < 480) return false;
      if (h && (w / h) < 1.1) return false;   // exclude square/portrait logos
      return true;
    }
    var scoped = document.querySelectorAll('.halls-photostrip img');
    for (var i = 0; i < scoped.length; i++) if (ok(scoped[i])) out.push(scoped[i].src);
    if (!out.length) {
      var all = document.querySelectorAll('img');
      for (var j = 0; j < all.length; j++) if (ok(all[j])) out.push(all[j].src);
    }
    return out.slice(0, 4);
  }

  function splitNames(couple) {
    var parts = norm(couple).split(/\s*&\s*|\s+و\s+/).filter(Boolean);
    var groom = parts[0] || '';
    var bride = parts.length > 1 ? parts.slice(1).join(' ') : '';
    function familyOf(full) {
      var w = norm(full).split(' ').filter(Boolean);
      return w.length > 1 ? w[w.length - 1] : '';
    }
    return { groom: groom, bride: bride, groomFamily: familyOf(groom), brideFamily: familyOf(bride) };
  }

  /* ---------------- drawing helpers ---------------- */
  function fitFont(ctx, text, maxW, size, weight) {
    var s = size;
    for (var i = 0; i < 40; i++) {
      ctx.font = weight + ' ' + s + 'px ' + F;
      if (ctx.measureText(text).width <= maxW) break;
      s -= Math.max(2, Math.round(s * 0.04));
      if (s < 22) break;
    }
    return s;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function diamond(ctx, x, y, r, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color; ctx.fillRect(-r / 2, -r / 2, r, r); ctx.restore();
  }

  /* ornament styles: each draws inside a box of height h, centered at (cx, cy) */
  var ORNAMENTS = {
    lines: function (ctx, cx, cy, w, color) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx - 18, cy);
      ctx.moveTo(cx + 18, cy); ctx.lineTo(cx + w / 2, cy);
      ctx.stroke();
      diamond(ctx, cx, cy, 9, color);
      ctx.restore();
    },
    flourish: function (ctx, cx, cy, w, color) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      var half = w / 2;
      [-1, 1].forEach(function (dir) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 10, cy);
        ctx.bezierCurveTo(cx + dir * half * 0.35, cy - 16, cx + dir * half * 0.62, cy + 14, cx + dir * half, cy - 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + dir * 22, cy + 1);
        ctx.bezierCurveTo(cx + dir * half * 0.42, cy + 12, cx + dir * half * 0.66, cy - 10, cx + dir * (half - 12), cy + 4);
        ctx.stroke();
      });
      diamond(ctx, cx, cy, 8, color);
      ctx.restore();
    },
    arch: function (ctx, cx, cy, w, color) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.7;
      var r = w * 0.19;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.35, r, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r * 0.35); ctx.lineTo(cx - r, cy + r * 0.9);
      ctx.moveTo(cx + r, cy + r * 0.35); ctx.lineTo(cx + r, cy + r * 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.5, cy + r * 0.9); ctx.lineTo(cx + r * 1.5, cy + r * 0.9);
      ctx.stroke();
      diamond(ctx, cx, cy - r * 0.35, 7, color);
      ctx.restore();
    },
    star: function (ctx, cx, cy, w, color) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.6;
      var r = w * 0.13;
      for (var pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (var k = 0; k < 4; k++) {
          var a = (Math.PI / 2) * k + (pass ? Math.PI / 4 : 0);
          var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.75, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  };


  /* ---------------- portrait frames ---------------- */
  function frameFor(id, th) {
    var P = {
      gold: { ring: '#E3C062', ring2: 'rgba(255,247,228,.55)', style: 'ornate' },
      noir: { ring: '#C7C7CE', ring2: 'rgba(199,199,206,.34)', style: 'slim' },
      pastel: { ring: '#B98A63', ring2: 'rgba(185,138,99,.42)', style: 'soft' },
      neutral: { ring: '#8FB2C6', ring2: 'rgba(143,178,198,.38)', style: 'slim' },
      hall: { ring: th.accent, ring2: 'rgba(255,255,255,.30)', style: 'ornate' },
      photo: { ring: '#F3E7C8', ring2: 'rgba(255,255,255,.42)', style: 'ornate' },
      softphoto: { ring: '#F3E7C8', ring2: 'rgba(255,255,255,.40)', style: 'ornate' },
      topphoto: { ring: '#F3E7C8', ring2: 'rgba(255,255,255,.40)', style: 'ornate' }
    };
    return P[id] || P.hall;
  }

  function drawPortrait(ctx, cx, cy, r, img, fr, k) {
    ctx.save();

    // soft dark halo so the frame reads on any background
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 18 * k;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.arc(cx, cy, r + 4 * k, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath();
    ctx.save(); ctx.clip();
    if (img) {
      var s = Math.max((2 * r) / img.width, (2 * r) / img.height);
      var dw = img.width * s, dh = img.height * s;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }
    ctx.restore();

    if (fr.style === 'ornate') {
      // double ring + cardinal diamonds + a small crown of dots at the bottom
      ctx.lineWidth = 3 * k; ctx.strokeStyle = fr.ring;
      ctx.beginPath(); ctx.arc(cx, cy, r + 7 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.1 * k; ctx.strokeStyle = fr.ring2;
      ctx.beginPath(); ctx.arc(cx, cy, r + 16 * k, 0, Math.PI * 2); ctx.stroke();
      [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(function (d) {
        diamond(ctx, cx + d[0] * (r + 16 * k), cy + d[1] * (r + 16 * k), 4.6 * k, fr.ring);
      });
      [-0.34, 0, 0.34].forEach(function (o) {
        ctx.beginPath();
        ctx.arc(cx + o * r, cy + r * 0.94 + 15 * k, 1.9 * k, 0, Math.PI * 2);
        ctx.fillStyle = fr.ring; ctx.fill();
      });
    } else if (fr.style === 'slim') {
      // one hairline, set wide off the photo
      ctx.lineWidth = 1.3 * k; ctx.strokeStyle = fr.ring;
      ctx.beginPath(); ctx.arc(cx, cy, r + 13 * k, 0, Math.PI * 2); ctx.stroke();
    } else {
      // soft: two close thin rings, gentle and warm
      ctx.lineWidth = 1.8 * k; ctx.strokeStyle = fr.ring;
      ctx.beginPath(); ctx.arc(cx, cy, r + 5 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1 * k; ctx.strokeStyle = fr.ring2;
      ctx.beginPath(); ctx.arc(cx, cy, r + 11 * k, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- background themes ---------------- */
  function themeFor(id, hall) {
    var T = {
      photo: { ink: hall.ink, accent: hall.accent, soft: hall.soft, text: '#F8F4EB', sub: 'rgba(245,241,232,.78)', sub2: 'rgba(245,241,232,.64)', sub3: 'rgba(245,241,232,.50)', frame: 'rgba(255,255,255,.14)', light: false },
      softphoto: { ink: hall.ink, accent: hall.accent, soft: hall.soft, text: '#F8F4EB', sub: 'rgba(245,241,232,.78)', sub2: 'rgba(245,241,232,.64)', sub3: 'rgba(245,241,232,.50)', frame: 'rgba(255,255,255,.14)', light: false },
      topphoto: { ink: hall.ink, accent: hall.accent, soft: hall.soft, text: '#F8F4EB', sub: 'rgba(245,241,232,.78)', sub2: 'rgba(245,241,232,.64)', sub3: 'rgba(245,241,232,.50)', frame: 'rgba(255,255,255,.14)', light: false },
      hall: { ink: hall.ink, accent: hall.accent, soft: hall.soft, text: '#F8F4EB', sub: 'rgba(245,241,232,.78)', sub2: 'rgba(245,241,232,.64)', sub3: 'rgba(245,241,232,.50)', frame: 'rgba(255,255,255,.14)', light: false },
      noir: { ink: '#0B0B0C', accent: '#C7C7CE', soft: '#EFEFF2', text: '#F7F7F8', sub: 'rgba(247,247,248,.72)', sub2: 'rgba(247,247,248,.58)', sub3: 'rgba(247,247,248,.42)', frame: 'rgba(255,255,255,.14)', light: false },
      gold: { ink: '#140E05', accent: '#E3C062', soft: '#F6E1A4', text: '#FFF7E4', sub: 'rgba(255,247,228,.80)', sub2: 'rgba(255,247,228,.66)', sub3: 'rgba(255,247,228,.50)', frame: 'rgba(227,192,98,.35)', light: false },
      pastel: { ink: '#FBF5EE', accent: '#B98A63', soft: '#8E5F3C', text: '#2B2320', sub: 'rgba(43,35,32,.74)', sub2: 'rgba(43,35,32,.60)', sub3: 'rgba(43,35,32,.46)', frame: 'rgba(43,35,32,.18)', light: true },
      neutral: { ink: '#14181C', accent: '#8FB2C6', soft: '#CFE1EB', text: '#F2F6F8', sub: 'rgba(242,246,248,.74)', sub2: 'rgba(242,246,248,.60)', sub3: 'rgba(242,246,248,.44)', frame: 'rgba(207,225,235,.28)', light: false }
    };
    return T[id] || T.hall;
  }

  function paintThemeBg(ctx, W, H, id, th, hall) {
    if (id === 'hall') {
      var g0 = ctx.createRadialGradient(W / 2, H * 0.18, 20, W / 2, H * 0.18, H * 0.65);
      g0.addColorStop(0, hall.glow); g0.addColorStop(0.62, 'rgba(0,0,0,0)');
      ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
      return;
    }
    var g;
    if (id === 'noir') {
      g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#141416'); g.addColorStop(0.55, '#0C0C0D'); g.addColorStop(1, '#08080A');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var r = ctx.createRadialGradient(W / 2, H * 0.30, 20, W / 2, H * 0.30, H * 0.6);
      r.addColorStop(0, 'rgba(255,255,255,.06)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
    } else if (id === 'gold') {
      g = ctx.createRadialGradient(W / 2, H * 0.22, 20, W / 2, H * 0.22, H * 0.85);
      g.addColorStop(0, '#3A2A0C'); g.addColorStop(0.45, '#1D1408'); g.addColorStop(1, '#0D0903');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (id === 'pastel') {
      g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#FDF8F2'); g.addColorStop(0.5, '#F7EDE3'); g.addColorStop(1, '#F2E4D6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var p = ctx.createRadialGradient(W * 0.78, H * 0.16, 20, W * 0.78, H * 0.16, H * 0.5);
      p.addColorStop(0, 'rgba(226,190,166,.45)'); p.addColorStop(1, 'rgba(226,190,166,0)');
      ctx.fillStyle = p; ctx.fillRect(0, 0, W, H);
    } else if (id === 'neutral') {
      g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1B2229'); g.addColorStop(0.55, '#141A20'); g.addColorStop(1, '#0F1418');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var n = ctx.createRadialGradient(W * 0.25, H * 0.18, 20, W * 0.25, H * 0.18, H * 0.55);
      n.addColorStop(0, 'rgba(143,178,198,.18)'); n.addColorStop(1, 'rgba(143,178,198,0)');
      ctx.fillStyle = n; ctx.fillRect(0, 0, W, H);
    }
  }

  /* ---------------- invitation renderer ---------------- */
  function drawInvite(canvas, cfg) {
    var W = cfg.w, H = cfg.h;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var hall = HALLS[cfg.hallId] || HALLS.palace;
    var isStory = H > 1500;
    var k = isStory ? 1.12 : 1;
    var o = cfg.opts;
    var themeId = cfg.theme || 'hall';
    var th = themeFor(themeId, hall);
    var photo = cfg.photoImg;

    ctx.fillStyle = th.ink;
    ctx.fillRect(0, 0, W, H);

    if (photo && (themeId === 'photo' || themeId === 'softphoto' || themeId === 'topphoto')) {
      var pw = photo.width, ph = photo.height;
      var isTop = themeId === 'topphoto';
      var scale = Math.max(W / pw, (isTop ? H * 0.46 : H) / ph);
      var dw = pw * scale, dh = ph * scale;
      var dx = (W - dw) / 2;
      var dy = isTop ? 0 : (H - dh) / 2;
      ctx.save();
      if (themeId === 'softphoto') ctx.filter = 'blur(7px) saturate(1.05)';
      ctx.drawImage(photo, dx, dy, dw, dh);
      ctx.restore();

      var grad = ctx.createLinearGradient(0, 0, 0, H);
      if (isTop) {
        grad.addColorStop(0, 'rgba(10,8,5,.42)');
        grad.addColorStop(0.28, 'rgba(10,8,5,.58)');
        grad.addColorStop(0.50, 'rgba(10,8,5,.94)');
        grad.addColorStop(1, th.ink);
      } else if (themeId === 'softphoto') {
        grad.addColorStop(0, 'rgba(10,8,5,.82)');
        grad.addColorStop(0.5, 'rgba(10,8,5,.88)');
        grad.addColorStop(1, 'rgba(10,8,5,.93)');
      } else {
        grad.addColorStop(0, 'rgba(10,8,5,.74)');
        grad.addColorStop(0.42, 'rgba(10,8,5,.64)');
        grad.addColorStop(0.72, 'rgba(10,8,5,.82)');
        grad.addColorStop(1, 'rgba(10,8,5,.94)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else {
      paintThemeBg(ctx, W, H, themeId, th, hall);
    }

    // vignette
    var v = ctx.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, th.light ? 'rgba(90,60,40,.10)' : 'rgba(0,0,0,.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);

    // ---- block layout (optional elements, auto spacing) ----
    var blocks = [];
    var names = cfg.names;

    if (o.hallTop) blocks.push({ h: 36 * k, gap: 4 * k, draw: function (y) {
      ctx.fillStyle = th.soft; ctx.font = '700 ' + Math.round(30 * k) + 'px ' + F;
      ctx.fillText(hall.name, W / 2, y + 29 * k);
    }});

    if (o.ornament && o.ornament !== 'none') blocks.push({ h: 36 * k, gap: 10 * k, draw: function (y) {
      ORNAMENTS[o.ornament](ctx, W / 2, y + 18 * k, 300 * k, th.accent);
    }});

    if (o.title && cfg.title) {
      var ts = fitFont(ctx, cfg.title, W - 220, 46 * k, '700');
      blocks.push({ h: ts * 1.25, gap: 18 * k, draw: function (y) {
        ctx.fillStyle = th.soft; ctx.font = '700 ' + ts + 'px ' + F;
        ctx.fillText(cfg.title, W / 2, y + ts * 0.95);
      }});
    }

    if (o.photos && cfg.portraits && cfg.portraits.length) {
      var plist = cfg.portraits.slice(0, 2);
      var pn = plist.length;
      var pd = (pn === 2 ? 226 : 292) * k;
      var pfr = frameFor(themeId, th);
      var pgap = 58 * k;
      var ppad = 22 * k;
      blocks.push({ h: pd + ppad * 2, gap: 24 * k, draw: function (y) {
        var cy = y + ppad + pd / 2;
        var totalW = pn === 2 ? (pd * 2 + pgap) : pd;
        for (var pi = 0; pi < pn; pi++) {
          var cx = W / 2 + totalW / 2 - pd / 2 - pi * (pd + pgap);
          drawPortrait(ctx, cx, cy, pd / 2, plist[pi], pfr, k);
        }
      }});
    }

    if (o.names) {
      if (cfg.mode === 'couple') {
        var sz = Math.min(
          fitFont(ctx, names.groom, W - 200, 100 * k, '700'),
          fitFont(ctx, names.bride, W - 200, 100 * k, '700')
        );
        blocks.push({ h: sz * 2.4, gap: 10 * k, draw: function (y) {
          ctx.font = '700 ' + sz + 'px ' + F; ctx.fillStyle = th.text;
          ctx.fillText(names.groom, W / 2, y + sz * 0.8);
          if (o.ornament && o.ornament !== 'none') ORNAMENTS[o.ornament](ctx, W / 2, y + sz * 1.2, 140 * k, th.accent);
          ctx.font = '700 ' + sz + 'px ' + F; ctx.fillStyle = th.text;
          ctx.fillText(names.bride, W / 2, y + sz * 2.15);
        }});
      } else if (cfg.mode === 'families') {
        var f1 = 'عائلة ' + (names.groomFamily || '');
        var f2 = names.brideFamily ? 'وعائلة ' + names.brideFamily : '';
        var fsz = Math.min(
          fitFont(ctx, f1, W - 200, 90 * k, '700'),
          f2 ? fitFont(ctx, f2, W - 200, 90 * k, '700') : 90 * k
        );
        blocks.push({ h: f2 ? fsz * 2.25 : fsz * 1.1, gap: 10 * k, draw: function (y) {
          ctx.font = '700 ' + fsz + 'px ' + F; ctx.fillStyle = th.text;
          ctx.fillText(f1, W / 2, y + fsz * 0.85);
          if (f2) ctx.fillText(f2, W / 2, y + fsz * 0.85 + fsz * 1.3);
        }});
      } else {
        var os = fitFont(ctx, names.groom, W - 200, 104 * k, '700');
        blocks.push({ h: os * 1.1, gap: 10 * k, draw: function (y) {
          ctx.font = '700 ' + os + 'px ' + F; ctx.fillStyle = th.text;
          ctx.fillText(names.groom, W / 2, y + os * 0.85);
        }});
      }
    }

    if (o.tagline && cfg.tagline) {
      var tgs = fitFont(ctx, cfg.tagline, W - 200, 28 * k, '400');
      blocks.push({ h: tgs * 1.3, gap: 16 * k, draw: function (y) {
        ctx.fillStyle = th.sub; ctx.font = '400 ' + tgs + 'px ' + F;
        ctx.fillText(cfg.tagline, W / 2, y + tgs);
      }});
    }

    if (o.date && cfg.dateText) blocks.push({ h: 56 * k, gap: 30 * k, draw: function (y) {
      ctx.fillStyle = th.soft; ctx.font = '600 ' + Math.round(44 * k) + 'px ' + F;
      ctx.fillText(cfg.dateText, W / 2, y + 42 * k);
    }});

    if (o.period && cfg.periodText) blocks.push({ h: 34 * k, gap: 8 * k, draw: function (y) {
      ctx.fillStyle = th.sub2; ctx.font = '400 ' + Math.round(27 * k) + 'px ' + F;
      ctx.fillText(cfg.periodText, W / 2, y + 25 * k);
    }});

    if (o.segments && cfg.segmentsText) blocks.push({ h: 32 * k, gap: 6 * k, draw: function (y) {
      ctx.fillStyle = th.sub3; ctx.font = '400 ' + Math.round(23 * k) + 'px ' + F;
      ctx.fillText(cfg.segmentsText, W / 2, y + 23 * k);
    }});

    if (o.ornamentBottom && o.ornament && o.ornament !== 'none') blocks.push({ h: 36 * k, gap: 34 * k, draw: function (y) {
      ORNAMENTS[o.ornament](ctx, W / 2, y + 18 * k, 220 * k, th.accent);
    }});

    if (o.hallBottom) blocks.push({ h: 34 * k, gap: 10 * k, draw: function (y) {
      ctx.fillStyle = th.text; ctx.font = '700 ' + Math.round(30 * k) + 'px ' + F;
      ctx.fillText(hall.name, W / 2, y + 27 * k);
    }});

    if (o.location) blocks.push({ h: 32 * k, gap: 6 * k, draw: function (y) {
      ctx.fillStyle = th.sub2; ctx.font = '400 ' + Math.round(24 * k) + 'px ' + F;
      ctx.fillText('أبو الشيخ — السويس', W / 2, y + 24 * k);
    }});


    var total = 0;
    for (var i0 = 0; i0 < blocks.length; i0++) total += blocks[i0].h + (i0 ? blocks[i0].gap : 0);
    var startY = Math.max(90, (H - total) / 2);
    if (cfg.theme === 'topphoto' && photo) startY = Math.max(startY, H * 0.45);

    // scrim behind the text for readability over photos
    if (photo && (cfg.theme === 'photo' || cfg.theme === 'softphoto' || cfg.theme === 'topphoto')) {
      var sc = ctx.createRadialGradient(W / 2, startY + total / 2, 30, W / 2, startY + total / 2, Math.max(W * 0.62, total * 0.85));
      sc.addColorStop(0, 'rgba(8,6,4,.62)');
      sc.addColorStop(0.62, 'rgba(8,6,4,.38)');
      sc.addColorStop(1, 'rgba(8,6,4,0)');
      ctx.fillStyle = sc;
      ctx.fillRect(0, 0, W, H);
    }

    // frame
    ctx.strokeStyle = th.frame; ctx.lineWidth = 1.4;
    roundRect(ctx, 40, 40, W - 80, H - 80, 24); ctx.stroke();
    ctx.save(); ctx.globalAlpha = .62; ctx.strokeStyle = th.accent; ctx.lineWidth = 1.6;
    roundRect(ctx, 58, 58, W - 116, H - 116, 18); ctx.stroke(); ctx.restore();
    var inset = 58;
    [[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]].forEach(function (pt) {
      diamond(ctx, pt[0], pt[1], 10, th.accent);
    });

    ctx.textAlign = 'center';
    ctx.direction = 'rtl';


    ctx.textAlign = 'center';
    ctx.direction = 'rtl';

    var y = startY;
    for (var b = 0; b < blocks.length; b++) {
      if (b) y += blocks[b].gap;
      blocks[b].draw(y);
      y += blocks[b].h;
    }
    return canvas;
  }

  /* ---------------- UI ---------------- */
  var CSS = [
    '.hvi-overlay{position:fixed;inset:0;background:rgba(0,0,0,.74);backdrop-filter:blur(6px);z-index:99999;display:flex;align-items:flex-end;justify-content:center;}',
    '.hvi-sheet{width:100%;max-width:540px;max-height:94vh;overflow:auto;background:#111014;border:1px solid rgba(212,175,55,.35);border-radius:22px 22px 0 0;padding:16px 14px calc(16px + env(safe-area-inset-bottom));color:#F5F1E8;font-family:"Plex Arabic",system-ui,sans-serif;direction:rtl;}',
    '.hvi-sheet *{box-sizing:border-box;}',
    '.hvi-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}',
    '.hvi-title{font-size:18px;font-weight:700;}',
    '.hvi-x{background:none;border:0;color:#B9B2A6;font-size:26px;line-height:1;padding:4px 8px;cursor:pointer;}',
    '.hvi-lab{font-size:12.5px;color:#A79F92;margin:12px 2px 6px;font-weight:600;}',
    '.hvi-opt{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:right;background:#191820;border:1px solid #2A2833;border-radius:14px;padding:11px 13px;margin-bottom:7px;color:#F5F1E8;font-family:inherit;font-size:14.5px;cursor:pointer;}',
    '.hvi-opt.is-on{border-color:#D4AF37;background:#221E14;box-shadow:0 0 0 1px rgba(212,175,55,.35) inset;}',
    '.hvi-opt:disabled{opacity:.45;cursor:not-allowed;}',
    '.hvi-opt .hvi-dot{width:17px;height:17px;border-radius:50%;border:2px solid #4A4655;flex:none;margin-top:3px;}',
    '.hvi-opt.is-on .hvi-dot{border-color:#D4AF37;background:#D4AF37;}',
    '.hvi-opt b{display:block;font-weight:700;font-size:14.5px;}',
    '.hvi-opt span{display:block;font-size:12px;color:#A79F92;margin-top:2px;}',
    '.hvi-input{width:100%;background:#191820;border:1px solid #2A2833;border-radius:12px;padding:12px 14px;color:#F5F1E8;font-family:inherit;font-size:15px;outline:none;}',
    '.hvi-input:focus{border-color:#D4AF37;}',
    '.hvi-presets{margin-top:7px;}',
    '.hvi-presets .hvi-chip{min-width:auto;flex:1 1 auto;font-size:12px;padding:8px 10px;}',
    '.hvi-chips{display:flex;gap:7px;flex-wrap:wrap;}',
    '.hvi-chip{flex:1 1 auto;min-width:calc(50% - 4px);background:#191820;border:1px solid #2A2833;border-radius:12px;padding:10px 8px;color:#F5F1E8;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;text-align:center;}',
    '.hvi-chip.is-on{border-color:#D4AF37;background:#221E14;}',
    '.hvi-chip small{display:block;font-weight:400;color:#8E877B;font-size:10.5px;margin-top:2px;}',
    '.hvi-togs{display:flex;gap:7px;flex-wrap:wrap;}',
    '.hvi-tog{flex:1 1 auto;min-width:calc(50% - 4px);display:flex;align-items:center;gap:8px;background:#191820;border:1px solid #2A2833;border-radius:12px;padding:10px 11px;color:#F5F1E8;font-family:inherit;font-size:13px;cursor:pointer;text-align:right;}',
    '.hvi-tog.is-on{border-color:#D4AF37;background:#221E14;}',
    '.hvi-tog .hvi-box{width:17px;height:17px;border-radius:5px;border:2px solid #4A4655;flex:none;position:relative;}',
    '.hvi-tog.is-on .hvi-box{border-color:#D4AF37;background:#D4AF37;}',
    '.hvi-tog.is-on .hvi-box:after{content:"";position:absolute;left:4px;top:1px;width:5px;height:9px;border:2px solid #151004;border-top:0;border-right:0;transform:rotate(-45deg);}',
    '.hvi-photos{display:flex;gap:9px;}',
    '.hvi-slot{position:relative;flex:1;height:104px;border:1px dashed #3A3744;border-radius:14px;background:#191820;display:flex;align-items:center;justify-content:center;overflow:hidden;}',
    '.hvi-slot.has{border-style:solid;border-color:#D4AF37;}',
    '.hvi-add{width:100%;height:100%;background:none;border:0;color:#A79F92;font-family:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;}',
    '.hvi-add b{font-size:24px;line-height:1;font-weight:400;}',
    '.hvi-add small{font-size:11.5px;}',
    '.hvi-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}',
    '.hvi-rm{position:absolute;top:5px;left:5px;width:25px;height:25px;border-radius:50%;border:0;background:rgba(10,8,5,.8);color:#F5F1E8;font-size:16px;line-height:1;cursor:pointer;padding:0;}',
    '.hvi-prev{margin-top:14px;border-radius:16px;overflow:hidden;border:1px solid #2A2833;background:#000;}',    '.hvi-prev canvas{display:block;width:100%;height:auto;}',
    '.hvi-acts{display:flex;gap:8px;margin-top:12px;}',
    '.hvi-main{flex:1;background:#D4AF37;color:#151004;border:0;border-radius:14px;padding:14px;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;}',
    '.hvi-ghost{flex:1;background:transparent;color:#F5F1E8;border:1px solid #3A3744;border-radius:14px;padding:14px;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;}',
    '.hvi-note{font-size:11.5px;color:#8E877B;margin-top:8px;line-height:1.7;}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('hvi-css')) return;
    var st = document.createElement('style');
    st.id = 'hvi-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function dateTextFor(b) {
    var pd = parseDate(b.date);
    if (!pd) return '';
    return pd.day + ' ' + pd.date + ' ' + pd.month + ' ' + pd.year;
  }
  function periodTextFor(b) {
    var ps = (b.periods || []).map(function (p) { return PERIOD_AR[p] || p; });
    return ps.length ? ('الفترة: ' + ps.join(' — ')) : '';
  }
  function segmentsTextFor(b) {
    var ss = (b.segments || []).map(function (s) { return SEG_AR[s] || ''; }).filter(Boolean);
    return ss.length ? ('الفقرات: ' + ss.join(' · ')) : '';
  }

  function loadImage(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }

  function openModal(booking) {
    var names = splitNames(booking.couple);
    var hall = HALLS[booking.hallId] || HALLS.palace;
    var photos = hallPhotos();
    var state = {
      mode: names.bride ? 'couple' : 'groom',
      title: 'دعوة زفاف',
      tagline: 'يتشرفون بدعوتكم لحضور حفل زفافهم',
      size: 'post',
      theme: photos.length ? 'photo' : 'hall',
      ornament: 'flourish',
      opts: { names: true, tagline: true, date: true, period: true, segments: true, hallTop: true, hallBottom: false, location: true, ornament: true, ornamentBottom: false, title: true, photos: true },
      pSrc: [null, null],
      pImg: [null, null]
    };
    var photoImgs = {};

    var overlay = document.createElement('div');
    overlay.className = 'hvi-overlay';
    overlay.setAttribute('dir', 'rtl');

    var modes = [
      { id: 'groom', label: 'اسم العريس لوحده', hint: names.groom, on: !!names.groom },
      { id: 'couple', label: 'العريس والعروسة', hint: names.bride ? (names.groom + ' & ' + names.bride) : 'مش مسجل', on: !!names.bride },
      { id: 'families', label: 'اسم العيلتين بس', hint: names.brideFamily ? ('عائلة ' + names.groomFamily + ' وعائلة ' + names.brideFamily) : ('عائلة ' + names.groomFamily), on: !!names.groomFamily }
    ];

    var themes = [
      { id: 'photo', label: 'صورة القاعة', hint: 'كاملة ورا التصميم', photo: true },
      { id: 'softphoto', label: 'صورة خفيفة', hint: 'مموّهة كنقشة', photo: true },
      { id: 'topphoto', label: 'صورة من فوق', hint: 'النص فوق بس', photo: true },
      { id: 'hall', label: 'ألوان القاعة', hint: 'ذهبي أو بنفسجي' },
      { id: 'noir', label: 'أسود هادي', hint: 'محايد وراقي' },
      { id: 'gold', label: 'ذهبي', hint: 'دفء واحتفال' },
      { id: 'pastel', label: 'ألوان طرية', hint: 'فاتح وهادي' },
      { id: 'neutral', label: 'لأي مناسبة', hint: 'رمادي أزرق' }
    ].filter(function (t) { return photos.length || !t.photo; });

    var orns = [
      { id: 'flourish', label: 'زخرفة ناعمة' },
      { id: 'arch', label: 'قوس' },
      { id: 'star', label: 'نجمة إسلامية' },
      { id: 'lines', label: 'خط رفيع' },
      { id: 'none', label: 'بدون زخرفة' }
    ];

    var togs = [
      { id: 'names', label: 'الأسماء' },
      { id: 'tagline', label: 'سطر الدعوة' },
      { id: 'date', label: 'التاريخ' },
      { id: 'period', label: 'الفترة' },
      { id: 'segments', label: 'الفقرات' },
      { id: 'hallTop', label: 'اسم القاعة فوق' },
      { id: 'hallBottom', label: 'اسم القاعة تحت' },
      { id: 'location', label: 'اللوكيشن' },
      { id: 'title', label: 'عنوان الدعوة' },
      { id: 'photos', label: 'الصور في البرواز' }
    ].filter(function (t) {
      if (t.id === 'period') return !!periodTextFor(booking);
      if (t.id === 'segments') return !!segmentsTextFor(booking);
      return true;
    });

    overlay.innerHTML =
      '<div class="hvi-sheet" role="dialog" aria-modal="true" aria-label="اعمل دعوة">' +
      '<div class="hvi-head"><div class="hvi-title">اعمل دعوة — ' + hall.name + '</div><button type="button" class="hvi-x" aria-label="إغلاق">×</button></div>' +
      '<div class="hvi-lab">عنوان الدعوة — اكتب اللي تحبه</div>' +
      '<input class="hvi-input" id="hvi-title" type="text" value="دعوة زفاف" placeholder="دعوة زفاف / يوم اليتيم / مؤتمر ...">' +
      '<div class="hvi-chips hvi-presets">' +
      ['دعوة زفاف', 'حفل زفاف', 'يوم اليتيم', 'مؤتمر', 'حفل عشاء'].map(function (t) { return '<button type="button" class="hvi-chip" data-preset="' + t + '">' + t + '</button>'; }).join('') +
      '</div>' +
      '<div class="hvi-lab">الاسم / الجهة اللي تظهر</div>' +
      modes.map(function (m) {
        return '<button type="button" class="hvi-opt" data-mode="' + m.id + '"' + (m.on ? '' : ' disabled') + '>' +
          '<span class="hvi-dot"></span><span><b>' + m.label + '</b><span>' + m.hint + '</span></span></button>';
      }).join('') +
      '<div class="hvi-lab">سطر الدعوة — تعدله أو تشيله</div>' +
      '<input class="hvi-input" id="hvi-tag" type="text" value="' + state.tagline + '" placeholder="سطر تحت الأسماء">' +
      '<div class="hvi-lab">المقاس</div><div class="hvi-chips">' +
      '<button type="button" class="hvi-chip" data-size="post">بوست<small><span dir="ltr">1080 × 1350</span></small></button>' +
      '<button type="button" class="hvi-chip" data-size="story">ستوري<small><span dir="ltr">1080 × 1920</span></small></button>' +
      '</div>' +
      '<div class="hvi-lab">الخلفية — اختار اللي يليق بالمناسبة</div><div class="hvi-chips">' +
      themes.map(function (b) { return '<button type="button" class="hvi-chip" data-theme="' + b.id + '">' + b.label + '<small>' + b.hint + '</small></button>'; }).join('') +
      '</div>' +
      '<div class="hvi-lab">الزخرفة</div><div class="hvi-chips">' +
      orns.map(function (x) { return '<button type="button" class="hvi-chip" data-orn="' + x.id + '">' + x.label + '</button>'; }).join('') +
      '</div>' +
      '<div class="hvi-lab">صور شخصية في برواز — اختياري (صورة أو اتنين)</div><div class="hvi-photos">' +
      [0, 1].map(function (i) {
        return '<div class="hvi-slot" data-slot="' + i + '">' +
          '<input class="hvi-file" id="hvi-f' + i + '" type="file" accept="image/*" hidden>' +
          '<button type="button" class="hvi-add" data-pick="' + i + '"><b>+</b><small>' + (i ? 'صورة ٢' : 'صورة ١') + '</small></button>' +
          '<img class="hvi-thumb" id="hvi-th' + i + '" alt="" hidden>' +
          '<button type="button" class="hvi-rm" data-rm="' + i + '" hidden aria-label="شيل الصورة">×</button>' +
          '</div>';
      }).join('') +
      '</div>' +
      '<div class="hvi-lab">عناصر تظهر في الدعوة — شيل أي حاجة والمسافات هتتظبط لوحدها</div><div class="hvi-togs">' +
      togs.map(function (t) { return '<button type="button" class="hvi-tog" data-tog="' + t.id + '"><span class="hvi-box"></span><span>' + t.label + '</span></button>'; }).join('') +
      '</div>' +
      '<div class="hvi-prev"><canvas id="hvi-canvas"></canvas></div>' +
      '<div class="hvi-acts"><button type="button" class="hvi-main" id="hvi-dl">تحميل الصورة</button>' +
      '<button type="button" class="hvi-ghost" id="hvi-share">مشاركة</button></div>' +
      '<div class="hvi-note">' + (photos.length ? 'الخلفية من صور القاعة اللي في النظام.' : 'مفيش صور محفوظة للقاعة دي — الخلفية سادة.') + ' الصورة بتتولد على الجهاز، مفيش نت مطلوب.</div>' +
      '</div>';

    document.body.appendChild(overlay);
    injectCSS();

    var canvas = overlay.querySelector('#hvi-canvas');

    function paint() {
      var tEl = overlay.querySelector('#hvi-title');
      var gEl = overlay.querySelector('#hvi-tag');
      if (tEl) state.title = tEl.value;
      if (gEl) state.tagline = gEl.value;
      overlay.querySelectorAll('.hvi-opt').forEach(function (b) { b.classList.toggle('is-on', b.dataset.mode === state.mode); });
      overlay.querySelectorAll('.hvi-chip').forEach(function (b) {
        if (b.dataset.size) b.classList.toggle('is-on', b.dataset.size === state.size);
        if (b.dataset.theme) b.classList.toggle('is-on', b.dataset.theme === state.theme);
        if (b.dataset.orn) b.classList.toggle('is-on', b.dataset.orn === state.ornament);
      });
      overlay.querySelectorAll('.hvi-tog').forEach(function (b) { b.classList.toggle('is-on', !!state.opts[b.dataset.tog]); });
      var cfg = {
        w: 1080, h: state.size === 'story' ? 1920 : 1350,
        hallId: booking.hallId, mode: state.mode, names: names,
        dateText: dateTextFor(booking), periodText: periodTextFor(booking), segmentsText: segmentsTextFor(booking),
        theme: state.theme, photoImg: photoImgs[state.theme] || null,
        title: state.title, tagline: state.tagline,
        portraits: [state.pImg[0], state.pImg[1]].filter(function (x) { return !!x; }),
        opts: Object.assign({}, state.opts, { ornament: state.ornament })
      };
      drawInvite(canvas, cfg);
    }

    overlay.querySelectorAll('.hvi-opt').forEach(function (b) {
      b.addEventListener('click', function () { if (!b.disabled) { state.mode = b.dataset.mode; paint(); } });
    });
    overlay.querySelectorAll('.hvi-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.size) state.size = b.dataset.size;
        if (b.dataset.theme) { state.theme = b.dataset.theme; ensurePhoto(state.theme); }
        if (b.dataset.orn) state.ornament = b.dataset.orn;
        paint();
      });
    });
    overlay.querySelectorAll('.hvi-tog').forEach(function (b) {
      b.addEventListener('click', function () { state.opts[b.dataset.tog] = !state.opts[b.dataset.tog]; paint(); });
    });
    var titleEl = overlay.querySelector('#hvi-title');
    var tagEl = overlay.querySelector('#hvi-tag');
    var deb = null;
    function onType() { clearTimeout(deb); deb = setTimeout(paint, 180); }
    if (titleEl) titleEl.addEventListener('input', onType);
    if (tagEl) tagEl.addEventListener('input', onType);
    overlay.querySelectorAll('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () { if (titleEl) { titleEl.value = b.dataset.preset; paint(); } });
    });
    overlay.querySelector('.hvi-x').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });

    function slotEls(i) {
      return {
        box: overlay.querySelector('[data-slot="' + i + '"]'),
        file: overlay.querySelector('#hvi-f' + i),
        thumb: overlay.querySelector('#hvi-th' + i),
        add: overlay.querySelector('[data-pick="' + i + '"]'),
        rm: overlay.querySelector('[data-rm="' + i + '"]')
      };
    }
    function syncSlot(i) {
      var e = slotEls(i);
      if (state.pSrc[i]) {
        e.thumb.src = state.pSrc[i]; e.thumb.hidden = false;
        e.add.style.display = 'none'; e.rm.hidden = false;
        e.box.classList.add('has');
      } else {
        e.thumb.removeAttribute('src'); e.thumb.hidden = true;
        e.add.style.display = ''; e.rm.hidden = true;
        e.box.classList.remove('has');
      }
    }
    [0, 1].forEach(function (i) {
      var e = slotEls(i);
      e.add.addEventListener('click', function () { e.file.click(); });
      e.file.addEventListener('change', function () {
        var f = e.file.files && e.file.files[0];
        if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          loadImage(rd.result).then(function (im) {
            if (!im) { e.file.value = ''; return; }
            state.pSrc[i] = rd.result; state.pImg[i] = im;
            state.opts.photos = true;
            syncSlot(i); paint();
            e.file.value = '';
          });
        };
        rd.readAsDataURL(f);
      });
      e.rm.addEventListener('click', function () {
        state.pSrc[i] = null; state.pImg[i] = null;
        syncSlot(i); paint();
      });
    });

    function ensurePhoto(kind) {      if (!photos.length || photoImgs[kind]) return Promise.resolve();
      if (kind !== 'photo' && kind !== 'softphoto' && kind !== 'topphoto') return Promise.resolve();
      return loadImage(photos[0]).then(function (im) { photoImgs[kind] = im; paint(); });
    }

    function fileName() {
      var base = state.mode === 'families' ? ('عائلة ' + names.groomFamily) : (state.mode === 'couple' ? names.groom + ' و' + names.bride : names.groom);
      return 'دعوة ' + base + ' — ' + hall.name + '.png';
    }

    overlay.querySelector('#hvi-dl').addEventListener('click', function () {
      canvas.toBlob(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = fileName();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }, 'image/png');
    });

    var sh = overlay.querySelector('#hvi-share');
    try {
      if (!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }))) sh.style.display = 'none';
    } catch (e) { sh.style.display = 'none'; }
    sh.addEventListener('click', function () {
      canvas.toBlob(function (blob) {
        var file = new File([blob], fileName(), { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'دعوة زفاف — ' + hall.name }).catch(function () {});
        }
      }, 'image/png');
    });

    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    ready.then(function () { return ensurePhoto(state.theme); }).then(paint);
    paint();
  }

  /* ---------------- inject button ---------------- */
  function inject() {
    var actions = document.querySelector('.halls-actions');
    if (!actions || actions.querySelector('.hvi-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'halls-mini-btn hvi-btn';
    btn.textContent = 'اعمل دعوة';
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var b = currentBooking();
      if (b) openModal(b);
    });
    actions.appendChild(btn);
  }

  var t = null;
  function schedule() { if (t) return; t = setTimeout(function () { t = null; inject(); }, 120); }

  injectCSS();
  if (document.readyState !== 'loading') schedule();
  document.addEventListener('DOMContentLoaded', schedule);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(inject, 1200);
})();
