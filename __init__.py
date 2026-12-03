from .lenient_switch_node import (
    NODE_CLASS_MAPPINGS as _SWITCH_CLASSES,
)
from .lenient_switch_node import (
    NODE_DISPLAY_NAME_MAPPINGS as _SWITCH_NAMES,
)
from .string_selector_node import (
    NODE_CLASS_MAPPINGS as _STRING_CLASSES,
)
from .string_selector_node import (
    NODE_DISPLAY_NAME_MAPPINGS as _STRING_NAMES,
)

NODE_CLASS_MAPPINGS = {**_SWITCH_CLASSES, **_STRING_CLASSES}
NODE_DISPLAY_NAME_MAPPINGS = {**_SWITCH_NAMES, **_STRING_NAMES}

# Serves web/: SimpleSelectorSwitchAdvanced's frontend extension
# (simple_selector_group_bypass.js), String Selector (GUI)'s widget
# (string_selector.js) and the frontend-only Group Bypass Toggle node
# (group_bypass_toggle.js, no Python class). The plain switch nodes ship no JS.
WEB_DIRECTORY = "./web"

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]
