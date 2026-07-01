import path from "node:path";

import { z } from "zod";

import type { SearchFilters } from "../../domain/document-record.js";

const cliSchema = z.object({
  outputDirectory: z.string().default("output"),
  downloadPdfs: z.boolean().default(true),
  maxPages: z.number().int().positive().optional(),
  source: z.enum(["all", "tfa", "dfsai"]).default("all"),
  filters: z.object({
    expediente: z.string().optional(),
    administrado: z.string().optional(),
    unidadFiscalizable: z.string().optional(),
    sector: z.string().optional(),
    resolucion: z.string().optional(),
  }),
});

export interface CliConfig {
  outputDirectory: string;
  downloadPdfs: boolean;
  maxPages?: number;
  source: "all" | "tfa" | "dfsai";
  filters: SearchFilters;
}

export function parseCliConfig(argv: string[]): CliConfig {
  const raw: CliConfig = {
    outputDirectory: "output",
    downloadPdfs: true,
    source: "all",
    filters: {},
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];

    switch (arg) {
      case "--output":
        raw.outputDirectory = next ?? raw.outputDirectory;
        index += 1;
        break;
      case "--no-pdf":
        raw.downloadPdfs = false;
        break;
      case "--max-pages":
        raw.maxPages = next ? Number.parseInt(next, 10) : undefined;
        index += 1;
        break;
      case "--source":
        if (next === "all" || next === "tfa" || next === "dfsai") {
          raw.source = next;
        }
        index += 1;
        break;
      case "--expediente":
        raw.filters.expediente = next;
        index += 1;
        break;
      case "--administrado":
        raw.filters.administrado = next;
        index += 1;
        break;
      case "--unidad":
        raw.filters.unidadFiscalizable = next;
        index += 1;
        break;
      case "--sector":
        raw.filters.sector = next;
        index += 1;
        break;
      case "--resolucion":
        raw.filters.resolucion = next;
        index += 1;
        break;
      default:
        break;
    }
  }

  const parsed = cliSchema.parse(raw);
  return {
    ...parsed,
    outputDirectory: path.resolve(parsed.outputDirectory),
  };
}
