import { StatusBar } from "react-native";

/** Around a picture that is dark in both themes. */
export const LightStatusBar = ({ on = true }: { readonly on?: boolean }) => on && <StatusBar barStyle="light-content" />;
