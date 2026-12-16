"""Self-check for check_spec.py's `surface` rules (STYLE.md "Form"). Run: python3 models/shared/tools/test_check_spec.py"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check_spec import eye_fails, surface_fails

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
# eyes (STYLE "Eyes"): a share of head depth, or of body length on a stalk; a non-default size says why
EYE_WHY = "large eyes ringed in pale skin"
assert eye_fails({}) == []
assert (
    eye_fails({"ratio": 0.1}) == []
)  # older specs: ignored, the build sizes from head depth
assert eye_fails({"size": 0.28, "why": EYE_WHY}) == []
assert eye_fails({"size": 0.28})  # no why
assert eye_fails({"size": 0.7, "why": EYE_WHY})  # bigger than the head allows
assert eye_fails({"size": 0.05, "why": EYE_WHY})  # a speck
assert eye_fails({"mount": "stalk", "size": 0.04, "why": "eyes on short stalks"}) == []
assert eye_fails(
    {"mount": "stalk", "size": 0.18, "why": EYE_WHY}
)  # a head share on a stalk
assert eye_fails({"mount": "tentacle"})
# malformed eye blocks fail with a message, never a traceback
assert eye_fails({"size": "0.2", "why": EYE_WHY})
assert eye_fails({"size": None, "why": EYE_WHY})
assert eye_fails({"mount": ["head"]})
print("test_check_spec: ok")
