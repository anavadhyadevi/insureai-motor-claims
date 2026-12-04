import numpy as np
import pytest

from backend.services.model_xai import HeatmapUnavailable, occlusion_sensitivity_map


def test_occlusion_score_is_high_for_region_containing_detection_box():
    # A fixture detector scores a known box at [3:4, 3:4]. Covering that
    # region reduces confidence; covering any corner does not.
    image = np.zeros((8, 8, 3), dtype=np.uint8)

    def detector(photo):
        box_is_covered = np.all(photo[3:4, 3:4] == 127)
        return {"findings": [{"confidence": 0.2 if box_is_covered else 0.9}]}

    scores = occlusion_sensitivity_map(image, detector, grid_size=8, max_passes=65)
    assert scores[3, 3] > scores[0, 0]
    assert scores[3, 3] > scores[0, 7]
    assert scores[3, 3] > scores[7, 0]
    assert scores[3, 3] > scores[7, 7]
    assert scores.min() == 0.0
    assert scores.max() == 1.0


def test_occlusion_timeout_is_unavailable():
    times = iter([0.0, 0.0, 2.0])
    image = np.zeros((8, 8, 3), dtype=np.uint8)
    detector = lambda _photo: {"findings": [{"confidence": 0.9}]}
    with pytest.raises(HeatmapUnavailable, match="timed out"):
        occlusion_sensitivity_map(image, detector, grid_size=1, max_passes=2,
                                 timeout_seconds=1.0, clock=lambda: next(times))
