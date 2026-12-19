import { beforeEach, describe, expect, it } from "vitest";
import { scoreReadingExam } from "../src/lib/reading/scoring";
import {
  deleteAllData,
  exportAllData,
  getAttempt,
  listAttempts,
  listResults,
  saveAttempt,
  type StoredAttempt,
} from "../src/lib/storage/indexeddb";
import { makeExam } from "./fixtures";

function makeAttempt(): StoredAttempt {
  const exam = makeExam();
  const now = new Date().toISOString();
  return {
    id: exam.id,
    exam,
    answers: { [exam.questions[0]!.id]: exam.questions[0]!.answerKey },
    status: "in_progress",
    startedAt: now,
    updatedAt: now,
    deadline: Date.now() + 60_000,
  };
}

describe("local data management", () => {
  beforeEach(async () => {
    await deleteAllData();
  });

  it("saves, resumes, lists, and updates an attempt", async () => {
    const attempt = makeAttempt();
    await saveAttempt(attempt);
    await saveAttempt({
      ...attempt,
      answers: { ...attempt.answers, [attempt.exam.questions[1]!.id]: "b" },
      updatedAt: new Date().toISOString(),
    });
    expect((await getAttempt(attempt.id))?.answers).toHaveProperty(
      attempt.exam.questions[1]!.id,
    );
    expect(await listAttempts()).toHaveLength(1);
    expect(await listResults()).toHaveLength(0);
  });

  it("lists submitted results and exports all data as JSON", async () => {
    const attempt = makeAttempt();
    const submitted: StoredAttempt = {
      ...attempt,
      status: "submitted",
      result: scoreReadingExam(attempt.exam, attempt.answers),
    };
    await saveAttempt(submitted);
    expect(await listResults()).toHaveLength(1);
    const exported = JSON.parse(await exportAllData()) as {
      attempts: StoredAttempt[];
    };
    expect(exported.attempts).toHaveLength(1);
    expect(exported.attempts[0]?.id).toBe(attempt.id);
  });

  it("deletes all local attempts and results", async () => {
    await saveAttempt(makeAttempt());
    await deleteAllData();
    expect(await listAttempts()).toHaveLength(0);
  });
});
