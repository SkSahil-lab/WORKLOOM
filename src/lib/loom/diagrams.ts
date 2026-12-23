/**
 * Diagrams drawn with the open-source Excalidraw editor. A diagram is a drawing and nothing
 * more: no function here reads a diagram to decide what a workflow does, and none runs one.
 * Imported files are untrusted: embeds and images are dropped and their text is only stored.
 */
import { z } from "zod";

import { sensitiveMessage } from "@/lib/poa/guards";
import type { AppState } from "@/lib/poa/schema";

import type { Workflow } from "./schema";
import { ACTIONS, CONDITIONS, describeTrigger, requiresApproval, type Clock } from "./workflows";

const text = (max: number) => z.string().max(max);

export const DIAGRAM_KINDS = [
  "workflow",
  "architecture",
  "process",
  "data-flow",
  "decision",
  "context",
] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];
export const DIAGRAM_KIND_LABEL: Record<DiagramKind, string> = {
  workflow: "Workflow sketch",
  architecture: "Project architecture",
  process: "Process map",
  "data-flow": "Data-flow / integrations",
  decision: "Decision map",
  context: "System context",
};
export const LINK_TYPES = ["none", "project", "workflow", "workstream"] as const;
export type DiagramLinkType = (typeof LINK_TYPES)[number];

/** One diagram may use this much of the browser's storage. Larger drawings must be kept as files. */
export const SCENE_MAX = 300_000;
export const DIAGRAMS_MAX = 30;

export const diagramSchema = z.object({
  id: text(60),
  title: text(120),
  kind: z.enum(DIAGRAM_KINDS),
  linkType: z.enum(LINK_TYPES),
  /** Project id, workflow id or workstream name, by link type. */
  linkId: text(120),
  linkLabel: text(120),
  /** JSON text: { elements, appState: { viewBackgroundColor } }. No images, no embeds. */
  scene: text(SCENE_MAX),
  createdAt: text(40),
  updatedAt: text(40),
});
export type Diagram = z.infer<typeof diagramSchema>;

export type DiagramResult =
  { ok: true; state: AppState; id: string } | { ok: false; error: string };

export function createDiagram(
  state: AppState,
  input: {
    title: string;
    kind: DiagramKind;
    linkType: DiagramLinkType;
    linkId: string;
    linkLabel: string;
    scene?: string;
  },
  clock: Clock,
): DiagramResult {
  const title = input.title.trim().slice(0, 120);
  if (title.length === 0) return { ok: false, error: "Give the diagram a name." };
  if (state.diagrams.length >= DIAGRAMS_MAX)
    return {
      ok: false,
      error: `This browser keeps up to ${DIAGRAMS_MAX} diagrams. Export and delete one first.`,
    };
  const sensitive = sensitiveMessage([title]);
  if (sensitive) return { ok: false, error: sensitive };
  const scene = input.scene ?? "";
  if (scene.length > SCENE_MAX)
    return {
      ok: false,
      error: "That drawing is too large to keep in this browser. Keep it as a file instead.",
    };
  const id = clock.newId();
  const diagram: Diagram = {
    id,
    title,
    kind: input.kind,
    linkType: input.linkType,
    linkId: input.linkType === "none" ? "" : input.linkId.slice(0, 120),
    linkLabel: input.linkType === "none" ? "" : input.linkLabel.slice(0, 120),
    scene,
    createdAt: clock.now,
    updatedAt: clock.now,
  };
  return { ok: true, id, state: { ...state, diagrams: [diagram, ...state.diagrams] } };
}

/** Saves the drawing. Changes nothing except that one diagram. */
export function saveScene(
  state: AppState,
  id: string,
  scene: string,
  now: string,
): { ok: true; state: AppState } | { ok: false; error: string } {
  if (!state.diagrams.some((d) => d.id === id))
    return { ok: false, error: "That diagram no longer exists." };
  if (scene.length > SCENE_MAX)
    return {
      ok: false,
      error: "Too large to save in this browser. Export it as a file to keep it.",
    };
  const sensitive = sensitiveMessage(sceneTexts(scene));
  if (sensitive) return { ok: false, error: sensitive };
  return {
    ok: true,
    state: {
      ...state,
      diagrams: state.diagrams.map((d) => (d.id === id ? { ...d, scene, updatedAt: now } : d)),
    },
  };
}

export function renameDiagram(state: AppState, id: string, title: string, now: string): AppState {
  const clean = title.trim().slice(0, 120);
  if (clean.length === 0 || sensitiveMessage([clean])) return state;
  return {
    ...state,
    diagrams: state.diagrams.map((d) => (d.id === id ? { ...d, title: clean, updatedAt: now } : d)),
  };
}

export function deleteDiagram(state: AppState, id: string): AppState {
  return { ...state, diagrams: state.diagrams.filter((d) => d.id !== id) };
}

export function diagramsFor(state: AppState, linkType: DiagramLinkType, linkId: string): Diagram[] {
  return state.diagrams.filter((d) => d.linkType === linkType && d.linkId === linkId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const DROPPED_TYPES = new Set(["image", "embeddable", "iframe"]);

/** The words written in a scene, for the secrets and instruction checks. */
export function sceneTexts(scene: string): string[] {
  try {
    const json: unknown = JSON.parse(scene);
    if (!isRecord(json) || !Array.isArray(json["elements"])) return [];
    return json["elements"].flatMap((e) =>
      isRecord(e) && typeof e["text"] === "string" ? [e["text"]] : [],
    );
  } catch {
    return [];
  }
}

/** Keeps shapes, lines and text; removes images, embedded pages, links and custom data. */
function reduceElements(input: unknown[]): {
  elements: Record<string, unknown>[];
  dropped: number;
} {
  let dropped = 0;
  const elements: Record<string, unknown>[] = [];
  for (const el of input) {
    if (!isRecord(el) || typeof el["type"] !== "string" || typeof el["id"] !== "string") {
      dropped += 1;
      continue;
    }
    if (DROPPED_TYPES.has(el["type"])) {
      dropped += 1;
      continue;
    }
    const { link, customData: _custom, ...rest } = el;
    if (link !== undefined && link !== null) dropped += 1;
    elements.push({ ...rest, link: null });
  }
  return { elements, dropped };
}

/** A saved scene, reduced again before it is handed to the editor. A damaged scene opens empty. */
export function safeScene(scene: string): {
  elements: Record<string, unknown>[];
  background: string;
} {
  try {
    const json: unknown = JSON.parse(scene);
    if (!isRecord(json) || !Array.isArray(json["elements"]))
      return { elements: [], background: "#ffffff" };
    const appState = isRecord(json["appState"]) ? json["appState"] : {};
    const bg = appState["viewBackgroundColor"];
    return {
      elements: reduceElements(json["elements"]).elements,
      background: typeof bg === "string" && /^#[0-9a-f]{3,8}$/i.test(bg) ? bg : "#ffffff",
    };
  } catch {
    return { elements: [], background: "#ffffff" };
  }
}

export type ImportedScene =
  { ok: true; scene: string; dropped: number; texts: string[] } | { ok: false; error: string };

/**
 * Checks a .excalidraw file and reduces it to shapes, lines and text. Images, embedded web
 * pages and links are removed, app settings other than the background are ignored, and the
 * text is returned so the caller can log anything that reads like an instruction.
 */
export function parseExcalidrawFile(raw: string): ImportedScene {
  if (raw.length > 5_000_000) return { ok: false, error: "That file is too large to open here." };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file is not a readable .excalidraw file." };
  }
  if (!isRecord(json) || json["type"] !== "excalidraw" || !Array.isArray(json["elements"]))
    return { ok: false, error: "That file is not an Excalidraw drawing." };
  const { elements, dropped } = reduceElements(json["elements"]);
  const appState = isRecord(json["appState"]) ? json["appState"] : {};
  const background =
    typeof appState["viewBackgroundColor"] === "string" &&
    /^#[0-9a-f]{3,8}$/i.test(appState["viewBackgroundColor"])
      ? appState["viewBackgroundColor"]
      : "#ffffff";
  const scene = JSON.stringify({ elements, appState: { viewBackgroundColor: background } });
  if (scene.length > SCENE_MAX)
    return { ok: false, error: "That drawing is too large to keep in this browser." };
  const texts = sceneTexts(scene);
  const sensitive = sensitiveMessage(texts);
  if (sensitive) return { ok: false, error: sensitive };
  return { ok: true, scene, dropped, texts };
}

export type SkeletonBox = {
  type: "rectangle" | "diamond" | "ellipse";
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  backgroundColor: string;
  strokeColor: string;
  label: { text: string; fontSize: number; fontFamily: number };
};
export type SkeletonArrow = { type: "arrow"; x: number; y: number; points: [number, number][] };
export type Skeleton = SkeletonBox | SkeletonArrow;

/**
 * A starting sketch for a workflow: trigger, conditions, then each step, with an approval
 * gate drawn before every step that leaves the app. It is a picture of the definition at the
 * moment it was made; editing the picture never changes the workflow.
 */
export function workflowSkeleton(wf: Workflow): Skeleton[] {
  const boxes: SkeletonBox[] = [];
  let y = 0;
  const WIDTH = 400;
  const GAP = 70;
  // Short lines keep the words inside the shape whatever font the browser has loaded.
  const wrap = (label: string): string =>
    label
      .split("\n")
      .flatMap((line) => line.match(/.{1,30}(?:\s|$)|\S{31,}/g) ?? [line])
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 7)
      .join("\n");
  const add = (type: SkeletonBox["type"], label: string, fill: string): void => {
    const textValue = wrap(label);
    const lines = textValue.split("\n").length;
    const height = (type === "rectangle" ? 50 : 90) + lines * 26;
    boxes.push({
      type,
      id: `n${boxes.length}`,
      x: 0,
      y,
      width: WIDTH,
      height,
      backgroundColor: fill,
      strokeColor: "#1e1e1e",
      // Family 2 is the plain sans: it measures the same before and after the editor fonts load.
      label: { text: textValue, fontSize: 16, fontFamily: 2 },
    });
    y += height + GAP;
  };
  add("ellipse", `START\n${describeTrigger(wf)}`, "#b2f2bb");
  if (wf.conditions.length > 0) {
    add(
      "diamond",
      `ONLY IF\n${wf.conditions.map((c) => `${CONDITIONS[c.type].label}${c.value ? ` ${c.value}` : ""}`).join("\n")}`,
      "#fff3bf",
    );
  }
  for (const a of wf.actions) {
    const def = ACTIONS[a.type];
    if (requiresApproval(def.riskClass)) add("diamond", "YOUR APPROVAL\nexact payload", "#ffd8a8");
    add(
      "rectangle",
      `${def.label}\n→ ${a.destination}${requiresApproval(def.riskClass) ? "\n(simulated)" : ""}`,
      requiresApproval(def.riskClass) ? "#ffe3e3" : "#d0ebff",
    );
  }
  add("ellipse", "Result in the\nAutomation Monitor", "#e9ecef");
  const arrows: SkeletonArrow[] = boxes.slice(0, -1).map((box) => ({
    type: "arrow",
    x: WIDTH / 2,
    y: box.y + box.height + 8,
    points: [
      [0, 0],
      [0, GAP - 16],
    ],
  }));
  return [...boxes, ...arrows];
}