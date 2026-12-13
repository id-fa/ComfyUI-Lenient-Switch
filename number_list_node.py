from .lenient_switch_node import any_type

# Upper bound of the slot count. Every slot up to this number is declared in
# INPUT_TYPES / RETURN_TYPES so the server knows them; the frontend
# (`web/number_list.js`) shows only the first `count` of them.
MAX_SLOTS = 16
_DEFAULT_COUNT = 2

# Socket types. "INT,FLOAT" is ComfyUI's multi-type syntax (either is accepted).
_NUMBER_TYPE = "INT,FLOAT"
_LIST_TYPE = "NUMBER_LIST"


def _is_number(value):
    """True for a real int / float. 0 counts; bool and None do not."""
    # bool is a subclass of int in Python, so it has to be ruled out first.
    if isinstance(value, bool):
        return False
    return isinstance(value, (int, float))


def _count_field(tooltip):
    return (
        "INT",
        {
            "default": _DEFAULT_COUNT,
            "min": 1,
            "max": MAX_SLOTS,
            "step": 1,
            # No socket for this widget: the frontend adds / removes slots from
            # the widget value, which a linked value could not drive.
            "socketless": True,
            "tooltip": tooltip,
        },
    )


class NumberListPack:
    """Pack `count` numbers into one list — all or nothing.

    The output is a plain Python list `[value_1, ..., value_count]` carried as a
    single value (not a ComfyUI batch list). If any of the first `count` slots
    is unconnected or does not carry a number (None, a string, a bool, ...),
    the output is the empty list `[]` instead of a partial one. `0` is a valid
    number. See CLAUDE.md.
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "count": _count_field(
                    "How many value slots the node has. The list is emitted only "
                    "when every one of them receives a number (0 is fine); "
                    "otherwise the output is an empty list."
                ),
            },
            "optional": {
                f"value_{i}": (_NUMBER_TYPE, {"tooltip": "A number (INT or FLOAT)."})
                for i in range(1, MAX_SLOTS + 1)
            },
        }

    RETURN_TYPES = (_LIST_TYPE,)
    RETURN_NAMES = ("list",)
    FUNCTION = "run"
    CATEGORY = "Lenient Switch"

    def run(self, count, **kwargs):
        count = max(1, min(MAX_SLOTS, int(count)))
        values = []
        for i in range(1, count + 1):
            value = kwargs.get(f"value_{i}")
            if not _is_number(value):
                return ([],)
            values.append(value)
        return (values,)


class NumberListUnpack:
    """Unpack a list made by NumberListPack back into `count` numbers.

    All or nothing as well: the numbers are emitted only when the input is a
    list / tuple of exactly `count` numbers. Anything else (an empty list, a
    different length, None, a non-number inside) makes every output `None`.
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "list": (
                    _LIST_TYPE,
                    {
                        "forceInput": True,
                        "tooltip": (
                            "The list from 'Numbers to List (Pack)'. It must hold "
                            "exactly 'count' numbers; otherwise every output is None."
                        ),
                    },
                ),
                "count": _count_field(
                    "How many value outputs the node has. Must equal the length "
                    "of the incoming list; otherwise every output is None."
                ),
            },
        }

    # Wildcard outputs: whether a value is an INT or a FLOAT is only known at
    # run time (each number keeps the type it was packed with).
    RETURN_TYPES = (any_type,) * MAX_SLOTS
    RETURN_NAMES = tuple(f"value_{i}" for i in range(1, MAX_SLOTS + 1))
    FUNCTION = "run"
    CATEGORY = "Lenient Switch"

    def run(self, count, **kwargs):
        count = max(1, min(MAX_SLOTS, int(count)))
        # Read via kwargs: the input is named `list`, which would shadow the
        # builtin as a parameter name.
        values = kwargs.get("list")
        if (
            not isinstance(values, (list, tuple))
            or len(values) != count
            or not all(_is_number(v) for v in values)
        ):
            return (None,) * MAX_SLOTS
        return tuple(values) + (None,) * (MAX_SLOTS - count)


# Node registration (NODE_CLASS_MAPPINGS / NODE_DISPLAY_NAME_MAPPINGS) lives in
# __init__.py as static dict literals.
