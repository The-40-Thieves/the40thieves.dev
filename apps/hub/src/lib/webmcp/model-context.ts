/**
 * Keep the browser API and registration format changes at this boundary. Older trial
 * builds use a flat tool definition on document or navigator.
 */

/** What the hub hands to `registerTool`: a subset of the draft's `ModelContextTool`. */
export interface PageToolRegistration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
  /**
   * Resolves to a JSON-serialisable value: the tool result, or `{ isError: true, message }` for
   * a failure the hub explained. The browser does the serialising, and reports a rejection to
   * the agent only as "tool rejected".
   */
  execute: (input: unknown, options?: { signal?: AbortSignal }) => Promise<unknown>;
}

/** Older builds lack the readiness signal and return nothing from registration. */
export interface ModelContextLike {
  waitForToolsUntil?(ready: Promise<unknown>): void;
  registerTool(tool: PageToolRegistration, options?: { signal?: AbortSignal }): unknown;
}

interface ToolManager {
  waitForToolsUntil?(ready: Promise<unknown>): void;
  registerTool(
    tool: {
      name: string;
      execute: PageToolRegistration['execute'];
      signal?: AbortSignal;
      naturalLanguageProperties: {
        description: string;
        inputSchema: PageToolRegistration['inputSchema'];
        outputSchema: object;
        annotations: PageToolRegistration['annotations'] & {
          effectHint: 'none' | 'unknown';
          outputTrustHint: 'untrusted' | 'unknown';
        };
      };
    },
    options?: { signal?: AbortSignal },
  ): unknown;
}

function usable<T extends ModelContextLike | ToolManager>(value: T | undefined | null): value is T {
  return typeof value === 'object' && value !== null && typeof value.registerTool === 'function';
}

/**
 * The page's model context, or null when the browser has none. Reading the attribute can throw
 * (a permissions policy that blocks the feature), which counts as not having it.
 */
export function findModelContext(doc: object, nav: object, win: object): ModelContextLike | null {
  try {
    const manager = (win as { toolManager?: ToolManager }).toolManager;
    if (usable(manager)) {
      return {
        waitForToolsUntil: (ready) => manager.waitForToolsUntil?.(ready),
        registerTool({ name, execute, description, inputSchema, annotations }, options) {
          // Without naturalLanguageProperties registration succeeds but the agent
          // cannot discover the tool. Responses may be text or structured data.
          return manager.registerTool(
            {
              name,
              execute,
              // Trial versions differ on the position of the cancellation signal.
              // Keep the options argument below for implementations using it.
              ...(options?.signal ? { signal: options.signal } : {}),
              naturalLanguageProperties: {
                description,
                inputSchema,
                outputSchema: {},
                annotations: {
                  ...annotations,
                  effectHint: annotations.readOnlyHint ? 'none' : 'unknown',
                  outputTrustHint: annotations.untrustedContentHint ? 'untrusted' : 'unknown',
                },
              },
            },
            options,
          );
        },
      };
    }
  } catch {
    // Some trial builds restrict access to the window property.
  }
  for (const host of [doc, nav]) {
    try {
      const candidate = (host as { modelContext?: ModelContextLike }).modelContext;
      if (usable(candidate)) return candidate;
    } catch {
      // Blocked on this object; try the next.
    }
  }
  return null;
}
