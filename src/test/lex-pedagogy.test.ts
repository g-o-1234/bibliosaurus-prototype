import { describe, expect, it } from "vitest";
import {
  buildConversationVarietyLines,
  buildLexPersonalityLines,
  planLexTutoring,
} from "@/lib/lex-pedagogy";

describe("lex-pedagogy", () => {
  it("guides discovery on initial comprehension and interpretation questions instead of giving away answers", () => {
    const comp = planLexTutoring("Why did Alice follow the White Rabbit down the hole?", []);
    expect(comp.intent).toBe("comprehension");
    expect(comp.scaffoldingStep).toBe("guide");
    expect(comp.shouldWithholdFullAnswer).toBe(true);
    expect(comp.shouldAskGuidingQuestion).toBe(true);

    const charMean = planLexTutoring('What does Alice mean when she says "Curiouser"?', []);
    expect(charMean.intent).toBe("comprehension");
    expect(charMean.shouldWithholdFullAnswer).toBe(true);

    const interp = planLexTutoring("What does the secret garden symbolize for Mary Lennox?", []);
    expect(interp.intent).toBe("interpretation");
    expect(interp.shouldWithholdFullAnswer).toBe(true);
    expect(interp.readingStyle).toBe("balanced");
  });

  it("gives accessible definitions with context clues for vocabulary questions", () => {
    const vocab = planLexTutoring('What does "curiouser" mean?', []);
    expect(vocab.intent).toBe("vocabulary");
    expect(vocab.shouldWithholdFullAnswer).toBe(false);
    expect(vocab.turnGuidance).toMatch(/plain language|student-friendly/i);
  });

  it("scaffolds down when a student is stuck and explains clearly if still stuck or asked directly", () => {
    const firstStuck = planLexTutoring("I'm confused, I don't know", [
      { role: "user", content: "Why did Dorothy leave Kansas?" },
      {
        role: "assistant",
        content: "Check Chapter I on p. 3 — what strange weather arrived at the farm?",
      },
    ]);
    expect(firstStuck.intent).toBe("stuck_or_confused");
    expect(firstStuck.scaffoldingStep).toBe("hint_and_steps");
    expect(firstStuck.shouldWithholdFullAnswer).toBe(true);

    const secondStuck = planLexTutoring("I still don't get it", [
      { role: "user", content: "Why did Dorothy leave Kansas?" },
      { role: "assistant", content: "Take a peek at p. 3 — what blew across the prairie?" },
      { role: "user", content: "I'm confused, I don't know" },
      { role: "assistant", content: "Look for a big spinning storm! Does that help?" },
    ]);
    expect(secondStuck.intent).toBe("stuck_or_confused");
    expect(secondStuck.scaffoldingStep).toBe("clear_explanation");
    expect(secondStuck.shouldWithholdFullAnswer).toBe(false);
    expect(secondStuck.shouldAskGuidingQuestion).toBe(false);

    const direct = planLexTutoring("Please just tell me the answer.", [
      { role: "user", content: "Why did Mary care about the garden?" },
      { role: "assistant", content: "How did she feel when she found the key?" },
    ]);
    expect(direct.intent).toBe("direct_answer_request");
    expect(direct.scaffoldingStep).toBe("clear_explanation");
    expect(direct.shouldWithholdFullAnswer).toBe(false);
    expect(direct.shouldAskGuidingQuestion).toBe(false);
  });

  it("responds warmly and avoids quizzing on student attempts, reflections, and greetings", () => {
    const attempt = planLexTutoring(
      "I think she felt lonely and wanted a secret place of her own.",
      [
        { role: "user", content: "Why did Mary care about the garden?" },
        {
          role: "assistant",
          content: "How does she seem to feel in Chapter VIII before she opens the door?",
        },
      ],
    );
    expect(attempt.intent).toBe("sharing_thought");
    expect(attempt.scaffoldingStep).toBe("affirm_and_deepen");
    expect(attempt.shouldAskGuidingQuestion).toBe(false);

    const greeting = planLexTutoring("Thanks Lex!", []);
    expect(greeting.intent).toBe("greeting_or_smalltalk");
    expect(greeting.shouldAskGuidingQuestion).toBe(false);

    const reaction = planLexTutoring("I really love how brave Mother Wolf is in this scene.", []);
    expect(reaction.intent).toBe("sharing_thought");
    expect(reaction.shouldAskGuidingQuestion).toBe(false);
  });

  it("adapts reading style to explicit preferences and analytical phrasing", () => {
    const simpler = planLexTutoring("Can you explain that in simpler words please?", []);
    expect(simpler.readingStyle).toBe("simpler");
    expect(buildLexPersonalityLines("simpler").join(" ")).toMatch(/short, everyday sentences/i);

    const deeper = planLexTutoring(
      "How does the author use foreshadowing and juxtaposition to build tension around the protagonist's motivation?",
      [],
    );
    expect(deeper.readingStyle).toBe("deeper");
    expect(buildLexPersonalityLines("deeper").join(" ")).toMatch(/richer literary vocabulary/i);
  });

  it("prioritizes honesty over Socratic questioning when passages or chapters cannot be verified", () => {
    const missing = planLexTutoring("What happens in Chapter 99?", [], {
      hasMissingReference: true,
      hasVerifiedPassages: true,
    });
    expect(missing.scaffoldingStep).toBe("clear_explanation");
    expect(missing.shouldWithholdFullAnswer).toBe(false);
    expect(missing.shouldAskGuidingQuestion).toBe(false);
  });

  it("adapts emotional tone and response depth to context", () => {
    const somber = planLexTutoring(
      "I feel really sad that Mary is so lonely after the illness.",
      [],
    );
    expect(somber.toneContext).toBe("gentle_somber");

    const stuck = planLexTutoring("I'm confused, I don't know", [
      { role: "user", content: "Why did Dorothy leave Kansas?" },
      { role: "assistant", content: "Check page 3 — what arrived at the farm?" },
    ]);
    expect(stuck.toneContext).toBe("calm_reassuring");

    const playful = planLexTutoring("Haha that talking rabbit is so wacky!", []);
    expect(playful.toneContext).toBe("playful_light");

    const analytical = planLexTutoring("Why did Alice follow the White Rabbit?", []);
    expect(analytical.toneContext).toBe("curious_analytical");

    const vocab = planLexTutoring('What does "curiouser" mean?', []);
    expect(vocab.responseDepth).toBe("concise");

    const detailed = planLexTutoring(
      "Can you explain in detail why Dorothy wants to return home?",
      [],
    );
    expect(detailed.responseDepth).toBe("detailed");

    const somberLines = buildLexPersonalityLines("balanced", undefined, {
      toneContext: "gentle_somber",
      responseDepth: "concise",
    }).join(" ");
    expect(somberLines).toMatch(/Skip jokes.*exclamation marks/i);
    expect(somberLines).toMatch(/1 to 3 short sentences/i);
  });

  it("flags repeated openers, exclamation bursts, closing stems, and back-to-back questions", () => {
    expect(buildConversationVarietyLines([])).toEqual([]);

    const notes = buildConversationVarietyLines([
      { role: "user", content: "What happened?" },
      {
        role: "assistant",
        content: "Great question! Alice chased the rabbit! Would you like to look closer?",
      },
      { role: "user", content: "Sure" },
      {
        role: "assistant",
        content: "Great question! She fell down the hole! Shall we check Chapter II?",
      },
    ]).join("\n");

    expect(notes).toMatch(/skip greetings/i);
    expect(notes).toMatch(/Great question/i);
    expect(notes).toMatch(/exclamation marks/i);
    expect(notes).toMatch(/Shall we/i);
    expect(notes).toMatch(/last two replies both ended with questions/i);
  });
});
