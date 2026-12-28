import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { RoleService } from '../../services/role.service';
import {
  AuditEventResponse,
  CorrectiveActionResponse,
  CorrectiveActionStatus,
  Severity
} from '../../core/models';

@Component({
  selector: 'app-action-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './action-detail.component.html',
  styleUrl: './action-detail.component.scss'
})
export class ActionDetailComponent implements OnInit {
  action: CorrectiveActionResponse | null = null;
  auditEvents: AuditEventResponse[] = [];
  currentUserId: string | null = null;
  loading = true;
  working = false;
  error: string | null = null;
  actionError: string | null = null;
  fixNotes = '';
  rejectionReason = '';
  assignmentDueDate = '';
  assignmentSeverity = Severity.Medium;
  CorrectiveActionStatus = CorrectiveActionStatus;
  Severity = Severity;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly api: BayCheckApiService,
    public roleService: RoleService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.load(id);
  }

  load(id: string): void {
    this.loading = true;
    forkJoin({
      action: this.api.getAction(id),
      audit: this.api.getActionAudit(id),
      me: this.api.getMe()
    }).subscribe({
      next: ({ action, audit, me }) => {
        this.action = action;
        this.auditEvents = audit;
        this.currentUserId = me.id;
        this.assignmentDueDate = action.dueDate;
        this.assignmentSeverity = action.severity as Severity;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load the corrective action.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  canFix(): boolean {
    return Boolean(
      this.action
      && this.action.status === CorrectiveActionStatus.Open
      && this.action.assignedToUserId === this.currentUserId
    );
  }

  assign(): void {
    if (!this.action || this.working) return;
    this.perform(this.api.assignAction(
      this.action.id,
      this.currentUserId,
      this.assignmentDueDate,
      this.assignmentSeverity
    ));
  }

  fix(): void {
    if (!this.action || !this.fixNotes.trim() || this.working) {
      if (!this.fixNotes.trim()) this.actionError = 'Describe what was repaired before submitting.';
      return;
    }
    this.perform(this.api.fixAction(this.action.id, this.fixNotes, this.action.rowVersion));
  }

  verify(): void {
    if (!this.action || this.working) return;
    this.perform(this.api.verifyAction(this.action.id, this.action.rowVersion));
  }

  reject(): void {
    if (!this.action || !this.rejectionReason.trim() || this.working) {
      if (!this.rejectionReason.trim()) this.actionError = 'Explain why the fix cannot be verified.';
      return;
    }
    this.perform(this.api.rejectAction(
      this.action.id,
      this.rejectionReason,
      this.action.rowVersion
    ));
  }

  statusLabel(status: number): string {
    return CorrectiveActionStatus[status] ?? 'Unknown';
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  formatDate(value: string): string {
    return new Date(value.length === 10 ? `${value}T00:00:00` : value)
      .toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: value.length > 10 ? 'numeric' : undefined,
        minute: value.length > 10 ? '2-digit' : undefined
      });
  }

  auditSummary(event: AuditEventResponse): string | null {
    if (!event.summaryJson) return null;
    try {
      const summary = JSON.parse(event.summaryJson) as Record<string, unknown>;
      return typeof summary['reason'] === 'string'
        ? summary['reason']
        : typeof summary['notes'] === 'string'
          ? summary['notes']
          : null;
    } catch {
      return null;
    }
  }

  private perform(request: ReturnType<BayCheckApiService['fixAction']>): void {
    this.working = true;
    this.actionError = null;
    request.subscribe({
      next: action => {
        this.action = action;
        this.working = false;
        this.fixNotes = '';
        this.rejectionReason = '';
        this.api.getActionAudit(action.id).subscribe({
          next: audit => {
            this.auditEvents = audit;
            this.cdr.detectChanges();
          }
        });
        this.cdr.detectChanges();
      },
      error: error => {
        this.actionError = error.message || 'Could not update this corrective action.';
        this.working = false;
        this.cdr.detectChanges();
      }
    });
  }
}
