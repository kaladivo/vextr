import assert from "node:assert/strict";
import { test } from "node:test";
import { draftProblems, emptyDraft } from "./drafts";
import { forbiddenWord } from "./forbidden";

test("a word that names forbidden goods is found in any form, and given as it was typed", () => {
  assert.equal(forbiddenWord("Kvalitní KOKAIN, levně"), "KOKAIN");
  assert.equal(forbiddenWord("prodám marihuanu"), "marihuanu");
  assert.equal(forbiddenWord("Střelivo 9 mm"), "Střelivo");
  assert.equal(forbiddenWord("Predám pervitín".normalize("NFD")), "pervitín");
});

test("words that also name something allowed are not on the list", () => {
  const allowed = [
    "Pouzdro na cigarety", "Bedna od munice", "Zapalovač a popelník", "Ford Escort 1.6", "Náušnice s granátem", "Sekačka na trávu", "Konopné mýdlo",
    "Vodní pistole", "Vzduchovka", "Prášek na praní", "The heroine of the novel", "Lék na nudu: stolní hry", "Sušička na houby", "Extáze, román", "",
  ];
  for (const text of allowed) assert.equal(forbiddenWord(text), null, text);
});

test("an offer with such a word cannot go on from its words", () => {
  const problems = draftProblems({ ...emptyDraft("CZK", "cs"), title: "Něco", text: "a heroin" });
  assert.deepEqual(problems.filter(({ step }) => step === "words"), [{ step: "words", reason: "forbidden", word: "heroin" }]);
});
