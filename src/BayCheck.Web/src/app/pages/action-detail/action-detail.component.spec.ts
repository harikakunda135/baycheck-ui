import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BayCheckRole, CorrectiveActionStatus, Severity } from '../../core/models';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { RoleService } from '../../services/role.service';
import { ActionDetailComponent } from './action-detail.component';

describe('ActionDetailComponent', () => {
  const action = {
    id: 'action-1',
    storeId: 'store-1',
    inspectionId: 'inspection-1',
    inspectionAnswerId: 'answer-1',
    question: 'Is the bay clear?',
    status: CorrectiveActionStatus.Open,
    severity: Severity.High,
    dueDate: '2027-01-01',
    assignedToUserId: 'admin',
    assignedToDisplayName: 'Admin',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    rowVersion: 'version'
  };
  const api = {
    getAction: vi.fn(() => of(action)),
    getActionAudit: vi.fn(() => of([])),
    getMe: vi.fn(() => of({
      id: 'admin',
      displayName: 'Admin',
      email: 'admin@example.com',
      entraRoles: ['BayCheck.Admin'],
      stores: [{ id: 'store-1', name: 'Store', code: 'STORE', role: BayCheckRole.Admin }]
    })),
    getStoreMembers: vi.fn(() => of([
      { id: 'admin', displayName: 'Admin', role: BayCheckRole.Admin },
      { id: 'tech', displayName: 'Technician', role: BayCheckRole.Technician }
    ])),
    assignAction: vi.fn(() => of({ ...action, assignedToUserId: 'tech', assignedToDisplayName: 'Technician' }))
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [ActionDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'action-1' } } } },
        { provide: BayCheckApiService, useValue: api },
        { provide: RoleService, useValue: { isManager: () => true } }
      ]
    }).compileComponents();
  });

  it('lets an admin assign an active store member with numeric severity', async () => {
    const fixture = TestBed.createComponent(ActionDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const owner = element.querySelector('select') as HTMLSelectElement;
    expect(owner.textContent).toContain('Technician');
    expect(element.textContent).not.toContain('current demo user');

    owner.value = 'tech';
    owner.dispatchEvent(new Event('change'));
    const severity = element.querySelectorAll('select')[1] as HTMLSelectElement;
    severity.selectedIndex = 1;
    severity.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const save = Array.from(element.querySelectorAll('button'))
      .find(button => button.textContent?.includes('Save assignment'));
    expect(save).toBeDefined();
    save!.click();

    expect(api.assignAction).toHaveBeenCalledWith('action-1', 'tech', '2027-01-01', Severity.Medium);
  });

  it('does not offer manager assignment to a technician store member', async () => {
    api.getMe.mockReturnValueOnce(of({
      id: 'admin',
      displayName: 'Admin',
      email: 'admin@example.com',
      entraRoles: ['BayCheck.Admin'],
      stores: [{ id: 'store-1', name: 'Store', code: 'STORE', role: BayCheckRole.Technician }]
    }));
    const fixture = TestBed.createComponent(ActionDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Save assignment');
    expect(api.getStoreMembers).not.toHaveBeenCalled();
  });
});
