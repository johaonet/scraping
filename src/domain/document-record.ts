export interface SearchFilters {
  expediente?: string;
  administrado?: string;
  unidadFiscalizable?: string;
  sector?: string;
  resolucion?: string;
}

export interface DirectDownloadAction {
  kind: "direct";
  url: string;
}

export interface JsfDownloadAction {
  kind: "jsf-postback";
  sourceId: string;
  params: Record<string, string>;
}

export type DownloadAction = DirectDownloadAction | JsfDownloadAction;

export interface DocumentRecord {
  sourceKey: string;
  sourceLabel: string;
  indexOnPage: number;
  absoluteIndex: number;
  expediente: string;
  administrado: string;
  unidadFiscalizable: string;
  sector: string;
  resolucion: string;
  pageNumber: number;
  downloadAction?: DownloadAction;
}

export interface PageResult {
  pageNumber: number;
  totalPages: number;
  totalRecords: number;
  records: DocumentRecord[];
}

export interface ScrapeRunSummary {
  sourceKey: string;
  sourceLabel: string;
  startedAt: string;
  finishedAt: string;
  totalRecords: number;
  downloadedPdfs: number;
  failedDownloads: number;
  outputDirectory: string;
}
