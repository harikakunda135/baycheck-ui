import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { RoleService } from '../../services/role.service';
import {
  AuditEventResponse,
  BayCheckRole,
  CorrectiveActionResponse,
  CorrectiveActionStatus,
  Severity,
  StoreMemberResponse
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
  members: StoreMemberResponse[] = [];
  canManage = false;
  membersLoading = false;
  membersError: string | null = null;
  loading = true;
  working = false;
  error: string | null = null;
  actionError: string | null = null;
  fixNotes = '';
  rejectionReason = '';
  assignmentDueDate = '';
  assignmentSeverity = Severity.Medium;
  assignmentOwnerId = '';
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
    this.error = null;
    forkJoin({
      action: this.api.getAction(id),
      audit: this.api.getActionAudit(id),
      me: this.api.getMe()
    }).subscribe({
      next: ({ action, audit, me }) => {
        this.action = action;
        this.auditEvents = audit;
        this.currentUserId = me.id;
        this.canManage = this.roleService.isManager()
          && me.stores.some(store => store.id === action.storeId && store.role >= BayCheckRole.Manager);
        this.assignmentDueDate = action.dueDate;
        this.assignmentSeverity = action.severity as Severity;
        this.assignmentOwnerId = action.assignedToUserId ?? '';
        this.loading = false;
        if (this.canManage && action.status !== CorrectiveActionStatus.Verified) {
          this.loadMembers(action.storeId);
        }
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load the corrective action.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadMembers(storeId: string): void {
    this.membersLoading = true;
    this.membersError = null;
    this.api.getStoreMembers(storeId).subscribe({
      next: members => {
        this.members = members;
        this.membersLoading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.membersError = error.message || 'Could not load store members.';
        this.membersLoading = false;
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

  ownerUnavailable(): boolean {
    return Boolean(this.assignmentOwnerId
      && !this.membersLoading
      && !this.membersError
      && !this.members.some(member => member.id === this.assignmentOwnerId));
  }

  assign(): void {
    if (!this.action || !this.canManage || this.working || this.membersLoading || this.membersError) return;
    if (!this.assignmentDueDate) {
      this.actionError = 'Choose a due date.';
      return;
    }
    if (this.assignmentOwnerId && !this.members.some(member => member.id === this.assignmentOwnerId)) {
      this.actionError = 'Choose an active store member or leave the action unassigned.';
      return;
    }
    this.perform(this.api.assignAction(
      this.action.id,
      this.assignmentOwnerId || null,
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
    if (!this.action || !this.canManage || this.working || this.action.fixedByUserId === this.currentUserId) return;
    this.perform(this.api.verifyAction(this.action.id, this.action.rowVersion));
  }

  reject(): void {
    if (!this.canManage || this.action?.fixedByUserId === this.currentUserId) return;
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

  memberRoleLabel(role: number): string {
    return BayCheckRole[role] ?? 'Member';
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
        this.assignmentOwnerId = action.assignedToUserId ?? '';
        this.assignmentDueDate = action.dueDate;
        this.assignmentSeverity = action.severity as Severity;
        this.working = false;
        this.fixNotes = '';
        this.rejectionReason = '';
        this.api.getActionAudit(action.id).subscribe({
          next: audit => {
            this.auditEvents = audit;
            this.cdr.detectChanges();
          },
          error: () => {
            this.actionError = 'The action was saved, but its audit history could not be refreshed.';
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
