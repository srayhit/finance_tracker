"""Small typed repository over Google Sheets.

The rest of the app talks in tab names + dict rows. No UI module imports
gspread directly.

Reads are cached in-process and coalesced: when a tab is missing or stale, all
missing/stale tabs are fetched in one ``values:batchGet`` call. Writes invalidate
only the tab they touched. That keeps us well inside the Sheets read quota.
"""

from __future__ import annotations

import threading
import time

import gspread
import pandas as pd
import streamlit as st
from gspread.exceptions import APIError
from gspread.utils import rowcol_to_a1

from src import data_sources
from src.db.schemas import V2_SCHEMAS

READ_TTL_SECONDS = 60.0
_READ_CACHE: dict[tuple[str, str], tuple[float, list[list[str]]]] = {}
_READ_LOCK = threading.RLock()
_FETCH_LOCK = threading.Lock()
_LAST_WARNING_AT = 0.0


class SheetsBusyError(RuntimeError):
    """Google Sheets is rate-limiting requests right now."""


def is_rate_limit(exc: BaseException) -> bool:
    """True when an exception is a Sheets 429 / quota error."""
    response = getattr(exc, "response", None)
    if getattr(response, "status_code", None) == 429:
        return True
    text = str(exc).lower()
    return "429" in text or "quota exceeded" in text or "rate limit" in text


def _call_with_retry(call, attempts: int = 2, delay: float = 1.5):
    """Retry an idempotent read once when Sheets rate-limits us."""
    for attempt in range(attempts):
        try:
            return call()
        except APIError as exc:
            if not is_rate_limit(exc):
                raise
            if attempt >= attempts - 1:
                raise SheetsBusyError(
                    "Google Sheets is rate-limiting reads. "
                    "Wait about a minute and try again."
                ) from exc
            time.sleep(delay)


def _write(call):
    """Run a write without retrying (append/update are not idempotent)."""
    try:
        return call()
    except APIError as exc:
        if is_rate_limit(exc):
            raise SheetsBusyError(
                "Google Sheets is rate-limiting writes. "
                "Wait about a minute and try again."
            ) from exc
        raise


def _warn_busy() -> None:
    global _LAST_WARNING_AT
    now = time.monotonic()
    if now - _LAST_WARNING_AT < 30:
        return
    _LAST_WARNING_AT = now
    try:
        st.warning(
            "Google Sheets is rate-limiting reads. Showing cached data where "
            "available; wait about a minute and refresh."
        )
    except Exception:
        pass


def _active_spreadsheet_id() -> str:
    return data_sources.active_spreadsheet_id()


@st.cache_resource(show_spinner=False)
def get_workbook(spreadsheet_id: str):
    """One workbook handle per configured spreadsheet, never shared across IDs."""
    credentials = dict(st.secrets["gcp_service_account"])
    if "\\n" in credentials.get("private_key", ""):
        credentials["private_key"] = credentials["private_key"].replace("\\n", "\n")
    client = gspread.service_account_from_dict(credentials)
    return _call_with_retry(lambda: client.open_by_key(spreadsheet_id))


def _workbook():
    return get_workbook(_active_spreadsheet_id())


def _workbook_id() -> str:
    return str(_workbook().id)


@st.cache_resource(show_spinner=False)
def _worksheet_index() -> dict[str, dict[str, object]]:
    return {}


@st.cache_resource(show_spinner=False)
def _ready_tabs(workbook_id: str) -> set[str]:
    return set()


def _worksheet_map() -> dict[str, object]:
    workbook = _workbook()
    index = _worksheet_index()
    key = str(workbook.id)
    mapping = index.get(key)
    if mapping is None:
        worksheets = _call_with_retry(workbook.worksheets)
        mapping = {ws.title.strip().lower(): ws for ws in worksheets}
        index[key] = mapping
    return mapping


def refresh_worksheet_index() -> None:
    workbook_id = _workbook_id()
    _worksheet_index().pop(workbook_id, None)
    _ready_tabs(workbook_id).clear()
    _cache_invalidate(workbook_id)


def _find_worksheet(name: str):
    return _worksheet_map().get(name.strip().lower())


# ---------------------------------------------------------------------------
# read cache
# ---------------------------------------------------------------------------
def _cache_key(spreadsheet_id: str, name: str) -> tuple[str, str]:
    return (str(spreadsheet_id), name.strip().lower())


def _fresh_locked(spreadsheet_id: str, name: str, now: float) -> bool:
    entry = _READ_CACHE.get(_cache_key(spreadsheet_id, name))
    return entry is not None and now - entry[0] <= READ_TTL_SECONDS


def _cache_lookup(
    spreadsheet_id: str, name: str, *, allow_stale: bool = False
) -> list[list[str]] | None:
    with _READ_LOCK:
        entry = _READ_CACHE.get(_cache_key(spreadsheet_id, name))
    if entry is None:
        return None
    stamp, values = entry
    if not allow_stale and time.monotonic() - stamp > READ_TTL_SECONDS:
        return None
    return values


def _cache_store(
    spreadsheet_id: str, name: str, values: list[list[str]]
) -> None:
    with _READ_LOCK:
        _READ_CACHE[_cache_key(spreadsheet_id, name)] = (
            time.monotonic(),
            [list(row) for row in values],
        )


def _cache_invalidate(spreadsheet_id: str, name: str | None = None) -> None:
    with _READ_LOCK:
        if name is None:
            for key in [k for k in _READ_CACHE if k[0] == str(spreadsheet_id)]:
                _READ_CACHE.pop(key, None)
            return
        _READ_CACHE.pop(_cache_key(spreadsheet_id, name), None)


def _quote_range(name: str) -> str:
    return "'" + name.replace("'", "''") + "'"


def _fetch_tabs(
    spreadsheet_id: str, names: list[str]
) -> dict[str, list[list[str]]]:
    """Fetch several tabs in exactly one Sheets request.

    Tabs that do not exist are skipped instead of making the whole batch fail
    with an "unable to parse range" error.
    """
    if not names:
        return {}
    fetched: dict[str, list[list[str]]] = {name: [] for name in names}
    mapping = _worksheet_map()
    present = [name for name in names if name.strip().lower() in mapping]
    if not present:
        return fetched
    workbook = get_workbook(spreadsheet_id)
    ranges = [_quote_range(name) for name in present]
    response = _call_with_retry(lambda: workbook.values_batch_get(ranges))
    value_ranges = (
        response.get("valueRanges", []) if isinstance(response, dict) else []
    )
    for name, value_range in zip(present, value_ranges):
        raw = value_range.get("values") if isinstance(value_range, dict) else None
        fetched[name] = [list(row) for row in raw] if raw else []
    return fetched


def _load_tabs(spreadsheet_id: str, names: list[str]) -> None:
    """Populate the cache for every stale/missing tab in one batch request."""
    unique = list(dict.fromkeys(names))
    with _READ_LOCK:
        now = time.monotonic()
        stale = [name for name in unique if not _fresh_locked(spreadsheet_id, name, now)]
    if not stale:
        return
    with _FETCH_LOCK:
        with _READ_LOCK:
            now = time.monotonic()
            stale = [
                name for name in unique if not _fresh_locked(spreadsheet_id, name, now)
            ]
        if not stale:
            return
        fetched = _fetch_tabs(spreadsheet_id, stale)
        stamp = time.monotonic()
        with _READ_LOCK:
            for name in stale:
                _READ_CACHE[_cache_key(spreadsheet_id, name)] = (
                    stamp,
                    fetched.get(name, []),
                )


def _values_to_frame(name: str, values: list[list[str]]) -> pd.DataFrame:
    headers = V2_SCHEMAS.get(name, [])
    if not values:
        return pd.DataFrame(columns=headers)
    header = [str(cell).strip() for cell in values[0]]
    if len(values) <= 1:
        return pd.DataFrame(columns=header)
    rows: list[list[str]] = []
    for row in values[1:]:
        if not any(str(cell).strip() for cell in row):
            continue
        if [str(cell).strip() for cell in row] == header:
            continue
        padded = list(row) + [""] * (len(header) - len(row))
        rows.append(padded[: len(header)])
    return pd.DataFrame(rows, columns=header)


def read_tabs_values(names: list[str]) -> dict[str, list[list[str]]]:
    """Batch-read raw values (used by bootstrap). Raises SheetsBusyError on 429."""
    spreadsheet_id = _active_spreadsheet_id()
    fetched = _fetch_tabs(spreadsheet_id, list(names))
    stamp = time.monotonic()
    with _READ_LOCK:
        for name, values in fetched.items():
            _READ_CACHE[_cache_key(spreadsheet_id, name)] = (stamp, values)
    return fetched


def read_values(name: str, create: bool = False) -> list[list[str]]:
    if create:
        get_worksheet(name, create=True)
    elif _find_worksheet(name) is None:
        return []
    return _fetch_tabs(_active_spreadsheet_id(), [name]).get(name, [])


def read_tab_uncached(name: str) -> pd.DataFrame:
    """Fresh read that bypasses the TTL but still updates the cache."""
    spreadsheet_id = _active_spreadsheet_id()
    try:
        values = _fetch_tabs(spreadsheet_id, [name]).get(name, [])
        _cache_store(spreadsheet_id, name, values)
    except SheetsBusyError:
        _warn_busy()
        values = _cache_lookup(spreadsheet_id, name, allow_stale=True) or []
    return _values_to_frame(name, values)


def read_tab(name: str) -> pd.DataFrame:
    """Cached read scoped to the active spreadsheet, so sources never mix."""
    spreadsheet_id = _active_spreadsheet_id()
    values = _cache_lookup(spreadsheet_id, name)
    if values is None:
        names = list(V2_SCHEMAS)
        if name not in names:
            names.append(name)
        try:
            _load_tabs(spreadsheet_id, names)
        except SheetsBusyError:
            _warn_busy()
        values = _cache_lookup(spreadsheet_id, name, allow_stale=True)
    return _values_to_frame(name, values or [])


def read_any_tab(name: str) -> pd.DataFrame:
    """Read a tab that is not part of the v2 schema (legacy/read-only)."""
    if _find_worksheet(name) is None:
        return pd.DataFrame()
    try:
        values = _fetch_tabs(_active_spreadsheet_id(), [name]).get(name, [])
    except SheetsBusyError:
        _warn_busy()
        return pd.DataFrame()
    if not values:
        return pd.DataFrame()
    header = [str(cell).strip() for cell in values[0]]
    rows = []
    for row in values[1:]:
        if not any(str(cell).strip() for cell in row):
            continue
        if [str(cell).strip() for cell in row] == header:
            continue
        padded = list(row) + [""] * (len(header) - len(row))
        rows.append(padded[: len(header)])
    return pd.DataFrame(rows, columns=header)


def clear_cache(spreadsheet_id: str | None = None) -> None:
    """Drop cached reads for one spreadsheet, or all of them."""
    if spreadsheet_id is not None:
        _cache_invalidate(spreadsheet_id)
        return
    with _READ_LOCK:
        _READ_CACHE.clear()
    try:
        st.cache_data.clear()
    except Exception:
        pass


# ---------------------------------------------------------------------------
# writes
# ---------------------------------------------------------------------------
def get_worksheet(name: str, create: bool = True):
    ws = _find_worksheet(name)
    if ws is not None:
        return ws
    if not create:
        return None
    spreadsheet_id = _active_spreadsheet_id()
    headers = V2_SCHEMAS.get(name, [])
    ws = _write(
        lambda: _workbook().add_worksheet(
            title=name, rows=200, cols=max(len(headers), 5)
        )
    )
    if headers:
        _write(lambda: ws.append_row(headers, value_input_option="USER_ENTERED"))
    _worksheet_map()[name.strip().lower()] = ws
    _ready_tabs(spreadsheet_id).add(name)
    _cache_invalidate(spreadsheet_id, name)
    return ws


def worksheet_exists(name: str) -> bool:
    return _find_worksheet(name) is not None


def ensure_tab(name: str) -> None:
    headers = V2_SCHEMAS.get(name)
    if not headers:
        return
    spreadsheet_id = _active_spreadsheet_id()
    ready = _ready_tabs(spreadsheet_id)
    if name in ready:
        return
    ws = get_worksheet(name, create=True)
    cached = _cache_lookup(spreadsheet_id, name)
    if cached:
        first = [str(cell).strip() for cell in cached[0]]
        if first == headers:
            ready.add(name)
            return
    values = _fetch_tabs(spreadsheet_id, [name]).get(name, [])
    _cache_store(spreadsheet_id, name, values)
    if not values:
        _write(lambda: ws.append_row(headers, value_input_option="USER_ENTERED"))
        _cache_store(spreadsheet_id, name, [headers])
        ready.add(name)
        return
    first = [str(cell).strip() for cell in values[0]]
    if first == headers:
        ready.add(name)
        return
    # Only repair a tab that has no real data rows. Never clobber user data.
    has_data = any(
        any(str(cell).strip() for cell in row)
        and [str(cell).strip() for cell in row] != first
        for row in values[1:]
    )
    if not has_data:
        _write(
            lambda: ws.resize(
                rows=max(ws.row_count, 2), cols=max(len(headers), ws.col_count, 5)
            )
        )
        _write(
            lambda: ws.update(
                values=[headers],
                range_name="A1",
                value_input_option="USER_ENTERED",
            )
        )
        _cache_store(spreadsheet_id, name, [headers])
        ready.add(name)


def ensure_all_tabs() -> None:
    workbook = _workbook()
    spreadsheet_id = _active_spreadsheet_id()
    existing = _worksheet_map()
    ready = _ready_tabs(str(workbook.id))
    for name, headers in V2_SCHEMAS.items():
        key = name.strip().lower()
        ws = existing.get(key)
        if ws is None:
            ws = _write(
                lambda name=name, headers=headers: workbook.add_worksheet(
                    title=name, rows=200, cols=max(len(headers), 5)
                )
            )
            if headers:
                _write(
                    lambda ws=ws, headers=headers: ws.append_row(
                        headers, value_input_option="USER_ENTERED"
                    )
                )
            existing[key] = ws
            ready.add(name)
            _cache_store(spreadsheet_id, name, [headers] if headers else [])


def write_raw(name: str, values: list[list[str]]) -> None:
    """Write a rectangular block of values, creating the tab if needed."""
    if not values:
        return
    spreadsheet_id = _active_spreadsheet_id()
    width = max(len(row) for row in values)
    ws = _find_worksheet(name)
    if ws is None:
        ws = _write(
            lambda: _workbook().add_worksheet(
                title=name, rows=max(len(values), 2), cols=max(width, 5)
            )
        )
        _worksheet_map()[name.strip().lower()] = ws
        _ready_tabs(spreadsheet_id).add(name)
    else:
        _write(
            lambda: ws.resize(
                rows=max(len(values), 2), cols=max(width, ws.col_count, 5)
            )
        )
    padded = [list(row) + [""] * (width - len(row)) for row in values]
    _write(
        lambda: ws.update(
            values=padded, range_name="A1", value_input_option="USER_ENTERED"
        )
    )
    _cache_invalidate(spreadsheet_id, name)


def append_rows(name: str, rows: list[dict]) -> None:
    if not rows:
        return
    ensure_tab(name)
    headers = V2_SCHEMAS.get(name) or list(rows[0].keys())
    values = [[row.get(column, "") for column in headers] for row in rows]
    ws = get_worksheet(name)
    _write(
        lambda: ws.append_rows(
            values,
            value_input_option="USER_ENTERED",
            insert_data_option="INSERT_ROWS",
        )
    )
    _cache_invalidate(_active_spreadsheet_id(), name)


def write_tab(name: str, rows: list[dict], headers: list[str] | None = None) -> None:
    headers = headers or V2_SCHEMAS.get(name) or list(rows[0].keys() if rows else [])
    if not headers:
        return
    ws = get_worksheet(name, create=True)
    _write(lambda: ws.resize(rows=max(len(rows) + 1, 2), cols=max(len(headers), 5)))
    values = [headers] + [
        [row.get(column, "") for column in headers] for row in rows
    ]
    _write(
        lambda: ws.update(
            values=values, range_name="A1", value_input_option="USER_ENTERED"
        )
    )
    _cache_invalidate(_active_spreadsheet_id(), name)


def update_row(name: str, key_column: str, key_value: str, record: dict) -> bool:
    ensure_tab(name)
    spreadsheet_id = _active_spreadsheet_id()
    values = _cache_lookup(spreadsheet_id, name)
    if values is None:
        values = _fetch_tabs(spreadsheet_id, [name]).get(name, [])
        _cache_store(spreadsheet_id, name, values)
    if not values:
        return False
    ws = get_worksheet(name)
    headers = [str(c).strip() for c in values[0]]
    if key_column not in headers:
        return False
    key_index = headers.index(key_column)
    values_row = [record.get(column, "") for column in headers]
    for row_number, row in enumerate(values[1:], start=2):
        if len(row) > key_index and str(row[key_index]).strip() == str(key_value).strip():
            end = rowcol_to_a1(row_number, len(headers))
            _write(
                lambda: ws.update(
                    values=[values_row],
                    range_name=f"A{row_number}:{end}",
                    value_input_option="USER_ENTERED",
                )
            )
            # Keep the in-process cache current; no extra read is needed.
            with _READ_LOCK:
                entry = _READ_CACHE.get(_cache_key(spreadsheet_id, name))
                if entry and len(entry[1]) > row_number - 1:
                    cached_rows = entry[1]
                    cached_rows[row_number - 1] = list(values_row)
                    _READ_CACHE[_cache_key(spreadsheet_id, name)] = (
                        entry[0],
                        cached_rows,
                    )
            return True
    return False


def find_one(name: str, column: str, value: str) -> dict | None:
    df = read_tab(name)
    if df.empty or column not in df.columns:
        return None
    match = df[df[column].astype(str).str.strip() == str(value).strip()]
    if match.empty:
        return None
    return match.iloc[0].to_dict()


def get_meta(key: str) -> str | None:
    row = find_one("Meta", "Key", key)
    if not row:
        return None
    value = str(row.get("Value", "")).strip()
    return value or None


def set_meta(key: str, value: str) -> None:
    from src.utils.ids import now_iso

    existing = find_one("Meta", "Key", key)
    record = {"Key": key, "Value": value, "UpdatedAt": now_iso()}
    if existing:
        update_row("Meta", "Key", key, record)
    else:
        append_rows("Meta", [record])
