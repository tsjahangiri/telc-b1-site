/* TELC B1 practice — offline single-page app. Data: window.EXAM_DATA (data/exercises.js). */
(function () {
  "use strict";

  var W = window.WRITING || { letters: [], strategy: {}, general_notes: [], timing: { minutes: 30 } };
  var ALL = ((window.EXAM_DATA && window.EXAM_DATA.exercises) || []).concat(W.letters || []);
  var STORE_KEY = "telcB1.progress.v1";
  var PREF_KEY = "telcB1.prefs.v1";
  var TYPE_LABEL = {
    lesen1: "Leseverstehen, Teil 1", lesen2: "Leseverstehen, Teil 2", lesen3: "Leseverstehen, Teil 3",
    sprach1: "Sprachbausteine, Teil 1", sprach2: "Sprachbausteine, Teil 2",
    hoeren1: "Hörverstehen, Teil 1", hoeren2: "Hörverstehen, Teil 2", hoeren3: "Hörverstehen, Teil 3",
    schreiben: "Schriftlicher Ausdruck"
  };
  var SHORT = { lesen1: "Lesen 1", lesen2: "Lesen 2", lesen3: "Lesen 3", sprach1: "Sprachb. 1", sprach2: "Sprachb. 2", hoeren1: "Hören 1", hoeren2: "Hören 2", hoeren3: "Hören 3", schreiben: "Schreiben" };
  function areaOf(ex) { return ex.type === "schreiben" ? "sc" : ex.type.indexOf("hoeren") === 0 ? "hv" : "ls"; }

  // ---------- storage (fails gracefully, e.g. private mode) ----------
  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ } }

  var progress = load(STORE_KEY, {});
  var prefs = load(PREF_KEY, { showDupes: false, type: "all", current: null });
  if (prefs.area !== "hv" && prefs.area !== "sc") prefs.area = "ls";

  function canon(ex) { return ex.duplicate_of || ex.id; }
  function state(ex) {
    var k = canon(ex);
    if (!progress[k]) progress[k] = { answers: {}, checked: false, revealed: false, score: null, total: null };
    return progress[k];
  }
  function persist() { save(STORE_KEY, progress); }

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function markIllegible(html) {
    return html
      .replace(/\[(unleserlich[^\]]*|abgeschnitten|Logo, unleserlich)\]/g, '<span class="illegible" title="Im Original nicht lesbar">[$1]</span>')
      .replace(/\[…\]/g, '<span class="illegible" title="Im Foto abgeschnitten – nicht rekonstruierbar (Name/Nummer/Uhrzeit)">[…]</span>');
  }
  function paragraphs(text) {
    return String(text || "").split("\n").filter(function (l) { return l.trim() !== ""; }).map(function (l) {
      if (l.indexOf("## ") === 0) return "<h3>" + markIllegible(esc(l.slice(3))) + "</h3>";
      return "<p>" + markIllegible(esc(l)) + "</p>";
    }).join("");
  }
  function U(k) { return String(k).toUpperCase(); }
  function nums(ex) { return Object.keys(ex.solution).map(Number).sort(function (a, b) { return a - b; }); }

  // ---------- list / navigation ----------
  function visibleList() {
    return ALL.filter(function (ex) {
      if (areaOf(ex) !== prefs.area) return false;
      if (!prefs.showDupes && ex.duplicate_of) return false;
      if (prefs.type !== "all" && ex.type !== prefs.type) return false;
      return true;
    });
  }
  var list = visibleList();
  var idx = 0;

  function setIndexById(id) {
    var target = id && ALL.find(function (e) { return e.id === id; });
    if (target && areaOf(target) !== prefs.area) { prefs.area = areaOf(target); prefs.type = "all"; syncAreaUi(); list = visibleList(); }
    var i = list.findIndex(function (e) { return e.id === id; });
    if (i < 0 && id) {
      // a duplicate id while duplicates are hidden → go to its original
      var ex = ALL.find(function (e) { return e.id === id; });
      if (ex && ex.duplicate_of) i = list.findIndex(function (e) { return e.id === ex.duplicate_of; });
    }
    idx = i < 0 ? 0 : i;
  }

  // ---------- rendering ----------
  var $ = function (id) { return document.getElementById(id); };

  function headerHtml(ex) {
    var title = TYPE_LABEL[ex.type];
    var meta = ['<span>Modelltest ' + esc(ex.paper.slice(1)) + '</span>'];
    if (ex.topic) meta.push("<span>Thema: " + esc(ex.topic) + "</span>");
    meta.push("<span>PDF-Seite " + ex.pages.join(", ") + "</span>");
    var h = '<div class="ex-head"><h1>' + esc(title) + (ex.id.slice(-1) === "b" ? " (Variante)" : "") + "</h1>" +
      '<div class="ex-meta">' + meta.join("") + "</div></div>";
    if (ex.duplicate_of) h += '<div class="dup-notice">Diese Übung ist im PDF identisch mit ' + esc(ex.duplicate_of.replace("-", " · ")) + " — Ihr Fortschritt wird gemeinsam gespeichert.</div>";
    if (ex.uncertain && ex.uncertain.length) {
      h += '<div class="notice"><b>Hinweis:</b> ' + (areaOf(ex) === "hv" ? "Zu dieser Übung gibt es eine Anmerkung (zur Lösung oder zum Text). " :
        "Teile des Originals sind schwer lesbar oder abgeschnitten; sie sind markiert bzw. als Rekonstruktion gekennzeichnet. ") +
        "<details><summary>Details anzeigen</summary><ul>" + ex.uncertain.map(function (u) {
          return "<li><i>" + esc(u.location) + ":</i> " + esc(u.note) + "</li>"; }).join("") + "</ul></details></div>";
    }
    h += '<div class="instructions">' + esc(ex.instructions).replace(/\n/g, "<br>") + "</div>";
    return h;
  }

  function scoreHtml(st) {
    if (!st.checked || st.total == null) return "";
    var r = st.score / st.total, cls = r >= 0.8 ? "good" : r >= 0.5 ? "mid" : "low";
    return '<div class="score ' + cls + '" role="status">Ergebnis: ' + st.score + " von " + st.total + " richtig</div>";
  }

  function notesHtml(ex) {
    var items = (ex.notes || []).concat(ex.paper_notes || []);
    if (!items.length) return "";
    return '<div class="card notes"><details><summary>Anmerkungen zur Übertragung aus dem PDF</summary><ul>' +
      items.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul></details></div>";
  }

  function itemStatus(ex, st, n) {
    var a = st.answers[n], c = ex.solution[n];
    if (!st.checked && !st.revealed) return "";
    if (st.checked && a) return a === c ? "correct" : "wrong";
    if (st.revealed || st.checked) return "missed";
    return "";
  }
  function fb(ex, st, n, labelFn) {
    var c = ex.solution[n], a = st.answers[n];
    if (st.checked && a) {
      if (a === c) return '<div class="feedback ok">✓ Richtig: ' + labelFn(c) + "</div>";
      return '<div class="feedback bad">✗ Falsch — richtig ist: ' + labelFn(c) + "</div>";
    }
    if (st.checked && !a) return '<div class="feedback bad">Keine Antwort — richtig ist: ' + labelFn(c) + "</div>";
    if (st.revealed) return '<div class="feedback ok">Lösung: ' + labelFn(c) + "</div>";
    return "";
  }

  function selectHtml(name, opts, value, disabled, cls) {
    return '<select class="' + (cls || "") + '" data-n="' + name + '"' + (disabled ? " disabled" : "") + ' aria-label="Antwort ' + name + '">' +
      '<option value="">–</option>' + opts.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (value === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + "</select>";
  }

  // dropdown with long options: the chosen text is shown in full (wrapped) under an invisible native select, so nothing is cut off on phones
  var PICK_EMPTY = "Überschrift wählen …";
  function pickText(k, text) { return k ? "<b>" + U(k) + ")</b> <span>" + esc(text) + "</span>" : "<span>" + PICK_EMPTY + "</span>"; }
  function pickHtml(n, items, value, disabled) {
    var cur = items.find(function (x) { return x.key === value; });
    return '<div class="pick' + (cur ? " chosen" : "") + (disabled ? " locked" : "") + '"><div class="pick-txt" aria-hidden="true">' + pickText(cur && cur.key, cur && cur.text) + "</div>" +
      selectHtml(n, items.map(function (x) { return [x.key, U(x.key) + ") " + x.text]; }), value, disabled).replace(">–</option>", ">" + PICK_EMPTY + "</option>") + "</div>";
  }
  function syncPick(sel, ex) {
    var box = sel.closest(".pick"); if (!box) return;
    var h = ex.headings.find(function (x) { return x.key === sel.value; });
    box.classList.toggle("chosen", !!h); box.querySelector(".pick-txt").innerHTML = pickText(h && h.key, h && h.text);
  }

  function renderLesen1(ex, st) {
    var locked = lockedOf(st);
    var headLabel = function (k) { var h = ex.headings.find(function (x) { return x.key === k; }); return "<b>" + U(k) + "</b>) " + esc(h ? h.text : ""); };
    var h = '<div class="card"><h2>Überschriften</h2><ul class="headings-list">' + ex.headings.map(function (x) {
      return "<li><b>" + U(x.key) + ")</b> " + esc(x.text) + "</li>"; }).join("") + "</ul></div>";
    h += '<div class="questions"><h2>Texte 1–5: Welche Überschrift passt?</h2><div class="texts-list">';
    ex.texts.forEach(function (t) {
      var n = String(t.num), s = itemStatus(ex, st, n);
      h += '<div class="t row ' + (s === "missed" ? "" : s) + '"><div class="q-num">' + t.num + '.</div><div class="reading">' + paragraphs(t.text) + "</div>" +
        pickHtml(n, ex.headings, st.answers[n], locked) +
        '<div class="sol">' + fb(ex, st, n, headLabel) + "</div></div>";
    });
    return h + "</div></div>";
  }

  function renderLesen2(ex, st) {
    var locked = lockedOf(st);
    var h = '<div class="card reading">' + (ex.title ? '<div class="title">' + esc(ex.title) + "</div>" : "") +
      (ex.subtitle ? '<div class="subtitle">' + esc(ex.subtitle) + "</div>" : "") + paragraphs(ex.text) + "</div>";
    h += '<div class="questions"><h2>Aufgaben 6–10</h2>';
    ex.questions.forEach(function (q) {
      var n = String(q.num), a = st.answers[n], c = ex.solution[n];
      h += '<div class="q" role="radiogroup" aria-label="Aufgabe ' + n + '"><div class="q-stem"><span class="q-num">' + n + ".</span>" + esc(q.stem) + "</div>";
      ["a", "b", "c"].forEach(function (k) {
        var cls = "";
        if (st.checked) { if (k === c) cls = a === c ? "correct" : "missed"; else if (k === a) cls = "wrong"; }
        else if (st.revealed && k === c) cls = "correct";
        h += '<label class="opt ' + cls + '"><input type="radio" name="q' + n + '" value="' + k + '" data-n="' + n + '"' +
          (a === k ? " checked" : "") + (locked ? " disabled" : "") + '><span class="letter">' + U(k) + "</span><span>" + esc(q.options[k]) + "</span></label>";
      });
      h += fb(ex, st, n, function (k) { return "<b>" + U(k) + "</b> " + esc(q.options[k]); }) + "</div>";
    });
    return h + "</div>";
  }

  // Lesen 3: chosen ads turn sky blue and carry the number of the situation; the other dropdowns say where a letter is already used
  function markChosenAds(ex, st) {
    if (st.checked || st.revealed) { markSolutionAds(ex, st); return; }
    var by = {};
    ex.situations.forEach(function (s) { var a = st.answers[String(s.num)]; if (a && a !== "x") (by[a] = by[a] || []).push(String(s.num)); });
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .ad[data-ad]"), function (el) {
      var k = el.getAttribute("data-ad"), u = by[k];
      el.classList.toggle("chosen", !!u); el.classList.toggle("twice", !!u && u.length > 1);
      if (u) el.setAttribute("data-chosen", u.join("\n")); else el.removeAttribute("data-chosen");
      el.setAttribute("aria-label", "Anzeige " + U(k) + (u ? ", gewählt bei Aufgabe " + u.join(" und ") : ""));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .match-table select[data-n]"), function (sel) {
      var n = sel.getAttribute("data-n"); sel.classList.toggle("chosen", !!sel.value); sel.classList.toggle("twice", (by[sel.value] || []).length > 1);
      Array.prototype.forEach.call(sel.options, function (o) {
        if (!o.value || o.value === "x") return;
        var others = (by[o.value] || []).filter(function (m) { return m !== n; });
        o.textContent = U(o.value) + (others.length && o.value !== sel.value ? " – schon bei " + others.join(", ") : "");
      });
    });
  }

  // after „Antworten prüfen“ (or „Lösung“): the right ads turn green with the number of their situation; ads picked wrongly get a red number
  var LEG_CHOSEN = '<span class="chosen-key">11</span> Hellblau = schon gewählt. Die Zahl neben der Anzeige zeigt, bei welcher Aufgabe. <span class="chosen-key twice">11</span> Orange = zweimal gewählt.';
  var LEG_SOL = '<span class="chosen-key ok">11</span> Grün = richtige Anzeige (die Zahl zeigt, für welche Aufgabe). <span class="chosen-key bad">11</span> Rot = dort falsch gewählt. Ohne Anzeige: Lösung X.';
  function markSolutionAds(ex, st) {
    var sol = {}, bad = {};
    ex.situations.forEach(function (s) {
      var n = String(s.num), c = ex.solution[n], a = st.answers[n];
      if (c && c !== "x") (sol[c] = sol[c] || []).push(n);
      if (st.checked && a && a !== "x" && a !== c) (bad[a] = bad[a] || []).push(n);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .ad[data-ad]"), function (el) {
      var k = el.getAttribute("data-ad"), g = sol[k] || [], r = bad[k] || [];
      el.classList.remove("chosen", "twice"); el.removeAttribute("data-chosen");
      el.classList.toggle("sol", g.length > 0); el.classList.toggle("badpick", !g.length && r.length > 0);
      var old = el.querySelector(".ad-tags"); if (old) old.remove();
      if (g.length || r.length) {
        var t = document.createElement("span"); t.className = "ad-tags"; t.setAttribute("aria-hidden", "true");
        t.innerHTML = g.map(function (n) { return '<span class="ok" title="richtig für Aufgabe ' + n + '">' + n + "</span>"; }).join("") +
          r.map(function (n) { return '<span class="bad" title="bei Aufgabe ' + n + ' falsch gewählt">' + n + "</span>"; }).join("");
        el.appendChild(t);
      }
      el.setAttribute("aria-label", "Anzeige " + U(k) + (g.length ? ", richtig für Aufgabe " + g.join(" und ") : "") + (r.length ? ", falsch gewählt bei Aufgabe " + r.join(" und ") : ""));
    });
    var leg = document.querySelector("#exercise .chosen-legend"); if (leg) leg.innerHTML = LEG_SOL;
  }

  // „Lösung zeigen“: the right ad is shown inside the box of its situation (a copy, so the ads page below stays as it is)
  function rowAdHtml(ex, n) {
    var c = ex.solution[n], ad = ex.ads.filter(function (a) { return a.key === c; })[0];
    if (!ad) return '<div class="row-ad"><div class="row-ad-none">Keine passende Anzeige – Lösung <b>X</b></div></div>';
    return '<div class="row-ad"><div class="newspaper mini" title="Lösung: Anzeige ' + U(c) + '">' +
      renderAd(ad).replace(' data-ad="', ' data-ad-copy="') + "</div></div>";
  }

  function renderLesen3(ex, st) {
    var locked = lockedOf(st);
    var adLabel = function (k) { return k === "x" ? "<b>X</b> (keine passende Anzeige)" : "Anzeige <b>" + U(k) + "</b>"; };
    var h = '<div class="questions"><h2>Situationen 11–20: Welche Anzeige passt?</h2><div class="match-table">';
    ex.situations.forEach(function (s) {
      var n = String(s.num), stt = itemStatus(ex, st, n);
      h += '<div class="row ' + (stt === "missed" ? "" : stt) + '"><div class="q-num">' + n + '.</div><div>' + esc(s.text) + "</div><div>" +
        selectHtml(n, ex.ads.map(function (a) { return [a.key, U(a.key)]; }).concat([["x", "X (keine)"]]), st.answers[n], locked) +
        '</div><div class="sol">' + fb(ex, st, n, adLabel) + "</div>" + (st.revealed ? rowAdHtml(ex, n) : "") + "</div>";
    });
    h += "</div></div>";
    h += '<div class="card"><h2>Anzeigen A–L</h2>' +
      '<p class="ad-legend il-hint"><b>I oder L?</b> Im PDF sind die Anzeigen mit kleinen Buchstaben a–l beschriftet – dort sieht das kleine „l“ (letzte Anzeige) fast wie ein großes „I“ aus. ' +
      "Hier und in der Auswahlliste stehen große Buchstaben: <b>I</b> = neunte Anzeige, <b>L</b> = zwölfte (letzte) Anzeige.</p>" +
      '<p class="ad-legend">Die Anzeigen sind aus dem Originalfoto übertragen und neu gesetzt. ' +
      '<span class="illegible">[unleserlich]</span> = im Original nicht lesbar · <span class="illegible">[…]</span> = im Foto abgeschnitten, nicht rekonstruierbar · <span class="recon">gepunktet</span> = aus unscharfem oder abgeschnittenem Original rekonstruiert.</p>' +
      '<p class="ad-legend chosen-legend">' + LEG_CHOSEN + "</p>" +
      '<div class="newspaper"><div class="np-head">90 Minuten Leseverstehen und Sprachbausteine</div><div class="ads-grid">' +
      ex.ads.map(renderAd).join("") + "</div></div>";
    if (ex.ads_image) {
      h += '<details class="orig-img"><summary>Originalseite (Foto aus dem PDF) anzeigen</summary><img loading="lazy" src="' + esc(ex.ads_image) +
        '" alt="Originalseite mit den Anzeigen a bis l"></details>';
    }
    return h + "</div>";
  }

  var ICON = {
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    bike: '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M5.5 17l4-8h6l3 8M9.5 9L12 17h-2M14 6h3"/>',
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
    ship: '<path d="M3 17l2 4h14l2-4H3zM6 17V9h12v8M12 9V3l5 4"/>',
    plane: '<path d="M2 15l20-7-3-2-7 3-6-5-2 1 4 6-5 2-2-1-1 1 3 3z"/>',
    food: '<path d="M7 2v8a2 2 0 0 0 4 0V2M9 10v12M17 2c-2 2-2 6 0 8v12"/>',
    bed: '<path d="M2 18V7M2 13h20v5M22 18v-5a3 3 0 0 0-3-3h-8v3"/><circle cx="6.5" cy="10.5" r="2"/>',
    book: '<path d="M4 4h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v15h-6a2 2 0 0 0-2 2 2 2 0 0 0-2-2H4z"/><path d="M12 5v16"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    flower: '<circle cx="12" cy="9" r="2.5"/><path d="M12 6.5C11 3 13 2 13 2s2 2-1 4.5M14.5 9c3.5-1 4.5 1 4.5 1s-2 2-4.5-1M9.5 9C6 8 5 10 5 10s2 2 4.5-1M12 11.5V22M12 17c-3 0-4-2-4-2M12 19c3 0 4-2 4-2"/>',
    car: '<path d="M3 16v-4l2-5h14l2 5v4H3z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M3 12h18"/>',
    job: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>',
    heart: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>',
    paw: '<circle cx="6" cy="10" r="2"/><circle cx="10" cy="6" r="2"/><circle cx="14" cy="6" r="2"/><circle cx="18" cy="10" r="2"/><path d="M8 17c0-3 2-5 4-5s4 2 4 5-2 3-4 3-4 0-4-3z"/>',
    gift: '<rect x="3" y="9" width="18" height="12"/><path d="M3 13h18M12 9v12M12 9C9 9 7 4 10 4s2 5 2 5c0 0 0-5 3-5s0 5-3 5"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    fuel: '<path d="M4 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M3 21h12M4 10h10M14 8l3 3v7a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
    medical: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7v10M7 12h10"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'
  };
  var CONTACT_RE = /(\bTel\b|Tel\.|Telefon|Fax|www\.|@|E-?Mail|Internet|http|Postfach|☎|Chiffre|Zuschriften|\b[A-Z]{0,2}-?\d{4,5}\s+[A-ZÄÖÜ][a-zäöüß]|str\.\s*\d|straße\s*\d|strasse\s*\d|gasse\s*\d|weg\s*\d)/i;
  var PRICE_RE = /(\bEuro\b|€|\bFr\.|CHF|\bPreis)/;
  function adInline(s) {
    return markIllegible(esc(s)).replace(/\{\{([^}]*)\}\}/g, '<span class="recon" title="Rekonstruiert – im Original unscharf, nicht sicher lesbar">$1</span>');
  }
  function renderAd(a) {
    var st = a.style || { variant: "classic", head: 1 };
    var lines = a.text.split("\n").filter(function (l) { return l.trim() !== ""; });
    var head = lines.slice(0, st.head), body = lines.slice(st.head);
    var bodyHtml = "", contact = [], para = "", prevRaw = "";
    function flush() { if (para) { bodyHtml += '<p class="ad-line">' + para + "</p>"; para = ""; } }
    body.forEach(function (l, i) {
      var isContact = CONTACT_RE.test(l) && i >= body.length - 6;
      if (isContact) { flush(); contact.push(l); return; }
      if (contact.length) { bodyHtml += contact.map(function (c) { return '<div class="ad-contact">' + adInline(c) + "</div>"; }).join(""); contact = []; }
      var bullet = /^\s*[•\-–·*]\s/.test(l), price = PRICE_RE.test(l) && /\d/.test(l) && l.length < 60;
      var cont = para && /-$/.test(prevRaw) && !bullet;
      var standalone = !cont && (bullet || price || l.length <= 22 || (l === l.toUpperCase() && /[A-ZÄÖÜ]{3}/.test(l)));
      if (standalone) { flush(); bodyHtml += '<div class="' + (bullet ? "ad-bullet" : price ? "ad-price" : "ad-line") + '">' + adInline(l) + "</div>"; prevRaw = ""; return; }
      var t = adInline(l);
      if (!para) para = t;
      else if (/-$/.test(prevRaw) && /^(und|oder|bzw\.?|sowie|bis|u\.)(\s|$)/.test(l)) para += " " + t;   // "Wirtschafts- und ..."
      else if (/[a-zäöüß]-$/.test(prevRaw) && /^[a-zäöüß]/.test(l)) para = para.replace(/-$/, "&shy;") + t;   // line-break hyphenation
      else if (/-$/.test(prevRaw)) para += t;   // "Themen-" + "Events"
      else para += " " + t;
      prevRaw = l;
    });
    flush();
    var contactHtml = contact.length ? '<div class="ad-contacts">' + contact.map(function (c) { return '<div class="ad-contact">' + adInline(c) + "</div>"; }).join("") + "</div>" : "";
    var icon = st.icon && ICON[st.icon] ? '<svg class="ad-icon" viewBox="0 0 24 24" aria-hidden="true">' + ICON[st.icon] + "</svg>" : "";
    return '<article class="ad v-' + st.variant + (st.span === 2 ? " wide" : "") + '" data-ad="' + a.key + '" aria-label="Anzeige ' + U(a.key) + '">' +
      '<span class="ad-key">' + U(a.key) + "</span>" +
      '<header class="ad-head">' + icon + "<div>" + head.map(function (l, i) { return '<div class="' + (i === 0 ? "ad-h1" : "ad-h2") + '">' + adInline(l) + "</div>"; }).join("") + "</div></header>" +
      '<div class="ad-body">' + bodyHtml + "</div>" + contactHtml + "</article>";
  }

  function gapText(ex, st, optsFor, labelFor) {
    var locked = lockedOf(st);
    var html = paragraphs(ex.text);
    return html.replace(/\[\[(\d+)\]\]/g, function (_, n) {
      var s = itemStatus(ex, st, n), a = st.answers[n], c = ex.solution[n];
      var fix = "";
      if ((st.checked && a !== c) || (st.revealed && !st.checked)) fix = '<span class="fix" title="richtige Lösung">→ ' + esc(labelFor(c, n)) + "</span>";
      return '<span class="gap ' + (s === "missed" ? "wrong" : s) + '"><span class="gnum">(' + n + ")</span>" +
        selectHtml(n, optsFor(n), a, locked, "gap-select") + fix + "</span>";
    });
  }

  function renderSprach1(ex, st) {
    var g = {}; ex.gaps.forEach(function (x) { g[x.num] = x.options; });
    var h = '<div class="questions"><h2>Text mit Lücken 21–30</h2><div class="gap-text">' +
      gapText(ex, st, function (n) { return ["a", "b", "c"].map(function (k) { return [k, U(k) + ") " + g[n][k]]; }); },
        function (k, n) { return U(k) + ") " + g[n][k]; }) + "</div></div>";
    h += '<div class="card"><h2>Antwortmöglichkeiten</h2><table class="options-table"><tbody>' + ex.gaps.map(function (x) {
      return "<tr><th>" + x.num + "</th><td>" + ["a", "b", "c"].map(function (k) { return "<b>" + U(k) + "</b> " + esc(x.options[k]); }).join(" &nbsp;·&nbsp; ") + "</td></tr>";
    }).join("") + "</tbody></table></div>";
    return h;
  }

  function renderSprach2(ex, st) {
    var w = {}; ex.words.forEach(function (x) { w[x.key] = x.word; });
    var opts = ex.words.map(function (x) { return [x.key, U(x.key) + " – " + x.word]; });
    var used = {}; Object.keys(st.answers).forEach(function (n) { if (st.answers[n]) used[st.answers[n]] = true; });
    var h = '<div class="card"><h2>Wörter (a–o) — jedes Wort passt nur einmal</h2><div class="wordbank">' + ex.words.map(function (x) {
      return '<div class="' + (used[x.key] ? "used" : "") + '"><b>' + U(x.key) + "</b>" + esc(x.word) + "</div>"; }).join("") + "</div></div>";
    h += '<div class="questions"><h2>Text mit Lücken 31–40</h2><div class="gap-text">' +
      gapText(ex, st, function () { return opts; }, function (k) { return U(k) + " – " + w[k]; }) + "</div></div>";
    return h;
  }

  var AUDIO_NOTICE = '<div class="audio-notice" role="note"><b>Hinweis: Die Original-Audioaufnahmen sind nicht vorhanden.</b> ' +
    "Diese Übung enthält die Aufgaben und die offiziellen Lösungen aus dem PDF und ist nur als Textübung nutzbar – " +
    "die echte Hörprüfung kann ohne Audio nicht nachgestellt werden. Ein Hörtext oder Transkript ist im PDF nicht enthalten." +
    '<span class="en" lang="en">Original audio recordings are not available. This exercise currently supports text-based practice using the original PDF questions and official solutions.</span></div>';
  function rfLabel(k) { return k === "+" ? "<b>richtig (+)</b>" : "<b>falsch (−)</b>"; }
  function renderHoeren(ex, st) {
    var locked = lockedOf(st), n0 = ex.statements[0].num, n1 = ex.statements[ex.statements.length - 1].num;
    var h = '<div class="questions hv"><h2>Aufgaben ' + n0 + "–" + n1 + " · richtig oder falsch?</h2>";
    ex.statements.forEach(function (q) {
      var n = String(q.num), a = st.answers[n], c = ex.solution[n];
      h += '<div class="q" role="radiogroup" aria-label="Aufgabe ' + n + '"><div class="q-stem"><span class="q-num">' + n + ".</span>" + esc(q.text) + '</div><div class="rf">';
      [["+", "richtig", "+"], ["-", "falsch", "−"]].forEach(function (o) {
        var k = o[0], cls = "";
        if (st.checked) { if (k === c) cls = a === c ? "correct" : "missed"; else if (k === a) cls = "wrong"; }
        else if (st.revealed && k === c) cls = "correct";
        h += '<label class="opt ' + cls + '"><input type="radio" name="q' + n + '" value="' + k + '" data-n="' + n + '"' +
          (a === k ? " checked" : "") + (locked ? " disabled" : "") + '><span class="letter">' + o[2] + "</span><span>" + o[1] + "</span></label>";
      });
      h += "</div>" + fb(ex, st, n, rfLabel) + "</div>";
    });
    return h + "</div>";
  }

  // ---------- Schreiben: letter tasks (data/writing.js, built by tools/build_writing.py) ----------
  var WCHECK = [["date", "Datum oder Betreff"], ["anrede", "Anrede mit Komma (Liebe … / Lieber …,)"], ["intro", "Einleitung (danken, reagieren)"],
    ["order", "Sinnvolle Reihenfolge, ein Absatz pro Punkt"], ["close", "Schluss (z. B. Ich freue mich auf deine Antwort.)"], ["gruss", "Gruß + Name"]];
  function wordCount(t) { var m = String(t || "").match(/[A-Za-zÄÖÜäöüß0-9]+(?:[-'’][A-Za-zÄÖÜäöüß0-9]+)*/g); return m ? m.length : 0; }
  function wList(a) { return "<ul>" + (a || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function writingTips() {
    var g = W.strategy || {};
    if (!g.goal) return "";
    return '<details class="tips w-tips"' + (prefs.wTipsOpen ? " open" : "") + '><summary>💡 Tips &amp; Strategy <span class="muted">· Schriftlicher Ausdruck</span></summary>' +
      '<p class="small muted">Written for this website – not from the PDF.</p>' +
      '<div class="tip-goal"><b>Goal</b> ' + esc(g.goal) + "</div>" +
      '<div class="tip-grid">' +
      "<section><h4>✓ What counts</h4><ul>" + (g.criteria || []).map(function (c) { return "<li><b>" + esc(c[0]) + ":</b> " + esc(c[1]) + "</li>"; }).join("") + "</ul></section>" +
      "<section><h4>⏱ Time plan · " + esc(String((W.timing || {}).minutes || 30)) + " min</h4><ul>" + (g.time || []).map(function (c) { return "<li><b>" + esc(c[0]) + ":</b> " + esc(c[1]) + "</li>"; }).join("") + "</ul><p class=small>" + esc(g.length || "") + "</p></section>" +
      "<section><h4>✓ Final check</h4>" + wList(g.check) + "</section></div>" +
      '<details class="tip-sub"><summary>🧱 Structure of the letter</summary><table class="w-struct"><tbody>' + (g.structure || []).map(function (r) {
        return "<tr><th>" + esc(r[0]) + '</th><td lang="de">' + esc(r[1]).replace(/\n/g, "<br>") + '</td><td class="small">' + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody></table></details>" +
      '<details class="tip-sub"><summary>💬 Useful phrases (Redemittel)</summary><div class="w-phr">' + (g.phrases || []).map(function (r) {
        return "<section><h4>" + esc(r[0]) + '</h4><ul lang="de">' + r[1].map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>"; }).join("") + "</div></details>" +
      '<p class="small muted">Time: ' + esc((W.timing || {}).source || "") + "</p></details>";
  }
  function writingBar(ex, st) {
    var t = tget(ex.id), ctrl;
    if (t.done) ctrl = '<button type="button" class="btn sm" data-t="reset">↺ Reset</button>';
    else if (t.since) ctrl = '<button type="button" class="btn sm" data-t="pause">⏸ Pause</button><button type="button" class="btn sm ghost" data-t="reset">↺</button>';
    else if (t.started) ctrl = '<button type="button" class="btn sm" data-t="start">▶ Resume</button><button type="button" class="btn sm ghost" data-t="reset">↺</button>';
    else ctrl = '<button type="button" class="btn sm" data-t="start">▶ Start (30 Min.)</button>';
    var c = cfgTeil("schreiben");
    return '<div class="trainer"><div class="tt-row"><div class="tt-teil" id="teilBox"><span class="tt-lab">SCHREIBEN (' + fmtMin(c.minutes) + ') <i class="off" title="' + esc(c.note) + '">offiziell</i></span>' +
      '<span class="tt-time" id="teilTime"></span><span class="tt-sub" id="teilSub"></span>' + ctrl +
      '<button type="button" class="btn sm ok" id="wDone"' + (st.done ? " disabled" : "") + ">✓ Fertig</button></div>" +
      '<span class="tt-count" id="wCount"></span>' +
      '<button type="button" class="btn sm' + (ulMode ? " on" : "") + '" id="ulBtn" aria-pressed="' + ulMode + '" title="Text markieren: Wörter auswählen. Klick auf eine Markierung entfernt sie.">✏️ Underline</button>' +
      (ulMode ? '<button type="button" class="link-btn sm" id="ulClear">Markierungen löschen</button>' : "") + "</div></div>";
  }
  function wCountHtml(st) {
    var n = wordCount(st.text), pts = Object.keys(st.pts || {}).filter(function (k) { return st.pts[k]; }).length;
    return "<b>" + n + "</b> Wörter · Punkte " + pts + "/4";
  }
  function sampleHtml(ex) {
    var s = ex.sample; if (!s) return "";
    var lab = function (k) { return k === "intro" ? "Einleitung" : k === "close" ? "Schluss" : "Punkt " + k.slice(1) + ": " + ex.points[Number(k.slice(1)) - 1]; };
    return '<details class="card w-sample"><summary>📄 Beispielantwort aus dem PDF (Seite ' + s.page + ') – nicht offiziell, mit Fehlern</summary>' +
      '<p class="small">' + esc(s.intro) + "</p>" + s.parts.map(function (p) {
        return '<div class="ws-part"><div class="ws-lab">' + esc(lab(p.key)) + "</div>" + p.lines.map(function (l) {
          return '<div class="ws-line"><div lang="de" class="ws-de">' + esc(l.de) + "</div>" + (l.fix ? '<div lang="de" class="ws-fix">✎ ' + esc(l.fix) + "</div>" : "") + "</div>";
        }).join("") + "</div>";
      }).join("") + '<p class="small"><b>Was fehlt?</b> ' + esc(s.missing) + '</p><p class="small muted">Abschnitts-Zuordnung nach den arabischen Erklärungen im PDF; Korrekturen (✎) für diese Website erstellt.</p></details>';
  }
  function renderWriting(ex, st) {
    st.pts = st.pts || {}; st.chk = st.chk || {};
    var meta = ['<span>Modelltest ' + esc(ex.paper.slice(1)) + "</span>", "<span>PDF-Seite " + ex.pages.join(", ") + "</span>"];
    var h = writingBar(ex, st) + '<div class="ex-body w-body"><div class="ex-head"><h1>Schriftlicher Ausdruck</h1><div class="ex-meta">' + meta.join("") + "</div></div>";
    if (ex.duplicate_of) h += '<div class="dup-notice">Dieser Brief ist im PDF identisch mit ' + "Modelltest " + esc(ex.duplicate_of.slice(1, 3)) + " — Ihr Text wird gemeinsam gespeichert.</div>";
    h += '<div class="instructions">' + esc(ex.situation) + "</div>";
    h += '<article class="card letter reading" lang="de">' + (ex.image ? '<img class="w-img" src="' + esc(ex.image) + '" alt="Foto aus dem PDF: Ferienhaus" loading="lazy">' : "") +
      '<p class="l-anrede">' + esc(ex.anrede) + "</p>" + ex.body.map(function (p) { return "<p>" + p.map(esc).join("<br>") + "</p>"; }).join("") +
      '<p class="l-gruss">' + esc(ex.gruss) + "<br><b>" + esc(ex.name) + "</b></p></article>";
    h += '<div class="card w-task"><p class="w-q">' + esc(ex.task) + '</p><ol class="w-points">' + ex.points.map(function (p, i) {
      return '<li><label><input type="checkbox" data-wpt="' + i + '"' + (st.pts[i] ? " checked" : "") + "> <b>" + esc(p) + "</b></label></li>"; }).join("") + "</ol>" +
      '<p class="w-hint">' + esc(ex.hint) + (ex.extra.length ? " <b>" + ex.extra.map(esc).join(" ") + "</b>" : "") + "</p>" +
      '<p class="small muted">Häkchen setzen, sobald ein Punkt in Ihrem Text beantwortet ist.</p></div>';
    h += writingTips();
    h += '<div class="card w-pad"><h2>Ihr Brief</h2><textarea id="wText" lang="de" spellcheck="false" rows="16" placeholder="Ort, Datum / Betreff …&#10;&#10;Liebe … / Lieber …,&#10;&#10;…" aria-label="Ihr Antwortbrief">' + esc(st.text || "") + "</textarea>" +
      '<div class="w-padbar"><span id="wCount2"></span><span class="muted small" id="wSaved">' + (st.text ? "Gespeichert in diesem Browser" : "Wird automatisch in diesem Browser gespeichert") + "</span>" +
      '<button type="button" class="link-btn sm" id="wCopy">Text kopieren</button></div>' +
      '<details class="w-check"' + (st.done ? " open" : "") + "><summary>✓ Checkliste Form</summary>" + WCHECK.map(function (c) {
        return '<label><input type="checkbox" data-wck="' + c[0] + '"' + (st.chk[c[0]] ? " checked" : "") + "> " + esc(c[1]) + "</label>"; }).join("") + "</details></div>";
    if (st.done) h += '<div class="result card w-result"><div class="r-head">SCHREIBEN · FERTIG</div><div class="r-grid">' +
      '<div class="r-k">WÖRTER</div><div class="r-v"><b>' + (st.words || 0) + "</b>" + ((st.words || 0) < 100 ? ' <span class="bad">unter 100 Wörtern</span>' : "") + "</div>" +
      '<div class="r-k">ZEIT</div><div class="r-v">' + (st.time == null ? '– <span class="muted">(Timer nicht benutzt)</span>' : "<b>" + fmt(st.time) + "</b> / 30:00" + (st.time > 1800000 ? ' <span class="bad">+' + fmt(st.time - 1800000) + "</span>" : "")) + "</div>" +
      '<div class="r-k">PUNKTE</div><div class="r-v">' + Object.keys(st.pts).filter(function (k) { return st.pts[k]; }).length + " / 4 abgehakt</div>" +
      '<div class="r-k">FORM</div><div class="r-v">' + Object.keys(st.chk).filter(function (k) { return st.chk[k]; }).length + " / " + WCHECK.length + " abgehakt</div></div>" +
      '<p class="small">Es gibt keine automatische Bewertung. Prüfen Sie Ihren Text mit der Checkliste und den Tipps – oder lassen Sie ihn von einer Lehrkraft korrigieren.</p>' +
      '<button type="button" class="btn sm" id="wEdit">✎ Weiter bearbeiten</button></div>';
    h += sampleHtml(ex);
    var ty = (ex.typos || []), gen = W.general_notes || [];
    if (ty.length || gen.length) h += '<div class="card notes"><details><summary>Anmerkungen: Schreibfehler im PDF</summary><p class="small">Der Text oben wurde für diese Website korrigiert. Hier sehen Sie, was im PDF stand („…“) und die Korrektur (→).</p><ul>' +
      ty.map(function (t) { return '<li><span lang="de">„' + esc(t.pdf) + "“</span> → " + esc(t.fix) + "</li>"; }).join("") + gen.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul></details></div>";
    h += "</div>";
    $("exercise").innerHTML = h;
    applyUnderlines(ex); syncTimers(ex); tickBar(); wRefresh(st);
    $("position").innerHTML = '<span class="pl">Brief </span>' + (idx + 1) + '<span class="pl"> von </span><span class="ps">/</span>' + list.length;
    $("position").setAttribute("aria-label", "Brief " + (idx + 1) + " von " + list.length);
    $("prevBtn").disabled = idx === 0; $("nextBtn").disabled = idx === list.length - 1;
    $("resetBtn").disabled = false;
    prefs.current = ex.id; save(PREF_KEY, prefs);
    if (location.hash !== "#" + ex.id) history.replaceState(null, "", "#" + ex.id);
    document.title = "Schriftlicher Ausdruck · Modelltest " + ex.paper.slice(1) + " – TELC B1";
    renderVocab(ex); renderOverview();
  }
  function wRefresh(st) {
    var a = $("wCount"), b = $("wCount2"); if (a) a.innerHTML = wCountHtml(st); if (b) b.innerHTML = wCountHtml(st);
  }
  var wSaveT = null;
  document.addEventListener("input", function (e) {
    if (e.target.id !== "wText") return;
    var ex = current(), st = state(ex); st.text = e.target.value; st.words = wordCount(st.text); wRefresh(st);
    if (st.text && !tget(ex.id).started && !tget(ex.id).done) { /* timer is started by the user, not by typing */ }
    clearTimeout(wSaveT); wSaveT = setTimeout(function () { persist(); var s_ = $("wSaved"); if (s_) s_.textContent = "Gespeichert in diesem Browser"; }, 400);
  });
  document.addEventListener("change", function (e) {
    var t = e.target, ex = current(); if (!ex || ex.type !== "schreiben" || !t.getAttribute) return;
    var st = state(ex);
    if (t.hasAttribute("data-wpt")) { st.pts = st.pts || {}; st.pts[t.getAttribute("data-wpt")] = t.checked; persist(); wRefresh(st); }
    if (t.hasAttribute("data-wck")) { st.chk = st.chk || {}; st.chk[t.getAttribute("data-wck")] = t.checked; persist(); }
  });
  document.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("w-tips")) { prefs.wTipsOpen = e.target.open; save(PREF_KEY, prefs); } }, true);
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b || !b.closest("#exercise")) return;
    var ex = current(); if (!ex || ex.type !== "schreiben") return;
    var st = state(ex);
    if (b.id === "wDone") {
      var pts = Object.keys(st.pts || {}).filter(function (k) { return st.pts[k]; }).length;
      if (!wordCount(st.text) && !confirm("Sie haben noch nichts geschrieben. Trotzdem als fertig markieren?")) return;
      if (pts < 4 && !confirm("Erst " + pts + " von 4 Punkten abgehakt. Trotzdem fertig?")) return;
      var t = tget(ex.id); tpause(ex.id); if (t.started) t.done = true;
      st.done = true; st.words = wordCount(st.text); st.time = t.started ? tel(t) : null; st.doneAt = new Date().toISOString(); persist(); saveT(); render();
      var r = document.querySelector(".w-result"); if (r && r.scrollIntoView) r.scrollIntoView({ block: "center", behavior: "smooth" });
    } else if (b.id === "wEdit") { st.done = false; persist(); render(); var ta = $("wText"); if (ta) ta.focus(); }
    else if (b.id === "wCopy") {
      var ta2 = $("wText"); if (!ta2) return;
      var ok = function () { b.textContent = "Kopiert ✓"; setTimeout(function () { b.textContent = "Text kopieren"; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta2.value).then(ok, function () { ta2.select(); });
      else { ta2.select(); try { document.execCommand("copy"); ok(); } catch (err) { /* ignore */ } }
    }
  });

  function render() {
    list = visibleList();
    if (!list.length) { $("exercise").innerHTML = "<p>Keine Übungen für diesen Filter.</p>"; renderOverview(); return; }
    if (idx >= list.length) idx = list.length - 1;
    var ex = list[idx], st = state(ex);
    if (ex.type === "schreiben") { renderWriting(ex, st); return; }
    var body = { lesen1: renderLesen1, lesen2: renderLesen2, lesen3: renderLesen3, sprach1: renderSprach1, sprach2: renderSprach2,
      hoeren1: renderHoeren, hoeren2: renderHoeren, hoeren3: renderHoeren }[ex.type](ex, st);
    $("exercise").innerHTML = trainerHtml(ex, st) + '<div class="ex-body">' + headerHtml(ex) + (areaOf(ex) === "hv" ? AUDIO_NOTICE : "") +
      (examOn() ? "" : tipsHtml(ex)) + (inExam(ex) && T.exam.teilDone[ex.id] ? '<div class="notice exam-note">Teil abgegeben. Ergebnisse nach „Submit exam“.</div>' : "") +
      scoreHtml(st) + resultHtml(ex, st) + body + notesHtml(ex) + "</div>";
    if (ex.type === "lesen3") markChosenAds(ex, st);
    decorate(ex, st); applyUnderlines(ex); syncTimers(ex); tickBar();
    $("position").innerHTML = '<span class="pl">Übung </span>' + (idx + 1) + '<span class="pl"> von </span><span class="ps">/</span>' + list.length;
    $("position").setAttribute("aria-label", "Übung " + (idx + 1) + " von " + list.length);
    $("prevBtn").disabled = idx === 0;
    $("nextBtn").disabled = idx === list.length - 1;
    $("checkBtn").disabled = lockedOf(st);
    $("solutionBtn").textContent = st.revealed ? "Lösung zeigen ✓" : "Lösung zeigen";
    $("solutionBtn").disabled = st.revealed || examOn();
    $("resetBtn").disabled = examOn() && inExam(ex);
    prefs.current = ex.id; save(PREF_KEY, prefs);
    if (location.hash !== "#" + ex.id) history.replaceState(null, "", "#" + ex.id);
    document.title = TYPE_LABEL[ex.type] + " · Modelltest " + ex.paper.slice(1) + " – TELC B1";
    renderVocab(ex);
    renderOverview();
  }

  function badge(ex) {
    var st = progress[canon(ex)];
    if (ex.type === "schreiben") return !st ? "" : st.done ? '<span class="badge done-full">✓ ' + (st.words || 0) + " W.</span>" : st.text ? '<span class="badge">Entwurf</span>' : "";
    if (!st || !st.checked || st.total == null) return st && st.revealed ? '<span class="badge">Lösung</span>' : "";
    return '<span class="badge ' + (st.score === st.total ? "done-full" : "done-part") + '">' + st.score + "/" + st.total + "</span>";
  }

  function renderOverview() {
    var html = "", lastPaper = null, done = 0;
    list.forEach(function (ex, i) {
      if (ex.paper !== lastPaper) { html += '<div class="ov-paper">Modelltest ' + ex.paper.slice(1) + "</div>"; lastPaper = ex.paper; }
      var st = progress[canon(ex)]; if (st && (st.checked || st.done)) done++;
      var label = ex.type === "schreiben" ? "Brief an " + ex.name.replace(/^(Dein|Deine)\s+/, "") + (ex.duplicate_of ? " (Wdh.)" : "") :
        SHORT[ex.type] + (ex.id.slice(-1) === "b" ? " (Variante)" : "") + (ex.topic ? " · " + ex.topic : "");
      html += '<button class="ov-item' + (i === idx ? " active" : "") + '" data-i="' + i + '"' + (i === idx ? ' aria-current="true"' : "") + '>' +
        '<span class="num">' + (i + 1) + '</span><span class="lbl">' + esc(label) + "</span>" + badge(ex) + "</button>";
    });
    $("ovList").innerHTML = html;
    $("ovStats").textContent = done + " von " + list.length + (prefs.area === "sc" ? " Briefen geschrieben" : " Übungen bearbeitet");
    var act = $("ovList").querySelector(".active");
    if (act && act.scrollIntoView && !overviewScrolled) { act.scrollIntoView({ block: "nearest" }); }
  }
  var overviewScrolled = false;

  // ---------- actions ----------
  function current() { return list[idx]; }
  function check() {
    var ex = current(), st = state(ex), n = nums(ex), score = 0;
    n.forEach(function (k) { if (st.answers[k] === ex.solution[k]) score++; });
    st.checked = true; st.score = score; st.total = n.length; persist(); render();
    var s = document.querySelector(".score"); if (s && s.scrollIntoView) s.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function reveal() { if (examOn()) return; var st = state(current()); tpause(current().id); st.revealed = true; persist(); render(); }
  function resetEx() {
    var ex = current(), t = tget(ex.id); if (examOn() && inExam(ex)) return;
    if (ex.type === "schreiben") {
      var ws_ = progress[canon(ex)] || {};
      if ((ws_.text || t.started) && !confirm("Brief zurücksetzen? Ihr Text (" + (ws_.words || 0) + " Wörter), die Checklisten und der Timer werden gelöscht.")) return;
      progress[canon(ex)] = { answers: {}, checked: false, revealed: false, score: null, total: null }; treset(ex.id); persist(); render(); return;
    }
    if (t.started && !confirm("Übung zurücksetzen? Antworten und Teil-Timer (" + fmt(tel(t)) + ") werden zurückgesetzt.")) return;
    progress[canon(ex)] = { answers: {}, checked: false, revealed: false, score: null, total: null }; treset(ex.id); persist(); render();
  }
  function go(d) { var n = idx + d; if (n < 0 || n >= list.length) return; idx = n; render(); $("main").focus(); window.scrollTo(0, 0); }

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.closest && t.closest("#exercise") && t.getAttribute("data-n")) {
      var st = state(current()); if (lockedOf(st)) return;
      st.answers[t.getAttribute("data-n")] = t.value || undefined;
      if (!t.value) delete st.answers[t.getAttribute("data-n")];
      persist(); refreshCounts();
      if (current().type === "lesen1") syncPick(t, current());
      if (current().type === "lesen3") markChosenAds(current(), st);
      if (current().type === "sprach2") {
        var used = {}; Object.keys(st.answers).forEach(function (k) { used[st.answers[k]] = true; });
        Array.prototype.forEach.call(document.querySelectorAll(".wordbank div"), function (d) {
          var key = d.querySelector("b").textContent.toLowerCase(); d.classList.toggle("used", !!used[key]);
        });
      }
    }
  });
  $("prevBtn").onclick = function () { go(-1); };
  $("nextBtn").onclick = function () { go(1); };
  $("checkBtn").onclick = function () { submitTeil(); };
  $("histBtn").onclick = function () { showHistory(); };
  $("solutionBtn").onclick = reveal;
  $("resetBtn").onclick = resetEx;
  $("ovList").onclick = function (e) {
    var b = e.target.closest(".ov-item"); if (!b) return;
    idx = Number(b.getAttribute("data-i")); overviewScrolled = true; render(); overviewScrolled = false;
    $("overview").classList.remove("open"); window.scrollTo(0, 0);
  };
  $("menuBtn").onclick = function () { if (document.body.classList.contains("view-gr") && window.GrammarApp) { window.GrammarApp.toggleSide(); return; } $("overview").classList.toggle("open"); };
  $("closeOverview").onclick = function () { $("overview").classList.remove("open"); };
  function syncAreaUi() {
    Array.prototype.forEach.call(document.querySelectorAll(".area-tab"), function (b) {
      var on = b.getAttribute("data-area") === prefs.area; b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false");
    });
    Array.prototype.forEach.call($("typeFilter").options, function (o) {
      var a = o.getAttribute("data-area"); o.hidden = !!a && a !== prefs.area; o.disabled = o.hidden;
    });
    if ($("typeFilter").selectedOptions[0] && $("typeFilter").selectedOptions[0].disabled) prefs.type = "all";
    $("typeFilter").value = prefs.type || "all";
    $("dupeCount").textContent = String(ALL.filter(function (e) { return areaOf(e) === prefs.area; }).length);
    document.body.setAttribute("data-area", prefs.area);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".area-tab"), function (b) {
    b.onclick = function () {
      var a = b.getAttribute("data-area");
      if (a === "gr") { prefs.view = "gr"; save(PREF_KEY, prefs); if (window.GrammarApp) window.GrammarApp.open(); return; }
      var wasGr = !!(window.GrammarApp && window.GrammarApp.isOpen());
      if (wasGr) { prefs.view = "ex"; save(PREF_KEY, prefs); if (window.GrammarApp) window.GrammarApp.close(); syncAreaUi(); if (a === prefs.area) { render(); window.scrollTo(0, 0); return; } }
      if (a === prefs.area) return;
      var last = prefs["last_" + a];
      prefs["last_" + prefs.area] = current() && current().id;
      prefs.area = a; prefs.type = "all"; save(PREF_KEY, prefs); syncAreaUi(); list = visibleList(); setIndexById(last); render(); window.scrollTo(0, 0);
    };
  });
  $("showDupes").checked = !!prefs.showDupes;
  syncAreaUi();
  $("showDupes").onchange = function () { var id = current() && current().id; prefs.showDupes = this.checked; save(PREF_KEY, prefs); list = visibleList(); setIndexById(id); render(); };
  $("typeFilter").onchange = function () { var id = current() && current().id; prefs.type = this.value; save(PREF_KEY, prefs); list = visibleList(); setIndexById(id); render(); };
  $("resetAll").onclick = function () {
    if (confirm("Gesamten Fortschritt (alle Antworten und Ergebnisse) löschen?")) { progress = {}; persist(); render(); }
  };
  document.addEventListener("keydown", function (e) {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (document.body.classList.contains("view-gr")) return;
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  });
  window.addEventListener("hashchange", function () {
    if (location.hash.indexOf("#g/") === 0) return;   // Grammar Academy route (js/grammar.js)
    if (window.GrammarApp && window.GrammarApp.isOpen()) { prefs.view = "ex"; save(PREF_KEY, prefs); window.GrammarApp.close(); syncAreaUi(); }
    setIndexById(location.hash.slice(1)); render();
  });


  // ---------- Wortschatz (data/vocab.js, built from extraction/vocab) ----------
  var VOC = window.VOCAB || {};
  var VCAT = [["P", "Ausdrücke & Wendungen", "expressions"], ["V", "Verben", "verbs"], ["N", "Nomen", "nouns"],
    ["A", "Adjektive & Adverbien", "adjectives & adverbs"], ["K", "Konnektoren & kleine Wörter", "connectors"]];
  var VKIND = { sim: ["Ähnliche Bedeutung", "similar meaning"], rel: ["Verwandte Wörter", "related words"],
    opp: ["Gegenteil", "opposites"], telc: ["TELC-Tipp", "paraphrase in text and task"] };
  var mqDock = window.matchMedia ? window.matchMedia("(min-width: 1280px)") : { matches: true };
  var vocabOpen = mqDock.matches ? prefs.vocabOpen !== false : false;
  var vocabFor = null;
  function fold(s) { return String(s || "").toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function azKey(w) { return String(w).replace(/^(der|die|das|sich)\s+/i, "").replace(/[·(]/g, "").toLowerCase(); }
  function vocabData(ex) { return VOC[canon(ex)] || null; }
  function applyVocab() {
    var docked = mqDock.matches;
    document.body.classList.toggle("vocab-open", vocabOpen);
    document.body.classList.toggle("vocab-docked", docked);
    $("vocabBackdrop").hidden = !(vocabOpen && !docked);
    $("vocabBtn").setAttribute("aria-expanded", vocabOpen ? "true" : "false");
    $("vocabBtn").classList.toggle("active", vocabOpen);
    $("vocab").setAttribute("aria-hidden", vocabOpen ? "false" : "true");
    if ("inert" in $("vocab")) $("vocab").inert = !vocabOpen;
  }
  function setVocab(open) {
    vocabOpen = open;
    if (mqDock.matches) { prefs.vocabOpen = open; save(PREF_KEY, prefs); }
    applyVocab();
    if (open && !mqDock.matches) setTimeout(function () { $("vocabClose").focus(); }, 60);
    if (!open && !mqDock.matches) $("vocabBtn").focus();
  }
  function vItem(it) {
    var seen = it.seen && fold(it.seen.replace(/…/g, " ")).replace(/\s+/g, " ") !== fold(it.de) ? it.seen.replace(/…/g, " … ") : "";
    return '<li class="vi' + (it.star ? " star" : "") + (it.basic ? " basic" : "") + (it.all ? " az" : "") + '" data-q="' + esc(fold([it.de, it.en, it.g, it.note, it.seen].join(" "))) + '">' +
      '<div class="vi-de" lang="de"><span class="vi-w">' + esc(it.de) + "</span>" + (it.g ? ' <span class="vi-g">' + esc(it.g) + "</span>" : "") +
      (it.sep ? ' <span class="vi-tag" title="trennbares Verb (separable verb)">trennbar</span>' : "") +
      (it.star ? ' <span class="vi-star" title="Kommt in ' + it.star + ' verschiedenen Übungen vor – lohnt sich für die Prüfung">⭐ Exam useful</span>' : "") +
      (it.basic ? ' <span class="vi-basic" title="Grundwortschatz A1–A2">A1–A2</span>' : "") +
      (it.para ? ' <span class="vi-para" title="Hat ein Wort mit ähnlicher Bedeutung in dieser Übung – siehe ↔ Wortgruppen">🔄 Paraphrase</span>' : "") + "</div>" +
      '<div class="vi-en" lang="en">' + esc(it.en) + "</div>" +
      (it.note ? '<div class="vi-note">' + esc(it.note) + "</div>" : "") +
      (seen ? '<div class="vi-seen">im Text: <i lang="de">' + esc(seen) + "</i></div>" : "") +
      (it.x ? '<button type="button" class="vi-exbtn" aria-expanded="false"><span class="car" aria-hidden="true">▸</span> Beispiel</button>' +
        '<div class="vi-ex"><div><p lang="de">' + esc(it.x[0]) + '</p><p class="en" lang="en">' + esc(it.x[1]) + "</p></div></div>" : "") +
      "</li>";
  }
  function vGroup(g) {
    var k = VKIND[g.kind] || VKIND.rel;
    var q = fold(g.words.map(function (w) { return w.de + " " + w.en; }).join(" ") + " " + g.en + " " + (g.note || ""));
    return '<li class="vg vg-' + esc(g.kind) + '" data-q="' + esc(q) + '"><div class="vg-kind">' + esc(k[0]) + ' <span lang="en">· ' + esc(k[1]) + "</span></div>" +
      '<div class="vg-words" lang="de">' + g.words.map(function (w) { return esc(w.de); }).join(' <span class="arr" aria-label="und">' + (g.kind === "opp" ? "≠" : "↔") + "</span> ") + "</div>" +
      '<div class="vg-en" lang="en">' + esc(g.en) + "</div>" +
      '<ul class="vg-list">' + g.words.map(function (w) { return '<li><b lang="de">' + esc(w.de) + '</b> <span lang="en">' + esc(w.en) + "</span></li>"; }).join("") + "</ul>" +
      (g.note ? '<div class="vg-note">' + esc(g.note) + "</div>" : "") + "</li>";
  }
  var vocabCat = "all";
  function renderVocab(ex) {
    var v = vocabData(ex), key = canon(ex);
    $("vocabCount").textContent = v ? String(v.items.length) : "";
    if (vocabFor === key) return;
    vocabFor = key; $("vocabSearch").value = "";
    if (!v || !v.items.length) {
      $("vocabSub").textContent = ""; $("vocabChips").innerHTML = "";
      $("vocabList").innerHTML = '<p class="vc-empty">Für diese Übung ist noch kein Wortschatz vorhanden.</p>'; return;
    }
    var nb = v.items.filter(function (i) { return i.basic && !i.all; }).length, nall = v.items.filter(function (i) { return i.all; }).length;
    $("vocabSub").textContent = (v.items.length - nall) + " Lernwörter (davon " + nb + " A1–A2) + " + nall + " weitere Wörter A–Z – alle Wörter dieser Übung";
    var h = "", chips = [["all", "Alle", v.items.length]];
    VCAT.forEach(function (c) {
      var its = v.items.filter(function (i) { return i.c === c[0] && !i.basic && !i.all; }).concat(v.items.filter(function (i) { return i.c === c[0] && i.basic && !i.all; }));
      if (!its.length) return;
      chips.push([c[0], c[1].split(" ")[0], its.length]);
      h += '<section class="vc-sec" data-cat="' + c[0] + '"><h3>' + esc(c[1]) + ' <span class="vc-n">' + its.length + "</span></h3><ul>" + its.map(vItem).join("") + "</ul></section>";
    });
    var nStar = v.items.filter(function (i) { return i.star; }).length, nBasic = v.items.filter(function (i) { return i.basic; }).length;
    var nAll = v.items.filter(function (i) { return i.all; }).length;
    nBasic = v.items.filter(function (i) { return i.basic && !i.all; }).length;
    if (nBasic) chips.splice(1, 0, ["B1", "B1-Wörter", v.items.length - nBasic - nAll], ["A2", "A1–A2 Basis", nBasic]);
    if (nStar) chips.splice(1, 0, ["S", "⭐ Exam useful", nStar]);
    if (v.groups.length) {
      chips.splice(1 + (nStar ? 1 : 0) + (nBasic ? 2 : 0), 0, ["G", "↔ Wortgruppen", v.groups.length]);
      h += '<section class="vc-sec vc-groups" data-cat="G"><h3>↔ Ähnliche &amp; verwandte Wörter <span class="vc-n">' + v.groups.length + "</span></h3>" +
        '<p class="vc-hint">Im Test steht oft ein anderes Wort als im Text. Diese Gruppen helfen, Umschreibungen zu erkennen.</p><ul>' + v.groups.map(vGroup).join("") + "</ul></section>";
    }
    var az = v.items.filter(function (i) { return i.all; }).sort(function (a, b) { return azKey(a.de).localeCompare(azKey(b.de), "de"); });
    if (az.length) {
      chips.push(["Z", "Alle Wörter A–Z", az.length]);
      h += '<section class="vc-sec vc-az" data-cat="Z"><h3>Alle weiteren Wörter aus dem Text (A–Z) <span class="vc-n">' + az.length + "</span></h3>" +
        '<p class="vc-hint">Jedes weitere Wort dieser Übung – mit Grundform und Bedeutung. Namen von Personen, Orten und Firmen sind nicht aufgeführt.</p><ul>' + az.map(vItem).join("") + "</ul></section>";
    }
    if (!chips.some(function (c) { return c[0] === vocabCat; })) vocabCat = "all";
    $("vocabChips").innerHTML = chips.map(function (c) {
      return '<button type="button" class="vc-chip" data-cat="' + c[0] + '" aria-pressed="' + (c[0] === vocabCat) + '">' + esc(c[1]) + ' <span>' + c[2] + "</span></button>";
    }).join("");
    $("vocabList").innerHTML = h + '<p class="vc-empty vc-none" hidden>Keine Treffer. / No matches.</p>';
    $("vocabList").scrollTop = 0;
    filterVocab();
  }
  function filterVocab() {
    var q = fold($("vocabSearch").value.trim()), any = false;
    Array.prototype.forEach.call($("vocabList").querySelectorAll("section"), function (sec) {
      var vis = 0, catOk = vocabCat === "all" || vocabCat === "S" || vocabCat === "B1" || vocabCat === "A2" || sec.getAttribute("data-cat") === vocabCat || !!q;
      Array.prototype.forEach.call(sec.querySelectorAll("li[data-q]"), function (li) {
        var on = catOk && (!q || li.getAttribute("data-q").indexOf(q) >= 0) && (vocabCat !== "S" || !!q || li.classList.contains("star")) &&
          (vocabCat !== "A2" || !!q || li.classList.contains("basic") && !li.classList.contains("az")) && (vocabCat !== "B1" || !!q || li.classList.contains("vi") && !li.classList.contains("basic") && !li.classList.contains("az")); li.hidden = !on; if (on) vis++;
      });
      sec.hidden = !vis; if (vis) any = true;
    });
    var none = $("vocabList").querySelector(".vc-none"); if (none) none.hidden = any;
  }
  $("vocabChips").onclick = function (e) {
    var b = e.target.closest(".vc-chip"); if (!b) return;
    vocabCat = b.getAttribute("data-cat");
    Array.prototype.forEach.call($("vocabChips").children, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
    $("vocabSearch").value = ""; filterVocab(); $("vocabList").scrollTop = 0;
  };
  $("vocabBtn").onclick = function () { setVocab(!vocabOpen); };
  $("vocabClose").onclick = function () { setVocab(false); };
  $("vocabBackdrop").onclick = function () { setVocab(false); };
  $("vocabSearch").oninput = filterVocab;
  $("vocabList").onclick = function (e) {
    var b = e.target.closest(".vi-exbtn"); if (!b) return;
    var li = b.closest(".vi"), open = !li.classList.contains("ex-open");
    li.classList.toggle("ex-open", open); b.setAttribute("aria-expanded", open ? "true" : "false");
  };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && vocabOpen && !mqDock.matches) setVocab(false); });
  var onMq = function () { vocabOpen = mqDock.matches ? prefs.vocabOpen !== false : false; applyVocab(); };
  if (mqDock.addEventListener) mqDock.addEventListener("change", onMq); else if (mqDock.addListener) mqDock.addListener(onMq);
  applyVocab();


  // =====================================================================
  // ---------- Timing · Exam mode · Mark for review · Underline · History ----------
  // =====================================================================
  var STRAT = window.STRATEGY || { timing: { teile: {}, areas: {} }, teile: {}, exTips: {}, general: {} };
  var TKEY = "telcB1.timing.v1", UKEY = "telcB1.underline.v1";
  var T = load(TKEY, null) || {};
  T.teil = T.teil || {}; T.history = T.history || []; T.exam = T.exam || null;
  var UL = load(UKEY, {});
  var ulMode = false;
  function now() { return Date.now(); }
  function saveT() { T.lastSeen = now(); save(TKEY, T); }
  // after the page was closed for more than 2 minutes, running timers are paused at the moment of closing
  (function () {
    var gap = T.lastSeen ? now() - T.lastSeen : 0;
    if (gap <= 120000) return;
    var cut = T.lastSeen;
    Object.keys(T.teil).forEach(function (k) { var t = T.teil[k]; if (t.since) { t.elapsed += Math.max(0, cut - t.since); t.since = null; t.autoPaused = true; } });
    if (T.exam && T.exam.since) { T.exam.elapsed += Math.max(0, cut - T.exam.since); T.exam.since = null; T.exam.autoPaused = true; }
    saveT();
  })();
  window.addEventListener("pagehide", saveT);

  function cfgTeil(type) { if (type === "schreiben") return { minutes: (W.timing || {}).minutes || 30, official: true, note: (W.timing || {}).source || "", items: 0 }; return (STRAT.timing.teile || {})[type] || { minutes: 15, official: false, items: 0 }; }
  function allocMs(type) { return Math.round(cfgTeil(type).minutes * 60000); }
  function tget(id) { return T.teil[id] || (T.teil[id] = { elapsed: 0, since: null, started: false, done: false }); }
  function tel(t) { return Math.max(0, t.elapsed + (t.since ? Math.max(0, now() - t.since) : 0)); }
  function trun(id) { var t = tget(id); if (!t.since && !t.done) { t.since = now(); t.started = true; t.autoPaused = false; t.navPaused = false; saveT(); } }
  function tpause(id, why) { var t = T.teil[id]; if (t && t.since) { t.elapsed += now() - t.since; t.since = null; if (why) t[why] = true; saveT(); } }
  function treset(id) { T.teil[id] = { elapsed: 0, since: null, started: false, done: false }; saveT(); }
  function examOn() { return !!(T.exam && !T.exam.submitted); }
  function examEl() { var e = T.exam; return e ? Math.max(0, e.elapsed + (e.since ? Math.max(0, now() - e.since) : 0)) : 0; }
  function examAlloc(area) { var a = (STRAT.timing.areas || {})[area]; return Math.round((a ? a.minutes : 90) * 60000); }
  function inExam(ex) { return examOn() && ex && T.exam.ids.indexOf(ex.id) >= 0; }
  function anyRunning() { return (T.exam && T.exam.since) || Object.keys(T.teil).some(function (k) { return T.teil[k].since; }); }
  setInterval(function () { if (anyRunning()) saveT(); }, 15000);

  function fmt(ms) { ms = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(ms / 60), s = ms % 60; return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s; }
  function fmtMin(min) { return min < 1 ? Math.round(min * 60) + " S" : min + " MIN"; }
  function lockedOf(st) { return st.checked || st.revealed || !!st.locked; }

  function paperTeile(ex) { return ALL.filter(function (e) { return e.paper === ex.paper && areaOf(e) === areaOf(ex); }); }
  function teilName(e) { return SHORT[e.type] + (e.id.slice(-1) === "b" ? "b" : ""); }
  function answeredOf(e) { var st = progress[canon(e)] || { answers: {} }; return Object.keys(e.solution).filter(function (n) { return st.answers && st.answers[n]; }).length; }
  function flagsOf(e) { var st = progress[canon(e)] || {}; return Object.keys(st.flags || {}).filter(function (n) { return st.flags[n]; }).map(Number).sort(function (a, b) { return a - b; }); }
  function missingOf(e) { var st = progress[canon(e)] || { answers: {} }; return nums(e).filter(function (n) { return !(st.answers && st.answers[n]); }); }

  // navigate to an exact exercise id, even if duplicates are hidden or a filter is active
  function gotoId(id) {
    var target = ALL.find(function (e) { return e.id === id; }); if (!target) return;
    if (target.duplicate_of && !prefs.showDupes) { prefs.showDupes = true; $("showDupes").checked = true; }
    if (prefs.type !== "all" && prefs.type !== target.type) prefs.type = "all";
    if (areaOf(target) !== prefs.area) prefs.area = areaOf(target);
    save(PREF_KEY, prefs); syncAreaUi(); list = visibleList();
    idx = Math.max(0, list.findIndex(function (e) { return e.id === id; })); render(); window.scrollTo(0, 0);
  }

  // timers follow the exercise on screen: practice → leaving a running Teil pauses it; exam → only the Teil on screen runs
  var shownId = null;
  function syncTimers(ex) {
    if (shownId && shownId !== ex.id && !examOn()) tpause(shownId, "navPaused");
    if (examOn()) {
      T.exam.ids.forEach(function (id) { if (id !== ex.id) tpause(id); });
      if (inExam(ex) && T.exam.since && !T.exam.teilDone[ex.id]) trun(ex.id);
    }
    shownId = ex.id;
  }

  // ---------- trainer bar ----------
  function trainerHtml(ex, st) {
    var teile = paperTeile(ex), area = areaOf(ex), c = cfgTeil(ex.type), t = tget(ex.id), ex_on = examOn(), mine = inExam(ex);
    var tabs = teile.map(function (e) {
      var on = e.id === ex.id, done = (progress[canon(e)] || {}).checked || (ex_on && T.exam.teilDone[e.id]);
      return '<button type="button" class="tt-tab' + (on ? " on" : "") + (done ? " done" : "") + '" data-goto="' + e.id + '">' + esc(teilName(e)) + " · " + answeredOf(e) + "/" + nums(e).length + "</button>";
    }).join("");
    var examBox;
    if (ex_on) {
      var other = T.exam.paper !== ex.paper || T.exam.area !== area;
      examBox = '<div class="tt-exam running"><span class="tt-lab">EXAM · MT ' + esc(T.exam.paper.slice(1)) + '</span><span class="tt-time" id="examTime"></span><span class="tt-sub" id="examSub"></span>' +
        (other ? '<button type="button" class="btn sm" data-goto="' + T.exam.ids[0] + '">↩ Zur Prüfung</button>' :
          '<button type="button" class="btn sm" id="examPause"></button>') + "</div>";
    } else {
      var src = (STRAT.timing.areas || {})[area] || {};
      examBox = '<div class="tt-exam"><span class="tt-lab" title="' + esc(src.source || "") + '">EXAM' + (area === "hv" ? " · LESEZEIT" : "") + (src.official ? ' <i class="off">offiziell</i>' : "") + '</span><span class="tt-time">' + fmt(examAlloc(area)) +
        '</span><button type="button" class="btn sm" id="examStart">▶ Start exam</button>' +
        (T.exam && T.exam.submitted ? '<button type="button" class="btn sm ghost" id="examLast" title="Letzte Prüfungsauswertung">📊</button>' : "") + "</div>";
    }
    var label = SHORT[ex.type].replace("Sprachb.", "Sprachbausteine").replace("Lesen", "Lesen").toUpperCase() + " (" + fmtMin(c.minutes) + ")";
    var badge = c.official ? '<i class="off" title="' + esc(c.note || "") + '">offiziell</i>' : '<i class="rec" title="Empfohlene Übungszeit – keine offizielle TELC-Vorgabe">Empfehlung</i>';
    var ctrl;
    if (ex_on && mine) ctrl = T.exam.teilDone[ex.id] ? '<span class="tt-note">abgegeben</span>' : '<span class="tt-note">läuft mit der Prüfung</span>';
    else if (ex_on) ctrl = '<span class="tt-note">nicht Teil der laufenden Prüfung</span>';
    else if (t.done) ctrl = '<button type="button" class="btn sm" data-t="reset">↺ Reset</button>';
    else if (t.since) ctrl = '<button type="button" class="btn sm" data-t="pause">⏸ Pause</button><button type="button" class="btn sm ghost" data-t="reset">↺</button>';
    else if (t.started) ctrl = '<button type="button" class="btn sm" data-t="start">▶ Resume</button><button type="button" class="btn sm ghost" data-t="reset">↺</button>';
    else ctrl = '<button type="button" class="btn sm" data-t="start">▶ Start Teil</button>';
    var submitted = st.checked || (ex_on && T.exam.teilDone[ex.id]);
    var flags = flagsOf(ex), ans = answeredOf(ex), tot = nums(ex).length;
    return '<div class="trainer' + (ex_on ? " exam" : "") + '">' +
      '<div class="tt-row"><div class="tt-tabs" role="tablist" aria-label="Teile dieses Modelltests">' + tabs + "</div>" + examBox + "</div>" +
      '<div class="tt-row"><div class="tt-teil" id="teilBox"><span class="tt-lab">' + esc(label) + " " + badge + '</span><span class="tt-time" id="teilTime"></span><span class="tt-sub" id="teilSub"></span>' + ctrl +
      '<button type="button" class="btn sm ok" id="submitTeil"' + (submitted || st.revealed ? " disabled" : "") + ">✓ Submit " + esc(teilName(ex).replace("Sprachb. ", "SB ")) + "</button></div>" +
      '<span class="tt-count" id="ttCount">' + ans + "/" + tot + " answered" + (flags.length ? ' · <b class="fl">⚑ ' + flags.join(", ") + "</b>" : "") + "</span>" +
      '<button type="button" class="btn sm' + (ulMode ? " on" : "") + '" id="ulBtn" aria-pressed="' + ulMode + '" title="Text markieren: Wörter auswählen. Klick auf eine Markierung entfernt sie.">✏️ Underline</button>' +
      (ulMode ? '<button type="button" class="link-btn sm" id="ulClear">Markierungen löschen</button>' : "") +
      '<button type="button" class="btn sm ghost" id="histBtn2" title="Verlauf / Zeitstatistik">📊</button>' +
      (ex_on && !(T.exam.paper !== ex.paper || T.exam.area !== area) ? '<button type="button" class="btn sm ok" id="examSubmit">Submit exam</button><button type="button" class="link-btn sm" id="examCancel">Prüfung abbrechen</button>' : "") +
      "</div></div>";
  }

  function tickBar() {
    var ex = current(); if (!ex) return;
    var el = $("teilTime");
    if (el) {
      var t = tget(ex.id), a = allocMs(ex.type), e = tel(t), rem = a - e, box = $("teilBox"), sub = $("teilSub");
      el.textContent = fmt(rem > 0 ? rem : 0);
      var state = !t.started ? "idle" : rem > 120000 || (a <= 120000 && rem > a / 4) ? "run" : rem > 0 ? "warn" : "over";
      box.className = "tt-teil s-" + state + (t.started && !t.since && !t.done ? " paused" : "");
      sub.innerHTML = state === "warn" ? fmt(rem) + " remaining" : state === "over" ? (e - a < 3000 && t.since ? "TIME REACHED" : "<b>+" + fmt(e - a) + "</b> OVERTIME") :
        t.done ? "your time " + fmt(e) : (t.started && !t.since ? "pausiert" + (t.autoPaused ? " (Seite war geschlossen)" : "") : "");
    }
    var xe = $("examTime");
    if (xe && T.exam) {
      var ea = examAlloc(T.exam.area), ee = examEl(), er = ea - ee;
      xe.textContent = fmt(er > 0 ? er : 0);
      $("examSub").innerHTML = er <= 0 ? "<b>+" + fmt(ee - ea) + "</b> OVERTIME" : er <= 300000 ? fmt(er) + " remaining" : T.exam.since ? "" : "pausiert";
      xe.parentNode.classList.toggle("over", er <= 0); xe.parentNode.classList.toggle("warn", er > 0 && er <= 300000);
      var pb = $("examPause"); if (pb) pb.textContent = T.exam.since ? "⏸ Pause" : "▶ Resume";
    }
  }
  setInterval(tickBar, 250);

  function refreshCounts() {
    var ex = current(); if (!ex) return;
    var c = $("ttCount"); if (!c) return;
    var flags = flagsOf(ex);
    c.innerHTML = answeredOf(ex) + "/" + nums(ex).length + " answered" + (flags.length ? ' · <b class="fl">⚑ ' + flags.join(", ") + "</b>" : "");
    var tab = document.querySelector('.tt-tab[data-goto="' + ex.id + '"]'); if (tab) tab.textContent = teilName(ex) + " · " + answeredOf(ex) + "/" + nums(ex).length;
  }

  // ---------- mark for review (⚑) ----------
  function decorate(ex, st) {
    if (st.checked) return;
    var add = function (host, n, cls) {
      if (!host || host.querySelector(".flag")) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "flag " + (cls || "") + (st.flags && st.flags[n] ? " on" : "");
      b.setAttribute("data-flag", n); b.title = "Für später markieren (Mark for review)"; b.setAttribute("aria-label", "Aufgabe " + n + " markieren"); b.textContent = "⚑";
      host.appendChild(b);
    };
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .q[role=radiogroup]"), function (q) {
      var i = q.querySelector("input[data-n]"); if (i) add(q.querySelector(".q-stem"), i.getAttribute("data-n"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .row"), function (r) {
      var s = r.querySelector("select[data-n]"); if (s) add(r.querySelector(".q-num"), s.getAttribute("data-n"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#exercise .gap"), function (g) {
      var s = g.querySelector("select[data-n]"); if (s) add(g, s.getAttribute("data-n"), "in-gap");
    });
  }

  // ---------- underline ----------
  var UL_SEL = ".reading, .q-stem, .match-table .row > div:nth-child(2), .headings-list, .ad[data-ad], .gap-text, .instructions";
  function ulHosts() { return Array.prototype.slice.call(document.querySelectorAll("#exercise .ex-body")[0] ? document.querySelectorAll("#exercise .ex-body " + UL_SEL.split(", ").join(", #exercise .ex-body ")) : []); }
  function textNodes(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      return n.parentNode.closest("select, option, button, .flag, .fix, .gnum, .ad-key") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    var a = [], n; while ((n = w.nextNode())) a.push(n); return a;
  }
  function offsetIn(root, node, off) {
    var o = 0, ns = textNodes(root);
    for (var i = 0; i < ns.length; i++) { if (ns[i] === node) return o + off; o += ns[i].nodeValue.length; }
    return -1;
  }
  function wrapRange(root, s, e) {
    var o = 0;
    textNodes(root).forEach(function (n) {
      var len = n.nodeValue.length, a = Math.max(s, o), b = Math.min(e, o + len);
      if (a < b) {
        var r = document.createRange(); r.setStart(n, a - o); r.setEnd(n, b - o);
        var m = document.createElement("mark"); m.className = "ul"; m.setAttribute("data-ul", s + ":" + e);
        try { r.surroundContents(m); } catch (err) { /* ignore */ }
      }
      o += len;
    });
  }
  function applyUnderlines(ex) {
    var hosts = ulHosts(), list_ = UL[ex.id] || [];
    list_.forEach(function (u) { if (hosts[u[0]]) wrapRange(hosts[u[0]], u[1], u[2]); });
  }
  function saveUl() { save(UKEY, UL); }
  document.addEventListener("mouseup", function () { if (ulMode) setTimeout(captureSelection, 0); });
  document.addEventListener("touchend", function () { if (ulMode) setTimeout(captureSelection, 50); });
  function captureSelection() {
    var sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var r = sel.getRangeAt(0), hosts = ulHosts();
    var hi = hosts.findIndex(function (h) { return h.contains(r.startContainer); }); if (hi < 0) return;
    var host = hosts[hi], endNode = host.contains(r.endContainer) ? r.endContainer : null;
    var startNode = r.startContainer, so = r.startOffset;
    if (startNode.nodeType !== 3) { var tn = textNodes(startNode)[0]; if (!tn) return; startNode = tn; so = 0; }
    var s = offsetIn(host, startNode, so), e;
    if (endNode && endNode.nodeType === 3) e = offsetIn(host, endNode, r.endOffset);
    else { var all = textNodes(host); e = all.reduce(function (x, n) { return x + n.nodeValue.length; }, 0); }
    if (s < 0 || e <= s) return;
    var ex = current(); (UL[ex.id] = UL[ex.id] || []).push([hi, s, e]); saveUl();
    sel.removeAllRanges(); wrapRange(host, s, e);
  }
  document.addEventListener("click", function (e) {
    var m = e.target.closest && e.target.closest("mark.ul");
    if (!m || !ulMode) return;
    var ex = current(), hosts = ulHosts(), hi = hosts.findIndex(function (h) { return h.contains(m); }), key = m.getAttribute("data-ul").split(":").map(Number);
    UL[ex.id] = (UL[ex.id] || []).filter(function (u) { return !(u[0] === hi && u[1] === key[0] && u[2] === key[1]); }); saveUl(); render();
  });

  // ---------- submit Teil ----------
  function scoreOf(ex, st) {
    var n = nums(ex), c = 0, w = 0, u = 0;
    n.forEach(function (k) { var a = st.answers[k]; if (!a) u++; else if (a === ex.solution[k]) c++; else w++; });
    return { correct: c, wrong: w, unanswered: u, total: n.length };
  }
  function confirmGaps(e) {
    var miss = missingOf(e), fl = flagsOf(e);
    if (!miss.length && !fl.length) return true;
    return confirm((fl.length ? "⚑ Markiert zur Kontrolle: " + fl.join(", ") + "\n" : "") + (miss.length ? "Unbeantwortet: " + miss.join(", ") + "\n" : "") +
      "\nTrotzdem abgeben? (Submit anyway?)");
  }
  function record(ex, st, mode) {
    var t = tget(ex.id), s = scoreOf(ex, st), a = allocMs(ex.type);
    var att = { id: "a" + now().toString(36) + Math.random().toString(36).slice(2, 5), date: new Date().toISOString(), ex: ex.id, paper: ex.paper, type: ex.type,
      alloc: a, time: t.started ? tel(t) : null, correct: s.correct, wrong: s.wrong, unanswered: s.unanswered, total: s.total,
      acc: Math.round(100 * s.correct / s.total), mode: mode, reasons: [] };
    T.history.push(att); if (T.history.length > 500) T.history = T.history.slice(-500);
    return att;
  }
  function submitTeil() {
    var ex = current(), st = state(ex);
    if (st.checked || st.revealed) return;
    if (examOn() && inExam(ex)) {
      if (T.exam.teilDone[ex.id]) return;
      if (!confirmGaps(ex)) return;
      tpause(ex.id); tget(ex.id).done = true; T.exam.teilDone[ex.id] = true; st.locked = true; persist(); saveT();
      var next = T.exam.ids.find(function (id) { return !T.exam.teilDone[id]; });
      if (next) gotoId(next); else render();
      return;
    }
    if (!confirmGaps(ex)) return;
    var t = tget(ex.id); tpause(ex.id); if (t.started) t.done = true;
    var s = scoreOf(ex, st); st.checked = true; st.score = s.correct; st.total = s.total; st.flags = {};
    var att = record(ex, st, "practice"); st.attemptId = att.id; persist(); saveT(); render();
    var r = document.querySelector(".result"); if (r && r.scrollIntoView) r.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  // ---------- result card + "why slow?" ----------
  var REASONS = [["vocab", "Unknown vocabulary"], ["reread", "I reread the text too many times"], ["find", "I could not find the relevant part"],
    ["similar", "Two answers looked similar"], ["onequestion", "I spent too long on one question"], ["translate", "I translated sentences into English"], ["other", "Other"]];
  function focusMsg(att) {
    if (att.time == null) return "Start the Teil timer next time — then you can see how your speed changes.";
    var over = att.time > att.alloc, acc = att.acc;
    if (acc >= 80 && over) return "You are accurate, but currently too slow. Next time: use the stuck rule — after ~1 minute on one question, choose, mark ⚑ and move on.";
    if (acc >= 80) return "Accurate and within the time. Next step: keep this accuracy and try to finish 1–2 minutes earlier to have a reserve.";
    if (acc < 60 && over) return "Both time and accuracy need work. Don't read every word: follow the Teil strategy (💡) step by step and look only for the key information.";
    if (acc < 60) return "Your speed is good, but accuracy needs improvement. Use the remaining time to prove each answer with a sentence from the text.";
    return over ? "Accuracy is OK, but you are over the plan. Find the relevant sentence faster: underline 2–3 keywords per question and scan for the same idea."
      : "On time; accuracy can still improve. Check the common traps for this Teil in 💡 Tips & Strategy.";
  }
  function resultHtml(ex, st) {
    if (!st.checked || !st.attemptId) return "";
    var att = T.history.find(function (a) { return a.id === st.attemptId; }); if (!att) return "";
    var timeRow = att.time == null ? '<div class="r-k">TIME</div><div class="r-v">– <span class="muted">(timer not used)</span></div>' :
      '<div class="r-k">TIME</div><div class="r-v"><b>' + fmt(att.time) + "</b> / " + fmt(att.alloc) + " " +
      (att.time > att.alloc ? '<span class="bad">+' + fmt(att.time - att.alloc) + " overtime</span>" : '<span class="good">' + fmt(att.alloc - att.time) + " saved</span>") + "</div>";
    var over = att.time != null && att.time > att.alloc;
    return '<div class="result card" data-att="' + att.id + '"><div class="r-head">' + esc(TYPE_LABEL[ex.type]).toUpperCase() + " · RESULT" + (att.mode === "exam" ? " (Exam)" : "") + "</div>" +
      '<div class="r-grid">' + timeRow + '<div class="r-k">ACCURACY</div><div class="r-v"><b>' + att.correct + " / " + att.total + "</b> · " + att.acc + " %" +
      ' <span class="muted">(falsch ' + att.wrong + ", leer " + att.unanswered + ")</span></div>" +
      '<div class="r-k">FOCUS</div><div class="r-v">' + esc(focusMsg(att)) + "</div></div>" +
      '<details class="why"' + (over ? " open" : "") + "><summary>" + (over ? "Why did this Teil take longer?" : "Anything that slowed you down? (optional)") + "</summary>" +
      '<div class="why-list">' + REASONS.map(function (r) { return '<label><input type="checkbox" data-reason="' + r[0] + '"' + (att.reasons.indexOf(r[0]) >= 0 ? " checked" : "") + "> " + esc(r[1]) + "</label>"; }).join("") +
      '</div><p class="muted small">Saved only in this browser. See the pattern in 📊 Verlauf.</p></details></div>';
  }
  document.addEventListener("change", function (e) {
    var cb = e.target; if (!cb.getAttribute || !cb.getAttribute("data-reason")) return;
    var id = cb.closest(".result, .sum-why").getAttribute("data-att"), r = cb.getAttribute("data-reason");
    T.history.filter(function (a) { return a.id === id || a.exam === id; }).forEach(function (att) {
      att.reasons = att.reasons.filter(function (x) { return x !== r; }); if (cb.checked) att.reasons.push(r);
    });
    saveT();
  });

  // ---------- exam ----------
  function startExam() {
    var ex = current(), teile = paperTeile(ex), area = areaOf(ex);
    var used = teile.filter(function (e) { var st = progress[canon(e)]; return st && (st.checked || st.revealed || Object.keys(st.answers || {}).length); });
    var msg = "Prüfung starten: Modelltest " + ex.paper.slice(1) + " · " + teile.map(teilName).join(", ") + "\n\n" +
      "Zeit: " + fmt(examAlloc(area)) + (area === "ls" ? " (offiziell: 90 Minuten Leseverstehen und Sprachbausteine)" : " (nur Lesezeit – kein Audio vorhanden)") + "\n" +
      "Während der Prüfung sind Wortschatz, Tipps und Lösungen ausgeblendet. Ergebnisse gibt es nach „Submit exam“." +
      (used.length ? "\n\nAchtung: Bisherige Antworten in " + used.map(teilName).join(", ") + " werden zurückgesetzt." : "");
    if (!confirm(msg)) return;
    teile.forEach(function (e) { progress[canon(e)] = { answers: {}, checked: false, revealed: false, score: null, total: null }; treset(e.id); });
    persist();
    T.exam = { id: "x" + now().toString(36), paper: ex.paper, area: area, ids: teile.map(function (e) { return e.id; }), elapsed: 0, since: now(), started: new Date().toISOString(), teilDone: {}, submitted: false };
    saveT(); applyMode(); gotoId(teile[0].id);
  }
  function submitExam() {
    if (!examOn()) return;
    var miss = [], fl = [];
    T.exam.ids.forEach(function (id) { var e = ALL.find(function (x) { return x.id === id; }); var m = missingOf(e), f = flagsOf(e);
      if (m.length) miss.push(teilName(e) + ": " + m.join(", ")); if (f.length) fl.push(teilName(e) + ": " + f.join(", ")); });
    if (!confirm("Prüfung abgeben? (Submit exam)\n\n" + (fl.length ? "⚑ Markiert: " + fl.join(" · ") + "\n" : "") + (miss.length ? "Unbeantwortet: " + miss.join(" · ") + "\n" : "Alle Aufgaben beantwortet.\n"))) return;
    if (T.exam.since) { T.exam.elapsed += now() - T.exam.since; T.exam.since = null; }
    var rows = [];
    T.exam.ids.forEach(function (id) {
      var e = ALL.find(function (x) { return x.id === id; }), st = state(e), t = tget(id);
      tpause(id); t.done = true; T.exam.teilDone[id] = true;
      var s = scoreOf(e, st); st.checked = true; st.locked = false; st.score = s.correct; st.total = s.total; st.flags = {};
      var att = record(e, st, "exam"); att.exam = T.exam.id; st.attemptId = att.id; rows.push(att.id);
    });
    T.exam.submitted = true; T.exam.attempts = rows; T.exam.total = T.exam.elapsed; persist(); saveT(); applyMode(); render(); showSummary(T.exam);
  }
  function cancelExam() {
    if (!examOn() || !confirm("Prüfung abbrechen? Die Zeit wird nicht gespeichert. Deine Antworten bleiben erhalten.")) return;
    T.exam.ids.forEach(function (id) { tpause(id); treset(id); var st = progress[canon(ALL.find(function (x) { return x.id === id; }))]; if (st) st.locked = false; });
    T.exam = null; persist(); saveT(); applyMode(); render();
  }
  function applyMode() {
    var on = examOn(); document.body.classList.toggle("exam-on", on);
    if (on && vocabOpen && !mqDock.matches) { vocabOpen = false; applyVocab(); }
  }

  // ---------- summary + history (modal) ----------
  function reasonStats(atts) {
    var c = {}, n = 0; atts.forEach(function (a) { (a.reasons || []).forEach(function (r) { c[r] = (c[r] || 0) + 1; n++; }); });
    return { n: n, list: REASONS.map(function (r) { return [r[1], c[r[0]] || 0, n ? Math.round(100 * (c[r[0]] || 0) / n) : 0, r[0]]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; }) };
  }
  function modal(html) {
    var m = $("ttModal");
    if (!m) { m = document.createElement("div"); m.id = "ttModal"; m.className = "tt-modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); document.body.appendChild(m);
      m.addEventListener("click", function (e) { if (e.target === m || e.target.closest(".tt-close")) m.hidden = true; }); }
    m.innerHTML = '<div class="tt-dialog"><button type="button" class="icon-btn tt-close" aria-label="Schließen">✕</button>' + html + "</div>"; m.hidden = false;
    var c = m.querySelector(".tt-close"); if (c) c.focus();
  }
  document.addEventListener("keydown", function (e) { var m = $("ttModal"); if (e.key === "Escape" && m && !m.hidden) m.hidden = true; });
  function showSummary(x) {
    var atts = T.history.filter(function (a) { return a.exam === x.id; });
    var rows = atts.map(function (a) {
      var over = a.time != null && a.time > a.alloc;
      return "<tr><td>" + esc(TYPE_LABEL[a.type]) + "</td><td><b>" + a.correct + "/" + a.total + "</b> <span class=muted>" + a.acc + " %</span></td><td>" + (a.time == null ? "–" : fmt(a.time)) +
        (over ? ' <span class="bad">+' + fmt(a.time - a.alloc) + "</span>" : a.time != null ? ' <span class="muted">/ ' + fmt(a.alloc) + "</span>" : "") + "</td></tr>";
    }).join("");
    var totC = atts.reduce(function (s, a) { return s + a.correct; }, 0), totN = atts.reduce(function (s, a) { return s + a.total; }, 0);
    var tried = atts.filter(function (a) { return a.unanswered < a.total; }), skipped = atts.filter(function (a) { return a.unanswered === a.total; });
    var worst = tried.slice().sort(function (a, b) { var f = function (z) { return z.acc / 100 - (z.time != null ? Math.max(0, z.time / z.alloc - 1) : 0); }; return f(a) - f(b); })[0];
    var rs = reasonStats(T.history);
    var weak = rs.n ? "“" + rs.list[0][0] + "” slowed you down most often (" + rs.list[0][2] + " % of your ticks in all attempts)." : "Not enough self-assessment yet — tick the reasons below or after each Teil.";
    var goal = !worst ? "" : worst.time != null && worst.time > worst.alloc ?
      "Finish " + TYPE_LABEL[worst.type] + " within " + fmt(worst.alloc) + " while keeping at least " + Math.max(60, Math.min(100, worst.acc)) + " % accuracy." :
      "Raise " + TYPE_LABEL[worst.type] + " to at least " + Math.max(80, worst.acc + 10 > 100 ? 100 : worst.acc + 10) + " % accuracy within " + fmt(worst.alloc) + ".";
    modal('<h2>TELC B1 PRACTICE SUMMARY</h2><p class="muted">Modelltest ' + esc(x.paper.slice(1)) + " · " + new Date(x.started).toLocaleString("de-DE") +
      " · Gesamtzeit <b>" + fmt(x.total || 0) + "</b> / " + fmt(examAlloc(x.area)) + (x.total > examAlloc(x.area) ? ' <span class="bad">+' + fmt(x.total - examAlloc(x.area)) + "</span>" : "") + "</p>" +
      '<table class="sum"><thead><tr><th></th><th>SCORE</th><th>TIME</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><td>Gesamt</td><td><b>' + totC + "/" + totN + "</b> " + (totN ? Math.round(100 * totC / totN) : 0) + " %</td><td></td></tr></tfoot></table>" +
      '<div class="sum-box"><b>Main weakness</b><p>' + esc(weak) + "</p><b>Suggested focus</b><p>" + (worst ? esc(TYPE_LABEL[worst.type]) + " (lowest score relative to time)" : "–") +
      (skipped.length ? '<br><span class="muted">Not attempted: ' + skipped.map(function (a) { return esc(TYPE_LABEL[a.type]); }).join(", ") + "</span>" : "") + "</p><b>Next attempt goal</b><p>" + esc(goal) + "</p></div>" +
      '<details class="why sum-why" data-att="' + x.id + '" open><summary>What slowed you down in this exam?</summary><div class="why-list">' +
      REASONS.map(function (r) { return '<label><input type="checkbox" data-reason="' + r[0] + '"' + (atts[0] && atts.every(function (a) { return a.reasons.indexOf(r[0]) >= 0; }) ? " checked" : "") + "> " + esc(r[1]) + "</label>"; }).join("") + "</div></details>");
  }
  function showHistory() {
    var H = T.history.slice().reverse(), rs = reasonStats(T.history);
    var byType = {};
    T.history.filter(function (a) { return a.unanswered < a.total; }).forEach(function (a) { var b = byType[a.type] = byType[a.type] || { n: 0, acc: 0, tn: 0, ratio: 0 }; b.n++; b.acc += a.acc; if (a.time != null) { b.tn++; b.ratio += a.time / a.alloc; } });
    var types = Object.keys(TYPE_LABEL).filter(function (k) { return byType[k]; });
    modal('<h2>📊 Verlauf · Your speed</h2>' + (H.length ? "" : '<p class="muted">Noch keine abgegebenen Teile. Start a Teil timer, solve the Teil and click ✓ Submit.</p>') +
      (rs.n ? '<h3>YOUR MAIN SPEED PROBLEM</h3><table class="sum">' + rs.list.map(function (r) { return "<tr><td>" + esc(r[0]) + '</td><td><span class="barw"><span style="width:' + r[2] + '%"></span></span> ' + r[2] + " %</td></tr>"; }).join("") + "</table>" : "") +
      (types.length ? '<h3>PER TEIL</h3><table class="sum"><thead><tr><th></th><th>Attempts</th><th>Ø accuracy</th><th>Ø time vs. plan</th></tr></thead><tbody>' + types.map(function (k) {
        var b = byType[k], r = b.tn ? b.ratio / b.tn : null;
        return "<tr><td>" + esc(TYPE_LABEL[k]) + "</td><td>" + b.n + "</td><td>" + Math.round(b.acc / b.n) + " %</td><td>" + (r == null ? "–" : '<span class="' + (r > 1 ? "bad" : "good") + '">' + Math.round(r * 100) + " %</span>") + "</td></tr>";
      }).join("") + "</tbody></table>" : "") +
      (H.length ? '<h3>LAST ATTEMPTS</h3><table class="sum small"><thead><tr><th>Datum</th><th>Teil</th><th>Score</th><th>Zeit</th></tr></thead><tbody>' + H.slice(0, 25).map(function (a) {
        return "<tr><td>" + new Date(a.date).toLocaleDateString("de-DE") + "</td><td>" + esc(a.ex.replace("-", " · ")) + (a.mode === "exam" ? " <i class=muted>exam</i>" : "") + "</td><td>" + a.correct + "/" + a.total + "</td><td>" +
          (a.time == null ? "–" : fmt(a.time) + (a.time > a.alloc ? ' <span class="bad">+' + fmt(a.time - a.alloc) + "</span>" : ' <span class="good">−' + fmt(a.alloc - a.time) + "</span>")) + "</td></tr>";
      }).join("") + "</tbody></table>" : "") +
      (T.exam && T.exam.submitted ? '<p><button type="button" class="btn sm" id="histLastExam">Letzte Prüfungsauswertung</button></p>' : "") +
      (H.length ? '<p><button type="button" class="link-btn" id="histClear">Verlauf löschen</button></p>' : ""));
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.id === "histClear" && confirm("Gesamten Zeit-Verlauf löschen?")) { T.history = []; saveT(); showHistory(); }
    if (t.id === "histLastExam" && T.exam) showSummary(T.exam);
  });

  // ---------- tips & strategy ----------
  function li(a) { return "<ul>" + (a || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function tipsHtml(ex) {
    var s = (STRAT.teile || {})[ex.type]; if (!s) return "";
    var g = STRAT.general || {}, tip = (STRAT.exTips || {})[canon(ex)] || [], c = cfgTeil(ex.type), area = (STRAT.timing.areas || {})[areaOf(ex)] || {};
    var flow = (g.unknown_word || []).map(function (r, i) { return '<div class="fl-step"><b>' + esc(r[0]) + "</b><span>" + esc(r[1]) + "</span></div>" + (i < g.unknown_word.length - 1 ? '<div class="fl-arr">↓</div>' : ""); }).join("");
    var teach = (STRAT.paraTeach || []).map(function (p) { return '<div class="pp"><div><i>Text:</i> ' + esc(p.text) + "</div><div><i>Aufgabe:</i> " + esc(p.task) + '</div><div class="pp-l">🔄 ' + esc(p.link) + "</div></div>"; }).join("");
    var src = (STRAT.paraSource || []).map(function (p) { return '<div class="pp"><div class="pp-r">' + esc(p.ref) + "</div><div><i>Text:</i> „" + esc(p.text) + "“</div><div><i>Aufgabe:</i> „" + esc(p.task) + '“</div><div class="pp-l">🔄 ' + esc(p.link) + "</div></div>"; }).join("");
    var traps = (STRAT.trapsSource || []).map(function (p) { return '<div class="pp"><div class="pp-r">' + esc(p.ref) + "</div><div><i>Text:</i> „" + esc(p.text) + "“</div><div>⚠ " + esc(p.trap) + '</div><div class="pp-l">→ ' + esc(p.lesson) + "</div></div>"; }).join("");
    var ul = g.underline || {};
    return '<details class="tips"' + (prefs.tipsOpen ? " open" : "") + '><summary>💡 Tips &amp; Strategy <span class="muted">· ' + esc(s.title) + "</span></summary>" +
      (tip.length ? '<div class="tip-ex"><b>💡 Tip for this exercise</b>' + li(tip) + "</div>" : "") +
      '<div class="tip-goal"><b>Goal</b> ' + esc(s.goal) + "</div>" +
      '<div class="tip-grid">' +
      '<section><h4>① Read first</h4>' + li(s.first) + "</section>" +
      '<section><h4>② Look for</h4>' + li(s.look) + "</section>" +
      '<section><h4>③ Ignore</h4>' + li(s.ignore) + "</section>" +
      '<section class="warn"><h4>⚠ Common traps (from your papers)</h4>' + li(s.traps) + "</section>" +
      '<section><h4>🧭 Unknown word?</h4>' + li(s.vocab) + "</section>" +
      '<section><h4>⏱ Time plan · ' + esc(fmtMin(c.minutes).toLowerCase()) + (c.official ? " (official)" : " (recommendation)") + "</h4>" + li(s.time) + "</section>" +
      '<section><h4>✓ Final check</h4>' + li(s.check) + "</section>" +
      '<section><h4>⏱ Stuck rule</h4>' + li(g.stuck_rule) + "</section></div>" +
      '<details class="tip-sub"><summary>🧭 Unknown word – decision path</summary><div class="flow">' + flow + '</div><p class="small">' + esc(g.translate || "") + "</p>" + li(g.core) + "</details>" +
      '<details class="tip-sub"><summary>✏️ What to underline</summary><div class="tip-grid two"><section><h4>Underline</h4>' + li(ul.do) + "</section><section><h4>Don’t underline</h4>" + li(ul.dont) + '</section></div><p class="small">' + esc(ul.rule || "") + "</p></details>" +
      '<details class="tip-sub"><summary>🔄 Paraphrase training</summary><p class="small">TELC rarely repeats the words of the text. Match the MEANING.</p>' +
      "<h4>Teaching examples <span class=muted>(written for this site, not from your papers)</span></h4>" + teach +
      '<details class="spoiler"><summary>From your papers – shows the answer of these questions</summary>' + src + "<h4>Traps from your papers</h4>" + traps + "</details>" +
      '<p class="small">More pairs for this exercise: 📖 Wortschatz → ↔ Wortgruppen.</p></details>' +
      '<p class="small muted">Times: ' + esc(area.source || "") + " " + (c.official ? esc(c.note || "") : "The time per Teil is a practice recommendation, not an official TELC rule. " + esc(STRAT.timing.reserve_note || "")) + "</p></details>";
  }
  document.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("tips")) { prefs.tipsOpen = e.target.open; save(PREF_KEY, prefs); } }, true);

  // ---------- bar events ----------
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b || !b.closest("#exercise, #ttModal")) return;
    var ex = current();
    if (b.hasAttribute("data-goto")) { gotoId(b.getAttribute("data-goto")); return; }
    if (b.hasAttribute("data-flag")) {
      var st = state(ex), n = b.getAttribute("data-flag"); if (lockedOf(st)) return;
      st.flags = st.flags || {}; st.flags[n] = !st.flags[n]; if (!st.flags[n]) delete st.flags[n]; persist(); b.classList.toggle("on", !!st.flags[n]); refreshCounts(); return;
    }
    var act = b.getAttribute("data-t");
    if (act === "start") { trun(ex.id); render(); }
    else if (act === "pause") { tpause(ex.id); render(); }
    else if (act === "reset") { var t = tget(ex.id); if (!t.started || confirm("Teil-Timer zurücksetzen? Die gemessene Zeit (" + fmt(tel(t)) + ") geht verloren.")) { treset(ex.id); render(); } }
    else if (b.id === "submitTeil") submitTeil();
    else if (b.id === "examStart") startExam();
    else if (b.id === "examPause") { if (T.exam.since) { T.exam.elapsed += now() - T.exam.since; T.exam.since = null; tpause(ex.id); } else { T.exam.since = now(); if (inExam(ex) && !T.exam.teilDone[ex.id]) trun(ex.id); } saveT(); render(); }
    else if (b.id === "examSubmit") submitExam();
    else if (b.id === "examCancel") cancelExam();
    else if (b.id === "examLast") showSummary(T.exam);
    else if (b.id === "histBtn2") showHistory();
    else if (b.id === "ulBtn") { ulMode = !ulMode; document.body.classList.toggle("ul-on", ulMode); render(); }
    else if (b.id === "ulClear") { if (confirm("Alle Markierungen in dieser Übung löschen?")) { delete UL[ex.id]; saveUl(); render(); } }
  });

  // ---------- start ----------
  if (!ALL.length) { $("exercise").innerHTML = "<p>Die Übungsdaten (data/exercises.js) konnten nicht geladen werden.</p>"; return; }
  var startHash = location.hash;
  setIndexById(startHash && startHash.indexOf("#g/") !== 0 ? startHash.slice(1) : prefs.current);
  applyMode();
  render();
  if (window.GrammarApp && (startHash.indexOf("#g/") === 0 || (prefs.view === "gr" && !startHash))) window.GrammarApp.open(startHash.indexOf("#g/") === 0 ? startHash.slice(3) : undefined);
})();
