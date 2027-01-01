import jsPDF from 'jspdf';
import autoTable, { type RowInput, type UserOptions } from 'jspdf-autotable';
import { MenuItem, type MenuCategory } from '@/data/menuData';
import { EventType } from '@/components/EventTypeSelector';
import { DecorationSelection } from '@/components/DecorationSelector';
import { fillPriceText, type Lang } from './translate';
import {
  dishSurcharge,
  type DecorationCost,
  type TableExtraId,
  type TeaShowId,
} from '@/lib/pricing';
import type { PublicPrices } from '@/lib/price-config';
import { LOGO_FULL_JPEG, LOGO_MARK_JPEG } from '@/lib/pdf-logo';

interface OfferteData {
  eventType: EventType;
  eventDate: string;
  selectedItems: MenuItem[];
  guestCount: number;
  coffeeLuxe: boolean;
  cookiesLuxe: boolean;
  tableExtras?: TableExtraId[];
  cookieBuffet?: boolean;
  teaShow?: TeaShowId;
  decoration: DecorationSelection;
  /** Tables × per-table price for the chosen collection (inside totalPrice). */
  decorationCost?: DecorationCost | null;
  venueName?: string;
  venueCity?: string;
  transportFee?: number;
  transportOnRequest?: boolean;
  /** Server-computed total from POST /api/quote (the browser can't compute it). */
  totalPrice: number;
  /** Live public prices for the line items and the footer text. */
  prices: PublicPrices;
  lang?: Lang;
  /** The active language's texts (useLanguage().t). */
  t: (path: string) => string;
  /**
   * Separate women/men menu. When set, each course lists the women's and the
   * men's dishes with their own portion counts (selectedItems = the union).
   */
  split?: { women: number; men: number; womenItems: MenuItem[]; menItems: MenuItem[] } | null;
  /** Separate decoration per group (each with its own tables); replaces `decoration` when set. */
  decorationSplit?: { label: string; count: number; id: DecorationSelection; cost: DecorationCost | null }[] | null;
}

// NOTE: jsPDF's built-in fonts (helvetica / times) only cover WinAnsi. Never put
// Unicode ornaments (✦ ◆ …) in text; ornaments are drawn as vector shapes.

type RGB = [number, number, number];

// Brand palette
const C = {
  gold: [193, 154, 91] as RGB, // #C19A5B
  goldText: [158, 120, 62] as RGB, // darker gold, readable as text on white
  goldSoft: [228, 214, 188] as RGB, // hairlines
  brown: [74, 46, 26] as RGB, // deep brown
  cream: [245, 242, 235] as RGB, // #F5F2EB
  ink: [38, 30, 24] as RGB,
  muted: [112, 102, 92] as RGB,
  white: [255, 255, 255] as RGB,
};

// Real contact details (office mailbox, phone from the site's structured data).
const CONTACT = {
  email: 'info@lilacatering.nl',
  phone: '020 363 5478',
  web: 'www.lilacatering.nl',
};

// A4 geometry (mm)
const PAGE_W = 210;
const PAGE_H = 297;
const M_X = 20;
const CONTENT_W = PAGE_W - M_X * 2;
const CONTENT_TOP = 32; // continuation pages
const CONTENT_BOTTOM = PAGE_H - 24; // above the footer
const NBSP = ' ';

/** Dutch money format: "€ 10.338,00" (non-breaking space after the sign). */
const money = (amount: number): string => {
  const neg = amount < 0;
  const [int, dec] = Math.abs(amount).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}€${NBSP}${grouped},${dec}`;
};

/** Small filled diamond (vector, no glyph needed). */
const diamond = (doc: jsPDF, cx: number, cy: number, r: number, color: RGB = C.gold) => {
  doc.setFillColor(...color);
  doc.triangle(cx - r, cy, cx, cy - r, cx + r, cy, 'F');
  doc.triangle(cx - r, cy, cx, cy + r, cx + r, cy, 'F');
};

/** Gold rule with a diamond in the middle. */
const ornamentRule = (doc: jsPDF, cx: number, y: number, halfWidth: number) => {
  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.25);
  doc.line(cx - halfWidth, y, cx - 3, y);
  doc.line(cx + 3, y, cx + halfWidth, y);
  diamond(doc, cx, y, 1.3);
  diamond(doc, cx - 5, y, 0.55);
  diamond(doc, cx + 5, y, 0.55);
};

/** Text with letter spacing; returns its width. */
const spacedWidth = (doc: jsPDF, text: string, charSpace: number) =>
  doc.getTextWidth(text) + charSpace * Math.max(0, text.length - 1);

export const generateOffertePDF = (data: OfferteData): jsPDF => {
  const lang: Lang = data.lang || 'en';
  const t = data.t;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const docTitle = t('menuBuilder.pdf.header.title');

  // ============ PAGE 1 HEADER ============
  const BAND_H = 52;
  doc.setFillColor(...C.cream);
  doc.rect(0, 0, PAGE_W, BAND_H, 'F');
  doc.setFillColor(...C.gold);
  doc.rect(0, 0, PAGE_W, 1.6, 'F');

  const logoH = 31;
  const logoW = (logoH * LOGO_FULL_JPEG.width) / LOGO_FULL_JPEG.height;
  doc.addImage(LOGO_FULL_JPEG.dataUrl, 'JPEG', (PAGE_W - logoW) / 2, 7, logoW, logoH, 'logo-full', 'FAST');

  const tagline = t('menuBuilder.pdf.header.tagline').toUpperCase();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...C.goldText);
  const tagCs = 1.1;
  doc.text(tagline, (PAGE_W - spacedWidth(doc, tagline, tagCs)) / 2, 45, { charSpace: tagCs });

  ornamentRule(doc, PAGE_W / 2, BAND_H, 40);

  doc.setFont('times', 'normal');
  doc.setFontSize(22);
  doc.setTextColor(...C.brown);
  doc.text(docTitle, PAGE_W / 2, 66, { align: 'center' });

  let y = 74;

  // ---- layout helpers ----
  const ensureSpace = (needed: number) => {
    if (y + needed > CONTENT_BOTTOM) {
      doc.addPage();
      y = CONTENT_TOP;
      return true;
    }
    return false;
  };

  const SECTION_H = 11;
  const sectionTitle = (text: string) => {
    y += 4;
    diamond(doc, M_X + 1.4, y - 1.4, 1.4);
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...C.brown);
    doc.text(text, M_X + 5, y);
    const end = M_X + 5 + doc.getTextWidth(text) + 4;
    doc.setDrawColor(...C.goldSoft);
    doc.setLineWidth(0.3);
    doc.line(end, y - 1.4, PAGE_W - M_X, y - 1.4);
    y += SECTION_H - 4;
  };

  const COURSE_H = 8;
  const courseTitle = (text: string, withHead: boolean) => {
    y += 4.5;
    doc.setFont('times', 'italic');
    doc.setFontSize(12);
    doc.setTextColor(...C.goldText);
    doc.text(text, M_X, y);
    y += withHead ? 2.5 : 1;
  };

  // ============ EVENT DETAILS ============
  const locale = lang === 'nl' ? 'nl-NL' : lang === 'fr' ? 'fr-FR' : 'en-GB';
  const eventDateFormatted = new Date(data.eventDate + 'T00:00:00').toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const eventTypeTranslation = t(`menuBuilder.eventType.types.${data.eventType}.name`);

  sectionTitle(t('menuBuilder.pdf.eventDetails'));
  {
    const cols: { label: string; value: string; w: number }[] = [
      { label: t('menuBuilder.pdf.eventType'), value: eventTypeTranslation, w: 52 },
      { label: t('menuBuilder.pdf.eventDate'), value: eventDateFormatted, w: 76 },
      { label: t('menuBuilder.pdf.numberOfGuests'), value: String(data.guestCount), w: 42 },
    ];
    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    const valueLines = cols.map((c) => doc.splitTextToSize(c.value, c.w - 10) as string[]);
    const maxLines = Math.max(...valueLines.map((l) => l.length));
    const splitGuests = data.split
      ? t('menuBuilder.pdf.splitGuests')
          .replace('{women}', String(data.split.women))
          .replace('{men}', String(data.split.men))
      : '';
    const boxH = 15 + (maxLines - 1) * 5 + (splitGuests ? 4 : 0);
    doc.setFillColor(...C.cream);
    doc.rect(M_X, y, CONTENT_W, boxH, 'F');
    doc.setFillColor(...C.gold);
    doc.rect(M_X, y, 0.8, boxH, 'F');
    let x = M_X;
    cols.forEach((c, i) => {
      if (i > 0) {
        doc.setDrawColor(...C.goldSoft);
        doc.setLineWidth(0.3);
        doc.line(x, y + 3, x, y + boxH - 3);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...C.goldText);
      doc.text(c.label.toUpperCase(), x + 6, y + 5.5, { charSpace: 0.4 });
      doc.setFont('times', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(...C.ink);
      doc.text(valueLines[i], x + 6, y + 11);
      if (i === 2 && splitGuests) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...C.muted);
        doc.text(splitGuests, x + 6, y + 15.5);
      }
      x += c.w;
    });
    y += boxH + 6;
  }

  // ============ TABLE STYLE ============
  const COL_W = [58, 62, 25, 25];
  const ROW_EST = 10; // rough height of one body row, for keep-together checks
  const HEAD_EST = 8;

  const baseTable = (head: string[], body: RowInput[], showHead: boolean): UserOptions => ({
    startY: y,
    head: [head.map((h) => h.toUpperCase())],
    body,
    theme: 'plain',
    showHead: showHead ? 'everyPage' : 'never',
    rowPageBreak: 'avoid',
    margin: { left: M_X, right: M_X, top: CONTENT_TOP, bottom: PAGE_H - CONTENT_BOTTOM },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: C.ink,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
      lineColor: C.goldSoft,
      lineWidth: { bottom: 0.2 },
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      font: 'helvetica',
      fontStyle: 'bold',
      fontSize: 6.5,
      textColor: C.goldText,
      lineColor: C.gold,
      lineWidth: { bottom: 0.4 },
      cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
    },
    columnStyles: {
      0: { cellWidth: COL_W[0], font: 'times', fontStyle: 'bold', fontSize: 10.5, textColor: C.brown },
      1: { cellWidth: COL_W[1], fontSize: 8, textColor: C.muted },
      2: { cellWidth: COL_W[2], halign: 'right' },
      3: { cellWidth: COL_W[3], halign: 'right', fontStyle: 'bold', textColor: C.brown },
    },
    didParseCell: (hook) => {
      if (hook.section === 'head' && hook.column.index >= 2) hook.cell.styles.halign = 'right';
    },
  });

  const runTable = (opts: UserOptions) => {
    autoTable(doc, opts);
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };

  // ============ MENU ============
  // Build a dish row using the pricing model.
  // - included: per-guest shows the "included" label, total € 0,00
  // - flatFee:  one-time fee, not multiplied by guests
  // - normal:   per-guest = surcharge, total = surcharge × guests
  const buildDishRow = (item: MenuItem, guests: number = data.guestCount): string[] => {
    if (item.included) return [item.name, item.description, t('menuBuilder.pdf.included'), money(0)];
    const fee = dishSurcharge(item, data.prices);
    if (item.flatFee) return [item.name, item.description, `${money(fee)} (1×)`, money(fee)];
    return [item.name, item.description, money(fee), money(fee * guests)];
  };

  // Separate women/men menu: a small gold label row above each group's dishes
  // ("VROUWEN · 60 GASTEN"), with that group's portion count in the totals.
  const guestsWord = t('menuBuilder.guestCount.guests').toLowerCase();
  const groupLabelRow = (label: string, count: number): RowInput => [
    {
      content: `${label} · ${count} ${guestsWord}`.toUpperCase(),
      colSpan: 4,
      styles: {
        font: 'helvetica',
        fontStyle: 'bold',
        fontSize: 6.5,
        textColor: C.goldText,
        fillColor: C.cream,
        cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
        lineWidth: 0,
      },
    },
  ];
  // Flat-fee dishes are charged once for the whole event, so with a split they
  // are listed only in the first group that has them.
  const splitCourseRows = (cat: MenuCategory): RowInput[] => {
    const sp = data.split!;
    const w = sp.womenItems.filter((i) => i.category === cat);
    const m = sp.menItems.filter((i) => i.category === cat);
    const same = w.length === m.length && w.every((i) => m.some((x) => x.id === i.id));
    if (same) {
      return w.length ? [groupLabelRow(t('menuBuilder.split.both'), data.guestCount), ...w.map((i) => buildDishRow(i))] : [];
    }
    const flatInW = new Set(w.filter((i) => i.flatFee).map((i) => i.id));
    const rows: RowInput[] = [];
    if (w.length) rows.push(groupLabelRow(t('menuBuilder.split.women'), sp.women), ...w.map((i) => buildDishRow(i, sp.women)));
    const mRows = m.map((i) =>
      i.flatFee && flatInW.has(i.id) ? [i.name, i.description, '–', '–'] : buildDishRow(i, sp.men)
    );
    if (m.length) rows.push(groupLabelRow(t('menuBuilder.split.men'), sp.men), ...mRows);
    return rows;
  };

  // Every course that has selections is shown, in menu order; any item with an
  // unexpected category is still listed (never silently dropped).
  const COURSES: { cat: MenuCategory; label: string }[] = [
    { cat: 'appetizer', label: t('menuBuilder.pdf.appetizers') },
    { cat: 'starter', label: t('menuBuilder.pdf.starters') },
    { cat: 'main', label: t('menuBuilder.pdf.mainCourses') },
    { cat: 'dessert', label: t('menuBuilder.pdf.desserts') },
  ];
  const known = new Set<string>(COURSES.map((c) => c.cat));
  const groups: { label: string; rows: RowInput[] }[] = COURSES.map((c) => ({
    label: c.label,
    rows: data.split
      ? splitCourseRows(c.cat)
      : data.selectedItems.filter((i) => i.category === c.cat).map((i) => buildDishRow(i)),
  }));
  const other = data.selectedItems.filter((i) => !known.has(i.category));
  if (other.length) groups.push({ label: t('menuBuilder.pdf.menuSelection'), rows: other.map((i) => buildDishRow(i)) });
  const menuGroups = groups.filter((g) => g.rows.length > 0);

  const dishHead = [
    t('menuBuilder.pdf.tableHeaders.dish'),
    t('menuBuilder.pdf.tableHeaders.description'),
    t('menuBuilder.pdf.tableHeaders.pricePerGuest'),
    t('menuBuilder.pdf.tableHeaders.total'),
  ];

  if (menuGroups.length > 0) {
    const firstRows = Math.min(menuGroups[0].rows.length, 2);
    ensureSpace(4 + SECTION_H + COURSE_H + HEAD_EST + firstRows * ROW_EST);
    sectionTitle(t('menuBuilder.pdf.menuSelection'));
    menuGroups.forEach((g, gi) => {
      // Keep the course title together with (at least) its first two dishes.
      const movedToNewPage = ensureSpace(3 + COURSE_H + HEAD_EST + Math.min(g.rows.length, 2) * ROW_EST);
      if (gi > 0) y += 3;
      // Column headings once at the top of the menu, and again at the top of a page.
      const withHead = gi === 0 || movedToNewPage;
      courseTitle(g.label, withHead);
      runTable(baseTable(dishHead, g.rows, withHead));
    });
    y += 7;
  }

  // ============ ADDITIONAL SERVICES ============
  const extrasRows: string[][] = [];

  // Standard table service is always included with every package.
  extrasRows.push([
    t('menuBuilder.pdf.extras.standardService'),
    t('menuBuilder.pdf.extras.standardServiceDesc'),
    t('menuBuilder.pdf.included'),
    money(0),
  ]);

  if (data.coffeeLuxe) {
    extrasRows.push([
      t('menuBuilder.pdf.extras.coffeeLuxe'),
      t('menuBuilder.pdf.extras.coffeeLuxeDesc'),
      money(data.prices.coffeeLuxePerGuest),
      money(data.prices.coffeeLuxePerGuest * data.guestCount),
    ]);
  }

  if (data.cookiesLuxe) {
    extrasRows.push([
      t('menuBuilder.pdf.extras.cookiesLuxe'),
      t('menuBuilder.pdf.extras.cookiesLuxeDesc'),
      money(data.prices.cookiesLuxePerGuest),
      money(data.prices.cookiesLuxePerGuest * data.guestCount),
    ]);
  }

  // Optional per-guest table extras / soups.
  (data.tableExtras ?? []).forEach((id) => {
    const price = data.prices.tableExtras[id] ?? 0;
    extrasRows.push([
      t(`menuBuilder.extras.items.${id}`),
      t('menuBuilder.extras.tableExtrasLabel'),
      money(price),
      money(price * data.guestCount),
    ]);
  });

  // Cookie buffet (koekjesbuffet) — one-time flat fee.
  if (data.cookieBuffet) {
    extrasRows.push([
      t('menuBuilder.extras.cookieBuffetName'),
      t('menuBuilder.extras.extraServicesLabel'),
      `${money(data.prices.cookieBuffetFee)} (1×)`,
      money(data.prices.cookieBuffetFee),
    ]);
  }

  // Tea show (standard included; Jbala / Chleuh are one-time fees).
  {
    const teaShow = data.teaShow ?? 'standard';
    const fee = data.prices.teaShows[teaShow] ?? 0;
    extrasRows.push([
      t(`menuBuilder.extras.teaShows.${teaShow}`),
      t('menuBuilder.extras.teaShowLabel'),
      '–',
      fee === 0 ? t('menuBuilder.pdf.included') : money(fee),
    ]);
  }

  // Decoration — tables × per-table price ('included' = €0, 'onrequest' quoted by the office).
  const decorationRow = (id: NonNullable<DecorationSelection>, dc: DecorationCost | null | undefined, group?: string) => {
    let desc = t('menuBuilder.pdf.extras.decoration') + (group ? ` · ${group}` : '');
    let amount = t('menuBuilder.pdf.included');
    if (dc && typeof dc.perTable === 'number') {
      desc += '\n' + fillPriceText(t('menuBuilder.decoration.tablesLine'), lang, data.prices, {
        tables: dc.tables,
        price: money(dc.perTable),
      });
      amount = money(dc.fee);
    } else if (dc?.perTable === 'onrequest') {
      amount = t('menuBuilder.decoration.onRequestShort');
    }
    extrasRows.push([t(`menuBuilder.decoration.collections.${id}.name`), desc, '–', amount]);
  };
  if (data.decorationSplit) {
    const guestsWord = t('menuBuilder.guestCount.guests').toLowerCase();
    data.decorationSplit.forEach((g) => {
      if (g.id) decorationRow(g.id, g.cost, `${g.label} (${g.count} ${guestsWord})`);
    });
  } else if (data.decoration) {
    const dc = data.decorationCost;
    let desc = t('menuBuilder.pdf.extras.decoration');
    let amount = t('menuBuilder.pdf.included');
    if (dc && typeof dc.perTable === 'number') {
      desc += '\n' + fillPriceText(t('menuBuilder.decoration.tablesLine'), lang, data.prices, {
        tables: dc.tables,
        price: money(dc.perTable),
      });
      amount = money(dc.fee);
    } else if (dc?.perTable === 'onrequest') {
      amount = t('menuBuilder.decoration.onRequestShort');
    }
    extrasRows.push([
      t(`menuBuilder.decoration.collections.${data.decoration}.name`),
      desc,
      '–',
      amount,
    ]);
  }

  // Transport — venue-based; one-time, not multiplied.
  if (data.venueName) {
    const venueLabel = data.venueCity ? `${data.venueName}, ${data.venueCity}` : data.venueName;
    extrasRows.push([
      t('menuBuilder.pdf.extras.transport'),
      venueLabel,
      '–',
      data.transportOnRequest ? t('menuBuilder.pdf.onRequest') : money(data.transportFee ?? 0),
    ]);
  }

  ensureSpace(4 + SECTION_H + HEAD_EST + Math.min(extrasRows.length, 2) * ROW_EST);
  sectionTitle(t('menuBuilder.pdf.additionalServices'));
  if (extrasRows.length > 0) {
    runTable(
      baseTable(
        [
          t('menuBuilder.pdf.tableHeaders.service'),
          t('menuBuilder.pdf.tableHeaders.description'),
          t('menuBuilder.pdf.tableHeaders.pricePerGuest'),
          t('menuBuilder.pdf.tableHeaders.total'),
        ],
        extrasRows,
        true
      )
    );
    y += 8;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...C.muted);
    doc.text(t('menuBuilder.pdf.noServices'), M_X, y + 4);
    y += 12;
  }

  // ============ TOTAL ============
  const totalText = money(data.totalPrice);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  const disclaimerLines = doc.splitTextToSize(
    t('menuBuilder.pdf.priceDisclaimer'),
    CONTENT_W - 12
  ) as string[];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const notes = [
    t('menuBuilder.pdf.footerNote1'),
    fillPriceText(t('menuBuilder.pdf.footerNote2'), lang, data.prices),
  ].map((n) => doc.splitTextToSize(n, CONTENT_W - 6) as string[]);
  const notesH = notes.reduce((h, l) => h + l.length * 3.5 + 1.5, 0);

  const boxH = 19.5 + disclaimerLines.length * 3.3;
  ensureSpace(boxH + 8 + notesH);

  doc.setFillColor(...C.cream);
  doc.rect(M_X, y, CONTENT_W, boxH, 'F');
  doc.setDrawColor(...C.gold);
  doc.setLineWidth(0.6);
  doc.line(M_X, y, PAGE_W - M_X, y);
  doc.setLineWidth(0.25);
  doc.line(M_X, y + boxH, PAGE_W - M_X, y + boxH);
  diamond(doc, PAGE_W / 2, y, 1.4);

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...C.brown);
  doc.text(t('menuBuilder.pdf.estimatedTotal'), M_X + 6, y + 11);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  doc.setDrawColor(...C.goldSoft);
  doc.setLineWidth(0.2);
  doc.line(M_X + 6, y + 14.5, PAGE_W - M_X - 6, y + 14.5);
  doc.text(disclaimerLines, M_X + 6, y + 19, { lineHeightFactor: 1.3 });

  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...C.brown);
  doc.text(totalText, PAGE_W - M_X - 6, y + 11.3, { align: 'right' });

  y += boxH + 8;

  // ============ FOOTNOTES ============
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.muted);
  notes.forEach((lines) => {
    diamond(doc, M_X + 1.2, y - 1, 0.8);
    doc.text(lines, M_X + 5, y, { lineHeightFactor: 1.35 });
    y += lines.length * 3.5 + 1.5;
  });

  // ============ RUNNING HEADER + FOOTER (every page) ============
  const pageCount = doc.internal.pages.length - 1;
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFillColor(...C.gold);
      doc.rect(0, 0, PAGE_W, 1.6, 'F');
      const mh = 13;
      const mw = (mh * LOGO_MARK_JPEG.width) / LOGO_MARK_JPEG.height;
      doc.addImage(LOGO_MARK_JPEG.dataUrl, 'JPEG', M_X, 7, mw, mh, 'logo-mark', 'FAST');
      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...C.brown);
      doc.text('Lila Catering', M_X + mw + 3, 15.5);
      doc.setFont('times', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(...C.muted);
      doc.text(docTitle, PAGE_W - M_X, 15.5, { align: 'right' });
      doc.setDrawColor(...C.goldSoft);
      doc.setLineWidth(0.3);
      doc.line(M_X, 23, PAGE_W - M_X, 23);
    }

    const fy = PAGE_H - 13;
    doc.setDrawColor(...C.gold);
    doc.setLineWidth(0.3);
    doc.line(M_X, fy - 4.5, PAGE_W - M_X, fy - 4.5);

    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...C.brown);
    const brand = 'Lila Catering';
    doc.text(brand, M_X, fy);
    const brandW = doc.getTextWidth(brand);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text(
      `${CONTACT.email}   ·   ${CONTACT.phone}   ·   ${CONTACT.web}`,
      M_X + brandW + 5,
      fy
    );
    doc.text(`${p} / ${pageCount}`, PAGE_W - M_X, fy, { align: 'right' });
  }

  return doc;
};

export const downloadOffertePDF = (data: OfferteData, fileName?: string) => {
  const doc = generateOffertePDF(data);
  const name = fileName || `Lila_Catering_Offerte_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(name);
};
