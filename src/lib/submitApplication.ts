export type ApplicationData = Record<string, string | string[]>;

/**
 * Sends the finished application to our server, which turns it into a PDF and
 * emails it to the Crestmont team. Throws an Error with a readable message if
 * anything goes wrong, so the form never claims success when nothing was sent.
 */
export async function sendApplication(data: ApplicationData): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/submit-application", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch {
    throw new Error("We couldn't reach the server. Please check your connection and try again.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? "We couldn't send your application. Please try again.");
  }
}
