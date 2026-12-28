import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ResponseType, Severity, TemplateVersionStatus } from '../../core/models';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { TemplatesComponent } from './templates.component';

describe('TemplatesComponent', () => {
  const version = {
    id: 'version-1',
    version: 1,
    status: TemplateVersionStatus.Draft,
    rowVersion: 'row-version',
    items: [{
      id: 'item-1', displayOrder: 1, question: 'Original?', instructions: null,
      responseType: ResponseType.PassFail, defaultSeverity: Severity.High,
      requiresFailureNote: false, requiresFailureEvidence: true
    }]
  };
  const template = { id: 'template-1', name: 'Draft', isActive: true, versions: [] };
  const api = {
    getTemplates: vi.fn(() => of([template])),
    getTemplateVersions: vi.fn(() => of([version])),
    createTemplate: vi.fn(() => of({ ...template, versions: [version] })),
    updateTemplateDraft: vi.fn(() => of(version)),
    publishTemplateVersion: vi.fn(() => of({ ...version, status: TemplateVersionStatus.Published }))
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [TemplatesComponent],
      providers: [{ provide: BayCheckApiService, useValue: api }]
    }).compileComponents();
  });

  it('shows drafts and publishes with their concurrency token', async () => {
    const fixture = TestBed.createComponent(TemplatesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Draft');
    const publish = Array.from(element.querySelectorAll('button'))
      .find(button => button.textContent?.includes('Publish'));
    expect(publish).toBeDefined();
    publish!.click();
    expect(api.publishTemplateVersion).toHaveBeenCalledWith('template-1', 'version-1', 'row-version');
  });

  it('validates questions and saves a draft with numeric enum values', () => {
    const fixture = TestBed.createComponent(TemplatesComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.templateName = 'New checklist';
    component.create();
    expect(api.createTemplate).not.toHaveBeenCalled();
    expect(component.actionError).toContain('question');

    component.items[0].question = 'Is the bay clear?';
    component.items[0].severity = Severity.High;
    component.create();
    expect(api.createTemplate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'New checklist',
      items: [expect.objectContaining({
        question: 'Is the bay clear?',
        defaultSeverity: Severity.High,
        responseType: ResponseType.PassFail
      })]
    }));
  });

  it('edits an existing draft using its token and preserves item settings', () => {
    const fixture = TestBed.createComponent(TemplatesComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.editDraft({ ...template, versions: [version] }, version);
    component.items[0].question = 'Corrected?';
    component.templateName = 'Corrected checklist';
    component.create();
    expect(api.updateTemplateDraft).toHaveBeenCalledWith('template-1', 'version-1', {
      rowVersion: 'row-version',
      name: 'Corrected checklist',
      description: null,
      items: [expect.objectContaining({
        question: 'Corrected?', requiresFailureNote: false, requiresFailureEvidence: true
      })]
    });
  });
});
