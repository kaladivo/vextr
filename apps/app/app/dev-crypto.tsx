import * as platformCrypto from "@vextr/native-crypto";
import {
  benchmark,
  benchmarkFiles,
  benchmarkLookup,
  checks,
  noble,
  runCheck,
  type Timing,
} from "@vextr/native-crypto/dev";
import { useState } from "react";
import { Button, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const formatTiming = ({ name, count, milliseconds }: Timing) =>
  `${count} x ${name}: ${milliseconds.toFixed(0)} ms`;

async function* runChecks() {
  let failed = 0;
  for (const check of checks) {
    const { passed, detail } = await runCheck(check, platformCrypto);
    if (!passed) failed += 1;
    yield `${passed ? "PASS" : "FAIL"} ${check.name}: ${detail}`;
  }
  yield failed === 0
    ? `All ${checks.length} checks passed on ${Platform.OS}`
    : `${failed} of ${checks.length} checks FAILED on ${Platform.OS}`;
}

async function* runBenchmark(label: string, timings: AsyncIterable<Timing>) {
  for await (const timing of timings) yield `${label} ${formatTiming(timing)}`;
  yield `${label} done`;
}

const runs = [
  { title: "Run checks", start: runChecks },
  {
    title: "Measure platform secp",
    start: () => runBenchmark(Platform.OS, benchmark(platformCrypto.secp)),
  },
  {
    title: "Measure platform files",
    start: () => runBenchmark(Platform.OS, benchmarkFiles(platformCrypto)),
  },
  {
    title: "Measure platform lookup",
    start: () =>
      runBenchmark(Platform.OS, benchmarkLookup(platformCrypto.ristretto)),
  },
  {
    title: "Measure @noble lookup",
    start: () => runBenchmark("@noble", benchmarkLookup(noble.ristretto)),
  },
  {
    title: "Measure @noble secp (minutes)",
    start: () => runBenchmark("@noble", benchmark(noble.secp)),
  },
];

export default function DevCryptoScreen() {
  const [lines, setLines] = useState<readonly string[]>([]);
  const [running, setRunning] = useState(false);

  const run = async (start: () => AsyncIterable<string>) => {
    setRunning(true);
    try {
      for await (const line of start()) {
        console.log(`[dev-crypto] ${line}`);
        setLines((previous) => [...previous, line]);
        // The work blocks the JS thread, so give React a turn to show the line.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } catch (error) {
      setLines((previous) => [...previous, `FAIL ${String(error)}`]);
    }
    setRunning(false);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      {runs.map(({ title, start }) => (
        <Button
          key={title}
          title={title}
          disabled={running}
          onPress={() => void run(start)}
        />
      ))}
      <ScrollView contentContainerStyle={styles.results}>
        {lines.map((line, index) => (
          // Lines are only ever appended, so the index is a stable key.
          <Text key={index} testID="result" style={styles.line}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 8, padding: 16, backgroundColor: "white" },
  results: { gap: 4 },
  line: { color: "black", fontSize: 12 },
});
