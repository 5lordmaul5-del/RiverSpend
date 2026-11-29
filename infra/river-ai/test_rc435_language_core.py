import unittest
from river_language_core import normalize_language, resolve_language, language_context, validate_language_context
class LanguageCoreTests(unittest.TestCase):
 def test_normalization(self):
  self.assertEqual(normalize_language("pt-BR"),"pt")
  self.assertEqual(normalize_language("it_IT"),"it")
  self.assertEqual(normalize_language("unknown"),"en")
 def test_resolution(self):
  self.assertEqual(resolve_language("fr","it"),"fr")
  self.assertEqual(resolve_language(None,"it"),"it")
 def test_envelope(self):
  e=language_context("de","it")
  self.assertEqual(e["language"]["output"],"de")
  self.assertTrue(validate_language_context(e))
 def test_invalid(self):
  with self.assertRaises(ValueError): validate_language_context({})
if __name__=="__main__": unittest.main()
