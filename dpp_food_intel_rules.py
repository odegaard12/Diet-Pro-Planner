"""Food rules shared by the day analysis, the insights and the Coach: one definition of "extra", "fruit or vegetable" and "oil"."""

from __future__ import annotations

import re
import unicodedata
from copy import deepcopy
from typing import Any, Iterable

_EXTRAS = (
    ("refresco", r"\b(refrescos?|coca[ -]?cola|pepsi|fanta)\b"),
    ("chocolate", r"\bchocolat|\bnocilla\b|\bnutella\b|crema de cacao"),
    ("galleta", r"\bgalletas?\b"),
    ("helado", r"\bhelados?\b"),
    ("bollería", r"\bboll(o|os|eria)\b|\bdonuts?\b|\bgofres?\b|\bcr(oi|ua)s+an|\bchurros?\b|\bmagdalenas?\b"),
    ("dulces", r"\bpiruletas?\b|\bcaramelos?\b|\bgominolas?\b|\bgolosinas?\b|\bturron|\bpolvoron|\bdulce de leche\b"),
)
# Sugar-free drinks, protein products, dark chocolate from 70 % and cheesecake with a biscuit base are not flagged.
_NOT_EXTRA = r"\bzero\b|\blight\b|\b0 ?%|\bsin azucar|\bprote(in|ic)|\bnegro [789]\d ?%|\bqueso con galleta|\bbase de galleta"
_PRODUCE = (
    r"\b(platano|manzana|naranja|mandarina|pera|uva|fresa|arandano|kiwi|melon|sandia|pina|mango|melocoton|nectarina|ciruela|cereza|frambuesa|granada|pomelo|higo"
    r"|tomate|lechuga|ensalada|espinaca|acelga|brocoli|coliflor|repollo|col|berza|grelo|calabacin|calabaza|berenjena|pimiento|cebolla|puerro|zanahoria|pepino"
    r"|champinon|seta|esparrago|alcachofa|judia|guisante|verdura|menestra|pisto|gazpacho|rucula|canonigo|aguacate|remolacha|apio)(e?s)?\b"
)
_NOT_PRODUCE = r"\b(yogur|mermelada|zumo|batido|gelatina|helado|refresco|bebida|salsa|chocolate|galletas?)\b"


def _plain(value: Any) -> str:
    return unicodedata.normalize("NFD", str(value or "").lower()).encode("ascii", "ignore").decode()


def is_oil(name: Any) -> bool:
    return re.match(r"\s*(aceite|aove)\b", _plain(name)) is not None


def extras(names: Iterable[Any]) -> list[str]:
    """Kinds of sweets and sugary drinks among these foods, without repeats."""
    plain = [p for p in map(_plain, names) if not re.search(_NOT_EXTRA, p)]
    return [label for label, pattern in _EXTRAS if any(re.search(pattern, p) for p in plain)]


def produce_count(names: Iterable[Any]) -> int:
    """How many different fruits and vegetables were eaten."""
    return len({m.group(1) for p in map(_plain, names) if not re.search(_NOT_PRODUCE, p) and (m := re.search(_PRODUCE, p))})


def normalize_body_snapshot(data: dict[str, Any]) -> dict[str, Any]:
    metrics = data.get("metrics")
    if not isinstance(metrics, dict):
        return data
    aliases = ("biocharge_current", "biocharge_wakeup", "biocharge", "hybrid_charge", "hybird_charge")
    source = next((metrics[key] for key in aliases if isinstance(metrics.get(key), dict)), None)
    if source:
        for alias in aliases:
            metrics.setdefault(alias, deepcopy(source))
    return data
