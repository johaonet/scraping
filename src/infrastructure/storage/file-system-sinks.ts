import fs from "node:fs/promises";
import path from "node:path";

import type { FailureSink, RecordSink, SummarySink } from "../../application/ports/output-ports.js";
import type { DocumentRecord, ScrapeRunSummary } from "../../domain/document-record.js";

export class JsonLinesRecordSink implements RecordSink {
  public constructor(private readonly outputFile: string) {}

  public async save(records: DocumentRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    await fs.mkdir(path.dirname(this.outputFile), { recursive: true });
    const payload = records.map((record) => JSON.stringify(record)).join("\n") + "\n";
    await fs.appendFile(this.outputFile, payload, "utf8");
  }
}

export class JsonLinesFailureSink implements FailureSink {
  public constructor(private readonly outputFile: string) {}

  public async save(record: DocumentRecord, reason: string): Promise<void> {
    await fs.mkdir(path.dirname(this.outputFile), { recursive: true });
    const payload = JSON.stringify({
      failedAt: new Date().toISOString(),
      reason,
      record,
    });
    await fs.appendFile(this.outputFile, `${payload}\n`, "utf8");
  }
}

export class JsonSummarySink implements SummarySink {
  public constructor(private readonly outputFile: string) {}

  public async save(summary: ScrapeRunSummary): Promise<void> {
    await fs.mkdir(path.dirname(this.outputFile), { recursive: true });
    await fs.writeFile(this.outputFile, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  }
}
