"""Fetches a depot with the Traders Place plugin through the real app, from an invented portal on localhost.

APP is the folder of FolioWarden with a built interface. The app runs with an empty data folder that is deleted afterwards, and
the browser of the check opens nothing but this copy."""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright

import portal

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WANT = {("XX0000000001", 15.0), ("XX0000000002", 2.5)}


def main():
    app_dir, srv = os.path.abspath(os.environ["APP"]), portal.serve()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "src")
        shutil.copytree(HERE, src, ignore=shutil.ignore_patterns(".git"))
        file = os.path.join(src, "plugins", "traders-place.js")
        with open(file, encoding="utf-8") as f:
            code = f.read()
        with open(file, "w", encoding="utf-8") as f:
            f.write(code.replace("https://portal.tradersplace.de", f"http://127.0.0.1:{srv.server_port}"))
        subprocess.run(["node", os.path.join(src, "tools", "build.mjs")], check=True)
        env = {**os.environ, "DEPOTLIVE_HOME": os.path.join(tmp, "home"), "DEPOTLIVE_PLUGIN_SOURCE": src, "DEPOTLIVE_PLUGIN_TEST": "1",
               "DEPOTLIVE_PLAINTEXT": "1",   # a throwaway data folder, no entry in the keyring
               "DEPOTLIVE_PORT": str(port)}
        env.pop("DEPOTLIVE_DB", None)
        api = lambda path: json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=20).read())
        app = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)], cwd=os.path.join(app_dir, "backend"), env=env,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(60):
                try:
                    api("/api/plugins")
                    break
                except OSError:
                    time.sleep(0.5)
            home = f"http://foliowarden.localhost:{port}/"
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                context = browser.new_context(viewport={"width": 1360, "height": 850}, locale="en-GB")
                context.route("**/*", lambda r: r.continue_() if r.request.url.startswith((home, "blob:", "data:")) else r.abort())
                page = context.new_page()
                page.goto(home)
                page.get_by_role("button", name="Sync").first.click()
                page.locator("[data-shop-open]").click()
                page.locator("[data-install=traders-place]").click()
                page.locator("[data-install=traders-place][disabled]:has-text('Installed')").wait_for()
                page.locator("[data-shop] > button").click()
                page.locator("[data-broker=traders-place] button").first.click()
                page.fill("[data-ask] input[name=phone]", "+43 660 1234567")
                page.fill("[data-ask] input[name=pin]", "11111")
                page.locator("[data-ask] button:not([type=button])").click()
                page.fill("[data-ask] input[name=tan]", "123456")
                page.locator("[data-ask] button:not([type=button])").click()
                page.locator("[data-broker] .text-emerald-400, [data-broker] .text-rose-400").first.wait_for(timeout=75000)
                print(page.locator("[data-broker] [role=status]").inner_text())
                browser.close()
            got = {(p["isin"], p["shares"]) for p in api("/api/portfolio")["positions"]}
            assert got == WANT, got
            assert len(api("/api/transactions")) == 3
            assert not any("delete" in path for path in srv.seen), "a message would have been deleted"
            print("ok")
        finally:
            app.kill()
            app.wait(10)


if __name__ == "__main__":
    main()
