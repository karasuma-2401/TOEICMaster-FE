import { describe, expect, it } from "vitest";
import {
  mediaUrl,
  parseExercise,
  parseTestDetail,
  parseTestListItem,
} from "./parsers";
import {
  exerciseDto,
  ids,
  testDetailDto,
  testListItemDto,
} from "./testing/fixtures";

describe("Speaking parsers", () => {
  it("parses every Part and builds same-origin image URLs", () => {
    for (const part of [1, 2, 3, 4, 5] as const)
      expect(parseExercise(exerciseDto(part)).part).toBe(part);
    expect(parseExercise(exerciseDto(2))).toMatchObject({
      imageAssetId: ids.image,
      imageUrl: `/api/admin/speaking/media/${ids.image}`,
    });
    expect(mediaUrl("public", "a b")).toBe("/api/speaking/media/a%20b");
  });

  it("rejects unexpected shapes with a 502 error", () => {
    expect(() =>
      parseExercise({ ...exerciseDto(3), questions: ["one"] }),
    ).toThrow(expect.objectContaining({ status: 502 }));
    expect(() =>
      parseExercise(exerciseDto(1, { difficulty: "Easy" })),
    ).toThrow();
    expect(() =>
      parseExercise(exerciseDto(1, { passage: undefined })),
    ).toThrow();
  });

  it("orders test slots by sequence number per Part", () => {
    const dto = testDetailDto();
    dto.exercises.reverse();
    const { test, exercises } = parseTestDetail(dto);

    expect(test.exerciseIds[1]).toEqual([ids.exercise(11), ids.exercise(12)]);
    expect(test.exerciseIds[2]).toEqual([ids.exercise(21)]);
    expect(exercises).toHaveLength(3);
  });

  it("reads direct test content without treating it as an exercise-bank item", () => {
    const { test, exercises } = parseTestDetail(
      testDetailDto({
        contentMode: "DIRECT",
        exercises: [],
        questions: [
          {
            part: 3,
            sequenceNumber: 1,
            content: {
              rubricNotes: "Clear",
              modelAnswer: "Reference answer",
              context: "A short interview.",
              questions: ["Question one?", "Question two?", "Question three?"],
            },
          },
        ],
      }),
    );

    expect(test.contentMode).toBe("DIRECT");
    expect(test.questions[0]).toMatchObject({
      part: 3,
      content: { context: "A short interview." },
    });
    expect(exercises).toEqual([]);
  });

  it('accepts a DIRECT Part 4 item serialized with "callerIntro": null', () => {
    const { test } = parseTestDetail(
      testDetailDto({
        contentMode: "DIRECT",
        exercises: [],
        questions: [
          {
            part: 4,
            sequenceNumber: 1,
            content: {
              rubricNotes: "Clear",
              modelAnswer: "Reference answer",
              documentTitle: "Conference schedule",
              documentRows: [{ label: "9:00", value: "Opening" }],
              callerIntro: null,
              questions: ["Question one?", "Question two?", "Question three?"],
              passage: null,
              imageAssetId: null,
              imageAlt: null,
              context: null,
              prompt: null,
            },
          },
        ],
      }),
    );

    expect(test.questions[0].content).toMatchObject({
      part: 4,
      documentTitle: "Conference schedule",
      callerIntro: "",
    });
  });

  it("accepts a partial DIRECT Part 2 draft item serialized without imageAssetId", () => {
    const { test } = parseTestDetail(
      testDetailDto({
        contentMode: "DIRECT",
        exercises: [],
        questions: [
          {
            part: 2,
            sequenceNumber: 1,
            content: {
              rubricNotes: "",
              modelAnswer: "",
              imageAlt: "",
            },
          },
        ],
      }),
    );

    expect(test.questions[0].content).toMatchObject({
      part: 2,
      imageAssetId: null,
      imageUrl: null,
      imageAlt: "",
    });
  });

  it("reads list part counts keyed by Part number", () => {
    expect(parseTestListItem(testListItemDto()).partCounts).toEqual({
      1: 2,
      2: 2,
      3: 1,
      4: 1,
      5: 1,
    });
    expect(() =>
      parseTestListItem(testListItemDto({ partCounts: { "1": 2 } })),
    ).toThrow();
  });

  it("restores an exercise to sequence two without moving it to sequence one", () => {
    const fixture = testDetailDto();
    fixture.exercises = fixture.exercises.filter(
      (slot) => slot.part === 1 && slot.sequenceNumber === 2,
    );
    const { test } = parseTestDetail(fixture);
    expect(test.exerciseIds[1][0]).toBeUndefined();
    expect(test.exerciseIds[1][1]).toBe(fixture.exercises[0].exerciseId);
  });
});
