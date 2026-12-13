from .lenient_switch_node import (
    LenientSwitch,
    SimpleSelectorSwitch,
    SimpleSelectorSwitchAdvanced,
)
from .number_list_node import NumberListPack, NumberListUnpack
from .string_selector_node import StringSelectorGUI, StringToCombo

# Written out as plain dict literals (no merging / unpacking) on purpose:
# ComfyUI Manager's crawler reads these statically, without importing the
# package, so every node has to be spelled out here.
NODE_CLASS_MAPPINGS = {
    "LenientSwitch": LenientSwitch,
    "SimpleSelectorSwitch": SimpleSelectorSwitch,
    "SimpleSelectorSwitchAdvanced": SimpleSelectorSwitchAdvanced,
    "StringSelectorGUI": StringSelectorGUI,
    "StringToCombo": StringToCombo,
    "NumberListPack": NumberListPack,
    "NumberListUnpack": NumberListUnpack,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "LenientSwitch": "Lenient Switch",
    "SimpleSelectorSwitch": "Simple Selector (Switch)",
    "SimpleSelectorSwitchAdvanced": "Simple Selector (Switch) Advanced",
    "StringSelectorGUI": "String Selector (GUI)",
    "StringToCombo": "String to Combo (Cast)",
    "NumberListPack": "Numbers to List (Pack)",
    "NumberListUnpack": "List to Numbers (Unpack)",
}

# Serves web/: SimpleSelectorSwitchAdvanced's frontend extension
# (simple_selector_group_bypass.js), String Selector (GUI)'s widget
# (string_selector.js), the slot-count sync of the number list nodes
# (number_list.js) and the frontend-only Group Bypass Toggle node
# (group_bypass_toggle.js, no Python class). The plain switch nodes ship no JS.
WEB_DIRECTORY = "./web"

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]
