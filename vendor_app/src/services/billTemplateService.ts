import { useEffect, useState } from 'react';
import { Alert, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, onSnapshot } from 'firebase/firestore';
import * as FileSystem from 'expo-file-system';
import { db } from './firebase';

export interface BillTemplateSections {
  showLogo: boolean;
  showBillHeader: boolean;
  showTaxDetails: boolean;
  showPaymentBadge: boolean;
  showCustomerOrg: boolean;
  showVendorDetails: boolean;
  showPlatformFee: boolean;
  showDiscountRow: boolean;
  showAmountInWords: boolean;
  showBankDetails: boolean;
  showSignatureStamp: boolean;
  showProofPhotos: boolean;
  showNotes: boolean;
  showTerms: boolean;
  showFooter: boolean;
}

export interface BillTemplate {
  templateVersion?: number;
  updatedBy?: string;
  updatedAtIso?: string;
  companyName: string;
  legalEntity: string;
  logoUrl: string;
  logoSize: 'sm' | 'md' | 'lg';
  companyAddress: string;
  contactPhone: string;
  contactEmail: string;
  website: string;
  invoiceTitle: string;
  recipientTag: string;
  invoiceNumberFormat: string;
  billHeaderText: string;
  billFooterText: string;
  taxLabel: string;
  taxRate: number;
  taxMode: 'inclusive' | 'exclusive';
  gstNumber: string;
  panNumber: string;
  hsnSacCode: string;
  platformFee: number;
  defaultServiceName: string;
  defaultServiceDescription: string;
  defaultQuantity: number;
  defaultUnitLabel: string;
  defaultUnitPrice: number;
  defaultDiscount: number;
  defaultPaymentStatus: string;
  defaultPaymentMethod: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  bankBranch: string;
  signatoryName: string;
  primaryColor: string;
  secondaryColor: string;
  fontStyle: 'sans' | 'modern' | 'serif' | 'mono';
  fontSize: 'small' | 'medium' | 'large';
  invoiceLayout: 'classic' | 'modern' | 'compact';
  headerLayout: 'split' | 'centered' | 'banner';
  footerLayout: 'centered' | 'split' | 'minimal';
  additionalNotes: string;
  termsAndConditions: string;
  sections: BillTemplateSections;
}

export const DEFAULT_BILL_TEMPLATE: BillTemplate = {
  templateVersion: 1,
  updatedBy: 'Super Admin',
  updatedAtIso: '',
  companyName: "URBAN HELPER'S",
  legalEntity: 'SHI AND SHI PRIVATE LIMITED',
  logoUrl: '',
  logoSize: 'md',
  companyAddress:
    '17, VELNAGAR FIRST CROSS,\nNEAR DSK KALYANA MANDABAM, SOLAMPALLAM GODOWN BS,\nSalem, TAMIL NADU, 636302',
  contactPhone: '+91 7639196202',
  contactEmail: 'Urbangroupsalem@gmail.com',
  website: 'WWW.URBANHELPERS.IN',
  invoiceTitle: 'TAX INVOICE / QUOTATION',
  recipientTag: 'ORIGINAL FOR RECIPIENT',
  invoiceNumberFormat: 'INV-UH-{ID}',
  billHeaderText: 'Verified On-Demand Home Services & Quality Care',
  billFooterText:
    'Thank you for choosing Urban Helpers • Page 1 / 1 • Digitally verified document.',
  taxLabel: 'GST',
  taxRate: 18,
  taxMode: 'inclusive',
  gstNumber: '33AAECU1234F1Z5',
  panNumber: 'ABTCS0325F',
  hsnSacCode: '998721',
  platformFee: 29,
  defaultServiceName: 'Home Service Package',
  defaultServiceDescription: 'Professional execution by verified partner',
  defaultQuantity: 1,
  defaultUnitLabel: 'JOBS',
  defaultUnitPrice: 570,
  defaultDiscount: 0,
  defaultPaymentStatus: 'PAID ONLINE',
  defaultPaymentMethod: 'UPI / Online',
  bankName: 'Federal Bank',
  bankAccount: '26670200000800',
  bankIfsc: 'FDRL0001462',
  bankBranch: 'THENI',
  signatoryName: 'Authorized Signatory',
  primaryColor: '#059669',
  secondaryColor: '#0f172a',
  fontStyle: 'sans',
  fontSize: 'medium',
  invoiceLayout: 'classic',
  headerLayout: 'split',
  footerLayout: 'centered',
  additionalNotes:
    "Thank you for choosing URBAN HELPER'S\nFor discount discussion or support call 76391-96202",
  termsAndConditions: [
    'Cleaning agents & materials / genuine replacement spares appropriate for service.',
    'Work including: Dusting, Mopping, Windows Cleaning, Doors Cleaning, Switch board & Appliance diagnostic checks.',
    'Please ensure one person monitors our work from start to end.',
    'Please do not force technicians to rearrange household items without prior agreement.',
    'Digital Before & After proof photos verified on-site for customer satisfaction guarantee.',
  ].join('\n'),
  sections: {
    showLogo: true,
    showBillHeader: true,
    showTaxDetails: true,
    showPaymentBadge: true,
    showCustomerOrg: true,
    showVendorDetails: true,
    showPlatformFee: true,
    showDiscountRow: true,
    showAmountInWords: true,
    showBankDetails: true,
    showSignatureStamp: true,
    showProofPhotos: true,
    showNotes: true,
    showTerms: true,
    showFooter: true,
  },
};

const CACHE_KEY = '@urban_captain_global_bill_template_v1';

export function mergeBillTemplate(raw?: Partial<BillTemplate> | null): BillTemplate {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_BILL_TEMPLATE,
      sections: { ...DEFAULT_BILL_TEMPLATE.sections },
    };
  }
  return {
    ...DEFAULT_BILL_TEMPLATE,
    ...raw,
    sections: {
      ...DEFAULT_BILL_TEMPLATE.sections,
      ...(raw.sections || {}),
    },
  };
}

export function useActiveBillTemplate(): BillTemplate {
  const [template, setTemplate] = useState<BillTemplate>(() => mergeBillTemplate(null));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(CACHE_KEY)
      .then((raw) => {
        if (active && raw) setTemplate(mergeBillTemplate(JSON.parse(raw)));
      })
      .catch(() => {});

    if (!db) return () => { active = false; };
    const unsub = onSnapshot(
      doc(db, 'bill_templates', 'default'),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          const merged = mergeBillTemplate(snap.data() as Partial<BillTemplate>);
          AsyncStorage.setItem(CACHE_KEY, JSON.stringify(merged)).catch(() => {});
          setTemplate(merged);
        }
      },
      (err) => {
        console.warn('[vendor billTemplateService] Snapshot warning:', err);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  return template;
}

export function resolveEffectiveBookingTemplate(
  booking: any,
  activeGlobalTemplate: BillTemplate
): { template: BillTemplate; isFrozen: boolean } {
  if (booking?.invoiceTemplateSnapshot && typeof booking.invoiceTemplateSnapshot === 'object') {
    return {
      template: mergeBillTemplate(booking.invoiceTemplateSnapshot),
      isFrozen: true,
    };
  }
  return { template: activeGlobalTemplate, isFrozen: false };
}

export function formatInvoiceNumber(
  bookingId: string,
  category: string | undefined,
  tpl: BillTemplate
): string {
  const fmt = tpl.invoiceNumberFormat || 'INV-UH-{ID}';
  const now = new Date();
  const shortId = (bookingId || '99999').slice(-8).toUpperCase();
  const catCode =
    (category || 'SRV').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'SRV';
  return fmt
    .replace(/\{ID\}/g, shortId)
    .replace(/\{YYYY\}/g, String(now.getFullYear()))
    .replace(/\{MM\}/g, String(now.getMonth() + 1).padStart(2, '0'))
    .replace(/\{CAT\}/g, catCode);
}

export function resolveVendorBookingBillData(booking: any, tpl: BillTemplate, vendorName?: string) {
  const ov = booking?.invoiceOverride || {};
  const snap =
    booking?.invoiceDataSnapshot && typeof booking.invoiceDataSnapshot === 'object'
      ? booking.invoiceDataSnapshot
      : {};
  const src = { ...snap, ...ov };

  const id = booking?.bookingId || booking?.jobId || booking?.id || '99999';
  const cat = booking?.serviceType || booking?.serviceCategory || 'Home Service';
  const qty = Math.max(1, Number(src.quantity) || 1);
  const pFee = typeof src.platformFee === 'number' ? src.platformFee : Number(tpl.platformFee ?? 29);
  const disc = typeof src.discount === 'number' ? src.discount : Number(booking?.discountAmount || 0);
  const rawTotal = Number(booking?.price) || (booking?.vendorEarnings ? Math.round(booking.vendorEarnings / 0.8) : 599);
  const hasCustomPrice = typeof src.unitPrice === 'number' && !isNaN(src.unitPrice);
  const unitPrice = hasCustomPrice ? src.unitPrice : Math.max(0, rawTotal - pFee + disc);
  const taxRate = typeof src.taxRate === 'number' ? src.taxRate : Number(tpl.taxRate ?? 18);

  return {
    bookingId: id,
    invoiceNumber: src.invoiceNumber || booking?.invoiceNumber || formatInvoiceNumber(id, cat, tpl),
    invoiceDate:
      src.invoiceDate ||
      [booking?.date, booking?.time].filter(Boolean).join(' • ') ||
      new Date().toLocaleDateString('en-IN'),
    customerName: src.customerName || booking?.customerName || 'Customer',
    customerPhone: src.customerPhone || booking?.customerPhone || '',
    customerAddress: src.customerAddress || booking?.address || 'Customer Address',
    vendorName: src.vendorName || vendorName || booking?.vendorName || 'Urban Captain Partner',
    vendorCategory: src.vendorCategory || cat,
    serviceName: src.serviceName || booking?.serviceName || booking?.subServiceName || cat,
    serviceDescription:
      src.serviceDescription != null
        ? src.serviceDescription
        : tpl.defaultServiceDescription || 'Professional execution by verified partner',
    quantity: qty,
    unitLabel: src.unitLabel || tpl.defaultUnitLabel || 'JOBS',
    unitPrice,
    platformFee: pFee,
    discount: disc,
    taxRate,
    paymentStatus: src.paymentStatus || booking?.paymentStatus || tpl.defaultPaymentStatus || 'PAID ONLINE',
    paymentMethod: src.paymentMethod || booking?.paymentMethod || tpl.defaultPaymentMethod || 'UPI / Online',
    additionalNotes: src.additionalNotes != null ? src.additionalNotes : tpl.additionalNotes,
    termsAndConditions: src.termsAndConditions != null ? src.termsAndConditions : tpl.termsAndConditions,
  };
}

export function computeVendorBillTotals(billData: ReturnType<typeof resolveVendorBookingBillData>, tpl: BillTemplate) {
  const sec = tpl.sections || DEFAULT_BILL_TEMPLATE.sections;
  const qty = Math.max(1, Number(billData.quantity) || 1);
  const unitPrice = Math.max(0, Number(billData.unitPrice) || 0);
  const platformFee = sec.showPlatformFee ? Math.max(0, Number(billData.platformFee) || 0) : 0;
  const discount = sec.showDiscountRow ? Math.max(0, Number(billData.discount) || 0) : 0;
  const taxRate = sec.showTaxDetails ? Math.max(0, Math.min(100, Number(billData.taxRate) || 0)) : 0;

  const lineTotal = qty * unitPrice;
  const subtotal = lineTotal + platformFee;
  const netBeforeTaxRule = Math.max(0, subtotal - discount);

  let taxAmount = 0;
  let grandTotal = netBeforeTaxRule;
  if (tpl.taxMode === 'exclusive') {
    const taxableBase = Math.max(0, lineTotal - discount);
    taxAmount = Math.round((taxableBase * taxRate) / 100);
    grandTotal = Math.max(0, taxableBase + platformFee + taxAmount);
  } else {
    taxAmount = taxRate > 0 ? Math.round((lineTotal * taxRate) / (100 + taxRate)) : 0;
    grandTotal = netBeforeTaxRule;
  }

  return { qty, unitPrice, lineTotal, platformFee, discount, taxRate, taxAmount, subtotal, grandTotal };
}

export async function shareVendorInvoiceReceipt(
  billData: ReturnType<typeof resolveVendorBookingBillData>,
  calc: ReturnType<typeof computeVendorBillTotals>,
  tpl: BillTemplate
) {
  const lines = [
    `${tpl.companyName} — ${tpl.invoiceTitle}`,
    `Invoice #: ${billData.invoiceNumber}`,
    `Date: ${billData.invoiceDate}`,
    `Service: ${billData.serviceName} (${calc.qty} ${billData.unitLabel})`,
    `Customer: ${billData.customerName}`,
    `Partner: ${billData.vendorName}`,
    `Subtotal: ₹${calc.subtotal.toFixed(2)}`,
    ...(calc.discount > 0 ? [`Discount: -₹${calc.discount.toFixed(2)}`] : []),
    ...(tpl.sections.showTaxDetails ? [`${tpl.taxLabel} (${calc.taxRate}%): ₹${calc.taxAmount.toFixed(2)}`] : []),
    `Grand Total: ₹${calc.grandTotal.toFixed(2)} (${billData.paymentStatus})`,
    ...(tpl.billFooterText ? [tpl.billFooterText] : []),
  ];
  await Share.share({
    title: `${tpl.companyName} Invoice ${billData.invoiceNumber}`,
    message: lines.join('\n'),
  });
}

export function buildVendorInvoiceHtml(
  billData: ReturnType<typeof resolveVendorBookingBillData>,
  tpl: BillTemplate
): string {
  const sec = tpl.sections || DEFAULT_BILL_TEMPLATE.sections;
  const calc = computeVendorBillTotals(billData, tpl);
  const esc = (s: any) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const primary = /^#[0-9A-Fa-f]{6}$/.test(tpl.primaryColor || '') ? tpl.primaryColor : '#059669';
  const secondary = /^#[0-9A-Fa-f]{6}$/.test(tpl.secondaryColor || '') ? tpl.secondaryColor : '#0f172a';
  const fontMap: Record<string, string> = {
    sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    modern: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', Times, serif",
    mono: "'Courier New', Courier, monospace",
  };
  const fontFamily = fontMap[tpl.fontStyle] || fontMap.sans;
  const baseSize = tpl.fontSize === 'small' ? '10.5px' : tpl.fontSize === 'large' ? '12.5px' : '11.5px';
  const logoPx = tpl.logoSize === 'sm' ? 36 : tpl.logoSize === 'lg' ? 64 : 48;
  const isModern = tpl.invoiceLayout === 'modern';
  const isCompact = tpl.invoiceLayout === 'compact';
  const padBody = isCompact ? '20px 24px' : '28px 32px';
  const resolvedLogoUrl = tpl.logoUrl
    ? tpl.logoUrl.startsWith('http://') || tpl.logoUrl.startsWith('https://') || tpl.logoUrl.startsWith('data:image/')
      ? tpl.logoUrl
      : `https://urban-helpers-admin.web.app/${tpl.logoUrl.replace(/^\/+/, '')}`
    : '';
  const canRenderLogo = Boolean(sec.showLogo && resolvedLogoUrl);
  const logoHtml = canRenderLogo
    ? `<img src="${esc(resolvedLogoUrl)}" style="width:${logoPx}px; height:${logoPx}px; object-fit:contain; border-radius:${isModern ? '10px' : '6px'}; border:1px solid #e2e8f0; background:#fff; padding:2px;" />`
    : '';
  const addrHtml = esc(tpl.companyAddress || '').replace(/\n/g, '<br/>');
  const notesLines = String(billData.additionalNotes || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const termsLines = String(billData.termsAndConditions || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const isBanner = tpl.headerLayout === 'banner';
  const isCentered = tpl.headerLayout === 'centered';
  const headerStyle = isBanner
    ? `background:${primary}; color:#ffffff; padding:16px 20px; border-radius:${isModern ? '12px' : '6px'}; margin-bottom:14px;`
    : `border-bottom:2px solid ${primary}; padding-bottom:14px; margin-bottom:14px;`;

  const headerHtml = isCentered
    ? `<div style="text-align:center; ${headerStyle}">
        ${logoHtml ? `<div style="margin-bottom:8px;">${logoHtml}</div>` : ''}
        <h1 style="margin:0; font-size:21px; font-weight:900; color:${isBanner ? '#fff' : secondary};">${esc(tpl.companyName)}</h1>
        ${tpl.legalEntity ? `<div style="font-size:10px; font-weight:800; color:${isBanner ? 'rgba(255,255,255,0.9)' : primary}; margin-top:2px;">${esc(tpl.legalEntity)}</div>` : ''}
        ${sec.showBillHeader && tpl.billHeaderText ? `<div style="font-size:10.5px; color:${isBanner ? 'rgba(255,255,255,0.85)' : '#64748b'}; margin-top:3px;">${esc(tpl.billHeaderText)}</div>` : ''}
        <div style="font-size:10.5px; color:${isBanner ? 'rgba(255,255,255,0.9)' : '#475569'}; margin-top:6px;">${addrHtml}</div>
        <div style="font-size:10.5px; margin-top:4px; color:${isBanner ? '#fff' : '#334155'};">${esc(tpl.contactPhone)} • ${esc(tpl.contactEmail)}</div>
      </div>`
    : `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; ${headerStyle}">
        <div style="display:flex; gap:12px; align-items:flex-start; flex:1;">
          ${logoHtml}
          <div>
            <h1 style="margin:0; font-size:20px; font-weight:900; color:${isBanner ? '#fff' : secondary};">${esc(tpl.companyName)}</h1>
            ${sec.showBillHeader && tpl.billHeaderText ? `<div style="font-size:10.5px; color:${isBanner ? 'rgba(255,255,255,0.88)' : primary}; font-weight:700; margin-top:2px;">${esc(tpl.billHeaderText)}</div>` : ''}
            ${sec.showTaxDetails && (tpl.gstNumber || tpl.panNumber) ? `<div style="font-size:9.5px; font-weight:700; color:${isBanner ? 'rgba(255,255,255,0.85)' : '#475569'}; margin-top:4px;">${tpl.gstNumber ? `GSTIN: ${esc(tpl.gstNumber)}` : ''}${tpl.gstNumber && tpl.panNumber ? ' • ' : ''}${tpl.panNumber ? `PAN: ${esc(tpl.panNumber)}` : ''}</div>` : ''}
            <div style="font-size:10.5px; color:${isBanner ? 'rgba(255,255,255,0.9)' : '#475569'}; margin-top:4px;">${addrHtml}</div>
            <div style="font-size:10.5px; color:${isBanner ? '#fff' : '#334155'}; margin-top:4px;">${esc(tpl.contactPhone)} • ${esc(tpl.contactEmail)}</div>
          </div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          ${tpl.legalEntity ? `<div style="display:inline-block; background:${isBanner ? 'rgba(255,255,255,0.18)' : '#f1f5f9'}; color:${isBanner ? '#fff' : secondary}; padding:4px 10px; border-radius:6px; font-size:10px; font-weight:800;">${esc(tpl.legalEntity)}</div><br/>` : ''}
          ${sec.showPaymentBadge ? `<div style="display:inline-block; margin-top:6px; background:${isBanner ? '#ffffff' : '#ecfdf5'}; color:${primary}; border:1px solid ${primary}; padding:3px 10px; border-radius:20px; font-size:10px; font-weight:800;">✓ ${esc(billData.paymentStatus)}</div>` : ''}
        </div>
      </div>`;

  let rowIdx = 1;
  const rows: string[] = [
    `<tr><td>${rowIdx++}</td><td><strong>${esc(billData.serviceName)}</strong><br/><span style="font-size:0.9em;color:#64748b;">${esc(billData.serviceDescription)}</span></td><td style="text-align:right;">₹${calc.unitPrice.toFixed(2)}</td><td style="text-align:center;">${calc.qty} ${esc(billData.unitLabel)}</td><td style="text-align:right;font-weight:700;">₹${calc.lineTotal.toFixed(2)}</td></tr>`,
  ];
  if (sec.showPlatformFee && calc.platformFee > 0) {
    rows.push(`<tr><td>${rowIdx++}</td><td>Platform &amp; Safety Convenience Fee</td><td style="text-align:right;">₹${calc.platformFee.toFixed(2)}</td><td style="text-align:center;">1</td><td style="text-align:right;">₹${calc.platformFee.toFixed(2)}</td></tr>`);
  }
  if (sec.showTaxDetails && calc.taxRate > 0) {
    rows.push(`<tr><td>${rowIdx++}</td><td>Applicable Taxes (${esc(tpl.taxLabel || 'GST')} ${calc.taxRate}% ${tpl.taxMode === 'exclusive' ? 'Extra' : 'Incl.'})</td><td style="text-align:right;">₹${calc.taxAmount.toFixed(2)}</td><td style="text-align:center;">1</td><td style="text-align:right;">₹${calc.taxAmount.toFixed(2)}</td></tr>`);
  }
  if (sec.showDiscountRow && calc.discount > 0) {
    rows.push(`<tr style="color:${primary};"><td>${rowIdx++}</td><td><strong>Discount Applied</strong></td><td style="text-align:right;">-₹${calc.discount.toFixed(2)}</td><td style="text-align:center;">1</td><td style="text-align:right;font-weight:700;">-₹${calc.discount.toFixed(2)}</td></tr>`);
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(tpl.companyName)} - ${esc(billData.invoiceNumber)}</title><style>@page{size:A4;margin:10mm;}*{box-sizing:border-box;}body{font-family:${fontFamily};margin:0;padding:${padBody};color:${secondary};background:#fff;font-size:${baseSize};line-height:1.45;}table.items{width:100%;border-collapse:collapse;margin-bottom:12px;}table.items th{background:${isModern ? primary : secondary};color:#fff;padding:8px 10px;text-align:left;font-size:10.5px;}table.items td{padding:${isCompact ? '6px 8px' : '9px 10px'};border-bottom:1px solid #e2e8f0;}</style></head><body><div style="display:flex;justify-content:space-between;margin-bottom:8px;"><div style="font-size:12px;font-weight:800;letter-spacing:2px;color:${primary};text-transform:uppercase;">${esc(tpl.invoiceTitle)}</div><div style="font-size:9.5px;color:#64748b;font-weight:700;">${esc(tpl.recipientTag)}</div></div>${headerHtml}<div style="display:flex;justify-content:space-between;background:${isModern ? '#f0fdf4' : '#f1f5f9'};border:1px solid #cbd5e1;border-radius:8px;padding:8px 12px;margin-bottom:12px;font-size:10.8px;"><div><strong>Invoice #:</strong> ${esc(billData.invoiceNumber)}</div><div><strong>Date:</strong> ${esc(billData.invoiceDate)}</div><div><strong>Payment:</strong> ${esc(billData.paymentStatus)} (${esc(billData.paymentMethod)})</div></div><div style="display:flex;gap:12px;margin-bottom:14px;"><div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px;"><div style="font-size:10px;font-weight:800;color:#64748b;margin-bottom:4px;">BILLED TO</div><strong>${esc(billData.customerName)}</strong><div style="color:#475569;margin-top:2px;">${esc(billData.customerAddress)}</div></div>${sec.showVendorDetails ? `<div style="flex:1;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px;"><div style="font-size:10px;font-weight:800;color:#64748b;margin-bottom:4px;">SERVICE PARTNER</div><strong>${esc(billData.vendorName)}</strong><div>${esc(billData.vendorCategory)}</div></div>` : ''}</div><table class="items"><thead><tr><th>#</th><th>Service</th><th style="text-align:right;">Rate</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Amount</th></tr></thead><tbody>${rows.join('')}</tbody></table><div style="border:1.5px solid ${primary};border-radius:8px;padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;"><div><div><strong>Subtotal:</strong> ₹${calc.subtotal.toFixed(2)}</div>${sec.showTaxDetails ? `<div><strong>${esc(tpl.taxLabel)} (${calc.taxRate}%):</strong> ₹${calc.taxAmount.toFixed(2)}</div>` : ''}</div><div style="text-align:right;"><div style="font-size:10px;color:#64748b;font-weight:700;">GRAND TOTAL</div><div style="font-size:17px;font-weight:900;color:${primary};">₹${calc.grandTotal.toFixed(2)}</div></div></div>${sec.showNotes && notesLines.length ? `<div style="background:#f1f5f9;border-left:3px solid ${primary};padding:8px;margin-bottom:8px;">${notesLines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>` : ''}${sec.showTerms && termsLines.length ? `<div style="border:1px solid #e2e8f0;padding:8px;border-radius:6px;font-size:10px;color:#475569;margin-bottom:8px;">${termsLines.map((l) => `<div>• ${esc(l)}</div>`).join('')}</div>` : ''}${sec.showFooter ? `<div style="border-top:1px solid #cbd5e1;padding-top:8px;text-align:center;font-size:10px;color:#64748b;">${esc(tpl.billFooterText)}</div>` : ''}</body></html>`;
}

export async function saveVendorInvoiceHtmlFile(
  billData: ReturnType<typeof resolveVendorBookingBillData>,
  calc: ReturnType<typeof computeVendorBillTotals>,
  tpl: BillTemplate
) {
  const html = buildVendorInvoiceHtml(billData, tpl);
  const safeInv = (billData.invoiceNumber || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (FileSystem.documentDirectory) {
    const uri = `${FileSystem.documentDirectory}UrbanHelpers_${safeInv}.html`;
    await FileSystem.writeAsStringAsync(uri, html);
    Alert.alert('Invoice Saved', `Invoice ${billData.invoiceNumber} saved to:\n${uri}`);
  } else {
    await shareVendorInvoiceReceipt(billData, calc, tpl);
  }
}
