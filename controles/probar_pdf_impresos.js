// Prueba automática del PDF de los impresos (Guardar PDF / Compartir), 16/12/2026.
// Uso: node controles/probar_pdf_impresos.js index.html salida_dir
// Arma un resumen largo con la misma estructura de «Lo que les debemos», lo genera
// sin desplazar y con la vista desplazada, y falla si la primera página no empieza arriba.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const html = fs.readFileSync(process.argv[2] || 'index.html', 'utf8'); const dir = process.argv[3] || '.';
const i = html.indexOf('function pcImprimir('); const j = html.indexOf('// ── AYUDA:', i);
if (i < 0 || j < 0) { console.error('No encontré pcImprimir'); process.exit(2); }
const fn = html.slice(i, j);
(async () => {
  const b = await chromium.launch(); let fallas = 0;
  for (const scroll of [0, 600]) {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
    await p.setContent('<html><body style="height:3000px">sistema</body></html>');
    await p.addScriptTag({ content: 'function pcEsc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});} function pcCerrarVista(){var v=document.getElementById("pc-vista");if(v)v.remove();}\n' + fn });
    await p.evaluate(() => { var cant = [5, 5, 6, 13, 2, 2, 1, 2, 8, 5, 2, 2]; var secs = cant.map(function(c, k) { var t = '<table class="det"><thead><tr><th>Comprobante</th><th>Número</th><th class="n">Saldo</th></tr></thead><tbody>'; for (var r = 0; r < c; r++) t += '<tr><td>Factura</td><td>A-0001-000' + k + r + '</td><td class="n">$ 1.000,00</td></tr>'; return '<div style="page-break-inside:avoid;margin-top:18px;border-top:2px solid #333;padding-top:8px"><b>PROVEEDOR ' + k + '</b>' + t + '</tbody></table></div>'; }).join('');
      pcImprimir('Prueba PDF', '<div class="enc"><h1>MARCA DE INICIO</h1></div>' + secs, false, 0, true); });
    const fr = p.frames()[1]; await fr.waitForLoadState();
    if (scroll) await fr.evaluate(s => window.scrollTo(0, s), scroll);
    const b64 = await fr.evaluate(() => new Promise((res, rej) => { pdfCargar(function() { pdfConAncho(function(el) { return html2pdf().set(pdfOpc()).from(el).outputPdf('blob'); }).then(function(bl) { var rd = new FileReader(); rd.onload = function() { res(rd.result.split(',')[1]); }; rd.readAsDataURL(bl); }, rej); }); }));
    const out = path.join(dir, 'prueba_pdf_desplazado_' + scroll + '.pdf'); fs.writeFileSync(out, Buffer.from(b64, 'base64'));
    // El PDF es una imagen: se mide en qué parte de la página 1 empieza la tinta (tiene que ser en el primer 15 %)
    const py = 'import sys,subprocess,io\nfrom PIL import Image\nim=Image.open(io.BytesIO(subprocess.run(["pdftoppm","-r","40","-f","1","-l","1","-png",sys.argv[1]],capture_output=True).stdout)).convert("L")\nw,h=im.size;px=im.load()\nfor y in range(h):\n  if any(px[x,y]<200 for x in range(w)): print(round(y/h,3)); break\nelse: print(1)';
    const ini = parseFloat(execFileSync('python3', ['-c', py, out]).toString()); const ok = ini < 0.15;
    const lin = Math.round(ini * 100);
    console.log((ok ? 'OK   ' : 'FALLA') + ' vista desplazada ' + scroll + 'px → ' + out + ' · empieza al ' + lin + ' % de la hoja' + (ok ? '' : ' (la página 1 no empieza arriba)'));
    if (!ok) fallas++; await p.close();
  }
  await b.close(); process.exit(fallas ? 1 : 0);
})();
