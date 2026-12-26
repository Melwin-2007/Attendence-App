const DIGIT_CHUNK_REGEX = /(\d+)/;

/**
 * Splits a roll number string into alternating text and numeric chunks
 * so "001", "002", "2", "10", "10A", "10B" sort naturally while preserving text.
 *
 * @param {string} rollNo
 * @returns {Array<string | number>}
 */
function tokenizeRollNo(rollNo) {
  return String(rollNo ?? '')
    .trim()
    .split(DIGIT_CHUNK_REGEX)
    .filter((part) => part.length > 0)
    .map((part) => (/^\d+$/.test(part) ? Number(part) : part.toUpperCase()));
}

/**
 * Comparator for natural alphanumeric ordering of TEXT roll numbers.
 * Tie-breaks deterministically by raw string length/lexicographic order.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareRollNo(a, b) {
  const rawA = String(a ?? '').trim();
  const rawB = String(b ?? '').trim();
  const tokensA = tokenizeRollNo(rawA);
  const tokensB = tokenizeRollNo(rawB);
  const minLen = Math.min(tokensA.length, tokensB.length);

  for (let i = 0; i < minLen; i += 1) {
    const partA = tokensA[i];
    const partB = tokensB[i];
    if (partA === partB) {
      continue;
    }
    if (typeof partA === 'number' && typeof partB === 'number') {
      return partA - partB;
    }
    return String(partA).localeCompare(String(partB));
  }

  if (tokensA.length !== tokensB.length) {
    return tokensA.length - tokensB.length;
  }

  // Deterministic tie-break for e.g. "002" vs "2"
  if (rawA.length !== rawB.length) {
    return rawB.length - rawA.length;
  }
  return rawA.localeCompare(rawB);
}

/**
 * Normalizes a student USN for storage and per-class uniqueness checks.
 *
 * @param {string} usn
 * @returns {string}
 */
export function normalizeUsn(usn) {
  return String(usn ?? '').trim().toUpperCase();
}

/**
 * Normalizes a display name for case-insensitive uniqueness checks.
 *
 * @param {string} value
 * @returns {string}
 */
export function normalizeTextKey(value) {
  return String(value ?? '').trim().toLowerCase();
}
