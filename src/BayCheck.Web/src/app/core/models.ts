export enum BayCheckRole {
  Technician = 0,
  Manager = 1,
  Admin = 2
}

export enum TemplateVersionStatus {
  Draft = 0,
  Published = 1,
  Retired = 2
}

export enum ResponseType {
  PassFail = 0,
  PassFailNotApplicable = 1
}

export enum InspectionStatus {
  Draft = 0,
  Submitted = 1
}

export enum Severity {
  Low = 0,
  Medium = 1,
  High = 2
}

export enum CorrectiveActionStatus {
  Open = 0,
  Fixed = 1,
  Verified = 2
}

export interface StoreResponse {
  id: string;
  name: string;
  code: string;
  role: BayCheckRole | number;
}

export interface StoreMemberResponse {
  id: string;
  displayName: string;
  role: BayCheckRole | number;
}

export interface CurrentUserResponse {
  id: string;
  displayName: string;
  email: string;
  entraRoles: string[];
  stores: StoreResponse[];
}

export interface TemplateItemResponse {
  id: string;
  displayOrder: number;
  question: string;
  instructions?: string | null;
  responseType: ResponseType | number;
  defaultSeverity: Severity | number;
  requiresFailureNote: boolean;
  requiresFailureEvidence: boolean;
}

export interface TemplateVersionResponse {
  id: string;
  version: number;
  status: TemplateVersionStatus | number;
  publishedAt?: string | null;
  items: TemplateItemResponse[];
  rowVersion: string;
}

export interface TemplateResponse {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  versions: TemplateVersionResponse[];
}

export interface TemplateItemRequest {
  displayOrder: number;
  question: string;
  instructions: string | null;
  responseType: ResponseType | number;
  defaultSeverity: Severity | number;
  requiresFailureNote: boolean;
  requiresFailureEvidence: boolean;
}

export interface CreateTemplateRequest {
  name: string;
  description: string | null;
  items: TemplateItemRequest[];
}

export interface UpdateTemplateVersionRequest {
  items: TemplateItemRequest[];
  rowVersion: string;
  name?: string;
  description?: string | null;
}

export interface InspectionAnswerResponse {
  id: string;
  templateItemId: string;
  question: string;
  responseType: ResponseType | number;
  requiresFailureNote: boolean;
  severity: Severity | number;
  displayOrder: number;
  passed?: boolean | null;
  notApplicable: boolean;
  note?: string | null;
  correctiveActionId?: string | null;
}

export interface InspectionResponse {
  id: string;
  storeId: string;
  templateVersionId: string;
  createdByDisplayName: string;
  status: InspectionStatus | number;
  startedAt: string;
  submittedAt?: string | null;
  answers: InspectionAnswerResponse[];
  rowVersion: string;
}

export interface CorrectiveActionResponse {
  id: string;
  storeId: string;
  inspectionId: string;
  inspectionAnswerId: string;
  question: string;
  failureNote?: string | null;
  status: CorrectiveActionStatus | number;
  severity: Severity | number;
  dueDate: string;
  assignedToUserId?: string | null;
  assignedToDisplayName?: string | null;
  fixedByUserId?: string | null;
  fixNotes?: string | null;
  verifiedByUserId?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
  fixedAt?: string | null;
  verifiedAt?: string | null;
  rowVersion: string;
}

export interface AuditEventResponse {
  id: number;
  storeId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  actorUserId: string;
  summaryJson?: string | null;
  occurredAt: string;
}

export interface DashboardSummaryResponse {
  openActions: number;
  highSeverityActions: number;
  overdueActions: number;
  submittedInspections: number;
}

export interface DashboardActionResponse {
  id: string;
  question: string;
  severity: Severity | number;
  dueDate: string;
  status: CorrectiveActionStatus | number;
  assignedToDisplayName?: string | null;
}

export interface ApiErrorResponse {
  status?: number;
  message?: string;
  detail?: string;
  title?: string;
  errors?: Record<string, string[]>;
  error?: string;
}

export interface InspectionAnswerRequest {
  templateItemId: string;
  passed?: boolean | null;
  notApplicable: boolean;
  note?: string | null;
}
