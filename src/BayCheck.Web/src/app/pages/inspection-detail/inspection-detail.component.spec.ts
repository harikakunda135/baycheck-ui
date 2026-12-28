import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InspectionStatus, ResponseType, Severity } from '../../core/models';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { InspectionDetailComponent } from './inspection-detail.component';

describe('InspectionDetailComponent', () => {
  it('only offers N/A for items that permit it', async () => {
    await TestBed.configureTestingModule({
      imports: [InspectionDetailComponent],
      providers: [provideRouter([]), { provide: BayCheckApiService, useValue: {} }]
    }).compileComponents();
    const fixture = TestBed.createComponent(InspectionDetailComponent);
    const component = fixture.componentInstance;
    component.loading = false;
    component.inspection = {
      id: 'inspection', storeId: 'store', templateVersionId: 'version', createdByDisplayName: 'Demo',
      status: InspectionStatus.Draft, startedAt: '2027-01-01', rowVersion: 'token',
      answers: [
        { id: 'a', templateItemId: 'a', question: 'Required?', responseType: ResponseType.PassFail,
          requiresFailureNote: true, severity: Severity.High, displayOrder: 1, passed: false,
          notApplicable: false, note: null },
        { id: 'b', templateItemId: 'b', question: 'Optional?', responseType: ResponseType.PassFailNotApplicable,
          requiresFailureNote: false, severity: Severity.High, displayOrder: 2, passed: false,
          notApplicable: false, note: null }
      ]
    };
    fixture.detectChanges();
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('.check-item');
    expect(items[0].textContent).not.toContain('N/A');
    expect(items[1].textContent).toContain('N/A');
    expect(items[0].textContent).toContain('*');
    expect(items[1].textContent).toContain('(optional)');
    component.setResult(component.inspection.answers[0], 'na');
    expect(component.inspection.answers[0].notApplicable).toBe(false);
  });
});
