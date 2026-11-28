/**
 * Domain entity types. These mirror supabase/migrations/0001_schema.sql one-to-one
 * (snake_case in SQL, camelCase here). Money is always integer paise.
 */
export type ID = string;
export type ISODate = string;
export type Paise = number;

export type AppRole = 'user' | 'ops' | 'pm' | 'admin';
export type ProfileKind = 'designer' | 'maker';

export interface UserAccount {
  id: ID;
  phone: string; // E.164, private
  email?: string;
  fullName: string;
  preferredLanguage: 'en' | 'hi' | 'gu' | 'ta';
  city?: string;
  appRole: AppRole;
  activeProfileId?: ID;
  activeProfileKind?: ProfileKind;
  onboardedAt?: ISODate;
  /** Set when someone signs up from the maker door: makers use Threadline on WhatsApp, not the app. */
  joinIntent?: 'maker';
  isDemo: boolean;
  createdAt: ISODate;
}

export type DesignerIntent = 'starting_label' | 'working_in_fashion' | 'student';

export interface DesignerProfile {
  id: ID;
  userId: ID;
  displayName: string;
  studioName?: string;
  intent?: DesignerIntent;
  makes: string[];
  interestCrafts: string[];
  interestMaterials: string[];
  city?: string;
  cohortCode?: string;
  gstin?: string;
  /** Number of orders paid on Threadline — drives first-order waiver. */
  ordersPlaced: number;
  isDemo: boolean;
  createdAt: ISODate;
}

export type VerificationStatus = 'unclaimed' | 'new' | 'pending' | 'verified' | 'suspended';
export type FabricSourcing = 'none' | 'on_spec' | 'full';
export type BusinessType = 'weaver' | 'dyer' | 'printer' | 'tailor' | 'embroiderer' | 'finisher' | 'fabric_supplier' | 'pattern_maker' | 'unit';

export interface MakerProfile {
  id: ID;
  userId?: ID; // undefined while unclaimed
  slug: string;
  businessName: string;
  ownerName?: string;
  businessType: BusinessType;
  crafts: string[];
  services: string[];
  city: string;
  area?: string;
  geo?: { lat: number; lng: number };
  about?: string;
  moq: number;
  leadTimeDays: number;
  priceMinPaise: Paise;
  priceMaxPaise: Paise;
  priceUnit: 'pc' | 'm';
  monthlyCapacityPcs: number;
  capacityCommittedPcs: number;
  fabricSourcing: FabricSourcing;
  languages: string[];
  verificationStatus: VerificationStatus;
  verifiedAt?: ISODate;
  responseTimeHrs?: number;
  ordersCompleted: number;
  ratingAvg?: number;
  createdByDesignerId?: ID;
  coverTone?: string; // placeholder textile swatch colour when no photo
  isDemo: boolean;
  createdAt: ISODate;
}

export interface MakerContact { makerId: ID; phone?: string; whatsapp?: string; email?: string }

export type VerificationCheckKind = 'id' | 'business' | 'unit_visit' | 'video_call' | 'first_orders';
export interface VerificationCheck { id: ID; makerId: ID; kind: VerificationCheckKind; passed: boolean; by?: ID; at?: ISODate; notes?: string }
export interface VerificationDocument { id: ID; makerId: ID; docType: 'id' | 'business_proof' | 'gst' | 'other'; storagePath: string; fileName: string; status: 'submitted' | 'accepted' | 'rejected'; reviewedBy?: ID; notes?: string; createdAt: ISODate }

export interface PayoutAccount { id: ID; makerId: ID; method: 'upi' | 'bank'; upiId?: string; accountLast4?: string; ifsc?: string; nameOnAccount: string; nameMatch: boolean; verified: boolean; createdAt: ISODate }

export interface PortfolioItem { id: ID; makerId: ID; mediaUri?: string; tone?: string; kind: 'photo' | 'video'; caption: string; madeWithTags: string[]; createdAt: ISODate }

export interface Circle { id: ID; name: string; kind: 'cohort' | 'city' | 'craft' | 'alumni'; city?: string; joinCode: string; description?: string; isDemo: boolean; createdAt: ISODate }
export interface CircleMember { id: ID; circleId: ID; profileId: ID; profileKind: ProfileKind; role: 'member' | 'moderator'; joinedAt: ISODate }

export type VouchKind = 'external' | 'order_backed';
export interface Vouch {
  id: ID;
  voucherDesignerId: ID;
  makerId: ID;
  kind: VouchKind;
  orderId?: ID;
  line: string;
  strengths: string[];
  status: 'active' | 'removed';
  createdAt: ISODate;
}

export interface Review { id: ID; orderId: ID; designerId: ID; makerId: ID; rating: number; text?: string; makerReply?: string; createdAt: ISODate }

export interface Follow { id: ID; followerProfileId: ID; targetType: 'maker' | 'material' | 'circle'; targetId: ID; createdAt: ISODate }

export type PostKind = 'product' | 'swatch' | 'process_video' | 'work';
export interface Post { id: ID; makerId: ID; kind: PostKind; title: string; caption?: string; tone?: string; mediaUri?: string; fromPricePaise?: Paise; moq?: number; madeWithTags: string[]; isSponsored: boolean; createdAt: ISODate }
export interface PostLike { id: ID; postId: ID; profileId: ID; createdAt: ISODate }

export interface Material { id: ID; name: string; kind: string; fibre: string; weave?: string; gsm?: number; originCity: string; priceMinPaise: Paise; priceMaxPaise: Paise; priceUnit: 'm' | 'kg'; supplierMakerId?: ID; tone: string; description?: string; isDemo: boolean }

export type SavedItemType = 'maker' | 'material' | 'post' | 'quote' | 'answer';
export interface SavedItem { id: ID; designerId: ID; itemType: SavedItemType; itemId: ID; boardId?: ID; note?: string; createdAt: ISODate }
export interface Board { id: ID; designerId: ID; name: string; createdAt: ISODate }

export interface CirclePost { id: ID; circleId: ID; authorProfileId: ID; authorKind: ProfileKind; kind: 'ask' | 'vouch' | 'new_maker' | 'answer'; parentId?: ID; body: string; makerId?: ID; createdAt: ISODate }

export type FabricSupply = 'designer' | 'maker_on_spec' | 'help_source';
export type RunMode = 'self' | 'managed';
export type BriefStatus = 'draft' | 'sent' | 'quoting' | 'quotes_ready' | 'booked' | 'expired' | 'cancelled' | 'managed';

export interface BudgetCheckResult {
  status: 'realistic' | 'tight' | 'unrealistic' | 'unavailable';
  lowPaise?: Paise;
  highPaise?: Paise;
  dataPoints: number;
  note: string;
  suggestions: string[];
}

export interface Brief {
  id: ID;
  designerId: ID;
  title: string;
  category: string;
  productType: string;
  description?: string;
  quantity: number;
  sizes: Record<string, number>;
  spec: { fabric?: string; print?: string; colours?: number; notes?: string };
  targetPricePaise?: Paise;
  deadline?: ISODate;
  deliverCity?: string;
  productionCity?: string;
  fabricSupply: FabricSupply;
  fabricPrefs?: string;
  materialId?: ID;
  hasTechPack: boolean;
  techPackName?: string;
  runMode: RunMode;
  status: BriefStatus;
  parentOrderId?: ID;
  budgetCheck?: BudgetCheckResult;
  sentAt?: ISODate;
  isDemo: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface BriefAttachment { id: ID; briefId: ID; uri: string; name: string; kind: 'reference' | 'sketch' | 'tech_pack'; createdAt: ISODate }

export type MatchReason = 'network_vouch' | 'friend_of_circle' | 'verified' | 'my_book' | 'direct_request' | 'direct_reorder' | 'widened' | 'pm_selected';
export type BriefMakerStatus = 'shortlisted' | 'sent' | 'opened' | 'asked' | 'quoted' | 'declined' | 'removed';
export interface BriefMaker { id: ID; briefId: ID; makerId: ID; rank: number; reason: MatchReason; reasonDetail: string; status: BriefMakerStatus; sentAt?: ISODate; declinedReason?: string; createdAt: ISODate }
export interface BriefQuestion { id: ID; briefId: ID; makerId: ID; question: string; answer?: string; createdAt: ISODate; answeredAt?: ISODate }

export type QuoteStatus = 'submitted' | 'withdrawn' | 'expired' | 'accepted' | 'not_chosen';
export interface QuoteLines {
  pricePerPiecePaise: Paise; // production/job-work price per piece
  fabricCostPaise: Paise; // total
  sampleCostPaise: Paise; // total
  deliveryCostPaise: Paise; // total
  otherCharges: { label: string; amountPaise: Paise }[];
  gstRatePct: number; // as quoted by the maker
}
export interface Quote extends QuoteLines {
  id: ID;
  briefId: ID;
  makerId: ID;
  version: number;
  status: QuoteStatus;
  quantity: number;
  inclusions: string[];
  exclusions: string[];
  moq: number;
  leadTimeDays: number;
  validUntil: ISODate;
  note?: string;
  /** Derived and stored on submit for indexing; always recomputed by domain/quotes. */
  totalPaise: Paise;
  landedPerPiecePaise: Paise;
  isComplete: boolean;
  createdAt: ISODate;
}

export type OrderKind = 'standard' | 'repeat' | 'trial_sample' | 'managed';
export type PaymentPlan = 'full' | 'staged';

export interface Order {
  id: ID;
  code: string;
  briefId: ID;
  quoteId: ID;
  designerId: ID;
  makerId: ID;
  managedOrderId?: ID;
  kind: OrderKind;
  status: import('./orderMachine').OrderStatus;
  quantity: number;
  acceptedQuantity?: number;
  agreedTotalPaise: Paise; // what the maker receives in full
  platformFeePaise: Paise; // paid by designer, separately
  feeRule: import('./fees').FeeRule;
  paymentPlan: PaymentPlan;
  split: { advancePct: number; samplePct: number; deliveryPct: number };
  advanceApproved: boolean;
  /** A posted delay waiting for the designer: accept the new date or cancel the unstarted part. */
  pendingDelay?: { newDate: ISODate; reason: string; postedAt: ISODate };
  delaysPosted: number;
  dueDate?: ISODate;
  revisedDueDate?: ISODate;
  confirmBy?: ISODate;
  deliveredAt?: ISODate;
  inspectionDeadline?: ISODate;
  sampleRevisions: number;
  fabricBy: FabricSupply;
  shipping: 'maker' | 'threadline_pickup';
  tracking?: { carrier: string; number: string };
  closedAt?: ISODate;
  isTest: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export type StageUpdateKind = 'progress' | 'sample' | 'delay' | 'fabric_count' | 'dispatch' | 'qc' | 'confirm' | 'system';
export interface StageUpdate {
  id: ID;
  orderId: ID;
  authorProfileId: ID;
  authorKind: ProfileKind | 'threadline';
  stage: import('./orderMachine').OrderStatus;
  kind: StageUpdateKind;
  note: string;
  photos: string[];
  newDueDate?: ISODate;
  delayReason?: string;
  tracking?: { carrier: string; number: string };
  count?: number;
  createdAt: ISODate;
}

export interface SampleReview { id: ID; orderId: ID; stageUpdateId?: ID; decision: 'approved' | 'changes' | 'rejected'; notes?: string; revisionNo: number; createdAt: ISODate }
export interface ChangeRequest { id: ID; orderId: ID; description: string; makerPricePaise?: Paise; newDueDate?: ISODate; status: 'requested' | 'priced' | 'approved' | 'declined' | 'expired'; createdAt: ISODate }

export interface Conversation { id: ID; designerId: ID; makerId: ID; briefId?: ID; orderId?: ID; createdAt: ISODate; lastMessageAt?: ISODate }
export interface Message { id: ID; conversationId: ID; senderProfileId: ID; senderKind: ProfileKind | 'threadline'; body: string; attachments: string[]; createdAt: ISODate; readAt?: ISODate }

export interface Inspection { id: ID; orderId: ID; acceptedQty: number; faultyQty: number; checklist: Record<string, boolean>; decision: 'accept_all' | 'accept_part' | 'auto_accepted'; createdAt: ISODate }

export type DisputeType = 'late' | 'wrong_quantity' | 'quality' | 'damaged' | 'other';
export type DisputeRemedy = 'rework' | 'replacement' | 'partial_refund' | 'full_refund';
export type DisputeStatus = 'open' | 'maker_replied' | 'fix_agreed' | 'escalated' | 'decided' | 'closed';
export interface Dispute {
  id: ID; orderId: ID; code: string; type: DisputeType; piecesAffected: number; description: string; photos: string[];
  frozenAmountPaise: Paise; requestedRemedy: DisputeRemedy; status: DisputeStatus;
  makerResponse?: string; makerRespondBy?: ISODate;
  decision?: 'maker_fault' | 'not_fault' | 'shared'; decidedBy?: ID; refundPaise?: Paise; resolutionNote?: string;
  createdAt: ISODate; updatedAt: ISODate;
}
export interface DisputeEvent { id: ID; disputeId: ID; actorId: ID; actorKind: ProfileKind | 'threadline'; kind: string; body: string; createdAt: ISODate }

export type ManagedStep =
  | 'requested' | 'pm_assigned' | 'brief_confirmed' | 'checks_done' | 'makers_shortlisted' | 'capacity_checked'
  | 'unit_checked' | 'quote_ready' | 'designer_approved' | 'booked' | 'in_production' | 'qc_done' | 'delivered' | 'closed' | 'revise';
export interface ManagedOrder {
  id: ID; briefId: ID; designerId: ID; pmId?: ID; step: ManagedStep; helpWith: string[]; callTime?: string; notes?: string;
  callNotes?: string; checks?: { fabric: boolean; budget: boolean; deadline: boolean };
  shortlistMakerIds: ID[]; capacityOk: Record<ID, boolean>; visit?: { kind: 'visit' | 'video'; makerId: ID; notes: string; at: ISODate };
  makerCostPaise?: Paise; managedFeePaise?: Paise; orderId?: ID; createdAt: ISODate; updatedAt: ISODate;
}

export interface ProductionManager { id: ID; userId: ID; name: string; region: string; active: boolean }

export type PaymentStatus = 'initiated' | 'authorized' | 'captured' | 'failed' | 'refunded';
export interface Payment {
  id: ID; orderId: ID; payerDesignerId: ID; gateway: 'sandbox' | 'razorpay'; gatewayRef: string;
  amountPaise: Paise; feePaise: Paise; gstOnFeePaise: Paise; method: 'upi' | 'card' | 'netbanking';
  status: PaymentStatus; failureReason?: string; isTest: boolean; createdAt: ISODate;
}

export type TxnType =
  | 'hold' | 'fee' | 'release_advance' | 'release_sample' | 'release_delivery' | 'release_prorata'
  | 'freeze' | 'unfreeze' | 'refund' | 'change_topup' | 'adjustment';
export interface Transaction {
  id: ID; orderId: ID; paymentId?: ID; disputeId?: ID; type: TxnType; amountPaise: Paise;
  reason: string; actorId: ID; isTest: boolean; createdAt: ISODate;
}

export interface Payout { id: ID; makerId: ID; orderId: ID; transactionId: ID; amountPaise: Paise; payoutAccountId?: ID; status: 'scheduled' | 'paid' | 'failed'; slaDueAt: ISODate; paidAt?: ISODate; isTest: boolean; createdAt: ISODate }

export interface Notification { id: ID; recipientProfileId: ID; event: string; title: string; body: string; deepLink?: string; needsAction: boolean; readAt?: ISODate; createdAt: ISODate }

export interface AuditEntry { id: ID; actorId: ID; action: string; entity: string; entityId: ID; before?: unknown; after?: unknown; createdAt: ISODate }

export interface RecentView { id: ID; designerId: ID; makerId: ID; at: ISODate }
export interface OrderNote { id: ID; orderId: ID; designerId: ID; body: string; createdAt: ISODate }

// ── WhatsApp channel (makers) ──────────────────────────────────────────────
/** Reply button. WhatsApp Cloud API: at most 3 per message, title at most 20 characters. */
export interface WaButton { id: string; title: string }
/** List row. At most 10 rows, title at most 24 characters, description at most 72. */
export interface WaRow { id: string; title: string; description?: string }
export interface WaMessage {
  id: ID;
  userId: ID;
  dir: 'in' | 'out';
  text: string;
  images?: string[];
  buttons?: WaButton[];
  list?: { button: string; rows: WaRow[] };
  /** For an inbound tap: the id of the button or row chosen. */
  payload?: string;
  /** Business-initiated messages need an approved template outside the 24-hour window. */
  template?: string;
  createdAt: ISODate;
}
/** Where the maker is in a multi-step conversation (quote, dispatch, onboarding…). */
export interface WaFlow { kind: string; step: string; data: Record<string, unknown> }
export interface WaSession { userId: ID; flow?: WaFlow; updatedAt: ISODate }
