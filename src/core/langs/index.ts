// Registry of template-based languages, by display name.
import type { LangSpec } from "../templates";
import { CLIKE_SPECS } from "./clike";
import { SCRIPTING_SPECS } from "./scripting";
import { CLASSIC_SPECS } from "./classic";
import { PSEUDO_SPECS } from "./pseudo";

export const TEMPLATE_SPECS: Record<string, LangSpec> = Object.fromEntries([...CLIKE_SPECS, ...SCRIPTING_SPECS, ...CLASSIC_SPECS, ...PSEUDO_SPECS].map((s) => [s.name, s]));
