import { isActive } from "../../api/admin";
import type { AIJob } from "../../api/types";
import { Loading } from "../../components/ui";

const EXPLANATIONS: Record<string, string> = {
  ai_not_configured:
    "No AI provider is configured on the server, so nothing was generated.",
  invalid_output: "The AI reply did not pass validation, so it was not used.",
  provider_error: "The AI provider returned an error.",
  timeout: "The AI provider took too long to answer.",
  interrupted: "The server restarted while the job was running.",
  internal_error: "The server hit an unexpected error.",
};

export function JobStatusNote({ job, running }: { job: AIJob; running: string }) {
  if (isActive(job)) return <Loading label={running} />;
  if (job.status !== "failed") return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <p className="font-medium">
        {EXPLANATIONS[job.error_code ?? ""] ?? "The job failed."} <code>({job.error_code})</code>
      </p>
      {job.error_detail && (
        <details className="mt-1">
          <summary className="cursor-pointer">Technical detail</summary>
          <pre className="mt-1 max-h-40 overflow-auto text-xs whitespace-pre-wrap">
            {job.error_detail}
          </pre>
        </details>
      )}
    </div>
  );
}
