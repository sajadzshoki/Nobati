import AppException from '#exceptions/app_exception'

export type AllowedAvatarSubtype = 'jpeg' | 'jpg' | 'png' | 'webp'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function isJpeg(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
}

function isPng(buf: Buffer): boolean {
  return buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIGNATURE)
}

function isWebp(buf: Buffer): boolean {
  return (
    buf.length >= 16 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
}

export function detectImageSubtype(buf: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (isJpeg(buf)) return 'jpeg'
  if (isPng(buf)) return 'png'
  if (isWebp(buf)) return 'webp'
  return null
}

/**
 * Strips APP1..APP15 (EXIF/XMP/IPTC/ICC) and COM (0xFE) segments from JPEG
 * while keeping SOI, APP0 (JFIF), quantization/huffman/frame tables, and SOS image data.
 */
function stripJpegMetadata(buf: Buffer): Buffer {
  const chunks: Buffer[] = [buf.subarray(0, 2)] // SOI: FF D8
  let offset = 2

  while (offset < buf.length) {
    if (buf[offset] !== 0xff) {
      throw new Error('Invalid JPEG marker boundary')
    }
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1
    }
    if (offset >= buf.length) break
    const marker = buf[offset]
    offset += 1

    // Standalone markers (TEM, RST0..7, SOI, EOI)
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      chunks.push(Buffer.from([0xff, marker]))
      if (marker === 0xd9) break
      continue
    }

    // Start Of Scan: rest of entropy-coded payload through EOI
    if (marker === 0xda) {
      chunks.push(Buffer.from([0xff, marker]))
      chunks.push(buf.subarray(offset))
      break
    }

    if (offset + 2 > buf.length) {
      throw new Error('Truncated JPEG segment')
    }
    const segLen = buf.readUInt16BE(offset)
    if (segLen < 2 || offset + segLen > buf.length) {
      throw new Error('Invalid JPEG segment length')
    }

    const isMetadataMarker = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe
    if (!isMetadataMarker) {
      chunks.push(Buffer.from([0xff, marker]))
      chunks.push(buf.subarray(offset, offset + segLen))
    }
    offset += segLen
  }

  return Buffer.concat(chunks)
}

const PNG_STRIP_CHUNKS = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'])

/** Removes ancillary text/EXIF/time chunks from PNG while preserving pixel/palette data. */
function stripPngMetadata(buf: Buffer): Buffer {
  const chunks: Buffer[] = [buf.subarray(0, 8)]
  let offset = 8
  let sawIhdr = false
  let sawIend = false

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset)
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii')
    const totalLen = 12 + length
    if (offset + totalLen > buf.length) {
      throw new Error('Truncated PNG chunk')
    }
    if (type === 'IHDR') sawIhdr = true
    if (!PNG_STRIP_CHUNKS.has(type)) {
      chunks.push(buf.subarray(offset, offset + totalLen))
    }
    offset += totalLen
    if (type === 'IEND') {
      sawIend = true
      break
    }
  }

  if (!sawIhdr || !sawIend) {
    throw new Error('Invalid PNG structure')
  }
  return Buffer.concat(chunks)
}

/** Strips EXIF/XMP chunks from WebP RIFF containers and updates header length/flags. */
function stripWebpMetadata(buf: Buffer): Buffer {
  const chunks: Buffer[] = []
  let offset = 12

  while (offset + 8 <= buf.length) {
    const fourcc = buf.subarray(offset, offset + 4).toString('ascii')
    const chunkSize = buf.readUInt32LE(offset + 4)
    const paddedSize = chunkSize + (chunkSize % 2)
    const totalLen = 8 + paddedSize
    if (offset + totalLen > buf.length) {
      throw new Error('Truncated WebP chunk')
    }

    if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
      const chunk = Buffer.from(buf.subarray(offset, offset + totalLen))
      if (fourcc === 'VP8X' && chunk.length >= 12) {
        // Clear XMP (bit 2 -> 0x04) and EXIF (bit 3 -> 0x08) flags in byte 8
        chunk[8] = chunk[8] & ~0x0c
      }
      chunks.push(chunk)
    }
    offset += totalLen
  }

  const body = Buffer.concat(chunks)
  const header = Buffer.alloc(12)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(4 + body.length, 4)
  header.write('WEBP', 8, 'ascii')
  return Buffer.concat([header, body])
}

/**
 * Verifies real image magic bytes (ignoring client-supplied filename/MIME) and
 * strips EXIF/text/XMP metadata before storing user avatars.
 */
export function validateAndStripAvatarExif(
  buffer: Buffer,
  declaredSubtype: string
): { buffer: Buffer; subtype: 'jpeg' | 'png' | 'webp' } {
  const detected = detectImageSubtype(buffer)
  if (!detected) {
    throw AppException.validation('فایل ارسال‌شده یک تصویر معتبر jpg، png یا webp نیست.', 'avatar')
  }

  const normalizedDeclared = declaredSubtype === 'jpg' ? 'jpeg' : declaredSubtype
  if (normalizedDeclared !== detected) {
    throw AppException.validation('نوع واقعی تصویر با پسوند فایل مطابقت ندارد.', 'avatar')
  }

  try {
    if (detected === 'jpeg') {
      return { buffer: stripJpegMetadata(buffer), subtype: 'jpeg' }
    }
    if (detected === 'png') {
      return { buffer: stripPngMetadata(buffer), subtype: 'png' }
    }
    return { buffer: stripWebpMetadata(buffer), subtype: 'webp' }
  } catch {
    throw AppException.validation('فایل تصویر خراب یا نامعتبر است.', 'avatar')
  }
}
