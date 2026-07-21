export interface CreateProposalPayload {
  notes?: string;
  markupSettings?: Record<string, unknown>;
}

export type UpdateProposalPayload = Partial<CreateProposalPayload>;

export interface RoomDetail {
  net: number;
  sell: number;
  qty: number;
  nights: number;
  /**
   * Maximum quantity the supplier(s) can provide for this room type,
   * captured at add-to-offer time from the search response's
   * `supplierSplit[]` aggregation. Populated for hotels added AFTER
   * the manual-split feature ships (Neha's 2026-07-15 handover §4);
   * absent on older ProposalHotel rows — in that case the FE falls
   * back to no upper cap.
   */
  maxQty?: number;
  /**
   * Per-room-type supplier breakdown persisted by the BE from the
   * top-level `supplierSplit[]` we send at add-to-offer time
   * (Neha's Manual Room Split follow-up, 2026-07-15). The FE
   * `buildSupplierHint` reads this to render "HBA 4 · EANRP 2" style
   * hints under the QtyStepper. When the array is absent (legacy
   * proposals or hotels added before this contract existed), the
   * hint falls back to the hotel-level `supplierCode` + `maxQty`.
   *
   * `rooms` here is the count that supplier reported for this room
   * type — sum across the array equals `maxQty`.
   */
  supplierBreakdown?: Array<{ supplierCode: string; rooms: number }>;
  actualDescriptions?: string[];
}

export interface AddProposalHotelPayload {
  hotelCode: string;
  hotelName?: string;
  tid?: string;
  starRating?: number | null;
  rooms?: Record<string, RoomDetail>;
  currency: string;
  totalPrice: number;
  freeCancellation?: boolean;
  cancelDeadline?: string | null;
  supplierCode?: string;
  optionDetailsId?: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  addressCity?: string | null;
  addressCountry?: string | null;
  /** Deep-link into SETTHub for this hotel. Captured from the search-result
   *  payload at add-time so it can be re-used on the request summary page. */
  sethubDetailsUrl?: string | null;
  /**
   * Per-room-type supplier availability captured from the search response.
   * The BE groups this by `roomType` and writes `supplierBreakdown` +
   * `maxQty` inside each `rooms.<type>` object before persisting, then
   * strips the top-level field (Neha's Manual Room Split follow-up,
   * 2026-07-15). Pass the search response's `HotelResult.supplierSplit`
   * through verbatim — same shape, no transformation.
   *
   * Legacy path: callers that omit this get their `rooms` JSON saved
   * as-is with no enrichment; the FE hint then falls back to the
   * hotel-level supplierCode + maxQty.
   */
  supplierSplit?: Array<{ roomType: string; supplierCode: string; rooms: number }>;
}

export interface AdjustHotelPricingPayload {
  rooms?: Record<
    string,
    { net?: number; sell?: number; qty?: number; nights?: number; maxQty?: number }
  >;
  totalPrice?: number;
  currency?: string;
}

export interface AddProposalServicePayload {
  serviceName: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  buyPrice?: number;
  sellPrice?: number;
  quantity?: number;
  days?: number;
  notes?: string;
  includedInTotal?: boolean;
}

export interface SendProposalPayload {
  sendToEmails?: string[];
  /** ISO 639-1 language code for the PDF + email body. 'en' / 'de'. The
   *  backend honors this on the SEND endpoint per the multi-language PDF
   *  API (May 2026 handover). Omit to default to EN. */
  language?: string;
}

export interface ApproveProposalPayload {
  agentEmail?: string;
  adminNotes?: string;
  /** ISO 639-1 language code for the generated PDF. Backend already
   *  accepts this; surfaced here so call sites can pass it through. */
  language?: string;
}

export interface DeclineProposalPayload {
  rejectionReason: string;
}
