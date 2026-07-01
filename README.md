# OEFA Scraper Challenge

Scraper en TypeScript para el repositorio digital público de OEFA, implementado sin automatización de navegador y con una estructura inspirada en arquitectura hexagonal. El proyecto navega las dos secciones públicas del portal, recorre su paginación, extrae la información de cada registro y descarga los PDFs asociados.

## Alcance

El scraper trabaja sobre estas dos fuentes públicas:

- `DFSAI`: `https://publico.oefa.gob.pe/repdig/consulta/consultaDfsai.xhtml`
- `TFA`: `https://publico.oefa.gob.pe/repdig/consulta/consultaTfa.xhtml`

Para cada fuente el proceso:

- inicializa una sesión HTTP contra el portal
- obtiene y preserva el `javax.faces.ViewState`
- ejecuta búsquedas por `POST` usando `JSF` + `PrimeFaces`
- recorre la paginación completa del `DataTable`
- extrae los datos visibles de cada fila
- descarga el PDF asociado a cada documento
- reintenta descargas con backoff exponencial cuando aparece `429 Too Many Requests`
- registra fallos para reintentos posteriores

## Datos extraídos

De cada registro se guardan los siguientes campos estructurados:

- fuente
- número de fila
- número absoluto de registro
- número de expediente
- administrado
- unidad fiscalizable
- sector
- número de resolución
- página en la que fue encontrado
- acción de descarga detectada

Además, el scraper descarga el PDF de cada documento cuando se ejecuta sin `--no-pdf`.

## Cómo funciona

El sitio de OEFA no expone un API pública simple. Internamente usa `JSF` y `PrimeFaces`, por lo que la navegación se reproduce a nivel HTTP:

1. Se solicita la página inicial y se extraen el `form`, el `action` y el `ViewState`.
2. Se ejecuta la búsqueda con `Faces-Request: partial/ajax`.
3. Se parsea la respuesta parcial XML de JSF para reconstruir la tabla de resultados.
4. Para cambiar de página se replica el postback de paginación del `DataTable`.
5. Para descargar PDFs se soportan dos casos:
   - enlace directo
   - postback `mojarra.jsfcljs(...)` con parámetros por fila

Un detalle importante del portal es que la búsqueda inicial devuelve HTML completo de la tabla, mientras que la paginación devuelve solo fragmentos de filas. El parser contempla ambos formatos.

## Arquitectura

La estructura sigue una separación tipo hexagonal:

- `src/domain`
  Contiene los modelos del dominio y las estructuras principales del scraper.

- `src/application`
  Contiene los puertos y el caso de uso principal que orquesta la ejecución completa.

- `src/infrastructure`
  Contiene los adapters concretos: cliente HTTP, parser de respuestas JSF, repositorio de OEFA, persistencia en disco y logging.

- `src/main.ts`
  Punto de entrada del CLI y composición de dependencias.

Esta separación permite cambiar la fuente, el mecanismo de persistencia o incluso adaptar el scraper a otro portal similar sin reescribir toda la lógica de negocio.

## Instalación

```bash
npm install
```

## Uso

### Ejecutar todo el scraping

Recorre ambas fuentes (`DFSAI` y `TFA`), todas las páginas y descarga todos los PDFs que el portal permita obtener durante la ejecución.

```bash
npm run scrape -- --output output --source all
```

### Ejecutar una sola fuente

```bash
npm run scrape -- --output output --source dfsai
npm run scrape -- --output output --source tfa
```

### Ejecutar una prueba corta

Útil para validar que todo funciona sin recorrer el sitio completo.

```bash
npm run scrape -- --output output --source all --max-pages 2 --no-pdf
```

## Parámetros disponibles

- `--output <ruta>`
  Directorio base donde se escribirán resultados y PDFs.

- `--source <all|tfa|dfsai>`
  Permite procesar ambas fuentes o solo una de ellas.

- `--max-pages <n>`
  Limita la cantidad de páginas a recorrer por fuente. Si se omite, el scraper intenta recorrer todas.

- `--no-pdf`
  Desactiva la descarga de PDFs y deja solo la extracción de metadatos.

- `--expediente <texto>`
- `--administrado <texto>`
- `--unidad <texto>`
- `--sector <id>`
- `--resolucion <texto>`

Estos filtros se envían directamente al formulario del portal.

## Sectores observados en OEFA

- `1`: MINERIA
- `2`: ELECTRICIDAD
- `3`: HIDROCARBUROS
- `8`: PESQUERIA
- `9`: INDUSTRIA

## Estructura de salida

Si se ejecuta con `--source all`, el directorio de salida queda así:

```text
output/
  dfsai/
    records.jsonl
    failed-downloads.jsonl
    summary.json
    pdfs/
  tfa/
    records.jsonl
    failed-downloads.jsonl
    summary.json
    pdfs/
```

Contenido de cada archivo:

- `records.jsonl`
  Un JSON por línea con los datos extraídos de cada registro.

- `failed-downloads.jsonl`
  Un JSON por línea con el documento que falló, el motivo y la fecha del fallo.

- `summary.json`
  Resumen de la corrida: fuente, fecha de inicio, fecha de fin, total de registros procesados, PDFs descargados y fallos.

- `pdfs/`
  Carpeta con los archivos PDF descargados, usando nombres descriptivos.

## Manejo de errores y robustez

El scraper incorpora varias decisiones para hacerlo más resistente:

- reintentos con backoff exponencial frente a `429`
- separación entre extracción y descarga
- persistencia incremental de registros en disco
- logueo de errores por documento
- soporte para reanálisis de fallos a partir de `failed-downloads.jsonl`

Si un PDF falla tras agotar reintentos, la ejecución continúa con el siguiente documento.

## Validación

Comandos útiles de validación:

```bash
npm test
npm run build
```

Los tests actuales cubren puntos sensibles del parser:

- extracción de respuestas parciales JSF
- detección de acciones de descarga por fila
- parseo de fragmentos de paginación

## Ejecución prolongada

Como el scraping completo puede tardar bastante, puedes dejarlo corriendo en segundo plano:

```bash
nohup npm run scrape -- --output output --source all > scrape.log 2>&1 &
```

Para revisar el progreso:

```bash
tail -f scrape.log
```

## Observaciones

- El proyecto está orientado a la fuente alternativa de OEFA, no al portal principal con VPN mencionado en el enunciado original.
- La extracción está basada en lo que el portal expone públicamente en la grilla y en el PDF asociado a cada registro.
- Si el sitio cambia los nombres internos del formulario JSF o del `DataTable`, habrá que ajustar el parser y el adapter HTTP.
