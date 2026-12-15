"""Self-check for check_spec.py's `surface` rules (STYLE.md "Form"). Run: python3 models/shared/tools/test_check_spec.py"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check_spec import surface_fails

WHY = "sandpaper skin and sharp keels"
assert surface_fails({}) == []
assert surface_fails({"surface": "rough"})  # not an object
ok = {
    "why": WHY,
    "relief": {"pattern": "rough", "size": 0.02, "strength": 0.6},
    "edges": {"subdiv": 1, "crease_deg": 35, "sharp_deg": 60},
}
assert surface_fails({"surface": ok}) == [], surface_fails({"surface": ok})
assert surface_fails(
    {"surface": {**ok, "why": ""}}
)  # a reason from the real species is required
assert surface_fails({"surface": {"why": WHY, "relief": {"pattern": "pores"}}})
assert surface_fails(
    {"surface": {"why": WHY, "relief": {"pattern": "rough", "size": 0.005}}}
)  # micro-detail
assert surface_fails(
    {"surface": {"why": WHY, "relief": {"pattern": "rough", "strength": 2}}}
)
assert surface_fails({"surface": {"why": WHY, "edges": {"subdiv": 3}}})
assert surface_fails({"surface": {"why": WHY, "edges": {"crease_deg": 5}}})
assert surface_fails(
    {"surface": {"why": WHY, "edges": {"sharp_deg": 20}}}
)  # facets the eyes
# malformed blocks fail with a message, never a traceback
assert surface_fails({"surface": {"why": WHY, "relief": "rough"}})
assert surface_fails({"surface": {"why": WHY, "edges": [1]}})
assert surface_fails(
    {"surface": {"why": WHY, "relief": {"pattern": "rough", "size": "0.02"}}}
)
print("test_check_spec: ok")
