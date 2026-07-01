import { load } from "cheerio";
import { XMLParser } from "fast-xml-parser";

import type { DocumentRecord, DownloadAction, PageResult } from "../../domain/document-record.js";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  parseTagValue: false,
  trimValues: false,
});

export interface ParsedInitialPage {
  actionUrl: string;
  viewState: string;
  formId: string;
}

export interface ParsedPartialResponse {
  updatedViewState: string;
  tableHtml: string;
}

export interface TableParseContext {
  sourceKey: string;
  sourceLabel: string;
  fallbackTotalPages: number;
  fallbackTotalRecords: number;
}

export class OefaPageParser {
  public parseInitialPage(html: string, baseUrl: string): ParsedInitialPage {
    const $ = load(html);
    const form = $("form[id='listarDetalleInfraccionRAAForm']");
    const action = form.attr("action");
    const viewState = $("input[name='javax.faces.ViewState']").val();
    const formId = form.attr("id");

    if (!action || typeof viewState !== "string" || !formId) {
      throw new Error("No se pudo extraer el estado inicial del formulario JSF.");
    }

    return {
      actionUrl: new URL(action, baseUrl).toString(),
      viewState,
      formId,
    };
  }

  public parsePartialResponse(xml: string): ParsedPartialResponse {
    const parsed = xmlParser.parse(xml) as {
      "partial-response"?: {
        changes?: {
          update?: Array<{ id: string; "#text"?: string }> | { id: string; "#text"?: string };
        };
      };
    };

    const updates = parsed["partial-response"]?.changes?.update;
    const normalizedUpdates = Array.isArray(updates) ? updates : updates ? [updates] : [];

    const tableUpdate = normalizedUpdates.find((entry) => entry.id === "listarDetalleInfraccionRAAForm:pgLista");
    const viewStateUpdate = normalizedUpdates.find((entry) => entry.id.includes("javax.faces.ViewState"));

    if (!tableUpdate?.["#text"] || !viewStateUpdate?.["#text"]) {
      throw new Error("No se pudo extraer la actualización parcial de JSF.");
    }

    return {
      tableHtml: tableUpdate["#text"],
      updatedViewState: viewStateUpdate["#text"],
    };
  }

  public parseTableFragment(tableHtml: string, pageNumber: number, context: TableParseContext): PageResult {
    const normalizedHtml = tableHtml.includes("listarDetalleInfraccionRAAForm:dt_data")
      ? tableHtml
      : `<table><tbody id="listarDetalleInfraccionRAAForm:dt_data">${tableHtml}</tbody></table>`;
    const $ = load(normalizedHtml);
    const rows = $("#listarDetalleInfraccionRAAForm\\:dt_data > tr").toArray();
    const records: DocumentRecord[] = [];

    for (const row of rows) {
      const cells = $(row).find("td").toArray().map((cell) => $(cell).text().replace(/\s+/g, " ").trim());
      if (cells.length < 6) {
        continue;
      }

      const downloadAction = this.extractDownloadAction($(row).find("td").last().html() ?? "", $);
      const indexOnPage = Number.parseInt(cells[0], 10);
      const normalizedIndex = Number.isNaN(indexOnPage) ? records.length + 1 : indexOnPage;

      records.push({
        sourceKey: context.sourceKey,
        sourceLabel: context.sourceLabel,
        indexOnPage: normalizedIndex,
        absoluteIndex: normalizedIndex,
        expediente: cells[1] ?? "",
        administrado: cells[2] ?? "",
        unidadFiscalizable: cells[3] ?? "",
        sector: cells[4] ?? "",
        resolucion: cells[5] ?? "",
        pageNumber,
        downloadAction,
      });
    }

    const paginatorText = $(".ui-paginator-current").text().replace(/\s+/g, " ").trim();
    const matches = paginatorText.match(/Página\s+(\d+)\s+de\s+(\d+)\s+\((\d+)\s+registros\)/i);
    const totalPages = matches ? Number.parseInt(matches[2], 10) : context.fallbackTotalPages;
    const totalRecords = matches ? Number.parseInt(matches[3], 10) : context.fallbackTotalRecords;

    return {
      pageNumber,
      totalPages,
      totalRecords,
      records,
    };
  }

  private extractDownloadAction(cellHtml: string, root: ReturnType<typeof load>): DownloadAction | undefined {
    const $ = load(cellHtml);
    const anchor = $("a[href]").first();
    const href = anchor.attr("href");

    if (href && href !== "#" && !href.startsWith("javascript:")) {
      return {
        kind: "direct",
        url: href,
      };
    }

    const button = $("a, button, input").first();
    const id = button.attr("id");
    const onclick = button.attr("onclick") ?? anchor.attr("onclick");

    if (id) {
      return {
        kind: "jsf-postback",
        sourceId: id,
        params: { [id]: id },
      };
    }

    if (onclick) {
      const params = this.extractPostbackParams(onclick);
      const sourceId = Object.keys(params)[0];
      if (sourceId) {
        return {
          kind: "jsf-postback",
          sourceId,
          params,
        };
      }
    }

    void root;
    return undefined;
  }

  private extractPostbackParams(onclick: string): Record<string, string> {
    const params: Record<string, string> = {};
    const quotedPairPattern = /'([^']+)':'([^']*)'/g;

    for (const match of onclick.matchAll(quotedPairPattern)) {
      params[match[1]] = match[2];
    }

    return params;
  }
}
