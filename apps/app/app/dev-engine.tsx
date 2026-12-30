import { Redirect } from "expo-router";

/** The condition is written out so that the probe stays out of the real app. */
const Probe = process.env.EXPO_PUBLIC_VEXTR ? (require("@/engine/dev/Probe") as typeof import("@/engine/dev/Probe")).Probe : null;

/** Lets `test/browser` use the engine in a real browser, without the screens. */
export default function DevEngineRoute() {
  return Probe ? <Probe /> : <Redirect href="/" />;
}
