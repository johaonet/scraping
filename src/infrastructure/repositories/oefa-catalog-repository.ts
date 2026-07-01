import type { SearchFilters, PageResult, DocumentRecord } from "../../domain/document-record.js";
import type { ScraperRepository } from "../../application/ports/scraper-repository.js";
import { HttpClient } from "../http/http-client.js";
import { OefaPageParser } from "../parsers/oefa-page-parser.js";

export interface OefaCatalogConfig {
  sourceKey: string;
  sourceLabel: string;
  pageUrl: string;
}

interface SessionState {
  actionUrl: string;
  formId: string;
  viewState: string;
  totalPages: number;
  totalRecords: number;
}

export class OefaCatalogRepository implements ScraperRepository {
  private readonly parser = new OefaPageParser();
  private session?: SessionState;

  public constructor(
    private readonly httpClient: HttpClient,
    private readonly config: OefaCatalogConfig,
  ) {}

  public async initialize(): Promise<void> {
    const html = await this.httpClient.getText(this.config.pageUrl);
    const initialPage = this.parser.parseInitialPage(html, this.config.pageUrl);

    this.session = {
      actionUrl: initialPage.actionUrl,
      formId: initialPage.formId,
      viewState: initialPage.viewState,
      totalPages: 1,
      totalRecords: 0,
    };
  }

  public async fetchFirstPage(filters: SearchFilters): Promise<PageResult> {
    const session = this.getSession();
    const formData = this.buildSearchForm(filters, session);
    const xml = await this.httpClient.postForm(session.actionUrl, formData, {
      "Faces-Request": "partial/ajax",
    });
    const partial = this.parser.parsePartialResponse(xml);
    session.viewState = partial.updatedViewState;

    const result = this.parser.parseTableFragment(partial.tableHtml, 1, {
      sourceKey: this.config.sourceKey,
      sourceLabel: this.config.sourceLabel,
      fallbackTotalPages: session.totalPages,
      fallbackTotalRecords: session.totalRecords,
    });

    session.totalPages = result.totalPages;
    session.totalRecords = result.totalRecords;
    return result;
  }

  public async fetchPage(pageNumber: number): Promise<PageResult> {
    const session = this.getSession();
    const first = (pageNumber - 1) * 10;

    const formData = new URLSearchParams({
      "javax.faces.partial.ajax": "true",
      "javax.faces.source": `${session.formId}:dt`,
      "javax.faces.partial.execute": `${session.formId}:dt`,
      "javax.faces.partial.render": `${session.formId}:pgLista`,
      [`${session.formId}:dt`]: `${session.formId}:dt`,
      [`${session.formId}:dt_pagination`]: "true",
      [`${session.formId}:dt_first`]: String(first),
      [`${session.formId}:dt_rows`]: "10",
      [`${session.formId}:dt_encodeFeature`]: "true",
      [session.formId]: session.formId,
      "javax.faces.ViewState": session.viewState,
    });

    const xml = await this.httpClient.postForm(session.actionUrl, formData, {
      "Faces-Request": "partial/ajax",
    });
    const partial = this.parser.parsePartialResponse(xml);
    session.viewState = partial.updatedViewState;

    const result = this.parser.parseTableFragment(partial.tableHtml, pageNumber, {
      sourceKey: this.config.sourceKey,
      sourceLabel: this.config.sourceLabel,
      fallbackTotalPages: session.totalPages,
      fallbackTotalRecords: session.totalRecords,
    });

    session.totalPages = result.totalPages;
    session.totalRecords = result.totalRecords;
    return result;
  }

  public async downloadPdf(record: DocumentRecord, destinationFile: string): Promise<boolean> {
    const session = this.getSession();

    if (!record.downloadAction) {
      return false;
    }

    if (record.downloadAction.kind === "direct") {
      const absoluteUrl = new URL(record.downloadAction.url, this.config.pageUrl).toString();
      return this.httpClient.downloadBinary(absoluteUrl, destinationFile, {
        retries: 5,
        baseDelayMs: 1_000,
      });
    }

    const formData = new URLSearchParams({
      [session.formId]: session.formId,
      "javax.faces.ViewState": session.viewState,
    });

    for (const [key, value] of Object.entries(record.downloadAction.params)) {
      formData.set(key, value);
    }

    return this.httpClient.downloadBinaryByPost(session.actionUrl, formData, destinationFile, {
      retries: 5,
      baseDelayMs: 1_000,
    });
  }

  private buildSearchForm(filters: SearchFilters, session: SessionState): URLSearchParams {
    return new URLSearchParams({
      "javax.faces.partial.ajax": "true",
      "javax.faces.source": `${session.formId}:btnBuscar`,
      "javax.faces.partial.execute": `${session.formId}:btnBuscar ${session.formId}`,
      "javax.faces.partial.render": `${session.formId}:pgLista ${session.formId}:txtNroexp`,
      [`${session.formId}:btnBuscar`]: `${session.formId}:btnBuscar`,
      [session.formId]: session.formId,
      [`${session.formId}:txtNroexp`]: filters.expediente ?? "",
      [`${session.formId}:j_idt21`]: filters.administrado ?? "",
      [`${session.formId}:j_idt25`]: filters.unidadFiscalizable ?? "",
      [`${session.formId}:idsector`]: filters.sector ?? "",
      [`${session.formId}:j_idt34`]: filters.resolucion ?? "",
      [`${session.formId}:dt_scrollState`]: "0,0",
      "javax.faces.ViewState": session.viewState,
    });
  }

  private getSession(): SessionState {
    if (!this.session) {
      throw new Error("La sesión del scraper no ha sido inicializada.");
    }

    return this.session;
  }
}
