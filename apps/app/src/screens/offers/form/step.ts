import type { DraftId, DraftPage, DraftProblem, DraftStep, OfferDraft } from "@/model";

/** The questions of the form. What it is and whether I have it are asked together. */
export const STEPS = ["kind", "price", "words", "where", "audience"] as const;
export type Step = (typeof STEPS)[number];

export const stepOf = (step: DraftStep): Step => (step === "type" || step === "side" ? "kind" : step);

export type StepProps = {
  readonly id: DraftId;
  readonly draft: OfferDraft;
  readonly change: (changes: Partial<OfferDraft>) => void;
  /** Empty until the user tried to go on. */
  readonly problems: readonly DraftProblem[];
};

export const problemsOf = ({ problems }: Pick<DraftPage, "problems">, step: Step) =>
  problems.filter((problem) => stepOf(problem.step) === step);
