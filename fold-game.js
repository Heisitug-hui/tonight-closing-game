const ITEMS = {
  skewer: { name: "肉串" }, pepper: { name: "辣椒" }, corn: { name: "玉米" },
  mushroom: { name: "口蘑" }, shrimp: { name: "烤虾" }, soda: { name: "汽水" }
};

const RECIPES = {
  spicy: { name: "香辣肉串", items: ["skewer", "pepper"], icon: "skewer" },
  veggie: { name: "炭烤双蔬", items: ["corn", "mushroom"], icon: "corn" },
  seafood: { name: "海鲜畅饮", items: ["shrimp", "soda"], icon: "shrimp" }
};

const DIRECTIONS = ["left", "right", "top", "bottom"];
const DIRECTION_LABELS = { left: "左边", right: "右边", top: "上边", bottom: "下边" };
const CHAPTERS = [
  { number: "第一章", name: "初到夜市", mechanic: "自由折叠", starRule: "不用提示" },
  { number: "第二章", name: "连包热档", mechanic: "连包加星", starRule: "完成两份连包" },
  { number: "第三章", name: "单边封摊", mechanic: "禁边挑战", starRule: "不用撤回" },
  { number: "第四章", name: "精准打烊", mechanic: "精准折数", starRule: "不用工具" },
  { number: "第五章", name: "收摊大师", mechanic: "工具紧缺", starRule: "连包且不用工具" }
];
const recipeLookup = new Map(Object.entries(RECIPES).map(([id, recipe]) => [recipeKey(recipe.items), id]));
const STALL_NAMES = ["阿旺烧烤", "河口夜市", "东门夜市", "西街小摊", "码头宵夜", "桥下食堂", "南城夜档", "老巷炭火", "湖畔集市", "凌晨食堂"];
const CHALLENGE_NAMES = ["边角单", "双向单", "绕桌单", "连包单", "满桌单", "最后一折"];
const INTRO_LEVELS = [
  { name: "阿旺烧烤 · 试折", rows: 5, cols: 5, folds: 3, hint: "left", solution: ["left"], goals: { spicy: 2 }, items: [[1,0,"skewer"],[1,1,"pepper"],[3,0,"skewer"],[3,1,"pepper"]] },
  { name: "阿旺烧烤 · 打烊单", rows: 5, cols: 5, folds: 4, hint: "top", solution: ["right","top"], goals: { veggie: 2, seafood: 1 }, items: [[0,1,"corn"],[1,1,"mushroom"],[0,3,"corn"],[1,3,"mushroom"],[3,4,"shrimp"],[3,3,"soda"]] },
  { name: "河口夜市 · 三面单", rows: 6, cols: 6, folds: 5, solution: ["left","right","top"], goals: { spicy: 1, veggie: 1, seafood: 1 }, items: [[1,0,"skewer"],[1,1,"pepper"],[0,3,"corn"],[1,3,"mushroom"],[4,5,"shrimp"],[4,4,"soda"]] },
  { name: "河口夜市 · 隔格打包", rows: 6, cols: 6, folds: 6, solution: ["left","left","top","top"], goals: { spicy: 2, veggie: 1 }, items: [[1,0,"skewer"],[1,2,"pepper"],[4,0,"skewer"],[4,2,"pepper"],[0,4,"corn"],[2,4,"mushroom"]] },
  { name: "东门夜市 · 四向折", rows: 7, cols: 6, folds: 7, solution: ["left","left","right","top","top","bottom","bottom"], goals: { spicy: 2, veggie: 2, seafood: 1 }, items: [[1,0,"skewer"],[1,2,"pepper"],[5,0,"skewer"],[5,1,"pepper"],[0,2,"corn"],[2,2,"mushroom"],[6,4,"corn"],[4,4,"mushroom"],[3,5,"shrimp"],[3,4,"soda"]] },
  { name: "东门夜市 · 最后一折", rows: 7, cols: 7, folds: 8, solution: ["left","left","right","right","top","top","bottom","bottom"], goals: { spicy: 2, veggie: 2, seafood: 2 }, items: [[1,0,"skewer"],[1,2,"pepper"],[5,6,"skewer"],[5,4,"pepper"],[0,2,"corn"],[2,2,"mushroom"],[6,4,"corn"],[4,4,"mushroom"],[3,0,"shrimp"],[3,2,"soda"],[2,6,"shrimp"],[2,4,"soda"]] }
];
const LEVELS = createCampaign();
const state = { level: 0, rows: 0, cols: 0, cells: [], foldsLeft: 0, foldsUsed: 0, packed: {}, history: [], moves: [], combo: 0, maxCombo: 0, undo: 2, hints: 2, undoUsed: 0, hintsUsed: 0, locked: false, sound: true, runId: 0, unlocked: loadUnlocked(), stars: loadStars() };
const $ = (selector) => document.querySelector(selector);
const cloth = $("#cloth");
const frame = $("#clothFrame");
let pointerStart = null;
let audioContext = null;

function emptyGrid(rows, cols) { return Array.from({ length: rows }, () => Array.from({ length: cols }, () => [])); }
function cloneCells(cells) { return cells.map((row) => row.map((cell) => [...cell])); }
function itemSvg(type) { return `<svg viewBox="0 0 64 64" aria-hidden="true"><use href="#fold-${type}"></use></svg>`; }
function recipeKey(items) { return [...items].sort().join("+"); }
function chapterIndexForLevel(levelNumber) { return Math.min(CHAPTERS.length - 1, Math.floor((levelNumber - 1) / 20)); }

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function shuffle(values, random) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [values[index], values[target]] = [values[target], values[index]];
  }
  return values;
}

function expandGrid(cells, direction) {
  if (direction === "left") cells.forEach((row) => row.unshift([]));
  else if (direction === "right") cells.forEach((row) => row.push([]));
  else if (direction === "top") cells.unshift(Array.from({ length: cells[0].length }, () => []));
  else cells.push(Array.from({ length: cells[0].length }, () => []));
}

function placeRecipe(cells, direction, lane, recipeId) {
  const [sourceItem, targetItem] = RECIPES[recipeId].items;
  const rows = cells.length; const cols = cells[0].length;
  if (direction === "left") { cells[lane][0].push(sourceItem); cells[lane][1].push(targetItem); }
  else if (direction === "right") { cells[lane][cols - 1].push(sourceItem); cells[lane][cols - 2].push(targetItem); }
  else if (direction === "top") { cells[0][lane].push(sourceItem); cells[1][lane].push(targetItem); }
  else { cells[rows - 1][lane].push(sourceItem); cells[rows - 2][lane].push(targetItem); }
}

function goalsMet(packed, goals) { return Object.entries(goals).every(([id, count]) => (packed[id] || 0) >= count); }

function validateLevelConfig(config) {
  let snapshot = { rows: config.rows, cols: config.cols, cells: emptyGrid(config.rows, config.cols), packed: {} };
  config.items.forEach(([row, col, type]) => snapshot.cells[row][col].push(type));
  for (const direction of config.solution) {
    if (direction === config.blockedDirection) return false;
    snapshot = simulateFold(snapshot, direction);
    if (!snapshot || hasOverflow(snapshot.cells)) return false;
    if (goalsMet(snapshot.packed, config.goals)) return true;
  }
  return goalsMet(snapshot.packed, config.goals);
}

function createGeneratedLevel(levelNumber, attempt = 0) {
  const stage = levelNumber - INTRO_LEVELS.length - 1;
  const chapterIndex = chapterIndexForLevel(levelNumber);
  const blockedDirection = chapterIndex === 2 ? DIRECTIONS[(levelNumber - 1) % DIRECTIONS.length] : null;
  const random = seededRandom(levelNumber * 7919 + attempt * 104729);
  const rows = Math.min(8, 5 + Math.floor(stage / 30));
  const cols = Math.min(8, 5 + Math.floor((stage + 12) / 30));
  const directions = [];
  const horizontal = ["left", "right"].filter((direction) => direction !== blockedDirection);
  const vertical = ["top", "bottom"].filter((direction) => direction !== blockedDirection);
  for (let count = 0; count < cols - 2; count += 1) directions.push(horizontal[Math.floor(random() * horizontal.length)]);
  for (let count = 0; count < rows - 2; count += 1) directions.push(vertical[Math.floor(random() * vertical.length)]);
  shuffle(directions, random);

  const orderCount = Math.min(8, 3 + Math.floor(stage / 16));
  const recipeIds = Object.keys(RECIPES);
  const schedule = new Map();
  let previousStep = 0;
  for (let order = 0; order < orderCount; order += 1) {
    let step = Math.floor(((order + 1) * directions.length) / (orderCount + 1));
    if (levelNumber % 5 === 0 && order === orderCount - 1) step = Math.floor(((order) * directions.length) / (orderCount + 1));
    if (chapterIndex === 1 && order === orderCount - 1) step = previousStep;
    const list = schedule.get(step) || [];
    list.push(recipeIds[(levelNumber + order) % recipeIds.length]);
    schedule.set(step, list);
    previousStep = step;
  }

  const cells = emptyGrid(2, 2);
  for (let step = directions.length - 1; step >= 0; step -= 1) {
    const direction = directions[step]; expandGrid(cells, direction);
    const recipes = schedule.get(step) || []; const laneCount = direction === "left" || direction === "right" ? cells.length : cells[0].length;
    const startLane = Math.floor(random() * laneCount);
    recipes.forEach((recipeId, offset) => placeRecipe(cells, direction, (startLane + offset) % laneCount, recipeId));
  }

  const goals = {}; schedule.forEach((recipes) => recipes.forEach((id) => { goals[id] = (goals[id] || 0) + 1; }));
  const items = []; cells.forEach((row, rowIndex) => row.forEach((cell, colIndex) => cell.forEach((type) => items.push([rowIndex, colIndex, type]))));
  let snapshot = { rows, cols, cells: cloneCells(cells), packed: {} }; let completionStep = directions.length;
  for (let step = 0; step < directions.length; step += 1) {
    snapshot = simulateFold(snapshot, directions[step]);
    if (!snapshot || hasOverflow(snapshot.cells)) break;
    if (goalsMet(snapshot.packed, goals)) { completionStep = step + 1; break; }
  }
  const solution = directions.slice(0, completionStep);
  const margin = [2, 1, 1, 0, 0][chapterIndex];
  const config = {
    name: `${STALL_NAMES[Math.floor((levelNumber - 1) / 10) % STALL_NAMES.length]} · ${CHALLENGE_NAMES[(levelNumber - 1) % CHALLENGE_NAMES.length]}`,
    rows, cols, folds: solution.length + margin, goals, items, solution, blockedDirection
  };
  if (validateLevelConfig(config)) return config;
  if (attempt < 30) return createGeneratedLevel(levelNumber, attempt + 1);
  throw new Error(`Unable to generate solvable level ${levelNumber}`);
}

function createCampaign() {
  const levels = INTRO_LEVELS.map((level) => ({ ...level, goals: { ...level.goals }, items: level.items.map((item) => [...item]), solution: [...level.solution] }));
  for (let number = levels.length + 1; number <= 100; number += 1) levels.push(createGeneratedLevel(number));
  return levels.map((level, index) => ({ ...level, chapter: chapterIndexForLevel(index + 1) }));
}

function loadUnlocked() {
  try { return Math.max(1, Math.min(100, Number(window.localStorage?.getItem("fold-unlocked")) || 1)); }
  catch { return 1; }
}

function saveUnlocked() {
  try { window.localStorage?.setItem("fold-unlocked", String(state.unlocked)); }
  catch { /* Progress remains available for the current session. */ }
}

function loadStars() {
  try {
    const saved = JSON.parse(window.localStorage?.getItem("fold-stars-v1") || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch { return {}; }
}

function saveStars() {
  try { window.localStorage?.setItem("fold-stars-v1", JSON.stringify(state.stars)); }
  catch { /* Star progress remains available for the current session. */ }
}

function mergeItems(target, source, packed, packedNow) {
  target.push(...source);
  let matched = true;
  while (matched) {
    matched = false;
    for (let first = 0; first < target.length; first += 1) {
      for (let second = first + 1; second < target.length; second += 1) {
        const recipeId = recipeLookup.get(recipeKey([target[first], target[second]]));
        if (!recipeId) continue;
        target.splice(second, 1); target.splice(first, 1);
        packed[recipeId] = (packed[recipeId] || 0) + 1;
        packedNow.push(recipeId); matched = true; break;
      }
      if (matched) break;
    }
  }
}

function canFold(snapshot, direction) {
  if (direction === "left" || direction === "right") return snapshot.cols > 2;
  return snapshot.rows > 2;
}

function simulateFold(snapshot, direction) {
  if (!DIRECTIONS.includes(direction) || !canFold(snapshot, direction)) return null;
  const next = { rows: snapshot.rows, cols: snapshot.cols, cells: cloneCells(snapshot.cells), packed: { ...snapshot.packed }, packedNow: [] };
  if (direction === "left") {
    for (let row = 0; row < next.rows; row += 1) { mergeItems(next.cells[row][1], next.cells[row][0], next.packed, next.packedNow); next.cells[row].shift(); }
    next.cols -= 1;
  } else if (direction === "right") {
    for (let row = 0; row < next.rows; row += 1) { mergeItems(next.cells[row][next.cols - 2], next.cells[row][next.cols - 1], next.packed, next.packedNow); next.cells[row].pop(); }
    next.cols -= 1;
  } else if (direction === "top") {
    for (let col = 0; col < next.cols; col += 1) mergeItems(next.cells[1][col], next.cells[0][col], next.packed, next.packedNow);
    next.cells.shift(); next.rows -= 1;
  } else {
    for (let col = 0; col < next.cols; col += 1) mergeItems(next.cells[next.rows - 2][col], next.cells[next.rows - 1][col], next.packed, next.packedNow);
    next.cells.pop(); next.rows -= 1;
  }
  return next;
}

function goalsComplete(packed, levelIndex = state.level) { return Object.entries(LEVELS[levelIndex].goals).every(([id, count]) => (packed[id] || 0) >= count); }
function hasOverflow(cells) { return cells.some((row) => row.some((cell) => cell.length > 3)); }
function snapshotKey(snapshot) {
  const cells = snapshot.cells.map((row) => row.map((cell) => [...cell].sort().join(".")).join(",")).join("/");
  const packed = Object.keys(RECIPES).map((id) => snapshot.packed[id] || 0).join(",");
  return `${snapshot.rows}x${snapshot.cols}|${cells}|${packed}`;
}

function findSolution(snapshot, levelIndex, maxDepth) {
  if (goalsComplete(snapshot.packed, levelIndex)) return [];
  const queue = [{ ...snapshot, cells: cloneCells(snapshot.cells), packed: { ...snapshot.packed }, path: [] }];
  const visited = new Set([snapshotKey(snapshot)]);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    if (current.path.length >= maxDepth) continue;
    for (const direction of DIRECTIONS) {
      if (LEVELS[levelIndex].blockedDirection === direction) continue;
      const next = simulateFold(current, direction);
      if (!next || hasOverflow(next.cells)) continue;
      const path = [...current.path, direction];
      if (goalsComplete(next.packed, levelIndex)) return path;
      const key = snapshotKey(next);
      if (visited.has(key)) continue;
      visited.add(key); queue.push({ ...next, path });
    }
  }
  return null;
}

function canUseFold(direction, levelIndex = state.level) {
  return LEVELS[levelIndex].blockedDirection !== direction;
}

function levelSnapshot(index) {
  const config = LEVELS[index]; const cells = emptyGrid(config.rows, config.cols);
  config.items.forEach(([row, col, type]) => cells[row][col].push(type));
  return { rows: config.rows, cols: config.cols, cells, packed: {} };
}

function toolAllowance(chapterIndex) { return chapterIndex === 4 ? 1 : 2; }
function starGlyphs(count) { return `${"★".repeat(count)}${"☆".repeat(3 - count)}`; }
function calculateStars() {
  const level = LEVELS[state.level];
  let stars = 1;
  if (state.foldsUsed <= level.solution.length) stars = 2;
  const noUndo = state.undoUsed === 0; const noHints = state.hintsUsed === 0;
  const masterRules = [noHints, state.maxCombo >= 2, noUndo, noUndo && noHints, state.maxCombo >= 2 && noUndo && noHints];
  if (stars === 2 && masterRules[level.chapter]) stars = 3;
  return stars;
}

function renderChapter() {
  const level = LEVELS[state.level]; const chapter = CHAPTERS[level.chapter]; const start = level.chapter * 20;
  const unlockedInChapter = Math.max(0, Math.min(20, state.unlocked - start));
  const earned = Array.from({ length: 20 }, (_, offset) => state.stars[start + offset] || 0).reduce((total, stars) => total + stars, 0);
  $("#chapterNumber").textContent = chapter.number;
  $("#chapterName").textContent = chapter.name;
  $("#chapterProgress").textContent = `${unlockedInChapter}/20`;
  $("#chapterStars").textContent = `${earned}/60 ★`;
  $("#mechanicText").textContent = level.blockedDirection ? `禁用${DIRECTION_LABELS[level.blockedDirection]}` : chapter.mechanic;
  $("#mechanicText").title = `三星条件：${chapter.starRule}`;
}

function createLevel(index) {
  const normalized = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const config = LEVELS[normalized]; const fresh = levelSnapshot(normalized);
  state.runId += 1; state.level = normalized; state.rows = fresh.rows; state.cols = fresh.cols; state.cells = fresh.cells;
  const tools = toolAllowance(config.chapter);
  state.foldsLeft = config.folds; state.foldsUsed = 0; state.packed = {}; state.history = []; state.moves = []; state.combo = 0; state.maxCombo = 0; state.undo = tools; state.hints = tools; state.undoUsed = 0; state.hintsUsed = 0; state.locked = false;
  pointerStart = null; $("#stallName").textContent = config.name; $("#modal").hidden = true; renderLevelSelect();
  clearPreview(); renderChapter(); render();
  if (config.hint) window.setTimeout(() => highlightEdge(config.hint), 450);
}

function renderLevelSelect() {
  const select = $("#levelSelect");
  select.innerHTML = CHAPTERS.map((chapter, chapterIndex) => {
    const options = LEVELS.slice(chapterIndex * 20, chapterIndex * 20 + 20).map((level, offset) => {
      const index = chapterIndex * 20 + offset; const stars = state.stars[index] || 0;
      return `<option value="${index}" ${index + 1 > state.unlocked ? "disabled" : ""}>${index + 1}. ${stars ? starGlyphs(stars) : "未完成"}</option>`;
    }).join("");
    return `<optgroup label="${chapter.number} · ${chapter.name}">${options}</optgroup>`;
  }).join("");
  select.value = String(state.level);
  select.disabled = state.locked;
}

function render() {
  cloth.innerHTML = ""; cloth.className = "cloth";
  cloth.style.gridTemplateColumns = `repeat(${state.cols}, 1fr)`; cloth.style.gridTemplateRows = `repeat(${state.rows}, 1fr)`;
  state.cells.forEach((row, rowIndex) => row.forEach((items, colIndex) => {
    const cell = document.createElement("div"); cell.className = "cloth-cell"; cell.dataset.row = rowIndex; cell.dataset.col = colIndex;
    const holder = document.createElement("div"); holder.className = "cell-items";
    items.slice(0, 3).forEach((type) => { const item = document.createElement("span"); item.className = "food-item"; item.title = ITEMS[type].name; item.setAttribute("aria-label", ITEMS[type].name); item.innerHTML = itemSvg(type); holder.appendChild(item); });
    if (items.length > 1) { const count = document.createElement("b"); count.className = "stack-count"; count.textContent = items.length; holder.appendChild(count); }
    cell.appendChild(holder); cloth.appendChild(cell);
  }));
  renderOrders(); renderPacked(); renderControls();
}

function renderOrders() {
  const goals = LEVELS[state.level].goals;
  $("#recipeList").innerHTML = Object.entries(goals).map(([id, target]) => { const recipe = RECIPES[id]; const done = state.packed[id] || 0; return `<div class="recipe-chip ${done >= target ? "complete" : ""}"><div class="recipe-icons">${recipe.items.map(itemSvg).join("")}</div><span>${recipe.name}<b>${done}/${target}</b></span></div>`; }).join("");
  $("#foldsValue").textContent = state.foldsLeft;
}

function renderPacked() {
  const bags = [];
  Object.entries(state.packed).forEach(([id, count]) => { for (let bag = 0; bag < count; bag += 1) bags.push(`<span class="bag" title="${RECIPES[id].name}">${itemSvg(RECIPES[id].icon)}</span>`); });
  $("#packedBags").innerHTML = bags.join(""); $("#packedTotal").textContent = bags.length;
}

function renderControls() {
  $("#undoCount").textContent = state.undo; $("#hintCount").textContent = state.hints;
  $("#undoButton").disabled = state.undo <= 0 || !state.history.length || state.locked; $("#hintButton").disabled = state.hints <= 0 || state.locked;
  $("#levelSelect").disabled = state.locked;
  for (const direction of DIRECTIONS) document.querySelector(`[data-fold="${direction}"]`).disabled = state.foldsLeft <= 0 || state.locked || !canFold(state, direction) || !canUseFold(direction);
}

function saveHistory() { state.history.push({ rows: state.rows, cols: state.cols, cells: cloneCells(state.cells), foldsLeft: state.foldsLeft, foldsUsed: state.foldsUsed, packed: { ...state.packed }, moves: [...state.moves], combo: state.combo, maxCombo: state.maxCombo }); }
function markFoldSource(direction) {
  [...cloth.children].forEach((cell) => { const row = Number(cell.dataset.row); const col = Number(cell.dataset.col); const source = (direction === "left" && col === 0) || (direction === "right" && col === state.cols - 1) || (direction === "top" && row === 0) || (direction === "bottom" && row === state.rows - 1); if (source) cell.classList.add("fold-source"); });
}

function fold(direction) {
  if (state.locked || state.foldsLeft <= 0 || !canUseFold(direction)) return false;
  const result = simulateFold(state, direction); if (!result) return false;
  saveHistory(); state.locked = true; clearPreview(); renderControls(); markFoldSource(direction); cloth.classList.add(`fold-${direction}`); beep(380, 0.09);
  const runId = state.runId;
  window.setTimeout(() => { if (runId !== state.runId) return; applyFoldResult(result, direction); state.locked = false; render(); checkResult(); }, 430);
  return true;
}

function applyFoldResult(result, direction) {
  state.rows = result.rows; state.cols = result.cols; state.cells = result.cells; state.packed = result.packed; state.foldsLeft -= 1; state.foldsUsed += 1;
  state.moves.push(direction);
  if (result.packedNow.length) { state.combo = result.packedNow.length; state.maxCombo = Math.max(state.maxCombo, state.combo); showToast(state.combo > 1 ? `连锁打包 ×${state.combo}` : RECIPES[result.packedNow[0]].name); beep(720 + state.combo * 80, 0.16); } else state.combo = 0;
}

function checkResult() { if (goalsComplete(state.packed)) showModal(true); else if (hasOverflow(state.cells)) showModal(false, "mixed"); else if (state.foldsLeft <= 0) showModal(false, "folds"); }
function showModal(won, reason = "") {
  state.locked = true; renderControls(); const isLast = state.level === LEVELS.length - 1;
  let earnedStars = 0;
  if (won) {
    earnedStars = calculateStars(); state.stars[state.level] = Math.max(state.stars[state.level] || 0, earnedStars); saveStars();
    state.unlocked = Math.max(state.unlocked, Math.min(LEVELS.length, state.level + 2)); saveUnlocked(); renderLevelSelect(); renderChapter();
  }
  $("#modalStamp").textContent = won ? "收摊完成" : "打包失败";
  $("#modalTitle").textContent = won ? (isLast ? "今晚，全部收好！" : "这一折，漂亮！") : reason === "mixed" ? "袋子混装了" : "折数用完了";
  $("#modalBody").textContent = won ? (isLast ? `${LEVELS.length}个摊位全部打包，明晚再见。` : "订单全部打包，今晚准时下班。") : reason === "mixed" ? "一个格子最多叠放三件未配对物品。" : "换一个折叠顺序，就能让食材在正确位置相遇。";
  $("#resultStars").textContent = won ? starGlyphs(earnedStars) : "☆☆☆";
  $("#resultStars").setAttribute("aria-label", won ? `本关获得${earnedStars}星` : "本关未获得星级");
  $("#resultFolds").textContent = state.foldsUsed; $("#resultCombo").textContent = `×${state.maxCombo}`;
  $("#modalPrimary").textContent = won ? (isLast ? "再玩一轮" : "下一摊") : "重新挑战"; $("#modalPrimary").dataset.action = won ? "next" : "restart"; $("#modal").hidden = false; beep(won ? 900 : 180, 0.22);
}

function undo() { if (state.undo <= 0 || !state.history.length || state.locked) return; const previous = state.history.pop(); Object.assign(state, previous, { cells: cloneCells(previous.cells), moves: [...previous.moves], undo: state.undo - 1, undoUsed: state.undoUsed + 1 }); render(); }
function hint() {
  if (state.hints <= 0 || state.locked) return;
  state.hints -= 1; state.hintsUsed += 1;
  const planned = LEVELS[state.level].solution;
  const followsPlan = state.moves.every((direction, index) => direction === planned[index]);
  const solution = followsPlan && planned[state.moves.length] ? [planned[state.moves.length]] : findSolution(state, state.level, Math.min(state.foldsLeft, 8));
  if (solution?.length) { highlightEdge(solution[0]); showToast(`${DIRECTION_LABELS[solution[0]]}这一折`); }
  else if (state.history.length && state.undo > 0) showToast("先撤回一步"); else showToast("重新挑战这摊");
  renderControls();
}
function highlightEdge(direction) { const className = `hint-${direction}`; frame.classList.add(className); window.setTimeout(() => frame.classList.remove(className), 1700); }
function showToast(text) { const toast = $("#toast"); toast.textContent = text; toast.classList.add("show"); window.setTimeout(() => toast.classList.remove("show"), 1200); }
function beep(frequency, duration) {
  if (!state.sound) return; const AudioContextClass = window.AudioContext || window.webkitAudioContext; if (!AudioContextClass) return;
  audioContext ||= new AudioContextClass(); const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain(); oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.035, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration); oscillator.connect(gain).connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
}

function edgeAt(rx, ry) {
  const candidates = []; if (rx < 0.24) candidates.push([rx, "left"]); if (rx > 0.76) candidates.push([1 - rx, "right"]); if (ry < 0.24) candidates.push([ry, "top"]); if (ry > 0.76) candidates.push([1 - ry, "bottom"]);
  candidates.sort((first, second) => first[0] - second[0]); return candidates[0]?.[1] || null;
}
function dragDistance(direction, dx, dy) { if (direction === "left") return dx; if (direction === "right") return -dx; if (direction === "top") return dy; return -dy; }
function clearPreview() { DIRECTIONS.forEach((direction) => cloth.classList.remove(`preview-${direction}`)); }

cloth.addEventListener("pointerdown", (event) => {
  if (state.locked) return; const rect = cloth.getBoundingClientRect(); const rx = (event.clientX - rect.left) / rect.width; const ry = (event.clientY - rect.top) / rect.height; const direction = edgeAt(rx, ry);
  if (!direction || !canFold(state, direction) || !canUseFold(direction)) return; pointerStart = { x: event.clientX, y: event.clientY, direction }; cloth.setPointerCapture(event.pointerId);
});
cloth.addEventListener("pointermove", (event) => { if (!pointerStart) return; const distance = dragDistance(pointerStart.direction, event.clientX - pointerStart.x, event.clientY - pointerStart.y); clearPreview(); if (distance > 10) cloth.classList.add(`preview-${pointerStart.direction}`); });
cloth.addEventListener("pointerup", (event) => { if (!pointerStart) return; const { direction, x, y } = pointerStart; pointerStart = null; clearPreview(); if (dragDistance(direction, event.clientX - x, event.clientY - y) > 35) fold(direction); });
cloth.addEventListener("pointercancel", () => { pointerStart = null; clearPreview(); });

document.querySelectorAll("[data-fold]").forEach((button) => button.addEventListener("click", () => fold(button.dataset.fold)));
$("#undoButton").addEventListener("click", undo); $("#hintButton").addEventListener("click", hint); $("#restartButton").addEventListener("click", () => createLevel(state.level));
$("#levelSelect").addEventListener("change", (event) => createLevel(Number(event.currentTarget.value)));
$("#soundButton").addEventListener("click", (event) => { state.sound = !state.sound; event.currentTarget.textContent = state.sound ? "♪" : "×"; event.currentTarget.setAttribute("aria-pressed", String(state.sound)); });
$("#modalPrimary").addEventListener("click", (event) => createLevel(event.currentTarget.dataset.action === "next" ? state.level + 1 : state.level)); $("#modalSecondary").addEventListener("click", () => createLevel(state.level));

window.__foldGame = {
  levels: LEVELS, chapters: CHAPTERS, recipes: RECIPES, createLevel, fold, findSolution, simulateFold, calculateStars, validateLevel(index) { return validateLevelConfig(LEVELS[index]); },
  solveLevel(index) { const normalized = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length; return findSolution(levelSnapshot(normalized), normalized, LEVELS[normalized].folds); },
  getState() { return { ...state, cells: cloneCells(state.cells), packed: { ...state.packed }, stars: { ...state.stars } }; }
};

const requested = Number(new URLSearchParams(window.location.search).get("level"));
if (Number.isInteger(requested) && requested > 0 && requested <= LEVELS.length) { state.unlocked = Math.max(state.unlocked, requested); saveUnlocked(); }
createLevel(Number.isInteger(requested) && requested > 0 && requested <= LEVELS.length ? requested - 1 : state.unlocked - 1);
