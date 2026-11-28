"""Fetch source text from a narrowly supported terminal paste-host loader."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import urllib.error
import urllib.parse
import urllib.request

from mixed_output import TerminalLoader


ALLOWED_HOSTS = {"pastebin.com", "www.pastebin.com", "pastefy.app"}
MAX_BYTES = 16 * 1024 * 1024


class ExternalSourceError(ValueError):
    pass


def normalize_line_endings(source: str) -> str:
    """Canonicalize downloaded text before Path.write_text on Windows."""
    return source.replace("\r\n", "\n").replace("\r", "\n")


def validate_paste_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    try:
        port = parsed.port
    except ValueError as error:
        raise ExternalSourceError("Invalid port in external loader URL") from error
    if (
        parsed.scheme.lower() != "https"
        or parsed.hostname not in ALLOWED_HOSTS
        or parsed.username is not None
        or parsed.password is not None
        or port not in (None, 443)
        or not parsed.path
    ):
        raise ExternalSourceError(
            "External loader must be an HTTPS raw URL from Pastebin or Pastefy"
        )


@dataclass(frozen=True)
class FetchedExternalSource:
    source: str
    url: str
    final_url: str
    byte_count: int
    sha256: str


class _PasteRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_paste_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_terminal_loader(loader: TerminalLoader, timeout: float = 30.0):
    """Retrieve text from the loader URL; never evaluates the returned source."""
    validate_paste_url(loader.url)
    opener = urllib.request.build_opener(_PasteRedirectHandler())
    request = urllib.request.Request(
        loader.url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; ObscuraStaticReader/1.0)"},
    )
    try:
        with opener.open(request, timeout=timeout) as response:
            data = response.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise ExternalSourceError("External source exceeds the 16 MiB limit")
            final_url = response.geturl()
            validate_paste_url(final_url)
    except urllib.error.HTTPError as error:
        raise ExternalSourceError(f"External source returned HTTP {error.code}") from error
    except urllib.error.URLError as error:
        raise ExternalSourceError(
            f"External source request failed: {error.reason}"
        ) from error
    try:
        source = normalize_line_endings(data.decode("utf-8-sig"))
    except UnicodeDecodeError as error:
        raise ExternalSourceError("External source is not UTF-8 text") from error
    return FetchedExternalSource(
        source=source,
        url=loader.url,
        final_url=final_url,
        byte_count=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
    )
