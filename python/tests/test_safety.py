"""The API key never leaves its origin on a redirect, dot ids never reach another endpoint, and a
response body is read up to a cap. Two local servers, no network."""
import json
import os
import socket
import sys
import threading
import time
import traceback
import unittest
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
from xtarwall_sdk import XtarwallClient, XtarwallError  # noqa: E402
from xtarwall_sdk.client import DEFAULT_MAX_RESPONSE_BYTES  # noqa: E402


def handler(answer, hits):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            hits.append({"url": self.path, "auth": self.headers.get("Authorization")})
            answer(self)

        do_POST = do_GET

    return H


def server(answer):
    hits = []
    srv = HTTPServer(("127.0.0.1", 0), handler(answer, hits))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1], hits


def send(h, status, body=b'{"data": []}', ctype="application/json", location=None):
    h.send_response(status)
    h.send_header("Content-Type", ctype)
    if location:
        h.send_header("Location", location)
    h.send_header("Content-Length", str(len(body)))
    h.end_headers()
    h.wfile.write(body)


def stop(*srvs):
    for s in srvs:
        s.shutdown()
        s.server_close()


class RedirectTest(unittest.TestCase):
    def test_cross_origin_redirect_is_refused_and_the_key_never_sent(self):
        b, bport, bhits = server(lambda h: send(h, 200))
        target = {"url": ""}

        def a_answer(h):
            if h.path.startswith("/api/v1/findings?"):
                send(h, 302, b"", location=target["url"])
            elif h.path == "/api/v1/checks":
                send(h, 302, b"", location="/api/v1/checks-moved")
            else:
                send(h, 200, json.dumps({"at": h.path}).encode())

        a, aport, ahits = server(a_answer)
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % aport, api_key="xwk_SECRET", timeout=5)
            # the reviewer's repro: 127.0.0.1 -> localhost; and the same host on another port
            for t in ("http://localhost:%d/api/v1/findings" % bport, "http://127.0.0.1:%d/api/v1/findings" % bport):
                target["url"] = t
                with self.assertRaises(XtarwallError) as e:
                    c.list_findings(limit=1)
                self.assertEqual((e.exception.status, e.exception.code), (302, "cross_origin_redirect"), t)
                self.assertNotIn("xwk_SECRET", str(e.exception))
            self.assertEqual(bhits, [], "the other origin received no request at all (so no key)")
            self.assertEqual(c.list_checks(), {"at": "/api/v1/checks-moved"})
            self.assertEqual([h["auth"] for h in ahits[-2:]], ["Bearer xwk_SECRET"] * 2, "a same-origin hop keeps the key")
            # a caller's own opener lacks the guard: urllib follows, but the key stays home and the answer is refused
            target["url"] = "http://localhost:%d/api/v1/findings" % bport
            with self.assertRaises(XtarwallError) as e:
                XtarwallClient("http://127.0.0.1:%d" % aport, api_key="xwk_SECRET", timeout=5, opener=urllib.request.build_opener()).list_findings(limit=1)
            self.assertEqual(e.exception.code, "cross_origin_redirect")
            self.assertEqual(len(bhits), 1)
            self.assertIsNone(bhits[0]["auth"], "a custom opener never forwards the key either")
        finally:
            stop(a, b)


class LowsTest(unittest.TestCase):
    def test_dot_ids_refused_before_any_request(self):
        a, port, hits = server(lambda h: send(h, 200))
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % port, api_key="k", timeout=5)
            for bad in ("", ".", ".."):
                with self.assertRaises(XtarwallError) as e:
                    c.get_finding(bad)
                self.assertEqual(e.exception.code, "bad_path_param", repr(bad))
            self.assertEqual(hits, [])
            c.get_finding("...")
            self.assertEqual(hits[0]["url"], "/api/v1/findings/...", "only the exact dot segments are refused")
        finally:
            stop(a)

    def test_response_body_cap(self):
        self.assertEqual(DEFAULT_MAX_RESPONSE_BYTES, 16 * 1024 * 1024)
        big = b'{"pad": "' + b"x" * 4096 + b'"}'
        a, port, _ = server(lambda h: send(h, 500, big, "text/plain") if h.path == "/api/v1/slams" else send(h, 200, big))
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % port, api_key="k", timeout=5, max_response_bytes=1024)
            for call, status in ((c.list_findings, 200), (c.list_slams, 500)):
                with self.assertRaises(XtarwallError) as e:
                    call()
                self.assertEqual((e.exception.status, e.exception.code), (status, "response_too_large"))
            ok = XtarwallClient("http://127.0.0.1:%d" % port, api_key="k", timeout=5).list_findings()
            self.assertEqual(len(ok["pad"]), 4096, "under the default cap the body is read whole")
        finally:
            stop(a)

    def test_same_origin_redirect_body_not_read(self):
        # stdlib http_error_302 reads the redirect body with no limit unless the handler closes it first
        big = 4 * 1024 * 1024
        a, port, hits = server(lambda h: send(h, 302, b"x" * big, "text/plain", "/api/v1/ok") if h.path == "/api/v1/findings" else send(h, 200))
        reads = []
        orig = urllib.request.HTTPRedirectHandler.http_error_302

        def spy(self, req, fp, code, msg, headers):
            real = fp.read

            def counting(*args):
                data = real(*args)
                reads.append(len(data))
                return data
            fp.read = counting
            return orig(self, req, fp, code, msg, headers)
        urllib.request.HTTPRedirectHandler.http_error_302 = spy
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % port, api_key="k", timeout=5, max_response_bytes=1024)
            c.list_findings()
            self.assertEqual(sum(reads), 0, "the redirect body must not be read")
            self.assertEqual(hits[-1]["auth"], "Bearer k")
        finally:
            urllib.request.HTTPRedirectHandler.http_error_302 = orig
            stop(a)


KEY = "xwk_" + "S" * 43


class FirstPublishTest(unittest.TestCase):
    def refused(self, code, fn, *never):
        with self.assertRaises(XtarwallError) as e:
            fn()
        self.assertEqual(e.exception.code, code)
        text = "".join(traceback.format_exception(type(e.exception), e.exception, e.exception.__traceback__))
        for x in (KEY,) + never:
            self.assertNotIn(x, text)
        return e.exception

    def test_key_is_trimmed_or_refused_and_never_repeated(self):
        a, port, hits = server(lambda h: send(h, 200))
        base = "http://127.0.0.1:%d" % port
        try:
            XtarwallClient(base, api_key=" \t" + KEY + "\r\n").list_findings()
            self.assertEqual(hits[0]["auth"], "Bearer " + KEY)
            for tail in ("\n" + KEY, "\r\nx: y", " " + KEY, "\u00e9", "\0", "\u200b"):
                self.refused("bad_api_key", lambda: XtarwallClient(base, api_key=KEY + tail))
            self.refused("no_api_key", XtarwallClient(base, api_key=" \n").list_findings)
            self.assertEqual(len(hits), 1)
        finally:
            stop(a)

    def test_only_https_or_http_on_this_machine(self):
        for bad in ("http://console.example.com", "http://127.0.0.1.example.com", "http://localhost.example.com", "http://localhost@example.com", "http://[::1].example.com", "http://0.0.0.0",
                    "https://user:PASSWORD@console.example.com", "ftp://localhost", "//console.example.com", "console.example.com", "https://", "https://console.example.com?a=1", "https://console.example.com#a", "http://localhost\\@example.com", "https://a b"):
            self.refused("bad_base_url", lambda: XtarwallClient(bad, api_key=KEY), "PASSWORD")
        for ok in ("https://console.example.com", "https://console.example.com/xtarwall/", "http://localhost:8787", "http://127.0.0.1", "http://[::1]:8787", ""):
            XtarwallClient(ok, api_key=KEY)
        c = XtarwallClient(api_key=KEY)
        c.base_url = "http://console.example.com"
        self.refused("bad_base_url", c.list_findings)

    def test_time_limit_and_one_start(self):
        self.assertEqual(XtarwallClient().timeout, 30.0)
        for bad in (0, -1, None, float("nan")):
            self.refused("bad_timeout", lambda: XtarwallClient(timeout=bad))
        gate = threading.Event()

        def answer(h):
            if h.command == "POST":
                h.connection.shutdown(socket.SHUT_RDWR)
            elif h.path == "/api/v1/slams":
                h.send_response(200)
                h.end_headers()
                try:
                    while not gate.wait(0.05):
                        h.wfile.write(b" ")
                except OSError:
                    pass
            else:
                gate.wait(5)

        srv = ThreadingHTTPServer(("127.0.0.1", 0), handler(answer, hits := []))
        srv.daemon_threads = True
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % srv.server_address[1], api_key=KEY, timeout=0.3)
            self.refused("timeout", c.list_findings)
            self.refused("timeout", c.list_slams)
            n = len(hits)
            with self.assertRaises(Exception) as e:
                c.start_run({"host": "app.example"}, idempotency_key="once-0001")
            self.assertNotIn(KEY, repr(e.exception))
            time.sleep(0.1)
            self.assertEqual(len(hits), n + 1, "a dropped start is not sent again")
        finally:
            gate.set()
            stop(srv)

    def test_retry_after_is_on_the_error(self):
        def answer(h):
            body = b'{"error":{"code":"rate_limited","message":"wait"}}'
            h.send_response(429)
            if h.path != "/api/v1/slams":
                h.send_header("Retry-After", "7")
            h.send_header("Content-Length", str(len(body)))
            h.end_headers()
            h.wfile.write(body)

        a, port, hits = server(answer)
        try:
            c = XtarwallClient("http://127.0.0.1:%d" % port, api_key=KEY)
            self.assertEqual(self.refused("rate_limited", c.list_findings).retry_after, 7)
            self.assertIsNone(self.refused("rate_limited", c.list_slams).retry_after)
            self.assertEqual(len(hits), 2)
        finally:
            stop(a)



class LocalNeverThroughAProxy(unittest.TestCase):
    """http:// is allowed for this machine only, so the request (and the key in it) must not go to HTTP_PROXY."""

    def test_proxy_sees_nothing(self):
        def ok(h):
            h.send_response(200)
            h.send_header("Content-Type", "application/json")
            h.end_headers()
            h.wfile.write(b"{}")

        at_proxy, at_home = [], []
        proxy = HTTPServer(("127.0.0.1", 0), handler(ok, at_proxy))
        home = HTTPServer(("127.0.0.1", 0), handler(ok, at_home))
        for srv in (proxy, home):
            threading.Thread(target=srv.serve_forever, daemon=True).start()
        saved = {k: os.environ.get(k) for k in ("http_proxy", "HTTP_PROXY", "no_proxy", "NO_PROXY")}
        try:
            for k in saved:
                os.environ.pop(k, None)
            os.environ["http_proxy"] = "http://127.0.0.1:%d" % proxy.server_port
            c = XtarwallClient("http://127.0.0.1:%d" % home.server_port, api_key="xwk_SECRET", timeout=5)
            c._request("GET", "/api/v1/checks")
            c2 = XtarwallClient("https://console.example", api_key="xwk_SECRET", timeout=5)
            c2.base_url = "http://127.0.0.1:%d" % home.server_port
            c2._request("GET", "/api/v1/checks")
        finally:
            for k, v in saved.items():
                os.environ.pop(k, None)
                if v is not None:
                    os.environ[k] = v
            for srv in (proxy, home):
                srv.shutdown()
                srv.server_close()
        self.assertEqual(at_proxy, [])
        self.assertEqual(len(at_home), 2)


if __name__ == "__main__":
    unittest.main()
