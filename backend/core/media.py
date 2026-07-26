from __future__ import annotations

import mimetypes
import re
from pathlib import Path

from django.http import FileResponse, StreamingHttpResponse

_RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")


def _file_iterator(path: Path, start: int, length: int, chunk_size: int = 64 * 1024):
    with path.open("rb") as handle:
        handle.seek(start)
        remaining = length
        while remaining > 0:
            chunk = handle.read(min(chunk_size, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


def ranged_file_response(request, file_field, *, as_attachment: bool = False):
    path = Path(file_field.path)
    size = path.stat().st_size
    content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    range_header = request.headers.get("Range", "").strip()
    if not range_header or as_attachment:
        response = FileResponse(path.open("rb"), content_type=content_type, as_attachment=as_attachment, filename=path.name)
        response["Accept-Ranges"] = "bytes"
        response["Content-Length"] = str(size)
        return response

    match = _RANGE_RE.fullmatch(range_header)
    if not match:
        response = StreamingHttpResponse(status=416)
        response["Content-Range"] = f"bytes */{size}"
        return response

    start_text, end_text = match.groups()
    if not start_text and not end_text:
        response = StreamingHttpResponse(status=416)
        response["Content-Range"] = f"bytes */{size}"
        return response
    if start_text:
        start = int(start_text)
        end = int(end_text) if end_text else size - 1
    else:
        suffix_length = int(end_text)
        start = max(0, size - suffix_length)
        end = size - 1
    if start >= size or end < start:
        response = StreamingHttpResponse(status=416)
        response["Content-Range"] = f"bytes */{size}"
        return response
    end = min(end, size - 1)
    length = end - start + 1
    response = StreamingHttpResponse(
        _file_iterator(path, start, length),
        status=206,
        content_type=content_type,
    )
    response["Content-Length"] = str(length)
    response["Content-Range"] = f"bytes {start}-{end}/{size}"
    response["Accept-Ranges"] = "bytes"
    return response
