import importlib.util
import tempfile
import json
import unittest
from pathlib import Path
from unittest.mock import patch
from prediction_pair import prepare
import advantage_score


class Release(unittest.TestCase):
    def test_isolated_release(self):
        spec = importlib.util.spec_from_file_location('release','scripts/context-results.py')
        release = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(release)
        replies=[dict(digest=k, probabilities=[.25,.5,.25], support='fixture',
                      conflict='fixture',uncertainty='fixture',citations=[v['evidence'][0]['id']])
                 for k,v in prepare().items()]
        with tempfile.TemporaryDirectory() as tmp, patch.object(advantage_score,'save'):
            release.RUN=Path(tmp)
            with self.assertRaises(ValueError):
                release.publish(replies[:-1])
            self.assertFalse((release.RUN/'result.json').exists())
            replies[40]["citations"]=[]
            release.publish(replies)
            self.assertTrue(json.loads((release.RUN/"evidence-review.json").read_text())[40]["missing_citation"])
            result=json.loads((release.RUN/'result.json').read_text())
            self.assertEqual(len(result),6)
            self.assertEqual(sum(m['holm'] is not None for m in result),5)
            model=next(m for m in result if m['model']=='grok')
            self.assertAlmostEqual(model['balanced_accuracy'],1/3)
            self.assertEqual(model['classes'][1]['fp'],43)
            self.assertTrue((release.RUN/'report.md').exists())
