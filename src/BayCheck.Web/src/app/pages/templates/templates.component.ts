import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { ResponseType, Severity, TemplateResponse, TemplateVersionResponse, TemplateVersionStatus } from '../../core/models';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './templates.component.html',
  styleUrl: './templates.component.scss'
})
export class TemplatesComponent implements OnInit {
  templates: TemplateResponse[] = [];
  loading = true;
  error: string | null = null;
  actionError: string | null = null;
  showCreate = false;
  creating = false;
  publishingId: string | null = null;
  templateName = '';
  description = '';
  items = [this.newItem()];
  editing: { templateId: string; version: TemplateVersionResponse; canEditDetails: boolean } | null = null;
  TemplateVersionStatus = TemplateVersionStatus;
  Severity = Severity;
  ResponseType = ResponseType;

  constructor(
    private readonly api: BayCheckApiService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = null;
    this.api.getTemplates().pipe(
      switchMap(templates => templates.length
        ? forkJoin(templates.map(template =>
            this.api.getTemplateVersions(template.id).pipe(map(versions => ({ ...template, versions })))))
        : of([]))
    ).subscribe({
      next: templates => {
        this.templates = templates;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load inspection templates.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  addItem(): void {
    this.items.push(this.newItem());
  }

  removeItem(index: number): void {
    if (this.items.length > 1) this.items.splice(index, 1);
  }

  startCreate(): void {
    this.editing = null;
    this.templateName = '';
    this.description = '';
    this.items = [this.newItem()];
    this.actionError = null;
    this.showCreate = !this.showCreate;
  }

  editDraft(template: TemplateResponse, version: TemplateVersionResponse): void {
    this.editing = { templateId: template.id, version, canEditDetails: template.versions.length === 1 };
    this.templateName = template.name;
    this.description = template.description ?? '';
    this.items = version.items.map(item => ({
      question: item.question,
      instructions: item.instructions ?? '',
      severity: item.defaultSeverity,
      responseType: item.responseType,
      requiresFailureNote: item.requiresFailureNote,
      requiresFailureEvidence: item.requiresFailureEvidence
    }));
    this.actionError = null;
    this.showCreate = true;
  }

  create(): void {
    if (this.creating) return;
    const name = this.templateName.trim();
    const description = this.description.trim();
    if (((!this.editing || this.editing.canEditDetails) && (!name || name.length > 200 || description.length > 1000))
      || this.items.some(item => !item.question.trim() || item.question.trim().length > 500
        || item.instructions.trim().length > 2000)) {
      this.actionError = 'Enter a template name and a question for each item within the field limits.';
      return;
    }

    this.creating = true;
    this.actionError = null;
    const items = this.items.map((item, index) => ({
        displayOrder: index + 1,
        question: item.question.trim(),
        instructions: item.instructions.trim() || null,
        responseType: item.responseType,
        defaultSeverity: item.severity,
        requiresFailureNote: item.requiresFailureNote,
        requiresFailureEvidence: item.requiresFailureEvidence
      }));
    const request: Observable<TemplateResponse | TemplateVersionResponse> = this.editing
      ? this.api.updateTemplateDraft(this.editing.templateId, this.editing.version.id, {
          items, rowVersion: this.editing.version.rowVersion,
          ...(this.editing.canEditDetails ? { name, description: description || null } : {})
        })
      : this.api.createTemplate({ name, description: description || null, items });
    request.subscribe({
      next: () => {
        this.creating = false;
        this.showCreate = false;
        this.editing = null;
        this.templateName = '';
        this.description = '';
        this.items = [this.newItem()];
        this.load();
        this.cdr.detectChanges();
      },
      error: error => {
        this.actionError = error.message || 'Could not save the template draft.';
        this.creating = false;
        this.cdr.detectChanges();
      }
    });
  }

  publish(template: TemplateResponse, version: TemplateVersionResponse): void {
    if (this.publishingId) return;
    this.publishingId = version.id;
    this.actionError = null;
    this.api.publishTemplateVersion(template.id, version.id, version.rowVersion).subscribe({
      next: () => {
        this.publishingId = null;
        this.load();
        this.cdr.detectChanges();
      },
      error: error => {
        this.actionError = error.message || 'Could not publish the template.';
        this.publishingId = null;
        this.cdr.detectChanges();
      }
    });
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  statusLabel(status: number): string {
    return TemplateVersionStatus[status] ?? 'Unknown';
  }

  private newItem(): {
    question: string; instructions: string; severity: Severity | number; responseType: ResponseType | number;
    requiresFailureNote: boolean; requiresFailureEvidence: boolean
  } {
    return { question: '', instructions: '', severity: Severity.Medium, responseType: ResponseType.PassFail,
      requiresFailureNote: true, requiresFailureEvidence: false };
  }
}
