(() => {
  "use strict";

  const STORAGE_KEY = "done_app_state_v1";

  const XP_VALUES = {
    standard: { label: "Steady", xp: 15 },
    focus: { label: "Focus", xp: 25 },
    peak: { label: "Peak", xp: 40 },
  };

  const RANKS = [
    { level: 1, name: "Settler", min: 0, max: 100 },
    { level: 2, name: "Focused", min: 100, max: 250 },
    { level: 3, name: "Consistent", min: 250, max: 450 },
    { level: 4, name: "Composed", min: 450, max: 700 },
    { level: 5, name: "Relentless", min: 700, max: 1050 },
    { level: 6, name: "Master", min: 1050, max: 1500 },
    { level: 7, name: "Grandmaster", min: 1500, max: Infinity },
  ];

  const DEFAULT_CATEGORIES = [
    { id: "productivity", name: "Productivity", color: "#2d6a4f" },
    { id: "health", name: "Health", color: "#4f8a5b" },
    { id: "learning", name: "Learning", color: "#3d6b99" },
    { id: "fitness", name: "Fitness", color: "#c46c44" },
    { id: "personal", name: "Personal", color: "#b7832f" },
    { id: "finance", name: "Finance", color: "#6c7a4e" },
  ];

  const SWATCH_COLORS = [
    "#2d6a4f",
    "#3d6b99",
    "#7c6294",
    "#c46c44",
    "#b7832f",
    "#47807f",
    "#a85566",
  ];

  function todayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function yesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function createInitialState() {
    const now = Date.now();
    return {
      tasks: [
        {
          id: makeId(),
          title: "Plan top 3 priorities for the day",
          categoryId: "productivity",
          priority: "focus",
          completed: false,
          createdAt: now - 4000,
          completedAt: null,
        },
        {
          id: makeId(),
          title: "Drink 2L of water and stretch for 5 minutes",
          categoryId: "health",
          priority: "standard",
          completed: false,
          createdAt: now - 3000,
          completedAt: null,
        },
        {
          id: makeId(),
          title: "Read 15 pages without checking notifications",
          categoryId: "learning",
          priority: "focus",
          completed: false,
          createdAt: now - 2000,
          completedAt: null,
        },
        {
          id: makeId(),
          title: "Take a calm 10-minute morning walk",
          categoryId: "fitness",
          priority: "standard",
          completed: true,
          createdAt: now - 5000,
          completedAt: now - 1000,
        },
      ],
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
      activeFilter: "all",
      activeView: "liquid",
      groupByCategory: false,
      theme: "light",
      soundEnabled: true,
      dailyCounts: { [todayKey()]: 1 },
      streak: 1,
      lastStreakDate: todayKey(),
      personalBest: 1,
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== "object") return createInitialState();

    const categories = Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories.filter((c) => c && typeof c.id === "string" && typeof c.name === "string" && c.name.trim())
      : DEFAULT_CATEGORIES.map((c) => ({ ...c }));

    const validCatIds = new Set(categories.map((c) => c.id));
    const fallbackCat = categories[0].id;

    // Never allow empty-titled tasks to exist in state
    const tasks = Array.isArray(raw.tasks)
      ? raw.tasks
          .filter((t) => t && typeof t.title === "string" && t.title.trim().length > 0)
          .map((t) => ({
            id: typeof t.id === "string" ? t.id : makeId(),
            title: t.title.trim(),
            categoryId: validCatIds.has(t.categoryId) ? t.categoryId : fallbackCat,
            priority: XP_VALUES[t.priority] ? t.priority : "focus",
            completed: Boolean(t.completed),
            createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
            completedAt: t.completed ? (typeof t.completedAt === "number" ? t.completedAt : Date.now()) : null,
          }))
      : [];

    const activeFilter = raw.activeFilter === "all" || validCatIds.has(raw.activeFilter)
      ? raw.activeFilter
      : "all";

    return {
      tasks,
      categories,
      activeFilter,
      activeView: raw.activeView === "list" ? "list" : "liquid",
      groupByCategory: Boolean(raw.groupByCategory),
      theme: raw.theme === "dark" ? "dark" : "light",
      soundEnabled: raw.soundEnabled !== false,
      dailyCounts: raw.dailyCounts && typeof raw.dailyCounts === "object" ? raw.dailyCounts : {},
      streak: Number.isFinite(raw.streak) && raw.streak >= 0 ? raw.streak : 0,
      lastStreakDate: typeof raw.lastStreakDate === "string" ? raw.lastStreakDate : null,
      personalBest: Number.isFinite(raw.personalBest) && raw.personalBest >= 0 ? raw.personalBest : 0,
    };
  }

  function loadState() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === null) {
        const fresh = createInitialState();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      return normalizeState(JSON.parse(stored));
    } catch {
      return createInitialState();
    }
  }

  let state = loadState();
  let selectedSwatch = SWATCH_COLORS[2];
  let editingTaskId = null;
  let liquidController = null;
  let liquidSelectedIndex = 0;

  // DOM references
  const els = {
    refreshBtn: document.getElementById("refreshBtn"),
    soundBtn: document.getElementById("soundBtn"),
    soundOnIcon: document.getElementById("soundOnIcon"),
    soundOffIcon: document.getElementById("soundOffIcon"),
    themeBtn: document.getElementById("themeBtn"),
    moonIcon: document.getElementById("moonIcon"),
    sunIcon: document.getElementById("sunIcon"),

    ringFill: document.getElementById("ringFill"),
    ringPercent: document.getElementById("ringPercent"),
    rankTier: document.getElementById("rankTier"),
    streakCount: document.getElementById("streakCount"),
    momentumMessage: document.getElementById("momentumMessage"),
    xpProgressBar: document.getElementById("xpProgressBar"),
    xpBarFill: document.getElementById("xpBarFill"),
    xpCurrent: document.getElementById("xpCurrent"),
    xpNext: document.getElementById("xpNext"),
    statToday: document.getElementById("statToday"),
    statActive: document.getElementById("statActive"),
    statBest: document.getElementById("statBest"),

    taskForm: document.getElementById("taskForm"),
    taskInput: document.getElementById("taskInput"),
    categorySelect: document.getElementById("categorySelect"),
    prioritySelect: document.getElementById("prioritySelect"),
    inputError: document.getElementById("inputError"),

    categoryTabs: document.getElementById("categoryTabs"),
    groupToggleBtn: document.getElementById("groupToggleBtn"),

    activeCountBadge: document.getElementById("activeCountBadge"),
    viewLiquidBtn: document.getElementById("viewLiquidBtn"),
    viewListBtn: document.getElementById("viewListBtn"),
    activeListContainer: document.getElementById("activeListContainer"),
    emptyActiveState: document.getElementById("emptyActiveState"),
    emptyActiveTitle: document.getElementById("emptyActiveTitle"),
    emptyActiveSub: document.getElementById("emptyActiveSub"),

    completedCountBadge: document.getElementById("completedCountBadge"),
    completedList: document.getElementById("completedList"),
    clearCompletedBtn: document.getElementById("clearCompletedBtn"),
    emptyCompletedHint: document.getElementById("emptyCompletedHint"),

    categoryBreakdown: document.getElementById("categoryBreakdown"),
    openAddCategoryBtn: document.getElementById("openAddCategoryBtn"),
    customCategoryForm: document.getElementById("customCategoryForm"),
    customCatName: document.getElementById("customCatName"),
    swatchRow: document.getElementById("swatchRow"),
    cancelCatBtn: document.getElementById("cancelCatBtn"),

    challengeDate: document.getElementById("challengeDate"),
    challengeText: document.getElementById("challengeText"),
    challengeFill: document.getElementById("challengeFill"),
    challengeStatus: document.getElementById("challengeStatus"),

    lastSavedLabel: document.getElementById("lastSavedLabel"),
    toastStack: document.getElementById("toastStack"),
  };

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      els.lastSavedLabel.textContent = `Saved ${time}`;
    } catch {
      els.lastSavedLabel.textContent = "Save unavailable";
    }
  }

  function showToast(message, variant = "default") {
    const toast = document.createElement("div");
    toast.className = `toast ${variant === "accent" ? "accent" : ""}`;
    toast.textContent = message;
    els.toastStack.appendChild(toast);
    window.setTimeout(() => {
      toast.remove();
    }, 2500);
  }

  // Soft, relaxing Web Audio chime on completion
  function playCalmChime() {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25]; // gentle C5 -> E5 interval

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.45);
      });
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  function getCategory(id) {
    return state.categories.find((c) => c.id === id) || state.categories[0];
  }

  function getTaskXP(task) {
    return (XP_VALUES[task.priority] || XP_VALUES.focus).xp;
  }

  function computeTotalXP() {
    return state.tasks
      .filter((t) => t.completed)
      .reduce((sum, t) => sum + getTaskXP(t), 0);
  }

  function getRank(xp) {
    return RANKS.find((r) => xp >= r.min && xp < r.max) || RANKS[RANKS.length - 1];
  }

  function updateStreakOnComplete() {
    const today = todayKey();
    const completedToday = state.tasks.filter((t) => t.completed).length;

    if (completedToday > 0) {
      if (state.lastStreakDate === today) {
        if (state.streak < 1) state.streak = 1;
      } else if (state.lastStreakDate === yesterdayKey()) {
        state.streak += 1;
        state.lastStreakDate = today;
      } else {
        state.streak = 1;
        state.lastStreakDate = today;
      }
    }

    state.dailyCounts[today] = completedToday;
    if (completedToday > state.personalBest) {
      state.personalBest = completedToday;
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    if (state.theme === "dark") {
      els.moonIcon.classList.add("hidden");
      els.sunIcon.classList.remove("hidden");
    } else {
      els.moonIcon.classList.remove("hidden");
      els.sunIcon.classList.add("hidden");
    }
  }

  function applySoundUI() {
    els.soundBtn.setAttribute("aria-pressed", String(state.soundEnabled));
    els.soundOnIcon.classList.toggle("hidden", !state.soundEnabled);
    els.soundOffIcon.classList.toggle("hidden", state.soundEnabled);
  }

  function clearInputError() {
    els.inputError.textContent = "";
    els.taskForm.classList.remove("shake");
  }

  function showEmptyInputFeedback() {
    els.inputError.textContent = "Write a task first — empty tasks aren't added.";
    els.taskForm.classList.remove("shake");
    // Force reflow so shake replays reliably
    void els.taskForm.offsetWidth;
    els.taskForm.classList.add("shake");
    els.taskInput.focus();
  }

  // Rendering helpers
  function renderCategorySelect() {
    const current = els.categorySelect.value;
    els.categorySelect.innerHTML = "";
    state.categories.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat.id;
      opt.textContent = cat.name;
      els.categorySelect.appendChild(opt);
    });
    if (state.activeFilter !== "all" && state.categories.some((c) => c.id === state.activeFilter)) {
      els.categorySelect.value = state.activeFilter;
    } else if (state.categories.some((c) => c.id === current)) {
      els.categorySelect.value = current;
    }
  }

  function renderCategoryTabs() {
    els.categoryTabs.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `cat-tab ${state.activeFilter === "all" ? "active" : ""}`;
    allBtn.setAttribute("role", "tab");
    allBtn.setAttribute("aria-selected", String(state.activeFilter === "all"));
    const totalActive = state.tasks.filter((t) => !t.completed).length;
    allBtn.innerHTML = `<span>All</span><span class="tab-count">${totalActive}</span>`;
    allBtn.addEventListener("click", () => {
      state.activeFilter = "all";
      saveState();
      render();
    });
    els.categoryTabs.appendChild(allBtn);

    state.categories.forEach((cat) => {
      const count = state.tasks.filter((t) => t.categoryId === cat.id && !t.completed).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cat-tab ${state.activeFilter === cat.id ? "active" : ""}`;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(state.activeFilter === cat.id));

      const dot = document.createElement("span");
      dot.className = "cat-dot";
      dot.style.backgroundColor = cat.color;

      const label = document.createElement("span");
      label.textContent = cat.name;

      const cnt = document.createElement("span");
      cnt.className = "tab-count";
      cnt.textContent = String(count);

      btn.append(dot, label, cnt);
      btn.addEventListener("click", () => {
        state.activeFilter = cat.id;
        els.categorySelect.value = cat.id;
        saveState();
        render();
      });
      els.categoryTabs.appendChild(btn);
    });

    els.groupToggleBtn.setAttribute("aria-pressed", String(state.groupByCategory));
  }

  function createTaskElement(task) {
    const li = document.createElement("li");
    li.className = `task-item ${task.completed ? "completed" : ""}`;
    li.dataset.id = task.id;

    // Toggle checkbox
    const label = document.createElement("label");
    label.className = "task-toggle";
    label.setAttribute("aria-label", task.completed ? `Mark "${task.title}" as active` : `Complete "${task.title}"`);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.addEventListener("change", () => toggleTask(task.id));

    const visual = document.createElement("span");
    visual.className = "check-visual";
    visual.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
    label.append(checkbox, visual);

    // Body
    const body = document.createElement("div");
    body.className = "task-body";

    if (editingTaskId === task.id) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "inline-edit-input";
      editInput.value = task.title;
      editInput.maxLength = 160;
      editInput.setAttribute("aria-label", "Edit task title");

      const commitEdit = () => {
        const trimmed = editInput.value.trim();
        if (trimmed.length > 0) {
          task.title = trimmed;
          saveState();
        } else {
          showToast("Task title cannot be empty.");
        }
        editingTaskId = null;
        render();
      };

      editInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitEdit();
        } else if (e.key === "Escape") {
          editingTaskId = null;
          render();
        }
      });
      editInput.addEventListener("blur", commitEdit);

      body.appendChild(editInput);
      window.setTimeout(() => {
        editInput.focus();
        editInput.select();
      }, 0);
    } else {
      const title = document.createElement("p");
      title.className = "task-title";
      title.textContent = task.title;
      title.title = "Double-click to edit";
      title.addEventListener("dblclick", () => {
        editingTaskId = task.id;
        render();
      });
      body.appendChild(title);
    }

    const meta = document.createElement("div");
    meta.className = "task-meta";

    const cat = getCategory(task.categoryId);
    const chip = document.createElement("span");
    chip.className = "cat-chip";
    const dot = document.createElement("span");
    dot.className = "cat-dot";
    dot.style.backgroundColor = cat.color;
    const catName = document.createElement("span");
    catName.textContent = cat.name;
    chip.append(dot, catName);

    const xpChip = document.createElement("span");
    xpChip.className = "xp-chip";
    xpChip.textContent = task.completed ? `Earned +${getTaskXP(task)} XP` : `+${getTaskXP(task)} XP`;

    meta.append(chip, xpChip);
    body.appendChild(meta);

    // Actions
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "task-action-btn";
    editBtn.title = "Edit task";
    editBtn.setAttribute("aria-label", `Edit "${task.title}"`);
    editBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 20h9"></path>
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path>
      </svg>
    `;
    editBtn.addEventListener("click", () => {
      editingTaskId = task.id;
      render();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "task-action-btn delete";
    delBtn.title = "Delete task";
    delBtn.setAttribute("aria-label", `Delete "${task.title}"`);
    delBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        <path d="M10 11v6"></path>
        <path d="M14 11v6"></path>
      </svg>
    `;
    delBtn.addEventListener("click", () => deleteTask(task.id));

    actions.append(editBtn, delBtn);
    li.append(label, body, actions);
    return li;
  }

  function tintHex(hex, amount, mixWithWhite) {
    const clean = (hex || "#2d6a4f").replace("#", "");
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    const target = mixWithWhite ? 255 : 22;
    const nr = Math.round(r + (target - r) * amount);
    const ng = Math.round(g + (target - g) * amount);
    const nb = Math.round(b + (target - b) * amount);
    return `#${((1 << 24) + (nr << 16) + (ng << 8) + nb).toString(16).slice(1)}`;
  }

  function applyViewSwitchUI() {
    const isLiquid = state.activeView === "liquid" && !state.groupByCategory;
    if (els.viewLiquidBtn) {
      els.viewLiquidBtn.classList.toggle("active", isLiquid);
      els.viewLiquidBtn.setAttribute("aria-pressed", String(isLiquid));
    }
    if (els.viewListBtn) {
      els.viewListBtn.classList.toggle("active", !isLiquid);
      els.viewListBtn.setAttribute("aria-pressed", String(!isLiquid));
    }
  }

  function destroyLiquidDeck() {
    if (liquidController) {
      liquidController.dispose();
      liquidController = null;
    }
  }

  function renderLiquidActiveDeck(activeTasks) {
    const isDark = state.theme === "dark";
    const safeIdx = Math.min(Math.max(0, liquidSelectedIndex), activeTasks.length - 1);
    liquidSelectedIndex = safeIdx;

    const slides = activeTasks.map((task, idx) => {
      const cat = getCategory(task.categoryId);
      const priorityInfo = XP_VALUES[task.priority] || XP_VALUES.focus;
      return {
        title: task.title,
        categoryName: cat.name,
        xpLabel: `+${priorityInfo.xp} XP`,
        accent: cat.color,
        background: isDark ? tintHex(cat.color, 0.72, false) : tintHex(cat.color, 0.84, true),
        color: isDark ? "#ecf4ef" : "#18261f",
        mutedColor: isDark ? "rgba(236, 244, 239, 0.62)" : "rgba(24, 38, 31, 0.56)",
        ringColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(24, 38, 31, 0.055)",
        pillBg: isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(255, 255, 255, 0.78)",
        xpBg: isDark ? "rgba(230, 168, 79, 0.18)" : "rgba(196, 129, 43, 0.14)",
        xpColor: isDark ? "#f0ba6a" : "#a86614",
        footer:
          activeTasks.length > 1
            ? `${priorityInfo.label} · Swipe or drag for next (${idx + 1} of ${activeTasks.length})`
            : `${priorityInfo.label} · Tick below when finished`,
      };
    });

    const wrap = document.createElement("div");
    wrap.className = "liquid-deck-wrap";

    const stage = document.createElement("div");
    wrap.appendChild(stage);

    const bar = document.createElement("div");
    bar.className = "liquid-deck-bar";

    const dotsWrap = document.createElement("div");
    dotsWrap.className = "deck-dots";
    const dotButtons = activeTasks.map((_, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = `deck-dot ${idx === safeIdx ? "active" : ""}`;
      dot.setAttribute("aria-label", `Go to active task ${idx + 1}`);
      dot.addEventListener("click", () => {
        if (liquidController) liquidController.goTo(idx);
      });
      dotsWrap.appendChild(dot);
      return dot;
    });

    const counter = document.createElement("span");
    counter.className = "deck-counter";
    counter.textContent = `${safeIdx + 1} / ${activeTasks.length}`;
    dotsWrap.appendChild(counter);

    const actions = document.createElement("div");
    actions.className = "deck-actions";

    const completeBtn = document.createElement("button");
    completeBtn.type = "button";
    completeBtn.className = "deck-complete-btn";
    completeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Mark Done</span>
    `;
    completeBtn.addEventListener("click", () => {
      const currentTask = activeTasks[liquidSelectedIndex];
      if (currentTask) toggleTask(currentTask.id);
    });

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "deck-icon-btn";
    editBtn.title = "Edit task";
    editBtn.setAttribute("aria-label", "Edit current task");
    editBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 20h9"></path>
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path>
      </svg>
    `;
    editBtn.addEventListener("click", () => {
      const currentTask = activeTasks[liquidSelectedIndex];
      if (!currentTask) return;
      state.activeView = "list";
      editingTaskId = currentTask.id;
      saveState();
      render();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "deck-icon-btn delete";
    delBtn.title = "Delete task";
    delBtn.setAttribute("aria-label", "Delete current task");
    delBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
        <path d="M10 11v6"></path>
        <path d="M14 11v6"></path>
      </svg>
    `;
    delBtn.addEventListener("click", () => {
      const currentTask = activeTasks[liquidSelectedIndex];
      if (currentTask) deleteTask(currentTask.id);
    });

    actions.append(completeBtn, editBtn, delBtn);
    bar.append(dotsWrap, actions);
    wrap.appendChild(bar);
    els.activeListContainer.appendChild(wrap);

    if (typeof window.createLiquidDrag === "function") {
      liquidController = window.createLiquidDrag(stage, {
        items: slides,
        initialIndex: safeIdx,
        duration: 0.85,
        dragSensitivity: 1,
        distortion: 1,
        dispersion: 1,
        shine: 1,
        draggable: true,
        keyboard: true,
        showArrows: true,
        loop: true,
        ariaLabel: "Active tasks carousel",
        onIndexChange: (nextIdx) => {
          liquidSelectedIndex = nextIdx;
          dotButtons.forEach((d, i) => d.classList.toggle("active", i === nextIdx));
          counter.textContent = `${nextIdx + 1} / ${activeTasks.length}`;
        },
      });
    }
  }

  function renderTaskLists() {
    destroyLiquidDeck();
    applyViewSwitchUI();

    const filtered = state.activeFilter === "all"
      ? state.tasks
      : state.tasks.filter((t) => t.categoryId === state.activeFilter);

    const activeTasks = filtered
      .filter((t) => !t.completed)
      .sort((a, b) => b.createdAt - a.createdAt);

    // Completed tasks ALWAYS stay below all active tasks
    const completedTasks = filtered
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

    els.activeCountBadge.textContent = String(activeTasks.length);
    els.completedCountBadge.textContent = String(completedTasks.length);

    els.activeListContainer.innerHTML = "";
    if (activeTasks.length === 0) {
      els.emptyActiveState.classList.remove("hidden");
      if (completedTasks.length > 0) {
        els.emptyActiveTitle.textContent = "Clean sweep!";
        els.emptyActiveSub.textContent = "Everything in this view is ticked off and resting below.";
      } else if (state.activeFilter !== "all") {
        const cat = getCategory(state.activeFilter);
        els.emptyActiveTitle.textContent = `No active ${cat.name} tasks`;
        els.emptyActiveSub.textContent = `Add a ${cat.name.toLowerCase()} task above to get moving.`;
      } else {
        els.emptyActiveTitle.textContent = "All clear for now";
        els.emptyActiveSub.textContent = "Add a task above to keep your streak quietly moving.";
      }
    } else {
      els.emptyActiveState.classList.add("hidden");

      if (state.groupByCategory && state.activeFilter === "all") {
        state.categories.forEach((cat) => {
          const catTasks = activeTasks.filter((t) => t.categoryId === cat.id);
          if (catTasks.length === 0) return;

          const block = document.createElement("div");
          block.className = "group-block";

          const heading = document.createElement("div");
          heading.className = "group-heading";
          heading.innerHTML = `<span class="cat-dot" style="background-color:${cat.color}"></span><span>${cat.name}</span><span class="tab-count">${catTasks.length}</span>`;

          const ul = document.createElement("ul");
          ul.className = "task-list";
          ul.setAttribute("role", "list");
          catTasks.forEach((t) => ul.appendChild(createTaskElement(t)));

          block.append(heading, ul);
          els.activeListContainer.appendChild(block);
        });
      } else if (state.activeView === "liquid" && editingTaskId === null) {
        renderLiquidActiveDeck(activeTasks);
      } else {
        const ul = document.createElement("ul");
        ul.className = "task-list";
        ul.setAttribute("role", "list");
        activeTasks.forEach((t) => ul.appendChild(createTaskElement(t)));
        els.activeListContainer.appendChild(ul);
      }
    }

    els.completedList.innerHTML = "";
    completedTasks.forEach((t) => els.completedList.appendChild(createTaskElement(t)));
    els.clearCompletedBtn.classList.toggle("hidden", completedTasks.length === 0);
    els.emptyCompletedHint.classList.toggle("hidden", completedTasks.length > 0);
  }

  function renderMomentum() {
    const total = state.tasks.length;
    const done = state.tasks.filter((t) => t.completed).length;
    const active = total - done;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    // Progress ring (r = 36 => circumference = 226.19)
    const circumference = 226.19;
    els.ringFill.style.strokeDashoffset = String(circumference * (1 - pct / 100));
    els.ringPercent.textContent = `${pct}%`;

    // Rank & XP
    const xp = computeTotalXP();
    const rank = getRank(xp);
    els.rankTier.textContent = `Lv. ${rank.level} · ${rank.name}`;

    const isMax = rank.max === Infinity;
    const progress = isMax ? 100 : Math.min(100, Math.round(((xp - rank.min) / (rank.max - rank.min)) * 100));
    els.xpBarFill.style.width = `${progress}%`;
    els.xpProgressBar.setAttribute("aria-valuenow", String(progress));
    els.xpCurrent.textContent = `${xp} XP`;
    els.xpNext.textContent = isMax
      ? "Peak tier reached"
      : `${rank.max - xp} XP to Lv. ${rank.level + 1}`;

    // Streak & Stats
    const streak = state.streak;
    els.streakCount.textContent = `${streak} day streak`;
    els.statToday.textContent = `${done} / ${total}`;
    els.statActive.textContent = String(active);
    els.statBest.textContent = String(Math.max(state.personalBest, done));

    // Calm competitive message
    if (total === 0) {
      els.momentumMessage.textContent = "A quiet slate. Add one meaningful task to begin.";
    } else if (done === total) {
      els.momentumMessage.textContent = "Daily sweep complete. Take a breath — you earned it.";
    } else if (done === 0) {
      els.momentumMessage.textContent = "Start with one small win to set today's pace.";
    } else if (active === 1) {
      els.momentumMessage.textContent = "One task left for a clean sweep today.";
    } else {
      const toBeat = Math.max(state.personalBest - done + 1, 1);
      els.momentumMessage.textContent =
        done >= state.personalBest
          ? "New personal best pace — stay calm and keep flowing."
          : `Smooth momentum. ${toBeat} more to pass your personal best.`;
    }
  }

  function renderCategoryBreakdown() {
    els.categoryBreakdown.innerHTML = "";

    state.categories.forEach((cat) => {
      const catTasks = state.tasks.filter((t) => t.categoryId === cat.id);
      const catDone = catTasks.filter((t) => t.completed).length;
      const pct = catTasks.length === 0 ? 0 : Math.round((catDone / catTasks.length) * 100);

      const item = document.createElement("div");
      item.className = "breakdown-item";
      item.title = `Filter by ${cat.name}`;
      item.addEventListener("click", () => {
        state.activeFilter = state.activeFilter === cat.id ? "all" : cat.id;
        saveState();
        render();
      });

      const top = document.createElement("div");
      top.className = "breakdown-top";

      const name = document.createElement("span");
      name.className = "breakdown-name";
      name.innerHTML = `<span class="cat-dot" style="background-color:${cat.color}"></span><span>${cat.name}</span>`;

      const ratio = document.createElement("span");
      ratio.className = "breakdown-ratio";
      ratio.textContent = `${catDone}/${catTasks.length}`;

      top.append(name, ratio);

      const track = document.createElement("div");
      track.className = "breakdown-track";

      const fill = document.createElement("div");
      fill.className = "breakdown-fill";
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = cat.color;

      track.appendChild(fill);
      item.append(top, track);
      els.categoryBreakdown.appendChild(item);
    });
  }

  function renderChallenge() {
    const doneTasks = state.tasks.filter((t) => t.completed);
    const doneCount = doneTasks.length;
    const distinctCats = new Set(doneTasks.map((t) => t.categoryId)).size;

    const goalCount = 3;
    const pct = Math.min(100, Math.round((doneCount / goalCount) * 100));
    els.challengeFill.style.width = `${pct}%`;

    const dateLabel = new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
    els.challengeDate.textContent = dateLabel;

    if (doneCount >= goalCount && distinctCats >= 2) {
      els.challengeStatus.textContent = "Claimed · Balanced Day!";
      els.challengeStatus.classList.add("complete");
      els.challengeText.textContent = `You finished ${doneCount} tasks across ${distinctCats} categories. Quietly ahead of the curve.`;
    } else if (doneCount >= goalCount && distinctCats < 2) {
      els.challengeStatus.textContent = `${doneCount} / ${goalCount} done · Add 1 more type`;
      els.challengeStatus.classList.remove("complete");
      els.challengeText.textContent = "Tick a task from a second category to finish your Daily Balance challenge.";
    } else {
      els.challengeStatus.textContent = `${doneCount} / ${goalCount} done · ${distinctCats} / 2 types`;
      els.challengeStatus.classList.remove("complete");
      els.challengeText.textContent = "Complete 3 tasks across at least 2 categories to claim a Daily Balance bonus.";
    }
  }

  function renderSwatches() {
    els.swatchRow.innerHTML = "";
    SWATCH_COLORS.forEach((hex) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `swatch-btn ${selectedSwatch === hex ? "selected" : ""}`;
      btn.style.backgroundColor = hex;
      btn.setAttribute("aria-label", `Color ${hex}`);
      btn.addEventListener("click", () => {
        selectedSwatch = hex;
        renderSwatches();
      });
      els.swatchRow.appendChild(btn);
    });
  }

  function render() {
    applyTheme();
    applySoundUI();
    renderCategorySelect();
    renderCategoryTabs();
    renderTaskLists();
    renderMomentum();
    renderCategoryBreakdown();
    renderChallenge();
  }

  // Mutations
  function addTask(rawTitle, categoryId, priority) {
    const title = rawTitle.trim();
    // Strictly prevent empty tasks from ever creating a toggle list item
    if (!title) {
      showEmptyInputFeedback();
      return;
    }

    clearInputError();

    const task = {
      id: makeId(),
      title,
      categoryId: state.categories.some((c) => c.id === categoryId) ? categoryId : state.categories[0].id,
      priority: XP_VALUES[priority] ? priority : "focus",
      completed: false,
      createdAt: Date.now(),
      completedAt: null,
    };

    state.tasks.unshift(task);
    els.taskInput.value = "";
    saveState();
    render();
    showToast(`Added to ${getCategory(task.categoryId).name}`);
  }

  function toggleTask(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    task.completed = !task.completed;
    task.completedAt = task.completed ? Date.now() : null;

    if (task.completed) {
      updateStreakOnComplete();
      playCalmChime();
      showToast(`Done! +${getTaskXP(task)} XP`, "accent");
    } else {
      state.dailyCounts[todayKey()] = state.tasks.filter((t) => t.completed).length;
      showToast("Moved back to active tasks");
    }

    saveState();
    render();
  }

  function deleteTask(taskId) {
    state.tasks = state.tasks.filter((t) => t.id !== taskId);
    state.dailyCounts[todayKey()] = state.tasks.filter((t) => t.completed).length;
    saveState();
    render();
    showToast("Task removed");
  }

  // Event listeners
  els.taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    addTask(els.taskInput.value, els.categorySelect.value, els.prioritySelect.value);
  });

  els.taskInput.addEventListener("input", () => {
    if (els.taskInput.value.trim().length > 0) {
      clearInputError();
    }
  });

  els.groupToggleBtn.addEventListener("click", () => {
    state.groupByCategory = !state.groupByCategory;
    if (state.groupByCategory && state.activeFilter !== "all") {
      state.activeFilter = "all";
    }
    saveState();
    render();
  });

  if (els.viewLiquidBtn) {
    els.viewLiquidBtn.addEventListener("click", () => {
      state.activeView = "liquid";
      state.groupByCategory = false;
      editingTaskId = null;
      saveState();
      render();
    });
  }

  if (els.viewListBtn) {
    els.viewListBtn.addEventListener("click", () => {
      state.activeView = "list";
      saveState();
      render();
    });
  }

  els.clearCompletedBtn.addEventListener("click", () => {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter((t) => {
      if (!t.completed) return true;
      return state.activeFilter !== "all" && t.categoryId !== state.activeFilter;
    });
    const removed = before - state.tasks.length;
    if (removed > 0) {
      saveState();
      render();
      showToast(`Cleared ${removed} completed ${removed === 1 ? "task" : "tasks"}`);
    }
  });

  // In-app Refresh button: preserves and re-syncs all tasks from localStorage
  els.refreshBtn.addEventListener("click", () => {
    els.refreshBtn.classList.remove("spinning");
    void els.refreshBtn.offsetWidth;
    els.refreshBtn.classList.add("spinning");

    saveState();
    state = loadState();
    render();
    showToast(`Refreshed · ${state.tasks.length} ${state.tasks.length === 1 ? "task" : "tasks"} preserved`, "accent");
  });

  els.soundBtn.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    saveState();
    applySoundUI();
    showToast(state.soundEnabled ? "Calm chime on" : "Sound muted");
  });

  els.themeBtn.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
    if (state.activeView === "liquid" && !state.groupByCategory) {
      renderTaskLists();
    }
  });

  // Custom Category Creation
  els.openAddCategoryBtn.addEventListener("click", () => {
    els.customCategoryForm.classList.remove("hidden");
    els.openAddCategoryBtn.classList.add("hidden");
    renderSwatches();
    els.customCatName.focus();
  });

  els.cancelCatBtn.addEventListener("click", () => {
    els.customCategoryForm.classList.add("hidden");
    els.openAddCategoryBtn.classList.remove("hidden");
    els.customCatName.value = "";
  });

  els.customCategoryForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = els.customCatName.value.trim();
    if (!name) {
      els.customCatName.focus();
      return;
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `type-${Date.now()}`;
    const id = state.categories.some((c) => c.id === slug) ? `${slug}-${Date.now().toString().slice(-3)}` : slug;

    state.categories.push({ id, name, color: selectedSwatch });
    state.activeFilter = id;
    els.customCatName.value = "";
    els.customCategoryForm.classList.add("hidden");
    els.openAddCategoryBtn.classList.remove("hidden");
    saveState();
    render();
    showToast(`Created "${name}" category`, "accent");
  });

  // Initial render
  render();
  const initialTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  els.lastSavedLabel.textContent = `Synced ${initialTime}`;
})();
