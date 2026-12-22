(() => {
  "use strict";

  const LEVELS = { 1: "Easy", 2: "Medium", 3: "Hard", 4: "Obscure" };
  const COUNTS = [10, 20, 30, "All"];
  const MODES = {
    quiz: { label: "Multiple choice", hint: "Pick from four answers." },
    flash: {
      label: "Flashcards",
      hint: "No choices shown — say the answer out loud, then reveal. Closest to a real trivia night.",
    },
  };
  const STORE_KEY = "cv-trivia-progress-v1";

  const ALL = window.QUESTIONS.map((q, i) => ({ ...q, id: i }));

  // ---------- state ----------
  const settings = { levels: new Set([1, 2, 3, 4]), count: 20, mode: "quiz" };
  let round = null;

  // ---------- storage (per-question right/wrong history) ----------
  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    } catch {
      return {};
    }
  }
  function saveProgress(p) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(p));
    } catch {
      /* storage unavailable: progress just won't persist */
    }
  }
  function record(q, correct) {
    const p = loadProgress();
    const key = q.q; // keyed by text so edits to the bank don't mismatch
    const e = p[key] || { r: 0, w: 0, last: null };
    correct ? e.r++ : e.w++;
    e.last = correct;
    p[key] = e;
    saveProgress(p);
  }
  function weakQuestions() {
    const p = loadProgress();
    return ALL.filter((q) => p[q.q] && p[q.q].last === false);
  }

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // On short screens, scroll just enough to show the answer and the next button.
  function bringIntoView(el) {
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 12) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: r.bottom - window.innerHeight + 24, behavior: reduce ? "auto" : "smooth" });
    }
  }
  function show(screen) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    $("screen-" + screen).classList.add("active");
    window.scrollTo(0, 0);
  }
  function chip(label, pressed, onClick, extra = {}) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("aria-pressed", String(pressed));
    b.innerHTML = label;
    Object.entries(extra).forEach(([k, v]) => (b.dataset[k] = v));
    b.addEventListener("click", onClick);
    return b;
  }

  // ---------- start screen ----------
  function pool() {
    return ALL.filter((q) => settings.levels.has(q.d));
  }

  function renderStart() {
    const dc = $("difficulty-chips");
    dc.innerHTML = "";
    Object.entries(LEVELS).forEach(([lvl, name]) => {
      lvl = Number(lvl);
      const n = ALL.filter((q) => q.d === lvl).length;
      dc.appendChild(
        chip(
          `${name} <small>(${n})</small>`,
          settings.levels.has(lvl),
          () => {
            if (settings.levels.has(lvl)) {
              if (settings.levels.size > 1) settings.levels.delete(lvl);
            } else settings.levels.add(lvl);
            renderStart();
          },
          { level: lvl }
        )
      );
    });

    const cc = $("count-chips");
    cc.innerHTML = "";
    COUNTS.forEach((c) =>
      cc.appendChild(
        chip(String(c), settings.count === c, () => {
          settings.count = c;
          renderStart();
        })
      )
    );

    const mc = $("mode-chips");
    mc.innerHTML = "";
    Object.entries(MODES).forEach(([key, m]) =>
      mc.appendChild(
        chip(m.label, settings.mode === key, () => {
          settings.mode = key;
          renderStart();
        })
      )
    );
    $("mode-hint").textContent = MODES[settings.mode].hint;

    const n = pool().length;
    const take = settings.count === "All" ? n : Math.min(settings.count, n);
    $("pool-info").textContent = `${take} of ${n} questions in this mix`;

    const weak = weakQuestions();
    $("weak-card").hidden = !weak.length && !Object.keys(loadProgress()).length;
    $("weak-btn").disabled = !weak.length;
    $("weak-info").textContent = weak.length
      ? `${weak.length} question${weak.length === 1 ? "" : "s"} you got wrong last time you saw ${weak.length === 1 ? "it" : "them"}.`
      : "No weak spots right now. Nice work.";
  }

  // Draw evenly from each chosen level, so a 20-question mix of all four
  // levels gets about 5 of each, interleaved instead of clumped.
  function buildRound(questions) {
    const byLevel = {};
    shuffle(questions).forEach((q) => (byLevel[q.d] = byLevel[q.d] || []).push(q));
    return interleave(Object.values(byLevel));
  }
  function interleave(groups) {
    const out = [];
    groups = groups.map((g) => g.slice());
    while (groups.some((g) => g.length)) {
      shuffle(groups).forEach((g) => g.length && out.push(g.shift()));
    }
    return out;
  }

  function startRound(questions, mode = settings.mode) {
    round = {
      mode,
      list: questions.map((q) => ({ ...q, order: shuffle([0, 1, 2, 3]) })),
      i: 0,
      score: 0,
      results: [],
      answered: false,
    };
    show("quiz");
    renderQuestion();
  }

  // ---------- quiz ----------
  function renderQuestion() {
    const q = round.list[round.i];
    round.answered = false;
    window.scrollTo(0, 0);
    $("progress").textContent = `Question ${round.i + 1} / ${round.list.length}`;
    $("score").textContent = `Score ${round.score}`;
    $("bar-fill").style.width = `${(round.i / round.list.length) * 100}%`;

    const badge = $("q-badge");
    badge.textContent = LEVELS[q.d];
    badge.className = "badge l" + q.d;
    $("q-text").textContent = q.q;

    $("reveal").hidden = true;
    $("next-btn").hidden = true;
    $("grade-actions").hidden = true;

    const box = $("choices");
    box.innerHTML = "";
    if (round.mode === "quiz") {
      $("flash-actions").hidden = true;
      q.order.forEach((orig, pos) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "choice";
        b.dataset.orig = orig;
        b.innerHTML = `<span class="key">${pos + 1}</span><span></span>`;
        b.lastChild.textContent = q.a[orig];
        b.addEventListener("click", () => answer(orig));
        box.appendChild(b);
      });
    } else {
      $("flash-actions").hidden = false;
      $("show-btn").focus({ preventScroll: true });
    }
  }

  function revealAnswer(q, correct) {
    const v = $("verdict");
    if (correct === null) {
      v.textContent = "Answer";
      v.className = "verdict";
    } else {
      v.textContent = correct ? "Correct!" : "Not quite.";
      v.className = "verdict " + (correct ? "ok" : "no");
    }
    $("answer").textContent = q.a[q.c];
    $("fact").textContent = q.f;
    $("reveal").hidden = false;
  }

  function answer(orig) {
    if (round.answered) return;
    round.answered = true;
    const q = round.list[round.i];
    const correct = orig === q.c;
    document.querySelectorAll(".choice").forEach((b) => {
      b.disabled = true;
      const o = Number(b.dataset.orig);
      if (o === q.c) b.classList.add("correct");
      else if (o === orig) b.classList.add("wrong");
    });
    finish(q, correct);
    revealAnswer(q, correct);
    $("next-btn").hidden = false;
    $("next-btn").focus({ preventScroll: true });
    bringIntoView($("next-btn"));
  }

  function finish(q, correct) {
    if (correct) round.score++;
    round.results.push({ q, correct });
    record(q, correct);
    $("score").textContent = `Score ${round.score}`;
  }

  function flashReveal() {
    if (round.answered) return;
    const q = round.list[round.i];
    revealAnswer(q, null);
    $("flash-actions").hidden = true;
    $("grade-actions").hidden = false;
    $("knew-btn").focus({ preventScroll: true });
    bringIntoView($("grade-actions"));
  }

  function flashGrade(correct) {
    if (round.answered) return;
    round.answered = true;
    finish(round.list[round.i], correct);
    $("grade-actions").hidden = true;
    next();
  }

  function next() {
    round.i++;
    if (round.i >= round.list.length) renderResults();
    else renderQuestion();
  }

  // ---------- results ----------
  function rankFor(pct) {
    if (pct === 100) return "Perfect. Clark W. Griswold Jr. would be proud.";
    if (pct >= 90) return "All 25,000 lights are on.";
    if (pct >= 75) return "The house is lit — just one strand out.";
    if (pct >= 50) return "Some of the lights work.";
    if (pct >= 30) return "Still looking for the switch.";
    return "Locked in the attic. Back to the home movies.";
  }

  function renderResults() {
    const total = round.list.length;
    const pct = Math.round((round.score / total) * 100);
    $("bar-fill").style.width = "100%";
    $("final-score").textContent = `${round.score} / ${total}`;
    $("rank").textContent = `${pct}% — ${rankFor(pct)}`;

    const bd = $("breakdown");
    bd.innerHTML = "";
    Object.entries(LEVELS).forEach(([lvl, name]) => {
      const rs = round.results.filter((r) => r.q.d === Number(lvl));
      if (!rs.length) return;
      const ok = rs.filter((r) => r.correct).length;
      const d = document.createElement("div");
      d.innerHTML = `${name}<b>${ok} / ${rs.length}</b>`;
      bd.appendChild(d);
    });

    const missed = round.results.filter((r) => !r.correct);
    $("retry-missed-btn").disabled = !missed.length;
    $("missed-card").hidden = !missed.length;
    const list = $("missed-list");
    list.innerHTML = "";
    missed.forEach(({ q }) => {
      const li = document.createElement("li");
      li.innerHTML = `<div class="q"></div><div class="a"></div><div class="f"></div>`;
      li.querySelector(".q").textContent = q.q;
      li.querySelector(".a").textContent = q.a[q.c];
      li.querySelector(".f").textContent = q.f;
      list.appendChild(li);
    });
    show("results");
  }

  // ---------- wiring ----------
  $("start-btn").addEventListener("click", () => {
    const p = pool();
    const take = settings.count === "All" ? p.length : Math.min(settings.count, p.length);
    startRound(buildRound(p).slice(0, take));
  });
  $("weak-btn").addEventListener("click", () => startRound(shuffle(weakQuestions())));
  $("reset-btn").addEventListener("click", () => {
    if (confirm("Clear your saved right/wrong history?")) {
      saveProgress({});
      renderStart();
    }
  });
  $("quit-btn").addEventListener("click", () => {
    renderStart();
    show("start");
  });
  $("next-btn").addEventListener("click", next);
  $("show-btn").addEventListener("click", flashReveal);
  $("knew-btn").addEventListener("click", () => flashGrade(true));
  $("missed-btn").addEventListener("click", () => flashGrade(false));
  $("retry-missed-btn").addEventListener("click", () =>
    startRound(shuffle(round.results.filter((r) => !r.correct).map((r) => r.q)), round.mode)
  );
  $("again-btn").addEventListener("click", () => {
    renderStart();
    show("start");
  });

  document.addEventListener("keydown", (e) => {
    if (!$("screen-quiz").classList.contains("active") || e.metaKey || e.ctrlKey) return;
    if (round.mode === "quiz" && !round.answered && /^[1-4]$/.test(e.key)) {
      const b = document.querySelectorAll(".choice")[Number(e.key) - 1];
      if (b) answer(Number(b.dataset.orig));
    } else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") {
      if (round.mode === "quiz" && round.answered) next();
      else if (round.mode === "flash" && $("reveal").hidden) flashReveal();
    }
  });

  // ---------- decorations ----------
  // A thin draped wire with small, softly glowing bulbs.
  function drawLights() {
    const NS = "http://www.w3.org/2000/svg";
    // Mostly warm incandescent gold, with cranberry, pine and icy blue.
    const colors = ["#f3c46a", "#c2384e", "#f3c46a", "#5f9e78", "#f3c46a", "#9cc6e0"];
    const w = window.innerWidth;
    const span = w < 600 ? 110 : 150; // distance between wire anchor points
    const sag = 14;
    const spans = Math.ceil(w / span);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${w} 40`);
    svg.setAttribute("preserveAspectRatio", "none");

    let d = "M 0 4";
    const bulbs = [];
    for (let s = 0; s < spans; s++) {
      const x0 = s * span, x1 = x0 + span, cx = x0 + span / 2, cy = 4 + sag * 2;
      d += ` Q ${cx} ${cy} ${x1} 4`;
      // Three bulbs per span, placed along the curve.
      [0.25, 0.5, 0.75].forEach((t) => {
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
        const y = (1 - t) ** 2 * 4 + 2 * (1 - t) * t * cy + t ** 2 * 4;
        bulbs.push([x, y]);
      });
    }
    const wire = document.createElementNS(NS, "path");
    wire.setAttribute("d", d);
    wire.setAttribute("class", "wire");
    svg.appendChild(wire);

    const defs = document.createElementNS(NS, "defs");
    defs.innerHTML = '<filter id="glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.2"/></filter>';
    svg.appendChild(defs);

    bulbs.forEach(([x, y], i) => {
      const c = colors[i % colors.length];
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "bulb");
      g.style.animationDelay = `${-Math.random() * 5}s`;
      g.style.animationDuration = `${4 + Math.random() * 3}s`;
      g.innerHTML =
        `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 3}" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>` +
        `<ellipse cx="${x}" cy="${y + 7}" rx="4" ry="5" fill="${c}" opacity="0.5" filter="url(#glow)"/>` +
        `<ellipse cx="${x}" cy="${y + 7}" rx="2.2" ry="3.4" fill="${c}"/>`;
      svg.appendChild(g);
    });

    const host = document.querySelector(".lights");
    host.innerHTML = "";
    host.appendChild(svg);
  }

  (function decorate() {
    drawLights();
    let t;
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(drawLights, 150);
    });

    // A light dusting of small, slow, faint flakes.
    const snow = document.querySelector(".snow");
    for (let i = 0; i < 26; i++) {
      const s = document.createElement("span");
      const size = 1.5 + Math.random() * 2.5;
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${Math.random() * 100}%`;
      s.style.opacity = (0.12 + Math.random() * 0.3).toFixed(2);
      s.style.animationDuration = `${22 + Math.random() * 20}s`;
      s.style.animationDelay = `${-Math.random() * 40}s`;
      snow.appendChild(s);
    }
  })();

  renderStart();
})();
