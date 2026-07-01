import { ScrapeDocumentsUseCase } from "./application/use-cases/scrape-documents-use-case.js";
import { parseCliConfig } from "./infrastructure/config/cli-config.js";
import { HttpClient } from "./infrastructure/http/http-client.js";
import { ConsoleLogger } from "./infrastructure/logging/console-logger.js";
import { OefaCatalogRepository, type OefaCatalogConfig } from "./infrastructure/repositories/oefa-catalog-repository.js";
import { JsonLinesFailureSink, JsonLinesRecordSink, JsonSummarySink } from "./infrastructure/storage/file-system-sinks.js";

const OEFA_BASE_URL = "https://publico.oefa.gob.pe";
const OEFA_SOURCES: OefaCatalogConfig[] = [
  {
    sourceKey: "dfsai",
    sourceLabel: "Resoluciones Directorales de la DFSAI",
    pageUrl: `${OEFA_BASE_URL}/repdig/consulta/consultaDfsai.xhtml`,
  },
  {
    sourceKey: "tfa",
    sourceLabel: "Resoluciones del Tribunal de Fiscalización Ambiental",
    pageUrl: `${OEFA_BASE_URL}/repdig/consulta/consultaTfa.xhtml`,
  },
];

async function main(): Promise<void> {
  const config = parseCliConfig(process.argv.slice(2));
  const logger = new ConsoleLogger();
  const selectedSources = config.source === "all"
    ? OEFA_SOURCES
    : OEFA_SOURCES.filter((source) => source.sourceKey === config.source);

  for (const source of selectedSources) {
    logger.info("Iniciando scraping de fuente", { sourceKey: source.sourceKey, sourceLabel: source.sourceLabel });

    const repository = new OefaCatalogRepository(new HttpClient(OEFA_BASE_URL), source);
    const sourceOutputDirectory = `${config.outputDirectory}/${source.sourceKey}`;
    const useCase = new ScrapeDocumentsUseCase(
      repository,
      new JsonLinesRecordSink(`${sourceOutputDirectory}/records.jsonl`),
      new JsonLinesFailureSink(`${sourceOutputDirectory}/failed-downloads.jsonl`),
      new JsonSummarySink(`${sourceOutputDirectory}/summary.json`),
      logger,
    );

    const summary = await useCase.execute({
      ...config,
      outputDirectory: sourceOutputDirectory,
      sourceKey: source.sourceKey,
      sourceLabel: source.sourceLabel,
    });

    logger.info("Scraping finalizado", { ...summary });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Error no controlado";
  console.error(message); 
  process.exitCode = 1;
});
