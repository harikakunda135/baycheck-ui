import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, switchMap } from 'rxjs';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import {
  AuditEventResponse,
  InspectionAnswerResponse,
  InspectionResponse,
  InspectionStatus,
  ResponseType,
  Severity
} from '../../core/models';

@Component({
  selector: 'app-inspection-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './inspection-detail.component.html',
  styleUrl: './inspection-detail.component.scss'
})
export class InspectionDetailComponent implements OnInit {
  inspection: InspectionResponse | null = null;
  auditEvents: AuditEventResponse[] = [];
  loading = true;
  saving = false;
  error: string | null = null;
  actionError: string | null = null;
  hasConflict = false;
  InspectionStatus = InspectionStatus;
  Severity = Severity;
  ResponseType = ResponseType;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: BayCheckApiService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.load(id);
  }

  load(id: string): void {
    this.loading = true;
    this.error = null;
    this.actionError = null;
    this.hasConflict = false;
    forkJoin({
      inspection: this.api.getInspection(id),
      audit: this.api.getInspectionAudit(id)
    }).subscribe({
      next: ({ inspection, audit }) => {
        this.inspection = inspection;
        this.auditEvents = audit;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load the inspection.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  setResult(answer: InspectionAnswerResponse, result: 'pass' | 'fail' | 'na'): void {
    if (result === 'na' && answer.responseType !== ResponseType.PassFailNotApplicable) return;
    answer.notApplicable = result === 'na';
    answer.passed = result === 'na' ? null : result === 'pass';
  }

  isSelected(answer: InspectionAnswerResponse, result: 'pass' | 'fail' | 'na'): boolean {
    if (result === 'na') return answer.notApplicable;
    return !answer.notApplicable && answer.passed === (result === 'pass');
  }

  saveDraft(submitAfterSave = false): void {
    if (!this.inspection || this.saving) return;
    if (this.inspection.answers.some(answer =>
      answer.notApplicable && answer.responseType !== ResponseType.PassFailNotApplicable)) {
      this.actionError = 'Choose pass or fail for checklist items that do not allow N/A.';
      return;
    }
    const unanswered = this.inspection.answers.find(answer =>
      submitAfterSave && !answer.notApplicable && answer.passed === null);
    if (unanswered) {
      this.actionError = `Answer “${unanswered.question}” before submitting.`;
      return;
    }
    const missingFailureNote = this.inspection.answers.find(answer =>
      submitAfterSave
      && answer.passed === false
      && answer.requiresFailureNote !== false
      && !answer.note?.trim());
    if (missingFailureNote) {
      this.actionError = `Add a failure note for “${missingFailureNote.question}”.`;
      return;
    }

    const answers = this.inspection.answers.map(answer => ({
      templateItemId: answer.templateItemId,
      passed: answer.passed,
      notApplicable: answer.notApplicable,
      note: answer.note?.trim() || null
    }));
    this.saving = true;
    this.actionError = null;
    this.hasConflict = false;
    const request = this.api.saveInspectionAnswers(this.inspection.id, answers, this.inspection.rowVersion);
    request.pipe(
      switchMap(saved => submitAfterSave
        ? this.api.submitInspection(saved.id, saved.rowVersion)
        : [saved])
    ).subscribe({
      next: inspection => {
        this.inspection = inspection;
        this.saving = false;
        this.api.getInspectionAudit(inspection.id).subscribe({
          next: audit => {
            this.auditEvents = audit;
            this.cdr.detectChanges();
          }
        });
        this.cdr.detectChanges();
      },
      error: error => {
        this.actionError = error.message || 'Could not save the inspection.';
        this.hasConflict = error.status === 409;
        this.saving = false;
        this.cdr.detectChanges();
      }
    });
  }

  completedCount(): number {
    return this.inspection?.answers.filter(answer =>
      answer.notApplicable || answer.passed !== null).length ?? 0;
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  auditSummary(event: AuditEventResponse): string | null {
    if (!event.summaryJson) return null;
    try {
      const summary = JSON.parse(event.summaryJson) as Record<string, unknown>;
      const failedItems = summary['FailedItems'] ?? summary['failedItems'];
      return typeof failedItems === 'number'
        ? `${failedItems} corrective action${failedItems === 1 ? '' : 's'} created`
        : null;
    } catch {
      return null;
    }
  }
}
