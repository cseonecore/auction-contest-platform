import { describe, it, expect } from "vitest";
import { isValidUsn, normalizeUsn, getBranchFromUsn } from "@/lib/usn";

describe("USN validation", () => {
  it("accepts senior formats with a 4MT or 5MT prefix", () => {
    expect(isValidUsn("4MT24CS001")).toBe(true);
    expect(isValidUsn("5MT25IS042")).toBe(true);
  });

  it("accepts the first-year MT format", () => {
    expect(isValidUsn("MT26CS001")).toBe(true);
    expect(isValidUsn("mt26ec123")).toBe(true);
  });

  it("normalizes casing, spaces, and hyphens", () => {
    expect(normalizeUsn(" mt26-cs001 ")).toBe("MT26CS001");
    expect(isValidUsn(" mt26-cs001 ")).toBe(true);
  });

  it("rejects malformed or unsupported USNs", () => {
    expect(isValidUsn("")).toBe(false);
    expect(isValidUsn("MT26CS01")).toBe(false);
    expect(isValidUsn("4MT2CS001")).toBe(false);
    expect(isValidUsn("6MT26CS001")).toBe(false);
    expect(isValidUsn("MT26CSC01")).toBe(false);
    expect(isValidUsn("ABC123")).toBe(false);
  });
});

describe("USN branch mapping", () => {
  it("maps CS to CSE", () => {
    expect(getBranchFromUsn("4MT24CS001")).toBe("CSE");
    expect(getBranchFromUsn("MT26CS001")).toBe("CSE");
  });
  it("maps IS to ISE", () => {
    expect(getBranchFromUsn("4MT24IS042")).toBe("ISE");
  });
  it("maps AI to AIML", () => {
    expect(getBranchFromUsn("4MT24AI007")).toBe("AIML");
  });
  it("maps CI to CSE AIML", () => {
    expect(getBranchFromUsn("4MT24CI003")).toBe("CSE AIML");
    expect(getBranchFromUsn("MT26CI003")).toBe("CSE AIML");
  });
  it("maps IC to CSE IoT", () => {
    expect(getBranchFromUsn("4MT24IC008")).toBe("CSE IoT");
    expect(getBranchFromUsn("MT26IC008")).toBe("CSE IoT");
  });
  it("maps RI to RI", () => {
    expect(getBranchFromUsn("4MT24RI009")).toBe("RI");
    expect(getBranchFromUsn("MT26RI009")).toBe("RI");
  });
  it("maps EC to ECE", () => {
    expect(getBranchFromUsn("4MT24EC011")).toBe("ECE");
    expect(getBranchFromUsn("MT26EC123")).toBe("ECE");
  });
  it("maps AE to AE", () => {
    expect(getBranchFromUsn("4MT24AE005")).toBe("AE");
    expect(getBranchFromUsn("MT26AE005")).toBe("AE");
  });
  it("falls back to CSE for unknown branch codes", () => {
    expect(getBranchFromUsn("4MT24XX001")).toBe("CSE");
    expect(getBranchFromUsn("MT26ZZ001")).toBe("CSE");
  });
  it("is case-insensitive", () => {
    expect(getBranchFromUsn("4mt24cs001")).toBe("CSE");
    expect(getBranchFromUsn("4Mt24Ci003")).toBe("CSE AIML");
  });
});
