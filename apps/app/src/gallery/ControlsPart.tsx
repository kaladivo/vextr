import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "@/ui/Button";
import { Chip, ChipStrip, ChipWrap, IconChip, RemovableChip, TextTabs } from "@/ui/Chip";
import { CodeField, Field, SearchField, TileField } from "@/ui/Field";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { ErrorLine } from "@/ui/Notes";
import { Tile } from "@/ui/Tile";
import { Checkbox, Radio, Switch } from "@/ui/Toggle";
import { Example } from "./Example";

const nothing = () => {};

export function ControlsPart() {
  const [chosen, setChosen] = useState<readonly string[]>(["Buy bitcoin"]);
  const [tab, setTab] = useState<"mine" | "scan" | "link">("mine");
  const [text, setText] = useState("604 118 214");
  const [code, setCode] = useState("481902");
  const [search, setSearch] = useState("");
  const toggle = (name: string) =>
    setChosen((now) => (now.includes(name) ? now.filter((other) => other !== name) : [...now, name]));
  return (
    <>
      <Example title="Buttons">
        <Button label="Main" onPress={nothing} />
        <Button label="Main" onPress={nothing} busy />
        <Button label="Main" onPress={nothing} disabled />
        <Button label="Quiet" kind="quiet" icon="plus" onPress={nothing} />
        <Button label="Text only" kind="text" onPress={nothing} />
        <Button label="Block" kind="text" danger onPress={nothing} />
        <View style={styles.row}>
          <Button label="Decline" kind="quiet" small grow onPress={nothing} />
          <Button label="Accept" small grow onPress={nothing} />
        </View>
        <View style={styles.row}>
          <IconButton icon="search" label="Search" onPress={nothing} />
          <IconButton icon="filter" label="Filters" background="tile" onPress={nothing} />
          <IconButton icon="filter" label="Filters, on" background="soft" onPress={nothing} />
          <IconButton icon="send" label="Send" disabled onPress={nothing} />
        </View>
      </Example>
      <Example title="Chips">
        <View style={styles.edge}>
          <ChipStrip>
            <IconChip icon="filter" label="Filters" chosen={false} onPress={nothing} />
            {["Buy bitcoin", "Sell bitcoin", "Buy things", "Sell things"].map((name) => (
              <Chip key={name} label={name} chosen={chosen.includes(name)} onPress={() => toggle(name)} />
            ))}
          </ChipStrip>
        </View>
        <ChipWrap>
          <RemovableChip label="Brno, within 25 km" spokenLabel="Remove Brno" onRemove={nothing} />
          <RemovableChip label="Lightning" spokenLabel="Remove Lightning" onRemove={nothing} />
          <Chip label="Disabled" chosen={false} disabled onPress={nothing} />
        </ChipWrap>
        <TextTabs
          tabs={[
            { name: "mine", label: "My code" },
            { name: "scan", label: "Scan" },
            { name: "link", label: "Link" },
          ]}
          chosen={tab}
          onChoose={setTab}
        />
      </Example>
      <Example title="Switch, radio, checkbox">
        <View style={styles.row}>
          <Switch on />
          <Switch on={false} />
          <Radio on />
          <Radio on={false} />
          <Checkbox on />
          <Checkbox on={false} />
        </View>
      </Example>
      <Example title="Fields">
        <Joined>
          <Field label="Phone number" value={text} onChange={setText} inputMode="tel" />
          <Field label="Wrong" value={text} onChange={setText} invalid />
          <Joined sideBySide>
            <Field label="Min" value="" onChange={nothing} placeholder="Any price" />
            <Field label="Max" value="15 000" onChange={nothing} />
          </Joined>
          <Field label="Details" value={"Dvě sezóny.\nNový řetěz."} onChange={nothing} multiline />
        </Joined>
        <ErrorLine>That number is not valid. Check it and try again.</ErrorLine>
        <Tile style={styles.tile}>
          <TileField label="Key" value="" placeholder="nsec1…" onChange={nothing} />
        </Tile>
        <SearchField label="Search contacts" value={search} onChange={setSearch} clearLabel="Clear search" />
        <CodeField label="Code" value={code} onChange={setCode} invalid={code === "481902"} />
        <CodeField label="Code" value="48" onChange={nothing} />
      </Example>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  edge: { marginHorizontal: -16 },
  tile: { padding: 16 },
});
