import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, delay, of, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  ApiErrorResponse,
  AuditEventResponse,
  BayCheckRole,
  CorrectiveActionResponse,
  CorrectiveActionStatus,
  CreateTemplateRequest,
  CurrentUserResponse,
  DashboardActionResponse,
  DashboardSummaryResponse,
  InspectionAnswerRequest,
  InspectionResponse,
  InspectionStatus,
  ResponseType,
  Severity,
  StoreResponse,
  StoreMemberResponse,
  TemplateResponse,
  TemplateVersionResponse,
  UpdateTemplateVersionRequest,
  TemplateVersionStatus
} from '../core/models';
import { bayCheckApiBaseUrl } from '../core/msal-config';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class BayCheckApiService {
  private readonly apiBaseUrl = bayCheckApiBaseUrl;
  private readonly demoStores: StoreResponse[] = [
    { id: 'store-north', name: 'North Bay Service', code: 'NORTH', role: BayCheckRole.Admin },
    { id: 'store-downtown', name: 'Downtown Service', code: 'DOWNTOWN', role: BayCheckRole.Manager }
  ];
  private readonly demoMembers: Record<string, StoreMemberResponse[]> = {
    'store-north': [
      { id: 'user-123', displayName: 'Jordan Davis', role: BayCheckRole.Admin },
      { id: 'technician-2', displayName: 'Morgan Lee', role: BayCheckRole.Technician }
    ],
    'store-downtown': [
      { id: 'user-123', displayName: 'Jordan Davis', role: BayCheckRole.Manager },
      { id: 'tech-4', displayName: 'Taylor Morgan', role: BayCheckRole.Technician }
    ]
  };
  private demoTemplates: TemplateResponse[] = this.createDemoTemplates();
  private demoInspections: InspectionResponse[] = this.createDemoInspections();
  private demoActions: CorrectiveActionResponse[] = this.createDemoActions();
  private demoAuditEvents: AuditEventResponse[] = this.createDemoAuditEvents();
  private nextAuditId = 100;

  constructor(
    private readonly http: HttpClient,
    private readonly authService: AuthService
  ) {}

  health(): Observable<{ status: string }> {
    return this.authService.isDemoMode()
      ? of({ status: 'ok' }).pipe(delay(200))
      : this.http.get<{ status: string }>(`${this.apiBaseUrl}/healthz`)
          .pipe(catchError(error => this.handleError(error)));
  }

  getMe(): Observable<CurrentUserResponse> {
    if (this.authService.isDemoMode()) {
      return of(this.demoMe()).pipe(delay(250));
    }
    return this.http.get<CurrentUserResponse>(`${this.apiBaseUrl}/api/me`)
      .pipe(catchError(error => this.handleError(error)));
  }

  getStores(): Observable<StoreResponse[]> {
    if (this.authService.isDemoMode()) {
      return of(this.demoStores.map(store => ({ ...store }))).pipe(delay(200));
    }
    return this.http.get<StoreResponse[]>(`${this.apiBaseUrl}/api/stores`)
      .pipe(catchError(error => this.handleError(error)));
  }

  getStoreMembers(storeId: string): Observable<StoreMemberResponse[]> {
    if (this.authService.isDemoMode()) {
      const members = this.demoMembers[storeId];
      return members
        ? of(structuredClone(members)).pipe(delay(200))
        : this.demoNotFound('Store not found.');
    }
    return this.http.get<StoreMemberResponse[]>(`${this.apiBaseUrl}/api/stores/${storeId}/members`)
      .pipe(catchError(error => this.handleError(error)));
  }

  getTemplates(): Observable<TemplateResponse[]> {
    if (this.authService.isDemoMode()) {
      return of(structuredClone(this.demoTemplates.map(template => ({
        ...template,
        versions: template.versions.filter(version => version.status === TemplateVersionStatus.Published)
      })))).pipe(delay(250));
    }
    return this.http.get<TemplateResponse[]>(`${this.apiBaseUrl}/api/templates`)
      .pipe(catchError(error => this.handleError(error)));
  }

  getTemplateVersions(templateId: string): Observable<TemplateVersionResponse[]> {
    if (this.authService.isDemoMode()) {
      const template = this.demoTemplates.find(item => item.id === templateId);
      return template
        ? of(structuredClone(template.versions)).pipe(delay(200))
        : this.demoNotFound('Template not found.');
    }
    return this.http.get<TemplateVersionResponse[]>(`${this.apiBaseUrl}/api/templates/${templateId}/versions`)
      .pipe(catchError(error => this.handleError(error)));
  }

  createTemplate(request: CreateTemplateRequest): Observable<TemplateResponse> {
    if (this.authService.isDemoMode()) {
      if (request.items.some(item => item.requiresFailureEvidence)) {
        return throwError(() => ({
          status: 400,
          message: 'File-evidence requirements are not supported yet.'
        }));
      }
      if (this.demoTemplates.some(template => template.name.toLowerCase() === request.name.toLowerCase())) {
        return throwError(() => ({ status: 409, message: 'A template with this name already exists.' }));
      }
      const template: TemplateResponse = {
        id: crypto.randomUUID(),
        name: request.name,
        description: request.description,
        isActive: true,
        versions: [{
          id: crypto.randomUUID(),
          version: 1,
          status: TemplateVersionStatus.Draft,
          publishedAt: null,
          rowVersion: crypto.randomUUID(),
          items: request.items.map(item => ({ ...item, id: crypto.randomUUID() }))
        }]
      };
      this.demoTemplates.push(template);
      return of(structuredClone(template)).pipe(delay(250));
    }
    return this.http.post<TemplateResponse>(`${this.apiBaseUrl}/api/templates`, request)
      .pipe(catchError(error => this.handleError(error)));
  }

  updateTemplateDraft(templateId: string, versionId: string, request: UpdateTemplateVersionRequest): Observable<TemplateVersionResponse> {
    if (this.authService.isDemoMode()) {
      const template = this.demoTemplates.find(item => item.id === templateId);
      const version = template?.versions.find(item => item.id === versionId);
      if (!template || !version) return this.demoNotFound('Template version not found.');
      if (version.status !== TemplateVersionStatus.Draft || version.rowVersion !== request.rowVersion) {
        return throwError(() => ({ status: 409, message: 'The template version changed or is not a draft.' }));
      }
      if (!request.items.length
        || new Set(request.items.map(item => item.displayOrder)).size !== request.items.length
        || request.items.some(item => item.displayOrder <= 0 || !item.question.trim()
          || item.question.trim().length > 500 || (item.instructions?.trim().length ?? 0) > 2000
          || ![ResponseType.PassFail, ResponseType.PassFailNotApplicable].includes(item.responseType)
          || ![Severity.Low, Severity.Medium, Severity.High].includes(item.defaultSeverity)
          || item.requiresFailureEvidence)
        || (request.name !== undefined && (!request.name.trim() || request.name.trim().length > 200
          || (request.description?.trim().length ?? 0) > 1000))) {
        return throwError(() => ({ status: 400, message: 'Enter valid template details and checklist items.' }));
      }
      if (request.name !== undefined) {
        if (template.versions.length !== 1) {
          return throwError(() => ({ status: 409, message: 'Template details cannot be changed after additional versions exist.' }));
        }
        if (this.demoTemplates.some(item => item.id !== templateId && item.name.toLowerCase() === request.name?.trim().toLowerCase())) {
          return throwError(() => ({ status: 409, message: 'A template with this name already exists.' }));
        }
        template.name = request.name.trim();
        template.description = request.description?.trim() || null;
      }
      version.items = request.items.map(item => ({
        ...item,
        id: version.items.find(existing => existing.displayOrder === item.displayOrder)?.id ?? crypto.randomUUID()
      }));
      version.rowVersion = crypto.randomUUID();
      return of(structuredClone(version)).pipe(delay(250));
    }
    return this.http.put<TemplateVersionResponse>(
      `${this.apiBaseUrl}/api/templates/${templateId}/versions/${versionId}`, request
    ).pipe(catchError(error => this.handleError(error)));
  }

  publishTemplateVersion(templateId: string, versionId: string, rowVersion: string): Observable<TemplateVersionResponse> {
    if (this.authService.isDemoMode()) {
      const template = this.demoTemplates.find(item => item.id === templateId);
      const version = template?.versions.find(item => item.id === versionId);
      if (!template || !version) return this.demoNotFound('Template version not found.');
      if (version.status !== TemplateVersionStatus.Draft || version.rowVersion !== rowVersion) {
        return throwError(() => ({ status: 409, message: 'The template version changed or is not a draft.' }));
      }
      for (const previous of template.versions) {
        if (previous.status === TemplateVersionStatus.Published) previous.status = TemplateVersionStatus.Retired;
      }
      version.status = TemplateVersionStatus.Published;
      version.publishedAt = new Date().toISOString();
      version.rowVersion = crypto.randomUUID();
      return of(structuredClone(version)).pipe(delay(250));
    }
    return this.http.post<TemplateVersionResponse>(
      `${this.apiBaseUrl}/api/templates/${templateId}/versions/${versionId}/publish`,
      { rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  getInspections(storeId: string, status?: number): Observable<InspectionResponse[]> {
    if (this.authService.isDemoMode()) {
      const inspections = this.demoInspections.filter(inspection =>
        inspection.storeId === storeId
        && (status === undefined || inspection.status === status));
      return of(structuredClone(inspections)).pipe(delay(250));
    }
    let params = new HttpParams().set('storeId', storeId);
    if (status !== undefined) {
      params = params.set('status', status);
    }
    return this.http.get<InspectionResponse[]>(
      `${this.apiBaseUrl}/api/inspections`,
      { params }
    ).pipe(catchError(error => this.handleError(error)));
  }

  getInspection(id: string): Observable<InspectionResponse> {
    if (this.authService.isDemoMode()) {
      const inspection = this.demoInspections.find(item => item.id === id);
      return inspection
        ? of(structuredClone(inspection)).pipe(delay(200))
        : this.demoNotFound('Inspection not found.');
    }
    return this.http.get<InspectionResponse>(`${this.apiBaseUrl}/api/inspections/${id}`)
      .pipe(catchError(error => this.handleError(error)));
  }

  createInspection(storeId: string, templateVersionId: string): Observable<InspectionResponse> {
    if (this.authService.isDemoMode()) {
      const templateVersion = this.demoTemplates
        .flatMap(template => template.versions)
        .find(version => version.id === templateVersionId && version.status === TemplateVersionStatus.Published);
      if (!templateVersion) {
        return throwError(() => ({ status: 409, message: 'Checklist is unavailable.' }));
      }
      const inspection: InspectionResponse = {
        id: `inspection-${Date.now()}`,
        storeId,
        templateVersionId,
        createdByDisplayName: 'Jordan Davis',
        status: InspectionStatus.Draft,
        startedAt: new Date().toISOString(),
        answers: templateVersion.items.map(item => ({
          id: `answer-${item.id}-${Date.now()}`,
          templateItemId: item.id,
          question: item.question,
          responseType: item.responseType,
          requiresFailureNote: item.requiresFailureNote,
          severity: item.defaultSeverity,
          displayOrder: item.displayOrder,
          passed: null,
          notApplicable: false,
          note: null,
          correctiveActionId: null
        })),
        rowVersion: crypto.randomUUID()
      };
      this.demoInspections = [inspection, ...this.demoInspections];
      this.recordDemoAudit('Inspection', inspection.id, inspection.storeId, 'Created', {});
      return of(structuredClone(inspection)).pipe(delay(250));
    }
    return this.http.post<InspectionResponse>(
      `${this.apiBaseUrl}/api/inspections`,
      { storeId, templateVersionId },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } }
    ).pipe(catchError(error => this.handleError(error)));
  }

  saveInspectionAnswers(
    id: string,
    answers: InspectionAnswerRequest[],
    rowVersion: string
  ): Observable<InspectionResponse> {
    if (this.authService.isDemoMode()) {
      const inspection = this.demoInspections.find(item => item.id === id);
      if (!inspection) {
        return this.demoNotFound('Inspection not found.');
      }
      if (inspection.status !== InspectionStatus.Draft || inspection.rowVersion !== rowVersion) {
        return throwError(() => ({ status: 409, message: 'The inspection changed. Reload before saving.' }));
      }
      if (answers.some(update => update.notApplicable
        && inspection.answers.some(answer => answer.templateItemId === update.templateItemId
          && answer.responseType !== ResponseType.PassFailNotApplicable))) {
        return throwError(() => ({ status: 400, message: 'Not applicable is not allowed for this checklist item.' }));
      }
      inspection.answers = inspection.answers.map(answer => {
        const update = answers.find(item => item.templateItemId === answer.templateItemId);
        return update ? {
          ...answer,
          passed: update.passed ?? null,
          notApplicable: update.notApplicable,
          note: update.note?.trim() || null
        } : answer;
      });
      inspection.rowVersion = crypto.randomUUID();
      return of(structuredClone(inspection)).pipe(delay(250));
    }
    return this.http.put<InspectionResponse>(
      `${this.apiBaseUrl}/api/inspections/${id}/answers`,
      { answers, rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  submitInspection(id: string, rowVersion: string): Observable<InspectionResponse> {
    if (this.authService.isDemoMode()) {
      const inspection = this.demoInspections.find(item => item.id === id);
      if (!inspection) {
        return this.demoNotFound('Inspection not found.');
      }
      if (inspection.answers.some(answer =>
        answer.notApplicable && answer.responseType !== ResponseType.PassFailNotApplicable)) {
        return throwError(() => ({ status: 400, message: 'Not applicable is not allowed for this checklist item.' }));
      }
      if (inspection.answers.some(answer => !answer.notApplicable && answer.passed === null)) {
        return throwError(() => ({ status: 400, message: 'Answer every checklist item before submitting.' }));
      }
      if (inspection.answers.some(answer =>
        answer.passed === false && answer.requiresFailureNote !== false && !answer.note?.trim())) {
        return throwError(() => ({ status: 400, message: 'Add a note for every failed item.' }));
      }
      if (inspection.status === InspectionStatus.Submitted) {
        return of(structuredClone(inspection));
      }
      if (inspection.rowVersion !== rowVersion) {
        return throwError(() => ({ status: 409, message: 'The inspection changed. Reload before submitting.' }));
      }
      inspection.status = InspectionStatus.Submitted;
      inspection.submittedAt = new Date().toISOString();
      inspection.rowVersion = crypto.randomUUID();
      for (const answer of inspection.answers.filter(item => item.passed === false)) {
        const existing = this.demoActions.find(action => action.inspectionAnswerId === answer.id);
        if (existing) {
          continue;
        }
        const action: CorrectiveActionResponse = {
          id: `action-${Date.now()}-${answer.displayOrder}`,
          storeId: inspection.storeId,
          inspectionId: inspection.id,
          inspectionAnswerId: answer.id,
          question: answer.question,
          failureNote: answer.note,
          status: CorrectiveActionStatus.Open,
          severity: answer.severity,
          dueDate: this.defaultDueDate(Number(answer.severity)),
          assignedToUserId: null,
          assignedToDisplayName: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          rowVersion: crypto.randomUUID()
        };
        this.demoActions = [action, ...this.demoActions];
        answer.correctiveActionId = action.id;
        this.recordDemoAudit(
          'CorrectiveAction',
          action.id,
          action.storeId,
          'Created',
          { sourceInspectionId: inspection.id }
        );
      }
      this.recordDemoAudit('Inspection', inspection.id, inspection.storeId, 'Submitted', {
        failedItems: inspection.answers.filter(answer => answer.passed === false).length
      });
      return of(structuredClone(inspection)).pipe(delay(350));
    }
    return this.http.post<InspectionResponse>(
      `${this.apiBaseUrl}/api/inspections/${id}/submit`,
      { rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  getInspectionAudit(id: string): Observable<AuditEventResponse[]> {
    return this.getDemoOrApiAudit(id, `${this.apiBaseUrl}/api/inspections/${id}/audit`);
  }

  getActions(options: {
    storeId: string;
    status?: number;
    severity?: number;
    overdue?: boolean;
  }): Observable<CorrectiveActionResponse[]> {
    if (this.authService.isDemoMode()) {
      const actions = this.demoActions.filter(action =>
        action.storeId === options.storeId
        && (options.status === undefined || action.status === options.status)
        && (options.severity === undefined || action.severity === options.severity)
        && (!options.overdue || this.isOverdue(action)));
      return of(structuredClone(actions)).pipe(delay(250));
    }
    let params = new HttpParams().set('storeId', options.storeId);
    if (options.status !== undefined) params = params.set('status', options.status);
    if (options.severity !== undefined) params = params.set('severity', options.severity);
    if (options.overdue !== undefined) params = params.set('overdue', options.overdue);
    return this.http.get<CorrectiveActionResponse[]>(`${this.apiBaseUrl}/api/actions`, { params })
      .pipe(catchError(error => this.handleError(error)));
  }

  getAction(id: string): Observable<CorrectiveActionResponse> {
    if (this.authService.isDemoMode()) {
      const action = this.demoActions.find(item => item.id === id);
      return action
        ? of(structuredClone(action)).pipe(delay(200))
        : this.demoNotFound('Corrective action not found.');
    }
    return this.http.get<CorrectiveActionResponse>(`${this.apiBaseUrl}/api/actions/${id}`)
      .pipe(catchError(error => this.handleError(error)));
  }

  assignAction(
    id: string,
    ownerUserId: string | null,
    dueDate: string,
    severity: Severity
  ): Observable<CorrectiveActionResponse> {
    if (this.authService.isDemoMode()) {
      const action = this.findDemoAction(id);
      if (!action) return this.demoNotFound('Corrective action not found.');
      if (action.status === CorrectiveActionStatus.Verified) {
        return throwError(() => ({ status: 409, message: 'Verified actions cannot be reassigned.' }));
      }
      const owner = ownerUserId
        ? this.demoMembers[action.storeId]?.find(member => member.id === ownerUserId)
        : null;
      if (ownerUserId && !owner) {
        return throwError(() => ({ status: 400, message: 'Select a member of this store.' }));
      }
      action.assignedToUserId = ownerUserId;
      action.assignedToDisplayName = owner?.displayName ?? null;
      action.dueDate = dueDate;
      action.severity = severity;
      action.updatedAt = new Date().toISOString();
      action.rowVersion = crypto.randomUUID();
      this.recordDemoAudit('CorrectiveAction', id, action.storeId, 'Assigned', {
        ownerUserId, dueDate, severity
      });
      return of(structuredClone(action)).pipe(delay(250));
    }
    return this.http.patch<CorrectiveActionResponse>(
      `${this.apiBaseUrl}/api/actions/${id}/assignment`,
      { ownerUserId, dueDate, severity }
    ).pipe(catchError(error => this.handleError(error)));
  }

  fixAction(id: string, notes: string, rowVersion: string): Observable<CorrectiveActionResponse> {
    if (this.authService.isDemoMode()) {
      const action = this.findDemoAction(id);
      if (!action) return this.demoNotFound('Corrective action not found.');
      action.status = CorrectiveActionStatus.Fixed;
      action.fixedByUserId = 'user-123';
      action.fixNotes = notes.trim();
      action.fixedAt = new Date().toISOString();
      action.updatedAt = action.fixedAt;
      action.rowVersion = crypto.randomUUID();
      this.recordDemoAudit('CorrectiveAction', id, action.storeId, 'Fixed', { notes: action.fixNotes });
      return of(structuredClone(action)).pipe(delay(250));
    }
    return this.http.post<CorrectiveActionResponse>(
      `${this.apiBaseUrl}/api/actions/${id}/fix`,
      { notes, rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  verifyAction(id: string, rowVersion: string): Observable<CorrectiveActionResponse> {
    if (this.authService.isDemoMode()) {
      const action = this.findDemoAction(id);
      if (!action) return this.demoNotFound('Corrective action not found.');
      if (action.fixedByUserId === 'user-123') {
        return throwError(() => ({ status: 403, message: 'A fixer cannot verify the same action.' }));
      }
      action.status = CorrectiveActionStatus.Verified;
      action.verifiedByUserId = 'manager-1';
      action.verifiedAt = new Date().toISOString();
      action.updatedAt = action.verifiedAt;
      action.rowVersion = crypto.randomUUID();
      this.recordDemoAudit('CorrectiveAction', id, action.storeId, 'Verified', {});
      return of(structuredClone(action)).pipe(delay(250));
    }
    return this.http.post<CorrectiveActionResponse>(
      `${this.apiBaseUrl}/api/actions/${id}/verify`,
      { rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  rejectAction(
    id: string,
    reason: string,
    rowVersion: string
  ): Observable<CorrectiveActionResponse> {
    if (this.authService.isDemoMode()) {
      const action = this.findDemoAction(id);
      if (!action) return this.demoNotFound('Corrective action not found.');
      action.status = CorrectiveActionStatus.Open;
      action.rejectionReason = reason.trim();
      action.fixedByUserId = null;
      action.fixedAt = null;
      action.updatedAt = new Date().toISOString();
      action.rowVersion = crypto.randomUUID();
      this.recordDemoAudit('CorrectiveAction', id, action.storeId, 'FixRejected', { reason });
      return of(structuredClone(action)).pipe(delay(250));
    }
    return this.http.post<CorrectiveActionResponse>(
      `${this.apiBaseUrl}/api/actions/${id}/reject`,
      { reason, rowVersion }
    ).pipe(catchError(error => this.handleError(error)));
  }

  getActionAudit(id: string): Observable<AuditEventResponse[]> {
    return this.getDemoOrApiAudit(id, `${this.apiBaseUrl}/api/actions/${id}/audit`);
  }

  getDashboard(storeId: string): Observable<DashboardSummaryResponse> {
    if (this.authService.isDemoMode()) {
      const actions = this.demoActions.filter(action => action.storeId === storeId);
      return of({
        openActions: actions.filter(action => action.status !== CorrectiveActionStatus.Verified).length,
        highSeverityActions: actions.filter(action =>
          action.status !== CorrectiveActionStatus.Verified && action.severity === Severity.High).length,
        overdueActions: actions.filter(action => this.isOverdue(action)).length,
        submittedInspections: this.demoInspections.filter(inspection =>
          inspection.storeId === storeId && inspection.status === InspectionStatus.Submitted).length
      }).pipe(delay(250));
    }
    return this.http.get<DashboardSummaryResponse>(
      `${this.apiBaseUrl}/api/dashboard/summary`,
      { params: new HttpParams().set('storeId', storeId) }
    ).pipe(catchError(error => this.handleError(error)));
  }

  getOverdueActions(storeId: string): Observable<DashboardActionResponse[]> {
    if (this.authService.isDemoMode()) {
      return of(this.demoActions
        .filter(action => action.storeId === storeId && this.isOverdue(action))
        .map(action => ({
          id: action.id,
          question: action.question,
          severity: action.severity,
          dueDate: action.dueDate,
          status: action.status,
          assignedToDisplayName: action.assignedToDisplayName
        }))).pipe(delay(250));
    }
    return this.http.get<DashboardActionResponse[]>(
      `${this.apiBaseUrl}/api/dashboard/overdue`,
      { params: new HttpParams().set('storeId', storeId) }
    ).pipe(catchError(error => this.handleError(error)));
  }

  private getDemoOrApiAudit(id: string, url: string): Observable<AuditEventResponse[]> {
    if (this.authService.isDemoMode()) {
      return of(structuredClone(this.demoAuditEvents
        .filter(event => event.entityId === id)
        .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)))).pipe(delay(200));
    }
    return this.http.get<AuditEventResponse[]>(url)
      .pipe(catchError(error => this.handleError(error)));
  }

  private handleError(error: HttpErrorResponse) {
    const messages: Record<number, string> = {
      401: 'Sign in to continue.',
      403: 'You do not have access to this record or action.',
      404: 'The requested record was not found.',
      409: 'The record changed or the requested transition is not allowed.'
    };
    const body = error.error && typeof error.error === 'object'
      ? error.error as ApiErrorResponse
      : {};
    const validationMessage = body.errors
      ? Object.values(body.errors).flat().find(message => typeof message === 'string')
      : undefined;
    const fallbackMessage = error.message.startsWith('Http failure response')
      ? messages[error.status] || 'Could not complete the request.'
      : error.message;
    return throwError(() => ({
      ...body,
      status: error.status,
      message: validationMessage || body.detail || body.message || body.title || fallbackMessage
    }));
  }

  private demoMe(): CurrentUserResponse {
    return {
      id: 'user-123',
      displayName: 'Jordan Davis',
      email: 'demo@example.com',
      entraRoles: ['BayCheck.Admin', 'BayCheck.Manager', 'BayCheck.Technician'],
      stores: this.demoStores.map(store => ({ ...store }))
    };
  }

  private createDemoTemplates(): TemplateResponse[] {
    const items = [
      ['Eyewash station is accessible and unobstructed', Severity.High],
      ['Fire extinguisher inspection tag is current', Severity.High],
      ['Vehicle lift inspection is current', Severity.High],
      ['Used oil and fluid containers are labeled and closed', Severity.Medium],
      ['Walkways are free of spills, cords, and obstructions', Severity.Medium],
      ['Emergency contacts and exits are clearly visible', Severity.Low]
    ] as const;
    return [{
      id: 'template-service-bay',
      name: 'Service Bay Safety Walk',
      description: 'A fictional checklist for demonstrating inspection and corrective-action workflows.',
      isActive: true,
      versions: [{
        id: 'template-version-1',
        version: 1,
        status: TemplateVersionStatus.Published,
        publishedAt: new Date(Date.now() - 30 * 86400000).toISOString(),
        rowVersion: 'demo-version-1',
        items: items.map(([question, severity], index) => ({
          id: `item-${index + 1}`,
          displayOrder: index + 1,
          question,
          instructions: index === 0 ? 'Confirm the station can be reached without moving equipment.' : null,
          responseType: ResponseType.PassFailNotApplicable,
          defaultSeverity: severity,
          requiresFailureNote: true,
          requiresFailureEvidence: false
        }))
      }]
    }];
  }

  private createDemoInspections(): InspectionResponse[] {
    const template = this.demoTemplates[0].versions[0];
    const submitted: InspectionResponse = {
      id: 'inspection-1042',
      storeId: 'store-north',
      templateVersionId: template.id,
      createdByDisplayName: 'Jordan Davis',
      status: InspectionStatus.Submitted,
      startedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
      submittedAt: new Date(Date.now() - 3.5 * 3600000).toISOString(),
      rowVersion: 'inspection-rv-1',
      answers: template.items.map((item, index) => ({
        id: `answer-1042-${index + 1}`,
        templateItemId: item.id,
        question: item.question,
        responseType: item.responseType,
        requiresFailureNote: item.requiresFailureNote,
        severity: item.defaultSeverity,
        displayOrder: item.displayOrder,
        passed: index === 0 ? false : true,
        notApplicable: false,
        note: index === 0 ? 'Parts cart is blocking the eyewash approach.' : null,
        correctiveActionId: index === 0 ? 'action-201' : null
      }))
    };
    const draft: InspectionResponse = {
      ...structuredClone(submitted),
      id: 'inspection-draft-1043',
      status: InspectionStatus.Draft,
      startedAt: new Date(Date.now() - 45 * 60000).toISOString(),
      submittedAt: null,
      rowVersion: 'inspection-rv-2',
      answers: template.items.map((item, index) => ({
        id: `answer-draft-${index + 1}`,
        templateItemId: item.id,
        question: item.question,
        responseType: item.responseType,
        requiresFailureNote: item.requiresFailureNote,
        severity: item.defaultSeverity,
        displayOrder: item.displayOrder,
        passed: index < 2 ? true : null,
        notApplicable: false,
        note: null,
        correctiveActionId: null
      }))
    };
    return [draft, submitted];
  }

  private createDemoActions(): CorrectiveActionResponse[] {
    const now = Date.now();
    return [
      {
        id: 'action-201',
        storeId: 'store-north',
        inspectionId: 'inspection-1042',
        inspectionAnswerId: 'answer-1042-1',
        question: 'Eyewash station is accessible and unobstructed',
        failureNote: 'Parts cart is blocking the eyewash approach.',
        status: CorrectiveActionStatus.Fixed,
        severity: Severity.High,
        dueDate: this.isoDate(now + 86400000),
        assignedToUserId: 'user-123',
        assignedToDisplayName: 'Jordan Davis',
        fixedByUserId: 'technician-2',
        fixNotes: 'Relocated the cart and marked the floor keep-clear zone.',
        verifiedByUserId: null,
        createdAt: new Date(now - 3 * 3600000).toISOString(),
        updatedAt: new Date(now - 3600000).toISOString(),
        fixedAt: new Date(now - 3600000).toISOString(),
        verifiedAt: null,
        rowVersion: 'action-rv-1'
      },
      {
        id: 'action-189',
        storeId: 'store-north',
        inspectionId: 'inspection-1038',
        inspectionAnswerId: 'answer-1038-4',
        question: 'Used oil and fluid containers are labeled and closed',
        failureNote: 'Container labels are faded and one lid is missing.',
        status: CorrectiveActionStatus.Open,
        severity: Severity.Medium,
        dueDate: this.isoDate(now - 2 * 86400000),
        assignedToUserId: 'user-123',
        assignedToDisplayName: 'Jordan Davis',
        createdAt: new Date(now - 4 * 86400000).toISOString(),
        updatedAt: new Date(now - 4 * 86400000).toISOString(),
        rowVersion: 'action-rv-2'
      },
      {
        id: 'action-177',
        storeId: 'store-downtown',
        inspectionId: 'inspection-1024',
        inspectionAnswerId: 'answer-1024-2',
        question: 'Fire extinguisher inspection tag is current',
        failureNote: 'Tag expired last month.',
        status: CorrectiveActionStatus.Verified,
        severity: Severity.High,
        dueDate: this.isoDate(now - 5 * 86400000),
        assignedToUserId: 'tech-4',
        assignedToDisplayName: 'Taylor Morgan',
        fixedByUserId: 'tech-4',
        verifiedByUserId: 'manager-1',
        fixNotes: 'Inspection completed and current tag installed.',
        createdAt: new Date(now - 8 * 86400000).toISOString(),
        updatedAt: new Date(now - 4 * 86400000).toISOString(),
        fixedAt: new Date(now - 5 * 86400000).toISOString(),
        verifiedAt: new Date(now - 4 * 86400000).toISOString(),
        rowVersion: 'action-rv-3'
      }
    ];
  }

  private createDemoAuditEvents(): AuditEventResponse[] {
    return [
      {
        id: 1,
        storeId: 'store-north',
        entityType: 'Inspection',
        entityId: 'inspection-1042',
        action: 'Submitted',
        actorUserId: 'user-123',
        summaryJson: JSON.stringify({ failedItems: 1 }),
        occurredAt: new Date(Date.now() - 3.5 * 3600000).toISOString()
      },
      {
        id: 2,
        storeId: 'store-north',
        entityType: 'CorrectiveAction',
        entityId: 'action-201',
        action: 'Fixed',
        actorUserId: 'technician-2',
        summaryJson: JSON.stringify({ notes: 'Relocated the cart and marked the floor keep-clear zone.' }),
        occurredAt: new Date(Date.now() - 3600000).toISOString()
      }
    ];
  }

  private recordDemoAudit(
    entityType: string,
    entityId: string,
    storeId: string,
    action: string,
    summary: Record<string, unknown>
  ): void {
    this.demoAuditEvents.push({
      id: this.nextAuditId++,
      storeId,
      entityType,
      entityId,
      action,
      actorUserId: this.authService.account()?.actorUserId ?? 'demo-user',
      summaryJson: JSON.stringify(summary),
      occurredAt: new Date().toISOString()
    });
  }

  private findDemoAction(id: string): CorrectiveActionResponse | undefined {
    return this.demoActions.find(action => action.id === id);
  }

  private demoNotFound<T>(message: string): Observable<T> {
    return throwError(() => ({ status: 404, message }));
  }

  private isOverdue(action: CorrectiveActionResponse): boolean {
    return action.status !== CorrectiveActionStatus.Verified
      && action.dueDate < this.isoDate(Date.now());
  }

  private defaultDueDate(severity: number): string {
    return this.isoDate(Date.now() + (severity === Severity.High ? 1 : severity === Severity.Medium ? 7 : 14) * 86400000);
  }

  private isoDate(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
  }
}
