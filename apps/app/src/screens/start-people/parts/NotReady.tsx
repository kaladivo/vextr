import { type Href, Redirect } from "expo-router";
import { Screen } from "@/ui/Screen";
import { Waiting } from "./Waiting";

/** A page whose content is not here: a moment later it is, or the list says what there is instead. */
export function NotReady({ state, list }: { readonly state: "loading" | "gone"; readonly list: Href }) {
  if (state === "gone") return <Redirect href={list} />;
  return (
    <Screen>
      <Waiting />
    </Screen>
  );
}
