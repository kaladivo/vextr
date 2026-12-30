import { Redirect } from "expo-router";

/** An old or a wrong address. The market is more useful than an apology. */
export default function NotFoundRoute() {
  return <Redirect href="/" />;
}
