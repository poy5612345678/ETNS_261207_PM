"""급여 대장 예외 큐 — 로컬 실행기

브라우저 전용 앱(Vite 빌드 결과 dist/)을 이 컴퓨터에서만 열리는 주소로 띄운다.

- 표준 라이브러리만 사용 (Flask·DB 없음, 설치할 패키지 없음)
- 이 서버는 화면 파일(HTML·JS·CSS·글꼴)만 내려준다. 급여 데이터를 받거나 저장하지 않는다.
  업로드·점검·저장은 모두 브라우저 안(IndexedDB)에서 이루어진다.
- 127.0.0.1에만 열어 같은 네트워크의 다른 컴퓨터에서는 접속할 수 없다.

사용법:
    python app.py                 # 필요하면 빌드 후 http://127.0.0.1:5000 열기
    python app.py --port 8080     # 포트 바꾸기
    python app.py --rebuild       # 소스를 고친 뒤 다시 빌드해서 열기
    python app.py --no-browser    # 브라우저 자동 열기 끄기
"""

from __future__ import annotations

import argparse
import functools
import http.server
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
HOST = "127.0.0.1"

# 외부 주소로는 아무것도 불러오거나 보내지 못하게 막는다 (원칙: 외부 요청 0건)
CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",  # 차트·패널의 style 속성
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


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
        if self.path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # 데이터를 받는 요청은 처리하지 않는다
    def do_POST(self) -> None:  # noqa: N802
        self.send_error(405, "This server only serves the app files.")

    do_PUT = do_DELETE = do_PATCH = do_POST  # noqa: N815

    def log_request(self, code="-", size="-") -> None:
        # 정상 요청은 화면을 깔끔하게 하려고 남기지 않고, 오류(4xx·5xx)만 남긴다
        if str(getattr(code, "value", code)).startswith(("4", "5")):
            super().log_request(code, size)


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
    args = parser.parse_args()

    build(force=args.rebuild)

    handler = functools.partial(AppHandler, directory=str(DIST))
    try:
        server = http.server.ThreadingHTTPServer((HOST, args.port), handler)
    except OSError:
        sys.exit(f"[app] {args.port}번 포트를 쓸 수 없습니다. 'python app.py --port 8080'처럼 다른 포트를 지정하세요.")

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
