/**
 * Accepted MITE USN formats across registration and login:
 *
 *   - 4MT24CS001 / 5MT24CS001 — senior students
 *   - MT26CS001               — first-year students (2026 intake onwards)
 */
export const USN_PATTERN = /^(?:[45]?MT)\d{2}[A-Z]{2}\d{3}$/i;

/** Short human-readable format hint used in validation messages. */
export const USN_FORMAT_HINT =
  "4MT2XBBMMM or MT2XBBMMM (e.g., 4MT24CS001 / MT26CS001)";

/** Branch codes embedded in the USN (positions 7-8) and their display labels. */
export const USN_BRANCH_MAP: Record<string, string> = {
  CS: "CSE",
  IS: "ISE",
  AI: "AIML",
  CI: "CSE AIML",
  EC: "ECE",
  AE: "AE",
  IC: "CSE IoT",
  RI: "RI",
};

/** Trims, uppercases, and removes spaces/hyphens from a USN. */
export function normalizeUsn(usn: string): string {
  return usn.trim().replace(/[\s-]/g, "").toUpperCase();
}

/** Returns true when the USN matches an accepted MITE format. */
export function isValidUsn(usn: string): boolean {
  return USN_PATTERN.test(normalizeUsn(usn));
}

/**
 * Extracts the 2-letter branch code from a normalized USN and returns the
 * display branch label. Falls back to "CSE" when no recognised code is found.
 *
 * The branch code sits at a fixed position in the USN (e.g. 4MT24**CS**001),
 * so we read it from the correct offset rather than using fragile substring
 * matching. The optional [45] prefix shifts the offset by one.
 */
export function getBranchFromUsn(usn: string): string {
  const clean = normalizeUsn(usn);
  // USN shape: [45]?MT + YY + BB + NNN
  // The optional [45] prefix (4MT / 5MT) is 3 chars; bare MT is 2 chars.
  const prefixLen = clean.startsWith("4MT") || clean.startsWith("5MT") ? 3 : 2;
  const branchCode = clean.slice(prefixLen + 2, prefixLen + 4);
  return USN_BRANCH_MAP[branchCode] ?? "CSE";
}
