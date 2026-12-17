const ITEMS = [
  { id: "skewer", name: "秘制肉串" },
  { id: "corn", name: "炭烤玉米" },
  { id: "eggplant", name: "蒜香茄子" },
  { id: "pepper", name: "红油彩椒" },
  { id: "mushroom", name: "椒盐口蘑" },
  { id: "shrimp", name: "香辣烤虾" },
  { id: "squid", name: "铁板鱿鱼" },
  { id: "tofu", name: "黄金豆腐" },
  { id: "soda", name: "冰镇汽水" }
];

const LAYOUTS = {
  compact: [
    { z: 0, columns: 4, rows: 4, startX: 27, startY: 27, gapX: 15.5, gapY: 15.5 },
    { z: 1, columns: 4, rows: 3, startX: 23, startY: 34, gapX: 17.5, gapY: 17 },
    { z: 2, columns: 4, rows: 2, startX: 25, startY: 42, gapX: 16.5, gapY: 18 }
  ],
  medium: [
    { z: 0, columns: 5, rows: 4, startX: 20, startY: 25, gapX: 15, gapY: 16 },
    { z: 1, columns: 4, rows: 4, startX: 24, startY: 28, gapX: 17.5, gapY: 15 },
    { z: 2, columns: 4, rows: 3, startX: 25, startY: 36, gapX: 16.5, gapY: 17 }
  ],
  hard: [
    { z: 0, columns: 5, rows: 4, startX: 19, startY: 23, gapX: 15.5, gapY: 17 },
    { z: 1, columns: 5, rows: 4, startX: 23, startY: 27, gapX: 13.5, gapY: 16 },
    { z: 2, columns: 4, rows: 3, startX: 24, startY: 35, gapX: 17.5, gapY: 17 },
    { z: 3, columns: 4, rows: 2, startX: 27, startY: 43, gapX: 15.5, gapY: 18 }
  ],
  expert: [
    { z: 0, columns: 6, rows: 4, startX: 15, startY: 23, gapX: 14, gapY: 17 },
    { z: 1, columns: 5, rows: 4, startX: 20, startY: 27, gapX: 15, gapY: 16 },
    { z: 2, columns: 4, rows: 4, startX: 24, startY: 29, gapX: 17.5, gapY: 15 },
    { z: 3, columns: 4, rows: 3, startX: 26, startY: 37, gapX: 16, gapY: 16 }
  ]
};

const LEVELS = [
  { name: "阿旺烧烤 · 试营业", order: "同类食材连续出现", types: 4, layout: "compact", seed: 27, time: 0, tools: [3, 2, 3], interleave: 1 },
  { name: "阿旺烧烤 · 第一桌", order: "两类订单开始交错", types: 5, layout: "compact", seed: 61, time: 0, tools: [3, 2, 2], interleave: 2 },
  { name: "阿旺烧烤 · 加桌", order: "48 份食材，三类交错", types: 6, layout: "medium", seed: 103, time: 210, tools: [2, 2, 2], interleave: 3 },
  { name: "河口夜市 · 晚高峰", order: "七类混单，控制空槽", types: 7, layout: "medium", seed: 149, time: 180, tools: [2, 1, 2], interleave: 3 },
  { name: "河口夜市 · 排队王", order: "60 份四层叠单", types: 7, layout: "hard", seed: 211, time: 165, tools: [2, 1, 1], interleave: 3 },
  { name: "河口夜市 · 爆单", order: "八类混单，145 秒收完", types: 8, layout: "hard", seed: 277, time: 145, tools: [1, 1, 1], interleave: 3 },
  { name: "东门夜市 · 最后一波", order: "九类 72 份，仅一次撤回", types: 9, layout: "expert", seed: 353, time: 125, tools: [1, 0, 0], interleave: 3 },
  { name: "东门夜市 · 极限收摊", order: "零道具，105 秒极限局", types: 9, layout: "expert", seed: 419, time: 105, tools: [0, 0, 0], interleave: 3 }
];

const state = {
  level: 0, config: LEVELS[0], tiles: [], tray: [], history: [], clicks: 0,
  combo: 1, maxCombo: 1, score: 0, lastClearAt: 0, timeLeft: 0,
  timer: null, tileSize: 14.5, tools: { undo: 3, shuffle: 2, hint: 3 },
  locked: false, sound: true
};

const $ = (selector) => document.querySelector(selector);
const board = $("#board");
const tray = $("#tray");

function seededRandom(seed) {
  let value = seed % 2147483647;
  return () => {
    value = value * 16807 % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function shuffle(values, random = Math.random) {
  const output = [...values];
  for (let i = output.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

function buildPositions(layoutName, random) {
  const positions = [];
  LAYOUTS[layoutName].forEach((layer) => {
    const layerDriftX = (random() - .5) * 7;
    const layerDriftY = (random() - .5) * 6;
    for (let row = 0; row < layer.rows; row += 1) {
      for (let col = 0; col < layer.columns; col += 1) {
        const jitterX = (random() - .5) * 8;
        const jitterY = (random() - .5) * 8;
        const baseX = layer.startX + col * layer.gapX;
        const baseY = 50 + (layer.startY + row * layer.gapY - 50) * 1.12;
        positions.push({
          key: `${layer.z}-${row}-${col}`,
          z: layer.z,
          x: Math.max(7, Math.min(93, 50 + (baseX - 50) * 1.08 + layerDriftX + jitterX)),
          y: Math.max(10, Math.min(90, baseY + layerDriftY + jitterY)),
          rotation: Math.round((random() - .5) * 14)
        });
      }
    }
  });
  return positions;
}

function overlaps(a, b) {
  const threshold = state.tileSize * .86;
  return Math.abs(a.x - b.x) < threshold && Math.abs(a.y - b.y) < threshold;
}

function makeRemovalOrder(positions, random) {
  const remaining = positions.map((position) => ({ ...position, removed: false }));
  const result = [];
  while (result.length < remaining.length) {
    const available = remaining.filter((tile) => !tile.removed && !remaining.some(
      (other) => !other.removed && other.z > tile.z && overlaps(tile, other)
    ));
    const selected = available[Math.floor(random() * available.length)];
    selected.removed = true;
    result.push(selected.key);
  }
  return result;
}

function makeChallengingSequence(groupCount, typeCount, random, interleave = 3) {
  const groups = shuffle(Array.from({ length: groupCount }, (_, index) => index % typeCount), random);
  const sequence = [];
  for (let index = 0; index < groups.length; index += interleave) {
    const windowTypes = groups.slice(index, index + interleave);
    for (let pass = 0; pass < 3; pass += 1) sequence.push(...windowTypes);
  }
  return sequence.map((typeIndex) => ITEMS[typeIndex].id);
}

function itemSvg(type) {
  return `<svg class="item-art" viewBox="0 0 64 64" aria-hidden="true"><use href="#item-${type}"></use></svg>`;
}

function createLevel(levelIndex) {
  window.clearInterval(state.timer);
  state.level = levelIndex % LEVELS.length;
  state.config = LEVELS[state.level];
  const config = state.config;
  const random = seededRandom(config.seed + Math.floor(Math.random() * 1000000));
  const positions = buildPositions(config.layout, random);
  state.tileSize = config.layout === "expert" ? 14.1 : config.layout === "hard" ? 15.2 : config.layout === "medium" ? 16.1 : 17.4;
  const removalOrder = makeRemovalOrder(positions, random);
  const sequence = makeChallengingSequence(positions.length / 3, config.types, random, config.interleave);
  const typeByPosition = new Map(removalOrder.map((key, index) => [key, sequence[index]]));

  state.tiles = positions.map((position, index) => ({
    id: `${state.level}-${index}-${Math.round(random() * 9999)}`,
    type: typeByPosition.get(position.key), ...position, removed: false
  }));
  state.tray = [];
  state.history = [];
  state.clicks = 0;
  state.combo = 1;
  state.maxCombo = 1;
  state.score = 0;
  state.lastClearAt = 0;
  state.timeLeft = config.time;
  state.tools = { undo: config.tools[0], shuffle: config.tools[1], hint: config.tools[2] };
  state.locked = false;

  $("#stallName").textContent = config.name;
  $("#orderText").textContent = config.order;
  $("#levelValue").textContent = String(state.level + 1).padStart(2, "0");
  $("#modal").hidden = true;
  render();
  updateTimerDisplay();
  if (config.time) {
    state.timer = window.setInterval(() => {
      if (state.locked && !$("#modal").hidden) return;
      state.timeLeft -= 1;
      updateTimerDisplay();
      if (state.timeLeft <= 0) showModal(false, "time");
    }, 1000);
  }
}

function isBlocked(tile) {
  return state.tiles.some((other) => !other.removed && other.z > tile.z && overlaps(tile, other));
}

function getItem(type) {
  return ITEMS.find((item) => item.id === type);
}

function renderBoard() {
  board.innerHTML = "";
  state.tiles.filter((tile) => !tile.removed).forEach((tile) => {
    const item = getItem(tile.type);
    const blocked = isBlocked(tile);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tile ${blocked ? "blocked" : "available"}`;
    button.dataset.id = tile.id;
    button.style.left = `${tile.x}%`;
    button.style.top = `${tile.y}%`;
    button.style.width = `${state.tileSize}%`;
    button.style.zIndex = String(10 + tile.z);
    button.style.setProperty("--rotation", `${tile.rotation}deg`);
    button.disabled = blocked || state.locked;
    button.setAttribute("aria-label", `${item.name}${blocked ? "，被遮挡" : ""}`);
    button.innerHTML = `${itemSvg(tile.type)}<span class="item-name">${item.name}</span>`;
    button.addEventListener("click", () => pickTile(tile.id));
    board.appendChild(button);
  });
}

function renderTray(clearingType = null) {
  tray.innerHTML = "";
  for (let index = 0; index < 7; index += 1) {
    const slot = document.createElement("div");
    slot.className = "tray-slot";
    if (state.tray[index]) {
      const type = state.tray[index];
      slot.classList.add("filled");
      if (type === clearingType) slot.classList.add("clearing");
      slot.innerHTML = itemSvg(type);
      slot.title = getItem(type).name;
    }
    tray.appendChild(slot);
  }
}

function renderStats() {
  $("#remainingValue").textContent = state.tiles.filter((tile) => !tile.removed).length;
  $("#comboValue").textContent = `×${state.combo}`;
  $("#scoreValue").textContent = state.score;
  $("#undoCount").textContent = state.tools.undo;
  $("#shuffleCount").textContent = state.tools.shuffle;
  $("#hintCount").textContent = state.tools.hint;
  $("#undoButton").disabled = state.tools.undo <= 0 || state.history.length === 0 || state.locked;
  $("#shuffleButton").disabled = state.tools.shuffle <= 0 || state.locked;
  $("#hintButton").disabled = state.tools.hint <= 0 || state.locked;
}

function updateTimerDisplay() {
  const fill = $("#timeFill");
  if (!state.config.time) {
    $("#timerValue").textContent = "不限时";
    fill.style.width = "100%";
    fill.className = "calm";
    return;
  }
  const minutes = Math.floor(state.timeLeft / 60);
  const seconds = String(Math.max(0, state.timeLeft % 60)).padStart(2, "0");
  const ratio = Math.max(0, state.timeLeft / state.config.time);
  $("#timerValue").textContent = `${minutes}:${seconds}`;
  fill.style.width = `${ratio * 100}%`;
  fill.className = ratio < .25 ? "urgent" : "";
}

function render() {
  renderBoard();
  renderTray();
  renderStats();
}

function beep(frequency = 520, duration = .05) {
  if (!state.sound) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.04, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}

function pickTile(id) {
  if (state.locked) return;
  const tile = state.tiles.find((candidate) => candidate.id === id);
  if (!tile || tile.removed || isBlocked(tile)) return;

  state.history.push({ tileId: id, trayBefore: [...state.tray], score: state.score, combo: state.combo });
  tile.removed = true;
  state.tray.push(tile.type);
  state.clicks += 1;
  beep(470 + state.tray.length * 35);

  const same = state.tray.filter((type) => type === tile.type).length;
  renderBoard();
  renderTray(same >= 3 ? tile.type : null);
  renderStats();

  if (same >= 3) {
    state.locked = true;
    window.setTimeout(() => {
      let removed = 0;
      state.tray = state.tray.filter((type) => {
        if (type === tile.type && removed < 3) {
          removed += 1;
          return false;
        }
        return true;
      });
      const now = Date.now();
      state.combo = state.lastClearAt && now - state.lastClearAt < 6500 ? Math.min(9, state.combo + 1) : 1;
      state.lastClearAt = now;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.score += 100 * state.combo;
      state.locked = false;
      beep(720 + state.combo * 45, .12);
      render();
      checkResult();
    }, 260);
  } else {
    checkResult();
  }
}

function checkResult() {
  const remaining = state.tiles.some((tile) => !tile.removed);
  if (!remaining && state.tray.length === 0) showModal(true);
  else if (state.tray.length >= 7) showModal(false, "tray");
}

function showModal(won, reason = "") {
  if (!$("#modal").hidden) return;
  window.clearInterval(state.timer);
  state.locked = true;
  $("#modalStamp").textContent = won ? "收摊成功" : reason === "time" ? "时间到" : "收纳爆满";
  $("#modalTitle").textContent = won ? "今晚准时下班" : reason === "time" ? "客人等不及了" : "打包台爆单";
  $("#modalBody").textContent = won
    ? `本摊获得 ${state.score} 分，最高连续打包 ×${state.maxCombo}。`
    : reason === "time" ? "优先连续凑齐同类食材，连消可以明显加快收摊节奏。" : "不要同时收集太多种类，先看清下层再选择。";
  $("#resultClicks").textContent = state.clicks;
  $("#resultCombo").textContent = `×${state.maxCombo}`;
  $("#modalPrimary").textContent = won ? "下一摊" : "重新挑战";
  $("#modalPrimary").dataset.action = won ? "next" : "restart";
  $("#modal").hidden = false;
  beep(won ? 880 : 180, .2);
}

function undo() {
  if (state.tools.undo <= 0 || state.history.length === 0 || state.locked) return;
  const previous = state.history.pop();
  const tile = state.tiles.find((candidate) => candidate.id === previous.tileId);
  if (tile) tile.removed = false;
  state.tray = previous.trayBefore;
  state.score = previous.score;
  state.combo = previous.combo;
  state.tools.undo -= 1;
  render();
}

function shuffleBoard() {
  if (state.tools.shuffle <= 0 || state.locked) return;
  const active = state.tiles.filter((tile) => !tile.removed);
  const types = shuffle(active.map((tile) => tile.type));
  active.forEach((tile, index) => { tile.type = types[index]; });
  state.tools.shuffle -= 1;
  state.history = [];
  state.combo = 1;
  render();
}

function hint() {
  if (state.tools.hint <= 0 || state.locked) return;
  const available = state.tiles.filter((tile) => !tile.removed && !isBlocked(tile));
  const counts = state.tray.reduce((map, type) => map.set(type, (map.get(type) || 0) + 1), new Map());
  const suggested = available.sort((a, b) => (counts.get(b.type) || 0) - (counts.get(a.type) || 0))[0];
  if (!suggested) return;
  state.tools.hint -= 1;
  renderStats();
  const element = board.querySelector(`[data-id="${suggested.id}"]`);
  element?.classList.add("hinted");
  window.setTimeout(() => element?.classList.remove("hinted"), 1800);
}

$("#undoButton").addEventListener("click", undo);
$("#shuffleButton").addEventListener("click", shuffleBoard);
$("#hintButton").addEventListener("click", hint);
$("#restartButton").addEventListener("click", () => createLevel(state.level));
$("#soundButton").addEventListener("click", (event) => {
  state.sound = !state.sound;
  event.currentTarget.textContent = state.sound ? "♪" : "×";
  event.currentTarget.setAttribute("aria-label", state.sound ? "关闭音效" : "打开音效");
});
$("#modalPrimary").addEventListener("click", (event) => {
  createLevel(event.currentTarget.dataset.action === "next" ? state.level + 1 : state.level);
});
$("#modalSecondary").addEventListener("click", () => createLevel(state.level));

const requestedLevel = Number(new URLSearchParams(window.location.search).get("level"));
createLevel(Number.isInteger(requestedLevel) && requestedLevel > 0 ? requestedLevel - 1 : 0);
