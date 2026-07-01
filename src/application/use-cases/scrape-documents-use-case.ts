import path from "node:path";

import type { Logger, FailureSink, RecordSink, SummarySink } from "../ports/output-ports.js";
import type { ScraperRepository } from "../ports/scraper-repository.js";
import type { PageResult, ScrapeRunSummary, SearchFilters } from "../../domain/document-record.js";

export interface ScrapeDocumentsOptions {
  sourceKey: string;
  sourceLabel: string;
  outputDirectory: string;
  downloadPdfs: boolean;
  maxPages?: number;
  filters: SearchFilters;
}

export class ScrapeDocumentsUseCase {
  public constructor(
    private readonly repository: ScraperRepository,
    private readonly recordSink: RecordSink,
    private readonly failureSink: FailureSink,
    private readonly summarySink: SummarySink,
    private readonly logger: Logger,
  ) {}

  public async execute(options: ScrapeDocumentsOptions): Promise<ScrapeRunSummary> {
    const startedAt = new Date().toISOString();

    await this.repository.initialize();

    const firstPage = await this.repository.fetchFirstPage(options.filters);
    await this.recordSink.save(firstPage.records);

    let totalRecords = firstPage.records.length;
    let downloadedPdfs = 0;
    let failedDownloads = 0;

    if (options.downloadPdfs) {
      const downloadResult = await this.downloadPagePdfs(firstPage, options.outputDirectory);
      downloadedPdfs += downloadResult.downloadedPdfs;
      failedDownloads += downloadResult.failedDownloads;
    }

    const targetTotalPages = options.maxPages
      ? Math.min(firstPage.totalPages, options.maxPages)
      : firstPage.totalPages;

    for (let pageNumber = 2; pageNumber <= targetTotalPages; pageNumber += 1) {
      this.logger.info("Procesando página", { pageNumber, targetTotalPages });
      const page = await this.repository.fetchPage(pageNumber);
      totalRecords += page.records.length;
      await this.recordSink.save(page.records);

      if (options.downloadPdfs) {
        const downloadResult = await this.downloadPagePdfs(page, options.outputDirectory);
        downloadedPdfs += downloadResult.downloadedPdfs;
        failedDownloads += downloadResult.failedDownloads;
      }
    }

    const summary: ScrapeRunSummary = {
      sourceKey: options.sourceKey,
      sourceLabel: options.sourceLabel,
      startedAt,
      finishedAt: new Date().toISOString(),
      totalRecords,
      downloadedPdfs,
      failedDownloads,
      outputDirectory: options.outputDirectory,
    };

    await this.summarySink.save(summary);
    return summary;
  }

  private async downloadPagePdfs(page: PageResult, outputDirectory: string): Promise<{ downloadedPdfs: number; failedDownloads: number }> {
    let downloadedPdfs = 0;
    let failedDownloads = 0;

    for (const record of page.records) {
      const destinationFile = path.join(outputDirectory, "pdfs", this.buildFileName(record));
      try {
        const downloaded = await this.repository.downloadPdf(record, destinationFile);
        if (downloaded) {
          downloadedPdfs += 1;
        } else {
          failedDownloads += 1;
          await this.failureSink.save(record, "No se pudo resolver la acción de descarga del PDF.");
        }
      } catch (error) {
        failedDownloads += 1;
        const reason = error instanceof Error ? error.message : "Error desconocido al descargar el PDF.";
        await this.failureSink.save(record, reason);
        this.logger.warn("Fallo la descarga del PDF", { expediente: record.expediente, resolucion: record.resolucion, reason });
      }
    }

    return { downloadedPdfs, failedDownloads };
  }

  private buildFileName(record: PageResult["records"][number]): string {
    const safeParts = [record.expediente || "sin-expediente", record.resolucion || "sin-resolucion"]
      .map((part) => part.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, ""))
      .filter(Boolean);

    return `${String(record.absoluteIndex).padStart(6, "0")}-${safeParts.join("-") || "documento"}.pdf`;
  }
}
