/* ============================================================
   halls-invite.js — دعوات سوشيال ميديا من جوه شاشة تفاصيل الحجز
   يعمل أوفلاين بالكامل: كل حاجة في المتصفح (Canvas + Web Share)
   ============================================================ */
(function () {
  'use strict';
  if (window.__hallsInviteLoaded) return;
  window.__hallsInviteLoaded = true;

  var STORE_KEY = 'halls-demo-store-v2';

  var HALLS = {
    palace: { key: 'palace', name: 'القصر الذهبي', place: 'قاعة القصر الذهبي — أبو الشيخ', accent: '#D4AF37', soft: '#F3D98B', glow: 'rgba(212,175,55,.20)', ink: '#0A0805' },
    mirage: { key: 'mirage', name: 'الميراج VIP', place: 'قاعة الميراج VIP — أبو الشيخ', accent: '#A98BFF', soft: '#DCCBFF', glow: 'rgba(123,75,214,.24)', ink: '#08060C' }
  };

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var PERIOD_AR = { morning: 'صباحاً', noon: 'ظهراً', afternoon: 'عصراً', sunset: 'مغرباً', evening: 'مساءً' };
  var SEG_AR = { cablecar: 'تليفريك', balcony: 'بلكونة', stage: 'مسرح', screen: 'شاشة' };

  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }

  function parseDate(iso) {
    var p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
    if (isNaN(d.getTime())) return null;
    return { d: d, day: DAYS[d.getDay()], date: ar(d.getDate()), month: MONTHS[d.getMonth()], year: ar(d.getFullYear()) };
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function currentBooking() {
    var coupleEl = document.querySelector('.halls-detail-couple');
    var head = document.querySelector('.halls-detail-head');
    if (!coupleEl || !head) return null;
    var couple = norm(coupleEl.textContent);
    var hallName = norm((document.querySelector('.halls-hallname') || {}).textContent);
    var store = readStore();
    var list = (store && store.bookings) || [];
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
    if (!found && list.length && hallName) {
      var hallKey = /ميراج/.test(hallName) ? 'mirage' : 'palace';
      var cands = list.filter(function (b) { return b.hallId === hallKey && norm(b.couple) === couple; });
      found = cands[0];
    }
    if (found) return found;
    // fallback: build a minimal booking from what is on screen
    if (!couple) return null;
    return {
      couple: couple,
      hallId: /ميراج/.test(hallName) ? 'mirage' : 'palace',
      date: null, periods: [], segments: []
    };
  }

  /* ---------- names ---------- */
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

  /* ---------- canvas drawing ---------- */
  function fitFont(ctx, text, maxW, size, weight, family) {
    var s = size;
    for (var i = 0; i < 40; i++) {
      ctx.font = weight + ' ' + s + 'px ' + family;
      if (ctx.measureText(text).width <= maxW) break;
      s -= Math.max(2, Math.round(s * 0.04));
      if (s < 24) break;
    }
    return s;
  }

  function diamond(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color;
    ctx.fillRect(-r / 2, -r / 2, r, r);
    ctx.restore();
  }

  function ornament(ctx, x, y, w, color, gap) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x - gap, y);
    ctx.moveTo(x + gap, y); ctx.lineTo(x + w / 2, y);
    ctx.stroke();
    diamond(ctx, x, y, 9, color);
    ctx.restore();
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

  function drawInvite(canvas, cfg) {
    var W = cfg.w, H = cfg.h;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var hall = HALLS[cfg.hallId] || HALLS.palace;
    var F = '"Plex Arabic", system-ui, "Noto Sans Arabic", Tahoma, sans-serif';
    var isStory = H > 1500;
    var k = isStory ? 1.1 : 1;

    // background
    ctx.fillStyle = hall.ink;
    ctx.fillRect(0, 0, W, H);

    // glow
    var g = ctx.createRadialGradient(W / 2, H * 0.16, 20, W / 2, H * 0.16, H * 0.62);
    g.addColorStop(0, hall.glow);
    g.addColorStop(0.55, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // subtle vignette
    var v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    // frames
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, 44, 44, W - 88, H - 88, 26); ctx.stroke();
    ctx.strokeStyle = hall.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    roundRect(ctx, 62, 62, W - 124, H - 124, 20); ctx.stroke();
    ctx.globalAlpha = 1;

    // corner diamonds
    var inset = 62;
    [[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]].forEach(function (p) {
      diamond(ctx, p[0], p[1], 11, hall.accent);
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.direction = 'rtl';

    // hall name (top)
    var hallY = H * 0.145;
    ctx.fillStyle = hall.soft;
    ctx.font = '700 ' + Math.round(30 * k) + 'px ' + F;
    ctx.fillText(hall.name, W / 2, hallY);

    // divider under hall name
    ornament(ctx, W / 2, hallY + 34 * k, 300 * k, hall.accent, 26 * k);

    // eyebrow
    ctx.fillStyle = 'rgba(245,241,232,.62)';
    ctx.font = '600 ' + Math.round(24 * k) + 'px ' + F;
    ctx.fillText('دعوة زفاف', W / 2, H * 0.235);

    // ---- names block (hero) ----
    var maxW = W - 220;
    var centerY = H * (isStory ? 0.44 : 0.40);
    var afterY = H * 0.60;
    if (cfg.mode === 'couple') {
      var n1 = cfg.groom, n2 = cfg.bride;
      var s1 = fitFont(ctx, n1, maxW, 100 * k, '700', F);
      var s2 = fitFont(ctx, n2, maxW, 100 * k, '700', F);
      var sz = Math.min(s1, s2);
      var half = sz * 1.0;
      ctx.font = '700 ' + sz + 'px ' + F;
      ctx.fillStyle = '#F7F3EA';
      ctx.fillText(n1, W / 2, centerY - half);
      ornament(ctx, W / 2, centerY, 150 * k, hall.accent, 16 * k);
      ctx.font = '700 ' + sz + 'px ' + F;
      ctx.fillStyle = '#F7F3EA';
      ctx.fillText(n2, W / 2, centerY + half);
      var tagY = centerY + half + sz * 0.95;
      ctx.fillStyle = 'rgba(245,241,232,.72)';
      ctx.font = '400 ' + Math.round(28 * k) + 'px ' + F;
      ctx.fillText('يتشرفون بدعوتكم لحضور حفل زفافهم', W / 2, tagY);
      afterY = tagY;
    } else if (cfg.mode === 'families') {
      var f1 = 'عائلة ' + (cfg.groomFamily || '');
      var f2 = cfg.brideFamily ? 'وعائلة ' + cfg.brideFamily : '';
      var fs = fitFont(ctx, f1, maxW, 90 * k, '700', F);
      var fs2 = f2 ? fitFont(ctx, f2, maxW, 90 * k, '700', F) : fs;
      var fsz = Math.min(fs, fs2);
      var fhalf = f2 ? fsz * 0.95 : 0;
      ctx.fillStyle = '#F7F3EA';
      ctx.font = '700 ' + fsz + 'px ' + F;
      if (f2) {
        ctx.fillText(f1, W / 2, centerY - fhalf);
        ctx.fillText(f2, W / 2, centerY + fhalf);
      } else {
        ctx.fillText(f1, W / 2, centerY + fsz * 0.3);
      }
      var tagY2 = (f2 ? centerY + fhalf : centerY + fsz * 0.3) + fsz * 0.92;
      ctx.fillStyle = 'rgba(245,241,232,.72)';
      ctx.font = '400 ' + Math.round(28 * k) + 'px ' + F;
      ctx.fillText('يتشرفون بدعوتكم لحضور حفل زفاف أبنائهم', W / 2, tagY2);
      afterY = tagY2;
    } else {
      var only = cfg.groom;
      var os = fitFont(ctx, only, maxW, 104 * k, '700', F);
      ctx.fillStyle = '#F7F3EA';
      ctx.font = '700 ' + os + 'px ' + F;
      ctx.fillText(only, W / 2, centerY + os * 0.3);
      var tagY3 = centerY + os * 0.3 + os * 0.92;
      ctx.fillStyle = 'rgba(245,241,232,.72)';
      ctx.font = '400 ' + Math.round(28 * k) + 'px ' + F;
      ctx.fillText('يتشرف بدعوتكم لحضور حفل زفافه', W / 2, tagY3);
      afterY = tagY3;
    }

    // date
    if (cfg.dateText) {
      ctx.fillStyle = hall.soft;
      ctx.font = '600 ' + Math.round(44 * k) + 'px ' + F;
      var dateY = Math.max(afterY + 106 * k, H * (isStory ? 0.645 : 0));
      ctx.fillText(cfg.dateText, W / 2, dateY);
    }
    if (cfg.periodText) {
      ctx.fillStyle = 'rgba(245,241,232,.62)';
      ctx.font = '400 ' + Math.round(27 * k) + 'px ' + F;
      ctx.fillText(cfg.periodText, W / 2, Math.max(afterY + 106 * k, H * (isStory ? 0.645 : 0)) + 50 * k);
    }

    if (cfg.segmentsText) {
      ctx.fillStyle = 'rgba(245,241,232,.45)';
      ctx.font = '400 ' + Math.round(23 * k) + 'px ' + F;
      ctx.fillText(cfg.segmentsText, W / 2, Math.max(afterY + 106 * k, H * (isStory ? 0.645 : 0)) + 92 * k);
    }

    // bottom
    ornament(ctx, W / 2, H * (isStory ? 0.86 : 0.80), 220 * k, hall.accent, 22 * k);
    ctx.fillStyle = '#F7F3EA';
    ctx.font = '700 ' + Math.round(30 * k) + 'px ' + F;
    ctx.fillText(hall.name, W / 2, H * (isStory ? 0.905 : 0.845));
    ctx.fillStyle = 'rgba(245,241,232,.55)';
    ctx.font = '400 ' + Math.round(24 * k) + 'px ' + F;
    ctx.fillText('أبو الشيخ — السويس', W / 2, H * (isStory ? 0.905 : 0.845) + 44 * k);

    return canvas;
  }

  /* ---------- UI ---------- */
  var CSS = [
    '.hvi-btn{width:100%;}',
    '.hvi-overlay{position:fixed;inset:0;background:rgba(0,0,0,.72);backdrop-filter:blur(6px);z-index:99999;display:flex;align-items:flex-end;justify-content:center;}',
    '.hvi-sheet{width:100%;max-width:520px;max-height:94vh;overflow:auto;background:#111014;border:1px solid rgba(212,175,55,.35);border-radius:22px 22px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));color:#F5F1E8;font-family:"Plex Arabic",system-ui,sans-serif;direction:rtl;}',
    '.hvi-sheet *{box-sizing:border-box;}',
    '.hvi-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;}',
    '.hvi-title{font-size:19px;font-weight:700;}',
    '.hvi-x{background:none;border:0;color:#B9B2A6;font-size:26px;line-height:1;padding:4px 8px;cursor:pointer;}',
    '.hvi-lab{font-size:13px;color:#A79F92;margin:14px 2px 8px;font-weight:600;}',
    '.hvi-opt{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:right;background:#191820;border:1px solid #2A2833;border-radius:14px;padding:12px 14px;margin-bottom:8px;color:#F5F1E8;font-family:inherit;font-size:15px;cursor:pointer;}',
    '.hvi-opt.is-on{border-color:#D4AF37;background:#221E14;box-shadow:0 0 0 1px rgba(212,175,55,.35) inset;}',
    '.hvi-opt:disabled{opacity:.45;cursor:not-allowed;}',
    '.hvi-opt .hvi-dot{width:18px;height:18px;border-radius:50%;border:2px solid #4A4655;flex:none;margin-top:3px;}',
    '.hvi-opt.is-on .hvi-dot{border-color:#D4AF37;background:#D4AF37;}',
    '.hvi-opt b{display:block;font-weight:700;font-size:15px;}',
    '.hvi-opt span{display:block;font-size:12.5px;color:#A79F92;margin-top:3px;}',
    '.hvi-sizes{display:flex;gap:8px;}',
    '.hvi-size{flex:1;background:#191820;border:1px solid #2A2833;border-radius:14px;padding:12px 8px;color:#F5F1E8;font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer;}',
    '.hvi-size.is-on{border-color:#D4AF37;background:#221E14;}',
    '.hvi-size small{display:block;font-weight:400;color:#A79F92;font-size:11px;margin-top:3px;}',
    '.hvi-prev{margin-top:16px;border-radius:16px;overflow:hidden;border:1px solid #2A2833;background:#000;}',
    '.hvi-prev canvas{display:block;width:100%;height:auto;}',
    '.hvi-acts{display:flex;gap:8px;margin-top:14px;}',
    '.hvi-main{flex:1;background:#D4AF37;color:#151004;border:0;border-radius:14px;padding:14px;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;}',
    '.hvi-ghost{flex:1;background:transparent;color:#F5F1E8;border:1px solid #3A3744;border-radius:14px;padding:14px;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;}',
    '.hvi-note{font-size:12px;color:#8E877B;margin-top:10px;line-height:1.7;}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('hvi-css')) return;
    var st = document.createElement('style');
    st.id = 'hvi-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function dateTextFor(b) {
    var pd = parseDate(b.date);
    if (!pd) return '';
    return pd.day + ' ' + pd.date + ' ' + pd.month + ' ' + pd.year;
  }

  function segmentsTextFor(b) {
    var ss = (b.segments || []).map(function (s) { return SEG_AR[s] || ''; }).filter(Boolean);
    return ss.length ? ('الفقرات: ' + ss.join(' · ')) : '';
  }

  function periodTextFor(b) {
    var ps = (b.periods || []).map(function (p) { return PERIOD_AR[p] || p; });
    if (!ps.length) return '';
    return 'الفترة: ' + ps.join(' — ');
  }

  function openModal(booking) {
    var names = splitNames(booking.couple);
    var hall = HALLS[booking.hallId] || HALLS.palace;
    var state = { mode: names.bride ? 'couple' : 'groom', size: 'post' };

    var overlay = document.createElement('div');
    overlay.className = 'hvi-overlay';
    overlay.setAttribute('dir', 'rtl');

    var modes = [
      { id: 'groom', label: 'اسم العريس لوحده', hint: names.groom, on: !!names.groom },
      { id: 'couple', label: 'العريس والعروسة', hint: names.bride ? (names.groom + ' & ' + names.bride) : 'مش مسجل', on: !!names.bride },
      { id: 'families', label: 'اسم العيلتين بس', hint: names.brideFamily ? ('عائلة ' + names.groomFamily + ' وعائلة ' + names.brideFamily) : ('عائلة ' + names.groomFamily + ' (اسم العروسة مش مسجل)'), on: !!names.groomFamily }
    ];

    overlay.innerHTML =
      '<div class="hvi-sheet" role="dialog" aria-modal="true" aria-label="اعمل دعوة">' +
      '<div class="hvi-head"><div class="hvi-title">اعمل دعوة — ' + hall.name + '</div><button type="button" class="hvi-x" aria-label="إغلاق">×</button></div>' +
      '<div class="hvi-lab">الاسم اللي يظهر في الدعوة</div>' +
      modes.map(function (m) {
        return '<button type="button" class="hvi-opt" data-mode="' + m.id + '"' + (m.on ? '' : ' disabled') + '>' +
          '<span class="hvi-dot"></span><span><b>' + m.label + '</b><span>' + m.hint + '</span></span></button>';
      }).join('') +
      '<div class="hvi-lab">المقاس</div>' +
      '<div class="hvi-sizes">' +
      '<button type="button" class="hvi-size" data-size="post">بوست<small><span dir="ltr">1080 × 1350</span></small></button>' +
      '<button type="button" class="hvi-size" data-size="story">ستوري<small><span dir="ltr">1080 × 1920</span></small></button>' +
      '</div>' +
      '<div class="hvi-prev"><canvas id="hvi-canvas"></canvas></div>' +
      '<div class="hvi-acts">' +
      '<button type="button" class="hvi-main" id="hvi-dl">تحميل الصورة</button>' +
      '<button type="button" class="hvi-ghost" id="hvi-share">مشاركة</button>' +
      '</div>' +
      '<div class="hvi-note">الصورة بتتولد على الجهاز نفسه — مفيش نت مطلوب. للمقاس الستوري استخدمه في واتساب/انستجرام، والبوست ينفع فيسبوك.</div>' +
      '</div>';

    document.body.appendChild(overlay);
    injectCSS();

    var canvas = overlay.querySelector('#hvi-canvas');
    var dl = overlay.querySelector('#hvi-dl');
    var sh = overlay.querySelector('#hvi-share');

    function render() {
      var cfg = {
        w: 1080, h: state.size === 'story' ? 1920 : 1350,
        hallId: booking.hallId, mode: state.mode,
        groom: names.groom, bride: names.bride,
        groomFamily: names.groomFamily, brideFamily: names.brideFamily,
        dateText: dateTextFor(booking), periodText: periodTextFor(booking),
        segmentsText: segmentsTextFor(booking)
      };
      drawInvite(canvas, cfg);
    }

    function paint() {
      overlay.querySelectorAll('.hvi-opt').forEach(function (b) {
        b.classList.toggle('is-on', b.dataset.mode === state.mode);
      });
      overlay.querySelectorAll('.hvi-size').forEach(function (b) {
        b.classList.toggle('is-on', b.dataset.size === state.size);
      });
      render();
    }

    overlay.querySelectorAll('.hvi-opt').forEach(function (b) {
      b.addEventListener('click', function () { if (b.disabled) return; state.mode = b.dataset.mode; paint(); });
    });
    overlay.querySelectorAll('.hvi-size').forEach(function (b) {
      b.addEventListener('click', function () { state.size = b.dataset.size; paint(); });
    });
    overlay.querySelector('.hvi-x').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.remove(); });

    function fileName() {
      var base = (state.mode === 'families' ? ('عائلة ' + names.groomFamily) : (state.mode === 'couple' ? names.groom + ' و' + names.bride : names.groom));
      return 'دعوة ' + base + ' — ' + hall.name + '.png';
    }

    dl.addEventListener('click', function () {
      canvas.toBlob(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = fileName();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }, 'image/png');
    });

    if (!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }))) {
      sh.style.display = 'none';
    }
    sh.addEventListener('click', function () {
      canvas.toBlob(function (blob) {
        var file = new File([blob], fileName(), { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'دعوة زفاف — ' + hall.name }).catch(function () {});
        } else {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = fileName();
          document.body.appendChild(a); a.click(); a.remove();
        }
      }, 'image/png');
    });

    // ensure font ready then paint
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { paint(); });
    }
    paint();
  }

  /* ---------- inject the button ---------- */
  function inject() {
    var actions = document.querySelector('.halls-actions');
    if (!actions) return;
    if (actions.querySelector('.hvi-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'halls-mini-btn hvi-btn';
    btn.textContent = 'اعمل دعوة';
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var b = currentBooking();
      if (!b) return;
      openModal(b);
    });
    actions.appendChild(btn);
  }

  var t = null;
  function schedule() {
    if (t) return;
    t = setTimeout(function () { t = null; inject(); }, 120);
  }

  injectCSS();
  document.addEventListener('DOMContentLoaded', schedule);
  if (document.readyState !== 'loading') schedule();
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(inject, 1200);
})();
