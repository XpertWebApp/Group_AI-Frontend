export enum BookingRequestStatus {
  PENDING = 'pending',
  DRAFT = 'draft',
  PROCESSING = 'processing',
  AI_GENERATED = 'ai_generated',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NEEDS_MANUAL_HANDLING = 'needs_manual_handling',
}

export enum ProposalStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  APPROVED = 'approved',
  DECLINED = 'declined',
}

export interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

export interface Attachment {
  id: string;
  fileKey: string;
  originalName: string;
  mimeType: string;
  size: number;
  url?: string;
  createdAt: string;
}

export interface RoomsConfig {
  single?: number;
  double?: number;
  twin?: number;
  triple?: number;
  quadruple?: number;
  suites?: number;
  standardDoubleBeds?: number;
  twinBeds?: number;
  extraRoomsNote?: string | null;
}

export interface BookingRequest {
  id: string;
  referenceNumber?: number;
  externalRequestId?: string | null;

  // Step 1: Trip Details
  destinationId: number;
  destinationName?: string | null;
  checkinDate: string;
  checkoutDate?: string | null;
  nights: number;
  // Legacy single-select star rating (kept for back-compat with older rows and Wix webhook).
  // Always equals starRatings[0] when starRatings is present.
  starRating?: number | null;
  // Multi-select hotel category — new canonical field. Use `selectedStars(req)` from
  // lib/utils/starRatings to read with automatic legacy fallback.
  starRatings?: number[] | null;
  budgetRange?: string | null;
  budget?: number | null;
  groupType?: string | null;
  groupSize?: number | null;
  averageAge?: number | null;
  currencyCode?: string | null;
  nationalityCode?: string | null;

  // Step 2: Room & Accommodations
  rooms?: RoomsConfig | null;
  breakfastPreference?: string | null;
  hotelLocation?: string | null;
  specialRequirements?: string | null;

  // Step 3: Customer Details
  companyName?: string | null;
  // Linked Odoo `res.partner` id. Set when staff picked a match via the
  // OdooCompanyPicker. Required (post-cutover) before the offer can be sent —
  // see ODOO_GATE_ACTIVE_SINCE in BackendGuidelines.md §2.3.
  odooContactId?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactPhoneCountryCode?: string | null;
  guestListFileKey?: string | null;
  customerNotes?: string | null;
  attachments?: Attachment[];

  // Step 4: Policies
  termsAndConditions?: string | null;
  cancellationConditions?: string | null;
  // German auto-translations of the per-offer policies (populated by the BE via
  // the same free Google-translate path used for hotel essentialInfoDe). The FE
  // shows these under the DE locale and falls back to the base field when null,
  // so nothing breaks until the BE ships them. See
  // per-offer-policies-german-be-handover.md.
  termsAndConditionsDe?: string | null;
  cancellationConditionsDe?: string | null;

  // System
  status: BookingRequestStatus;
  createdAt: string;
  updatedAt?: string | null;
  assignedUser?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
  } | null;

  // Joined from proposals (included in list response)
  proposals?: {
    id: string;
    status: string;
    totalBuy: string | number | null;
    totalSell: string | number | null;
    sentAt?: string | null;
  }[];
}

export interface BookingRequestListItem {
  id: string;
  offerId?: string;
  customer?: string;
  destination?: string;
  checkIn?: string;
  checkOut?: string;
  rooms?: number | null;
  totalSell?: number | null;
  margin?: number | null;
  status: BookingRequestStatus | ProposalStatus;
  createdAt: string;
  assignedUser?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
  } | null;
}

export interface Proposal {
  id: string;
  requestId?: string | null;
  status: ProposalStatus;
  totalBuy?: number | null;
  totalSell?: number | null;
  markupSettings?: Record<string, unknown> | null;
  notes?: string | null;
  lockedBy?: string | null;
  lockedAt?: string | null;
  lockedByUser?: { firstName?: string; lastName?: string } | null;
  pdfUrl?: string | null;
  sentAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  hotels?: ProposalHotel[];
  services?: ProposalService[];
  /** Customer-facing payment deadline (ISO end-of-day). Required for
   *  proposals created on/after 2026-06-26 — Send Offer is blocked
   *  until set. Renders into the PDF "Payment Details" block and the
   *  customer email body. Null for legacy proposals and for drafts
   *  where staff hasn't picked yet. Per BE handover
   *  public/payment-deadline.md §2.1. */
  paymentDeadline?: string | null;
  /** User UUID of the staff member who last set the deadline. */
  paymentDeadlineSetBy?: string | null;
  /** ISO timestamp of the last update. */
  paymentDeadlineSetAt?: string | null;
}

export interface ProposalHotel {
  id: string;
  proposalId: string;
  hotelCode: string;
  hotelName?: string;
  tid?: string | null;
  hotelRef?: string | null;
  totalPrice: number;
  currency: string;
  freeCancellation?: boolean;
  /** Supplier's cancellation deadline (ISO). Source of truth — never edited by staff. */
  cancelDeadline?: string | null;
  /** Staff-set override (ISO or null). Must be strictly earlier than
   *  `cancelDeadline`. Use the PATCH /proposals/:pid/hotels/:hid/cancellation
   *  endpoint via [[proposalsApi-updateHotelCancellation]] to mutate. */
  cancelDeadlineOverride?: string | null;
  /** User UUID of the staff member who set the override (null when no
   *  override active). Resolve to display name via the staff cache —
   *  for now we don't render the name. */
  cancelDeadlineOverriddenBy?: string | null;
  /** ISO timestamp when the override was last set. */
  cancelDeadlineOverriddenAt?: string | null;
  /** BE-derived field: the override if present, otherwise the supplier
   *  date. Every display surface (PDF, badges, emails) reads THIS field
   *  — never the raw `cancelDeadline` directly. */
  effectiveCancelDeadline?: string | null;
  supplierCode?: string | null;
  rooms?: Record<string, { net: number; sell: number; qty: number; nights: number; maxQty?: number; supplierBreakdown?: Array<{ supplierCode: string; rooms: number }> }> | null;
  latitude?: number | null;
  longitude?: number | null;
  starRating?: number | null;
  address?: string | null;
  addressCity?: string | null;
  addressCountry?: string | null;
  /** Deep-link to the hotel in SETTHub. Persisted at add-time from the
   *  search-result payload so the request summary page can make the hotel
   *  name clickable (opens in a new tab). May be null for hotels added
   *  before this field was tracked. */
  sethubDetailsUrl?: string | null;
  createdAt: string;
  includedInTotal?: boolean;
  /** Phase 2 P1 — staff tick to hold this hotel at offer-send time (R3).
   *  Only settable on refundable rates and only on draft proposals. */
  holdOnSend?: boolean;
  /** Set once the hold has been placed (after offer send). Links to the
   *  BookingGroup that holds this hotel on option. */
  holdGroupId?: string | null;
  /** ISO timestamp when the option period expires. Non-null only when
   *  `holdGroupId` is set and the group is still on option_hold. */
  optionEndsAt?: string | null;
  /** Status of the linked BookingGroup: 'held' | 'selected' | 'released' | 'failed' | 'cancelled'. */
  holdGroupStatus?: string | null;
  /** PDF-card enrichment shipped by BE proposal endpoint
   *  (`proposals/:id` response, post-2026-06 deploy). All three fields
   *  are optional so the FE preview renders correctly before / after the
   *  BE enrichment lands — every consumer must `?? null`-guard. */
  imageUrl?: string | null;
  /** Ordered image fallback chain (GIATA primary → all WBE keys), same list the
   *  Add Hotel search card uses. The Offer Preview cascades through this on
   *  `<img onError>` so a broken GIATA primary falls back to a working WBE
   *  photo. Optional — falls back to the single `imageUrl` when absent. */
  imageUrls?: string[] | null;
  description?: string | null;
  facilities?: string[] | null;
}

export interface ProposalService {
  id: string;
  proposalId: string;
  serviceName?: string | null;
  buyPrice?: number | null;
  sellPrice?: number | null;
  quantity?: number | null;
  notes?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  createdAt: string;
  includedInTotal?: boolean;
}

// ──── Offer History Types ────

export interface OfferHistoryEntry {
  id: string;
  offerNumber: number;
  type: 'initial' | 'final' | 'revision';
  sentAt: string;
  sentBy: string;
  sentToEmails: string[];
  totalPrice: number | null;
  currency: string;
  method: string;
  pdfUrl: string | null;
  hotelCount: number;
  serviceCount: number;
}

// ──── Facility Types ────

export interface Facility {
  id: number;
  name: string;
  hotelCount?: number;
}

// ──── Hotel Search Types ────

export interface HotelBestOption {
  tid: string;
  sessionId: string;
  supplierCode: string;
  buyingPricePerRoomPerNight: number;
  currency: string;
  freeCancellation: boolean;
  cancelDeadline?: string | null;
  mealType: string;
  mealName: string;
  roomDescriptions: string[];
}

export interface PerTypeAllocation {
  roomType: string;
  roomsAllocated: number;
  supplierCode?: string;
  mealType?: string;
  mealName?: string;
  pricePerRoomPerNight?: number;
  actualDescriptions?: string[];
}

/**
 * Full price-calculation trail attached to every supplierSplit entry.
 * See `public/icons/backendguide.md` §2.1 — the BE runs the same
 * formula the FE would (net × (1+markup) → ceil → psychology → sell)
 * and ships every intermediate value so the "Show calculation" panel
 * can render exactly what happened without any FE math.
 *
 * The panel MUST source every displayed value from these fields — do
 * not recompute on the FE. Keeps the customer-visible sell price and
 * the panel's arithmetic in lockstep even if the BE tweaks the psych
 * rule later.
 */
export interface SellCalculation {
  /** The net supplier price this row was quoted at (mirrors `pricePerRoomPerNight`). */
  buyingPrice: number;
  /** Markup% used in the formula, either from Settings or an explicit override on the calculate-price endpoint. */
  markupPercent: number;
  /** net × (1 + markup/100), pre-rounding. */
  raw: number;
  /** Math.ceil(raw). */
  ceil: number;
  /** Psychology bump — 0, -1, or -2. */
  psychAdjustment: number;
  /** ceil + psychAdjustment — the price the customer sees. */
  sellPrice: number;
}

export interface SupplierSplitItem {
  tid: string;
  rooms: number;
  supplierCode: string;
  sessionId?: string;
  /** The room type this supplier row is fulfilling. Same taxonomy as
   *  perTypeAllocations[].roomType. May be undefined on legacy
   *  cached rows — see doc §5 edge case 1. */
  roomType?: string;
  /** Net supplier price per room per night. */
  pricePerRoomPerNight?: number;
  /** Meal type / plan for THIS row (BB, RO, etc). */
  mealType?: string;
  /** Human-readable meal name (Breakfast Buffet, Room Only, etc). */
  mealName?: string;
  /** Sell price per room per night computed via the BE formula.
   *  Undefined on legacy cached rows — fall back to hotel-level
   *  sellingPricePerRoomPerNight and hide the calculation panel row. */
  sellPricePerRoomPerNight?: number;
  /** Full calculation trail for the "Show calculation" panel. */
  sellCalculation?: SellCalculation;
  /** Allocation priority for this supplier per Neha's 2026-07-17 handover.
   *  Shipped on the search response so the FE can render a colour-coded
   *  dot next to the supplier code. Absent on older cached rows. */
  priority?: 'HIGH' | 'MEDIUM' | 'LOW' | 'AVOID';
  currency?: string;
  [key: string]: unknown;
}

export interface HotelSearchResult {
  hotelCode: string;
  hotelName: string;
  starRating: number;
  imageUrl?: string | null;
  // Ordered fallback list of image URLs (best to worst). GIATA categorised first,
  // then WBE image keys in displayOrder. The FE tries each on <img> error until
  // one loads; the placeholder is only shown if every URL fails.
  imageUrls?: string[];
  sethubDetailsUrl?: string | null;
  address?: string | null;
  addressCity?: string | null;
  addressCountry?: string | null;
  currency: string;
  sellingPricePerRoomPerNight: number;
  highestMidRangePrice: number;
  roomsAllocated: number;
  capacityStatus?: 'CONFIRMED' | 'LIMITED' | 'INSUFFICIENT';
  /** True when supplier inventory feeds may overlap (so the rooms shown
   *  across suppliers could be the same physical rooms double-counted).
   *  Drives the extra muted "Some supplier inventory may overlap…" line
   *  on the Limited Capacity badge per public/staff-margin-toggle.md
   *  follow-up. */
  inventoryOverlapFlag?: boolean | null;
  cxlDeadline?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  supplierSplit?: SupplierSplitItem[];
  perTypeAllocations?: PerTypeAllocation[];
  note?: string | null;
  /** Supplier "Important Information" (WBE DayPrices.EssentialInfo) — check-in/
   *  out hours, parking, etc. Raw third-party HTML; render as stripped plain
   *  text, never via dangerouslySetInnerHTML. Null when the supplier gave none. */
  essentialInfo?: string | null;
  /** German machine-translation (DeepL) of `essentialInfo`, shipped alongside
   *  the English so the EN↔DE toggle is instant client-side (like
   *  `descriptions`). Falls back to `essentialInfo` when null. */
  essentialInfoDe?: string | null;
  description?: string | null;
  descriptionLanguage?: string | null;
  descriptionSource?: string | null;
  // Multi-language descriptions — backend ships both EN and DE in every search/details
  // response so the UI can swap on language toggle without a new API call.
  // `isFallback: true` means the text under this locale is actually English (no native
  // translation was available) — surface that to the user via the "Translation
  // unavailable" badge.
  descriptions?: {
    en?: { text: string; source: string; isFallback: boolean } | null;
    de?: { text: string; source: string; isFallback: boolean } | null;
  } | null;
  facilities?: Facility[];
  // Legacy / backward compat fields
  sessionId?: string;
  status?: 'include' | 'flag' | 'omit';
  totalAvailableRooms?: number;
  bestOption?: HotelBestOption;
  usableOptions?: unknown[];
  selectedOptions?: unknown[];
  name?: string;
  // Alternatives search
  searchKind?: 'main' | 'alternative';
  alternativeReason?: string | null;
  // Youth/school group helper — when the parent request's groupType is youth/school,
  // the backend ranks results so youthFriendly:true cards bubble up. The flag is
  // still set for all group types but is only meaningful for youth/school requests.
  youthFriendly?: boolean;
}

export interface HotelSearchResponse {
  requestId: string;
  sessionId: string;
  finished: boolean;
  totalRoomsRequested: number;
  summary: {
    total: number;
    included: number;
    flagged: number;
    omitted: number;
  };
  results: HotelSearchResult[];
  alternativeResults: HotelSearchResult[];
}

export interface RoomBreakdownPrice {
  date: string;
  price: number;
}

export interface RoomBreakdown {
  roomId: number;
  description: string;
  prices: RoomBreakdownPrice[];
}

export interface CancellationCondition {
  fromDate: string;
  toDate: string;
  amount: number;
  currency: string;
  text: string;
}

export interface OptionDetailParsed {
  nonRefundable: boolean;
  cxlDeadline?: string | null;
  mealType: string;
  mealName: string;
  daypricesTotal: number;
  daypricesCurrency: string;
  providerPrice: number;
  essentialInfo?: string | null;
  roomBreakdown: RoomBreakdown[];
  cancellationPolicy: {
    nonRefundable: boolean;
    deadline?: string | null;
    conditions: CancellationCondition[];
    comment?: string | null;
  };
  supplements: unknown[];
}

export interface OptionDetailResult {
  tid: string;
  hotelCode: string;
  cached: boolean;
  parsed: OptionDetailParsed;
  data?: unknown;
}


// ──── Async Hotel Search Types ────

export interface HotelSearchInitResponse {
  requestId: string;
  totalCandidates: number;
  jobsQueued: number;
  message: string;
  sseEndpoint: string;
  statusEndpoint: string;
  relaxation?: {
    level: 'star_pm2' | 'star_any' | 'meal_dropped' | 'location_dropped' | 'facilities_dropped';
    bannerMessage: string;
  } | null;
  destinationFallback?: {
    originalDestinationId: number;
    originalDestinationName: string;
    usedDestinationId: number;
    usedDestinationName: string;
    bannerMessage: string;
  } | null;
  manualRequestOnly?: boolean;
  hasAlternativesAvailable?: boolean;
}

export interface HotelSearchJobStatus {
  id: string;
  hotelCode: string;
  hotelName: string;
  status: 'QUEUED' | 'RUNNING' | 'PROBING' | 'COMPLETED' | 'SKIPPED_INSUFFICIENT' | 'FAILED';
  resultJson?: HotelSearchResult | null;
}

export type HotelSearchPhase = 'in_progress' | 'settled' | 'exhausted';

export interface HotelSearchStatusResponse {
  requestId: string;
  summary: {
    total: number;
    queued: number;
    running: number;
    completed: number;
    skipped: number;
    failed: number;
    // Added by backend pagination work — NULL/absent on historical rows or pre-deploy backends.
    // Treat absent or null as 'in_progress' for safety.
    phase?: HotelSearchPhase | null;
  };
  jobs: HotelSearchJobStatus[];
  // Whether the user can request another batch via POST /hotel-search/more.
  // Backend sets this to true only when (a) the search is settled, (b) a
  // pagination cursor was persisted, and (c) more candidates exist at this level.
  // Absent on pre-deploy backends — treat as false in that case.
  canSearchMore?: boolean;
}

/**
 * POST /hotel-search/more — the "Search More" trigger endpoint.
 * Backend returns one of five decision values; FE branches accordingly.
 */
export type HotelSearchMoreDecision =
  | 'queued'
  | 'destination_exhausted'
  | 'in_progress'
  | 'no_cursor'
  | 'exhausted';

export interface HotelSearchMoreResponse {
  decision: HotelSearchMoreDecision;
  queuedCount?: number;
  nextOffset?: number;
  sseEndpoint?: string;
  statusEndpoint?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  requests: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ──── Dashboard Types ────

export interface DashboardStats {
  totalRequests: number;
  pendingRequests: number;
  completedThisMonth: number;
  revenueThisMonth: number;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  entityId?: string | null;
  entityType?: string | null;
  read: boolean;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  error?: string | null;
}

export interface ApiError {
  code?: string;
  message: string;
  owner?: string;
}
