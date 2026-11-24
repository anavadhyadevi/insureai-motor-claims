"""Thin adapter around the calibrated sibling vision_service module."""
from PIL import Image

from backend import vision_service


def analyse(image: Image.Image) -> dict:
    return vision_service.analyse(image)
