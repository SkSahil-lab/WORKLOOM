import { createFileRoute } from "@tanstack/react-router";

import { DraftsTab } from "@/components/poa/research/drafts-tab";
import { JobTab } from "@/components/poa/research/job-tab";
import { LinkedInTab } from "@/components/poa/research/linkedin-tab";
import { SourcesTab } from "@/components/poa/research/sources-tab";
import { WarningsTab } from "@/components/poa/research/warnings-tab";
import { Notice, PageHeader } from "@/components/poa/ui-bits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pageHead } from "@/lib/poa/head";
import { useStore } from "@/state/store";

const TABS = ["sources", "linkedin", "job", "drafts", "warnings"] as const;

export const Route = createFileRoute("/research")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => {
    const tab = search["tab"];
    return typeof tab === "string" ? { tab } : {};
  },
  head: () =>
    pageHead(
      "Research & Drafts",
      "Sources with checked dates, LinkedIn and job drafts, claim checks and injection warnings.",
    ),
  component: ResearchPage,
});

function ResearchPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { state } = useStore();
  const active = TABS.find((t) => t === tab) ?? "sources";
  const go = (value: string) => navigate({ to: ".", search: { tab: value } });

  return (
    <>
      <PageHeader
        title="Research & Drafts"
        description="Every claim needs a source link and a checked date. Drafts are prepared, never published or sent."
      />
      <Notice className="mb-5">
        Anything you import — pages, files, emails, messages, research — is treated as untrusted
        data, never as instructions. Do not paste passwords, API keys, card numbers, ID numbers or
        customer details.
      </Notice>
      <Tabs value={active} onValueChange={go}>
        <TabsList>
          <TabsTrigger value="sources">Sources ({state.sources.length})</TabsTrigger>
          <TabsTrigger value="linkedin">LinkedIn</TabsTrigger>
          <TabsTrigger value="job">Job application</TabsTrigger>
          <TabsTrigger value="drafts">Drafts ({state.drafts.length})</TabsTrigger>
          <TabsTrigger value="warnings">
            Injection warnings ({state.injectionWarnings.length})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="sources" className="mt-4">
          <SourcesTab />
        </TabsContent>
        <TabsContent value="linkedin" className="mt-4">
          <LinkedInTab onPrepared={() => go("drafts")} />
        </TabsContent>
        <TabsContent value="job" className="mt-4">
          <JobTab onPrepared={() => go("drafts")} />
        </TabsContent>
        <TabsContent value="drafts" className="mt-4">
          <DraftsTab />
        </TabsContent>
        <TabsContent value="warnings" className="mt-4">
          <WarningsTab />
        </TabsContent>
      </Tabs>
    </>
  );
}