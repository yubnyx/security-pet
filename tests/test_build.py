"""python3 -m unittest discover tests  (no network)"""
import copy
import datetime as dt
import json
import pathlib
import re
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build  # noqa: E402

SAMPLE = json.loads((ROOT / "content" / "cases.json").read_text(encoding="utf-8"))
NOW = dt.datetime(2026, 12, 11, 7, 0, tzinfo=build.KST)


def broken(change):
    c = copy.deepcopy(SAMPLE)
    change(c)
    return c


class ContentCheck(unittest.TestCase):
    def test_sample_is_valid(self):
        build.validate_content(copy.deepcopy(SAMPLE))

    def test_rejects_bad_content(self):
        cases = {
            "http link": lambda c: c[0]["news"][0].update(url="http://example.com"),
            "javascript link": lambda c: c[0]["news"][0].update(url="javascript:alert(1)"),
            "missing link": lambda c: c[0]["news"][1].pop("url"),
            "answer out of range": lambda c: c[0]["news"][0]["quiz"][0].update(answer=[9]),
            "answer not int": lambda c: c[0]["news"][0]["quiz"][0].update(answer=["0"]),
            "bool is not an index": lambda c: c[3]["news"][1]["quiz"][0].update(answer=[True]),
            "unknown quiz type": lambda c: c[0]["news"][0]["quiz"][0].update(type="essay"),
            "first quiz must be level 1": lambda c: c[0]["news"][0]["quiz"][0].update(level=3),
            "pick needs one answer": lambda c: c[3]["news"][1]["quiz"][0].update(answer=[0, 1]),
            "order must use every option": lambda c: c[0]["news"][0]["quiz"][1].update(answer=[0, 1]),
            "blank slots must match": lambda c: c[0]["news"][1]["quiz"][0].update(text="빈칸 없음"),
            "term marked but not defined": lambda c: c[0]["news"][0]["points"].append("새 [없는 용어]가 나왔어요."),
            "too long title": lambda c: c[0]["news"][0].update(title="가" * 500),
            "control character": lambda c: c[0]["news"][0].update(title="제목\x00"),
            "no news": lambda c: c[0].update(news=[]),
            "no cases": lambda c: c.clear(),
            "last case is checked too": lambda c: c[-1]["term"].pop("url"),
            "license link http": lambda c: c[0]["news"][0]["license"].update(url="http://x"),
        }
        for name, change in cases.items():
            with self.subTest(name):
                with self.assertRaises(ValueError):
                    build.validate_content(broken(change))

    def test_error_names_the_field(self):
        with self.assertRaisesRegex(ValueError, r"cases\[0\]\.news\[0\]\.url"):
            build.validate_content(broken(lambda c: c[0]["news"][0].update(url="ftp://x")))


class Page(unittest.TestCase):
    def test_script_json_cannot_close_the_tag(self):
        out = build.script_json({"t": "</script><script>alert(1)</script><!--"})
        self.assertNotIn("<", out)
        self.assertEqual(json.loads(out)["t"], "</script><script>alert(1)</script><!--")

    def test_render(self):
        evil = broken(lambda c: c[0]["news"][0].update(title="<img src=x onerror=alert(1)> {{APP}}"))
        heads = [{"title": "<b>헤드라인</b>", "source": "SANS ISC, 12월 11일", "url": "https://isc.sans.edu/x?a=1&b=2"}]
        page = build.render(build.validate_content(evil), heads, NOW)
        self.assertNotIn("{{", page.replace("{{APP}}", ""), "every placeholder filled")
        self.assertNotIn("<img src=x", page, "titles are escaped in the no-JS list")
        self.assertIn("&lt;img src=x onerror=alert(1)&gt; {{APP}}", page, "{{APP}} inside data is not expanded")
        self.assertIn("https://isc.sans.edu/x?a=1&amp;b=2", page)
        self.assertEqual(page.count(">원문 보기</a>"), sum(len(c["news"]) + 1 for c in SAMPLE), "every card links to the original")

        # the CSP must allow exactly the two scripts on the page, nothing else
        csp = re.search(r"script-src ([^;]+);", page).group(1).split()
        scripts = re.findall(r"<script>(.*?)</script>", page, re.S)
        self.assertEqual(len(scripts), 2)
        self.assertEqual(sorted(csp), sorted(build.sha(s) for s in scripts))
        data = re.search(r'<script type="application/json" id="today">(.*?)</script>', page, re.S).group(1)
        self.assertEqual(json.loads(data)["headlines"], heads)


class Feeds(unittest.TestCase):
    def test_feed_rejects_dtd_and_non_https(self):
        rss = b"""<rss><channel>
          <item><title>ok</title><link>https://a.example/1</link><pubDate>Thu, 11 Dec 2026 01:00:00 GMT</pubDate></item>
          <item><title>plain http</title><link>http://a.example/2</link><pubDate>Thu, 11 Dec 2026 01:00:00 GMT</pubDate></item>
        </channel></rss>"""
        self.assertEqual([i["title"] for i in build.parse_feed(rss, "x")], ["ok"])
        with self.assertRaises(Exception):
            build.parse_feed(b'<!DOCTYPE x [<!ENTITY a "b">]><rss/>', "x")


if __name__ == "__main__":
    unittest.main()
