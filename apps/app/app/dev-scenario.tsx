import { type Href, Redirect, useLocalSearchParams } from "expo-router";
import { useLayoutEffect, useReducer } from "react";
import { useSession } from "@/model";

/** The condition is written out so that the demo stays out of the real app, see `src/model/index.ts`. */
const demo = process.env.EXPO_PUBLIC_DEMO ? (require("@/model/demo") as typeof import("@/model/demo")) : null;

const starts = { opening: "/market", none: "/welcome", restoring: "/restore/progress", rules: "/rules", ready: "/market" } as const;

const load = (name: string | undefined) => {
  const scenario = demo?.scenarios.find((known) => known === name);
  if (scenario) demo?.loadScenario(scenario);
};

/** `/dev-scenario?name=offline&to=/chats` changes the demo and opens a page in it. */
export default function DevScenarioRoute() {
  return demo ? <ScenarioLoader /> : <Redirect href="/" />;
}

function ScenarioLoader() {
  const { name, to } = useLocalSearchParams<{ name?: string; to?: string }>();
  const { state } = useSession();
  const [loaded, showLoaded] = useReducer((_: string | undefined, next: string) => next, undefined);
  useLayoutEffect(() => {
    load(name);
    showLoaded(name ?? "");
  }, [name]);
  return loaded === undefined ? null : <Redirect href={(to ?? starts[state]) as Href} />;
}
