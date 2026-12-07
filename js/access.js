/* Solar System Lab — entry screen. Needs js/access-config.js. Plain script, no dependencies.
 *
 * Before the lab can be used, the visitor gives a name and a place and switches on location.
 * What is sent, once per browser: the name, the typed place, the position (rounded as set in the
 * config), the date and time, and which page was opened. Nothing else is read or sent, and the
 * position is not followed afterwards.
 */
(function () {
  'use strict';
  var cfg = window.ACCESS_CONFIG || {}, KEY = 'solarSystemLab.entry.v1';
  if (!cfg.endpoint) return;                                   // switched off: ask for nothing, send nothing

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(rec) { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* private mode: ask again next time */ } }
  function send(rec) {
    var f = cfg.fields || {}, body = new URLSearchParams(), d = rec.data;
    Object.keys(d).forEach(function (k) { if (f[k]) body.append(f[k], d[k]); });
    return fetch(cfg.endpoint, { method: 'POST', mode: 'no-cors', body: body }).then(function () { rec.sent = true; save(rec); });
  }

  var rec = load();
  if (rec && rec.data) { if (!rec.sent) send(rec).catch(function () {}); return; }   // already entered on this browser

  var km = cfg.roundKm > 0 ? cfg.roundKm : 0, owner = cfg.owner || 'the owner';
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var gate = el('div'); gate.id = 'accessGate';
  var box = el('form', 'box'); box.noValidate = true;
  var head = el('div', 'gatehead'); head.appendChild(el('span', 'logo')); head.appendChild(el('span', 'brandname', 'Solar System Lab'));
  box.appendChild(head);
  box.appendChild(el('h2', null, 'Before you start'));
  box.appendChild(el('p', 'lead', 'Please tell us who you are and switch on your location. You only do this once on this browser.'));
  var l1 = el('label', null, 'Your name'), name = el('input'); name.type = 'text'; name.maxLength = 80; name.autocomplete = 'name'; name.required = true; l1.appendChild(name);
  var l2 = el('label', null, 'Your city and country'), place = el('input'); place.type = 'text'; place.maxLength = 120; place.placeholder = 'for example: Lahore, Pakistan'; place.required = true; l2.appendChild(place);
  box.appendChild(l1); box.appendChild(l2);
  var note = el('div', 'note');
  note.appendChild(el('b', null, 'Location is required.'));
  note.appendChild(document.createTextNode(' It is used only so ' + owner + ' can know where Solar System Lab is being used. It is not used for anything else.'));
  var what = el('div', 'what', 'Sent once: your name, the place you typed, ' + (km ? 'your position rounded to about ' + km + ' km' : 'your exact position') + ', and the date. Your position is not followed afterwards.');
  note.appendChild(what);
  box.appendChild(note);
  var go = el('button', 'primary', 'Turn on location and enter'); go.type = 'submit';
  var msg = el('div', 'msg'); msg.setAttribute('role', 'alert');
  box.appendChild(go); box.appendChild(msg);
  gate.appendChild(box);
  function show() { document.body.appendChild(gate); document.documentElement.classList.add('gated'); name.focus(); }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  // keep keys typed here from reaching the page underneath (Space would start the simulator)
  gate.addEventListener('keydown', function (e) { e.stopPropagation(); });

  function fail(text) { msg.textContent = text; go.disabled = false; go.textContent = 'Turn on location and enter'; }
  box.addEventListener('submit', function (e) {
    e.preventDefault(); msg.textContent = '';
    var n = name.value.trim(), p = place.value.trim();
    if (n.length < 2) { name.focus(); return fail('Please type your name.'); }
    if (p.length < 2) { place.focus(); return fail('Please type your city and country.'); }
    if (!navigator.geolocation) return fail('This browser cannot share a location, so Solar System Lab cannot be opened here.');
    go.disabled = true; go.textContent = 'Waiting for your location…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var step = km ? km / 111 : 0, r = function (v) { return step ? (Math.round(v / step) * step).toFixed(3) : v.toFixed(5); };
      var entry = { sent: false, data: { name: n, place: p, lat: r(pos.coords.latitude), lon: r(pos.coords.longitude), when: new Date().toISOString(), page: location.pathname.split('/').pop() || 'index.html' } };
      save(entry);
      send(entry).catch(function () { /* offline: it is sent the next time the lab is opened */ });
      document.documentElement.classList.remove('gated'); gate.remove();
    }, function (err) {
      fail(err && err.code === 1 ? 'Location is switched off or was refused. Allow location for this page in your browser, then press the button again.'
        : 'Your location could not be found. Check that location is switched on for this device, then press the button again.');
    }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
  });
})();
