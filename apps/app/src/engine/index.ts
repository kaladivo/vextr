import type { Model } from "@/model/model";
import { readConfig } from "./config";
import { device } from "./device";
import { createModel } from "./model";

/** The real app on this device. */
export const createEngine = (): Model => createModel(readConfig(), device);
