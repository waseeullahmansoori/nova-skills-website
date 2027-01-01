/* ============================================================
   NOVA SKILLS — Catalogue search engine (Phase 05A)
   Deterministic, offline, dependency-free search and filtering over the compact
   index generated into js/course-search-index.js (window.NS_SEARCH_INDEX).

   Student language → catalogue vocabulary mapping lives in data/search-synonyms.json
   (inlined into the index at build time). No external AI, no network, no raw-query logging.

   Works in the browser (window.NovaCourseSearch) and in Node (module.exports) so the
   same code is exercised by scripts/test-course-search.js.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaCourseSearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '2026.12.30-s1';
  var DEVANAGARI = /[\u0900-\u097F]/;

  /* ---------- text normalisation ---------- */
  function normalise(str) {
    var s = String(str == null ? '' : str).toLowerCase();
    try { s = s.normalize('NFKC'); } catch (e) { /* older engines */ }
    s = s.replace(/[\u2019'`\u00B4]/g, '')
      .replace(/&/g, ' and ')
      .replace(/c\+\+/g, 'cplusplus').replace(/c#/g, 'csharp').replace(/\.net\b/g, 'dotnet')
      .replace(/node\.js/g, 'nodejs').replace(/make\.com/g, 'make').replace(/\bv-ray\b/g, 'vray')
      .replace(/[\u0964\u0965]/g, ' ')
      .replace(/[^a-z0-9\u0900-\u097F]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
    return s;
  }
  /* light folding so Hinglish spellings and common typos compare equal; applied to BOTH sides */
  function fold(tok) {
    if (DEVANAGARI.test(tok)) return tok.replace(/\u093C/g, '').replace(/\u0901/g, '\u0902');
    return tok.replace(/ph/g, 'f').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/([a-z])\1+/g, '$1');
  }
  function stem(tok) {
    if (DEVANAGARI.test(tok) || tok.length < 5) return tok;
    var s = tok.replace(/(ings?|ers?|ies|es|s|ed)$/, '');
    return s.length >= 4 ? s : tok;
  }
  function splitWords(s) { return s ? s.split(' ').filter(Boolean) : []; }

  /* Damerau–Levenshtein (optimal string alignment) with early exit */
  function distance(a, b, max) {
    if (a === b) return 0;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var prev2 = null, prev = [], cur, i, j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur = [i];
      var rowMin = i;
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) v = Math.min(v, prev2[j - 2] + 1);
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[lb];
  }
  function fuzzyLimit(tok) { return tok.length >= 8 ? 2 : tok.length >= 5 ? 1 : 0; }

  /* how well query token q matches field token f (both folded). 0 = no match */
  function tokenQuality(q, f) {
    if (q === f) return 1;
    if (q.length >= 3 && f.indexOf(q) === 0) return 0.78;
    var sq = stem(q), sf = stem(f);
    if (sq === sf) return 0.9;
    if (q.length >= 4 && f.length >= 4 && (sf.indexOf(sq) === 0 || sq.indexOf(sf) === 0) && Math.abs(sq.length - sf.length) <= 2) return 0.7;
    var lim = fuzzyLimit(q);
    if (lim && Math.abs(q.length - f.length) <= lim && distance(q, f, lim) <= lim) return 0.55;
    return 0;
  }

  var FIELD_WEIGHTS = { title: 10, simple: 6, tools: 7, topics: 4, labels: 3.5, academy: 3, builds: 2.5, plain: 2.5, tasks: 2, level: 1.5 };
  var FIELD_TIER = { title: 2, simple: 2, tools: 3, topics: 4, labels: 4, academy: 4, builds: 5, plain: 5, tasks: 5, level: 4 };

  function create(index) {
    if (!index || !Array.isArray(index.courses)) throw new Error('NovaCourseSearch.create: index missing');
    var labels = index.labels || {};
    var academies = index.academies || {};
    var stop = {};
    ['en', 'hinglish', 'hi'].forEach(function (k) { ((index.stop || {})[k] || []).forEach(function (w) { stop[fold(normalise(w))] = true; }); });
    var byId = {};
    var records = index.courses.map(function (c, i) { byId[c.id] = c; return c; });

    /* ---- per-course prepared text ---- */
    var prepared = records.map(function (c) {
      var fields = {};
      function add(name, strings) {
        var text = normalise(strings.filter(Boolean).join(' . '));
        var toks = splitWords(text).map(fold);
        fields[name] = { text: text, toks: toks, set: toks.reduce(function (m, t) { m[t] = true; return m; }, {}) };
      }
      var lbl = [];
      (c.int || []).forEach(function (k) { var l = (labels.interests || {})[k]; if (l) lbl.push(l.en, l.hi); });
      (c.g1 || []).forEach(function (k) { var l = (labels.goals || {})[k]; if (l) lbl.push(l.en, l.hi); });
      if (c.kids) lbl.push('kids children');
      add('title', [c.n]);
      add('simple', [c.s]);
      add('tools', c.tools || []);
      add('topics', c.topics || []);
      add('labels', lbl);
      add('academy', [academies[c.a] ? academies[c.a].n : c.a]);
      add('builds', c.builds || []);
      add('plain', [c.x]);
      add('tasks', c.tasks || []);
      add('level', [c.lvl, c.pl]);
      var all = {};
      Object.keys(fields).forEach(function (k) { Object.keys(fields[k].set).forEach(function (t) { all[t] = true; }); });
      var titleContent = fields.title.toks.filter(function (t) { return !stop[t]; }).join(' ');
      return { c: c, f: fields, all: all, titleFold: fields.title.toks.join(' '), titleContent: titleContent, simpleFold: fields.simple.toks.join(' '), topicsFold: fields.topics.toks.join(' '), toolsFold: fields.tools.toks.join(' '), toolsLower: (c.tools || []).map(function (t) { return normalise(t); }) };
    });
    /* document frequency over course names and tools: generic words ("design", "professional") weigh less than specific ones */
    var df = {};
    prepared.forEach(function (p) {
      var seen = {};
      ['title', 'simple', 'tools'].forEach(function (k) { p.f[k].toks.forEach(function (t) { if (!seen[t]) { seen[t] = true; df[t] = (df[t] || 0) + 1; } }); });
    });
    function specificity(tok) { var n = df[tok] || 0; return Math.max(0.45, Math.min(1, 1.15 - 0.03 * n)); }

    /* ---- synonym entries prepared ---- */
    var knownWords = {};
    var entries = (index.syn || []).map(function (e) {
      var terms = (e.terms || []).map(function (t) { return splitWords(normalise(t)).map(fold); }).filter(function (a) { return a.length; });
      terms.forEach(function (term) { term.forEach(function (w) { knownWords[w] = true; }); });
      return {
        e: e,
        terms: terms,
        tokens: (e.tokens || []).map(function (t) { return fold(normalise(t)); }),
        tools: (e.tools || []).map(function (t) { return normalise(t); }),
        toolEntry: !!((e.tools || []).length) && !((e.interests || []).length) && !((e.goals || []).length)
      };
    });

    function tokenise(query) {
      var full = splitWords(normalise(query)).map(fold);
      var content = [];
      full.forEach(function (t, i) { if (!stop[t] && (t.length > 1 || /\d/.test(t))) content.push({ t: t, i: i }); });
      if (!content.length) full.forEach(function (t, i) { if (t.length > 1 || /\d/.test(t)) content.push({ t: t, i: i }); });
      return { full: full, content: content };
    }

    /* which synonym entries fire for this query, and which query positions each covers */
    function matchEntries(tk) {
      var fired = [];
      entries.forEach(function (en) {
        var covered = {}, hit = false, matchedTerm = null;
        en.terms.forEach(function (term) {
          for (var s = 0; s + term.length <= tk.full.length; s++) {
            var ok = true;
            for (var k = 0; k < term.length && ok; k++) {
              var q = tk.full[s + k], f = term[k];
              if (q === f) continue;
              var lim = fuzzyLimit(f);
              if (knownWords[q] || DEVANAGARI.test(q) || !(lim && term.length === 1 && f.length >= 6 && Math.abs(q.length - f.length) <= lim && distance(q, f, lim) <= lim)) ok = false;
            }
            if (ok) { hit = true; matchedTerm = matchedTerm || term.join(' '); for (var m = 0; m < term.length; m++) covered[s + m] = true; }
          }
        });
        if (hit) fired.push({ en: en, covered: covered, term: matchedTerm });
      });
      return fired;
    }

    /* score one synonym entry against one course; returns { score, why } */
    /* A fired entry QUALIFIES a course (covers the query words it matched) only through a strong signal:
       a taxonomy interest, a primary career goal, the tool itself for a tool entry, a suitability level,
       a children's programme, a verified smartphone fit, a short duration, placement assistance, or an
       exclusive (filter-like) entry. Secondary goals, audiences, vocabulary tokens and concept-entry tools
       only add to the score, so "job" never returns every course that merely lists a graduate audience. */
    function entryScore(en, p) {
      var e = en.e, c = p.c, sc = 0, why = [], qualifies = !!e.exclusive;
      if (e.courseIds && e.courseIds.indexOf(c.id) >= 0) { sc += 15; qualifies = true; why.push({ k: 'title', v: 'Former course name' }); } // Phase 06.6: a renamed course keeps its old name as a search alias
      var k, hits;
      if (e.interests && e.interests.length) {
        hits = e.interests.filter(function (x) { return (c.int || []).indexOf(x) >= 0; });
        if (hits.length) { sc += 5 + (hits.length - 1); qualifies = true; why.push({ k: 'interest', v: (labels.interests[hits[0]] || {}).en || hits[0] }); }
      }
      if (e.goals && e.goals.length) {
        var g1 = e.goals.filter(function (x) { return (c.g1 || []).indexOf(x) >= 0; });
        var g2 = e.goals.filter(function (x) { return (c.g2 || []).indexOf(x) >= 0; });
        if (g1.length) { sc += Math.min(6, 4 * g1.length); qualifies = true; why.push({ k: 'goal', v: (labels.goals[g1[0]] || {}).en || g1[0] }); }
        else if (g2.length) { sc += Math.min(3, 2 * g2.length); why.push({ k: 'goal', v: (labels.goals[g2[0]] || {}).en || g2[0], weak: true }); }
      }
      if (en.tools.length) {
        for (k = 0; k < en.tools.length; k++) {
          var ti = p.toolsLower.indexOf(en.tools[k]);
          if (ti >= 0) {
            if (en.toolEntry) { sc += 6; qualifies = true; why.push({ k: 'tool', v: c.tools[ti] }); }
            else { sc += 3; why.push({ k: 'tool', v: c.tools[ti], weak: true }); }
            break;
          }
        }
      }
      if (e.audiences && e.audiences.length) {
        hits = e.audiences.filter(function (x) { return (c.aud || []).indexOf(x) >= 0; });
        if (hits.length) { sc += 1.5; why.push({ k: 'audience', v: (labels.audiences[hits[0]] || {}).en || hits[0], weak: true }); }
      }
      if (e.level && e.level.indexOf(c.bs) >= 0) { sc += 4; qualifies = true; why.push({ k: 'level', v: (labels.experience[c.bs] || {}).en || c.bs }); }
      if (e.coding && e.coding.indexOf(c.cr) >= 0) { sc += 2; why.push({ k: 'coding', v: (labels.coding[c.cr] || {}).en || c.cr, weak: true }); }
      if (e.kids && c.kids) { sc += 8; qualifies = true; why.push({ k: 'kids', v: 'Designed for children' }); }
      if (e.device && e.device.indexOf('smartphone') >= 0 && c.mob === 1 && c.mobE === 'V') { sc += 6; qualifies = true; why.push({ k: 'device', v: 'Verified as workable on a smartphone' }); }
      if (e.duration && e.duration.indexOf('u1') >= 0 && c.w != null && c.w <= 4.5) { sc += 3; qualifies = true; why.push({ k: 'duration', v: c.dur }); }
      if (e.placement && c.ps) { sc += 3; qualifies = true; why.push({ k: 'placement', v: 'Placement assistance included' }); }
      if (e.mode && e.mode.indexOf('classroom') >= 0 && (c.modes || []).indexOf('classroom') >= 0) { sc += 2; why.push({ k: 'mode', v: 'Classroom option available', weak: true }); }
      if (en.tokens.length) {
        var n = 0;
        for (k = 0; k < en.tokens.length; k++) if (p.all[en.tokens[k]]) n++;
        if (n) { sc += Math.min(3.6, 1.2 * n); if (!why.length) why.push({ k: 'topic', v: e.label, weak: true }); }
      }
      return { score: sc, why: why, qualifies: qualifies };
    }

    /* hard constraints a fired entry imposes (exclusive entries) */
    function entryExcludes(en, c) {
      var e = en.e;
      if (!e.exclusive) return false;
      if (e.coding && e.coding.indexOf(c.cr) < 0) return true;
      if (e.kids && !c.kids) return true;
      if (e.mode && e.mode.indexOf('classroom') >= 0 && (c.modes || []).indexOf('classroom') < 0) return true;
      return false;
    }

    function search(query, opts) {
      opts = opts || {};
      var tk = tokenise(query || '');
      var out = { query: query || '', normalised: tk.full.join(' '), tokens: tk.content.map(function (x) { return x.t; }), results: [], exact: true, partial: false, empty: false, notices: [], sortHint: null, concepts: [] };
      if (!tk.content.length) { out.empty = true; return out; }
      var fired = matchEntries(tk);
      var hintCover = {};
      fired.forEach(function (f) {
        var e = f.en.e;
        if (e.hint || e.sort) {
          if (e.hint) out.notices.push({ type: e.hint, text: e.label });
          if (e.sort) out.sortHint = e.sort;
          Object.keys(f.covered).forEach(function (i) { hintCover[i] = true; });
        }
        out.concepts.push({ id: e.id, label: e.label, term: f.term });
      });
      /* budget written into the search ("video editing under 5000", "10000 tak") becomes a budget hint the UI applies visibly */
      var budget = parseBudget(tk.full);
      if (budget) { out.budgetHint = budget.hint; budget.positions.forEach(function (i) { hintCover[i] = true; }); }
      var phrase = tk.content.map(function (x) { return x.t; }).join(' ');
      var fullPhrase = tk.full.join(' ');
      var kidsFired = fired.some(function (f) { return f.en.e.kids; });
      /* nothing discriminative left ("free course", "kam fees wala course"): every course qualifies, the hint explains why */
      if (tk.content.every(function (qt) { return hintCover[qt.i]; })) {
        out.allCourses = true;
        out.results = records.map(function (c, rank) { return { id: c.id, rank: rank, score: 0, tier: 4, why: [], rec: c }; });
        if (opts.limit) out.results = out.results.slice(0, opts.limit);
        return out;
      }
      /* "pure intent": every content word belongs to a recognised phrase (e.g. "ghar se kaam", "computer course") */
      var conceptCover = {};
      fired.forEach(function (f) { Object.keys(f.covered).forEach(function (i) { conceptCover[i] = true; }); });
      var pureIntent = tk.content.every(function (qt) { return conceptCover[qt.i] || hintCover[qt.i]; });
      var enTerms = fired.filter(function (f) { return !f.en.e.hint && !f.en.e.sort && f.en.terms.length; }).map(function (f) { return f.en.terms[0].join(' '); });
      var scored = [];
      prepared.forEach(function (p) {
        var c = p.c;
        for (var x = 0; x < fired.length; x++) if (entryExcludes(fired[x].en, c)) return;
        var score = 0, tier = 7, why = [], covered = {}, fuzzyOnly = true, titleHits = 0, conceptScore = 0;
        Object.keys(hintCover).forEach(function (i) { covered[i] = true; });
        /* text matching per content token (best field) */
        tk.content.forEach(function (qt, qi) {
          var best = 0, bestField = null, bestTok = null, bestQ = 0;
          var joined = qi + 1 < tk.content.length ? qt.t + tk.content[qi + 1].t : null;
          Object.keys(p.f).forEach(function (fname) {
            var fld = p.f[fname], w = FIELD_WEIGHTS[fname];
            for (var j = 0; j < fld.toks.length; j++) {
              var q = tokenQuality(qt.t, fld.toks[j]);
              if (!q && joined && fld.toks[j] === joined) q = 0.95;
              if (q * w * specificity(fld.toks[j]) > best) { best = q * w * specificity(fld.toks[j]); bestField = fname; bestTok = fld.toks[j]; bestQ = q; }
            }
          });
          if (best > 0) {
            score += best; covered[qt.i] = true;
            if (bestQ > 0.55) fuzzyOnly = false;
            var t = bestQ <= 0.55 ? 6 : (bestField === 'title' || bestField === 'simple') ? 3 : FIELD_TIER[bestField];
            if (t < tier) tier = t;
            if (bestField === 'title' || bestField === 'simple') titleHits++;
            if (bestField === 'tools') why.push({ k: 'tool', v: c.tools[findToolIndex(c.tools, bestTok)] });
            else if (bestField === 'topics') why.push({ k: 'topic', v: findSource(c.topics, bestTok) });
            else if (bestField === 'builds') why.push({ k: 'build', v: findSource(c.builds, bestTok), weak: true });
            else if (bestField === 'title' || bestField === 'simple') why.push({ k: 'title', v: bestQ <= 0.55 ? 'Close spelling of the course name' : 'Course name' });
            else if (bestField === 'plain' || bestField === 'tasks') why.push({ k: 'description', v: 'Course description', weak: true });
          }
        });
        /* joined-bigram coverage ("chat gpt" → chatgpt) */
        tk.content.forEach(function (qt, qi) {
          if (qi + 1 >= tk.content.length) return;
          var joined = qt.t + tk.content[qi + 1].t;
          if (!p.all[joined]) return;
          covered[qt.i] = true; covered[tk.content[qi + 1].i] = true; fuzzyOnly = false;
          if (p.f.title.set[joined] || p.f.simple.set[joined]) { score += 10; titleHits += 2; tier = Math.min(tier, 2); why.unshift({ k: 'title', v: 'Course name' }); }
          else if (p.f.tools.set[joined]) { score += 7; tier = Math.min(tier, 3); why.push({ k: 'tool', v: c.tools[findToolIndex(c.tools, joined)] }); }
          else { score += 4; tier = Math.min(tier, 4); }
        });
        /* the English phrase behind a fired concept appears in the course name ("वीडियो एडिटिंग" → "Video Editing") */
        enTerms.forEach(function (term) {
          if (term.indexOf(' ') > 0 && (' ' + p.titleFold + ' ').indexOf(' ' + term + ' ') >= 0) { score += 8; tier = Math.min(tier, 2); fuzzyOnly = false; }
        });
        /* phrase bonuses */
        if (tk.content.length >= 1) {
          var inTitle = function (ph) { return ph && (' ' + p.titleFold + ' ').indexOf(' ' + ph + ' ') >= 0; };
          if (p.titleFold === fullPhrase || p.titleContent === phrase || p.simpleFold === fullPhrase) { score += 25; tier = 0; fuzzyOnly = false; }
          else if (tk.content.length >= 2 && (inTitle(fullPhrase) || inTitle(phrase))) { score += 12 + (p.titleFold.indexOf(inTitle(fullPhrase) ? fullPhrase : phrase) === 0 ? 4 : 0); tier = Math.min(tier, 1); fuzzyOnly = false; }
          else if (titleHits && titleHits >= tk.content.length) { score += 6; tier = Math.min(tier, 2); }
          else if (tk.content.length >= 2 && (' ' + p.topicsFold + ' ').indexOf(' ' + phrase + ' ') >= 0) { score += 4; }
          else if (tk.content.length >= 2 && (' ' + p.toolsFold + ' ').indexOf(' ' + phrase + ' ') >= 0) { score += 6; tier = Math.min(tier, 3); }
        }
        /* concept (synonym) contributions */
        fired.forEach(function (f) {
          var e = f.en.e;
          if (e.hint || e.sort) return;
          var es = entryScore(f.en, p);
          if (es.score > 0) {
            score += es.score; conceptScore += es.score;
            if (es.qualifies) {
              fuzzyOnly = false;
              Object.keys(f.covered).forEach(function (i) { covered[i] = true; });
              var hasTool = es.why.some(function (w) { return w.k === 'tool' && !w.weak; });
              tier = Math.min(tier, hasTool ? 3 : 4);
            }
            es.why.forEach(function (w) { why.push(w); });
          }
        });
        if (score <= 0) return;
        if (pureIntent && conceptScore >= 5) tier = Math.min(tier, 2);
        if (c.kids && !kidsFired) score *= 0.6;
        var coveredCount = tk.content.filter(function (qt) { return covered[qt.i]; }).length;
        if (fuzzyOnly) tier = 6;
        scored.push({ p: p, score: score, tier: tier, why: why, coveredCount: coveredCount, covered: covered });
      });
      if (!scored.length) { out.exact = false; out.empty = true; return out; }
      var need = tk.content.length;
      var full = scored.filter(function (s) { return s.coveredCount === need; });
      var pool = full;
      if (!full.length) {
        var maxCov = Math.max.apply(null, scored.map(function (s) { return s.coveredCount; }));
        pool = scored.filter(function (s) { return s.coveredCount === maxCov; });
        out.exact = false; out.partial = true;
        var unc = {};
        pool.forEach(function (s) { tk.content.forEach(function (qt) { if (!s.covered[qt.i]) unc[tk.full[qt.i]] = true; }); });
        out.uncovered = Object.keys(unc);
      }
      pool.sort(function (a, b) { return (a.tier - b.tier) || (b.score - a.score) || (a.p.c.o - b.p.c.o); });
      out.results = pool.map(function (s, rank) {
        return { id: s.p.c.id, rank: rank, score: Math.round(s.score * 100) / 100, tier: s.tier, why: dedupeWhy(s.why), rec: s.p.c };
      });
      if (opts.limit) out.results = out.results.slice(0, opts.limit);
      return out;
    }

    var BUDGET_BEFORE = { under: 1, below: 1, upto: 1, up: 1, within: 1, less: 1, max: 1, maximum: 1, budget: 1, andar: 1, around: 1, about: 1, above: 1, over: 1, more: 1, upar: 1, zyada: 1 };
    var BUDGET_AFTER = { tak: 1, kam: 1, andar: 1, less: 1, max: 1, maximum: 1, budget: 1, rupees: 1, rs: 1, inr: 1, mein: 1, me: 1, ke: 1 };
    function parseBudget(full) {
      for (var i = 0; i < full.length; i++) {
        var m = /^(\d{3,6})(k)?$/.exec(full[i]);
        if (!m) continue;
        var n = parseInt(m[1], 10) * (m[2] ? 1000 : 1);
        if (n < 500 || n > 500000) continue;
        var positions = [i];
        var prev = full[i - 1], prev2 = full[i - 2], next = full[i + 1], next2 = full[i + 2];
        var before = prev && (BUDGET_BEFORE[prev] || prev === 'rs' || prev === 'inr');
        if (before) { positions.push(i - 1); if (prev2 && (BUDGET_BEFORE[prev2] || prev2 === 'than' || prev2 === 'up')) positions.push(i - 2); }
        var after = next && BUDGET_AFTER[next];
        if (after) { positions.push(i + 1); if (next2 && (BUDGET_AFTER[next2] || next2 === 'kam' || next2 === 'andar')) positions.push(i + 2); }
        if (!before && !after && !(prev && /^(rs|inr)$/.test(prev))) { if (prev === 'rs' || prev === 'inr') positions.push(i - 1); else continue; }
        var above = prev && /^(above|over|more|upar|zyada)$/.test(prev) || (prev2 && /^(more|above)$/.test(prev2));
        return { hint: above ? { min: n } : { max: n }, positions: positions };
      }
      return null;
    }
    function findToolIndex(tools, folded) {
      for (var i = 0; i < tools.length; i++) { var toks = splitWords(normalise(tools[i])).map(fold); if (toks.indexOf(folded) >= 0) return i; }
      return 0;
    }
    function findSource(list, folded) {
      for (var i = 0; i < (list || []).length; i++) { var toks = splitWords(normalise(list[i])).map(fold); if (toks.indexOf(folded) >= 0) return list[i]; }
      return (list && list[0]) || '';
    }
    function dedupeWhy(why) {
      var seen = {}, out = [];
      why.forEach(function (w) { var key = w.k + ':' + w.v; if (seen[key]) return; seen[key] = true; out.push(w); });
      out.sort(function (a, b) { return (a.weak ? 1 : 0) - (b.weak ? 1 : 0); });
      return out.slice(0, 3);
    }

    /* short student-facing line: "Matches: course name · tool Canva · goal Start freelancing" */
    function explain(result) {
      if (!result || !result.why || !result.why.length) return '';
      var parts = result.why.map(function (w) {
        switch (w.k) {
          case 'title': return w.v;
          case 'tool': return 'uses ' + w.v;
          case 'topic': return 'covers ' + w.v;
          case 'build': return 'you build ' + w.v;
          case 'interest': return 'interest: ' + w.v;
          case 'goal': return 'goal: ' + w.v;
          case 'audience': return 'for ' + w.v;
          case 'level': return w.v;
          case 'coding': return w.v;
          case 'kids': return w.v;
          case 'device': return w.v;
          case 'duration': return 'duration ' + w.v;
          case 'mode': return w.v;
          default: return w.v;
        }
      });
      return 'Matches: ' + parts.join(' · ');
    }

    /* ---------- filters ---------- */
    var LEGACY_LEVELS = { beginner: ['complete_beginner'], intermediate: ['basic_knowledge', 'intermediate'], advanced: ['experienced', 'intermediate'] };
    var LEGACY_MODES = { online: 'online-live', 'online live': 'online-live', offline: 'classroom', classroom: 'classroom', hybrid: 'hybrid' };
    var LEGACY_DURATIONS = { '1-2': ['u1', 'm1_3'], '2': ['u1', 'm1_3'], '3-6': ['m3_6'], '3': ['m3_6'], '6-12': ['m6p'], '6': ['m6p'] };
    var bands = index.bands || [];
    var durationBands = index.durationBands || [];

    function normaliseProgramLevel(level) {
      var s = String(level || '').trim().toLowerCase();
      if (!s) return '';
      if (s.indexOf('career') >= 0) return 'Career Program';
      if (s.indexOf('cert') >= 0) return 'Certification Course';
      if (s.indexOf('pro') >= 0) return 'Professional Program';
      return level;
    }
    function arr(v) { return v == null ? [] : Array.isArray(v) ? v.filter(Boolean) : [v]; }

    /* accepts the legacy catalogue override state as well as the canonical filter object */
    function normaliseFilters(state) {
      state = state || {};
      var f = {
        academies: arr(state.academies),
        programLevels: arr(state.programLevels).map(normaliseProgramLevel),
        experience: [],
        modes: [],
        durations: [],
        budgets: arr(state.budgets),
        budgetMax: typeof state.budgetMax === 'number' && state.budgetMax > 0 ? state.budgetMax : null,
        budgetMin: typeof state.budgetMin === 'number' && state.budgetMin > 0 ? state.budgetMin : null,
        goals: arr(state.goals),
        interests: arr(state.interests),
        devices: arr(state.devices),
        coding: arr(state.coding),
        tools: arr(state.tools).map(function (t) { return normalise(t); }),
        placement: !!state.placement,
        demo: !!state.demo
      };
      arr(state.experience).concat(arr(state.levels)).forEach(function (v) {
        var key = String(v).toLowerCase();
        if (LEGACY_LEVELS[key]) LEGACY_LEVELS[key].forEach(function (x) { if (f.experience.indexOf(x) < 0) f.experience.push(x); });
        else if (f.experience.indexOf(v) < 0) f.experience.push(v);
      });
      arr(state.modes).forEach(function (v) { var m = LEGACY_MODES[String(v).toLowerCase()] || v; if (f.modes.indexOf(m) < 0) f.modes.push(m); });
      arr(state.durations).forEach(function (v) { (LEGACY_DURATIONS[v] || [v]).forEach(function (x) { if (f.durations.indexOf(x) < 0) f.durations.push(x); }); });
      if (typeof state.maxPrice === 'number' && state.maxPrice > 0 && state.maxPrice < 85000) f.budgetMax = f.budgetMax == null ? state.maxPrice : Math.min(f.budgetMax, state.maxPrice);
      return f;
    }

    function inBand(fee, band) {
      if (fee == null) return false;
      if (band.min != null && fee < band.min) return false;
      if (band.max != null && fee > band.max) return false;
      return true;
    }
    function inDurationBand(w, band) {
      if (w == null) return false;
      if (band.minW != null && w <= band.minW) return false;
      if (band.maxW != null && w > band.maxW) return false;
      return true;
    }
    function deviceClass(c) {
      if (c.mob === 1 && c.mobE === 'V') return 'smartphone';
      if (!c.dev || c.dev === 'unknown') return 'unknown';
      return c.dev;
    }

    function matches(c, f) {
      if (f.academies.length && f.academies.indexOf(c.a) < 0) return false;
      if (f.programLevels.length && f.programLevels.indexOf(normaliseProgramLevel(c.pl)) < 0) return false;
      if (f.experience.length && f.experience.indexOf(c.bs) < 0) return false;
      if (f.modes.length && !f.modes.some(function (m) { return (c.modes || []).indexOf(m) >= 0; })) return false;
      if (f.durations.length && !f.durations.some(function (id) { var b = null; for (var i = 0; i < durationBands.length; i++) if (durationBands[i].id === id) b = durationBands[i]; return b ? inDurationBand(c.w, b) : false; })) return false;
      if (f.budgets.length && !f.budgets.some(function (id) { var b = null; for (var i = 0; i < bands.length; i++) if (bands[i].id === id) b = bands[i]; return b ? inBand(c.fee, b) : false; })) return false;
      if (f.budgetMax != null && !(c.fee != null && c.fee <= f.budgetMax)) return false;
      if (f.budgetMin != null && !(c.fee != null && c.fee >= f.budgetMin)) return false;
      if (f.goals.length && !f.goals.some(function (g) { return (c.g1 || []).indexOf(g) >= 0 || (c.g2 || []).indexOf(g) >= 0; })) return false;
      if (f.interests.length && !f.interests.some(function (g) { return (c.int || []).indexOf(g) >= 0; })) return false;
      if (f.devices.length && f.devices.indexOf(deviceClass(c)) < 0) return false;
      if (f.coding.length && f.coding.indexOf(c.cr) < 0) return false;
      if (f.tools.length) {
        var tl = (c.tools || []).map(function (t) { return normalise(t); });
        if (!f.tools.some(function (t) { return tl.indexOf(t) >= 0; })) return false;
      }
      if (f.placement && !c.ps) return false;
      if (f.demo && !c.demo) return false;
      return true;
    }

    function filter(state, pool) {
      var f = state && state.__canonical ? state : normaliseFilters(state);
      return (pool || records).filter(function (c) { return matches(c, f); });
    }
    function activeGroups(f) {
      var g = [];
      if (f.academies.length) g.push('academies');
      if (f.programLevels.length) g.push('programLevels');
      if (f.experience.length) g.push('experience');
      if (f.modes.length) g.push('modes');
      if (f.durations.length) g.push('durations');
      if (f.budgets.length || f.budgetMax != null || f.budgetMin != null) g.push('budget');
      if (f.goals.length) g.push('goals');
      if (f.interests.length) g.push('interests');
      if (f.devices.length) g.push('devices');
      if (f.coding.length) g.push('coding');
      if (f.tools.length) g.push('tools');
      if (f.placement) g.push('placement');
      if (f.demo) g.push('demo');
      return g;
    }
    var GROUP_LABELS = { academies: 'academy', programLevels: 'programme type', experience: 'experience level', modes: 'learning mode', durations: 'duration', budget: 'budget', goals: 'career goal', interests: 'interest area', devices: 'device', coding: 'coding requirement', tools: 'tools', placement: 'placement assistance', demo: 'free demo' };
    function without(f, group) {
      var g = {}; Object.keys(f).forEach(function (k) { g[k] = Array.isArray(f[k]) ? f[k].slice() : f[k]; });
      if (group === 'budget') { g.budgets = []; g.budgetMax = null; g.budgetMin = null; }
      else if (group === 'placement' || group === 'demo') g[group] = false;
      else g[group] = [];
      g.__canonical = true;
      return g;
    }

    /* zero-result recovery: every option names exactly what it relaxes and how many courses that gives */
    function recovery(query, state) {
      var f = normaliseFilters(state); f.__canonical = true;
      var groups = activeGroups(f);
      var searchRes = query && String(query).trim() ? search(query) : null;
      var searchIds = searchRes && !searchRes.empty ? searchRes.results.map(function (r) { return r.id; }) : null;
      var options = [];
      function countWith(filters, ids) {
        var pool = filter(filters);
        if (ids) { var set = {}; ids.forEach(function (i) { set[i] = true; }); pool = pool.filter(function (c) { return set[c.id]; }); }
        return pool.length;
      }
      groups.forEach(function (g) {
        var n = countWith(without(f, g), searchIds);
        if (n > 0) options.push({ action: 'remove-filter', group: g, label: 'Remove the ' + GROUP_LABELS[g] + ' filter', count: n });
      });
      if (groups.length > 1) {
        var nAll = countWith(normaliseFilters({}), searchIds);
        if (nAll > 0) options.push({ action: 'clear-filters', label: searchIds ? 'Keep the search, clear all filters' : 'Clear all filters', count: nAll });
      }
      if (searchIds && groups.length) {
        var nSearch = countWith(f, null);
        if (nSearch > 0) options.push({ action: 'clear-search', label: 'Clear the search, keep the filters', count: nSearch });
      }
      if (searchRes && searchRes.empty && groups.length) {
        var nF = countWith(f, null);
        if (nF > 0) options.push({ action: 'clear-search', label: 'Clear the search, keep the filters', count: nF });
      }
      options.sort(function (a, b) { return a.count - b.count; });
      return { options: options, searchEmpty: !!(searchRes && searchRes.empty), suggestions: suggestionsFor(query) };
    }
    var DEFAULT_SUGGESTIONS = ['digital marketing', 'graphic design', 'video editing', 'AI', 'Excel', 'without coding', 'work from home', 'after 12th', 'kids coding', 'spoken English'];
    function suggestionsFor(query) {
      var tk = tokenise(query || '');
      var out = [];
      if (tk.content.length) {
        var best = null;
        tk.content.forEach(function (qt) {
          entries.forEach(function (en) {
            en.terms.forEach(function (term) {
              if (term.length !== 1 || en.e.hint || en.e.sort) return;
              var lim = Math.max(1, fuzzyLimit(term[0]));
              if (term[0].length >= 4 && Math.abs(term[0].length - qt.t.length) <= lim && distance(qt.t, term[0], lim) <= lim) {
                var d = distance(qt.t, term[0], lim);
                if (!best || d < best.d) best = { d: d, term: (en.e.terms || [])[0] };
              }
            });
          });
        });
        if (best && best.term) out.push(best.term);
      }
      DEFAULT_SUGGESTIONS.forEach(function (s) { if (out.length < 8 && out.indexOf(s) < 0) out.push(s); });
      return out;
    }

    /* ---------- autocomplete ---------- */
    function prefixHit(label, qtoks) {
      var ltoks = splitWords(normalise(label)).map(fold);
      return qtoks.every(function (q) { return ltoks.some(function (l) { return l.indexOf(q) === 0 || (q.length >= 5 && fuzzyLimit(q) && distance(q, l, fuzzyLimit(q)) <= fuzzyLimit(q)); }); });
    }
    function suggest(query, opts) {
      opts = opts || {};
      var tk = tokenise(query || '');
      var q = tk.content.map(function (x) { return x.t; });
      var groups = { courses: [], skills: [], tools: [], goals: [], academies: [] };
      if (!q.length) return groups;
      var res = search(query, { limit: opts.courses || 5 });
      groups.courses = res.results.map(function (r) { return { id: r.id, n: r.rec.n, a: r.rec.a, academy: academies[r.rec.a] ? academies[r.rec.a].n : r.rec.a, why: explain(r), partial: res.partial }; });
      var seen = {};
      Object.keys(labels.interests || {}).forEach(function (id) {
        var l = labels.interests[id];
        if (groups.skills.length < (opts.skills || 4) && (prefixHit(l.en, q) || prefixHit(l.hi, q))) { groups.skills.push({ id: id, label: l.en, hi: l.hi, apply: { interests: [id] } }); seen[l.en.toLowerCase()] = true; }
      });
      entries.forEach(function (en) {
        var e = en.e;
        if (e.hint || e.sort || groups.skills.length >= (opts.skills || 4)) return;
        var term = (e.terms || []).find(function (t) { return prefixHit(t, q); });
        if (term && !seen[e.label.toLowerCase()] && e.id !== 'kids') { groups.skills.push({ id: e.id, label: e.label, term: term, apply: { search: term } }); seen[e.label.toLowerCase()] = true; }
      });
      (index.tools || []).forEach(function (t) {
        if (groups.tools.length < (opts.tools || 5) && t[1] >= 1 && prefixHit(t[0], q)) groups.tools.push({ name: t[0], count: t[1], apply: { tools: [t[0]] } });
      });
      Object.keys(labels.goals || {}).forEach(function (id) {
        var l = labels.goals[id];
        if (groups.goals.length < (opts.goals || 3) && (prefixHit(l.en, q) || prefixHit(l.hi, q))) groups.goals.push({ id: id, label: l.en, hi: l.hi, apply: { goals: [id] } });
      });
      Object.keys(academies).forEach(function (id) {
        var a = academies[id];
        if (groups.academies.length < (opts.academies || 3) && prefixHit(a.n, q)) groups.academies.push({ id: id, label: a.n, path: a.p, apply: { academies: [id] } });
      });
      return groups;
    }

    /* counts for filter options given the other active filters (OR within a group, AND between groups) */
    function optionCounts(group, values, state, pool) {
      var f = normaliseFilters(state);
      var g = without(f, group === 'budgets' ? 'budget' : group);
      var base = filter(g, pool);
      var out = {};
      values.forEach(function (v) {
        var one = without(g, 'none');
        if (group === 'budgets') one.budgets = [v];
        else if (group === 'placement' || group === 'demo') one[group] = true;
        else if (group === 'tools') one.tools = [normalise(v)];
        else one[group] = [v];
        out[v] = filter(one, base).length;
      });
      return out;
    }

    function facetValues() {
      return {
        goals: Object.keys(labels.goals || {}),
        interests: Object.keys(labels.interests || {}),
        budgets: bands.map(function (b) { return b.id; }),
        durations: durationBands.map(function (b) { return b.id; }),
        experience: ['complete_beginner', 'basic_knowledge', 'intermediate', 'experienced'],
        modes: ['online-live', 'classroom', 'hybrid'],
        devices: ['smartphone', 'basic_computer', 'standard_computer', 'performance_computer', 'workstation', 'unknown'],
        coding: ['none', 'optional', 'light', 'core'],
        tools: (index.tools || []).filter(function (t) { return t[1] >= 3; }).map(function (t) { return t[0]; }),
        academies: Object.keys(academies),
        programLevels: ['Career Program', 'Professional Program', 'Certification Course']
      };
    }

    return {
      VERSION: VERSION,
      index: index,
      records: records,
      byId: function (id) { return byId[id] || null; },
      tokenise: tokenise,
      search: search,
      suggest: suggest,
      explain: explain,
      filter: filter,
      normaliseFilters: normaliseFilters,
      activeGroups: function (state) { return activeGroups(normaliseFilters(state)); },
      recovery: recovery,
      suggestionsFor: suggestionsFor,
      optionCounts: optionCounts,
      facetValues: facetValues,
      deviceClass: deviceClass,
      labels: labels,
      bands: bands,
      durationBands: durationBands,
      groupLabels: GROUP_LABELS
    };
  }

  return { VERSION: VERSION, create: create, normalise: normalise, fold: fold, stem: stem, distance: distance, tokenQuality: tokenQuality };
});
