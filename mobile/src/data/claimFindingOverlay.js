function readUint16(view, offset, littleEndian, limit) {
  if (offset < 0 || offset + 2 > limit) return null;
  return view.getUint16(offset, littleEndian);
}

function readUint32(view, offset, littleEndian, limit) {
  if (offset < 0 || offset + 4 > limit) return null;
  return view.getUint32(offset, littleEndian);
}

function parseExifOrientation(bytes, start, end) {
  if (start + 6 > end || String.fromCharCode(...bytes.subarray(start, start + 6)) !== 'Exif\0\0') return null;
  const tiffStart = start + 6;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const byteOrder = String.fromCharCode(bytes[tiffStart], bytes[tiffStart + 1]);
  if (byteOrder !== 'II' && byteOrder !== 'MM') return null;
  const littleEndian = byteOrder === 'II';
  if (readUint16(view, tiffStart + 2, littleEndian, end) !== 42) return null;

  const ifdOffset = readUint32(view, tiffStart + 4, littleEndian, end);
  if (ifdOffset === null) return null;
  const ifdStart = tiffStart + ifdOffset;
  const entryCount = readUint16(view, ifdStart, littleEndian, end);
  if (entryCount === null) return null;

  for (let index = 0; index < entryCount; index += 1) {
    const entry = ifdStart + 2 + index * 12;
    const tag = readUint16(view, entry, littleEndian, end);
    if (tag === null) return null;
    if (tag !== 0x0112) continue;
    const type = readUint16(view, entry + 2, littleEndian, end);
    const count = readUint32(view, entry + 4, littleEndian, end);
    if (type !== 3 || !count) return null;
    const orientation = readUint16(view, entry + 8, littleEndian, end);
    return orientation >= 1 && orientation <= 8 ? orientation : null;
  }
  return 1;
}

function parseJpegMetadata(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let width = null;
  let height = null;
  let orientation = 1;
  let offset = 2;

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;

    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2) return null;
    const segmentStart = offset + 2;
    const segmentEnd = offset + segmentLength;
    if (segmentEnd > bytes.length) return null;

    if (marker === 0xe1) {
      const parsedOrientation = parseExifOrientation(bytes, segmentStart, segmentEnd);
      if (parsedOrientation !== null) orientation = parsedOrientation;
    }
    const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]
      .includes(marker);
    if (isStartOfFrame && segmentStart + 5 <= segmentEnd) {
      height = (bytes[segmentStart + 1] << 8) | bytes[segmentStart + 2];
      width = (bytes[segmentStart + 3] << 8) | bytes[segmentStart + 4];
    }
    offset = segmentEnd;
  }

  return width > 0 && height > 0 ? { width, height, orientation, format: 'jpeg' } : null;
}

function parsePngMetadata(bytes) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || !signature.every((value, index) => bytes[index] === value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return width > 0 && height > 0 ? { width, height, orientation: 1, format: 'png' } : null;
}

function parseImageMetadata(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return parseJpegMetadata(bytes) || parsePngMetadata(bytes);
}

function getOrientedImageSize(width, height, orientation = 1) {
  if (!(width > 0 && height > 0)) return null;
  return orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height };
}

function getContainedImageRect(containerWidth, containerHeight, imageWidth, imageHeight) {
  if (!(containerWidth > 0 && containerHeight > 0 && imageWidth > 0 && imageHeight > 0)) return null;
  const scale = Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    left: (containerWidth - width) / 2,
    top: (containerHeight - height) / 2,
    width,
    height,
  };
}

function orientPoint(x, y, width, height, orientation) {
  switch (orientation) {
    case 2: return { x: width - x, y };
    case 3: return { x: width - x, y: height - y };
    case 4: return { x, y: height - y };
    case 5: return { x: y, y: x };
    case 6: return { x: height - y, y: x };
    case 7: return { x: height - y, y: width - x };
    case 8: return { x: y, y: width - x };
    default: return { x, y };
  }
}

function getFindingBoxRect(box, rawWidth, rawHeight, containerWidth, containerHeight, orientation = 1) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return null;
  if (!(rawWidth > 0 && rawHeight > 0)) return null;
  const [x1, y1, x2, y2] = box;
  if (x2 <= x1 || y2 <= y1) return null;
  const corners = [
    orientPoint(x1, y1, rawWidth, rawHeight, orientation),
    orientPoint(x2, y1, rawWidth, rawHeight, orientation),
    orientPoint(x1, y2, rawWidth, rawHeight, orientation),
    orientPoint(x2, y2, rawWidth, rawHeight, orientation),
  ];
  const imageSize = getOrientedImageSize(rawWidth, rawHeight, orientation);
  const imageRect = getContainedImageRect(
    containerWidth, containerHeight, imageSize.width, imageSize.height,
  );
  if (!imageRect) return null;

  const minX = Math.max(0, Math.min(...corners.map((point) => point.x)));
  const maxX = Math.min(imageSize.width, Math.max(...corners.map((point) => point.x)));
  const minY = Math.max(0, Math.min(...corners.map((point) => point.y)));
  const maxY = Math.min(imageSize.height, Math.max(...corners.map((point) => point.y)));
  if (maxX <= minX || maxY <= minY) return null;
  const scaleX = imageRect.width / imageSize.width;
  const scaleY = imageRect.height / imageSize.height;
  return {
    left: imageRect.left + minX * scaleX,
    top: imageRect.top + minY * scaleY,
    width: (maxX - minX) * scaleX,
    height: (maxY - minY) * scaleY,
  };
}

module.exports = {
  getContainedImageRect,
  getFindingBoxRect,
  getOrientedImageSize,
  parseImageMetadata,
};
