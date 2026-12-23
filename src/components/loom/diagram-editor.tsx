/**
 * The Excalidraw canvas (MIT, open source, @excalidraw/excalidraw). Browser-only: load it with
 * React.lazy behind <ClientOnly>. No collaboration, AI, library download, image or embed
 * feature is switched on, and its fonts are served from this app.
 */
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import {
  convertToExcalidrawElements,
  Excalidraw,
  exportToBlob,
  exportToSvg,
  getSceneVersion,
  MainMenu,
  restoreElements,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { toast } from "sonner";

import { safeScene, saveScene, workflowSkeleton } from "@/lib/loom/diagrams";
import { downloadText } from "@/lib/poa/storage";
import { useStore } from "@/state/store";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}
// Fonts come from this app's own /excalidraw/fonts folder, never from a font CDN.
if (typeof window !== "undefined") window.EXCALIDRAW_ASSET_PATH = "/excalidraw/";

type Api = Parameters<NonNullable<React.ComponentProps<typeof Excalidraw>["excalidrawAPI"]>>[0];
type Elements = ReturnType<Api["getSceneElements"]>;

export type SaveStatus =
  { kind: "saved"; at: string } | { kind: "unsaved" } | { kind: "error"; message: string };
export type DiagramEditorHandle = {
  exportFile: (format: "excalidraw" | "png" | "svg") => Promise<void>;
  flush: () => void;
};

const UI_OPTIONS = {
  canvasActions: {
    loadScene: false,
    saveToActiveFile: false,
    export: false as const,
    saveAsImage: false,
    toggleTheme: false,
    clearCanvas: true,
    changeViewBackgroundColor: true,
  },
  tools: { image: false },
};

// Text in a drawing is data. A link inside one is never followed from here.
function blockLink(_element: unknown, event: { preventDefault: () => void }) {
  event.preventDefault();
  toast.message("Links inside a diagram are not opened from here.");
}

function fileBase(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "diagram"
  );
}

function saveBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function DiagramEditor({
  diagramId,
  onStatus,
  handle,
}: {
  diagramId: string;
  onStatus: (status: SaveStatus) => void;
  handle: Ref<DiagramEditorHandle>;
}) {
  const { state, update } = useStore();
  const stateRef = useRef(state);
  stateRef.current = state;
  const api = useRef<Api | null>(null);
  const savedVersion = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const unsaved = useRef(false);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const diagram = state.diagrams.find((d) => d.id === diagramId);
  const title = diagram?.title ?? "diagram";

  // Built once: the saved drawing, or a starting sketch for a workflow that has none yet.
  const initial = useMemo(() => {
    const current = stateRef.current.diagrams.find((d) => d.id === diagramId);
    const safe = safeScene(current?.scene ?? "");
    const wf =
      current?.linkType === "workflow"
        ? stateRef.current.loom.workflows.find((w) => w.id === current.linkId)
        : undefined;
    const elements =
      safe.elements.length === 0 && wf
        ? convertToExcalidrawElements(workflowSkeleton(wf))
        : restoreElements(safe.elements as unknown as Parameters<typeof restoreElements>[0], null);
    return {
      elements,
      seeded: safe.elements.length === 0 && wf !== undefined,
      background: safe.background,
    };
  }, [diagramId]);

  const write = useCallback(() => {
    timer.current = null;
    const scene = api.current;
    if (!scene) return;
    const elements = scene.getSceneElements();
    const raw = JSON.stringify({
      elements,
      appState: { viewBackgroundColor: scene.getAppState().viewBackgroundColor },
    });
    const safe = safeScene(raw);
    const text = JSON.stringify({
      elements: safe.elements,
      appState: { viewBackgroundColor: safe.background },
    });
    const now = new Date().toISOString();
    const result = saveScene(stateRef.current, diagramId, text, now);
    if (!result.ok) {
      unsaved.current = false;
      return onStatusRef.current({ kind: "error", message: result.error });
    }
    update((s) => {
      const again = saveScene(s, diagramId, text, now);
      return again.ok ? again.state : s;
    });
    savedVersion.current = getSceneVersion(elements);
    unsaved.current = false;
    onStatusRef.current({ kind: "saved", at: now });
  }, [diagramId, update]);

  const flush = useCallback(() => {
    if (timer.current === null) return;
    window.clearTimeout(timer.current);
    write();
  }, [write]);

  const onChange = useCallback(
    (elements: Elements) => {
      const version = getSceneVersion(elements);
      if (savedVersion.current === null) {
        // First report after loading: a seeded sketch is new work, a loaded drawing is not.
        savedVersion.current = initial.seeded ? -1 : version;
        if (!initial.seeded) return;
      }
      if (version === savedVersion.current) return;
      if (!unsaved.current) {
        unsaved.current = true;
        onStatusRef.current({ kind: "unsaved" });
      }
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(write, 700);
    },
    [initial.seeded, write],
  );

  // Leaving the page, hiding the tab or closing it saves whatever is still pending.
  useEffect(() => {
    const onHide = () => flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      flush();
    };
  }, [flush]);

  useImperativeHandle(
    handle,
    () => ({
      flush,
      exportFile: async (format) => {
        const scene = api.current;
        if (!scene) return;
        const elements = scene.getSceneElements();
        const appState = {
          ...scene.getAppState(),
          exportBackground: true,
          exportEmbedScene: false,
        };
        const base = fileBase(title);
        try {
          if (format === "excalidraw") {
            downloadText(
              `${base}.excalidraw`,
              serializeAsJSON(elements, appState, {}, "local"),
              "application/vnd.excalidraw+json",
            );
          } else if (format === "png") {
            saveBlob(
              `${base}.png`,
              await exportToBlob({ elements, appState, files: null, mimeType: "image/png" }),
            );
          } else {
            const svg = await exportToSvg({ elements, appState, files: null });
            downloadText(`${base}.svg`, svg.outerHTML, "image/svg+xml");
          }
          toast.success(`Exported ${base}.${format}.`);
        } catch {
          toast.error("The export did not work. Your drawing is still saved here.");
        }
      },
    }),
    [flush, title],
  );

  const theme = state.settings.theme;
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  // Stable props: the editor reports a change whenever a prop object is replaced.
  const initialData = useMemo(
    () => ({
      elements: initial.elements,
      appState: { viewBackgroundColor: initial.background },
      scrollToContent: true,
    }),
    [initial],
  );
  const setApi = useCallback((instance: Api) => {
    api.current = instance;
  }, []);

  return (
    <Excalidraw
      excalidrawAPI={setApi}
      initialData={initialData}
      onChange={onChange}
      theme={dark ? "dark" : "light"}
      name={title}
      langCode="en"
      aiEnabled={false}
      isCollaborating={false}
      validateEmbeddable={false}
      handleKeyboardGlobally={false}
      onLinkOpen={blockLink}
      UIOptions={UI_OPTIONS}
    >
      <MainMenu>
        <MainMenu.DefaultItems.ChangeCanvasBackground />
        <MainMenu.DefaultItems.ClearCanvas />
      </MainMenu>
    </Excalidraw>
  );
}