# @vextr/unified-push

Wakes the closed app on Android through [UnifiedPush](https://unifiedpush.org), without Google.

    import { unifiedPush } from "@vextr/unified-push";

    unifiedPush?.use(distributor);
    unifiedPush?.register(["friends", "chats"]);
    unifiedPush?.onAddresses(() => send(unifiedPush.addresses()));

`unifiedPush` is `null` on the web and on iOS. `src/types.ts` describes each function.

Google is another way, in builds that have a project at Expo ([how to set it up](../../apps/app/README.md#pushes-through-google-and-apple)). Its pushes arrive in JavaScript, in `apps/app/src/engine/device/expoPush.ts`. Nothing keeps the app alive after them, so `googlePush.onPush(channel)` starts the same job as a push of a distributor. The library of Firebase asks Google for an address only when somebody chooses this.

## From a push to the engine

1. A distributor, another app such as Sunup or ntfy, keeps a connection to its push server. It hands a push to `WakeService`. Android then gives our app a few seconds.
2. `WakeService` notes the time and enqueues `WakeWorker`, a job that Android runs at once and also in Doze.
3. `WakeWorker` runs the task that the app registered with expo-background-task, and lives until it is done. What arrives in the meantime starts one more run after it, not one each.
4. The app asks `woken()` which channels the run is for, and answers only on those. See section 5 of [docs/PROTOCOL.md](../../docs/PROTOCOL.md) for the reason. Without a channel it takes the run for one that the system started by itself.

Nobody reads the content of a push. A new address starts a run, too, so that the app can pass it on while it is closed.

The worker calls `executeTask` of expo-background-task directly. `BackgroundTaskScheduler.runTasks` would add one more link to the chain of periodic checks with every push.

## What is stored

The chosen distributor, the names of the channels, the address and public keys of each, the time of the last push, and the channels that no run has looked at yet. The library keeps the private keys in its own database. `use(null)` ends all channels and deletes all of it. Call it when an account is deleted.

The app has `allowBackup: false`, so that addresses do not get into a backup. Some phones still copy settings to a new phone. Call `use` with the setting of the account at every start, and what does not belong to it goes away.

## Libraries

`org.unifiedpush.android:connector`, Apache-2.0, with Tink inside. The version of `androidx.work` has to be the one of expo-background-task.
