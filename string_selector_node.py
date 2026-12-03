import json

from .lenient_switch_node import any_type

_MODE_EMPTY = "empty"
_MODE_PASSTHROUGH = "passthrough"
_MODE_ITEM = "item"

_SELECTOR_DEFAULT = json.dumps(
    {"text": "", "mode": _MODE_EMPTY, "index": -1, "label": "", "value": ""}
)


class StringSelectorGUI:
    """Dropdown of user-defined strings, edited in the node's own GUI.

    The frontend (`web/string_selector.js`) registers the custom widget type
    **LENIENT_STRING_SELECTOR** via `getCustomWidgets`. Its value is a JSON
    string `{"text", "mode", "index", "label", "value"}`:

    - `text`  — the raw choice list as typed in the editor (kept only so the
      editor can reopen it; Python never parses it).
    - `mode`  — `"item"` (a list entry), `"passthrough"` (forward
      `input_string`) or `"empty"` (emit "").
    - `label` / `value` — the selected entry, already resolved by the frontend
      (the JS is the single parser of the `[label]text` / `//` syntax).

    Python only turns the literal two characters `\\n` in `value` into a real
    newline and falls back to the string when there is no label. See CLAUDE.md.
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "selector": (
                    "LENIENT_STRING_SELECTOR",
                    {
                        "default": _SELECTOR_DEFAULT,
                        "tooltip": (
                            "Click the dropdown to pick a choice, 'edit' to edit "
                            "the choice list (one per line; [label]text gives a "
                            "label; lines starting with // are hidden; \\n in the "
                            "text becomes a newline)."
                        ),
                    },
                ),
            },
            "optional": {
                "input_string": (
                    "STRING",
                    {
                        "forceInput": True,
                        "lazy": True,
                        "tooltip": (
                            "Forwarded as is when '(passthrough)' is selected; "
                            "ignored (and not evaluated) for every other choice."
                        ),
                    },
                ),
            },
        }

    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("string", "label")
    FUNCTION = "run"
    CATEGORY = "Lenient Switch"

    @staticmethod
    def _parse_selector(selector):
        """Parse the selector JSON into (mode, label, value); tolerant of junk."""
        try:
            data = json.loads(selector) if isinstance(selector, str) else selector
        except (ValueError, TypeError):
            data = None
        if not isinstance(data, dict):
            data = {}
        mode = str(data.get("mode", _MODE_EMPTY)).lower()
        if mode not in (_MODE_ITEM, _MODE_PASSTHROUGH):
            mode = _MODE_EMPTY
        label = data.get("label", "")
        value = data.get("value", "")
        return (
            mode,
            label if isinstance(label, str) else "",
            value if isinstance(value, str) else "",
        )

    def check_lazy_status(self, selector, **kwargs):
        # input_string is lazy: its upstream runs only for the passthrough
        # choice. The key is absent when the socket is unconnected, so an
        # unconnected input is never requested.
        mode, _, _ = self._parse_selector(selector)
        if mode == _MODE_PASSTHROUGH and "input_string" in kwargs:
            return ["input_string"]
        return []

    def run(self, selector, **kwargs):
        mode, label, value = self._parse_selector(selector)
        if mode == _MODE_PASSTHROUGH:
            text = kwargs.get("input_string")
            text = "" if text is None else str(text)
            return (text, text)
        if mode == _MODE_ITEM:
            text = value.replace("\\n", "\n")
            return (text, label if label else text)
        return ("", "")


class StringToCombo:
    """Re-emit a STRING through a wildcard output so it can drive a COMBO input.

    ComfyUI refuses a STRING -> COMBO link (e.g. into an `aspect_ratio`
    dropdown) on type grounds only; a *linked* input skips the "value not in
    list" check entirely. So the cast is just a type change: the output is
    `any_type` (not "COMBO" — V1 nodes declare a combo as the option list
    itself, which a plain "COMBO" string does not match). See CLAUDE.md.
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "string": (
                    "STRING",
                    {
                        "default": "",
                        "multiline": False,
                        "tooltip": (
                            "Must match one of the target dropdown's choices "
                            "exactly, e.g. 16:9 (surrounding whitespace is "
                            "trimmed). The target node, not this one, rejects "
                            "an unknown value."
                        ),
                    },
                ),
            },
        }

    RETURN_TYPES = (any_type,)
    RETURN_NAMES = ("combo",)
    FUNCTION = "run"
    CATEGORY = "Lenient Switch"

    def run(self, string):
        return (str(string).strip(),)


NODE_CLASS_MAPPINGS = {
    "StringSelectorGUI": StringSelectorGUI,
    "StringToCombo": StringToCombo,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "StringSelectorGUI": "String Selector (GUI)",
    "StringToCombo": "String to Combo (Cast)",
}
