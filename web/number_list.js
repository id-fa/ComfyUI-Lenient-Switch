// Slot-count sync for the two number list nodes.
//
//   Numbers to List (Pack)    count = N  ->  inputs  value_1 .. value_N
//   List to Numbers (Unpack)  count = N  ->  outputs value_1 .. value_N
//
// Python (number_list_node.py) declares every slot up to MAX_SLOTS so the
// server knows them all; this extension only trims / restores the sockets so
// the node shows exactly `count` of them. `count` is a stock INT widget
// (declared `socketless`, so it can not be driven by a link) — there is no
// custom widget here, hence nothing renderer-specific: both the classic canvas
// and Vue / Nodes 2.0 pick up addInput / removeInput / addOutput / removeOutput.
//
// Invariants:
//   * Slot names are `value_<n>` (1-based) and stay in ascending order: extras
//     are removed from the end, missing ones appended in ascending order.
//   * Unpack's output index must equal the Python RETURN_TYPES index
//     (value_n -> index n-1), so outputs are only ever cut / grown at the tail.
//   * `syncSlots` is idempotent; it runs on creation, on `count` changes, and
//     after configure (load / paste / undo).
import { app } from "../../scripts/app.js";

const PACK = "NumberListPack";
const UNPACK = "NumberListUnpack";
const MAX_SLOTS = 16; // keep equal to MAX_SLOTS in number_list_node.py
const NUMBER_TYPE = "INT,FLOAT"; // keep equal to _NUMBER_TYPE in number_list_node.py
const SLOT_RE = /^value_(\d+)$/;

function slotNumber(slot) {
  const m = SLOT_RE.exec(slot?.name ?? "");
  return m ? Number(m[1]) : 0;
}

function countOf(node) {
  const w = (node.widgets || []).find((x) => x.name === "count");
  const n = Math.round(Number(w?.value));
  if (!Number.isFinite(n)) return null;
  return Math.max(1, Math.min(MAX_SLOTS, n));
}

function syncInputs(node, count) {
  let changed = false;
  for (let i = (node.inputs?.length ?? 0) - 1; i >= 0; i--) {
    if (slotNumber(node.inputs[i]) > count) {
      node.removeInput(i); // also drops the link
      changed = true;
    }
  }
  for (let n = 1; n <= count; n++) {
    const name = `value_${n}`;
    if (!(node.inputs || []).some((s) => s.name === name)) {
      node.addInput(name, NUMBER_TYPE);
      changed = true;
    }
  }
  return changed;
}

function syncOutputs(node, count) {
  let changed = false;
  for (let i = (node.outputs?.length ?? 0) - 1; i >= 0; i--) {
    if (slotNumber(node.outputs[i]) > count) {
      node.removeOutput(i); // also drops the links
      changed = true;
    }
  }
  for (let n = 1; n <= count; n++) {
    const name = `value_${n}`;
    if (!(node.outputs || []).some((s) => s.name === name)) {
      node.addOutput(name, "*");
      changed = true;
    }
  }
  return changed;
}

function syncSlots(node) {
  const count = countOf(node);
  if (count == null) return;
  const type = node.comfyClass || node.type;
  const changed = type === PACK ? syncInputs(node, count) : syncOutputs(node, count);
  if (!changed) return;
  // Fit the height to the new slot count, keep the user's width.
  const min = node.computeSize();
  node.setSize([Math.max(node.size[0], min[0]), min[1]]);
  node.setDirtyCanvas?.(true, true);
}

app.registerExtension({
  name: "LenientSwitch.NumberList",

  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== PACK && nodeData.name !== UNPACK) return;

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function (...args) {
      const r = onNodeCreated?.apply(this, args);
      const w = (this.widgets || []).find((x) => x.name === "count");
      if (w) {
        const original = w.callback;
        const node = this;
        w.callback = function (...cbArgs) {
          const res = original?.apply(this, cbArgs);
          syncSlots(node);
          return res;
        };
      }
      syncSlots(this);
      return r;
    };

    // Load / paste / undo: the widget value is restored by now.
    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function (...args) {
      const r = onConfigure?.apply(this, args);
      syncSlots(this);
      return r;
    };
  },

  // Safety net after a whole workflow has loaded (cheap: syncSlots is a no-op
  // when the sockets already match).
  loadedGraphNode(node) {
    const type = node.comfyClass || node.type;
    if (type === PACK || type === UNPACK) syncSlots(node);
  },
});
