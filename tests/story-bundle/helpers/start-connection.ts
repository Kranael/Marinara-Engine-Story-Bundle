import type { Page } from "@playwright/test";

export interface TestConnection {
  id: string;
  name: string;
}

let counter = 0;

/**
 * A connection for start flows. The default points at a closed local port: allowed in both ratings, and any model
 * call fails at once, so no test ever reaches a real provider.
 */
export async function createTestConnection(
  page: Page,
  overrides: Record<string, unknown> = {},
): Promise<TestConnection> {
  const name = `E2E ${String(overrides.name ?? "Local")} ${process.pid.toString(36)}-${++counter}`;
  const response = await page.request.post("/api/connections", {
    data: { provider: "custom", baseUrl: "http://127.0.0.1:9/v1", model: "test-model", apiKey: "", ...overrides, name },
  });
  if (!response.ok()) throw new Error(`Failed to create connection: ${response.status()} ${await response.text()}`);
  return { id: ((await response.json()) as { id: string }).id, name };
}

export async function deleteTestConnection(page: Page, connection: TestConnection | undefined): Promise<void> {
  if (connection) await page.request.delete(`/api/connections/${connection.id}`);
}
