# Lenient Switch

A ComfyUI custom node that lets you **route any value through a switch while specifying the condition separately from the pass-through source**.

Most switch nodes force you to choose a slot based on the same value you forward downstream. Lenient Switch decouples those: each slot has its own optional *condition* input. If a condition is connected, it decides whether that slot wins; if not, the source itself is used for the test. This makes it easy to gate one signal on the truthiness of another (e.g. "forward the image when the mask is non-empty", "pick a prompt based on a flag").

![Screenshot1](docs/screenshot3.png)

|screenshot 1|screenshot 2|
|---|---|
|![Example1(old version)](docs/screenshot1.png)|![Example2(old version)](docs/screenshot2.png)|

## Node

- Category: `Lenient Switch`
- Display name: `Lenient Switch`
- Class: `LenientSwitch`

### Inputs

| Slot | Required | Purpose |
| --- | --- | --- |
| `source_a` … `source_e` | no | Pass-through sources (any type). A slot that receives nothing — unconnected, or its upstream node is muted — is skipped and the next slot is tried |
| `pass_if_a` … `pass_if_e` | no | Per-slot truthiness test (**not** a CONDITIONING input). If unconnected, the matching `source_X` is used as the condition |

Toggles (required):

| Toggle | Default | Effect when ON |
| --- | --- | --- |
| `treat_zero_as_false` | true | Numeric `0` / `0.0` is falsy |
| `treat_empty_string_as_false` | true | `""` is falsy |
| `evaluate_boolean` | true | Booleans use their actual value. When OFF, booleans are always truthy |
| `treat_empty_list_as_false` | true | Empty `list` / `tuple` is falsy |
| `block_on_all_false` | false | When every slot is falsy, emit an `ExecutionBlocker` on the `output` socket to stop downstream execution |
| `bypass_unselected` | false | Skip evaluating the `source_X` of slots that **can't** win, so their upstream chains don't run (see below) |

`None` is always falsy. Values that don't match any falsy rule are truthy.

#### `bypass_unselected` (lazy evaluation)

When ON, a slot is skipped — its `source_X` upstream chain is **not executed** — only when its `pass_if_X` is **connected and falsy** (a guaranteed loser). This is ComfyUI-native lazy evaluation, not an rgthree-style mode change: the skipped nodes simply don't run; they are not visually greyed out.

Slots whose `pass_if_X` is *unconnected* are always evaluated. Their condition is the source value itself, which can only be known by running the source, so they can't be skipped ahead of time. If you want a slot's upstream to be bypassable, wire its `pass_if_X`.

### Outputs

| Output | Type | Meaning |
| --- | --- | --- |
| `output` | any | The `source_X` of the first slot whose condition is truthy. `None` if all slots are falsy (or `ExecutionBlocker` if `block_on_all_false` is ON) |
| `matched` | BOOLEAN | `True` if a slot matched, `False` otherwise (always `False` when all slots are falsy, including the blocker case) |

### Evaluation order

Slots are tested in the order **A → B → C → D → E**. Slots whose `source_X` is not connected (or whose upstream node is muted) are skipped. The first slot whose condition evaluates truthy wins, and its `source_X` value is forwarded.

## Simple Selector (Switch)

- Category: `Lenient Switch`
- Display name: `Simple Selector (Switch)`
- Class: `SimpleSelectorSwitch`

A no-condition switch: instead of evaluating truthiness, you **explicitly pick which source to forward** from a dropdown. Each slot also carries a free-form label (a memo), and the chosen slot's label is re-emitted as a second output — handy for things like building a filename from the active choice.

![Screenshot2](docs/screenshot4.png)

### Inputs

| Input | Required | Purpose |
| --- | --- | --- |
| `select` | yes | Dropdown `none / A / B / C / D / E` — which source to forward. `none` forwards nothing |
| `label_a` … `label_e` | yes | Single-line per-slot memo (e.g. `SDXL base`). Not used for any flow decision; only the selected slot's label is re-emitted |
| `block_on_none_selected` | yes | When `select` is `none`, emit an `ExecutionBlocker` (on **both** outputs) to skip downstream nodes instead of passing `None` |
| `bypass_unselected` | yes | When ON, only the selected slot's `source_X` is evaluated; the upstream chains feeding the other sources (or all of them, when `select` is `none`) don't run (lazy evaluation, not an rgthree-style mode change) |
| `source_a` … `source_e` | no | Pass-through sources (any type). Wire only the slots you use |

### Outputs

| Output | Type | Meaning |
| --- | --- | --- |
| `output` | any | The `source_X` of the selected slot. `None` if `select` is `none` (or `ExecutionBlocker` if `block_on_none_selected` is ON), or if the selected slot's source is unconnected |
| `label` | STRING | The selected slot's label. Empty when `select` is `none` |

The selector is ComfyUI's stock dropdown — it gives "exactly one, or none" semantics natively with no extra UI. Selecting a slot whose `source_X` is unconnected returns `None` (it does **not** block); only `select = none` triggers the blocker.

## Simple Selector (Switch) Advanced

- Category: `Lenient Switch`
- Display name: `Simple Selector (Switch) Advanced`
- Class: `SimpleSelectorSwitchAdvanced`

Everything **Simple Selector (Switch)** does, but with a different frontend and an extra `bypass_unselected_groups` toggle that bypasses whole **canvas groups** in the rgthree [FastGroupsBypasser](https://github.com/rgthree/rgthree-comfy) style.

![Screenshot3](docs/screenshot5.png)

### Exclusive checkbox selector

Instead of the stock dropdown, this node shows an **exclusive checkbox list** (radio-style) — one row per slot plus a `none` row, exactly one ticked at a time:

```
[ ] A  base prompt
[■] B  detail prompt
[ ] C  (unnamed — double-click)
[ ] D  (unnamed — double-click)
[ ] E  (unnamed — double-click)
[ ] none
```

- **Click a row** to select that slot (or `none`). Flow behavior is identical to the plain node.
- **Double-click a slot row** to edit that slot's label in a small popup (`none` has no label):
  - a **dropdown of the group names** on the canvas, with a small `⟳` button to re-scan them;
  - a **free-text field** — if it is not empty it **wins over the dropdown**. Picking from the dropdown clears the text.
  - `Enter` / OK applies, `Esc` / Cancel / clicking outside discards. Choosing `(none)` with an empty text clears the label.

The selector is a single custom widget: the choice and all five labels are stored together as the widget's value (a small JSON blob) and forwarded to the node — there is no separate dropdown or label fields. The selected slot's label is still re-emitted on the `label` output.

### Group bypass

When `bypass_unselected_groups` is ON, the canvas group **whose name matches each slot's label** is:

- set to **ALWAYS** for the **selected** slot, and
- set to **BYPASS** (mode 4 — the greyed-out rgthree look) for every **unselected** slot.

With `none` selected, every referenced group is bypassed. When the toggle is OFF, the referenced groups are restored to ALWAYS.

So each slot's label does double duty: it's the per-slot memo / re-emitted `label` output, **and** it names the group that slot turns on or off. Name your canvas groups to match the labels (e.g. a group titled `SDXL` for the slot whose label is `SDXL`).

Tip: in ComfyUI you can select a **single node** and press **Ctrl+G** to wrap it in its own group. Rename that group to match a slot label, and `bypass_unselected_groups` will toggle it along with everything else — giving even a lone node the clear, at-a-glance enabled/bypassed look.

Notes:

- This is a **pure frontend mode change** (it edits other nodes' `mode`, exactly like rgthree). The plain **Simple Selector (Switch)** node ships **no JS** and is unchanged — use it if you don't want any frontend behavior.
- It is **orthogonal** to `bypass_unselected` (the lazy-eval toggle). You can run either, both, or neither: lazy-eval controls *which source this node evaluates*; group bypass controls *which canvas groups are mode-4 bypassed*.
- Group membership is spatial (a node belongs to a group if it sits inside the group's box), so the toggle re-applies on selection / label changes and on workflow load. After restructuring groups, re-click a row to re-apply.

### Known limitation: properties panel

In **Nodes 2.0** (Vue rendering), selecting the node opens the right-hand properties panel, which draws the selector a **second time**. ComfyUI repaints only one of the two copies when you change the selection, so with the panel open the **node-body** checkboxes can momentarily show a stale choice until they next repaint (click, move, or reload). The selection itself is always correct — only the node-body redraw lags. Close the panel (deselect the node) for the normal, fully-synced view.

## Group Bypass Toggle

- Category: `Lenient Switch`
- Display name: `Group Bypass Toggle`
- Type: `Group Bypass Toggle (Lenient Switch)` (frontend-only — no Python class)

A tiny rgthree [FastGroupsBypasser](https://github.com/rgthree/rgthree-comfy)-style helper that bypasses / un-bypasses **one canvas group** with a single toggle. Unlike the Simple Selector nodes it forwards nothing and has no sockets: it only flips the `mode` of the nodes inside the chosen group.

![Screenshot6](docs/screenshot6.png)

```
group   [ my group        v ]
[   ACTIVE   |  BYPASSED    ]   <- large two-segment switch

[      re-scan groups       ]
```

| Widget | Purpose |
| --- | --- |
| `group` | Dropdown of group names. **Exact match only** (no partial / prefix matching). If several groups share the chosen name, **all of them** are targeted. `(none)` does nothing |
| `bypass` | A large two-segment switch. Click **BYPASSED** to set every node inside the chosen group(s) to BYPASS (mode 4, the greyed-out rgthree look); click **ACTIVE** to set them back to ALWAYS (mode 0). The empty strip under it is deliberate: it keeps the re-scan button out of the way of a hurried click |
| `re-scan groups` | Rescans the canvas and refills the `group` dropdown with every group name currently on the canvas (the list is also refreshed when the node is added and when a workflow loads). Scanning is on demand, not continuous |

Behavior notes:

- It is a **pure frontend node**: it never reaches the server and is skipped when the prompt is built, so it adds nothing to execution. Because of that it works without a server restart and shows a `frontend_only` source badge.
- The toggle is applied when it is flipped, when a different group is picked (the current toggle state is applied to the new target; the previous group keeps whatever state it had) and on workflow load (the saved toggle state wins over the saved node modes).
- Group membership is spatial (a node belongs to a group when its centre lies inside the group box), the same rule ComfyUI uses. After moving nodes or resizing groups, flip the toggle again to re-apply.
- A group name that no longer exists stays selectable in the dropdown so a saved workflow never silently loses its target; it simply matches nothing until a group with that name exists again.
- Works in both the classic canvas and **Nodes 2.0** (Vue) rendering. The dropdown and the button are stock ComfyUI widgets; the switch is a small canvas-drawn widget (so it can be bigger than the stock toggle in Nodes 2.0).

## String Selector (GUI)

- Category: `Lenient Switch`
- Display name: `String Selector (GUI)`
- Class: `StringSelectorGUI`

A dropdown of **your own strings**, defined right on the node — no external file, no extra nodes.

![Screenshot7b](docs/screenshot7b.png)
![Screenshot7](docs/screenshot7.png)

```
[ Blue                    ▼ ] [ edit ]
blue sky, clouds                          <- value preview
```

- Click the **dropdown** to pick a choice.
- Click **edit** to open the list editor. Every line becomes one choice (blank lines are ignored). `Ctrl+Enter` / OK applies, `Esc` / Cancel discards.

### List syntax

| Line | Result |
| --- | --- |
| `red apple` | Choice `red apple`; the label is the text itself |
| `[Blue]blue sky, clouds` | Choice shown as `Blue`; outputs string `blue sky, clouds` and label `Blue` |
| `// anything` | Commented out — temporarily not offered as a choice |
| `first line\nsecond line` | `\n` becomes a real line break in the output string |
| `[]` | An empty-string choice. `[]text` also outputs `text` verbatim — use it when the text itself starts with `[...]` |

Two choices are always available at the top of the dropdown:

- `(empty string)` — outputs `""`.
- `(passthrough: input_string)` — forwards the `input_string` input as is.

### Inputs / outputs

| Input | Required | Purpose |
| --- | --- | --- |
| `selector` | yes | The dropdown + editor widget |
| `input_string` | no | STRING forwarded only when `(passthrough: input_string)` is selected. For every other choice it is ignored, and its upstream is not even evaluated (lazy) |

| Output | Type | Meaning |
| --- | --- | --- |
| `string` | STRING | The selected choice's text (with `\n` turned into line breaks), the `input_string` for passthrough, or `""` |
| `label` | STRING | The selected choice's label. Same as `string` when the choice has no label (and for passthrough) |

Notes:

- When you edit the list, the current selection follows its entry (same label, or same text). If the entry was removed or commented out, the selection falls back to `(empty string)`.
- The list and the selection are stored together in the widget's value (a small JSON blob), so they are saved with the workflow.
- Works in both the classic canvas and **Nodes 2.0** (Vue) rendering.

## String to Combo (Cast)

- Category: `Lenient Switch`
- Display name: `String to Combo (Cast)`
- Class: `StringToCombo`

Lets a **STRING drive a dropdown (COMBO) input** — for example feeding `16:9` / `4:3` into a node's `aspect_ratio` input. ComfyUI does not allow a STRING → COMBO link by itself; this node re-emits the string through a wildcard output, which every dropdown input accepts.

```
String Selector (GUI) ──string──▶ String to Combo (Cast) ──combo──▶ aspect_ratio
```

| Input | Required | Purpose |
| --- | --- | --- |
| `string` | yes | The choice to send. Type it on the node, or link a STRING to it. Surrounding whitespace is trimmed |

| Output | Type | Meaning |
| --- | --- | --- |
| `combo` | any | The same string, connectable to any dropdown input |

Notes:

- The string must match one of the target dropdown's choices **exactly** (`16:9`, not `16 : 9` or `16x9`). ComfyUI does not check a linked dropdown value against its choice list, so an unknown value is only rejected by the target node itself when it runs.
- Not limited to aspect ratios: it works for any dropdown input (sampler, scheduler, model name, ...).

## Numbers to List (Pack) / List to Numbers (Unpack)

- Category: `Lenient Switch`
- Display names: `Numbers to List (Pack)` / `List to Numbers (Unpack)`
- Classes: `NumberListPack` / `NumberListUnpack`

A pair of nodes that bundle several numbers into **one list** and split that list back into the original numbers — **all or nothing**, never a half-filled state. Handy for moving a set of values (e.g. width + height) over a single wire, or through a switch.

```
width  ─▶ value_1 ┐                                      ┌ value_1 ─▶ width
height ─▶ value_2 ┴ Numbers to List ──list──▶ List to Numbers ┴ value_2 ─▶ height
```

Both nodes have a `count` widget (1–16) that sets how many `value_N` slots the node shows. Lowering it removes the last slots (and their links).

### Numbers to List (Pack)

| Input | Required | Purpose |
| --- | --- | --- |
| `count` | yes | Number of `value_N` input slots |
| `value_1` … `value_N` | no | INT or FLOAT |

| Output | Type | Meaning |
| --- | --- | --- |
| `list` | NUMBER_LIST | `[value_1, …, value_N]` when **every** slot received a number; otherwise the empty list `[]` |

A slot "received a number" when it is connected and carries an INT or FLOAT. `0` is a perfectly valid number. An unconnected slot, `None` (e.g. from a switch that matched nothing), a string or a boolean makes the whole output `[]`.

### List to Numbers (Unpack)

| Input | Required | Purpose |
| --- | --- | --- |
| `list` | yes | The list from the pack node |
| `count` | yes | Number of `value_N` output slots — must equal the list's length |

| Output | Type | Meaning |
| --- | --- | --- |
| `value_1` … `value_N` | any | The numbers, in order, each with the type (INT / FLOAT) it was packed with. **All** are `None` when the list does not hold exactly `count` numbers (empty list, different length, not a list) |

Notes:

- The list is a single value (a plain Python list), not a ComfyUI batch list — downstream nodes run once.
- An empty list is falsy for **Lenient Switch** (`treat_empty_list_as_false`), so an incomplete pack is skipped by the switch like any other missing value.
- The slot count is changed by a small frontend script; it works in both the classic canvas and **Nodes 2.0** (Vue) rendering.

## Installation

Clone into your ComfyUI `custom_nodes` directory:

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/id-fa/ComfyUI-Lenient-Switch lenient-switch
```

Restart ComfyUI. No additional dependencies required.

## License

[MIT](LICENSE)
