import { signal } from '@angular/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BayCheckApiService } from './baycheck-api.service';
import { AuthService } from './auth.service';
import { CorrectiveActionStatus, InspectionStatus, ResponseType, Severity, TemplateVersionStatus } from '../core/models';
import { bayCheckApiBaseUrl } from '../core/msal-config';

describe('BayCheckApiService demo mode', () => {
  it('creates one corrective action per failed answer without calling the live API', async () => {
    const get = vi.fn();
    const post = vi.fn();
    const auth = {
      isDemoMode: () => true,
      account: signal({
        name: 'Jordan Davis',
        username: 'demo@example.com',
        roles: ['BayCheck.Admin', 'BayCheck.Manager', 'BayCheck.Technician'],
        actorUserId: 'user-123'
      })
    } as unknown as AuthService;
    const service = new BayCheckApiService(
      { get, post } as unknown as HttpClient,
      auth
    );

    const templates = await firstValueFrom(service.getTemplates());
    const version = templates[0].versions[0];
    const inspection = await firstValueFrom(
      service.createInspection('store-north', version.id)
    );
    const answers = inspection.answers.map((answer, index) => ({
      templateItemId: answer.templateItemId,
      passed: index === 0 ? false : true,
      notApplicable: false,
      note: index === 0 ? 'Eyewash access is blocked.' : null
    }));
    const saved = await firstValueFrom(service.saveInspectionAnswers(inspection.id, answers, inspection.rowVersion));
    const submitted = await firstValueFrom(
      service.submitInspection(saved.id, saved.rowVersion)
    );
    const actions = await firstValueFrom(service.getActions({ storeId: 'store-north' }));
    const createdAction = actions.find(action => action.inspectionAnswerId === submitted.answers[0].id);

    expect(submitted.status).toBe(InspectionStatus.Submitted);
    expect(createdAction).toMatchObject({
      question: inspection.answers[0].question,
      severity: Severity.High,
      status: CorrectiveActionStatus.Open
    });

    expect(get).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('blocks verification by the user who fixed the action', async () => {
    const auth = {
      isDemoMode: () => true,
      account: signal({
        name: 'Jordan Davis',
        username: 'demo@example.com',
        roles: ['BayCheck.Manager'],
        actorUserId: 'user-123'
      })
    } as unknown as AuthService;
    const service = new BayCheckApiService(
      {} as HttpClient,
      auth
    );
    const action = await firstValueFrom(service.assignAction(
      'action-189',
      'user-123',
      '2027-01-01',
      Severity.Medium
    ));
    const fixed = await firstValueFrom(service.fixAction(
      action.id,
      'Replaced the labels and missing lid.',
      action.rowVersion
    ));

    await expect(firstValueFrom(service.verifyAction(fixed.id, fixed.rowVersion)))
      .rejects.toMatchObject({ status: 403 });
  });

  it('rejects stale answer saves and submission in demo mode', async () => {
    const auth = { isDemoMode: () => true, account: signal({ actorUserId: 'user-123' }) } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);
    const templates = await firstValueFrom(service.getTemplates());
    const inspection = await firstValueFrom(service.createInspection('store-north', templates[0].versions[0].id));
    const answers = inspection.answers.map(answer => ({
      templateItemId: answer.templateItemId, passed: true, notApplicable: false, note: null
    }));
    const saved = await firstValueFrom(service.saveInspectionAnswers(inspection.id, answers, inspection.rowVersion));

    await expect(firstValueFrom(service.saveInspectionAnswers(inspection.id, answers, inspection.rowVersion)))
      .rejects.toMatchObject({ status: 409 });
    await expect(firstValueFrom(service.submitInspection(inspection.id, inspection.rowVersion)))
      .rejects.toMatchObject({ status: 409 });

    const submitted = await firstValueFrom(service.submitInspection(inspection.id, saved.rowVersion));
    await expect(firstValueFrom(service.saveInspectionAnswers(inspection.id, answers, submitted.rowVersion)))
      .rejects.toMatchObject({ status: 409 });
  });

  it('allows a failed checklist item without a note when the template says it is optional', async () => {
    const auth = { isDemoMode: () => true, account: signal({ actorUserId: 'user-123' }) } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);
    const template = await firstValueFrom(service.createTemplate({
      name: 'Optional notes',
      description: null,
      items: [{
        displayOrder: 1,
        question: 'Is the bay clear?',
        instructions: null,
        responseType: ResponseType.PassFail,
        defaultSeverity: Severity.Medium,
        requiresFailureNote: false,
        requiresFailureEvidence: false
      }]
    }));
    const draft = template.versions[0];
    await firstValueFrom(service.publishTemplateVersion(template.id, draft.id, draft.rowVersion));
    const inspection = await firstValueFrom(service.createInspection('store-north', draft.id));
    const saved = await firstValueFrom(service.saveInspectionAnswers(inspection.id, [{
      templateItemId: inspection.answers[0].templateItemId,
      passed: false,
      notApplicable: false,
      note: null
    }], inspection.rowVersion));

    const submitted = await firstValueFrom(service.submitInspection(saved.id, saved.rowVersion));

    expect(submitted.status).toBe(InspectionStatus.Submitted);
  });

  it('rejects file-evidence requirements that the demo cannot collect', async () => {
    const auth = { isDemoMode: () => true } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);

    await expect(firstValueFrom(service.createTemplate({
      name: 'Evidence checklist',
      description: null,
      items: [{
        displayOrder: 1,
        question: 'Is the bay clear?',
        instructions: null,
        responseType: ResponseType.PassFail,
        defaultSeverity: Severity.Medium,
        requiresFailureNote: true,
        requiresFailureEvidence: true
      }]
    }))).rejects.toMatchObject({ status: 400 });
  });

  it('creates a draft template that becomes available for inspections after publishing', async () => {
    const auth = { isDemoMode: () => true } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);
    const template = await firstValueFrom(service.createTemplate({
      name: 'Equipment check',
      description: null,
      items: [{
        displayOrder: 1,
        question: 'Is the equipment safe?',
        instructions: null,
        responseType: ResponseType.PassFail,
        defaultSeverity: Severity.High,
        requiresFailureNote: true,
        requiresFailureEvidence: false
      }]
    }));

    expect(template.versions[0].status).toBe(TemplateVersionStatus.Draft);
    const before = await firstValueFrom(service.getTemplates());
    expect(before.find(item => item.id === template.id)?.versions).toEqual([]);
    await firstValueFrom(service.publishTemplateVersion(
      template.id,
      template.versions[0].id,
      template.versions[0].rowVersion
    ));
    const after = await firstValueFrom(service.getTemplates());
    expect(after.find(item => item.id === template.id)?.versions[0].status)
      .toBe(TemplateVersionStatus.Published);
  });

  it('edits drafts and enforces each published item response type', async () => {
    const auth = { isDemoMode: () => true, account: signal({ actorUserId: 'user-123' }) } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);
    const item = {
      displayOrder: 1, question: 'Required?', instructions: null, responseType: ResponseType.PassFail,
      defaultSeverity: Severity.High, requiresFailureNote: true, requiresFailureEvidence: false
    };
    const template = await firstValueFrom(service.createTemplate({
      name: 'Response type test', description: null, items: [item]
    }));
    const draft = template.versions[0];
    const request = {
      rowVersion: draft.rowVersion,
      items: [{ ...item, question: 'Corrected?' }, {
        ...item, displayOrder: 2, question: 'Optional?', responseType: ResponseType.PassFailNotApplicable
      }]
    };
    const updated = await firstValueFrom(service.updateTemplateDraft(template.id, draft.id, request));
    await expect(firstValueFrom(service.updateTemplateDraft(template.id, draft.id, request)))
      .rejects.toMatchObject({ status: 409 });
    await firstValueFrom(service.publishTemplateVersion(template.id, draft.id, updated.rowVersion));
    await expect(firstValueFrom(service.updateTemplateDraft(template.id, draft.id, {
      ...request, rowVersion: updated.rowVersion
    }))).rejects.toMatchObject({ status: 409 });
    const inspection = await firstValueFrom(service.createInspection('store-north', draft.id));
    expect(inspection.answers.map(answer => answer.responseType))
      .toEqual([ResponseType.PassFail, ResponseType.PassFailNotApplicable]);
    await expect(firstValueFrom(service.saveInspectionAnswers(inspection.id, [{
      templateItemId: inspection.answers[0].templateItemId, passed: null, notApplicable: true, note: null
    }], inspection.rowVersion))).rejects.toMatchObject({ status: 400 });
    const saved = await firstValueFrom(service.saveInspectionAnswers(inspection.id, [
      { templateItemId: inspection.answers[0].templateItemId, passed: true, notApplicable: false, note: null },
      { templateItemId: inspection.answers[1].templateItemId, passed: null, notApplicable: true, note: null }
    ], inspection.rowVersion));
    const submitted = await firstValueFrom(service.submitInspection(saved.id, saved.rowVersion));
    expect(submitted.status).toBe(InspectionStatus.Submitted);
  });

  it('assigns the selected store member instead of the current user', async () => {
    const auth = {
      isDemoMode: () => true,
      account: signal({ actorUserId: 'user-123' })
    } as unknown as AuthService;
    const service = new BayCheckApiService({} as HttpClient, auth);
    const members = await firstValueFrom(service.getStoreMembers('store-north'));
    const technician = members.find(member => member.id === 'technician-2')!;

    const action = await firstValueFrom(service.assignAction(
      'action-189', technician.id, '2027-01-01', Severity.High
    ));

    expect(action.assignedToUserId).toBe(technician.id);
    expect(action.assignedToDisplayName).toBe(technician.displayName);
    await expect(firstValueFrom(service.assignAction(
      action.id, 'tech-4', '2027-01-01', Severity.High
    ))).rejects.toMatchObject({ status: 400 });
  });
});

describe('BayCheckApiService live administration', () => {
  it('surfaces API problem details instead of the generic HTTP status message', async () => {
    const http = {
      get: vi.fn(() => throwError(() => new HttpErrorResponse({
        error: {
          title: 'Failure evidence is not supported',
          detail: 'Choose a checklist version that does not require file evidence.'
        },
        status: 409,
        statusText: 'Conflict'
      })))
    };
    const auth = { isDemoMode: () => false } as unknown as AuthService;
    const service = new BayCheckApiService(http as unknown as HttpClient, auth);

    await expect(firstValueFrom(service.getMe())).rejects.toMatchObject({
      status: 409,
      message: 'Choose a checklist version that does not require file evidence.'
    });
  });

  it('uses the store-scoped member endpoint and template create/publish contracts', async () => {
    const http = {
      get: vi.fn(() => of([])),
      post: vi.fn(() => of({})),
      put: vi.fn(() => of({})),
      patch: vi.fn(() => of({}))
    };
    const auth = { isDemoMode: () => false } as unknown as AuthService;
    const service = new BayCheckApiService(http as unknown as HttpClient, auth);
    const request = {
      name: 'Safety checklist',
      description: null,
      items: [{
        displayOrder: 1,
        question: 'Is the bay clear?',
        instructions: null,
        responseType: ResponseType.PassFail,
        defaultSeverity: Severity.High,
        requiresFailureNote: true,
        requiresFailureEvidence: false
      }]
    };

    await firstValueFrom(service.getStoreMembers('store-id'));
    await firstValueFrom(service.getTemplateVersions('template-id'));
    await firstValueFrom(service.createTemplate(request));
    await firstValueFrom(service.updateTemplateDraft('template-id', 'version-id', {
      items: request.items, rowVersion: 'row-version'
    }));
    await firstValueFrom(service.publishTemplateVersion('template-id', 'version-id', 'row-version'));
    await firstValueFrom(service.assignAction('action-id', 'user-id', '2027-01-01', Severity.High));
    await firstValueFrom(service.saveInspectionAnswers('inspection-id', [], 'inspection-version'));

    expect(http.get).toHaveBeenCalledWith(`${bayCheckApiBaseUrl}/api/stores/store-id/members`);
    expect(http.get).toHaveBeenCalledWith(`${bayCheckApiBaseUrl}/api/templates/template-id/versions`);
    expect(http.post).toHaveBeenCalledWith(`${bayCheckApiBaseUrl}/api/templates`, request);
    expect(http.put).toHaveBeenCalledWith(
      `${bayCheckApiBaseUrl}/api/templates/template-id/versions/version-id`,
      { items: request.items, rowVersion: 'row-version' }
    );
    expect(http.post).toHaveBeenCalledWith(
      `${bayCheckApiBaseUrl}/api/templates/template-id/versions/version-id/publish`,
      { rowVersion: 'row-version' }
    );
    expect(http.patch).toHaveBeenCalledWith(
      `${bayCheckApiBaseUrl}/api/actions/action-id/assignment`,
      { ownerUserId: 'user-id', dueDate: '2027-01-01', severity: Severity.High }
    );
    expect(http.put).toHaveBeenCalledWith(
      `${bayCheckApiBaseUrl}/api/inspections/inspection-id/answers`,
      { answers: [], rowVersion: 'inspection-version' }
    );
  });
});
