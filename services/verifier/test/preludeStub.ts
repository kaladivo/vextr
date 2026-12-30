import { cleanUpLater } from "@vextr/server-kit/testing";

interface Answer {
  status: number;
  body: object | string;
  headers?: Record<string, string>;
}

interface Call {
  path: string;
  authorization: string | null;
  body: Record<string, unknown>;
}

/** Answers like api.prelude.dev, see research/otp-prelude.md. */
export function startPreludeStub() {
  const calls: Call[] = [];
  const next: Answer[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as Record<string, unknown>;
      const path = new URL(request.url).pathname;
      calls.push({ path, authorization: request.headers.get("authorization"), body });
      const answer = next.shift() ?? defaultAnswer(path, body);
      return typeof answer.body === "string"
        ? new Response(answer.body, { status: answer.status })
        : Response.json(answer.body, { status: answer.status, headers: answer.headers });
    },
  });
  cleanUpLater(() => server.stop(true));
  return {
    url: `http://127.0.0.1:${server.port}`,
    calls,
    answerNext: (answer: Answer) => next.push(answer),
  };
}

const defaultAnswer = (path: string, body: Record<string, unknown>): Answer =>
  path === "/v2/verification"
    ? { status: 200, body: { id: "vrf_1", status: "success" } }
    : { status: 200, body: { status: body.code === "482913" ? "success" : "failure" } };
