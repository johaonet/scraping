import type { PageResult, SearchFilters } from "../../domain/document-record.js";

export interface ScraperRepository {
  initialize(): Promise<void>;
  fetchFirstPage(filters: SearchFilters): Promise<PageResult>;
  fetchPage(pageNumber: number): Promise<PageResult>;
  downloadPdf(source: { absoluteIndex: number; downloadAction?: unknown }, destinationFile: string): Promise<boolean>;
}
