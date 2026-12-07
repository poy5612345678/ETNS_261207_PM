"""급여 대장 예외 큐 — 로컬 실행기

브라우저 전용 앱(Vite 빌드 결과 dist/)을 이 컴퓨터에서만 열리는 주소로 띄운다.

- 표준 라이브러리만 사용 (Flask·DB 없음, 설치할 패키지 없음)
- 이 서버는 화면 파일(HTML·JS·CSS·글꼴)만 내려준다. 급여 데이터를 받거나 저장하지 않는다.
  업로드·점검·저장은 모두 브라우저 안(IndexedDB)에서 이루어진다.
- 예외: '최근 변동 이슈' 화면을 위해 /api/news 에서 정부 공식 RSS(고용노동부·보건복지부)를
  서버가 대신 읽어 온다. 고정된 주소로 GET만 보내며, 급여·사용자 정보는 어떤 것도 함께 보내지 않는다.
  끄려면 --no-news.
- 브라우저는 로그인과 설정·처리 기록 공유를 위해 Supabase(*.supabase.co)에 연결한다.
  급여 원본과 점검 결과는 보내지 않는다.
- 127.0.0.1에만 열어 같은 네트워크의 다른 컴퓨터에서는 접속할 수 없다.

사용법:
    python app.py                 # 필요하면 빌드 후 http://127.0.0.1:5000 열기
    python app.py --port 8080     # 포트 바꾸기
    python app.py --rebuild       # 소스를 고친 뒤 다시 빌드해서 열기
    python app.py --no-browser    # 브라우저 자동 열기 끄기
    python app.py --no-news       # 공식 RSS 읽기 끄기 (외부 연결 0건)
"""

from __future__ import annotations

import argparse
import functools
import html
import http.server
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from datetime import datetime, timedelta, timezone
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
HOST = "127.0.0.1"

# 외부 주소로는 아무것도 불러오거나 보내지 못하게 막는다. 예외: Supabase(설정·처리 기록 공유)
CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",  # 차트·패널의 style 속성
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self' https://*.supabase.co",  # 공유 저장소(설정·처리 기록)
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


# ---------- 공식 RSS (최근 변동 이슈) ----------

# 고정된 공식 피드만 읽는다. 주소를 바꾸거나 늘리려면 여기를 고친다.
NEWS_FEEDS = [
    {"id": "moel-notice", "name": "고용노동부 알려드립니다", "url": "https://www.moel.go.kr/rss/notice.do"},
    {"id": "moel-policy", "name": "고용노동부 정책자료", "url": "https://www.moel.go.kr/rss/policy.do"},
    {"id": "moel-law", "name": "고용노동부 입법·행정예고", "url": "https://www.moel.go.kr/rss/lawinfo.do"},
    {"id": "mohw-press", "name": "보건복지부 보도자료", "url": "https://www.mohw.go.kr/rss/board.es?mid=a10503010100&bid=0027"},
]
ALLOWED_LINK = re.compile(r"^https://www\.(moel|mohw)\.go\.kr/")
NEWS_TTL = 10 * 60  # 10분 동안은 저장해 둔 결과를 쓴다 (공식 사이트에 부담 주지 않기)
NEWS_MIN_REFRESH = 60  # '지금 새로고침'도 1분에 한 번까지만
MAX_FEED_BYTES = 2_000_000
KST = timezone(timedelta(hours=9))

_news_cache: dict = {"at": 0.0, "body": b""}
_news_lock = threading.Lock()


def _text(el, tag: str) -> str:
    v = el.findtext(tag) or ""
    v = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(v)))
    return re.sub(r"\s+", " ", v).strip()


def _date(el) -> str | None:
    raw = el.findtext("pubDate") or el.findtext("{http://purl.org/dc/elements/1.1/}date")
    if not raw:
        return None
    raw = raw.strip()
    try:
        return parsedate_to_datetime(raw).astimezone(KST).isoformat()
    except (TypeError, ValueError):
        pass
    try:  # 고용노동부: "2026-12-07 09:44:50" (한국 시간)
        return datetime.strptime(raw, "%Y-%m-%d %H:%M:%S").replace(tzinfo=KST).isoformat()
    except ValueError:
        return None


def _fetch_feed(feed: dict) -> dict:
    try:
        req = urllib.request.Request(feed["url"], headers={"User-Agent": "payroll-exception-queue/1.0 (rss reader)"})
        with urllib.request.urlopen(req, timeout=8) as res:  # noqa: S310 (고정된 https 주소)
            data = res.read(MAX_FEED_BYTES + 1)
        if len(data) > MAX_FEED_BYTES:
            raise ValueError("피드가 너무 큽니다")
        root = ET.fromstring(data)
        items = []
        for it in root.iter("item"):
            link = (it.findtext("link") or "").strip()
            title = _text(it, "title")
            if not title or not ALLOWED_LINK.match(link):
                continue
            summary = _text(it, "description")
            items.append({
                "source": feed["id"],
                "title": title[:300],
                "link": link,
                "date": _date(it),
                "summary": "" if summary == title else summary[:400],
            })
        return {"id": feed["id"], "name": feed["name"], "ok": True, "items": items}
    except Exception as e:  # noqa: BLE001 — 한 피드가 실패해도 나머지는 보여 준다
        return {"id": feed["id"], "name": feed["name"], "ok": False, "error": type(e).__name__, "items": []}


def news_json(force: bool) -> bytes:
    with _news_lock:
        age = time.time() - _news_cache["at"]
        if _news_cache["body"] and (age < NEWS_TTL and not (force and age >= NEWS_MIN_REFRESH)):
            return _news_cache["body"]
        with ThreadPoolExecutor(max_workers=len(NEWS_FEEDS)) as ex:
            results = list(ex.map(_fetch_feed, NEWS_FEEDS))
        items = [i for r in results for i in r.pop("items")]
        items.sort(key=lambda i: i["date"] or "", reverse=True)
        body = json.dumps(
            {"fetchedAt": datetime.now(KST).isoformat(), "sources": results, "items": items},
            ensure_ascii=False,
        ).encode("utf-8")
        _news_cache.update(at=time.time(), body=body)
        return body


class AppHandler(http.server.SimpleHTTPRequestHandler):
    """dist/ 의 파일만 내려주는 읽기 전용 처리기"""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
        ".json": "application/json",
    }

    def end_headers(self) -> None:
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        # index.html은 늘 새로, 이름에 해시가 붙은 assets/는 오래 캐시
        if self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
        elif self.path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    news_enabled = True

    def do_GET(self) -> None:  # noqa: N802
        if self.path.split("?")[0] == "/api/news":
            if not self.news_enabled:
                self.send_error(404, "News is disabled (--no-news).")
                return
            body = news_json(force="refresh=1" in self.path)
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    # 데이터를 받는 요청은 처리하지 않는다
    def do_POST(self) -> None:  # noqa: N802
        self.send_error(405, "This server only serves the app files.")

    do_PUT = do_DELETE = do_PATCH = do_POST  # noqa: N815

    def log_request(self, code="-", size="-") -> None:
        # 정상 요청은 화면을 깔끔하게 하려고 남기지 않고, 오류(4xx·5xx)만 남긴다
        if str(getattr(code, "value", code)).startswith(("4", "5")):
            super().log_request(code, size)


class AppServer(http.server.ThreadingHTTPServer):
    """같은 포트를 이미 쓰고 있으면 실패하게 한다.
    (기본값 allow_reuse_address=True는 Windows에서 두 서버가 한 포트를 함께 잡게 해,
    예전 버전 서버가 요청을 대신 받는 일이 생긴다)"""

    allow_reuse_address = sys.platform != "win32"

    def server_bind(self) -> None:
        if sys.platform == "win32":
            import socket

            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def build(force: bool) -> None:
    """dist/가 없거나 --rebuild면 npm으로 빌드한다"""
    if DIST.joinpath("index.html").exists() and not force:
        return
    npm = shutil.which("npm")
    if npm is None:
        sys.exit(
            "[app] dist 폴더가 없고 npm도 찾을 수 없습니다.\n"
            "      Node.js(https://nodejs.org)를 설치한 뒤 다시 실행하거나, "
            "다른 컴퓨터에서 'npm run build'로 만든 dist 폴더를 이 폴더에 복사하세요."
        )
    if not ROOT.joinpath("node_modules").exists():
        print("[app] 처음 실행: 패키지를 설치합니다 (npm install)…")
        subprocess.run([npm, "install"], cwd=ROOT, check=True)
    print("[app] 앱을 빌드합니다 (npm run build)…")
    subprocess.run([npm, "run", "build"], cwd=ROOT, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="급여 대장 예외 큐를 이 컴퓨터에서 엽니다.")
    parser.add_argument("--port", type=int, default=5000, help="열 포트 (기본 5000)")
    parser.add_argument("--rebuild", action="store_true", help="열기 전에 다시 빌드")
    parser.add_argument("--no-browser", action="store_true", help="브라우저를 자동으로 열지 않음")
    parser.add_argument("--no-news", action="store_true", help="공식 RSS 읽기 끄기 (외부 연결 0건)")
    args = parser.parse_args()

    build(force=args.rebuild)

    AppHandler.news_enabled = not args.no_news
    handler = functools.partial(AppHandler, directory=str(DIST))
    try:
        server = AppServer((HOST, args.port), handler)
    except OSError:
        sys.exit(
            f"[app] {args.port}번 포트를 이미 쓰고 있습니다. 앞서 실행한 app.py 창을 닫고 다시 실행하거나, "
            "'python app.py --port 8080'처럼 다른 포트를 지정하세요."
        )

    url = f"http://{HOST}:{args.port}/"
    print(f"[app] 급여 대장 예외 큐: {url}")
    print("[app] 모든 데이터는 이 브라우저에만 저장됩니다. 끝내려면 Ctrl+C를 누르세요.")
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[app] 종료합니다.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
