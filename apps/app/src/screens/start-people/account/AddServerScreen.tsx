import { Redirect } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type AddProblem, type DirectoryChange, model, type ServerKind } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { ErrorLine } from "@/ui/Notes";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { DirectoryChangeButtons, DirectoryChangeRows, useAddProblemWords } from "./DirectoryChange";
import { isServerKind, kinds } from "./serverKinds";

const useAdd = (kind: ServerKind) => {
  const [address, setAddress] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [problem, setProblem] = useState<AddProblem | null>(null);
  /** A directory is only planned here, because everyone is looked up again. */
  const [change, setChange] = useState<DirectoryChange | null>(null);

  const add = async (onAdded: () => void) => {
    if (address.trim() === "" || isChecking) return;
    setIsChecking(true);
    if (kind === "directories") {
      const plan = await model.network.planDirectories({ add: address });
      if (plan.ok) setChange(plan.value);
      else setProblem(plan.reason);
    } else {
      const outcome = await model.network.add(kind, address);
      if (outcome.ok) onAdded();
      else setProblem(outcome.reason);
    }
    setIsChecking(false);
  };
  return {
    address,
    isChecking,
    problem,
    change,
    add,
    type: (text: string) => {
      setAddress(text);
      setProblem(null);
    },
  };
};

type Adding = ReturnType<typeof useAdd>;

function AddButton({ adding: { address, isChecking, add } }: { readonly adding: Adding }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <Button
      label={t(isChecking ? "account.network.addModal.checking" : "account.network.addModal.submit")}
      disabled={address.trim() === ""}
      busy={isChecking}
      onPress={() => void add(() => close())}
    />
  );
}

function Address({ adding: { address, isChecking, problem, type, add } }: { readonly adding: Adding }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  const problemWords = useAddProblemWords();
  return (
    <View style={styles.address}>
      <Field
        label={t("account.network.addModal.addressLabel")}
        placeholder={t("account.network.addModal.addressPlaceholder")}
        value={address}
        onChange={type}
        invalid={problem !== null}
        editable={!isChecking}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        inputMode="url"
        enterKeyHint="done"
        onSubmitEditing={() => void add(() => close())}
      />
      {problem && <ErrorLine>{problemWords(problem)}</ErrorLine>}
    </View>
  );
}

function AddSheet({ kind }: { readonly kind: ServerKind }) {
  const { t } = useI18n();
  const adding = useAdd(kind);
  const { change } = adding;
  if (change)
    return (
      <SheetScreen
        fallback="/account/network"
        title={t("account.network.directoriesInfo.changeConfirmTitle")}
        intro={t("account.network.directoriesInfo.changeConfirmBody")}
        footer={<DirectoryChangeButtons change={change} />}
      >
        <DirectoryChangeRows change={change} />
      </SheetScreen>
    );
  return (
    <SheetScreen
      fallback="/account/network"
      title={t("account.network.addModal.title", { kind: t(kinds[kind].one) })}
      intro={t(kinds[kind].helper)}
      footer={<AddButton adding={adding} />}
    >
      <Address adding={adding} />
    </SheetScreen>
  );
}

export function AddServerScreen({ kind }: { readonly kind: string }) {
  if (!isServerKind(kind)) return <Redirect href="/account/network" />;
  return <AddSheet kind={kind} />;
}

const styles = StyleSheet.create({ address: { paddingBottom: 14 } });
