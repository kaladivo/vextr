# Server kit

What the Vextr services share: HTTP with limits per IP, signed requests, SQLite, rate limits, metrics without personal data, clock, config reading, start and stop, and the blind lookups of the verifier and the directories.

A service is a `ServiceDefinition`: a name, a config reader, and a function that returns its routes. `runService` is its main program. `@vextr/server-kit/testing` runs one on a free port with its own state and clock.
