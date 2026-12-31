import type { ReactNode } from "react";
import { entryName } from "../parts/entryName";

type Props = { readonly recoveryKey: string; readonly children: ReactNode };

/** Password managers fill in and save a password together with a user name. */
export function RecoveryKeyForm({ recoveryKey, children }: Props) {
  const name = recoveryKey && entryName(recoveryKey);
  return (
    <form method="post" onSubmit={(event) => event.preventDefault()}>
      {/* A new input for every name, because Chromium remembers the one it filled in and would save another key under it. */}
      <input key={name} name="username" autoComplete="username" defaultValue={name} hidden />
      {children}
    </form>
  );
}
