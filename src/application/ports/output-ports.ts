import type { DocumentRecord, ScrapeRunSummary } from "../../domain/document-record.js";

export interface RecordSink {
  save(records: DocumentRecord[]): Promise<void>;
}

export interface FailureSink {
  save(record: DocumentRecord, reason: string): Promise<void>;
}

export interface SummarySink {
  save(summary: ScrapeRunSummary): Promise<void>;
}

export interface Logger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}
