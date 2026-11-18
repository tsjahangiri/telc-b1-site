/* TELC B1 Grammar Academy — data: window.GRAMMAR (data/grammar.js, built by tools/build_grammar.py). Offline, no backend. */
(function () {
  "use strict";
  var G = window.GRAMMAR;
  if (!G) return;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "telcB1.grammar.v1";
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  var S = load(); S.ch = S.ch || {}; S.q = S.q || {}; S.cp = S.cp || {}; S.mock = S.mock || {}; S.mode = S.mode || "learn"; S.order = S.order || "roadmap";
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function strip(h) { var d = document.createElement("div"); d.innerHTML = h; return d.textContent || ""; }

  // ---------- indexes ----------
  var CH = {}; G.chapters.forEach(function (c) { CH[c.n] = c; });
  var ROAD = []; G.roadmap.forEach(function (p) { p.chapters.forEach(function (n) { ROAD.push(n); }); });
  var PHASE = {}; G.roadmap.forEach(function (p) { p.chapters.forEach(function (n) { PHASE[n] = p.phase; }); });
  var Q = {};   // every auto-checkable / reviewable question by id
  G.chapters.forEach(function (c) {
    (c.guided || []).forEach(function (q) { Q[q.id] = { t: "mc", q: q, ch: c.n }; });
    (c.foundation || []).forEach(function (q) { Q[q.id] = { t: "fill", q: q, ch: c.n }; });
    (c.reasoning || []).forEach(function (q) { Q[q.id] = { t: "open", q: q, ch: c.n }; });
  });
  G.mixed.checkpoints.forEach(function (cp) { cp.questions.forEach(function (q) { Q[q.id] = { t: "mc", q: q, ch: q.chapter, cp: cp.id }; }); });
  G.mixed.vr.forEach(function (q) { Q[q.id] = { t: "vr", q: q, ch: null }; });
  var REVFOR = {}; G.revision.sections.forEach(function (r) { r.chapters.forEach(function (n) { (REVFOR[n] = REVFOR[n] || []).push(r); }); });
  function order() { return S.order === "number" ? G.chapters.map(function (c) { return c.n; }) : ROAD; }
  function chName(n) { return "Chapter " + (n < 10 ? "0" : "") + n; }
  function chLink(n) { return '<a href="#g/ch/' + n + '">' + chName(n) + " — " + esc(CH[n].title) + "</a>"; }
  function notes(id) {
    var h = "";
    (G.issues[id] || []).forEach(function (n) { h += '<div class="g-issue">⚠ <b>Note on this item:</b> ' + n + "</div>"; });
    if (G.corrections[id]) h += '<div class="g-issue fix">✎ <b>Corrected:</b> ' + esc(G.corrections[id].why) + "</div>";
    return h;
  }

  // ---------- answer checking ----------
  function norm(s) {
    return String(s || "").normalize("NFC").replace(/[„“”"'‚‘’*]/g, "").replace(/\s*(\.\.\.|…)\s*/g, " ... ").replace(/\s+/g, " ")
      .trim().replace(/[.!?,;:]+$/, "").trim();
  }
  function match(input, list) {
    var a = norm(input); if (!a) return null;
    for (var i = 0; i < list.length; i++) {
      var b = norm(list[i]);
      if (a === b) return "exact";
      if (a.toLowerCase() === b.toLowerCase()) return "case";
      if (a.replace(/ \.\.\. /g, " ").toLowerCase() === b.replace(/ \.\.\. /g, " ").toLowerCase()) return "exact";
    }
    return null;
  }
  function record(id, ok, ans) {
    var r = S.q[id] = S.q[id] || { a: 0, wrong: 0 };
    r.a++; r.ok = ok; r.last = ans; r.t = Date.now(); if (!ok) r.wrong++;
    save(); refreshSide();
  }

  // ---------- question widgets ----------
  function mcHtml(q, opts) {
    var id = q.id, st = (S.q[id] || {}), name = "g_" + id.replace(/\W/g, "_");
    var h = '<div class="gq mc" data-q="' + id + '"><div class="gq-stem"><span class="gq-id">' + esc(id) + "</span> " + esc(q.q).replace("___", '<span class="blank">___</span>') + "</div>";
    h += '<div class="gq-opts">' + ["A", "B", "C"].map(function (k) {
      return '<label class="gq-opt"><input type="radio" name="' + name + '" value="' + k + '"><b>' + k + ")</b> " + esc(q.options[k]) + "</label>";
    }).join("") + "</div>";
    if (!(opts && opts.noButtons)) h += '<div class="gq-act"><button type="button" class="btn sm" data-act="check">Check</button><button type="button" class="link-btn sm" data-act="reveal">Show answer</button>' +
      (st.a ? '<span class="gq-hist">' + (st.ok ? "✓ last time correct" : "✗ last time wrong") + "</span>" : "") + "</div>";
    return h + '<div class="gq-fb" hidden></div></div>';
  }
  function mcFeedback(q, chosen) {
    var ok = chosen === q.answer, right = q.answer + ") " + q.options[q.answer];
    return '<div class="' + (ok ? "good" : "bad") + '">' + (chosen ? (ok ? "✓ Correct" : "✗ Not correct — you chose " + esc(chosen + ") " + q.options[chosen]) + ".") : "") +
      " Answer: <b>" + esc(right) + "</b></div><div class=\"gq-expl\">" + q.expl + "</div>" + notes(q.id);
  }
  function fillHtml(q) {
    var st = S.q[q.id] || {};
    var h = '<div class="gq fill" data-q="' + q.id + '"><div class="gq-stem"><span class="gq-id">' + esc(q.id) + "</span> " + q.q_html.replace(/___/g, '<span class="blank">___</span>') +
      (q.hint ? ' <span class="gq-hint">(' + esc(q.hint) + ")</span>" : "") + "</div>";
    if (q.tokens) h += '<div class="gq-tokens">' + q.tokens.map(function (t) { return '<button type="button" class="tok" data-tok="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") +
      '<button type="button" class="link-btn sm" data-act="clear">clear</button></div>';
    h += '<div class="gq-act"><input type="text" class="gq-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer" placeholder="' + (q.kind === "rearrange" ? "Build or type the sentence" : "Type your answer") + '">' +
      '<button type="button" class="btn sm" data-act="check">Check</button><button type="button" class="link-btn sm" data-act="reveal">Show answer</button>' +
      (st.a ? '<span class="gq-hist">' + (st.ok ? "✓ last time correct" : "✗ last time wrong") + "</span>" : "") + "</div>";
    return h + '<div class="gq-fb" hidden></div></div>';
  }
  function openHtml(q) {
    var st = S.q[q.id] || {};
    return '<div class="gq open" data-q="' + q.id + '"><div class="gq-stem"><span class="gq-id">' + esc(q.id) + "</span> <b>" + esc(q.kind) + ":</b> " + q.q_html + "</div>" +
      '<textarea class="gq-ta" rows="2" placeholder="Write your answer first, then compare with the model answer." aria-label="Your answer"></textarea>' +
      '<div class="gq-act"><button type="button" class="btn sm" data-act="model">Show model answer</button>' +
      (st.a ? '<span class="gq-hist">' + (st.ok ? "✓ marked: got it" : "↻ marked: review") + "</span>" : "") + "</div>" + '<div class="gq-fb" hidden></div></div>';
  }
  function vrHtml(q) {
    var st = S.q[q.id] || {};
    return '<div class="gq fill vr" data-q="' + q.id + '"><div class="gq-stem"><span class="gq-id">' + esc(q.id) + "</span> " + q.q_html.replace(/___/g, '<span class="blank">___</span>') + "</div>" +
      '<div class="gq-act"><input type="text" class="gq-in" autocomplete="off" spellcheck="false" aria-label="Your answer" placeholder="One word"><button type="button" class="btn sm" data-act="check">Check</button>' +
      '<button type="button" class="link-btn sm" data-act="reveal">Show answer</button>' + (st.a ? '<span class="gq-hist">' + (st.ok ? "✓ last time correct" : "✗ last time wrong") + "</span>" : "") + "</div>" +
      '<div class="gq-fb" hidden></div></div>';
  }
  function anyHtml(id) { var e = Q[id]; if (!e) return ""; return e.t === "mc" ? mcHtml(e.q) : e.t === "fill" ? fillHtml(e.q) : e.t === "vr" ? vrHtml(e.q) : openHtml(e.q); }

  function fillFeedback(q, val, how) {
    var keyList = (q.accept || [q.answer]);
    if (how === "reveal") return '<div class="neutral">Answer: <b>' + esc(q.answer) + "</b></div>" + (q.expl ? '<div class="gq-expl">' + q.expl + "</div>" : "") + (q.completed ? '<div class="gq-expl">' + q.completed + "</div>" : "") + vrMeaning(q) + notes(q.id);
    var m = match(val, keyList);
    if (m) return '<div class="good">✓ Correct' + (m === "case" ? " — check capital letters: <b>" + esc(q.answer) + "</b>" : "") + (norm(val).toLowerCase() !== norm(q.answer).toLowerCase() ? " (key: <b>" + esc(q.answer) + "</b>)" : "") + "</div>" +
      (q.expl ? '<div class="gq-expl">' + q.expl + "</div>" : "") + (q.completed ? '<div class="gq-expl">' + q.completed + "</div>" : "") + vrMeaning(q) + notes(q.id);
    if (q.self) return '<div class="neutral">Your answer does not match the key word for word. Key: <b>' + esc(q.answer) + "</b> — compare and decide:</div>" +
      (q.expl ? '<div class="gq-expl">' + q.expl + "</div>" : "") + '<div class="gq-self"><button type="button" class="btn sm" data-self="1">✓ I was right</button><button type="button" class="btn sm" data-self="0">✗ I was wrong</button></div>' + notes(q.id);
    return '<div class="bad">✗ Not correct. Answer: <b>' + esc(q.answer) + "</b></div>" + (q.expl ? '<div class="gq-expl">' + q.expl + "</div>" : "") + (q.completed ? '<div class="gq-expl">' + q.completed + "</div>" : "") + vrMeaning(q) + notes(q.id);
  }
  function vrMeaning(q) { var m = G.vr_meaning[q.id]; return m ? '<div class="gq-vocab">📖 <b>Unknown word:</b> ' + esc(m) + ' <span class="muted">(added for this website)</span></div>' : ""; }

  document.addEventListener("click", function (e) {
    var root = e.target.closest && e.target.closest("#grammar"); if (!root) return;
    var box = e.target.closest(".gq"); var b = e.target.closest("button");
    if (box && b && !box.closest(".cp-run, .mock-run")) {
      var id = box.getAttribute("data-q"), ent = Q[id], fb = box.querySelector(".gq-fb"), act = b.getAttribute("data-act");
      if (b.hasAttribute("data-tok")) { var inp = box.querySelector(".gq-in"); inp.value = (inp.value ? inp.value + " " : "") + b.getAttribute("data-tok"); b.disabled = true; return; }
      if (act === "clear") { box.querySelector(".gq-in").value = ""; Array.prototype.forEach.call(box.querySelectorAll(".tok"), function (t) { t.disabled = false; }); return; }
      if (ent.t === "mc") {
        var ch = box.querySelector("input:checked"), chosen = ch ? ch.value : null;
        if (act === "check") { if (!chosen) { fb.hidden = false; fb.innerHTML = '<div class="neutral">Choose A, B or C first.</div>'; return; } record(id, chosen === ent.q.answer, chosen); mark(box, ent.q, chosen); }
        if (act === "reveal") mark(box, ent.q, null);
        fb.hidden = false; fb.innerHTML = mcFeedback(ent.q, act === "check" ? chosen : null); return;
      }
      if (ent.t === "fill" || ent.t === "vr") {
        var val = box.querySelector(".gq-in").value;
        if (act === "check") {
          if (!norm(val)) { fb.hidden = false; fb.innerHTML = '<div class="neutral">Type an answer first (or use “Show answer”).</div>'; return; }
          var ok = !!match(val, ent.q.accept || [ent.q.answer]);
          if (ok || !ent.q.self) record(id, ok, val);
          fb.hidden = false; fb.innerHTML = fillFeedback(ent.q, val, "check"); box.classList.toggle("ok", ok); box.classList.toggle("no", !ok && !ent.q.self); return;
        }
        if (act === "reveal") { fb.hidden = false; fb.innerHTML = fillFeedback(ent.q, val, "reveal"); return; }
        if (b.hasAttribute("data-self")) { var ok2 = b.getAttribute("data-self") === "1"; record(id, ok2, val); box.classList.toggle("ok", ok2); box.classList.toggle("no", !ok2); b.parentNode.innerHTML = ok2 ? '<span class="good">Saved as correct.</span>' : '<span class="bad">Saved — added to Review mistakes.</span>'; return; }
      }
      if (ent.t === "open") {
        if (act === "model") {
          fb.hidden = false;
          fb.innerHTML = '<div class="gq-model"><b>Model answer / key:</b> ' + ent.q.model + "</div>" + notes(id) +
            '<div class="gq-self"><span class="muted">Compare with what you wrote:</span><button type="button" class="btn sm" data-self="1">✓ Got it</button><button type="button" class="btn sm" data-self="0">↻ Review again</button></div>';
          return;
        }
        if (b.hasAttribute("data-self")) { var ok3 = b.getAttribute("data-self") === "1"; record(id, ok3, box.querySelector(".gq-ta").value); b.parentNode.innerHTML = ok3 ? '<span class="good">Saved.</span>' : '<span class="bad">Saved — it will appear in Review mistakes.</span>'; return; }
      }
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.classList && e.target.classList.contains("gq-in")) { var b = e.target.parentNode.querySelector('[data-act="check"]'); if (b) b.click(); }
  });
  function mark(box, q, chosen) {
    Array.prototype.forEach.call(box.querySelectorAll(".gq-opt"), function (l) {
      var v = l.querySelector("input").value; l.classList.toggle("right", v === q.answer); l.classList.toggle("wrong", v === chosen && v !== q.answer);
    });
  }

  // ---------- pages ----------
  function card(title, body, cls) { return '<section class="g-card ' + (cls || "") + '">' + (title ? "<h2>" + title + "</h2>" : "") + body + "</section>"; }
  function stats() {
    var done = G.chapters.filter(function (c) { return S.ch[c.n] && S.ch[c.n].done; }).length;
    var auto = Object.keys(S.q).filter(function (id) { return Q[id] && Q[id].t !== "open"; });
    var ok = auto.filter(function (id) { return S.q[id].ok; }).length;
    var cps = G.mixed.checkpoints.filter(function (c) { return S.cp[c.id] && S.cp[c.id].done; }).length;
    var next = ROAD.find(function (n) { return !(S.ch[n] && S.ch[n].done); });
    return { done: done, answered: auto.length, ok: ok, cps: cps, next: next, mistakes: mistakes().length };
  }
  function pageHome() {
    var s = stats();
    var acc = s.answered >= 5 ? Math.round(100 * s.ok / s.answered) + " %" : "—";
    var h = '<div class="g-hero"><h1>Grammar Academy</h1><p>Complete TELC B1 Sprachbausteine grammar course: 30 chapters, quick revision, mixed practice, vocabulary rescue and mock exams. ' +
      'All exercises here are <b>original study material, not official telc papers</b>; your past papers stay separate under “Lesen &amp; Sprachbausteine”.</p></div>';
    h += card("Grammar learning progress", '<div class="g-stats"><div><b>' + s.done + " / 30</b><span>chapters completed</span></div><div><b>" + acc + "</b><span>practice accuracy" + (s.answered ? " (" + s.ok + "/" + s.answered + " answered)" : "") +
      '</span></div><div><b>' + s.cps + ' / 6</b><span>checkpoints done</span></div><div><b>' + s.mistakes + "</b><span>open mistakes</span></div></div>" +
      '<div class="g-resume">' + (S.last && S.last !== "home" ? '<a class="btn sm primary" href="#g/' + esc(S.last) + '">▶ Resume where you left off</a>' : "") +
      (s.next ? ' <a class="btn sm" href="#g/ch/' + s.next + '">Next suggested: ' + chName(s.next) + " — " + esc(CH[s.next].title) + "</a>" : "") + "</div>" +
      (s.answered < 5 ? '<p class="muted small">Accuracy appears after you have checked at least 5 answers.</p>' : ""));
    var areas = [["#g/guide", "🧭 Course guide", "How to study, learning roadmap, how to classify a gap, solving flowchart"],
      ["#g/ch/" + (s.next || 25), "📘 Grammar lessons", "30 chapters with tables, examples, guided gaps, foundation exercises and reasoning lab"],
      ["#g/rev", "⚡ Quick revision", "Case endings, prepositions, adjective endings, connectors, contrasts – each linked to its chapter"],
      ["#g/mix", "🧩 Mixed practice", "6 checkpoints (" + G.mixed.checkpoints.reduce(function (a, c) { return a + c.questions.length; }, 0) + " questions) in learning or test mode"],
      ["#g/vr", "🛟 Vocabulary rescue", "15 gaps with deliberately unknown words – solve them from grammar clues"],
      ["#g/mock", "📝 Mock exams", "4 Sprachbausteine mocks (Teil 1 A/B/C and Teil 2 word bank)"],
      ["#g/review", "🔁 Review mistakes", s.mistakes + " questions to practise again"],
      ["#g/final", "✅ Before the exam", "Final checklist, distraction patterns and the source audit"]];
    h += '<div class="g-areas">' + areas.map(function (a) { return '<a class="g-area" href="' + a[0] + '"><b>' + a[1] + "</b><span>" + a[2] + "</span></a>"; }).join("") + "</div>";
    h += card("Learning roadmap (recommended order)", G.roadmap.map(function (p) {
      return '<div class="g-phase"><b>' + esc(p.phase) + "</b> <span class=muted>" + esc(p.why) + '</span><div class="g-chips">' + p.chapters.map(function (n) {
        var d = S.ch[n] && S.ch[n].done; return '<a class="g-chip' + (d ? " done" : "") + '" href="#g/ch/' + n + '" title="' + esc(CH[n].title) + '">' + (d ? "✓ " : "") + n + "</a>";
      }).join("") + "</div></div>";
    }).join(""));
    return h;
  }
  function pageGuide() {
    return '<h1>Course guide</h1><p class="muted">From the Master Grammar Course (introduction).</p>' + G.guide.map(function (g) { return card(esc(g.title), g.html); }).join("") +
      card("About the answer key", G.answers_intro_html);
  }
  function pageFinal() {
    return '<h1>Before the exam</h1><p class="muted">Master Course, Part D (source audit, final checklist, practice time targets, distraction patterns).</p>' + G.partD.map(function (g) { return card(esc(g.title), g.html); }).join("");
  }
  function sectionBody(c, sec) {
    var h = sec.html || "";
    if (sec.slug === "guided") h = c.guided.map(function (q) { return mcHtml(q); }).join("") + h;
    if (sec.slug === "foundation") h = h + c.foundation.map(fillHtml).join("");
    if (sec.slug === "reasoning") h = '<p class="muted small">Write your own answer first. Open answers are not graded automatically: compare with the model answer and mark yourself.</p>' + c.reasoning.map(openHtml).join("");
    if (sec.slug === "answers") h += '<details class="g-key"><summary>Show the full foundation answer key (spoilers)</summary>' + c.foundation_key_html + "</details>";
    return h;
  }
  function sub(s) { var t = s.title.replace(/^[A-L2–]+\.\s*/, ""); return t.toLowerCase() === s.label.toLowerCase() ? "" : t; }
  function pageChapter(n) {
    var c = CH[n]; if (!c) return "<p>Chapter not found.</p>";
    var o = order(), i = o.indexOf(n), prev = o[i - 1], next = o[i + 1];
    var st = S.ch[n] = S.ch[n] || {}; st.opened = Date.now(); save();
    var nav = '<div class="g-pn">' + (prev ? '<a class="btn sm" href="#g/ch/' + prev + '">← ' + chName(prev) + "</a>" : "<span></span>") +
      '<a class="btn sm ghost" href="#g/home">Dashboard</a>' + (next ? '<a class="btn sm" href="#g/ch/' + next + '">' + chName(next) + " →</a>" : "<span></span>") + "</div>";
    var h = '<div class="g-chhead"><div class="muted small">' + chName(n) + (PHASE[n] ? " · Roadmap: " + esc(PHASE[n]) : "") + (c.stars ? ' · <span title="exam importance">' + "★".repeat(c.stars) + "</span>" : "") + "</div>" +
      "<h1>" + c.title_html + "</h1>" +
      '<div class="g-chact"><label><input type="checkbox" data-chdone="' + n + '"' + (st.done ? " checked" : "") + "> Chapter completed</label>" +
      '<label><input type="checkbox" data-chrev="' + n + '"' + (st.revised ? " checked" : "") + "> Revised</label>" +
      (REVFOR[n] ? '<span class="muted small">Quick revision: ' + REVFOR[n].map(function (r) { return '<a href="#g/rev/' + r.id + '">' + esc(r.title) + "</a>"; }).join(" · ") + "</span>" : "") + "</div></div>";
    if (n === 30) {
      h += c.sections.map(function (s) { return '<details class="g-sec" open><summary>' + esc(s.title) + "</summary>" + s.html + "</details>"; }).join("");
      h += card("Original mini mock tests", '<p>Two mini mocks from this chapter: <a href="#g/mock/mini1">Mini mock — Teil 1</a> · <a href="#g/mock/mini2">Mini mock — Teil 2</a></p>');
      return h + nav;
    }
    h += '<nav class="g-toc">' + c.sections.map(function (s) { return '<a href="#g/ch/' + n + "/" + s.slug + '">' + esc(s.key) + "</a>"; }).join("") + "</nav>";
    h += c.sections.map(function (s) {
      var open = ["learn", "explain", "compare", "mistake", "recognize", "guided", "foundation", "memory"].indexOf(s.slug) >= 0;
      return '<details class="g-sec" id="sec-' + s.slug + '"' + (open ? " open" : "") + '><summary><span class="g-seck">' + esc(s.key) + "</span> " + esc(s.label) + (sub(s) ? ' <span class="muted small">' + esc(sub(s)) + "</span>" : "") + "</summary>" + sectionBody(c, s) + "</details>";
    }).join("");
    return h + nav;
  }
  function pageRevision(sel) {
    var h = '<h1>Quick revision</h1>' + G.revision.intro_html + '<nav class="g-toc">' + G.revision.sections.map(function (r) { return '<a href="#g/rev/' + r.id + '">' + esc(r.title) + "</a>"; }).join("") + "</nav>";
    return h + G.revision.sections.map(function (r) {
      return '<section class="g-card rev" id="' + r.id + '"><h2>' + esc(r.title) + "</h2>" + r.html + '<div class="g-study">Study the full chapter: ' + r.chapters.map(function (n) { return '<a class="g-chip" href="#g/ch/' + n + '">' + chName(n) + " · " + esc(CH[n].title) + "</a>"; }).join(" ") + "</div></section>";
    }).join("");
  }
  function pageMix() {
    var h = '<h1>Mixed practice</h1>' + G.mixed.intro_html + card("Spaced retrieval cycle", G.mixed.cycle_html);
    h += '<div class="g-cps">' + G.mixed.checkpoints.map(function (cp) {
      var r = S.cp[cp.id] || {};
      return '<a class="g-area" href="#g/cp/' + cp.n + '"><b>Checkpoint ' + cp.n + ": " + cp.letter + " — " + esc(cp.title) + "</b><span>" + cp.questions.length + " questions" +
        (r.attempts ? " · best " + r.best + "/" + cp.questions.length + " · last " + r.last + "/" + cp.questions.length + " · " + r.attempts + " attempt(s)" : " · not started") + "</span></a>";
    }).join("") + "</div>";
    return h + card("More practice", '<a href="#g/vr">🛟 Vocabulary rescue (15 items)</a> · <a href="#g/mock">📝 Mock exams</a>');
  }
  function pageCP(n) {
    var cp = G.mixed.checkpoints[n - 1]; if (!cp) return "Checkpoint not found.";
    var r = S.cp[cp.id] = S.cp[cp.id] || {}; r.ans = r.ans || {};
    var h = '<h1>Checkpoint ' + cp.n + ": " + cp.letter + " — " + esc(cp.title) + "</h1>" +
      '<div class="g-mode">Mode: <label><input type="radio" name="gmode" value="learn"' + (S.mode === "learn" ? " checked" : "") + "> Learning (feedback after each question)</label> " +
      '<label><input type="radio" name="gmode" value="test"' + (S.mode === "test" ? " checked" : "") + "> Test (feedback after submitting)</label></div>" +
      (r.attempts ? '<p class="muted">Best ' + r.best + "/" + cp.questions.length + " · last " + r.last + "/" + cp.questions.length + " · " + r.attempts + " attempt(s)</p>" : "");
    h += '<div class="cp-run" data-cp="' + cp.id + '">' + cp.questions.map(function (q) { return mcHtml(q, { noButtons: true }); }).join("") + "</div>";
    h += '<div class="g-submit"><button type="button" class="btn primary" data-cpsubmit="' + cp.id + '">Submit checkpoint</button> <button type="button" class="btn" data-cpretry="' + cp.id + '">Retry</button><span id="cpScore"></span></div>';
    return h + '<div class="g-pn">' + (n > 1 ? '<a class="btn sm" href="#g/cp/' + (n - 1) + '">← Checkpoint ' + (n - 1) + "</a>" : "<span></span>") + '<a class="btn sm ghost" href="#g/mix">All checkpoints</a>' +
      (n < 6 ? '<a class="btn sm" href="#g/cp/' + (n + 1) + '">Checkpoint ' + (n + 1) + " →</a>" : '<a class="btn sm" href="#g/vr">Vocabulary rescue →</a>') + "</div>";
  }
  function pageVR() {
    return '<h1>Vocabulary rescue</h1>' + G.mixed.vr_intro_html +
      card("", '<p><b>How to work:</b> look at the 3–5 words around the gap, ask which <i>word class</i> is missing (article, preposition, connector, verb form, ending), use the clue (preposition → case, comma → connector, <i>habe</i> → participle) and do not translate the unknown word. The meaning is shown only after you answer.</p>') +
      G.mixed.vr.map(vrHtml).join("");
  }
  function pageMocks() {
    return '<h1>Mock exams</h1><p>Original Sprachbausteine-style practice, <b>not official telc papers</b>.</p><div class="g-cps">' + G.mocks.map(function (m) {
      var r = S.mock[m.id] || {};
      return '<a class="g-area" href="#g/mock/' + m.id + '"><b>' + esc(m.title) + "</b><span>" + (m.type === "abc" ? "10 gaps · A/B/C" : "10 gaps · 15-word bank") + " · source: " + (m.source === "mixed" ? "Mixed Practice" : "Master Course ch. 30") +
        (r.attempts ? " · best " + r.best + "/10" : "") + "</span></a>";
    }).join("") + "</div>";
  }
  function pageMock(id) {
    var m = G.mocks.find(function (x) { return x.id === id; }); if (!m) return "Mock not found.";
    var r = S.mock[id] = S.mock[id] || {}; r.ans = r.ans || {};
    var items = {}; m.items.forEach(function (it) { items[it.n] = it; });
    var html = m.html.replace(/<span class="gg" data-gap="(\d+)"><\/span>/g, function (_, n) {
      var it = items[n], opts = m.type === "abc" ? ["A", "B", "C"].map(function (k) { return [k, k + ") " + it.options[k]]; }) : Object.keys(m.bank).sort().map(function (k) { return [k, k + ") " + m.bank[k]]; });
      return '<span class="mgap" data-n="' + n + '"><b>(' + n + ')</b><select data-mgap="' + n + '" aria-label="Lücke ' + n + '"><option value="">–</option>' + opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (r.ans[n] === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></span>";
    });
    var h = '<h1>' + esc(m.title) + '</h1><p class="muted">Original study exercise, not an official telc paper. ' + (m.type === "bank" ? "Each word may be used only once; 5 words remain unused." : "Choose A, B or C for each gap.") + "</p>";
    if (m.type === "bank") h += '<div class="mbank">' + Object.keys(m.bank).sort().map(function (k) { return '<span class="mword" data-k="' + k + '"><b>' + k + ")</b> " + esc(m.bank[k]) + "</span>"; }).join("") + "</div>";
    h += '<div class="mock-run g-card" data-mock="' + id + '">' + html + "</div>";
    h += '<div class="g-submit"><button type="button" class="btn primary" data-mocksubmit="' + id + '">Submit</button> <button type="button" class="btn" data-mockretry="' + id + '">Retry</button><span id="mockScore"></span></div><div id="mockReview"></div>';
    return h + '<div class="g-pn"><span></span><a class="btn sm ghost" href="#g/mock">All mocks</a><span></span></div>';
  }
  function syncBank(id) {
    var m = G.mocks.find(function (x) { return x.id === id; }); if (!m || m.type !== "bank") return;
    var used = {}; Array.prototype.forEach.call(document.querySelectorAll('[data-mgap]'), function (s) { if (s.value) used[s.value] = (used[s.value] || 0) + 1; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mgap]'), function (s) {
      Array.prototype.forEach.call(s.options, function (o) { o.disabled = !!o.value && !!used[o.value] && s.value !== o.value; });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".mword"), function (w) { w.classList.toggle("used", !!used[w.getAttribute("data-k")]); });
  }
  function submitMock(id) {
    var m = G.mocks.find(function (x) { return x.id === id; }), r = S.mock[id]; var score = 0, rev = "";
    m.items.forEach(function (it) {
      var a = r.ans[it.n], ok = a === it.answer; if (ok) score++;
      var word = function (k) { return k ? k + ") " + (m.type === "abc" ? it.options[k] : m.bank[k]) : "–"; };
      var g = document.querySelector('.mgap[data-n="' + it.n + '"]'); if (g) { g.classList.toggle("ok", ok); g.classList.toggle("no", !ok); }
      rev += '<div class="mrev ' + (ok ? "ok" : "no") + '"><b>(' + it.n + ")</b> " + (ok ? "✓ " : "✗ your answer: " + esc(word(a)) + " · ") + "correct: <b>" + esc(word(it.answer)) + "</b>" + (it.expl ? ' — <span class="gq-expl">' + it.expl + "</span>" : "") + notes(id + "-" + it.n) + "</div>";
      var qid = id + "-" + it.n; S.q[qid] = S.q[qid] || { a: 0, wrong: 0 }; S.q[qid].a++; S.q[qid].ok = ok; if (!ok) S.q[qid].wrong++; S.q[qid].mock = id;
    });
    r.last = score; r.best = Math.max(r.best || 0, score); r.attempts = (r.attempts || 0) + 1; r.done = true; save(); refreshSide();
    $("mockScore").innerHTML = ' <b class="' + (score >= 8 ? "good" : score >= 5 ? "" : "bad") + '">Score: ' + score + " / 10</b>";
    $("mockReview").innerHTML = card("Answers and explanations", rev + (m.note_html || "") + notes(id + "-all"));
  }
  function submitCP(cpId, quiet) {
    var cp = G.mixed.checkpoints.find(function (c) { return c.id === cpId; }), r = S.cp[cpId], score = 0;
    cp.questions.forEach(function (q) {
      var a = r.ans[q.id], box = document.querySelector('.cp-run .gq[data-q="' + q.id + '"]');
      if (a === q.answer) score++;
      if (!quiet) { record(q.id, a === q.answer, a || ""); }
      if (box) { mark(box, q, a); var fb = box.querySelector(".gq-fb"); fb.hidden = false; fb.innerHTML = mcFeedback(q, a || null); }
    });
    if (!quiet) { r.last = score; r.best = Math.max(r.best || 0, score); r.attempts = (r.attempts || 0) + 1; r.done = true; r.submitted = true; save(); }
    $("cpScore").innerHTML = ' <b class="' + (score >= cp.questions.length * 0.8 ? "good" : "bad") + '">Score: ' + score + " / " + cp.questions.length + " (" + Math.round(100 * score / cp.questions.length) + " %)</b>";
  }

  // ---------- mistakes ----------
  function mistakes() { return Object.keys(S.q).filter(function (id) { return S.q[id].ok === false && (Q[id] || S.q[id].mock); }); }
  function pageReview() {
    var list = mistakes();
    var h = '<h1>Review mistakes</h1><p class="muted">Questions whose last answer was wrong (or that you marked “review again”). Answer them correctly to remove them.</p>';
    if (!list.length) return h + card("", "<p>No open mistakes. 🎉 Wrong answers from lessons, checkpoints, vocabulary rescue and mocks will appear here.</p>");
    var by = {}; list.forEach(function (id) { var c = Q[id] ? Q[id].ch : null; (by[c || 0] = by[c || 0] || []).push(id); });
    var weak = Object.keys(by).filter(function (c) { return +c && by[c].length >= 3; });
    if (list.length >= 3 && weak.length) h += card("Pattern", weak.map(function (c) { return "<p>You missed <b>" + by[c].length + "</b> questions on <b>" + esc(CH[c].title) + "</b>. Study: " + chLink(+c) + "</p>"; }).join(""));
    Object.keys(by).sort(function (a, b) { return a - b; }).forEach(function (c) {
      var mockIds = by[c].filter(function (id) { return !Q[id]; });
      h += card(+c ? chLink(+c) : "Vocabulary rescue &amp; mock exams", by[c].filter(function (id) { return Q[id]; }).map(anyHtml).join("") +
        (mockIds.length ? "<p>" + mockIds.map(function (id) { var mk = S.q[id].mock; return '<a href="#g/mock/' + mk + '">' + esc(id) + "</a>"; }).join(" · ") + " — retry the mock to fix these.</p>" : ""));
    });
    return h;
  }

  // ---------- search ----------
  var IDX = null;
  function buildIdx() {
    IDX = [];
    G.chapters.forEach(function (c) {
      IDX.push({ t: chName(c.n) + " — " + c.title, r: "ch/" + c.n, x: c.title });
      c.sections.forEach(function (s) { IDX.push({ t: chName(c.n) + " · " + (s.label || s.title), r: "ch/" + c.n + (s.slug ? "/" + s.slug : ""), x: strip(s.html) + " " + (s.title || "") }); });
      (c.guided || []).concat(c.foundation || []).forEach(function (q) { IDX.push({ t: chName(c.n) + " · " + q.id, r: "ch/" + c.n, x: q.q }); });
    });
    G.revision.sections.forEach(function (r) { IDX.push({ t: "Quick revision · " + r.title, r: "rev/" + r.id, x: strip(r.html) }); });
    G.guide.forEach(function (g) { IDX.push({ t: "Course guide · " + g.title, r: "guide", x: strip(g.html) }); });
    G.partD.forEach(function (g) { IDX.push({ t: "Before the exam · " + g.title, r: "final", x: strip(g.html) }); });
    IDX.forEach(function (e) { e.f = (e.t + " " + e.x).toLowerCase(); });
  }
  function search(q) {
    if (!IDX) buildIdx(); q = q.trim().toLowerCase(); if (q.length < 2) return [];
    return IDX.filter(function (e) { return e.f.indexOf(q) >= 0; }).sort(function (a, b) { return (b.t.toLowerCase().indexOf(q) >= 0) - (a.t.toLowerCase().indexOf(q) >= 0); }).slice(0, 15).map(function (e) {
      var i = e.x.toLowerCase().indexOf(q), snip = i >= 0 ? e.x.slice(Math.max(0, i - 40), i + 60) : "";
      return '<a href="#g/' + e.r + '"><b>' + esc(e.t) + "</b>" + (snip ? '<span>…' + esc(snip) + "…</span>" : "") + "</a>";
    });
  }

  // ---------- shell ----------
  function sideHtml() {
    var s = stats();
    var phases = G.roadmap.map(function (p) {
      return '<div class="gs-ph">' + esc(p.phase) + "</div>" + p.chapters.map(function (n) { return chItem(n); }).join("");
    }).join("");
    var numbered = G.chapters.map(function (c) { return chItem(c.n); }).join("");
    return '<div class="gs-search"><input type="search" id="gSearch" placeholder="Search grammar topics …" aria-label="Search grammar topics" autocomplete="off"><div id="gResults" class="gs-res" hidden></div></div>' +
      '<nav class="gs-nav">' +
      '<a href="#g/home" data-r="home">🏠 Dashboard</a><a href="#g/guide" data-r="guide">🧭 Course guide</a>' +
      '<div class="gs-h">📘 Lessons <span class="muted">' + s.done + '/30</span> <button type="button" class="link-btn sm" id="gOrder">' + (S.order === "roadmap" ? "show 1–30" : "show roadmap") + "</button></div>" +
      '<div class="gs-chs">' + (S.order === "roadmap" ? phases : numbered) + "</div>" +
      '<a href="#g/rev" data-r="rev">⚡ Quick revision</a><a href="#g/mix" data-r="mix">🧩 Mixed practice <span class="muted">' + s.cps + '/6</span></a>' +
      '<a href="#g/vr" data-r="vr">🛟 Vocabulary rescue</a><a href="#g/mock" data-r="mock">📝 Mock exams</a>' +
      '<a href="#g/review" data-r="review">🔁 Review mistakes ' + (s.mistakes ? '<span class="gs-badge">' + s.mistakes + "</span>" : "") + "</a>" +
      '<a href="#g/final" data-r="final">✅ Before the exam</a></nav>';
  }
  function chItem(n) {
    var st = S.ch[n] || {};
    return '<a class="gs-ch" href="#g/ch/' + n + '" data-r="ch/' + n + '"><span class="n">' + n + "</span>" + esc(CH[n].title) + (st.done ? ' <span class="ok">✓</span>' : "") + "</a>";
  }
  var route = "home";
  function refreshSide() {
    var side = $("gSide"); if (!side) return;
    var keep = $("gSearch") ? $("gSearch").value : "";
    side.innerHTML = sideHtml(); if (keep) { $("gSearch").value = keep; }
    markActive();
  }
  function markActive() {
    Array.prototype.forEach.call(document.querySelectorAll("#gSide [data-r]"), function (a) {
      var r = a.getAttribute("data-r"); a.classList.toggle("on", route === r || route.indexOf(r + "/") === 0 && r.indexOf("ch/") === 0 || (r === "mix" && route.indexOf("cp/") === 0) || (r === "mock" && route.indexOf("mock/") === 0));
    });
  }
  function render(r) {
    route = r || "home";
    var p = route.split("/"), h;
    if (p[0] === "ch") h = pageChapter(+p[1]);
    else if (p[0] === "guide") h = pageGuide();
    else if (p[0] === "rev") h = pageRevision(p[1]);
    else if (p[0] === "mix") h = pageMix();
    else if (p[0] === "cp") h = pageCP(+p[1]);
    else if (p[0] === "vr") h = pageVR();
    else if (p[0] === "mock") h = p[1] ? pageMock(p[1]) : pageMocks();
    else if (p[0] === "review") h = pageReview();
    else if (p[0] === "final") h = pageFinal();
    else { route = "home"; h = pageHome(); }
    $("gMain").innerHTML = h;
    S.last = route; save();
    refreshSide();
    if (p[0] === "cp") restoreCP(p[1]);
    if (p[0] === "mock" && p[1]) syncBank(p[1]);
    document.title = (p[0] === "ch" && CH[+p[1]] ? chName(+p[1]) + " · " + CH[+p[1]].title : "Grammar Academy") + " – TELC B1";
    var target = (p[0] === "ch" && p[2]) ? $("sec-" + p[2]) : (p[0] === "rev" && p[1]) ? $(p[1]) : null;
    if (target) { if (target.tagName === "DETAILS") target.open = true; target.scrollIntoView({ block: "start" }); } else window.scrollTo(0, 0);
    $("gSide").classList.remove("open");
  }
  function restoreCP(n) {
    var cp = G.mixed.checkpoints[+n - 1]; if (!cp) return; var r = S.cp[cp.id];
    cp.questions.forEach(function (q) { var a = r.ans[q.id]; if (a) { var i = document.querySelector('.cp-run .gq[data-q="' + q.id + '"] input[value="' + a + '"]'); if (i) i.checked = true;
      if (S.mode === "learn") { var box = i.closest(".gq"); mark(box, q, a); var fb = box.querySelector(".gq-fb"); fb.hidden = false; fb.innerHTML = mcFeedback(q, a); } } });
    if (r.submitted) submitCP(cp.id, true);
  }

  document.addEventListener("change", function (e) {
    var t = e.target; if (!t.closest || !t.closest("#grammar")) return;
    if (t.hasAttribute("data-chdone")) { var n = t.getAttribute("data-chdone"); S.ch[n] = S.ch[n] || {}; S.ch[n].done = t.checked; save(); refreshSide(); }
    if (t.hasAttribute("data-chrev")) { var n2 = t.getAttribute("data-chrev"); S.ch[n2] = S.ch[n2] || {}; S.ch[n2].revised = t.checked; save(); }
    if (t.name === "gmode") { S.mode = t.value; save(); render(route); }
    var run = t.closest(".cp-run");
    if (run && t.type === "radio") {
      var cpId = run.getAttribute("data-cp"), r = S.cp[cpId], box = t.closest(".gq"), q = Q[box.getAttribute("data-q")].q;
      if (r.submitted) { t.checked = false; var prev = r.ans[q.id]; if (prev) box.querySelector('input[value="' + prev + '"]').checked = true; return; }
      r.ans[q.id] = t.value; save();
      if (S.mode === "learn") { mark(box, q, t.value); var fb = box.querySelector(".gq-fb"); fb.hidden = false; fb.innerHTML = mcFeedback(q, t.value); Array.prototype.forEach.call(box.querySelectorAll("input"), function (x) { x.disabled = true; }); }
    }
    if (t.hasAttribute("data-mgap")) { var mid = t.closest(".mock-run").getAttribute("data-mock"); S.mock[mid].ans[t.getAttribute("data-mgap")] = t.value || undefined; save(); syncBank(mid); }
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b || !b.closest("#grammar")) return;
    if (b.id === "gOrder") { S.order = S.order === "roadmap" ? "number" : "roadmap"; save(); refreshSide(); }
    if (b.hasAttribute("data-cpsubmit")) { var cp = G.mixed.checkpoints.find(function (c) { return c.id === b.getAttribute("data-cpsubmit"); }), r = S.cp[cp.id];
      var miss = cp.questions.filter(function (q) { return !r.ans[q.id]; }).length;
      if (r.submitted) return;
      if (miss && !confirm(miss + " question(s) unanswered. Submit anyway?")) return; submitCP(cp.id); }
    if (b.hasAttribute("data-cpretry")) { var id = b.getAttribute("data-cpretry"); S.cp[id].ans = {}; S.cp[id].submitted = false; save(); render(route); }
    if (b.hasAttribute("data-mocksubmit")) submitMock(b.getAttribute("data-mocksubmit"));
    if (b.hasAttribute("data-mockretry")) { S.mock[b.getAttribute("data-mockretry")].ans = {}; save(); render(route); }
  });
  document.addEventListener("input", function (e) {
    if (e.target.id !== "gSearch") return;
    var res = search(e.target.value), box = $("gResults");
    box.hidden = !e.target.value.trim(); box.innerHTML = res.length ? res.join("") : '<p class="muted small">No results.</p>';
  });

  function mount() {
    if ($("grammar")) return;
    var d = document.createElement("div"); d.id = "grammar"; d.className = "gr"; d.hidden = true;
    d.innerHTML = '<aside id="gSide" class="gr-side" aria-label="Grammar navigation"></aside><main id="gMain" class="gr-main" tabindex="-1"></main>';
    var layout = document.querySelector(".layout"); layout.parentNode.insertBefore(d, layout.nextSibling);
  }
  var isOpen = false;
  function open(r) {
    mount(); isOpen = true; document.body.classList.add("view-gr"); $("grammar").hidden = false;
    Array.prototype.forEach.call(document.querySelectorAll(".area-tab"), function (t) { var on = t.getAttribute("data-area") === "gr"; t.classList.toggle("active", on); t.setAttribute("aria-selected", on ? "true" : "false"); });
    var want = r || (location.hash.indexOf("#g/") === 0 ? location.hash.slice(3) : S.last || "home");
    if (location.hash !== "#g/" + want) history.replaceState(null, "", "#g/" + want);
    render(want);
  }
  function close() { isOpen = false; document.body.classList.remove("view-gr"); if ($("grammar")) $("grammar").hidden = true; }
  window.addEventListener("hashchange", function () {
    if (location.hash.indexOf("#g/") === 0) { if (!isOpen) open(location.hash.slice(3)); else render(location.hash.slice(3)); }
  });
  window.GrammarApp = { open: open, close: close, isOpen: function () { return isOpen; }, toggleSide: function () { $("gSide").classList.toggle("open"); } };
})();
