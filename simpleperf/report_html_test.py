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

        self.assertIn('https://cdnjs.cloudflare.com/ajax/libs/echarts/5.6.0/echarts.min.js', html)
        self.assertIn('https://cdn.bootcdn.net/ajax/libs/jquery/3.2.1/jquery.min.js', html)
        self.assertIn('https://cdn.bootcdn.net/ajax/libs/jqueryui/1.12.1/jquery-ui.min.js', html)
        self.assertIn('https://cdn.bootcdn.net/ajax/libs/datatables/1.10.16/js/jquery.dataTables.min.js', html)
        self.assertNotIn('google.charts', html)
        self.assertNotIn('google.visualization', html)
        self.assertNotIn('www.gstatic.com/charts', html)
        self.assertNotIn('code.jquery.com', html)
        self.assertNotIn('cdn.datatables.net', html)
        self.assertIn('border: 1px solid #d9d9d9', html)
        self.assertIn('tbody tr:nth-child(even) td { background: #f7f7f7; }', html)

    def test_uses_echarts_without_google_charts(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            report_path = Path(temp_dir) / 'report.html'
            generator = report_html.ReportGenerator(report_path)
            generator.write_script()
            generator.write_content_div()
            generator.write_record_data({})
            generator.finish()

            html = report_path.read_text()

        self.assertIn('https://cdnjs.cloudflare.com/ajax/libs/echarts/5.6.0/echarts.min.js', html)
        self.assertIn('https://cdnjs.cloudflare.com/ajax/libs/jquery/3.3.1/jquery.min.js', html)
        self.assertNotIn('google.charts', html)
        self.assertNotIn('google.visualization', html)
        self.assertNotIn('www.gstatic.com/charts', html)
        self.assertIn('id="record_data"', html)
        self.assertIn('class ChartView', html)
        self.assertIn('border: 1px solid #d9d9d9', html)
        self.assertIn('tbody tr:nth-child(even) td { background: #f7f7f7; }', html)


if __name__ == '__main__':
    unittest.main()
