#!/usr/bin/env python3

import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT_DIR = Path(__file__).parent
sys.path.insert(0, str(SCRIPT_DIR))

import report_html  # noqa: E402


class ReportGeneratorTest(unittest.TestCase):

    def test_document_example_uses_echarts_without_google_charts(self) -> None:
        html = (SCRIPT_DIR / 'doc' / 'report_html.html').read_text()

        self.assertIn('https://cdn.bootcdn.net/ajax/libs/echarts/5.6.0/echarts.min.js', html)
        self.assertNotIn('google.charts', html)
        self.assertNotIn('google.visualization', html)
        self.assertNotIn('www.gstatic.com/charts', html)

    def test_uses_echarts_without_google_charts(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            report_path = Path(temp_dir) / 'report.html'
            generator = report_html.ReportGenerator(report_path)
            generator.write_script()
            generator.write_content_div()
            generator.write_record_data({})
            generator.finish()

            html = report_path.read_text()

        self.assertIn('https://cdn.bootcdn.net/ajax/libs/echarts/5.6.0/echarts.min.js', html)
        self.assertNotIn('google.charts', html)
        self.assertNotIn('google.visualization', html)
        self.assertNotIn('www.gstatic.com/charts', html)
        self.assertIn('id="record_data"', html)
        self.assertIn('class ChartView', html)


if __name__ == '__main__':
    unittest.main()
