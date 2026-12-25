(function () {
  'use strict';
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Navigation */
  var burger = $('.burger'), nav = $('.nav'), drop = $('.drop'), menu = $('.menu');
  function setNav(open) {
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.textContent = open ? 'Close' : 'Menu';
  }
  function setMenu(open) {
    menu.classList.toggle('open', open);
    drop.setAttribute('aria-expanded', open);
  }
  burger.addEventListener('click', function () { setNav(!nav.classList.contains('open')); });
  drop.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.has-menu')) setMenu(false);
    if (e.target.closest('.nav a')) setNav(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (menu.classList.contains('open')) { setMenu(false); drop.focus(); }
    if (nav.classList.contains('open')) { setNav(false); burger.focus(); }
  });

  /* Run a scene only while it is on screen */
  function whenVisible(el, start, stop) {
    new IntersectionObserver(function (entries) {
      entries[0].isIntersecting ? start() : stop && stop();
    }, { threshold: 0.25 }).observe(el);
  }

  /* Hero: one truck, Lagos to Kano */
  var trip = $('#trip');
  if (trip) {
    var done = $('#trip-done'), truck = $('#truck'), len = trip.getTotalLength();
    var states = [
      [0, 'Loading at the gate', '24 of 24 pallets scanned'],
      [0.1, 'Fuel dispensed', '460 L against the trip allocation'],
      [0.22, 'On the road', 'Passing Ilorin, on time'],
      [0.5, 'On the road', 'Passing Tegina, on time'],
      [0.74, 'On the road', 'Passing Kaduna, on time'],
      [0.95, 'Received in full', 'Signed delivery note uploaded']
    ];
    var shown = -1, raf = 0, t0 = 0, held = 0;
    done.style.strokeDasharray = len;
    var draw = function (p) {
      var pt = trip.getPointAtLength(len * p);
      truck.setAttribute('transform', 'translate(' + pt.x + ' ' + pt.y + ')');
      done.style.strokeDashoffset = len * (1 - p);
      $('#ticket-bar').style.transform = 'scaleX(' + p + ')';
      var i = states.length - 1;
      while (p < states[i][0]) i--;
      if (i !== shown) {
        shown = i;
        $('#ticket-state').textContent = states[i][1];
        $('#ticket-detail').textContent = states[i][2];
      }
    };
    var frame = function (now) {
      if (!t0) t0 = now - held;
      held = (now - t0) % 19000;
      draw(Math.min(1, Math.max(0, (held - 1800) / 14000)));
      raf = requestAnimationFrame(frame);
    };
    if (still) draw(0.6);
    else {
      draw(0);
      whenVisible($('.hero-map'), function () { if (!raf) { t0 = 0; raf = requestAnimationFrame(frame); } },
        function () { cancelAnimationFrame(raf); raf = 0; });
    }
  }

  /* The road beside the journey fills as you scroll */
  var journey = $('.journey');
  if (journey) {
    var rail = $('.rail', journey), queued = false;
    var place = function () {
      queued = false;
      var r = rail.getBoundingClientRect();
      rail.style.setProperty('--p', Math.min(1, Math.max(0, (innerHeight * 0.55 - r.top) / r.height)));
    };
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(place); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    place();
  }

  /* Alerts: one problem open at a time. On phones the open one can also be closed. */
  var alerts = $$('.alert');
  alerts.forEach(function (button, n) {
    button.addEventListener('click', function () {
      var close = button.getAttribute('aria-expanded') === 'true' && matchMedia('(max-width: 820px)').matches;
      var before = button.getBoundingClientRect().top;
      alerts.forEach(function (b) {
        var on = b === button && !close;
        b.setAttribute('aria-expanded', on);
        document.getElementById(b.getAttribute('aria-controls')).classList.toggle('on', on);
      });
      /* Keep the tapped row where it was when one above it closes */
      scrollBy({ top: button.getBoundingClientRect().top - before, behavior: 'instant' });
    });
    button.addEventListener('keydown', function (e) {
      var step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (step) { e.preventDefault(); alerts[(n + step + alerts.length) % alerts.length].focus(); }
    });
  });

  /* Vision: pallets scanned onto a truck, one of them wrong */
  $$('.gate').forEach(function (el) {
    var cells = $$('.pallets i', el), n = 0, timer = 0;
    var num = $('.n', el), dot = $('.dot', el), msg = $('.msg', el);
    var step = function () {
      if (n > cells.length + 4) n = 0;
      var loaded = Math.min(n, cells.length), wrong = n === 15;
      cells.forEach(function (c, i) { c.className = i < loaded ? (wrong && i === 14 ? 'err' : 'on') : ''; });
      num.textContent = wrong ? 14 : loaded;
      dot.className = 'dot' + (wrong ? ' warn' : loaded === cells.length ? ' ok' : '');
      msg.textContent = wrong ? 'Pallet does not match this load' : loaded === cells.length ? 'Truck fully loaded' : 'Scanning pallets onto the truck';
      n++;
      timer = setTimeout(step, wrong ? 2200 : 420);
    };
    if (still) { n = 15; step(); clearTimeout(timer); return; }
    whenVisible(el, function () { clearTimeout(timer); step(); }, function () { clearTimeout(timer); });
  });

  /* FMS: replay the meter and sensor line each time it comes into view */
  $$('.fuel').forEach(function (el) {
    whenVisible(el, function () { el.classList.add('live'); }, function () { el.classList.remove('live'); });
  });

  /* Tracking: trucks on their routes */
  $$('.map').forEach(function (el) {
    var movers = $$('[data-route]', el).map(function (g) {
      var path = $('.road.' + g.dataset.route, el);
      return { g: g, path: path, len: path.getTotalLength(), at: +g.dataset.at, speed: +g.dataset.speed };
    });
    var id = 0, last = 0;
    var put = function () {
      movers.forEach(function (m) {
        var p = m.path.getPointAtLength(m.len * m.at);
        m.g.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')');
      });
    };
    var tick = function (now) {
      var dt = Math.min(50, now - (last || now)); last = now;
      movers.forEach(function (m) { m.at = (m.at + m.speed * dt / 1000) % 1; });
      put(); id = requestAnimationFrame(tick);
    };
    put();
    if (!still) whenVisible(el, function () { if (!id) { last = 0; id = requestAnimationFrame(tick); } },
      function () { cancelAnimationFrame(id); id = 0; });
  });

  /* ePOD: seal check, quantities, received */
  $$('.phone').forEach(function (el) {
    var screens = $$('.screen', el), i = 0, timer = 0;
    var show = function () { screens.forEach(function (s, k) { s.classList.toggle('on', k === i); }); };
    if (still) { i = 1; show(); return; }
    whenVisible(el, function () {
      clearInterval(timer);
      timer = setInterval(function () { i = (i + 1) % screens.length; show(); }, 3200);
    }, function () { clearInterval(timer); });
  });

  /* Demo request.
     Set data-endpoint on the form to a URL that accepts a JSON POST and requests go there.
     While it is empty, the form opens a filled-in email instead. */
  var form = $('#demo-form');
  if (form) {
    var status = $('.status', form);
    var check = function (input) {
      var text = '';
      if (input.validity.valueMissing || !input.value.trim()) text = input.dataset.missing;
      else if (input.validity.typeMismatch) text = 'Enter an email address like name@company.com.';
      input.setAttribute('aria-invalid', !!text);
      $('#' + input.id + '-err').textContent = text;
      return !text;
    };
    var required = $$('[required]', form);
    required.forEach(function (i) {
      i.addEventListener('input', function () { if (i.getAttribute('aria-invalid') === 'true') check(i); });
    });
    var wanted = new URLSearchParams(location.search).get('product');
    $$('[name=products]', form).forEach(function (c) { if (c.dataset.key === wanted) c.checked = true; });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = required.filter(function (i) { return !check(i); });
      if (bad.length) { bad[0].focus(); return; }
      var data = new FormData(form), out = {};
      ['name', 'email', 'company', 'phone', 'trucks', 'message'].forEach(function (k) { out[k] = (data.get(k) || '').trim(); });
      out.products = data.getAll('products');
      var url = form.dataset.endpoint, button = $('button', form);
      if (!url) {
        var body = ['Name: ' + out.name, 'Work email: ' + out.email, 'Company: ' + out.company,
          'Phone: ' + (out.phone || '-'), 'Trucks: ' + (out.trucks || '-'),
          'Interested in: ' + (out.products.join(', ') || '-'), '', out.message].join('\r\n');
        location.href = 'mailto:' + form.dataset.email + '?subject=' + encodeURIComponent('Demo request: ' + out.company) + '&body=' + encodeURIComponent(body);
        status.textContent = 'Your email app should now be open with the request filled in. Press send there to reach us. If nothing opened, write to ' + form.dataset.email + '.';
        return;
      }
      button.disabled = true;
      status.textContent = 'Sending your request…';
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(out) })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          form.reset();
          status.textContent = 'Request sent. We will reply to ' + out.email + '.';
        })
        .catch(function () { status.textContent = 'Your request was not sent. Try again, or write to ' + form.dataset.email + '.'; })
        .then(function () { button.disabled = false; });
    });
  }
})();
