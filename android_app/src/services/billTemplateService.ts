import { useEffect, useState } from "react";
import { Alert, Share } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import { db } from "@/services/firebase";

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
  logoSize: "sm" | "md" | "lg";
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
  taxMode: "inclusive" | "exclusive";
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
  fontStyle: "sans" | "modern" | "serif" | "mono";
  fontSize: "small" | "medium" | "large";
  invoiceLayout: "classic" | "modern" | "compact";
  headerLayout: "split" | "centered" | "banner";
  footerLayout: "centered" | "split" | "minimal";
  additionalNotes: string;
  termsAndConditions: string;
  sections: BillTemplateSections;
}

export const DEFAULT_BILL_TEMPLATE: BillTemplate = {
  templateVersion: 1,
  updatedBy: "Super Admin",
  updatedAtIso: "",
  companyName: "URBAN HELPER'S",
  legalEntity: "SHI AND SHI PRIVATE LIMITED",
  logoUrl: "",
  logoSize: "md",
  companyAddress:
    "17, VELNAGAR FIRST CROSS,\nNEAR DSK KALYANA MANDABAM, SOLAMPALLAM GODOWN BS,\nSalem, TAMIL NADU, 636302",
  contactPhone: "+91 7639196202",
  contactEmail: "Urbangroupsalem@gmail.com",
  website: "WWW.URBANHELPERS.IN",
  invoiceTitle: "TAX INVOICE / QUOTATION",
  recipientTag: "ORIGINAL FOR RECIPIENT",
  invoiceNumberFormat: "INV-UH-{ID}",
  billHeaderText: "Verified On-Demand Home Services & Quality Care",
  billFooterText:
    "Thank you for choosing Urban Helpers • Page 1 / 1 • Digitally verified document.",
  taxLabel: "GST",
  taxRate: 18,
  taxMode: "inclusive",
  gstNumber: "33AAECU1234F1Z5",
  panNumber: "ABTCS0325F",
  hsnSacCode: "998721",
  platformFee: 29,
  defaultServiceName: "Home Service Package",
  defaultServiceDescription: "Professional execution by verified partner",
  defaultQuantity: 1,
  defaultUnitLabel: "JOBS",
  defaultUnitPrice: 570,
  defaultDiscount: 0,
  defaultPaymentStatus: "PAID ONLINE",
  defaultPaymentMethod: "UPI / Online",
  bankName: "Federal Bank",
  bankAccount: "26670200000800",
  bankIfsc: "FDRL0001462",
  bankBranch: "THENI",
  signatoryName: "Authorized Signatory",
  primaryColor: "#059669",
  secondaryColor: "#0f172a",
  fontStyle: "sans",
  fontSize: "medium",
  invoiceLayout: "classic",
  headerLayout: "split",
  footerLayout: "centered",
  additionalNotes:
    "Thank you for choosing URBAN HELPER'S\nFor discount discussion or support call 76391-96202",
  termsAndConditions: [
    "Cleaning agents & materials / genuine replacement spares appropriate for service.",
    "Work including: Dusting, Mopping, Windows Cleaning, Doors Cleaning, Switch board & Appliance diagnostic checks.",
    "Please ensure one person monitors our work from start to end.",
    "Please do not force technicians to rearrange household items without prior agreement.",
    "Digital Before & After proof photos verified on-site for customer satisfaction guarantee.",
  ].join("\n"),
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

const BILL_TEMPLATE_CACHE_KEY = "@urban_helpers_global_bill_template_v1";

export function mergeBillTemplate(raw?: Partial<BillTemplate> | null): BillTemplate {
  if (!raw || typeof raw !== "object") {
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

export async function fetchActiveBillTemplate(): Promise<BillTemplate> {
  try {
    const snap = await getDoc(doc(db, "bill_templates", "default"));
    if (snap.exists()) {
      const merged = mergeBillTemplate(snap.data() as Partial<BillTemplate>);
      AsyncStorage.setItem(BILL_TEMPLATE_CACHE_KEY, JSON.stringify(merged)).catch(() => {});
      return merged;
    }
  } catch (err) {
    console.warn("[billTemplateService] Fetch template fallback to cache/default:", err);
  }
  try {
    const cached = await AsyncStorage.getItem(BILL_TEMPLATE_CACHE_KEY);
    if (cached) return mergeBillTemplate(JSON.parse(cached));
  } catch (_) {}
  return mergeBillTemplate(null);
}

/** Subscribes in real time to Admin's global active bill template (`bill_templates/default`). */
export function subscribeToActiveBillTemplate(
  onChange: (tpl: BillTemplate, fromServer?: boolean) => void
): () => void {
  let active = true;
  AsyncStorage.getItem(BILL_TEMPLATE_CACHE_KEY)
    .then((raw) => {
      if (active && raw) {
        onChange(mergeBillTemplate(JSON.parse(raw)), false);
      }
    })
    .catch(() => {});

  const unsub = onSnapshot(
    doc(db, "bill_templates", "default"),
    (snap) => {
      if (!active) return;
      if (snap.exists()) {
        const merged = mergeBillTemplate(snap.data() as Partial<BillTemplate>);
        AsyncStorage.setItem(BILL_TEMPLATE_CACHE_KEY, JSON.stringify(merged)).catch(() => {});
        onChange(merged, true);
      } else {
        onChange(mergeBillTemplate(null), true);
      }
    },
    (err) => {
      console.warn("[billTemplateService] Live subscription warning:", err);
      if (active) {
        fetchActiveBillTemplate().then((fb) => {
          if (active) onChange(fb, true);
        });
      }
    }
  );

  return () => {
    active = false;
    unsub();
  };
}

/** React hook returning the active global template plus `loaded` flag once Firestore responds. */
export function useActiveBillTemplateState(): { template: BillTemplate; loaded: boolean } {
  const [state, setState] = useState<{ template: BillTemplate; loaded: boolean }>({
    template: mergeBillTemplate(null),
    loaded: false,
  });

  useEffect(() => {
    return subscribeToActiveBillTemplate((tpl, fromServer) => {
      setState((prev) => ({
        template: tpl,
        loaded: Boolean(prev.loaded || fromServer),
      }));
    });
  }, []);

  return state;
}

/** React hook returning the latest active global bill template (synced live with Firestore). */
export function useActiveBillTemplate(): BillTemplate {
  return useActiveBillTemplateState().template;
}

/**
 * Resolves which template governs a booking:
 * - Already issued bookings keep their frozen `invoiceTemplateSnapshot`
 * - Upcoming bookings automatically inherit the active global default template
 */
export function resolveEffectiveBookingTemplate(
  booking: any,
  activeGlobalTemplate: BillTemplate
): { template: BillTemplate; isFrozen: boolean } {
  if (booking?.invoiceTemplateSnapshot && typeof booking.invoiceTemplateSnapshot === "object") {
    return {
      template: mergeBillTemplate(booking.invoiceTemplateSnapshot),
      isFrozen: true,
    };
  }
  return {
    template: activeGlobalTemplate,
    isFrozen: false,
  };
}

export async function freezeInvoiceOnBooking(
  booking: any,
  template: BillTemplate,
  resolvedBill: ResolvedCustomerBill,
  calc: ReturnType<typeof computeCustomerBillTotals>
): Promise<void> {
  const bookingId = booking?.id;
  if (!bookingId || bookingId === "UH-SAMPLE" || String(bookingId).startsWith("UH-DEMO") || String(bookingId).startsWith("AP4")) {
    return;
  }
  if (booking?.invoiceTemplateSnapshot && booking?.invoiceDataSnapshot) {
    return;
  }
  try {
    const templateSnap = mergeBillTemplate(template);
    const dataSnap = booking?.invoiceDataSnapshot || {
      bookingId: resolvedBill.bookingId,
      invoiceNumber: resolvedBill.invoiceNumber,
      invoiceDate: resolvedBill.invoiceDate,
      customerName: resolvedBill.customerName,
      customerOrg: resolvedBill.customerOrg || "",
      customerPhone: resolvedBill.customerPhone || "",
      customerAddress: resolvedBill.customerAddress || "",
      vendorName: resolvedBill.vendorName || "",
      vendorCategory: resolvedBill.vendorCategory || "",
      serviceName: resolvedBill.serviceName,
      serviceDescription: resolvedBill.serviceDescription || "",
      quantity: calc.qty,
      unitLabel: resolvedBill.unitLabel,
      unitPrice: calc.unitPrice,
      platformFee: calc.platformFee,
      discount: calc.discount,
      taxRate: calc.taxRate,
      taxMode: templateSnap.taxMode,
      taxLabel: templateSnap.taxLabel,
      subtotal: calc.subtotal,
      taxAmount: calc.taxAmount,
      grandTotal: calc.grandTotal,
      paymentStatus: resolvedBill.paymentStatus,
      paymentMethod: resolvedBill.paymentMethod,
      additionalNotes: resolvedBill.additionalNotes || "",
      termsAndConditions: resolvedBill.termsAndConditions || "",
      templateVersion: Number(templateSnap.templateVersion) || 1,
      generatedAtIso: new Date().toISOString(),
    };
    const updatePayload: Record<string, any> = {
      invoiceNumber: booking?.invoiceNumber || resolvedBill.invoiceNumber,
      invoiceTemplateVersion: Number(templateSnap.templateVersion) || 1,
      invoiceDataSnapshot: dataSnap,
    };
    if (!booking?.invoiceTemplateSnapshot) {
      updatePayload.invoiceTemplateSnapshot = templateSnap;
      updatePayload.invoiceGeneratedAt = serverTimestamp();
    }
    await updateDoc(doc(db, "bookings", bookingId), updatePayload);
  } catch (err) {
    console.warn("[billTemplateService] Could not freeze invoice snapshot:", err);
  }
}

export async function freezeTemplateOnCompletedBooking(
  bookingId: string,
  template: BillTemplate,
  invoiceNumber: string
): Promise<void> {
  if (!bookingId || bookingId === "UH-SAMPLE" || bookingId.startsWith("UH-DEMO")) return;
  try {
    await updateDoc(doc(db, "bookings", bookingId), {
      invoiceTemplateSnapshot: mergeBillTemplate(template),
      invoiceTemplateVersion: Number(template.templateVersion) || 1,
      invoiceNumber,
      invoiceGeneratedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("[billTemplateService] Could not freeze template snapshot:", err);
  }
}

export function formatInvoiceNumber(
  bookingId: string,
  category: string | undefined,
  tpl: BillTemplate
): string {
  const fmt = tpl.invoiceNumberFormat || "INV-UH-{ID}";
  const now = new Date();
  const shortId = (bookingId || "99999").slice(-8).toUpperCase();
  const catCode =
    (category || "SRV").replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase() || "SRV";
  return fmt
    .replace(/\{ID\}/g, shortId)
    .replace(/\{YYYY\}/g, String(now.getFullYear()))
    .replace(/\{MM\}/g, String(now.getMonth() + 1).padStart(2, "0"))
    .replace(/\{CAT\}/g, catCode);
}

export function numberToWordsINR(amount: number): string {
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  const numToWords = (n: number): string => {
    if (n === 0) return "";
    if (n < 20) return ones[n] + " ";
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? "-" + ones[n % 10] : "") + " ";
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred " + (n % 100 !== 0 ? numToWords(n % 100) : "");
    if (n < 100000) return numToWords(Math.floor(n / 1000)) + "Thousand " + (n % 1000 !== 0 ? numToWords(n % 1000) : "");
    if (n < 10000000) return numToWords(Math.floor(n / 100000)) + "Lakh " + (n % 100000 !== 0 ? numToWords(n % 100000) : "");
    return numToWords(Math.floor(n / 10000000)) + "Crore " + (n % 10000000 !== 0 ? numToWords(n % 10000000) : "");
  };

  const whole = Math.max(0, Math.floor(amount));
  if (whole === 0) return "INR Zero Rupees Only.";
  const words = numToWords(whole).replace(/\s+/g, " ").trim();
  return `INR ${words} Rupees Only.`;
}

export interface ResolvedCustomerBill {
  bookingId: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerOrg: string;
  customerPhone: string;
  customerAddress: string;
  vendorName: string;
  vendorCategory: string;
  serviceName: string;
  serviceDescription: string;
  quantity: number;
  unitLabel: string;
  unitPrice: number;
  platformFee: number;
  discount: number;
  taxRate: number;
  paymentStatus: string;
  paymentMethod: string;
  additionalNotes: string;
  termsAndConditions: string;
  beforePhoto: string | null;
  afterPhoto: string | null;
}

export function resolveCustomerBillData(
  booking: any,
  tpl: BillTemplate,
  fallback: {
    customerName: string;
    customerPhone: string;
    formattedDate: string;
    beforePhoto?: string | null;
    afterPhoto?: string | null;
  }
): ResolvedCustomerBill {
  const ov = booking?.invoiceOverride || {};
  const snap =
    booking?.invoiceDataSnapshot && typeof booking.invoiceDataSnapshot === "object"
      ? booking.invoiceDataSnapshot
      : {};
  const src = { ...snap, ...ov };

  const qty = Math.max(1, Number(src.quantity) || 1);
  const pFee =
    typeof src.platformFee === "number"
      ? src.platformFee
      : Number(tpl.platformFee ?? 29);
  const disc =
    typeof src.discount === "number"
      ? src.discount
      : Number(booking?.discountAmount || 0);
  const rawTotal = Number(booking?.price) || 599;
  const hasCustomPrice = typeof src.unitPrice === "number" && !isNaN(src.unitPrice);
  const unitPrice = hasCustomPrice
    ? src.unitPrice
    : Math.max(0, rawTotal - pFee + disc);

  return {
    bookingId: booking?.id || src.bookingId || "BOOKING",
    invoiceNumber:
      src.invoiceNumber ||
      booking?.invoiceNumber ||
      formatInvoiceNumber(booking?.id || "99999", booking?.serviceCategory, tpl),
    invoiceDate: src.invoiceDate || fallback.formattedDate,
    customerName: src.customerName || booking?.customerName || fallback.customerName || "Valued Customer",
    customerOrg: src.customerOrg != null ? src.customerOrg : (booking?.customerOrg || booking?.organization || ""),
    customerPhone: src.customerPhone || booking?.customerPhone || booking?.phone || fallback.customerPhone || "",
    customerAddress:
      src.customerAddress || booking?.address || "Customer Address on File",
    vendorName: src.vendorName || booking?.vendorName || "Assigned Service Partner",
    vendorCategory: src.vendorCategory || booking?.serviceCategory || "Home Service",
    serviceName:
      src.serviceName ||
      booking?.subServiceName ||
      booking?.serviceCategory ||
      tpl.defaultServiceName,
    serviceDescription:
      src.serviceDescription != null
        ? src.serviceDescription
        : tpl.defaultServiceDescription || "Professional execution by verified partner",
    quantity: qty,
    unitLabel: src.unitLabel || tpl.defaultUnitLabel || "JOBS",
    unitPrice,
    platformFee: pFee,
    discount: disc,
    taxRate: typeof src.taxRate === "number" ? src.taxRate : Number(tpl.taxRate ?? 18),
    paymentStatus:
      src.paymentStatus || booking?.paymentStatus || tpl.defaultPaymentStatus || "PAID ONLINE",
    paymentMethod:
      src.paymentMethod || booking?.paymentMethod || tpl.defaultPaymentMethod || "UPI / Online",
    additionalNotes:
      src.additionalNotes != null ? src.additionalNotes : tpl.additionalNotes,
    termsAndConditions:
      src.termsAndConditions != null ? src.termsAndConditions : tpl.termsAndConditions,
    beforePhoto: fallback.beforePhoto || booking?.beforePhoto || null,
    afterPhoto: fallback.afterPhoto || booking?.afterPhoto || null,
  };
}

export function computeCustomerBillTotals(
  billData: ResolvedCustomerBill,
  tpl: BillTemplate
) {
  const sec = tpl.sections || DEFAULT_BILL_TEMPLATE.sections;
  const qty = Math.max(1, Number(billData.quantity) || 1);
  const unitPrice = Math.max(0, Number(billData.unitPrice) || 0);
  const platformFee = sec.showPlatformFee ? Math.max(0, Number(billData.platformFee) || 0) : 0;
  const discount = sec.showDiscountRow ? Math.max(0, Number(billData.discount) || 0) : 0;
  const taxRate = sec.showTaxDetails ? Math.max(0, Math.min(100, Number(billData.taxRate) || 0)) : 0;

  const lineTotal = qty * unitPrice;
  const subtotal = lineTotal + platformFee;
  const netBeforeTaxRule = Math.max(0, subtotal - discount);

  let serviceTaxableBase = lineTotal;
  let taxAmount = 0;
  let grandTotal = netBeforeTaxRule;

  if (tpl.taxMode === "exclusive") {
    const taxableBase = Math.max(0, lineTotal - discount);
    taxAmount = Math.round((taxableBase * taxRate) / 100);
    serviceTaxableBase = lineTotal;
    grandTotal = Math.max(0, taxableBase + platformFee + taxAmount);
  } else {
    taxAmount = taxRate > 0 ? Math.round((lineTotal * taxRate) / (100 + taxRate)) : 0;
    serviceTaxableBase = Math.max(0, lineTotal - taxAmount);
    grandTotal = netBeforeTaxRule;
  }

  return {
    qty,
    unitPrice,
    lineTotal,
    serviceTaxableBase,
    platformFee,
    discount,
    taxRate,
    taxAmount,
    subtotal,
    grandTotal,
  };
}

const HOSTING_BASE_URL = "https://urban-helpers-admin.web.app";

export function resolveBillLogoUrl(logoUrl?: string | null): string {
  const raw = String(logoUrl || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:image/")) {
    return raw;
  }
  return `${HOSTING_BASE_URL}/${raw.replace(/^\/+/, "")}`;
}

function escapeHtml(str: unknown): string {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildCustomerInvoiceHtml(
  billData: ResolvedCustomerBill,
  tpl: BillTemplate
): string {
  const sec = tpl.sections || DEFAULT_BILL_TEMPLATE.sections;
  const calc = computeCustomerBillTotals(billData, tpl);
  const primary = /^#[0-9A-Fa-f]{6}$/.test(tpl.primaryColor || "") ? tpl.primaryColor : "#059669";
  const secondary = /^#[0-9A-Fa-f]{6}$/.test(tpl.secondaryColor || "") ? tpl.secondaryColor : "#0f172a";

  const fontMap: Record<string, string> = {
    sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    modern: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', Times, serif",
    mono: "'Courier New', Courier, monospace",
  };
  const fontFamily = fontMap[tpl.fontStyle] || fontMap.sans;
  const baseSize = tpl.fontSize === "small" ? "10.5px" : tpl.fontSize === "large" ? "12.5px" : "11.5px";
  const logoPx = tpl.logoSize === "sm" ? 36 : tpl.logoSize === "lg" ? 64 : 48;
  const isModern = tpl.invoiceLayout === "modern";
  const isCompact = tpl.invoiceLayout === "compact";
  const padBody = isCompact ? "20px 24px" : "28px 32px";

  const resolvedLogoUrl = resolveBillLogoUrl(tpl.logoUrl);
  const canRenderLogo = Boolean(sec.showLogo && resolvedLogoUrl);

  const logoHtml = canRenderLogo
    ? `<img src="${escapeHtml(resolvedLogoUrl)}" style="width:${logoPx}px; height:${logoPx}px; object-fit:contain; border-radius:${isModern ? "10px" : "6px"}; border:1px solid #e2e8f0; background:#fff; padding:2px;" />`
    : "";

  const addrHtml = escapeHtml(tpl.companyAddress || "").replace(/\n/g, "<br/>");
  const notesLines = String(billData.additionalNotes || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const termsLines = String(billData.termsAndConditions || "").split("\n").map((l) => l.trim()).filter(Boolean);

  const isBanner = tpl.headerLayout === "banner";
  const isCentered = tpl.headerLayout === "centered";
  const headerStyle = isBanner
    ? `background:${primary}; color:#ffffff; padding:16px 20px; border-radius:${isModern ? "12px" : "6px"}; margin-bottom:14px;`
    : `border-bottom:2px solid ${primary}; padding-bottom:14px; margin-bottom:14px;`;

  const headerHtml = isCentered
    ? `<div style="text-align:center; ${headerStyle}">
        ${logoHtml ? `<div style="margin-bottom:8px;">${logoHtml}</div>` : ""}
        <h1 style="margin:0; font-size:21px; font-weight:900; color:${isBanner ? "#fff" : secondary};">${escapeHtml(tpl.companyName)}</h1>
        ${tpl.legalEntity ? `<div style="font-size:10px; font-weight:800; color:${isBanner ? "rgba(255,255,255,0.9)" : primary}; margin-top:2px;">${escapeHtml(tpl.legalEntity)}</div>` : ""}
        ${sec.showBillHeader && tpl.billHeaderText ? `<div style="font-size:10.5px; color:${isBanner ? "rgba(255,255,255,0.85)" : "#64748b"}; margin-top:3px;">${escapeHtml(tpl.billHeaderText)}</div>` : ""}
        <div style="font-size:10.5px; color:${isBanner ? "rgba(255,255,255,0.9)" : "#475569"}; margin-top:6px;">${addrHtml}</div>
        <div style="font-size:10.5px; margin-top:4px; color:${isBanner ? "#fff" : "#334155"};">
          ${tpl.contactPhone ? `Mobile: <strong>${escapeHtml(tpl.contactPhone)}</strong>` : ""}
          ${tpl.contactPhone && tpl.contactEmail ? " &nbsp;•&nbsp; " : ""}
          ${tpl.contactEmail ? `Email: <strong>${escapeHtml(tpl.contactEmail)}</strong>` : ""}
          ${tpl.website ? ` &nbsp;•&nbsp; ${escapeHtml(tpl.website)}` : ""}
        </div>
        ${sec.showTaxDetails ? `<div style="margin-top:6px; font-size:10px; font-weight:700; color:${isBanner ? "#fff" : "#475569"};">${tpl.gstNumber ? `GSTIN: ${escapeHtml(tpl.gstNumber)}` : ""}${tpl.gstNumber && tpl.panNumber ? " • " : ""}${tpl.panNumber ? `PAN: ${escapeHtml(tpl.panNumber)}` : ""}${tpl.hsnSacCode ? ` • HSN/SAC: ${escapeHtml(tpl.hsnSacCode)}` : ""}</div>` : ""}
        ${sec.showPaymentBadge ? `<div style="margin-top:8px;"><span style="display:inline-block; background:${isBanner ? "rgba(255,255,255,0.2)" : "#ecfdf5"}; color:${isBanner ? "#fff" : primary}; border:1px solid ${isBanner ? "rgba(255,255,255,0.4)" : primary}; padding:3px 10px; border-radius:20px; font-size:10px; font-weight:800;">✓ ${escapeHtml(billData.paymentStatus)} (${escapeHtml(billData.paymentMethod)})</span></div>` : ""}
      </div>`
    : `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:16px; ${headerStyle}">
        <div style="display:flex; gap:12px; align-items:flex-start; flex:1;">
          ${logoHtml}
          <div>
            <h1 style="margin:0; font-size:20px; font-weight:900; color:${isBanner ? "#fff" : secondary};">${escapeHtml(tpl.companyName)}</h1>
            ${sec.showBillHeader && tpl.billHeaderText ? `<div style="font-size:10.5px; color:${isBanner ? "rgba(255,255,255,0.88)" : primary}; font-weight:700; margin-top:2px;">${escapeHtml(tpl.billHeaderText)}</div>` : ""}
            ${sec.showTaxDetails && (tpl.gstNumber || tpl.panNumber) ? `<div style="font-size:9.5px; font-weight:700; color:${isBanner ? "rgba(255,255,255,0.85)" : "#475569"}; margin-top:4px;">${tpl.gstNumber ? `GSTIN: ${escapeHtml(tpl.gstNumber)}` : ""}${tpl.gstNumber && tpl.panNumber ? " &nbsp;•&nbsp; " : ""}${tpl.panNumber ? `PAN: ${escapeHtml(tpl.panNumber)}` : ""}${tpl.hsnSacCode ? ` &nbsp;•&nbsp; HSN: ${escapeHtml(tpl.hsnSacCode)}` : ""}</div>` : ""}
            <div style="font-size:10.5px; color:${isBanner ? "rgba(255,255,255,0.9)" : "#475569"}; margin-top:4px; line-height:1.4;">${addrHtml}</div>
            <div style="font-size:10.5px; color:${isBanner ? "#fff" : "#334155"}; margin-top:4px;">
              ${tpl.contactPhone ? `Mobile: <strong>${escapeHtml(tpl.contactPhone)}</strong>` : ""}
              ${tpl.contactPhone && tpl.contactEmail ? " &nbsp;•&nbsp; " : ""}
              ${tpl.contactEmail ? `Email: <strong>${escapeHtml(tpl.contactEmail)}</strong>` : ""}
            </div>
            ${tpl.website ? `<div style="font-size:10px; font-weight:700; color:${isBanner ? "rgba(255,255,255,0.85)" : primary}; margin-top:2px;">Website: ${escapeHtml(tpl.website)}</div>` : ""}
          </div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          ${tpl.legalEntity ? `<div style="display:inline-block; background:${isBanner ? "rgba(255,255,255,0.18)" : "#f1f5f9"}; color:${isBanner ? "#fff" : secondary}; border:1px solid ${isBanner ? "rgba(255,255,255,0.35)" : "#cbd5e1"}; padding:4px 10px; border-radius:6px; font-size:10px; font-weight:800;">${escapeHtml(tpl.legalEntity)}</div><br/>` : ""}
          ${sec.showPaymentBadge ? `<div style="display:inline-block; margin-top:6px; background:${isBanner ? "#ffffff" : "#ecfdf5"}; color:${primary}; border:1px solid ${primary}; padding:3px 10px; border-radius:20px; font-size:10px; font-weight:800;">✓ ${escapeHtml(billData.paymentStatus)}</div><div style="font-size:9.5px; color:${isBanner ? "rgba(255,255,255,0.85)" : "#64748b"}; margin-top:3px; font-weight:600;">via ${escapeHtml(billData.paymentMethod)}</div>` : ""}
        </div>
      </div>`;

  const footerHtml = !sec.showFooter
    ? ""
    : tpl.footerLayout === "minimal"
    ? `<div style="border-top:1px solid #cbd5e1; padding-top:8px; margin-top:14px; display:flex; justify-content:space-between; font-size:9.5px; color:#64748b;">
        <span>${escapeHtml(tpl.companyName)} • ${escapeHtml(tpl.billFooterText)}</span>
        <span>${escapeHtml(billData.invoiceNumber)}</span>
      </div>`
    : tpl.footerLayout === "split"
    ? `<div style="border-top:1px solid #cbd5e1; padding-top:10px; margin-top:14px; display:flex; justify-content:space-between; gap:16px; font-size:9.5px; color:#64748b; line-height:1.45;">
        <div>
          <strong style="color:${secondary};">${escapeHtml(tpl.companyName)}</strong> ${tpl.legalEntity ? `(${escapeHtml(tpl.legalEntity)})` : ""}<br/>
          ${sec.showTaxDetails && tpl.gstNumber ? `GSTIN: ${escapeHtml(tpl.gstNumber)} • ` : ""}${tpl.contactPhone ? `Ph: ${escapeHtml(tpl.contactPhone)}` : ""}
        </div>
        <div style="text-align:right;">
          ${escapeHtml(tpl.billFooterText)}<br/>
          <span>${escapeHtml(tpl.website || "")}</span>
        </div>
      </div>`
    : `<div style="border-top:1px solid #cbd5e1; padding-top:10px; margin-top:14px; text-align:center; font-size:10px; color:#64748b; line-height:1.45;">
        <strong style="color:${secondary};">${escapeHtml(tpl.companyName)}</strong>${tpl.legalEntity ? ` (${escapeHtml(tpl.legalEntity)})` : ""}
        ${sec.showTaxDetails && (tpl.panNumber || tpl.gstNumber || tpl.hsnSacCode) ? ` • ${tpl.panNumber ? "PAN: " + escapeHtml(tpl.panNumber) : ""}${tpl.gstNumber ? " • GSTIN: " + escapeHtml(tpl.gstNumber) : ""}${tpl.hsnSacCode ? " • HSN/SAC: " + escapeHtml(tpl.hsnSacCode) : ""}` : ""}<br/>
        ${tpl.contactPhone ? `Mobile: ${escapeHtml(tpl.contactPhone)}` : ""}${tpl.contactEmail ? ` • Email: ${escapeHtml(tpl.contactEmail)}` : ""}${tpl.website ? ` • ${escapeHtml(tpl.website)}` : ""}
        ${tpl.billFooterText ? `<div style="margin-top:4px; font-size:9.5px; color:#94a3b8;">${escapeHtml(tpl.billFooterText)}</div>` : ""}
      </div>`;

  let rowIdx = 1;
  const rows: string[] = [
    `<tr>
      <td>${rowIdx++}</td>
      <td>
        <strong>${escapeHtml(billData.serviceName)}</strong><br/>
        <span style="font-size:0.9em; color:#64748b;">${escapeHtml(billData.serviceDescription)}</span>
      </td>
      <td style="text-align:right;">₹${calc.unitPrice.toFixed(2)}</td>
      <td style="text-align:center;">${calc.qty} ${escapeHtml(billData.unitLabel)}</td>
      <td style="text-align:right; font-weight:700;">₹${calc.lineTotal.toFixed(2)}</td>
    </tr>`,
  ];

  if (sec.showPlatformFee && calc.platformFee > 0) {
    rows.push(`<tr>
      <td>${rowIdx++}</td>
      <td>Platform &amp; Safety Convenience Fee</td>
      <td style="text-align:right;">₹${calc.platformFee.toFixed(2)}</td>
      <td style="text-align:center;">1</td>
      <td style="text-align:right;">₹${calc.platformFee.toFixed(2)}</td>
    </tr>`);
  }

  if (sec.showTaxDetails && calc.taxRate > 0) {
    rows.push(`<tr>
      <td>${rowIdx++}</td>
      <td>Applicable Taxes (${escapeHtml(tpl.taxLabel || "GST")} ${calc.taxRate}% ${tpl.taxMode === "exclusive" ? "Extra" : "Incl."})</td>
      <td style="text-align:right;">₹${calc.taxAmount.toFixed(2)}</td>
      <td style="text-align:center;">1</td>
      <td style="text-align:right;">₹${calc.taxAmount.toFixed(2)}</td>
    </tr>`);
  }

  if (sec.showDiscountRow && calc.discount > 0) {
    rows.push(`<tr style="color:${primary};">
      <td>${rowIdx++}</td>
      <td><strong>Discount Applied</strong></td>
      <td style="text-align:right;">-₹${calc.discount.toFixed(2)}</td>
      <td style="text-align:center;">1</td>
      <td style="text-align:right; font-weight:700;">-₹${calc.discount.toFixed(2)}</td>
    </tr>`);
  }

  const cardStyle = isModern
    ? `flex:1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:11px 13px; border-top:3px solid ${primary};`
    : `flex:1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:10px 12px;`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(tpl.companyName)} - ${escapeHtml(billData.invoiceNumber)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body {
    font-family: ${fontFamily};
    margin: 0;
    padding: ${padBody};
    color: ${secondary};
    background: #ffffff;
    font-size: ${baseSize};
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .top-bar { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; }
  .doc-title { font-size:12px; font-weight:800; letter-spacing:2px; color:${primary}; text-transform:uppercase; }
  .rec-tag { font-size:9.5px; font-weight:700; letter-spacing:1.2px; color:#64748b; text-transform:uppercase; }
  .meta-bar {
    display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;
    background:${isModern ? "#f0fdf4" : "#f1f5f9"};
    border:1px solid ${isModern ? primary + "40" : "#cbd5e1"};
    border-radius:${isModern ? "10px" : "6px"};
    padding:8px 12px; margin-bottom:12px; font-size:10.8px;
  }
  .grid-2 { display:flex; gap:12px; margin-bottom:14px; }
  .c-title { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#64748b; margin-bottom:4px; }
  table.items { width:100%; border-collapse:collapse; margin-bottom:12px; }
  table.items th { background:${isModern ? primary : secondary}; color:#ffffff; padding:8px 10px; font-size:10.5px; font-weight:700; text-align:left; }
  table.items td { padding:${isCompact ? "6px 8px" : "9px 10px"}; border-bottom:1px solid #e2e8f0; vertical-align:top; }
  .totals-box { border:1.5px solid ${primary}; background:${isModern ? "#f8fafc" : "#ffffff"}; border-radius:${isModern ? "10px" : "6px"}; padding:10px 14px; margin-bottom:14px; }
  .totals-grid { display:flex; justify-content:space-between; align-items:flex-end; gap:16px; flex-wrap:wrap; }
  .grand-amt { font-size:17px; font-weight:900; color:${primary}; }
  .stamp-circle { width:72px; height:72px; border:2px dashed ${primary}; border-radius:50%; margin:6px auto 0; display:flex; flex-direction:column; align-items:center; justify-content:center; transform:rotate(-6deg); }
</style>
</head>
<body>
  <div class="top-bar">
    <div class="doc-title">${escapeHtml(tpl.invoiceTitle || "TAX INVOICE")}</div>
    ${tpl.recipientTag ? `<div class="rec-tag">${escapeHtml(tpl.recipientTag)}</div>` : "<div></div>"}
  </div>

  ${headerHtml}

  <div class="meta-bar">
    <div><strong>Invoice #:</strong> ${escapeHtml(billData.invoiceNumber)}</div>
    <div><strong>Invoice Date:</strong> ${escapeHtml(billData.invoiceDate)}</div>
    <div><strong>Payment:</strong> ${escapeHtml(billData.paymentStatus)} (${escapeHtml(billData.paymentMethod)})</div>
  </div>

  <div class="grid-2">
    <div style="${cardStyle}">
      <div class="c-title">Billed To (Customer)</div>
      <div style="font-size:12.5px; font-weight:800; color:${secondary};">${escapeHtml(billData.customerName)}</div>
      ${sec.showCustomerOrg && billData.customerOrg ? `<div style="font-weight:700; color:${primary}; margin-top:2px;">${escapeHtml(billData.customerOrg)}</div>` : ""}
      <div style="margin-top:2px;"><strong>Ph:</strong> ${escapeHtml(billData.customerPhone)}</div>
      <div style="color:#475569; margin-top:2px;">${escapeHtml(billData.customerAddress)}</div>
    </div>
    ${sec.showVendorDetails ? `
    <div style="${cardStyle}">
      <div class="c-title">Service Partner &amp; Execution</div>
      <div style="font-size:12.5px; font-weight:800; color:${secondary};">${escapeHtml(billData.vendorName)}</div>
      <div style="margin-top:2px;"><strong>Category:</strong> ${escapeHtml(billData.vendorCategory)}</div>
      <div style="color:${primary}; font-weight:700; margin-top:2px;">✓ Verified &amp; Background Checked</div>
      <div style="margin-top:2px;"><strong>Service Date:</strong> ${escapeHtml(billData.invoiceDate)}</div>
    </div>` : ""}
  </div>

  <table class="items">
    <thead>
      <tr>
        <th style="width:6%;">#</th>
        <th style="width:48%;">Item / Service Description</th>
        <th style="width:16%; text-align:right;">Rate</th>
        <th style="width:12%; text-align:center;">Qty</th>
        <th style="width:18%; text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${rows.join("")}
    </tbody>
  </table>

  <div class="totals-box">
    <div class="totals-grid">
      <div style="font-size:10.5px; color:#475569; line-height:1.55;">
        <div><strong>Subtotal:</strong> ₹${calc.subtotal.toFixed(2)}</div>
        ${sec.showDiscountRow && calc.discount > 0 ? `<div style="color:${primary};"><strong>Discount:</strong> -₹${calc.discount.toFixed(2)}</div>` : ""}
        ${sec.showTaxDetails ? `<div><strong>${escapeHtml(tpl.taxLabel || "GST")} (${calc.taxRate}%):</strong> ₹${calc.taxAmount.toFixed(2)}</div>` : ""}
      </div>
      <div style="text-align:right;">
        <div style="font-size:10px; font-weight:700; color:#64748b; text-transform:uppercase;">Grand Total</div>
        <div class="grand-amt">₹${calc.grandTotal.toFixed(2)}</div>
      </div>
    </div>
    ${sec.showAmountInWords ? `<div style="margin-top:7px; padding-top:6px; border-top:1px dashed #cbd5e1; font-size:10.5px;"><strong>Amount in words:</strong> ${escapeHtml(numberToWordsINR(calc.grandTotal))}</div>` : ""}
  </div>

  ${sec.showBankDetails || sec.showSignatureStamp ? `
  <div style="display:flex; justify-content:space-between; gap:16px; margin-bottom:12px; align-items:flex-end;">
    ${sec.showBankDetails ? `
    <div style="flex:1; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:9px 12px; font-size:10.3px;">
      <div class="c-title">Bank &amp; Settlement Details</div>
      <div><strong>Bank:</strong> ${escapeHtml(tpl.bankName)} &nbsp;|&nbsp; <strong>Branch:</strong> ${escapeHtml(tpl.bankBranch)}</div>
      <div><strong>Account #:</strong> ${escapeHtml(tpl.bankAccount)} &nbsp;|&nbsp; <strong>IFSC:</strong> ${escapeHtml(tpl.bankIfsc)}</div>
      ${tpl.legalEntity ? `<div><strong>Entity:</strong> ${escapeHtml(tpl.legalEntity)}</div>` : ""}
    </div>` : "<div></div>"}
    ${sec.showSignatureStamp ? `
    <div style="width:170px; text-align:center; flex-shrink:0;">
      <div style="font-size:10px; font-weight:800; color:${secondary};">For ${escapeHtml(tpl.companyName)}</div>
      <div class="stamp-circle">
        <div style="font-size:7px; font-weight:900; color:${primary};">VERIFIED</div>
        <div style="font-family:cursive; font-size:12px; color:${secondary};">Authorized</div>
        <div style="font-size:6px; font-weight:700; color:#64748b;">DIGITAL STAMP</div>
      </div>
      <div style="font-size:10px; font-weight:700; color:#475569; margin-top:4px;">${escapeHtml(tpl.signatoryName || "Authorized Signatory")}</div>
    </div>` : ""}
  </div>` : ""}

  ${sec.showNotes && notesLines.length > 0 ? `
  <div style="background:#f1f5f9; border-left:3px solid ${primary}; padding:8px 11px; border-radius:4px; margin-bottom:10px; font-size:10.5px;">
    <div style="font-weight:800; color:${secondary}; margin-bottom:2px;">Notes:</div>
    ${notesLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
  </div>` : ""}

  ${sec.showTerms && termsLines.length > 0 ? `
  <div style="border:1px solid #e2e8f0; border-radius:6px; padding:9px 12px; margin-bottom:10px; font-size:10px; color:#475569;">
    <div style="font-weight:800; color:${secondary}; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">Terms &amp; Conditions</div>
    ${termsLines.map((l) => `<div>• ${escapeHtml(l)}</div>`).join("")}
  </div>` : ""}

  ${sec.showProofPhotos && (billData.beforePhoto || billData.afterPhoto) ? `
  <div style="border-top:1px solid #e2e8f0; padding-top:10px; margin-bottom:10px;">
    <div class="c-title">Verified Service Proof Photos</div>
    <div style="display:flex; gap:10px;">
      ${billData.beforePhoto ? `<div style="flex:1; text-align:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:6px;"><div style="font-size:9px; font-weight:800; color:#475569; margin-bottom:4px;">BEFORE SERVICE</div><img src="${escapeHtml(billData.beforePhoto)}" style="width:100%; max-height:110px; object-fit:cover; border-radius:4px;" /></div>` : ""}
      ${billData.afterPhoto ? `<div style="flex:1; text-align:center; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:6px; padding:6px;"><div style="font-size:9px; font-weight:800; color:#15803d; margin-bottom:4px;">AFTER SERVICE</div><img src="${escapeHtml(billData.afterPhoto)}" style="width:100%; max-height:110px; object-fit:cover; border-radius:4px;" /></div>` : ""}
    </div>
  </div>` : ""}

  ${footerHtml}
</body>
</html>`;
}

/** Always fetches latest Firestore template before issuing/freezing unfrozen bills so default state never leaks in. */
async function ensureFreshEffectiveTemplateAndData(
  booking: any,
  passedTemplate: BillTemplate,
  passedBillData: ResolvedCustomerBill,
  passedCalc: ReturnType<typeof computeCustomerBillTotals>
) {
  if (booking?.invoiceTemplateSnapshot && typeof booking.invoiceTemplateSnapshot === "object") {
    return {
      effectiveTpl: mergeBillTemplate(booking.invoiceTemplateSnapshot),
      effectiveData: passedBillData,
      effectiveCalc: passedCalc,
    };
  }
  const freshGlobal = await fetchActiveBillTemplate();
  const effectiveTpl = freshGlobal || passedTemplate;
  const effectiveData = resolveCustomerBillData(booking, effectiveTpl, {
    customerName: passedBillData.customerName,
    customerPhone: passedBillData.customerPhone,
    formattedDate: passedBillData.invoiceDate,
    beforePhoto: passedBillData.beforePhoto,
    afterPhoto: passedBillData.afterPhoto,
  });
  const effectiveCalc = computeCustomerBillTotals(effectiveData, effectiveTpl);
  return { effectiveTpl, effectiveData, effectiveCalc };
}

/** Shared helper across Customer screens to generate A4 PDF, freeze snapshot if needed, and download/share. */
export async function generateAndShareInvoicePdf(params: {
  booking: any;
  template: BillTemplate;
  billData: ResolvedCustomerBill;
  calc: ReturnType<typeof computeCustomerBillTotals>;
  freezeIfNeeded?: boolean;
}): Promise<string | null> {
  const { booking, template, billData, calc, freezeIfNeeded = true } = params;
  const { effectiveTpl, effectiveData, effectiveCalc } = await ensureFreshEffectiveTemplateAndData(
    booking,
    template,
    billData,
    calc
  );
  if (freezeIfNeeded && booking?.id) {
    await freezeInvoiceOnBooking(booking, effectiveTpl, effectiveData, effectiveCalc);
  }
  const html = buildCustomerInvoiceHtml(effectiveData, effectiveTpl);
  const { uri } = await Print.printToFileAsync({ html });
  const safeInv = (effectiveData.invoiceNumber || booking?.id || "receipt").replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `UrbanHelpers_${safeInv}.pdf`;
  const targetPath = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}${filename}` : uri;
  if (targetPath !== uri) {
    try {
      await FileSystem.moveAsync({ from: uri, to: targetPath });
    } catch (_) {
      // Fallback to temp uri if move fails
    }
  }
  const finalUri = FileSystem.documentDirectory ? targetPath : uri;
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(finalUri, {
      mimeType: "application/pdf",
      dialogTitle: `Invoice ${effectiveData.invoiceNumber}`,
    });
  } else {
    Alert.alert("Invoice PDF Saved", `Saved to ${finalUri}`);
  }
  return finalUri;
}

/** Shared helper across Customer screens to open native system Print / Save-as-PDF sheet using active template. */
export async function printCustomerInvoiceDocument(params: {
  booking: any;
  template: BillTemplate;
  billData: ResolvedCustomerBill;
  calc: ReturnType<typeof computeCustomerBillTotals>;
  freezeIfNeeded?: boolean;
}): Promise<void> {
  const { booking, template, billData, calc, freezeIfNeeded = true } = params;
  const { effectiveTpl, effectiveData, effectiveCalc } = await ensureFreshEffectiveTemplateAndData(
    booking,
    template,
    billData,
    calc
  );
  if (freezeIfNeeded && booking?.id) {
    await freezeInvoiceOnBooking(booking, effectiveTpl, effectiveData, effectiveCalc);
  }
  const html = buildCustomerInvoiceHtml(effectiveData, effectiveTpl);
  await Print.printAsync({ html });
}

/** Shared text invoice summary fallback for quick text sharing. */
export async function shareInvoiceTextReceipt(
  billData: ResolvedCustomerBill,
  calc: ReturnType<typeof computeCustomerBillTotals>,
  tpl: BillTemplate
): Promise<void> {
  const lines = [
    `${tpl.companyName} — ${tpl.invoiceTitle || "INVOICE"}`,
    `Invoice #: ${billData.invoiceNumber}`,
    `Date: ${billData.invoiceDate}`,
    `Service: ${billData.serviceName} (${calc.qty} ${billData.unitLabel})`,
    `Customer: ${billData.customerName}`,
    `Partner: ${billData.vendorName}`,
    `Subtotal: ₹${calc.subtotal.toFixed(2)}`,
    ...(calc.discount > 0 ? [`Discount: -₹${calc.discount.toFixed(2)}`] : []),
    ...(tpl.sections.showTaxDetails ? [`${tpl.taxLabel || "GST"} (${calc.taxRate}%): ₹${calc.taxAmount.toFixed(2)}`] : []),
    `Grand Total: ₹${calc.grandTotal.toFixed(2)} (${billData.paymentStatus})`,
    ...(tpl.contactPhone ? [`Support: ${tpl.contactPhone}`] : []),
  ];
  await Share.share({
    title: `${tpl.companyName} Invoice ${billData.invoiceNumber}`,
    message: lines.join("\n"),
  });
}
