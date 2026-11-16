import type {
  TelemetryEventName,
  TelemetryEventPayload
} from "./events.js";

interface TelemetryClientOptions {
  fetchImpl?: typeof fetch;
  now?: () => string;
  sessionHash?: () => string;
  isDntEnabled?: () => boolean;
  isGpcEnabled?: () => boolean;
  isEnabled?: () => boolean;
}

function browserDnt(): boolean {
  const navigatorWithDnt = navigator as Navigator & {
    doNotTrack?: string;
    msDoNotTrack?: string;
  };
  const windowWithDnt = window as Window & { doNotTrack?: string };
  return (
    navigatorWithDnt.doNotTrack === "1" ||
    navigatorWithDnt.msDoNotTrack === "1" ||
    windowWithDnt.doNotTrack === "1"
  );
}

function browserGpc(): boolean {
  return Boolean(
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
  );
}

function browserEnabled(): boolean {
  try {
    return localStorage.getItem("zhuoju.telemetry.enabled") !== "false";
  } catch {
    return true;
  }
}

export function createTelemetryClient(options: TelemetryClientOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date().toISOString());
  const sessionHash = options.sessionHash ?? (() => crypto.randomUUID());
  const isDntEnabled = options.isDntEnabled ?? browserDnt;
  const isGpcEnabled = options.isGpcEnabled ?? browserGpc;
  const isEnabled = options.isEnabled ?? browserEnabled;
  const session = sessionHash();

  async function send(
    eventName: TelemetryEventName,
    route: string,
    errorCode?: string
  ): Promise<void> {
    if (isDntEnabled() || isGpcEnabled() || !isEnabled()) {
      return;
    }

    const payload: TelemetryEventPayload = {
      eventName,
      sessionHash: session,
      timestamp: now(),
      route
    };
    if (errorCode) {
      payload.errorCode = errorCode;
    }

    try {
      await fetchImpl("/v1/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true
      });
    } catch {
      // Analytics must never interrupt editing or export.
    }
  }

  return {
    projectCreated: (route: string, projectId?: string) => {
      void projectId;
      return send("project_created", route);
    },
    candidateAdopted: (route: string) => send("candidate_adopted", route),
    lockCreated: (route: string) => send("lock_created", route),
    meterChecked: (route: string) => send("meter_checked", route),
    critiqueRequested: (route: string) => send("critique_requested", route),
    exported: (route: string) => send("exported", route),
    projectAbandoned: (route: string) => send("project_abandoned", route),
    appError: (route: string, errorCode: string) =>
      send("app_error", route, errorCode)
  };
}

export const telemetryClient = createTelemetryClient();
