import { use, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, View, type ViewInstance } from "react-native";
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

  const choose = (place: Place) => {
    setTyped(null);
    onChoose(place);
    if (Platform.OS !== "web") Keyboard.dismiss();
  };
  const type = (text: string) => {
    setTyped(text);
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
          onSubmitEditing={() => places[0] && choose(places[0])}
          trailing={
            value !== "" && (
              <IconButton icon="close" size={18} label={t("common.actions.clear")} onPress={() => type("")} />
            )
          }
        />
        {places.map((place) => (
          <Row
            key={`${place.name} ${place.cell}`}
            compact
            onPress={() => choose(place)}
            aria-label={`${place.name}, ${place.region}`}
          >
            <RowText title={place.name} note={place.region} large={false} />
          </Row>
        ))}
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
