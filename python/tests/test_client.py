"""The Python client against a local mock (no network)."""
import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
from xtarwall_sdk import GENERATOR_VERSION, OPENAPI_SHA256, SDK_VERSION, XtarwallClient, XtarwallError  # noqa: E402

SEEN = []


class Mock(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _answer(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n).decode() if n else ""
        SEEN.append({"method": self.command, "url": self.path, "auth": self.headers.get("Authorization"), "idem": self.headers.get("Idempotency-Key"), "ct": self.headers.get("Content-Type"), "body": body})
        if self.path.startswith("/api/v1/findings/missing"):
            status, out = 404, {"error": {"code": "not_found", "message": "no such finding"}}
        elif self.path == "/api/v1/slams":
            status, out = 402, {"error": "plan needed"}
        elif self.path.startswith("/api/v1/runs") and self.command == "POST":
            status, out = 201, {"data": {"id": "r1", "replayed": False}}
        else:
            status, out = 200, {"data": [], "path": self.path}
        raw = json.dumps(out).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    do_GET = _answer
    do_POST = _answer


class ClientTest(unittest.TestCase):
    def test_openapi_sha_stamp(self):
        self.assertRegex(OPENAPI_SHA256, r"^[0-9a-f]{64}$")
        self.assertRegex(SDK_VERSION, r"^\d+\.\d+\.\d+$")
        self.assertRegex(GENERATOR_VERSION, r"^\d+\.\d+\.\d+$")

    def test_against_local_mock(self):
        srv = HTTPServer(("127.0.0.1", 0), Mock)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            base = "http://127.0.0.1:%d/" % srv.server_address[1]
            c = XtarwallClient(base, api_key="xwk_test", timeout=5)
            self.assertNotIn("xwk_test", repr(c))
            c.list_findings(limit=5)
            self.assertEqual((SEEN[0]["method"], SEEN[0]["url"], SEEN[0]["auth"]), ("GET", "/api/v1/findings?limit=5", "Bearer xwk_test"))
            c.get_finding("a/b c")
            self.assertEqual(SEEN[1]["url"], "/api/v1/findings/a%2Fb%20c")
            self.assertEqual(c.start_run({"host": "app.example"}, idempotency_key="ci-run-0001"), {"data": {"id": "r1", "replayed": False}})
            self.assertEqual((SEEN[2]["method"], SEEN[2]["idem"], SEEN[2]["ct"], json.loads(SEEN[2]["body"])), ("POST", "ci-run-0001", "application/json", {"host": "app.example"}))
            c.set_finding_mute({"findingId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "muted": True})
            self.assertEqual(SEEN[3]["url"], "/api/v1/finding-mutes/set")
            c.get_evidence_pack(from_="2026-12-01")
            self.assertEqual(SEEN[4]["url"], "/api/v1/evidence-pack?from=2026-12-01")
            XtarwallClient(base).get_open_api()
            self.assertIsNone(SEEN[5]["auth"], "the OpenAPI document is fetched without a key")
            with self.assertRaises(XtarwallError) as e:
                c.get_finding("missing")
            self.assertEqual((e.exception.status, e.exception.code, e.exception.message), (404, "not_found", "no such finding"))
            with self.assertRaises(XtarwallError) as e:
                c.list_slams()
            self.assertEqual((e.exception.status, e.exception.code, e.exception.message), (402, "http_402", "plan needed"))
            n = len(SEEN)
            with self.assertRaises(XtarwallError) as e:
                XtarwallClient(base).list_findings()
            self.assertEqual(e.exception.code, "no_api_key")
            self.assertEqual(len(SEEN), n, "no request is sent without a key")
        finally:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    unittest.main()
