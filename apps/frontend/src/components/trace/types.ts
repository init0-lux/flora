export interface TraceRecord {
  id: string;
  card?: string;
  application?: string;
  operation: string;
  height: number;
  position: number;
  time: string;
  payload: {
    kind: "readable" | "opaque" | "withheld" | "unavailable";
    length?: number;
    fields?: Record<string, string>;
    schema?: string;
    fingerprint?: string;
  };
  earlierContext?: boolean;
  start?: boolean;
}

export interface TraceLink {
  from: string;
  to: string;
  evidence: string;
  boundary?: "outside" | "unresolved";
}

export interface TraceData {
  records: TraceRecord[];
  links: TraceLink[];
  coverage: string;
  parserVersion: string;
  identityKnown?: boolean;
}
