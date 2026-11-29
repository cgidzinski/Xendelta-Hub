import { describe, it, expect } from "vitest";
import {
  answerToDate,
  answerToTime,
  dateToAnswer,
  draftKey,
  isAnswers,
  privateLink,
  progressPercent,
  timeToAnswer,
} from "./fillHelpers";

describe("fill helpers", () => {
  it("stores a date as the local calendar day and reads it back", () => {
    const d = new Date(2026, 1, 3, 23, 30);
    expect(dateToAnswer(d)).toBe("2026-02-03");
    expect(answerToDate("2026-02-03")?.getDate()).toBe(3);
    expect(answerToDate("nope")).toBeNull();
    expect(dateToAnswer(null)).toBe("");
  });

  it("stores a time as 24-hour HH:mm and reads it back", () => {
    const d = new Date(2026, 0, 1, 9, 5);
    expect(timeToAnswer(d)).toBe("09:05");
    const back = answerToTime("14:30");
    expect([back?.getHours(), back?.getMinutes()]).toEqual([14, 30]);
    expect(answerToTime("25:00")).toBeNull();
  });

  it("keeps one draft per form link and trusts only an object back", () => {
    expect(draftKey("abc")).toBe("xenforms-draft:abc");
    expect(isAnswers({ q: "x" })).toBe(true);
    expect(isAnswers([])).toBe(false);
    expect(isAnswers(null)).toBe(false);
  });

  it("builds the private link and the progress", () => {
    expect(privateLink("https://hub.example", "tok", "r1", "k1")).toBe("https://hub.example/f/tok?r=r1&k=k1");
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(0, 0)).toBe(0);
  });
});
