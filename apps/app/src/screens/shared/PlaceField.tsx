import { use, useEffect, useId, useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, type TextInputKeyPressEvent, View, type ViewInstance } from "react-native";
import { useI18n } from "@/i18n";
import { type Place, usePlaces } from "@/model";
import { Field } from "@/ui/Field";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { Row, RowText } from "@/ui/Row";
import { ScrollContext, scrollToTop } from "@/ui/scroll";
import { Text } from "@/ui/Text";
import { usesMouse } from "@/ui/usesMouse";

const MAX_RESULTS = 5;
/** React Native does not know the name. */
const listbox = { role: "listbox" } as object;

/** Finds a town while typing. Nobody learns what is typed, because the list of places is on the device. */
export function PlaceField({
  label,
  chosen,
  onChoose,
  onClear,
  autoFocus = false,
}: {
  readonly label: string;
  /** The name of the place that is chosen already. */
  readonly chosen?: string;
  readonly onChoose: (place: Place) => void;
  readonly onClear: () => void;
  readonly autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const scroll = use(ScrollContext);
  const [typed, setTyped] = useState<string | null>(null);
  const search = typed?.trim() ?? "";
  const places = usePlaces(search).slice(0, MAX_RESULTS);
  const isSearching = search !== "";
  const field = useRef<ViewInstance>(null);
  useEffect(() => {
    if (isSearching && !usesMouse && scroll?.current && field.current) scrollToTop(scroll.current, field.current);
  }, [isSearching, scroll]);
  const value = typed ?? chosen ?? "";

  // The arrows move a mark, and Enter takes the marked place.
  const [marked, setMarked] = useState(0);
  const listId = useId();
  const optionId = (index: number) => `${listId}-${index}`;
  const onKeyPress = (event: TextInputKeyPressEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.nativeEvent.key];
    if (!step || places.length === 0) return;
    event.preventDefault();
    setMarked((marked + step + places.length) % places.length);
  };
  const combobox = usesMouse && {
    role: "combobox" as const,
    "aria-autocomplete": "list",
    "aria-expanded": places.length > 0,
    "aria-controls": listId,
    ...(places.length > 0 && { "aria-activedescendant": optionId(marked) }),
    onKeyPress,
  };

  const choose = (place: Place) => {
    const { name, region } = place;
    const isNamesake = places.some((other) => other !== place && other.name === name);
    setTyped(null);
    onChoose(isNamesake ? { ...place, name: `${name}, ${region}` } : place);
    if (Platform.OS !== "web") Keyboard.dismiss();
  };
  const type = (text: string) => {
    setTyped(text);
    setMarked(0);
    if (text === "" || chosen !== undefined) onClear();
  };
  return (
    <View ref={field}>
      <Joined>
        <Field
          label={label}
          value={value}
          autoFocus={autoFocus}
          autoCorrect={false}
          autoComplete="off"
          enterKeyHint="done"
          onChange={type}
          onSubmitEditing={() => places[marked] && choose(places[marked])}
          {...combobox}
          trailing={
            value !== "" && (
              <IconButton icon="close" size={18} label={t("common.actions.clear")} onPress={() => type("")} />
            )
          }
        />
        {places.length > 0 && (
          <View id={listId} aria-label={label} {...listbox}>
            <Joined>
              {places.map((place, index) => {
                const isMarked = usesMouse && index === marked;
                return (
                  <Row
                    key={`${place.name} ${place.cell}`}
                    id={optionId(index)}
                    role="option"
                    compact
                    selected={isMarked}
                    onPress={() => choose(place)}
                    aria-label={`${place.name}, ${place.region}`}
                  >
                    <RowText title={place.name} note={place.region} large={false} selected={isMarked} />
                  </Row>
                );
              })}
            </Joined>
          </View>
        )}
        {isSearching && places.length === 0 && (
          <Row compact>
            <View role="status" style={styles.nothing}>
              <Text colour="ink2">{t("common.place.notFound")}</Text>
            </View>
          </Row>
        )}
      </Joined>
    </View>
  );
}

const styles = StyleSheet.create({ nothing: { paddingVertical: 6 } });
