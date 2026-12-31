import { useState } from "react";
import { useI18n } from "@/i18n";
import { model, type Waking } from "@/model";
import { ErrorLine } from "@/ui/Notes";
import { SwitchRow } from "@/ui/Row";
import { Tile } from "@/ui/Tile";

/** Whether the browser may show a notice while no page of Vextr is open. */
export function BrowserPart({ waking: { distributors, chosen }, isOn }: { readonly waking: Waking; readonly isOn: boolean }) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "trying" | "failed">("idle");
  const change = async (on: boolean) => {
    model.account.setWaking(on ? (distributors[0]?.id ?? null) : null);
    if (!on) return setState("idle");
    setState("trying");
    const { ok } = await model.account.tryWaking();
    if (!ok) model.account.setWaking(null);
    setState(ok ? "idle" : "failed");
  };
  return (
    <>
      <Tile>
        <SwitchRow
          background="none"
          title={t("account.notifications.browser.title")}
          note={t("account.notifications.browser.helper")}
          on={isOn && chosen !== null}
          disabled={!isOn || state === "trying"}
          onChange={(on) => void change(on)}
        />
      </Tile>
      {state === "failed" && <ErrorLine>{t("account.notifications.browser.failed")}</ErrorLine>}
    </>
  );
}
