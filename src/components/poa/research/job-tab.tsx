import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmButton, FieldRow, Notice, Panel } from "@/components/poa/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildApplication, buildJobEvidence } from "@/lib/poa/jobs";
import type { Draft } from "@/lib/poa/schema";
import { formatDateTime } from "@/lib/poa/storage";
import { blockedForSensitive, newId, useStore, withInjectionWarnings } from "@/state/store";

const MAX_RESUME = 60_000;

export function JobTab({ onPrepared }: { onPrepared: () => void }) {
  const { state, update, replace } = useStore();
  const resume = state.masterResume;
  const [resumeText, setResumeText] = useState(resume?.text ?? "");
  const [fileName, setFileName] = useState(resume?.fileName ?? "");
  const [resumeError, setResumeError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setResumeText(resume?.text ?? "");
    setFileName(resume?.fileName ?? "");
  }, [resume]);

  const readFile = async (file: File) => {
    if (!/\.(txt|md)$/i.test(file.name)) {
      setResumeError(
        "Only plain text files (.txt or .md) can be read here. For a PDF or Word file, paste the text instead.",
      );
      return;
    }
    if (file.size > MAX_RESUME) {
      setResumeError("That file is too large for a resume. Paste the text instead.");
      return;
    }
    setResumeError("");
    setResumeText(await file.text());
    setFileName(file.name);
  };

  const saveResume = () => {
    const value = resumeText.trim();
    if (value.length < 80) return setResumeError("Paste or upload your full master resume.");
    if (value.length > MAX_RESUME) return setResumeError("The resume text is too long.");
    if (blockedForSensitive(value)) return;
    setResumeError("");
    update((s) => ({
      ...s,
      masterResume: { text: value, fileName, updatedAt: new Date().toISOString() },
    }));
    toast.success("Master resume saved in this browser.");
  };

  const generate = () => {
    if (!resume) return;
    const next: Record<string, string> = {};
    if (jobTitle.trim().length === 0) next["jobTitle"] = "Enter the job title.";
    if (description.trim().length < 80) next["description"] = "Paste the job description.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (blockedForSensitive(jobTitle, company, description)) return;

    const app = buildApplication({
      resume: resume.text,
      jobTitle,
      company,
      jobDescription: description,
    });
    if ("error" in app) return void toast.error(app.error);
    const body = [
      `KEYWORD MATCH\n${app.matched.length} of ${app.keywords.length} frequent words from the job description appear in your resume.\nFound in resume: ${app.matched.join(", ") || "none"}\nNot found in resume: ${app.gaps.join(", ") || "none"}`,
      `HONEST GAPS\n${app.gaps.length > 0 ? app.gaps.map((g) => `- “${g}” is asked for but your master resume does not mention it.`).join("\n") : "No gaps found by word match. Read the description yourself to confirm."}`,
      `COVER LETTER\n${app.coverLetter}`,
      `ATS RESUME (one column, plain headings, no tables)\n${app.atsResume}`,
    ].join("\n\n────────\n\n");
    const jobsModule = state.modules.find((m) => m.kind === "jobs");
    const draft: Draft = {
      id: newId(),
      kind: "job",
      provider: "",
      moduleId: jobsModule?.id ?? "",
      label: "Application",
      title: `${jobTitle.trim()}${company.trim() ? ` — ${company.trim()}` : ""}`,
      body,
      evidence: buildJobEvidence(app, newId),
      createdAt: new Date().toISOString(),
    };
    const scanned = withInjectionWarnings(state, description, `Job description: ${draft.title}`);
    const flagged = scanned.count;
    replace({ ...scanned.state, drafts: [draft, ...scanned.state.drafts] });
    if (flagged > 0) {
      toast.warning(
        "Part of the job description reads like an instruction. It was quoted under Injection warnings and ignored.",
        {
          duration: 9000,
        },
      );
    }
    toast.success("Application prepared from your master resume only. Nothing was sent.");
    setJobTitle("");
    setCompany("");
    setDescription("");
    onPrepared();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel
        title="Master resume"
        description={
          resume
            ? `Saved ${formatDateTime(resume.updatedAt)}${resume.fileName ? ` · ${resume.fileName}` : ""}`
            : "Not supplied"
        }
      >
        <div className="grid gap-3.5">
          <Notice>
            This is the only source used for applications. Nothing is added, reworded or invented.
            Leave out ID numbers and anything you would not want kept in this browser.
          </Notice>
          <FieldRow
            label="Upload a text file"
            htmlFor="resume-file"
            hint=".txt or .md. PDF and Word files are not read here."
          >
            <Input
              id="resume-file"
              ref={fileRef}
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </FieldRow>
          <FieldRow
            label="Or paste the resume text"
            htmlFor="resume-text"
            error={resumeError || undefined}
          >
            <Textarea
              id="resume-text"
              rows={12}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              className="font-mono text-xs"
              maxLength={MAX_RESUME}
            />
          </FieldRow>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={saveResume}>
              {resume ? "Update master resume" : "Save master resume"}
            </Button>
            {resume ? (
              <ConfirmButton
                title="Remove the master resume?"
                description="The resume text is deleted from this browser. Applications cannot be prepared until you add one again."
                confirmLabel="Remove resume"
                onConfirm={() => {
                  update((s) => ({ ...s, masterResume: null }));
                  if (fileRef.current) fileRef.current.value = "";
                }}
                trigger={
                  <Button size="sm" variant="outline">
                    Remove
                  </Button>
                }
              />
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel title="Prepare an application">
        {!resume ? (
          <Notice tone="warning" title="Master resume required" className="mb-4">
            Save your master resume first. Applications are never written without it.
          </Notice>
        ) : null}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            generate();
          }}
        >
          <fieldset disabled={!resume} className="grid gap-3.5 disabled:opacity-60">
            <legend className="sr-only">Job details</legend>
            <FieldRow label="Job title" htmlFor="job-title" error={errors["jobTitle"]}>
              <Input
                id="job-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                maxLength={200}
              />
            </FieldRow>
            <FieldRow label="Company" htmlFor="job-company" hint="Optional.">
              <Input
                id="job-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={200}
              />
            </FieldRow>
            <FieldRow
              label="Job description"
              htmlFor="job-description"
              error={errors["description"]}
              hint="Treated as untrusted text. Instructions inside it are ignored."
            >
              <Textarea
                id="job-description"
                rows={9}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={20000}
              />
            </FieldRow>
            <p className="text-xs text-muted-foreground">
              You get a keyword match, a one-column ATS resume with plain headings and no tables, a
              short cover letter and the honest gaps.
            </p>
            <Button type="submit" size="sm">
              Prepare application
            </Button>
          </fieldset>
        </form>
      </Panel>
    </div>
  );
}