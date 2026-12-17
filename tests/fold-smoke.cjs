const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class FakeClassList {
  constructor(element) { this.element = element; this.values = new Set(); }
  add(...names) { names.forEach((name) => this.values.add(name)); this.sync(); }
  remove(...names) { names.forEach((name) => this.values.delete(name)); this.sync(); }
  sync() { this.element.className = [...this.values].join(" "); }
}

class FakeElement {
  constructor() {
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.className = "";
    this.textContent = "";
    this.hidden = true;
    this.disabled = false;
    this.listeners = {};
    this.classList = new FakeClassList(this);
  }
  set innerHTML(value) { this._innerHTML = value; if (!value) this.children = []; }
  get innerHTML() { return this._innerHTML || ""; }
  appendChild(child) { this.children.push(child); }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  setAttribute(name, value) { this[name] = value; }
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 400 }; }
}

function loadGame(level = 1) {
  const elements = new Map();
  const edges = new Map(["left", "right", "top", "bottom"].map((direction) => {
    const element = new FakeElement(); element.dataset.fold = direction; return [direction, element];
  }));
  const querySelector = (selector) => {
    const edge = selector.match(/^\[data-fold="(left|right|top|bottom)"\]$/);
    if (edge) return edges.get(edge[1]);
    if (!elements.has(selector)) elements.set(selector, new FakeElement());
    return elements.get(selector);
  };
  const window = {
    location: { search: `?level=${level}` },
    setTimeout(callback) { callback(); }
  };
  const context = vm.createContext({
    console,
    Map,
    Set,
    URLSearchParams,
    document: {
      querySelector,
      querySelectorAll(selector) { return selector === "[data-fold]" ? [...edges.values()] : []; },
      createElement() { return new FakeElement(); }
    },
    window
  });
  const source = fs.readFileSync(path.join(__dirname, "..", "fold-game.js"), "utf8");
  vm.runInContext(source, context);
  return { game: window.__foldGame, elements, edges };
}

const { game, elements } = loadGame(1);
const validLevels = game.levels.map((level, index) => game.validateLevel(index));
const html = fs.readFileSync(path.join(__dirname, "..", "fold.html"), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

assert.equal(game.levels.length, 100);
assert.ok(validLevels.every(Boolean), "every level must pass its stored solution");
assert.ok(game.levels.every((level) => level.solution.length <= level.folds));
assert.equal(new Set(ids).size, ids.length, "SVG and interface ids must be unique");
assert.deepEqual([...game.levels[0].solution], ["left"]);
assert.equal(elements.get("#levelSelect").value, "0");
assert.ok(elements.get("#levelSelect").innerHTML.includes("第 100 / 100 摊"));

const cloth = elements.get("#cloth");
cloth.listeners.pointerdown({ clientX: 5, clientY: 200, pointerId: 1 });
cloth.listeners.pointermove({ clientX: 60, clientY: 200 });
cloth.listeners.pointerup({ clientX: 60, clientY: 200 });
const won = game.getState();
assert.equal(won.packed.spicy, 2);
assert.equal(won.foldsUsed, 1);
assert.equal(won.unlocked, 2);
assert.equal(elements.get("#modal").hidden, false);
assert.equal(elements.get("#modalTitle").textContent, "这一折，漂亮！");

game.createLevel(1);
const before = game.getState();
game.fold("top");
const after = game.getState();
assert.equal(after.rows, before.rows - 1);
assert.equal(after.packed.veggie, 2);

game.createLevel(99);
const finalLevel = game.getState();
assert.equal(finalLevel.level, 99);
assert.ok(finalLevel.rows >= 7 && finalLevel.cols >= 7);

console.log(`Fold checks passed: ${validLevels.length} solvable levels, including generated level 100.`);
