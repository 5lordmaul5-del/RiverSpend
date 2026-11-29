import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from river_ssai_modules import MODULES, validate_registry

class RegistryTests(unittest.TestCase):
    def test_nine_modules_present(self):
        self.assertEqual(len(MODULES),9)
        self.assertTrue({"river_brain","river_vision","river_video","river_voice","river_memory","river_tools","river_api","river_cloud","river_fortress"} <= set(MODULES))
    def test_registry_contract_and_dependencies(self):
        self.assertTrue(validate_registry())
    def test_status_does_not_claim_all_modules_live(self):
        self.assertTrue(any(x["status"]=="planned" for x in MODULES.values()))
if __name__=="__main__": unittest.main()
