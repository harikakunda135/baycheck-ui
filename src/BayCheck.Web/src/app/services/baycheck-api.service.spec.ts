import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { BayCheckApiService } from './baycheck-api.service';
import { AuthService } from './auth.service';
import { CorrectiveActionStatus, InspectionStatus, Severity } from '../core/models';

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
    const saved = await firstValueFrom(service.saveInspectionAnswers(inspection.id, answers));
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
});
