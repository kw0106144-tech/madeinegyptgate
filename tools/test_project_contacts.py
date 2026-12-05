# -*- coding: utf-8 -*-
"""Tests of tools/project_contacts.py (owner decision 2026-12-05: the official contacts of a project's owner, for paying members only)
and of the repository's data/projects.js element 17. Run: python3 tools/test_project_contacts.py"""
import json, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import project_contacts as PC  # noqa: E402

OK = {"name_ar": "شركة المثال", "name_en": "Example Co.", "role_ar": "المالك", "role_en": "Owner", "official_tel": "+20 2 2461 1000",
      "official_email": "info@example.com.eg", "website": "https://www.example.com.eg", "source_url": "https://example.com.eg/contact-us",
      "checked": "2026-12-05"}
TODAY = "2026-12-05"


def bad(**kw):
    c = dict(OK)
    for k, v in kw.items():
        if v is None:
            c.pop(k, None)
        else:
            c[k] = v
    return PC.problems(c, TODAY)


class Rules(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(PC.problems(OK, TODAY), [])
        for t in ("19691", "0224611000", "+20 62 359 0005", "03 4801234", "08001234567", "(+202) 2391 9623"):
            self.assertEqual(bad(official_tel=t), [], t)
        self.assertEqual(bad(official_tel=None), [])
        self.assertEqual(bad(official_email=None), [])

    def test_mobile_and_foreign_numbers_refused(self):
        for t in ("01001625635", "+201001625635", "+20 100 162 5635", "+966 11 283 5555", "+971 4 577 4054", "1234"):
            self.assertTrue(bad(official_tel=t), t)

    def test_mailboxes(self):
        for e in ("ahmed.salem@example.com.eg", "info@gmail.com", "info@other.com", "Info@example.com.eg", "mohamedsaleh541@gmail.com"):
            self.assertTrue(bad(official_email=e), e)
        self.assertEqual(bad(official_email="contactus@example.com.eg"), [])
        self.assertEqual(bad(official_email="invest@sub.example.com.eg"), [])

    def test_source_website_date_names(self):
        self.assertTrue(bad(source_url="https://www.facebook.com/example"))
        self.assertTrue(bad(source_url="http://example.com.eg/contact"))
        self.assertTrue(bad(website="http://example.com.eg"))
        self.assertTrue(bad(checked="2026-12-06"))
        self.assertTrue(bad(checked=None))
        self.assertTrue(bad(name_ar="Example"))
        self.assertTrue(bad(name_en="شركة"))
        self.assertTrue(bad(official_tel=None, official_email=None))
        self.assertTrue(bad(note="x"))

    def test_needles(self):
        n = PC.needles([["r1"] + [""] * 16 + [[OK, dict(OK, official_tel="19691", official_email="")]]])
        self.assertIn("info@example.com.eg", n)
        self.assertIn("0224611000", n)
        self.assertNotIn("19691", n)        # a short hotline is not searched for (it occurs in other texts)


class RepositoryData(unittest.TestCase):
    def test_projects_follow_the_rules(self):
        t = open(os.path.join(os.path.dirname(HERE), "data", "projects.js"), encoding="utf-8").read()
        line = [l for l in t.split("\n") if l.startswith("MIG.PROJECTS_REAL = ")][0]
        rows = json.loads(line[len("MIG.PROJECTS_REAL = "):].rstrip().rstrip(";"))
        probs = [p for r in rows for p in PC.project_problems(r)]
        self.assertEqual(probs, [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
