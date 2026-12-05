/* 马原刷题 · 轻量版
 * 纯原生 JS，无依赖。题库由 assets/questions.js 提供（window.QUESTION_BANK）。
 */
(function () {
  "use strict";

  const BANK = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];
  const LETTERS = ["A", "B", "C", "D", "E", "F"];
  const STORAGE_KEY = "mayuan-lite-wrong-v1";
  const ALL_IDS = new Set(BANK.map((q) => q.id));

  const SRC_LABEL = {
    main: "主库",
    "exam-bank": "机库 · 考核题库",
    "exam-real": "机库 · 历年真题",
    "exam-scan": "机库 · 扫描版",
    "exam-shared": "机库 · 共享题",
  };

  const CAT_NAME = {
    main: "主库",
    "exam-bank": "考核题库",
    "exam-real": "历年真题",
    "exam-scan": "扫描版",
    "exam-shared": "共享题",
  };

  const TYPE_LABEL = {
    single: "单选题",
    multi: "多选题",
    judge: "判断题",
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    sourceFilter: $("sourceFilter"),
    typeFilter: $("typeFilter"),
    wrongFilter: $("wrongFilter"),
    wrongCount: $("wrongCount"),
    sessionAnswered: $("sessionAnswered"),
    sessionCorrect: $("sessionCorrect"),
    quizCard: $("quizCard"),
    srcTag: $("srcTag"),
    typeTag: $("typeTag"),
    chapterLabel: $("chapterLabel"),
    progressBar: $("progressBar"),
    stem: $("stem"),
    options: $("options"),
    starBtn: $("starBtn"),
    starIcon: document.querySelector("#starBtn .star"),
    starLabel: $("starLabel"),
    submitBtn: $("submitBtn"),
    feedback: $("feedback"),
    verdict: $("verdict"),
    answerLine: $("answerLine"),
    explanation: $("explanation"),
    quoteBlock: $("quoteBlock"),
    pageLabel: $("pageLabel"),
    quote: $("quote"),
    empty: $("empty"),
    emptyTitle: $("emptyTitle"),
    emptyText: $("emptyText"),
    emptyAction: $("emptyAction"),
    pager: $("pager"),
    prevBtn: $("prevBtn"),
    nextBtn: $("nextBtn"),
    position: $("position"),
    toast: $("toast"),
  };

  const state = {
    source: "all",
    type: "all",
    wrongOnly: false,
    wrong: new Set(),
    list: [],
    index: 0,
    selected: new Set(),
    answers: new Map(),
  };

  let emptyActionHandler = null;
  let toastTimer = null;
  let selectKeyNav = false;

  /* ---------- 错题本存储 ---------- */

  function loadWrong() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      return new Set(
        parsed.filter((id) => typeof id === "string" && ALL_IDS.has(id))
      );
    } catch (err) {
      return new Set();
    }
  }

  function saveWrong() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(state.wrong)));
    } catch (err) {
      /* 隐私模式下写入失败也不影响本次刷题 */
    }
  }

  /* ---------- 筛选与列表 ---------- */

  function matchesSource(q) {
    if (state.source === "all") return true;
    if (state.source === "exam") return q.src.indexOf("exam-") === 0;
    return q.src === state.source;
  }

  function matchesType(q) {
    return state.type === "all" || q.type === state.type;
  }

  function rebuild() {
    state.list = BANK.filter(
      (q) =>
        matchesSource(q) &&
        matchesType(q) &&
        (!state.wrongOnly || state.wrong.has(q.id))
    );
    state.index = 0;
    state.selected = new Set();
    state.answers = new Map();
  }

  function current() {
    return state.list[state.index] || null;
  }

  function syncSelects() {
    els.sourceFilter.value = state.source;
    els.typeFilter.value = state.type;
  }

  /* ---------- 渲染 ---------- */

  function render() {
    els.wrongCount.textContent = String(state.wrong.size);
    els.wrongFilter.setAttribute("aria-pressed", String(state.wrongOnly));
    updateSession();

    if (!BANK.length) {
      showEmpty();
      return;
    }

    if (!state.list.length) {
      showEmpty();
      return;
    }

    els.quizCard.hidden = false;
    els.pager.hidden = false;
    els.empty.hidden = true;

    if (state.index < 0) state.index = 0;
    if (state.index >= state.list.length) state.index = state.list.length - 1;

    const q = state.list[state.index];
    const record = state.answers.get(q.id);
    state.selected = record ? new Set(record.selected) : new Set();
    renderQuestion(q, record);
    updatePager();
  }

  function renderQuestion(q, record) {
    els.srcTag.textContent = SRC_LABEL[q.src] || q.src;
    els.typeTag.textContent = TYPE_LABEL[q.type] || q.type;

    let chapter = q.chapter || "";
    if (q.section && q.section !== CAT_NAME[q.src]) {
      chapter += (chapter ? " · " : "") + q.section;
    }
    els.chapterLabel.textContent = chapter;

    els.stem.textContent = q.stem;
    renderOptions(q, record);
    updateStar(q);

    if (record) {
      showFeedback(q, record);
    } else {
      els.feedback.hidden = true;
    }

    updateSubmit(q, record);
    els.progressBar.style.width =
      ((state.index + 1) / state.list.length) * 100 + "%";
  }

  function renderOptions(q, record) {
    const chosen = state.selected;
    const correct = record ? new Set(q.answer) : null;
    const fragment = document.createDocumentFragment();

    els.options.replaceChildren();

    q.options.forEach((text, i) => {
      const isChosen = chosen.has(i);
      const isCorrect = correct ? correct.has(i) : false;
      const isWrong = record ? isChosen && !isCorrect : false;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option";
      btn.dataset.index = String(i);
      btn.setAttribute("aria-pressed", isChosen ? "true" : "false");

      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = LETTERS[i] || String(i + 1);

      const label = document.createElement("span");
      label.className = "label";
      label.textContent = text;

      const mark = document.createElement("span");
      mark.className = "mark";
      mark.setAttribute("aria-hidden", "true");

      if (record) {
        btn.disabled = true;
        if (isCorrect) {
          btn.classList.add("is-correct");
          mark.textContent = "✓";
        } else if (isChosen) {
          btn.classList.add("is-wrong");
          mark.textContent = "✕";
        } else {
          btn.classList.add("is-dim");
        }
      } else if (isChosen) {
        btn.classList.add("selected");
      }

      btn.append(badge, label, mark);
      fragment.append(btn);
    });

    els.options.append(fragment);
  }

  function updateSubmit(q, record) {
    if (record) {
      const isLast = state.index >= state.list.length - 1;
      els.submitBtn.disabled = isLast;
      els.submitBtn.textContent = isLast ? "已到最后一题" : "下一题";
      return;
    }

    els.submitBtn.disabled = false;
    const n = state.selected.size;
    els.submitBtn.textContent =
      q.type === "multi" && n > 0 ? `提交答案（已选 ${n} 项）` : "提交答案";
  }

  function updateStar(q) {
    const has = state.wrong.has(q.id);
    els.starBtn.setAttribute("aria-pressed", String(has));
    els.starBtn.setAttribute(
      "aria-label",
      has ? "将本题移出错题本" : "将本题加入错题本"
    );
    els.starIcon.textContent = has ? "★" : "☆";
    els.starLabel.textContent = has ? "移出错题本" : "加入错题本";
  }

  function formatIndices(q, indices) {
    const sorted = indices.slice().sort((a, b) => a - b);
    if (q.type === "judge") {
      return sorted
        .map((i) => q.options[i])
        .filter(Boolean)
        .join("、");
    }
    return sorted.map((i) => LETTERS[i] || String(i + 1)).join("、");
  }

  function showFeedback(q, record) {
    els.verdict.textContent = record.correct ? "回答正确" : "回答错误";
    els.verdict.className = "verdict " + (record.correct ? "correct" : "wrong");

    const answer = `正确答案：${formatIndices(q, q.answer)}`;
    els.answerLine.textContent = record.correct
      ? answer
      : `你的选择：${formatIndices(q, record.selected)} · ${answer}`;

    els.explanation.textContent = q.explanation || "暂无解析。";

    if (q.quote) {
      els.quoteBlock.hidden = false;
      els.quote.textContent = q.quote;
      els.pageLabel.textContent = q.page ? `第 ${q.page} 页` : "";
    } else {
      els.quoteBlock.hidden = true;
    }

    els.feedback.hidden = false;
  }

  function updatePager() {
    const n = state.list.length;
    els.position.textContent = n
      ? `第 ${state.index + 1} / ${n} 题`
      : "";
    els.prevBtn.disabled = state.index <= 0;
    els.nextBtn.disabled = state.index >= n - 1;
  }

  function updateSession() {
    let answered = 0;
    let correct = 0;
    state.answers.forEach((record) => {
      answered += 1;
      if (record.correct) correct += 1;
    });
    els.sessionAnswered.textContent = String(answered);
    els.sessionCorrect.textContent = String(correct);
  }

  function showEmpty() {
    els.quizCard.hidden = true;
    els.pager.hidden = true;
    els.empty.hidden = false;

    let title;
    let text;
    let label;
    let handler;

    if (!BANK.length) {
      title = "题库没有加载";
      text = "请确认 assets/questions.js 是否存在，或刷新页面重试。";
      label = "刷新页面";
      handler = () => window.location.reload();
    } else if (state.wrongOnly && state.wrong.size === 0) {
      title = "错题本还是空的";
      text = "做题时点「加入错题本」，或按 M 键，就能把题目收进来集中复习。";
      label = "退出错题本";
      handler = () => {
        state.wrongOnly = false;
        rebuild();
        render();
      };
    } else if (state.wrongOnly) {
      title = "当前筛选下没有错题";
      text = `错题本里共有 ${state.wrong.size} 道题，但都不属于当前的来源 / 题型筛选。`;
      label = "清除筛选，查看全部错题";
      handler = () => {
        state.source = "all";
        state.type = "all";
        syncSelects();
        rebuild();
        render();
      };
    } else {
      title = "没有符合条件的题目";
      text = "换一个来源或题型试试。";
      label = "重置筛选";
      handler = () => {
        state.source = "all";
        state.type = "all";
        state.wrongOnly = false;
        syncSelects();
        rebuild();
        render();
      };
    }

    els.emptyTitle.textContent = title;
    els.emptyText.textContent = text;
    els.emptyAction.textContent = label;
    emptyActionHandler = handler;
  }

  /* ---------- 作答 ---------- */

  function selectOption(index) {
    const q = current();
    if (!q || state.answers.has(q.id)) return;
    if (index < 0 || index >= q.options.length) return;

    if (q.type === "multi") {
      if (state.selected.has(index)) {
        state.selected.delete(index);
      } else {
        state.selected.add(index);
      }
    } else {
      state.selected = new Set([index]);
    }

    const buttons = els.options.children;
    for (let i = 0; i < buttons.length; i += 1) {
      const on = state.selected.has(i);
      buttons[i].classList.toggle("selected", on);
      buttons[i].setAttribute("aria-pressed", String(on));
    }

    updateSubmit(q, state.answers.get(q.id));
  }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    const set = new Set(a);
    return b.every((x) => set.has(x));
  }

  function submitAnswer() {
    const q = current();
    if (!q || state.answers.has(q.id)) return;

    if (!state.selected.size) {
      toast("先选择一个答案");
      return;
    }

    const selected = Array.from(state.selected).sort((a, b) => a - b);
    state.answers.set(q.id, {
      selected: selected,
      correct: sameSet(selected, q.answer),
    });

    render();
    requestAnimationFrame(scrollFeedbackIntoView);
  }

  function scrollFeedbackIntoView() {
    const rect = els.feedback.getBoundingClientRect();
    if (rect.top > window.innerHeight - 120) {
      els.feedback.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  /* ---------- 错题本 ---------- */

  function toggleWrong() {
    const q = current();
    if (!q) return;

    const had = state.wrong.has(q.id);
    if (had) {
      state.wrong.delete(q.id);
    } else {
      state.wrong.add(q.id);
    }
    saveWrong();
    els.wrongCount.textContent = String(state.wrong.size);
    toast(had ? "已移出错题本" : "已加入错题本");

    if (state.wrongOnly && had) {
      const oldIndex = state.index;
      state.list = state.list.filter((item) => state.wrong.has(item.id));
      if (!state.list.length) {
        render();
        return;
      }
      state.index = Math.min(oldIndex, state.list.length - 1);
      render();
      return;
    }

    updateStar(q);
  }

  /* ---------- 导航 ---------- */

  function navigate(delta) {
    if (!state.list.length) return;
    const next = state.index + delta;
    if (next < 0 || next >= state.list.length) return;
    state.index = next;
    state.selected = new Set();
    render();
    scrollPageTop();
  }

  function primaryAction() {
    const q = current();
    if (!q) return;
    if (state.answers.has(q.id)) {
      if (state.index >= state.list.length - 1) {
        toast("已经是最后一题了");
        return;
      }
      navigate(1);
    } else {
      submitAnswer();
    }
  }

  function scrollPageTop() {
    if (window.scrollY > 8) {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }
  }

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  /* ---------- 筛选交互 ---------- */

  function applyFilters() {
    const source = els.sourceFilter.value;
    const type = els.typeFilter.value;
    if (source === state.source && type === state.type) return;
    state.source = source;
    state.type = type;
    rebuild();
    render();
    scrollPageTop();
  }

  function trackSelect(select) {
    select.addEventListener("keydown", (e) => {
      if (
        [
          "ArrowUp",
          "ArrowDown",
          "Home",
          "End",
          "PageUp",
          "PageDown",
        ].indexOf(e.key) !== -1
      ) {
        selectKeyNav = true;
      }
    });

    select.addEventListener("change", (e) => {
      applyFilters();
      /* 鼠标/触屏改完筛选后移走焦点，键盘快捷键可直接使用；
         键盘方向键选择时保留焦点，方便继续调整。 */
      if (!selectKeyNav) e.target.blur();
      selectKeyNav = false;
    });
  }

  /* ---------- 提示 ---------- */

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("show");
    }, 1600);
  }

  /* ---------- 事件绑定 ---------- */

  function bindEvents() {
    trackSelect(els.sourceFilter);
    trackSelect(els.typeFilter);

    els.wrongFilter.addEventListener("click", () => {
      state.wrongOnly = !state.wrongOnly;
      rebuild();
      render();
      els.wrongFilter.blur();
      scrollPageTop();
    });

    els.options.addEventListener("click", (e) => {
      const btn = e.target.closest("button.option");
      if (!btn || btn.disabled) return;
      selectOption(Number(btn.dataset.index));
      btn.blur();
    });

    els.starBtn.addEventListener("click", () => {
      toggleWrong();
      els.starBtn.blur();
    });

    els.submitBtn.addEventListener("click", () => {
      primaryAction();
      els.submitBtn.blur();
    });

    els.prevBtn.addEventListener("click", () => {
      navigate(-1);
      els.prevBtn.blur();
    });

    els.nextBtn.addEventListener("click", () => {
      navigate(1);
      els.nextBtn.blur();
    });

    els.emptyAction.addEventListener("click", () => {
      if (emptyActionHandler) emptyActionHandler();
      els.emptyAction.blur();
    });

    document.addEventListener("keydown", handleKeydown);
  }

  function isControlTarget(target) {
    return (
      target instanceof Element &&
      !!target.closest("select, input, textarea, [contenteditable='true']")
    );
  }

  function handleKeydown(e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isControlTarget(e.target)) return;

    const key = e.key;
    const onControl =
      e.target instanceof Element && !!e.target.closest("button, a");

    /* Enter / 空格交给聚焦的按钮或链接自己处理 */
    if (key === "Enter" || key === " ") {
      if (onControl) return;
      if (key === "Enter") {
        e.preventDefault();
        primaryAction();
      }
      return;
    }

    if (key === "ArrowLeft") {
      e.preventDefault();
      navigate(-1);
      return;
    }

    if (key === "ArrowRight") {
      e.preventDefault();
      navigate(1);
      return;
    }

    if (key === "m" || key === "M") {
      e.preventDefault();
      toggleWrong();
      return;
    }

    let index = -1;
    if (/^[a-fA-F]$/.test(key)) {
      index = key.toUpperCase().charCodeAt(0) - 65;
    } else if (/^[1-6]$/.test(key)) {
      index = Number(key) - 1;
    }

    if (index >= 0) {
      const q = current();
      if (q && index < q.options.length) {
        e.preventDefault();
        selectOption(index);
      }
    }
  }

  /* ---------- 启动 ---------- */

  function init() {
    state.wrong = loadWrong();
    syncSelects();
    bindEvents();
    rebuild();
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
