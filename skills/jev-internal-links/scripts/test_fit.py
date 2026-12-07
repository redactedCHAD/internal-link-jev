"""Offline regression checks for fit allocation safety (no model calls)."""
import unittest
from fit import fit_filter, selected_key, excerpts


class FitPolicyTests(unittest.TestCase):
    def setUp(self):
        self.cfg = {'fit': {'enabled': True, 'min_geographic_confidence': .7, 'min_service_fit': .7}}
        candidate = {'source_canon': 'source', 'p_i': 2, 'targets': [{'canon': 'target'}, {'canon': 'other'}]}
        self.record = {'candidate': candidate, 'response': {'answers': {'best_target': {'choice': '1'}}},
                       'fit': {'key': selected_key(candidate, candidate['targets'][0]), 'evidence_complete': True,
                               'response': {'answers': {'geographic_fit': {'choice': 'same_area', 'confidence': .9}, 'service_fit': {'noul': .9}}}}}

    def test_wrong_area_never_allocates(self):
        self.record['fit']['response']['answers']['geographic_fit']['choice'] = 'wrong_area'
        self.assertEqual(fit_filter(self.record, self.cfg), 'wrong_area')

    def test_result_cannot_transfer_to_a_different_selected_target(self):
        self.record['response']['answers']['best_target']['choice'] = '2'
        self.assertEqual(fit_filter(self.record, self.cfg), 'fit_missing')

    def test_missing_and_uncertain_evidence_fail_closed(self):
        self.record['fit']['evidence_complete'] = False
        self.assertEqual(fit_filter(self.record, self.cfg), 'geography_uncertain')
        self.record.pop('fit')
        self.assertEqual(fit_filter(self.record, self.cfg), 'fit_missing')

    def test_service_threshold_and_nonfinite_response(self):
        self.record['fit']['response']['answers']['service_fit']['noul'] = .3
        self.assertEqual(fit_filter(self.record, self.cfg), 'service_mismatch')
        self.record['fit']['response']['answers']['service_fit']['noul'] = float('nan')
        self.assertEqual(fit_filter(self.record, self.cfg), 'fit_missing')

    def test_valid_general_information_and_disabled_compatibility(self):
        self.record['fit']['response']['answers']['geographic_fit']['choice'] = 'general_information'
        self.assertIsNone(fit_filter(self.record, self.cfg))
        self.assertIsNone(fit_filter({}, {}))

    def test_excerpts_include_destination_body_and_are_bounded(self):
        page = {'passages': [{'text': 'Office introduction'}, {'text': 'Drywall repair and patching'}, {'text': 'x' * 4000}]}
        evidence = excerpts(page, 'How do I repair drywall?')
        self.assertIn('Drywall repair and patching', evidence)
        self.assertLessEqual(len(evidence), 3000)


if __name__ == '__main__':
    unittest.main()
