import { useEffect, useState } from "react";
import { Text } from "react-native";
import { model } from "@/model";
import type { Model } from "@/model/model";

type Hook = (model: Model) => unknown;
type Question = { readonly id: number; readonly useAnswer: Hook; readonly answer: (value: unknown) => void };

/** What a test finds as `window.vextr`. */
export type Probed = {
  readonly model: Model;
  /** Calls hooks inside a component until they return something, like a screen that waits for it. */
  until(useAnswer: Hook): Promise<unknown>;
};

export function Probe() {
  const [questions, setQuestions] = useState<readonly Question[]>([]);
  useEffect(() => {
    let last = 0;
    const until = (useAnswer: Hook) =>
      new Promise((resolve) => {
        const id = ++last;
        const answer = (value: unknown) => {
          setQuestions((open) => open.filter((question) => question.id !== id));
          resolve(value);
        };
        setQuestions((open) => [...open, { id, useAnswer, answer }]);
      });
    Object.assign(globalThis, { vextr: { model, until } satisfies Probed });
  }, []);
  return (
    <>
      <Text>{questions.length}</Text>
      {questions.map((question) => (
        <Asked key={question.id} {...question} />
      ))}
    </>
  );
}

function Asked({ useAnswer, answer }: Question) {
  // oxlint-disable-next-line react/hooks -- a question never changes, and every question has its own component
  const value = useAnswer(model);
  useEffect(() => {
    if (value) answer(value);
  }, [value, answer]);
  return null;
}
