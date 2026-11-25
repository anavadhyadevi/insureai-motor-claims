import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
  getContainedImageRect,
  getFindingBoxRect,
  getOrientedImageSize,
  parseImageMetadata,
} = require('../claimFindingOverlay.js');

function jpegWithExifOrientation(orientation, width = 400, height = 300) {
  const exifPayload = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // Exif\0\0
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // little-endian TIFF header
    0x01, 0x00, // one IFD entry
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, orientation, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // next IFD offset
  ];
  const app1Length = exifPayload.length + 2;
  const sofPayload = [
    0x08, (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
  ];
  const sofLength = sofPayload.length + 2;
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, (app1Length >> 8) & 0xff, app1Length & 0xff, ...exifPayload,
    0xff, 0xc0, (sofLength >> 8) & 0xff, sofLength & 0xff, ...sofPayload,
    0xff, 0xda, 0x00, 0x02,
  ]);
}

test('reads JPEG dimensions and EXIF orientation 1 through 8', () => {
  for (let orientation = 1; orientation <= 8; orientation += 1) {
    assert.deepEqual(parseImageMetadata(jpegWithExifOrientation(orientation)), {
      width: 400, height: 300, orientation, format: 'jpeg',
    });
  }
});

test('converts all EXIF orientations from raw pixel boxes to displayed coordinates', () => {
  const box = [10, 20, 110, 70];
  const expected = [
    [10, 20, 110, 70],
    [290, 20, 390, 70],
    [290, 230, 390, 280],
    [10, 230, 110, 280],
    [20, 10, 70, 110],
    [230, 10, 280, 110],
    [230, 290, 280, 390],
    [20, 290, 70, 390],
  ];

  for (let orientation = 1; orientation <= 8; orientation += 1) {
    const size = getOrientedImageSize(400, 300, orientation);
    const rect = getFindingBoxRect(box, 400, 300, size.width, size.height, orientation);
    const [left, top, right, bottom] = expected[orientation - 1];
    assert.deepEqual(rect, { left, top, width: right - left, height: bottom - top });
  }
});

test('fits boxes inside the displayed image area when contain adds letterboxing', () => {
  assert.deepEqual(getContainedImageRect(300, 300, 400, 200), {
    left: 0, top: 75, width: 300, height: 150,
  });
  assert.deepEqual(getFindingBoxRect([0, 0, 100, 50], 400, 200, 300, 300, 1), {
    left: 0, top: 75, width: 75, height: 37.5,
  });
  assert.deepEqual(getFindingBoxRect([0, 0, 100, 50], 400, 300, 300, 300, 6), {
    left: 225, top: 0, width: 37.5, height: 75,
  });
});

test('reads PNG dimensions and safely rejects malformed or unsupported geometry', () => {
  const pngHeader = new Uint8Array(24);
  pngHeader.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  pngHeader.set([0, 0, 0, 20], 16);
  pngHeader.set([0, 0, 0, 10], 20);
  assert.deepEqual(parseImageMetadata(pngHeader), {
    width: 20, height: 10, orientation: 1, format: 'png',
  });
  assert.equal(parseImageMetadata(new Uint8Array([1, 2, 3])), null);
  assert.equal(getFindingBoxRect([0, 0, 0, 10], 20, 10, 100, 100), null);
  assert.equal(getFindingBoxRect([0, 0, 10, 10], 0, 10, 100, 100), null);
});
