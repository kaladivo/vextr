import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import type { Seconds } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { ErrorLine } from "@/ui/Notes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";
import { TARGET, Touch } from "@/ui/Touch";

const WEEKS = 4;
const STEP = 15;
const MINUTES_A_DAY = 24 * 60;
const DEFAULT_HOUR = 17;

const startOfDay = (date: Date, days = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const toSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
const nowInSeconds = () => Math.floor(Date.now() / 1000);
const mondayOf = (date: Date) => startOfDay(date, -((date.getDay() + 6) % 7));

const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** Minutes after midnight, from "17:30", "17.30", "1730" or "17". */
const parseClock = (typed: string) => {
  const [, hours, minutes = "0"] = /^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*$/.exec(typed) ?? [];
  if (hours === undefined || Number(hours) > 23 || Number(minutes) > 59) return null;
  return Number(hours) * 60 + Number(minutes);
};

const startOf = (time: Seconds | null) => {
  if (time === null) return { day: startOfDay(new Date(), 1), minutes: DEFAULT_HOUR * 60 };
  const date = new Date(time * 1000);
  return { day: startOfDay(date), minutes: date.getHours() * 60 + date.getMinutes() };
};

/** Four weeks of days and a time that can be typed. */
export function WhenSheet({
  open,
  onClose,
  time,
  onChoose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly time: Seconds | null;
  readonly onChoose: (time: Seconds | null) => void;
}) {
  // Every visit starts with what is in the form.
  const [start, setStart] = useState(() => startOf(time));
  const [now, setNow] = useState(nowInSeconds);
  const [wasOpen, setWasOpen] = useState(open);
  const [typed, setTyped] = useState(clock(start.minutes));
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStart(startOf(time));
      setNow(nowInSeconds());
      setTyped(clock(startOf(time).minutes));
    }
  }
  const { t } = useI18n();
  const minutes = parseClock(typed);
  const { day } = start;
  const chosen =
    minutes === null
      ? null
      : toSeconds(new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60));
  const isPast = chosen !== null && chosen < now;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("chats.trade.fields.time")}
      footer={
        <Answers
          canClear={time !== null}
          onClear={() => onChoose(null)}
          onDone={chosen === null || isPast ? undefined : () => onChoose(chosen)}
        />
      }
    >
      <Days chosen={day} onChoose={(next) => setStart({ ...start, day: next })} />
      <View style={styles.time}>
        <Joined>
          <Field
            label={t("chats.trade.fields.time")}
            value={typed}
            onChange={setTyped}
            onBlur={() => minutes !== null && setTyped(clock(minutes))}
            inputMode="numeric"
            enterKeyHint="done"
            maxLength={5}
            selectTextOnFocus
            invalid={minutes === null || isPast}
            trailing={<Steps onStep={(step) => setTyped(clock(stepped(minutes ?? DEFAULT_HOUR * 60, step)))} />}
          />
        </Joined>
      </View>
      {isPast && <ErrorLine>{t("chats.trade.when.past")}</ErrorLine>}
    </Sheet>
  );
}

const stepped = (minutes: number, step: -1 | 1) => {
  const next = step > 0 ? Math.floor(minutes / STEP) + 1 : Math.ceil(minutes / STEP) - 1;
  return (next * STEP + MINUTES_A_DAY) % MINUTES_A_DAY;
};

function Steps({ onStep }: { readonly onStep: (step: -1 | 1) => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.steps}>
      <View style={styles.flipped}>
        <IconButton
          icon="next"
          size={20}
          background="page"
          label={t("chats.trade.when.earlier")}
          onPress={() => onStep(-1)}
        />
      </View>
      <IconButton
        icon="next"
        size={20}
        background="page"
        label={t("chats.trade.when.later")}
        onPress={() => onStep(1)}
      />
    </View>
  );
}

function Days({ chosen, onChoose }: { readonly chosen: Date; readonly onChoose: (day: Date) => void }) {
  const { format } = useI18n();
  const { t } = useI18n();
  const [today] = useState(() => startOfDay(new Date()));
  const first = mondayOf(today);
  const [page, setPage] = useState(() => pageOf(first, chosen));
  const start = startOfDay(first, page * WEEKS * 7);
  const days = Array.from({ length: WEEKS * 7 }, (_, index) => startOfDay(start, index));
  const last = days.at(-1) ?? start;
  return (
    <View>
      <View style={styles.head}>
        <View style={styles.flipped}>
          <IconButton
            icon="next"
            size={20}
            label={t("chats.trade.when.previousWeeks")}
            disabled={page === 0}
            onPress={() => setPage(page - 1)}
          />
        </View>
        <Text strong centred style={styles.range}>
          {`${format.day(toSeconds(start))} – ${format.day(toSeconds(last))}`}
        </Text>
        <IconButton icon="next" size={20} label={t("chats.trade.when.nextWeeks")} onPress={() => setPage(page + 1)} />
      </View>
      <View style={styles.week} aria-hidden>
        {days.slice(0, 7).map((day) => (
          <Text key={day.getTime()} variant="meta" colour="ink2" centred cap={1.3} style={styles.cell}>
            {weekday(format.weekdayTime(toSeconds(day)))}
          </Text>
        ))}
      </View>
      {Array.from({ length: WEEKS }, (_, week) => (
        <View key={week} style={styles.week}>
          {days.slice(week * 7, week * 7 + 7).map((day) => (
            <Day
              key={day.getTime()}
              day={day}
              isChosen={day.getTime() === chosen.getTime()}
              isToday={day.getTime() === today.getTime()}
              isPast={day < today}
              onChoose={onChoose}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const pageOf = (first: Date, day: Date) =>
  Math.max(0, Math.floor(Math.round((day.getTime() - first.getTime()) / 86_400_000) / (WEEKS * 7)));

/** "Mon" of "Mon 17:30" */
const weekday = (weekdayTime: string) => weekdayTime.split("\u00a0")[0];

function Day({
  day,
  isChosen,
  isToday,
  isPast,
  onChoose,
}: {
  readonly day: Date;
  readonly isChosen: boolean;
  readonly isToday: boolean;
  readonly isPast: boolean;
  readonly onChoose: (day: Date) => void;
}) {
  const { format } = useI18n();
  const colours = useColours();
  const at = toSeconds(day);
  return (
    <Touch
      role="radio"
      aria-checked={isChosen}
      aria-label={`${weekday(format.weekdayTime(at))} ${format.day(at)}`}
      disabled={isPast}
      onPress={() => onChoose(day)}
      style={[
        styles.cell,
        styles.day,
        isToday && { backgroundColor: colours.tile },
        isChosen && { backgroundColor: colours.soft },
      ]}
    >
      <Text
        variant="large"
        strong={isChosen || isToday}
        centred
        cap={1.3}
        colour={isChosen ? "onsoft" : isPast ? "ink2" : "ink"}
        style={isPast && styles.past}
      >
        {String(day.getDate())}
      </Text>
    </Touch>
  );
}

function Answers({
  canClear,
  onClear,
  onDone,
}: {
  readonly canClear: boolean;
  readonly onClear: () => void;
  readonly onDone: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <View style={styles.answers}>
      {canClear && <Button kind="quiet" label={t("common.actions.clear")} onPress={() => close(onClear)} />}
      <Button grow label={t("common.actions.done")} disabled={!onDone} onPress={() => close(onDone)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flipped: { transform: [{ rotate: "180deg" }] },
  head: { flexDirection: "row", alignItems: "center" },
  range: { flex: 1 },
  week: { flexDirection: "row" },
  cell: { flex: 1, minWidth: 0 },
  day: { minHeight: TARGET, borderRadius: radius.small, justifyContent: "center" },
  past: { opacity: 0.5 },
  time: { paddingTop: 12 },
  steps: { flexDirection: "row", gap: 6, marginRight: -6 },
  answers: { flexDirection: "row", gap: 8 },
});
