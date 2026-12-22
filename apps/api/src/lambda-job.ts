/**
 * The name of the scheduled job an event asks for, or null if it is something else.
 *
 * EventBridge Scheduler invokes the function with the JSON we gave it, as the whole event
 * ({"job":"demo-reset"}). A Function URL request is different: AWS builds that event itself, with
 * requestContext and the caller's data under body and headers, so an HTTP caller cannot produce a
 * top-level "job". Invoking the function directly needs IAM permission.
 */
export function scheduledJobName(event: unknown): string | null {
  if (typeof event !== 'object' || event === null) return null;
  if ('requestContext' in event || 'headers' in event) return null;
  const { job } = event as { job?: unknown };
  return typeof job === 'string' && job.length > 0 ? job : null;
}
