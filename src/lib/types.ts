// Response shapes of the Holocron inspection API (/api/v1).
//
// These mirror broker/internal/inspect/dto.go in the broker repo. The
// on-disk and Go `embed` surfaces are unstable before v1.0, so when a
// field moves, this file is the single place to follow it.

/** GET /health */
export interface Health {
  status: string;
  node_id?: string;
  is_leader: boolean;
  wire_version: number;
  /**
   * What this broker can serve. Tested for membership, never compared
   * as a version — a broker gains and loses capabilities (an embedded
   * broker has no /clients) without any version arithmetic here.
   */
  capabilities: string[];
}

/** GET /overview */
export interface Overview {
  topic_count: number;
  partition_count: number;
  is_leader: boolean;
  node_id?: string;
  /** Wire connections only; MQTT listeners are not in this registry. */
  open_connections: number;
  events_subscribers: number;
  /**
   * Events the broker dropped rather than block a slow subscriber. Any
   * value above zero means the live stream has gaps, which is why the
   * UI reconciles against REST instead of trusting events alone.
   */
  events_dropped: number;
  wire_listener: boolean;
}

/** GET /topics */
export interface TopicSummary {
  name: string;
  partitions: number;
  retention_ms: number;
  segment_bytes: number;
  account?: string;
  compacted: boolean;
}

export interface PartitionInfo {
  partition: number;
  high_water: number;
}

/**
 * GET /topics/{topic}
 *
 * `partitions` is the count (from TopicSummary); the per-partition
 * array is `partition_watermarks`. The broker names them separately on
 * purpose — one key cannot be a number on one route and an array on
 * another.
 */
export interface TopicDetail extends TopicSummary {
  partition_watermarks: PartitionInfo[];
}

export interface HeaderView {
  key: string;
  value_b64: string | null;
}

/** One record. Key and value are base64, and either may be null. */
export interface RecordView {
  offset: number;
  /** Unix **nanoseconds** — see formatTimestampNanos. */
  timestamp: number;
  key_b64: string | null;
  value_b64: string | null;
  headers?: HeaderView[];
}

/** GET /topics/{topic}/partitions/{partition}/records */
export interface RecordsPage {
  topic: string;
  partition: number;
  high_water: number;
  /** Echoes the effective values after defaulting and clamping. */
  from: number;
  limit: number;
  records: RecordView[];
}

/** GET /groups */
export interface GroupSummary {
  name: string;
  generation: number;
  member_count: number;
  topics: string[];
}

export interface PartitionRef {
  topic: string;
  partition: number;
}

export interface MemberView {
  member_id: string;
  partitions: PartitionRef[];
}

export interface GroupOffset {
  topic: string;
  partition: number;
  committed: number;
  high_water: number;
  lag: number;
}

/** GET /groups/{group} */
export interface GroupDetail {
  name: string;
  generation: number;
  topics: string[];
  members: MemberView[];
  offsets: GroupOffset[];
}

/** GET /lag */
export interface LagEntry {
  topic: string;
  partition: number;
  group: string;
  lag: number;
}

/** What a connection has done: produced, fetched, both, or neither. */
export type ClientRole = "idle" | "producer" | "consumer" | "mixed";

/**
 * GET /clients — one wire connection.
 *
 * The broker has no first-class producer or consumer registry; a
 * connection is whatever it has done. `role` is the broker's own
 * classification of that, derived from produce_requests and
 * fetch_requests, so the UI renders it rather than recomputing it.
 * Group participation is not part of `role` — the counters are.
 *
 * client_id is client-asserted and unverified: render it as a label,
 * never as identity. `subject` is the trustworthy one.
 */
export interface ClientInfo {
  conn_id: number;
  client_id?: string;
  remote_addr: string;
  subject?: string;
  account?: string;
  auth_source?: string;
  connected_at: string;
  last_activity_at: string;
  produce_requests: number;
  fetch_requests: number;
  commit_requests: number;
  group_requests: number;
  other_requests: number;
  role: ClientRole;
}

/** Event kinds the broker publishes on the SSE stream. */
export type EventKind =
  | "topic.created"
  | "topic.updated"
  | "topic.deleted"
  | "topic.activity"
  | "client.activity"
  | "group.rebalanced";

export interface BrokerEvent {
  kind: EventKind;
  data: unknown;
}
