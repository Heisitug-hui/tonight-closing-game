const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class FakeElement {
  constructor() {
    this.children = [];
    this.style = { setProperty(name, value) { this[name] = value; } };
    this.dataset = {};
    this.className = "";
    this.textContent = "";
    this.innerHTML = "";
    this.hidden = true;
    this.disabled = false;
    this.classList = { add() {}, remove() {} };
  }

  appendChild(child) { this.children.push(child); }
  addEventListener() {}
  setAttribute() {}
  querySelector() { return null; }
}

function loadLevel(level) {
  const elements = new Map();
  const getElement = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new FakeElement());
    return elements.get(selector);
  };
  const context = vm.createContext({
    console,
    Date,
    Map,
    Math,
    URLSearchParams,
    document: {
      querySelector: getElement,
      createElement: () => new FakeElement()
    },
    window: {
      location: { search: `?level=${level}` },
      setInterval: () => 1,
      clearInterval() {},
      setTimeout(callback) { callback(); }
    }
  });
  const source = fs.readFileSync(path.join(__dirname, "..", "game.js"), "utf8");
  vm.runInContext(source, context);
  vm.runInContext("globalThis.gameSnapshot = { state, items: ITEMS, levels: LEVELS }", context);
  return { elements, snapshot: context.gameSnapshot };
}

const first = loadLevel(1);
assert.equal(first.elements.get("#levelValue").textContent, "01");
assert.equal(first.elements.get("#board").children.length, 36);
assert.equal(first.snapshot.state.tiles.length, 36);

const seventh = loadLevel(7);
assert.equal(seventh.elements.get("#levelValue").textContent, "07");
assert.equal(seventh.elements.get("#board").children.length, 72);
assert.equal(seventh.snapshot.state.tiles.length, 72);
assert.equal(new Set(seventh.snapshot.state.tiles.map((tile) => tile.type)).size, 9);
assert.equal(seventh.snapshot.state.tileSize, 14.1);
assert.ok(seventh.elements.get("#board").children.every((tile) => tile.innerHTML.includes("<svg")));
assert.ok(seventh.snapshot.state.tiles.some((tile) => tile.rotation !== 0));
assert.ok(seventh.snapshot.state.tiles.some((tile) => !Number.isInteger(tile.x) || !Number.isInteger(tile.y)));
assert.ok(seventh.snapshot.levels.every((level, index, levels) => index === 0 || level.types >= levels[index - 1].types));
assert.ok(seventh.snapshot.levels.filter((level) => level.time > 0).every((level, index, timed) => index === 0 || level.time <= timed[index - 1].time));

console.log("Smoke checks passed: levels 1 and 7 render with the expected board and artwork.");
