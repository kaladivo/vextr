import { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { type DirectoryChange, model } from "@/model";
import { ErrorLine } from "@/ui/Notes";
import { SheetScreen } from "@/ui/sheet";
import { Waiting } from "../parts/Waiting";
import { DirectoryChangeButtons, DirectoryChangeRows, useAddProblemWords } from "./DirectoryChange";

type Plan = Awaited<ReturnType<typeof model.network.planDirectories>>;

const usePlan = (add: string | undefined, remove: string | undefined) => {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    let isHere = true;
    const wanted = add !== undefined ? { add } : remove !== undefined ? { remove } : "reset";
    void model.network.planDirectories(wanted).then((next) => isHere && setPlan(next));
    return () => {
      isHere = false;
    };
  }, [add, remove]);
  return plan;
};

/** Shows what changes before it does. Without an address it goes back to the recommended ones. */
export function DirectoryChangeScreen({
  add,
  remove,
}: {
  readonly add?: string | undefined;
  readonly remove?: string | undefined;
}) {
  const { t } = useI18n();
  const problemWords = useAddProblemWords();
  const plan = usePlan(add, remove);
  const change: DirectoryChange | null = plan?.ok ? plan.value : null;
  const isChange = change?.rows.some((row) => row.change !== "stays") ?? false;
  return (
    <SheetScreen
      fallback="/account/network"
      title={t("account.network.directoriesInfo.changeConfirmTitle")}
      intro={t("account.network.directoriesInfo.changeConfirmBody")}
      footer={isChange && change && <DirectoryChangeButtons change={change} />}
    >
      {change && <DirectoryChangeRows change={change} />}
      {!plan && <Waiting />}
      {plan && !plan.ok && <ErrorLine>{problemWords(plan.reason)}</ErrorLine>}
    </SheetScreen>
  );
}
