/**
 * Types shared by the browser and the local Node service.
 *
 * This file must stay free of runtime-only constructs (no enums, no parameter properties):
 * the server runs it directly with Node's built-in TypeScript type stripping.
 */

export type Viewport = 'desktop' | 'mobile';

export const VIEWPORTS: readonly Viewport[] = ['desktop', 'mobile'];

/**
 * Steps are declarative data. There is deliberately no step type that carries JavaScript, a
 * shell command or a regular expression. Each variant has exactly the fields it needs.
 */
export interface NavigateStep {
  id: string;
  type: 'navigate';
  /** Path relative to the project's base URL, e.g. `/checkout`. Starts with a single `/`. */
  path: string;
}

export interface ClickStep {
  id: string;
  type: 'click';
  /** CSS selector for the element to click. */
  selector: string;
}

export interface AssertTextStep {
  id: string;
  type: 'assert-text';
  /** CSS selector for the element to inspect. */
  selector: string;
  /** Literal text. The check passes when the element's text CONTAINS this value. */
  expectedText: string;
}

export type JourneyStep = NavigateStep | ClickStep | AssertTextStep;

export type StepType = JourneyStep['type'];

export const STEP_TYPES: readonly StepType[] = ['navigate', 'click', 'assert-text'];

export interface Project {
  id: string;
  name: string;
  description?: string;
  /** Always an http(s) URL on a loopback host (see shared/validation.ts). */
  baseUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestJourney {
  id: string;
  projectId: string;
  name: string;
  description?: string;
  viewport: Viewport;
  steps: JourneyStep[];
  createdAt: string;
  updatedAt: string;
}

/** What a client may send to create or update a project. */
export interface ProjectInput {
  name: string;
  description?: string;
  baseUrl: string;
}

/** A step as sent by a client: the id is optional and the server fills it in. */
export type StepInput =
  | { id?: string; type: 'navigate'; path: string }
  | { id?: string; type: 'click'; selector: string }
  | { id?: string; type: 'assert-text'; selector: string; expectedText: string };

/** What a client may send to create or update a journey. */
export interface JourneyInput {
  projectId: string;
  name: string;
  description?: string;
  viewport: Viewport;
  steps: StepInput[];
}

export const SCHEMA_VERSION = 1;

/** The whole contents of the JSON file. */
export interface StoreData {
  schemaVersion: typeof SCHEMA_VERSION;
  projects: Project[];
  journeys: TestJourney[];
}

/** Error body returned by the local API. `fields` maps a field path to a message. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}
