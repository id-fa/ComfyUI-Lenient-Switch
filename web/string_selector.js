// Frontend for the "String Selector (GUI)" node (Python class StringSelectorGUI).
//
// Registers the custom widget type LENIENT_STRING_SELECTOR via getCustomWidgets
// (a first-class declared input widget, so the Vue / Nodes-2.0 renderer keeps
// it across rebuilds — same approach as simple_selector_group_bypass.js).
//
//   [ current choice            v ] [ edit ]   <- click: choice list / editor
//   value preview (dim)
//
// The widget value is a JSON string
//   {"text": raw list, "mode": "item"|"passthrough"|"empty",
//    "index": n, "label": "...", "value": "..."}
// `text` is the raw editor content; `label`/`value` are the already-resolved
// selected entry. THIS FILE IS THE ONLY PARSER of the list syntax — Python just
// reads mode/label/value (and turns a literal \n in value into a newline).
//
// List syntax (one choice per line, blank lines dropped):
//   text            value "text", label = the text
//   [label]text     value "text", label "label"
//   []text          value "text" verbatim (escape for text starting with "[")
//   // text         commented out (not offered)
import { app } from "../../scripts/app.js";

const WIDGET_TYPE = "LENIENT_STRING_SELECTOR"; // the registered input type
const WIDGET_KIND = "lenient_string_selector"; // the widget instance's .type
const MODE_EMPTY = "empty";
const MODE_PASS = "passthrough";
const MODE_ITEM = "item";
const TEXT_EMPTY = "(empty string)";
const TEXT_PASS = "(passthrough: input_string)";
const ROW_H = 26; // dropdown + edit button
const PREVIEW_H = 18; // dim value preview under it
const MARGIN = 15;
const EDIT_W = 44;
const EDIT_GAP = 6;

// Right margin: the Vue / Nodes-2.0 per-widget canvas starts at node x=0 and is
// already ~24px narrower than the node, so adding MARGIN there looks lopsided.
function rightMargin() {
  return globalThis.LiteGraph?.vueNodesMode ? 0 : MARGIN;
}

// ----- list syntax ------------------------------------------------------------

function parseItems(text) {
  const items = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    const m = /^\[([^\]]*)\](.*)$/.exec(line);
    if (m) items.push({ label: m[1].trim(), value: m[2].trim() });
    else items.push({ label: "", value: line });
  }
  return items;
}

function itemName(it) {
  return it.label || it.value || TEXT_EMPTY;
}

// ----- widget value (JSON) ----------------------------------------------------

function parseValue(v) {
  let d = null;
  try {
    d = typeof v === "string" ? JSON.parse(v) : v;
  } catch (_) {
    d = null;
  }
  if (!d || typeof d !== "object") d = {};
  let mode = String(d.mode ?? MODE_EMPTY).toLowerCase();
  if (mode !== MODE_ITEM && mode !== MODE_PASS) mode = MODE_EMPTY;
  return {
    text: typeof d.text === "string" ? d.text : "",
    mode,
    index: Number.isInteger(d.index) ? d.index : -1,
    label: typeof d.label === "string" ? d.label : "",
    value: typeof d.value === "string" ? d.value : "",
  };
}

function selectItem(st, items, i) {
  st.mode = MODE_ITEM;
  st.index = i;
  st.label = items[i].label;
  st.value = items[i].value;
}

function selectSpecial(st, mode) {
  st.mode = mode;
  st.index = -1;
  st.label = "";
  st.value = "";
}

// After the list text changed: keep the selection on "the same" entry.
// Same label+value > same label > same value > same line position (only when
// the number of entries is unchanged, i.e. an in-place edit) > (empty string).
function reselect(st, oldCount, items) {
  if (st.mode !== MODE_ITEM) return;
  const same = (it) => it.label === st.label && it.value === st.value;
  let i = items[st.index] && same(items[st.index]) ? st.index : -1;
  if (i < 0) i = items.findIndex(same);
  if (i < 0 && st.label) i = items.findIndex((it) => it.label === st.label);
  if (i < 0) i = items.findIndex((it) => it.value === st.value);
  if (i < 0 && items.length === oldCount && items[st.index]) i = st.index;
  if (i < 0) selectSpecial(st, MODE_EMPTY);
  else selectItem(st, items, i);
}

function redraw(node, widget) {
  // Vue: per-widget canvas repaints via triggerDraw(); classic: setDirtyCanvas.
  widget?.triggerDraw?.();
  node.setDirtyCanvas?.(true, true);
  app.graph?.setDirtyCanvas?.(true, true);
}

function commitValue(node, widget, st) {
  widget.value = JSON.stringify(st);
  if (typeof widget.callback === "function") widget.callback(widget.value);
  redraw(node, widget);
}

// ----- DOM popups (choice list / list editor) ---------------------------------

let closePopup = null; // closes the currently open popup, if any

function el(tag, style, props) {
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (props) Object.assign(e, props);
  return e;
}

const FIELD_STYLE = {
  background: "var(--comfy-input-bg, #222)",
  color: "var(--input-text, #ddd)",
  border: "1px solid var(--border-color, #4e4e4e)",
  borderRadius: "4px",
  padding: "4px 6px",
  font: "inherit",
  boxSizing: "border-box",
};

// Shared shell: a fixed-position panel near the click, closed by Escape (and,
// optionally, by a pointerdown outside). Returns { root, close }.
function openPopup(event, style, { closeOnOutside, onEnter }) {
  closePopup?.();
  const root = el("div", {
    position: "fixed",
    zIndex: "10000",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "8px",
    background: "var(--comfy-menu-bg, #353535)",
    color: "var(--input-text, #ddd)",
    border: "1px solid var(--border-color, #4e4e4e)",
    borderRadius: "6px",
    boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
    font: "12px Arial, sans-serif",
    ...style,
  });
  const onOutside = (e) => {
    if (!root.contains(e.target)) close();
  };
  const close = () => {
    document.removeEventListener("pointerdown", onOutside, true);
    root.remove();
    if (closePopup === close) closePopup = null;
  };
  root.addEventListener("keydown", (e) => {
    e.stopPropagation(); // keep ComfyUI's canvas shortcuts (Delete etc.) out
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Enter" && onEnter?.(e)) {
      e.preventDefault();
    }
  });
  // Don't let events inside the popup reach the canvas / ComfyUI's handlers.
  for (const t of [
    "pointerdown", "mousedown", "wheel", "dblclick", "keyup", "copy", "cut", "paste",
  ]) {
    root.addEventListener(t, (e) => e.stopPropagation());
  }
  document.body.append(root);
  closePopup = close;

  const place = () => {
    const r = root.getBoundingClientRect();
    const cx = event?.clientX ?? window.innerWidth / 2;
    const cy = event?.clientY ?? window.innerHeight / 2;
    const x = Math.max(8, Math.min(cx - 20, window.innerWidth - r.width - 8));
    const y = Math.max(8, Math.min(cy + 12, window.innerHeight - r.height - 8));
    root.style.left = `${x}px`;
    root.style.top = `${y}px`;
  };
  // Defer: the opening click must not count as an outside click, and the
  // canvas would steal the focus back within the same event.
  const afterOpen = (fn) =>
    setTimeout(() => {
      if (closePopup !== close) return;
      if (closeOnOutside) document.addEventListener("pointerdown", onOutside, true);
      fn?.();
    }, 0);
  return { root, close, place, afterOpen };
}

function openChoiceMenu(node, widget, event) {
  const st0 = parseValue(widget.value);
  const items = parseItems(st0.text);
  const { root, close, place, afterOpen } = openPopup(
    event,
    { width: "260px", maxHeight: "60vh", overflowY: "auto", gap: "1px", padding: "4px" },
    { closeOnOutside: true }
  );

  let currentRow = null;
  const addRow = (name, sub, isCurrent, dim, pick) => {
    const row = el("div", {
      display: "flex",
      gap: "8px",
      alignItems: "baseline",
      padding: "4px 8px",
      borderRadius: "4px",
      cursor: "pointer",
      flex: "0 0 auto",
      background: isCurrent ? "rgba(58,122,254,0.35)" : "transparent",
    });
    row.tabIndex = 0;
    const a = el(
      "span",
      {
        flex: sub ? "0 1 auto" : "1 1 auto",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        opacity: dim ? "0.7" : "1",
        fontStyle: dim ? "italic" : "normal",
      },
      { textContent: name }
    );
    row.append(a);
    if (sub) {
      row.append(
        el(
          "span",
          {
            flex: "1 1 0",
            minWidth: "0",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            opacity: "0.5",
          },
          { textContent: sub }
        )
      );
    }
    row.title = sub ? `${name}\n${sub}` : name;
    row.addEventListener("pointerenter", () => {
      if (!isCurrent) row.style.background = "rgba(255,255,255,0.1)";
    });
    row.addEventListener("pointerleave", () => {
      if (!isCurrent) row.style.background = "transparent";
    });
    const choose = () => {
      close();
      // Re-read at commit time; the list is the one this menu was built from.
      const st = parseValue(widget.value);
      pick(st);
      commitValue(node, widget, st);
    };
    row.addEventListener("click", choose);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choose();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const rows = [...root.querySelectorAll("div[tabindex]")];
        const j = rows.indexOf(row) + (e.key === "ArrowDown" ? 1 : -1);
        rows[Math.max(0, Math.min(rows.length - 1, j))]?.focus();
      }
    });
    root.append(row);
    if (isCurrent) currentRow = row;
  };

  addRow(TEXT_EMPTY, "", st0.mode === MODE_EMPTY, true, (st) =>
    selectSpecial(st, MODE_EMPTY)
  );
  addRow(TEXT_PASS, "", st0.mode === MODE_PASS, true, (st) =>
    selectSpecial(st, MODE_PASS)
  );
  root.append(
    el("div", {
      flex: "0 0 auto",
      height: "1px",
      margin: "3px 0",
      background: "var(--border-color, #4e4e4e)",
    })
  );
  if (!items.length) {
    root.append(
      el(
        "div",
        { padding: "4px 8px", opacity: "0.5" },
        { textContent: "no choices yet — press 'edit'" }
      )
    );
  }
  items.forEach((it, i) => {
    addRow(
      itemName(it),
      it.label ? it.value : "",
      st0.mode === MODE_ITEM && st0.index === i,
      !it.label && !it.value,
      (st) => selectItem(st, items, i)
    );
  });

  place();
  afterOpen(() => {
    (currentRow || root.querySelector("div[tabindex]"))?.focus();
    currentRow?.scrollIntoView({ block: "nearest" });
  });
}

function openEditor(node, widget, event) {
  const st0 = parseValue(widget.value);
  let commit = () => {};
  // No close-on-outside here: a stray click must not throw the typed list away.
  const { root, close, place, afterOpen } = openPopup(
    event,
    { width: "440px", maxWidth: "calc(100vw - 16px)" },
    { closeOnOutside: false, onEnter: (e) => (e.ctrlKey || e.metaKey) && (commit(), true) }
  );

  const title = el("div", { opacity: "0.8" }, { textContent: "String Selector — choices" });
  const area = el(
    "textarea",
    {
      ...FIELD_STYLE,
      width: "100%",
      height: "240px",
      minHeight: "80px",
      maxHeight: "70vh",
      resize: "vertical",
      font: "12px Consolas, Menlo, monospace",
      whiteSpace: "pre",
      overflow: "auto",
    },
    {
      value: st0.text,
      spellcheck: false,
      placeholder: "one choice per line\n[label]text with a label\n// hidden line",
    }
  );
  area.wrap = "off";
  const hint = el(
    "div",
    { opacity: "0.6", lineHeight: "1.5" },
    {
      textContent:
        "1 line = 1 choice (blank lines ignored) · [label]text · // = hidden · " +
        "\\n = line break in the output · Ctrl+Enter = OK · Esc = cancel",
    }
  );
  const buttons = el("div", { display: "flex", gap: "4px", justifyContent: "flex-end" });
  const btnStyle = { ...FIELD_STYLE, cursor: "pointer", padding: "4px 12px" };
  const cancel = el("button", btnStyle, { type: "button", textContent: "Cancel" });
  const ok = el("button", btnStyle, { type: "button", textContent: "OK" });
  buttons.append(cancel, ok);
  root.append(title, area, hint, buttons);

  commit = () => {
    const text = area.value.replace(/\r\n?/g, "\n");
    close();
    const st = parseValue(widget.value);
    const oldCount = parseItems(st.text).length;
    st.text = text;
    reselect(st, oldCount, parseItems(text));
    commitValue(node, widget, st);
  };
  ok.addEventListener("click", commit);
  cancel.addEventListener("click", close);

  place();
  afterOpen(() => {
    area.focus();
    // Caret at the start: with no-wrap lines, a caret at the end would open
    // the editor scrolled far to the right.
    area.setSelectionRange(0, 0);
    area.scrollLeft = 0;
    area.scrollTop = 0;
  });
}

// ----- the custom widget ------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function fitText(ctx, text, maxW) {
  if (maxW <= 0) return "";
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + "…";
}

// What a click at widget-local (x, y) hits: "menu", "edit" or null.
function hitAt(widget, node, x, y) {
  if (y < 0 || y >= ROW_H) return null;
  const width = widget._drawWidth || node.size[0];
  const right = width - rightMargin();
  if (x < MARGIN || x > right) return null;
  return x >= right - EDIT_W - EDIT_GAP / 2 ? "edit" : "menu";
}

function act(node, widget, hit, event) {
  if (hit === "edit") openEditor(node, widget, event);
  else if (hit === "menu") openChoiceMenu(node, widget, event);
}

function makeWidget(node, name, defaultValue) {
  const widget = {
    name,
    type: WIDGET_KIND,
    value: defaultValue, // JSON string; serializes to Python as the input value
    computeSize() {
      return [240, ROW_H + PREVIEW_H];
    },
    draw(ctx, n, width, y) {
      this._drawWidth = width;
      const st = parseValue(this.value);
      let name;
      let preview;
      let special = false;
      if (st.mode === MODE_PASS) {
        name = TEXT_PASS;
        preview = "→ forwards input_string";
        special = true;
      } else if (st.mode === MODE_ITEM) {
        name = itemName(st);
        preview = st.value === "" ? TEXT_EMPTY : st.value.replaceAll("\\n", " ⏎ ");
        special = !st.label && !st.value;
      } else {
        name = TEXT_EMPTY;
        preview = "";
        special = true;
      }

      const h = ROW_H - 4;
      const top = y + 2;
      const mid = top + h / 2;
      const editX = width - rightMargin() - EDIT_W;
      const boxW = editX - EDIT_GAP - MARGIN;
      ctx.save();
      ctx.textBaseline = "middle";
      ctx.lineWidth = 1;

      // dropdown box
      ctx.fillStyle = "#1e1e1e";
      ctx.strokeStyle = "#555";
      roundRect(ctx, MARGIN, top, boxW, h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = special ? "italic 12px Arial" : "12px Arial";
      ctx.textAlign = "left";
      ctx.fillStyle = special ? "#999" : "#eee";
      ctx.fillText(fitText(ctx, name, boxW - 30), MARGIN + 8, mid);
      ctx.font = "10px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = "#aaa";
      ctx.fillText("▼", MARGIN + boxW - 11, mid + 1);

      // edit button
      ctx.fillStyle = "#333";
      ctx.strokeStyle = "#666";
      roundRect(ctx, editX, top, EDIT_W, h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = "12px Arial";
      ctx.fillStyle = "#ddd";
      ctx.fillText("edit", editX + EDIT_W / 2, mid);

      // value preview
      if (preview) {
        ctx.font = "11px Arial";
        ctx.textAlign = "left";
        ctx.fillStyle = "#888";
        ctx.fillText(
          fitText(ctx, preview, width - MARGIN - rightMargin() - 8),
          MARGIN + 4,
          y + ROW_H + PREVIEW_H / 2 - 1
        );
      }
      ctx.restore();
    },
    // Classic litegraph: onPointerDown is checked first; wire the CanvasPointer.
    // In Vue / Nodes 2.0 graph_mouse is stale here — leave it to `mouse`.
    onPointerDown(pointer, n, canvas) {
      if (globalThis.LiteGraph?.vueNodesMode) return false;
      const gm = (canvas && canvas.graph_mouse) || app.canvas?.graph_mouse;
      if (!gm) return false;
      const top = typeof this.y === "number" ? this.y : this.last_y ?? 0;
      const hit = hitAt(this, n, gm[0] - n.pos[0], gm[1] - n.pos[1] - top);
      if (!hit) return false;
      pointer.onClick = (e) => act(n, this, hit, e || pointer.eDown);
      return true;
    },
    // Vue / Nodes 2.0: the per-widget canvas forwards events to widget.mouse
    // with a NODE-relative pos; the reliable coords arrive on pointer UP.
    mouse(event, pos, n) {
      const t = event.type;
      if (t !== "pointerup" && t !== "mouseup" && t !== "click") return false;
      const top = typeof this.y === "number" ? this.y : this.last_y ?? 0;
      const hit = hitAt(this, n, pos[0], pos[1] - top);
      if (!hit) return false;
      act(n, this, hit, event);
      return true;
    },
  };
  node.addCustomWidget(widget);
  return widget;
}

// ----- registration -----------------------------------------------------------

app.registerExtension({
  name: "LenientSwitch.StringSelector",
  getCustomWidgets() {
    return {
      [WIDGET_TYPE](node, inputName, inputData) {
        const def =
          (inputData && inputData[1] && inputData[1].default) ||
          JSON.stringify({ text: "", mode: MODE_EMPTY, index: -1, label: "", value: "" });
        const widget = makeWidget(node, inputName, def);
        return { widget };
      },
    };
  },
});
