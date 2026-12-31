import { expect, test } from "bun:test";
import { Queue, Slots } from "../src/http/concurrency";

/** Jobs that run until they are told to finish. */
function manualJobs() {
  const started: string[] = [];
  const finish = new Map<string, () => void>();
  const job = (name: string) => () => {
    started.push(name);
    return new Promise<string>((resolve) => finish.set(name, () => resolve(name)));
  };
  return { started, job, finish: (name: string) => finish.get(name)?.() };
}

test("a queue runs waiting jobs in order and refuses what does not fit", async () => {
  const { started, job, finish } = manualJobs();
  const queue = new Queue(1, 2);
  const [a, b, c] = ["a", "b", "c"].map((name) => queue.run(job(name)));
  await expect(queue.run(job("d"))).rejects.toMatchObject({
    status: 429,
    options: { retryAfter: 5 },
  });
  expect(started).toEqual(["a"]);
  finish("a");
  expect(await a).toBe("a");
  await Bun.sleep(0);
  expect(started).toEqual(["a", "b"]);
  finish("b");
  await b;
  await Bun.sleep(0);
  finish("c");
  expect(await c).toBe("c");

  await expect(queue.run(() => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
  const last = queue.run(job("e"));
  finish("e");
  expect(await last).toBe("e");
});

test("slots are capped in total and per client, and given back", async () => {
  const { job, finish } = manualJobs();
  const slots = new Slots(3, 2);
  const first = slots.run("x", job("1"));
  void slots.run("x", job("2"));
  await expect(slots.run("x", job("3"))).rejects.toMatchObject({ status: 429 });
  void slots.run("y", job("4"));
  await expect(slots.run("z", job("5"))).rejects.toMatchObject({ status: 429 });
  finish("1");
  await first;
  const release = slots.take("z");
  await expect(slots.run("x", job("6"))).rejects.toMatchObject({ status: 429 });
  release();
  release();
  void slots.run("z", job("6"));
  await expect(slots.run("x", job("7"))).rejects.toMatchObject({ status: 429 });
});
