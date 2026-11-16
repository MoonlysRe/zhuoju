export type TelemetryEventName =
  | "project_created"
  | "candidate_adopted"
  | "lock_created"
  | "meter_checked"
  | "critique_requested"
  | "exported"
  | "project_abandoned"
  | "app_error";

export interface TelemetryEventPayload {
  eventName: TelemetryEventName;
  sessionHash: string;
  timestamp: string;
  route: string;
  errorCode?: string;
}
