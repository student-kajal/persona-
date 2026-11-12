



const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const Challan = require('../models/Challan');
const Product = require('../models/Product');
const mongoose = require('mongoose');
const axios = require('axios');

// Helper functions
// const nowIND = () => new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Kolkata'}));
// const fmtDate = d => d.toLocaleDateString('en-IN',{day:'2-digit',month:'2-digit',year:'numeric'});
const fmtDateT = d => d.toLocaleString('en-IN',{day:'2-digit',month:'2-digit',year:'numeric',
                                               hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});

function getVirtualGroup(stockType, gender) {
  const st = (stockType || '').toLowerCase();
  const gen = (gender || '').toLowerCase();
  if (st === 'pu') {
    if (gen === 'ladies') return { group: 'PU LADIES', order: 7 };
    if (gen === 'kids_ladies') return { group: 'PU KID LADIES', order: 8 };
    if (gen === 'gents') return { group: 'PU GENTS', order: 9 };
    if (gen === 'kids_gents') return { group: 'PU KIDS GENTS', order: 10 };
    return { group: 'PU OTHER', order: 11 };
  }
  if (st === 'eva') {
    if (gen === 'ladies') return { group: 'EVA LADIES', order: 2 };
    if (gen === 'kids_ladies') return { group: 'EVA KID LADIES', order: 3 };
    if (gen === 'gents') return { group: 'EVA GENTS', order: 4 };
    if (gen === 'kids_gents') return { group: 'EVA KIDS GENTS', order: 5 };
    return { group: 'EVA OTHER', order: 6 };
  }
  return { group: 'OTHER', order: 99 };
}

function extractSeriesPref(series) {
  const match = (series || '').match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : Infinity;
}

const vGroup = (t='',g='')=>{
  t=t.toLowerCase(); g=g.toLowerCase();
  if(t==='eva') return {order:2+['ladies','kids_ladies','gents','kids_gents'].indexOf(g)};
  if(t==='pu' ) return {order:7+['ladies','kids_ladies','gents','kids_gents'].indexOf(g)};
  return {order:99};
};
/* ---------------- THEME ---------------- */
const BG_COLOR = '#E3F2FD';
const HEADER_COLOR = '#0B1F3B';
const TABLE_HEAD = '#0B1F3B';
// const ROW_DARK = '#F8FBFF';
// const ROW_LIGHT =  '#EAF4FF';
const ROW_DARK = '#F1F1E8';
const ROW_LIGHT = '#FAFAF4';
const ACCENT = '#0B1F3B';

/* ---------------- HELPERS ---------------- */

const nowIND = () =>
  new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));

const fmtDate = d =>
  d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
// Route 1: Original Challan PDF (unchanged)
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid Challan ID format"
      });
    }

    const challan = await Challan.findById(req.params.id);
    
    if (!challan) {
      return res.status(404).json({ 
        success: false, 
        error: 'Challan not found' 
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="challan-${challan.invoiceNo.replace('/', '-')}.pdf"`);

    const doc = new PDFDocument({ 
      margin: 40,
      size: 'A4'
    });
    
    doc.pipe(res);

    doc.fontSize(20).font('Helvetica-Bold').text('GPFAX FOOTWEAR', { align: 'center' });
    doc.fontSize(14).font('Helvetica').text('ESTIMATE', { align: 'center' });
    doc.fontSize(10).font('Helvetica').text('Original Copy', 450, 80);
    doc.moveDown(1.5);

    const leftCol = 50;
    const rightCol = 320;
    let leftY = doc.y;
    let rightY = leftY;

    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('Party Name', leftCol, leftY, { continued: true });
    doc.font('Helvetica').text(` : ${challan.partyName}`, { 
      width: rightCol - leftCol - 20,
      continued: false 
    });
    leftY = doc.y + 8;
    
    doc.font('Helvetica-Bold').text('L.R. No.', leftCol, leftY, { continued: true });
    doc.font('Helvetica').text(' : ____________________', { continued: false });

    const totalCartons = challan.items.reduce((sum, item) => sum + item.cartons, 0);
    const formattedDate = new Date(challan.date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    
    const rightFields = [
      { label: 'Date', value: formattedDate },
      { label: 'Invoice No.', value: challan.invoiceNo },
      { label: 'Station', value: challan.station },
      { label: 'Marka', value: challan.marka || 'N/A' },
      { label: 'Transport', value: challan.transport },
      { label: 'Cartons', value: totalCartons.toString() }
    ];

    rightFields.forEach((field, index) => {
      const y = rightY + (index * 14);
      doc.font('Helvetica-Bold').text(field.label, rightCol, y, { continued: true });
      doc.font('Helvetica').text(` : ${field.value}`, { continued: false });
    });

    const tableTop = Math.max(doc.y + 10, rightY + rightFields.length * 14 + 10);
    const tableLeft = 40;
    
    const columns = [
      { label: 'Article Name', x: tableLeft, width: 100 },
      { label: 'Color', x: tableLeft + 100, width: 70 },
      { label: 'Size', x: tableLeft + 170, width: 45 },
      { label: 'No. of\nCRTN', x: tableLeft + 215, width: 50 },
      { label: 'Pair/\nCRTN', x: tableLeft + 265, width: 50 },
      { label: 'Total\nPair', x: tableLeft + 315, width: 50 },
      { label: 'Rate/\nPair', x: tableLeft + 365, width: 65 },
      { label: 'Amount', x: tableLeft + 430, width: 80 }
    ];

    const tableWidth = columns[columns.length - 1].x + columns[columns.length - 1].width - tableLeft;
    const rowHeight = 13;
    const totalsSpace = 45;
    const pageBottom = () => doc.page.height - doc.page.margins.bottom;
    let currentX;

    const drawTableHeader = headerY => {
      doc.fontSize(9).font('Helvetica-Bold');
      columns.forEach(col => {
        doc.text(col.label, col.x, headerY, {
          width: col.width,
          align: 'center',
          lineBreak: false,
          ellipsis: true
        });
      });

      doc.rect(tableLeft, headerY - 5, tableWidth, 25).stroke();
      currentX = tableLeft;
      columns.forEach(col => {
        currentX += col.width;
        if (currentX < tableLeft + tableWidth) {
          doc.moveTo(currentX, headerY - 5).lineTo(currentX, headerY + 20).stroke();
        }
      });
    };

    const drawContinuationHeader = () => {
      doc.addPage();
      doc.fontSize(14).font('Helvetica-Bold')
        .text('GPFAX FOOTWEAR - ESTIMATE', tableLeft, 35, { align: 'center', width: tableWidth });
      doc.fontSize(9).font('Helvetica')
        .text(`Party: ${challan.partyName}    Invoice No.: ${challan.invoiceNo}`, tableLeft, 60, {
          width: tableWidth,
          lineBreak: false,
          ellipsis: true
        });
      doc.text(`Date: ${formattedDate}`, tableLeft, 75);
      drawTableHeader(100);
      return 125;
    };

    drawTableHeader(tableTop);
    let rowY = tableTop + 25;
    let totalAmount = 0;
    let serialNo = 1;

    doc.font('Helvetica').fontSize(8);

    challan.items.forEach(item => {
      if (rowY + rowHeight > pageBottom() - totalsSpace) {
        rowY = drawContinuationHeader();
        doc.font('Helvetica').fontSize(8);
      }

      doc.rect(tableLeft, rowY, tableWidth, rowHeight).stroke();
      
      currentX = tableLeft;
      columns.forEach(col => {
        currentX += col.width;
        if (currentX < tableLeft + tableWidth) {
          doc.moveTo(currentX, rowY).lineTo(currentX, rowY + rowHeight).stroke();
        }
      });

      const rowData = [
        `${serialNo}. ${item.article}`,
        item.color,
        item.size,
        item.cartons.toString(),
        item.pairPerCarton.toString(),
        item.totalPair.toString(),
        `Rs. ${item.rate.toFixed(2)}`,
        `Rs. ${item.amount.toFixed(2)}`
      ];

      columns.forEach((col, index) => {
        doc.text(rowData[index], col.x + 2, rowY + 3, { 
          width: col.width - 4, 
          align: index === 0 ? 'left' : 'center',
          lineBreak: false,
          ellipsis: true
        });
      });

      totalAmount += item.amount;
      rowY += rowHeight;
      serialNo++;
    });

    rowY += 10;
    const totalPairs = challan.items.reduce((sum, item) => sum + item.totalPair, 0);
    
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text(`Totals c/o`, tableLeft, rowY);
    doc.text(`${totalCartons} Cart`, tableLeft + 2, rowY, { align: 'center' });
    doc.text(`${totalPairs}`, tableLeft + 90, rowY, { align: 'center' });
    
    rowY += 20;
    doc.fontSize(12).font('Helvetica-Bold');
    doc.text(`Grand Total: Rs. ${totalAmount.toFixed(2)}`, tableLeft + 350, rowY);

    doc.end();

  } catch (err) {
    console.error('PDF generation error:', err);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to generate PDF' 
    });
  }
});




router.get('/:id/products', async (req, res) => {
  try {

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid Challan ID" });
    }

    const challan = await Challan.findById(req.params.id);
    if (!challan) {
      return res.status(404).json({ error: "Challan not found" });
    }

    /* ---------------- FETCH PRODUCTS (ONLY CHALLAN QTY) ---------------- */

    let products = [];

    for (const item of challan.items) {
      const prod = await Product.findOne({
        article: item.article,
        color: item.color,
        size: item.size,
        isDeleted: { $ne: true }
      }).lean();

      if (prod) {
        prod.cartons = item.cartons;   // ✅ only challan cartons
        products.push(prod);
      }
    }

    products = products.filter(p => (p.cartons || 0) > 0);

    if (!products.length) {
      return res.status(404).json({ error: "No products in challan" });
    }

    /* ---------------- GROUP BY ARTICLE + GENDER ---------------- */

    // const grouped = products.reduce((m, p) => {
    //   const key = `${p.article}-${p.gender}`.toUpperCase();
    //   if (!m[key]) m[key] = { ...p, variants: [] };
    //   m[key].variants.push(p);
    //   return m;
    // }, {});
    const grouped = products.reduce((m, p) => {
  const key = `${p.article}-${p.gender}`.toUpperCase();

  if (!m[key]) {
    m[key] = {
      article: p.article,
      gender: p.gender,
      image: p.image || null,
      variants: []
    };
  }

  // If group has no image but current product has one → assign it
  if (!m[key].image && p.image) {
    m[key].image = p.image;
  }

  m[key].variants.push(p);

  return m;
}, {});

    // Fill missing images: for any group whose fetched variants had no image,
    // look up ANY product with that article that does have an image.
    await Promise.all(
      Object.values(grouped).map(async (g) => {
        if (g.image) return;
        const imgProd = await Product.findOne({
          article: g.article,
          image: { $exists: true, $ne: null, $ne: '' },
          isDeleted: { $ne: true }
        }).select('image').lean();
        if (imgProd?.image) g.image = imgProd.image;
      })
    );

    const groups = Object.entries(grouped);

    /* ---------------- PDF SETUP ---------------- */

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="challan-products-${challan.invoiceNo || 'invoice'}.pdf"`
    );

    const doc = new PDFDocument({
      size: [595, 720],
      margins: { top: 0, bottom: 0, left: 0, right: 0 }
    });

    doc.pipe(res);

    const PAGE_W = 595;
    const PAGE_H = 720;
    const LEFT_W = 360;

    /* ---------------- LOOP ---------------- */

    for (let i = 0; i < groups.length; i++) {

      if (i) doc.addPage();

      const g = groups[i][1];
      const now = nowIND();

      /* Background */
      doc.rect(0, 0, PAGE_W, PAGE_H).fillColor(BG_COLOR).fill();

      /* Header */
      doc.rect(0, 0, PAGE_W, 110).fillColor(HEADER_COLOR).fill();

      doc.fillColor('white')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text(`ARTICLE: ${g.article}`, 20, 20);

      doc.fontSize(11)
        .text(`Gender: ${g.gender}`, 20, 48)
        .text(`Challan No: ${challan.invoiceNo}`, 20, 68)
        .text(`Date: ${fmtDate(now)}`, 20, 88);

      /* LEFT IMAGE */

      const leftY = 130;
      const leftH = PAGE_H - 160;

      if (g.image) {
        try {
          const img = await axios.get(g.image, { responseType: 'arraybuffer' });
          const buf = Buffer.from(img.data, 'binary');

          const imgObj = doc.openImage(buf);
          const iw = imgObj.width;
          const ih = imgObj.height;

          const pad = 10;
          const cw = LEFT_W - pad * 2;
          const ch = leftH - pad * 2;

          const scale = Math.min(cw / iw, ch / ih);
          const sw = iw * scale;
          const sh = ih * scale;

          const dx = pad + (cw - sw) / 2;
          const dy = leftY + pad + (ch - sh) / 2;

          doc.image(buf, dx, dy, { width: sw, height: sh });
        } catch (err) {
          console.error('Catalogue image load error:', err.message);
        }
      }

      /* ---------------- TABLE ---------------- */

      const vars = g.variants;

      const sizes = [...new Set(vars.map(v => v.size?.toUpperCase()))];
      const colors = [...new Set(vars.map(v => v.color))];

      let tableY = 150;
      const rightX = LEFT_W + 10;

      const rowH = 24;
      const colW = 42;
      const labelW = 80;
      const totalW = labelW + sizes.length * colW;

      /* Header row */
      doc.rect(rightX, tableY, totalW, rowH)
        .fillColor(TABLE_HEAD).fill();

      doc.fillColor('white')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('COLOR', rightX + 6, tableY + 6, { width: labelW - 10 });

      let hx = rightX + labelW;

      sizes.forEach(s => {
        doc.text(s, hx, tableY + 6, { width: colW, align: 'center' });
        hx += colW;
      });

      tableY += rowH;

      /* Data rows */

      colors.forEach((clr, iRow) => {

        doc.rect(rightX, tableY, totalW, rowH)
          .fillColor(iRow % 2 ? ROW_DARK : ROW_LIGHT)
          .fill();

        doc.fillColor('#333')
          .font('Helvetica-Bold')
          .text(clr, rightX + 6, tableY + 6, { width: labelW - 10 });

        let cx = rightX + labelW;

        sizes.forEach(sz => {

          const v = vars.find(
            vv => vv.color === clr && vv.size?.toUpperCase() === sz
          );

          const val = v?.cartons || '-';

          doc.fillColor(val !== '-' ? '#000' : '#aaa')
            .font(val !== '-' ? 'Helvetica-Bold' : 'Helvetica')
            .text(val.toString(), cx, tableY + 6, {
              width: colW,
              align: 'center'
            });

          cx += colW;
        });

        tableY += rowH;
      });

      /* Footer */

      doc.fillColor(ACCENT)
        .fontSize(9)
        .text(
          `Page ${i + 1} of ${groups.length}`,
          0,
          PAGE_H - 20,
          { width: PAGE_W, align: 'center' }
        );
    }

    doc.end();

  } catch (err) {
    console.error("Challan PDF Error:", err);
    res.status(500).json({ error: "PDF generation failed" });
  }
});

module.exports = router;