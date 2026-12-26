import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


PROJECT_ROOT = Path(__file__).resolve().parent
IGNORED_PATH_PARTS = {".git", "__pycache__", "node_modules"}
LIVE_RELOAD_SCRIPT = b"""<script>
(() => {
  const restoreKey = \"__v0LiveReloadView\";
  let currentVersion = \"__INITIAL_VERSION__\";
  let checking = false;

  const restoreView = () => {
    let savedState;
    try {
      savedState = JSON.parse(sessionStorage.getItem(restoreKey) || \"null\");
      sessionStorage.removeItem(restoreKey);
    } catch {
      return;
    }
    if (!savedState || typeof savedState.activeView !== \"string\") return;

    const navButton = [...document.querySelectorAll(\"#sidebarNav .nav-btn\")]
      .find((button) => button.dataset.nav === savedState.activeView);
    if (!navButton) return;
    navButton.click();

    if (savedState.activeView === \"progress\" && typeof savedState.progressSubTab === \"string\") {
      const subtab = [...document.querySelectorAll(\"#progressSubnav .nav-sub-btn\")]
        .find((button) => button.dataset.progressSubtab === savedState.progressSubTab);
      subtab?.click();
    }
  };

  if (document.readyState === \"loading\") {
    document.addEventListener(\"DOMContentLoaded\", restoreView, { once: true });
  } else {
    restoreView();
  }

  const checkForUpdates = async () => {
    if (checking) return;
    checking = true;
    try {
      const response = await fetch(\"/__v0/live-version\", { cache: \"no-store\" });
      if (!response.ok) return;
      const nextVersion = await response.text();
      if (nextVersion !== currentVersion) {
        const activeNav = document.querySelector(\"#sidebarNav .nav-btn.active\");
        const activeSubtab = document.querySelector(\"#progressSubnav .nav-sub-btn.active\");
        try {
          sessionStorage.setItem(restoreKey, JSON.stringify({
            activeView: activeNav?.dataset.nav || \"baseline\",
            progressSubTab: activeSubtab?.dataset.progressSubtab || null
          }));
        } catch {
          // The page can still refresh when session storage is unavailable.
        }
        window.location.reload();
      }
    } catch {
      // A transient preview connection error should retry on the next interval.
    } finally {
      checking = false;
    }
  };

  window.setInterval(checkForUpdates, 1200);
})();
</script>"""


def source_version():
    entries = []
    for path in PROJECT_ROOT.rglob("*"):
        relative_path = path.relative_to(PROJECT_ROOT)
        if any(part in IGNORED_PATH_PARTS or part.startswith(".") for part in relative_path.parts):
            continue
        if not path.is_file():
            continue
        try:
            stat = path.stat()
        except OSError:
            continue
        entries.append(f"{relative_path.as_posix()}:{stat.st_mtime_ns}:{stat.st_size}")
    return hashlib.sha256("\n".join(sorted(entries)).encode("utf-8")).hexdigest()


class PreviewHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        request_path = urlsplit(self.path).path
        if request_path == "/__v0/live-version":
            body = source_version().encode("ascii")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if request_path == "/":
            request_path = "/index.html"
        if request_path.endswith(".html"):
            self.path = request_path
            self._serve_html_with_live_reload()
            return
        super().do_GET()

    def _serve_html_with_live_reload(self):
        file_path = Path(self.translate_path(self.path))
        try:
            content = file_path.read_bytes()
        except OSError:
            self.send_error(404, "File not found")
            return

        version = source_version().encode("ascii")
        live_reload_script = LIVE_RELOAD_SCRIPT.replace(b"__INITIAL_VERSION__", version)
        closing_body = b"</body>"
        if closing_body in content:
            content = content.replace(closing_body, live_reload_script + closing_body, 1)
        else:
            content += live_reload_script

        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 4173), PreviewHandler).serve_forever()
