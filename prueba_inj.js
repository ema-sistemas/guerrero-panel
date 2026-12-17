window.combPrePdf=async function(idProv) {
  var d = CMB_.pre; if (!d || !d.ok) return;
  var q = d.CUENTAS.filter(function(x) { return String(x.ID_PROVEEDOR) === String(idProv); })[0]; if (!q) return;
  var b = {}; try { b = await gsRun('gsBatchLoad', ['cta_cte_proveedores', 'compras_enc', 'ordenes_pago_enc', 'ordenes_pago_det', 'ordenes_pago_forma']); } catch (e) { toast('No se pudo leer la cuenta', 'r2'); return; }
  var esP = function(x) { return String(x.ID_PROVEEDOR) === String(idProv); };
  var ctas = (b.cta_cte_proveedores || []).filter(esP);
  var todas = (b.compras_enc || []).filter(function(c) { return esP(c) && String(c.ESTADO_COMPRA || '') !== 'ANULADA'; }).sort(function(a, c) { return (+a.FECHA_COMPRA || 0) - (+c.FECHA_COMPRA || 0); });
  var facs = todas.filter(function(c) { return String(c.TIPO_COMP || '') !== 'NC_PROV_IMP'; });
  var ncs = todas.filter(function(c) { return String(c.TIPO_COMP || '') === 'NC_PROV_IMP'; });
  var ops = (b.ordenes_pago_enc || []).filter(function(o) { return esP(o) && String(o.ESTADO || '') !== 'ANULADO'; }).sort(function(a, c) { return (+a.FECHA || 0) - (+c.FECHA || 0); });
  var idsOp = {}; ops.forEach(function(o) { idsOp[String(o.ID_OP)] = o; });
  var detOp = {}, forOp = {}, pagoFac = {};
  (b.ordenes_pago_det || []).forEach(function(x) { var o = idsOp[String(x.ID_OP)]; if (!o) return; (detOp[x.ID_OP] = detOp[x.ID_OP] || []).push(x); (pagoFac[String(x.ID_COMPRA_ENC)] = pagoFac[String(x.ID_COMPRA_ENC)] || []).push(o.NRO_OP); });
  (b.ordenes_pago_forma || []).forEach(function(x) { if (idsOp[String(x.ID_OP)]) (forOp[x.ID_OP] = forOp[x.ID_OP] || []).push(x); });
  ncs.forEach(function(n) { (pagoFac[String(n.ID_COMP_ORIGEN)] = pagoFac[String(n.ID_COMP_ORIGEN)] || []).push('nota de crédito ' + n.NRO_FACTURA); });
  var concOp = function(o) { var m = ctas.filter(function(c) { return String(c.NRO_COMP) === String(o.NRO_OP); })[0]; return m ? String(m.CONCEPTO || '') : ''; };
  var vieja = function(o) { return (forOp[o.ID_OP] || []).some(function(f) { return String(f.FORMA_PAGO) === 'SISTEMA_ANTERIOR'; }) || /sistema (viejo|anterior)/i.test(concOp(o)); };
  var sumA = function(l, k) { return l.reduce(function(s2, r) { return s2 + (+r[k] || 0); }, 0); };
  var nFac = function(o) { var n = (detOp[o.ID_OP] || []).length; return n + (n === 1 ? ' factura' : ' facturas'); };
  var opsV = ops.filter(vieja), opsN = ops.filter(function(o) { return !vieja(o); });
  var rem = q.REMITOS.filter(function(r) { return r.ESTADO !== 'ANULADO'; }), g = {}, orden = [];
  rem.forEach(function(r) { var k = r.FACTURA || ''; if (!g[k]) { g[k] = []; orden.push(k); } g[k].push(r); });
  orden.sort(function(a, c) { return a === '' ? -1 : (c === '' ? 1 : 0); });
  var pend = facs.filter(function(c) { return (+c.SALDO_PAGO || 0) > 0.005; });
  var res = '<table><thead><tr><th class="n">Facturas sin pagar</th><th class="n">Saldo de facturas</th><th class="n">Remitos sin factura</th></tr></thead><tbody><tr>' +
    '<td class="n">' + pend.length + '</td><td class="n"><b>' + fmt(sumA(pend, 'SALDO_PAGO')) + '</b></td><td class="n">' + fmt(q.SIN_FACTURA) + '</td></tr></tbody></table>';
  var hV = '';
  if (opsV.length) {
    hV = '<h2>Pagado en el sistema anterior</h2><p style="font-size:10px;margin:0 0 4px">Pagos hechos antes de usar este sistema. No son pagos de la fecha que figura: se cargaron para dejar la cuenta igual que el resumen del proveedor.</p>' +
      '<table><thead><tr><th>Fecha</th><th>Orden de pago</th><th>Detalle</th><th class="n">Importe</th></tr></thead><tbody>' +
      opsV.map(function(o) {
        var fs = (forOp[o.ID_OP] || []).filter(function(f) { return String(f.FORMA_PAGO) === 'SISTEMA_ANTERIOR'; })[0];
        var c = concOp(o), i = c.indexOf('—');
        var txt = fs ? String(fs.DETALLE || 'Pagos del sistema anterior') : (i >= 0 ? c.slice(i + 1).trim() : 'Pago del sistema anterior');
        return '<tr><td>' + fmtD(o.FECHA) + '</td><td>' + pcEsc(o.NRO_OP) + '</td><td style="font-size:10px">' + pcEsc(txt) + ' · cancela ' + nFac(o) + '</td><td class="n">' + fmt(o.TOTAL_OP) + '</td></tr>';
      }).join('') + '<tr class="tot"><td colspan="3"><b>Total pagado en el sistema anterior</b></td><td class="n"><b>' + fmt(sumA(opsV, 'TOTAL_OP')) + '</b></td></tr></tbody></table>';
  }
  var formaTxt = function(o) { var t = {}; (forOp[o.ID_OP] || []).forEach(function(f) { var k = String(f.FORMA_PAGO || '').replace(/_/g, ' ').toLowerCase(); t[k] = (t[k] || 0) + (+f.IMPORTE || 0); }); return Object.keys(t).map(function(k) { return k + ' ' + fmt(t[k]); }).join(' · ') || '—'; };
  var hN = '<h2>Órdenes de pago</h2>' + (opsN.length ? '<table><thead><tr><th>Fecha</th><th>Orden de pago</th><th>Cómo se pagó</th><th>Qué pagó</th><th class="n">Importe</th></tr></thead><tbody>' +
    opsN.map(function(o) { return '<tr><td>' + fmtD(o.FECHA) + '</td><td>' + pcEsc(o.NRO_OP) + '</td><td style="font-size:10px">' + pcEsc(formaTxt(o)) + '</td><td style="font-size:10px">' + (detOp[o.ID_OP] || []).map(function(x) { return pcEsc(x.NRO_COMP) + ' ' + fmt(x.IMPORTE_APLICADO); }).join('<br>') + (+o.A_CUENTA > 0 ? '<br>a cuenta ' + fmt(o.A_CUENTA) : '') + '</td><td class="n">' + fmt(o.TOTAL_OP) + '</td></tr>'; }).join('') +
    '<tr class="tot"><td colspan="4"><b>Total</b></td><td class="n"><b>' + fmt(sumA(opsN, 'TOTAL_OP')) + '</b></td></tr></tbody></table>' : '<p>No hay órdenes de pago en este sistema.</p>');
  var hFac = '<h2>Facturas</h2>' + (facs.length ? '<table><thead><tr><th>Fecha</th><th>Factura</th><th class="n">Total</th><th class="n">Pagado</th><th class="n">Saldo</th><th>Cómo se pagó</th><th class="n">Remitos</th></tr></thead><tbody>' +
    facs.map(function(c) {
      var nr = (g[c.NRO_FACTURA] || []).length, sal = +c.SALDO_PAGO || 0, pc = (pagoFac[String(c.ID_COMPRA_ENC)] || []).slice();
      if (+c.CONTADO === 1) pc.push('contado');
      return '<tr><td>' + fmtD(c.FECHA_COMPRA) + '</td><td>' + pcEsc(c.NRO_FACTURA) + '</td><td class="n">' + fmt(c.TOTAL_COMPRA) + '</td><td class="n">' + fmt((+c.TOTAL_COMPRA || 0) - sal) + '</td><td class="n">' + (sal > 0.005 ? '<b>' + fmt(sal) + '</b>' : 'pagada') + '</td><td style="font-size:10px">' + pcEsc(pc.join(', ') || '—') + '</td><td class="n">' + (nr || '') + '</td></tr>';
    }).join('') + '<tr class="tot"><td colspan="2"><b>Total</b></td><td class="n"><b>' + fmt(sumA(facs, 'TOTAL_COMPRA')) + '</b></td><td class="n"><b>' + fmt(sumA(facs, 'TOTAL_COMPRA') - sumA(facs, 'SALDO_PAGO')) + '</b></td><td class="n"><b>' + fmt(sumA(facs, 'SALDO_PAGO')) + '</b></td><td colspan="2"></td></tr></tbody></table>' : '<p>No hay facturas.</p>');
  var det = orden.map(function(k) {
    var l = g[k];
    return '<h2>Remitos ' + (k ? 'de la factura ' + pcEsc(k) : 'sin factura todavía') + ' · ' + l.length + ' · ' + fmtN(sumA(l, 'LITROS')) + ' L · ' + fmt(sumA(l, 'TOTAL')) + '</h2>' +
      '<table><thead><tr><th>Fecha</th><th>Remito</th><th>Vehículo</th><th>Chofer</th><th class="n">Litros</th><th class="n">Total</th></tr></thead><tbody>' +
      l.map(function(r) { return '<tr><td>' + fmtD(r.FECHA) + ' ' + combHora(r.HORA) + '</td><td>' + pcEsc(r.NRO) + '</td><td>' + pcEsc(r.PATENTE) + '</td><td>' + pcEsc(r.CHOFER) + '</td><td class="n">' + fmtN(r.LITROS) + '</td><td class="n">' + fmt(r.TOTAL) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="4"><b>Total</b></td><td class="n"><b>' + fmtN(sumA(l, 'LITROS')) + '</b></td><td class="n"><b>' + fmt(sumA(l, 'TOTAL')) + '</b></td></tr></tbody></table>';
  }).join('');
  pcImprimir('Cuenta ' + q.PROVEEDOR, pcEncImp('CUENTA DE COMBUSTIBLE', q.PROVEEDOR, 'Al ' + fmtD(Date.now())) + res + hN + hFac + (det || '<p>Todavía no hay remitos.</p>') + hV, false, 0, true);
}
