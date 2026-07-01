import test from "node:test";
import assert from "node:assert/strict";

import { OefaPageParser } from "../src/infrastructure/parsers/oefa-page-parser.js";

test("parsea la respuesta parcial y extrae un registro con descarga directa", () => {
  const parser = new OefaPageParser();
  const xml = `<?xml version='1.0' encoding='UTF-8'?>
  <partial-response id="j_id1">
    <changes>
      <update id="listarDetalleInfraccionRAAForm:pgLista"><![CDATA[
        <span id="listarDetalleInfraccionRAAForm:pgLista">
          <table><tbody id="listarDetalleInfraccionRAAForm:dt_data">
            <tr>
              <td>1</td>
              <td>EXP-001</td>
              <td>Empresa SA</td>
              <td>Unidad Norte</td>
              <td>MINERIA</td>
              <td>RES-123</td>
              <td><a href="/repdig/documentos/uno.pdf">PDF</a></td>
            </tr>
          </tbody></table>
          <span class="ui-paginator-current">Página 1 de 3 (21 registros)</span>
        </span>
      ]]></update>
      <update id="j_id1:javax.faces.ViewState:0"><![CDATA[nuevo-view-state]]></update>
    </changes>
  </partial-response>`;

  const partial = parser.parsePartialResponse(xml);
  const page = parser.parseTableFragment(partial.tableHtml, 1, {
    sourceKey: "tfa",
    sourceLabel: "Tribunal",
    fallbackTotalPages: 1,
    fallbackTotalRecords: 0,
  });

  assert.equal(partial.updatedViewState, "nuevo-view-state");
  assert.equal(page.totalPages, 3);
  assert.equal(page.totalRecords, 21);
  assert.equal(page.records[0]?.expediente, "EXP-001");
  assert.deepEqual(page.records[0]?.downloadAction, {
    kind: "direct",
    url: "/repdig/documentos/uno.pdf",
  });
});

test("parsea acciones de descarga mojarra con parametros por fila", () => {
  const parser = new OefaPageParser();
  const page = parser.parseTableFragment(`
    <span id="listarDetalleInfraccionRAAForm:pgLista">
      <table><tbody id="listarDetalleInfraccionRAAForm:dt_data">
        <tr>
          <td>1</td>
          <td>EXP-002</td>
          <td>Empresa Dos</td>
          <td>Unidad Sur</td>
          <td>MINERIA</td>
          <td>RES-456</td>
          <td><a href="#" onclick="mojarra.jsfcljs(document.getElementById('listarDetalleInfraccionRAAForm'),{'listarDetalleInfraccionRAAForm:dt:0:j_idt63':'listarDetalleInfraccionRAAForm:dt:0:j_idt63','param_uuid':'abc-123'},'');return false">PDF</a></td>
        </tr>
      </tbody></table>
      <span class="ui-paginator-current">Página 1 de 1 (1 registros)</span>
    </span>
  `, 1, {
    sourceKey: "tfa",
    sourceLabel: "Tribunal",
    fallbackTotalPages: 1,
    fallbackTotalRecords: 0,
  });

  assert.deepEqual(page.records[0]?.downloadAction, {
    kind: "jsf-postback",
    sourceId: "listarDetalleInfraccionRAAForm:dt:0:j_idt63",
    params: {
      "listarDetalleInfraccionRAAForm:dt:0:j_idt63": "listarDetalleInfraccionRAAForm:dt:0:j_idt63",
      param_uuid: "abc-123",
    },
  });
});

test("parsea fragmentos de paginacion con solo filas y conserva total previo", () => {
  const parser = new OefaPageParser();
  const page = parser.parseTableFragment(`
    <tr>
      <td>11</td>
      <td>EXP-011</td>
      <td>Empresa Once</td>
      <td>Unidad Once</td>
      <td>MINERIA</td>
      <td>RES-011</td>
      <td><a href="/repdig/documentos/once.pdf">PDF</a></td>
    </tr>
  `, 2, {
    sourceKey: "tfa",
    sourceLabel: "Tribunal",
    fallbackTotalPages: 176,
    fallbackTotalRecords: 1753,
  });

  assert.equal(page.totalPages, 176);
  assert.equal(page.totalRecords, 1753);
  assert.equal(page.records[0]?.absoluteIndex, 11);
  assert.equal(page.records[0]?.sourceKey, "tfa");
});
